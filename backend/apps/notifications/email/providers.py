"""Email provider implementations for Resend (primary) and Gmail SMTP (fallback)."""

import json
import smtplib
import socket
import ssl
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.utils import formatdate, make_msgid
from typing import Any

from .security import (
    assert_no_header_injection,
    redact_email_error,
    validate_recipient_email,
    validate_sender_address,
    validate_subject,
)

SUPPORTED_PROVIDERS = ("resend", "gmail")


@dataclass
class ProviderResult:
    """Normalized provider response — never marks sent without confirmation."""

    success: bool
    provider: str
    message_id: str = ""
    error_code: str = ""
    error_message: str = ""
    permanent: bool = False
    recipient_permanent: bool = False
    http_status: int | None = None
    latency_ms: int = 0


def _get_setting(name: str, default: Any = "") -> Any:
    try:
        from django.conf import settings

        return getattr(settings, name, default)
    except Exception:
        return default


class ResendProvider:
    """Transactional email delivery via Resend REST API (HTTPS)."""

    name = "resend"

    def __init__(
        self,
        api_key: str | None = None,
        api_url: str | None = None,
        timeout: int | None = None,
    ):
        self.api_key = str(api_key if api_key is not None else _get_setting("RESEND_API_KEY", "")).strip()
        self.api_url = str(
            api_url if api_url is not None else _get_setting("RESEND_API_URL", "https://api.resend.com/emails")
        ).strip()
        self.timeout = int(timeout if timeout is not None else _get_setting("EMAIL_REQUEST_TIMEOUT", 15))

    def is_configured(self) -> bool:
        return bool(self.api_key and self.api_url.startswith("https://"))

    def send(
        self,
        *,
        to_email: str,
        from_email: str,
        subject: str,
        text_body: str,
        html_body: str = "",
        idempotency_key: str = "",
        reply_to: str = "",
        tags: list[dict[str, str]] | None = None,
    ) -> ProviderResult:
        started = time.monotonic()
        if not self.is_configured():
            return ProviderResult(
                success=False,
                provider=self.name,
                error_code="resend_not_configured",
                error_message="Resend API key is not configured.",
                permanent=True,
                latency_ms=0,
            )

        safe_to = validate_recipient_email(to_email, field_name="recipient")
        safe_from = validate_sender_address(from_email)
        safe_subject = validate_subject(subject)

        payload: dict[str, Any] = {
            "from": safe_from,
            "to": [safe_to],
            "subject": safe_subject,
            "text": str(text_body or ""),
        }
        if html_body:
            payload["html"] = str(html_body)
        if reply_to:
            payload["reply_to"] = validate_recipient_email(reply_to, field_name="reply_to")
        if tags:
            payload["tags"] = tags

        headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": "TeamFlow-EmailService/1.0",
        }
        if idempotency_key:
            headers["Idempotency-Key"] = assert_no_header_injection(
                idempotency_key, field_name="idempotency_key"
            )[:180]

        request = urllib.request.Request(
            self.api_url,
            data=json.dumps(payload).encode("utf-8"),
            headers=headers,
            method="POST",
        )

        try:
            with urllib.request.urlopen(request, timeout=self.timeout) as resp:
                status_code = int(getattr(resp, "status", 200))
                raw_body = resp.read().decode("utf-8", errors="replace")
                latency = int((time.monotonic() - started) * 1000)
                if 200 <= status_code < 300:
                    data = json.loads(raw_body) if raw_body else {}
                    msg_id = str(data.get("id") or "").strip()
                    if not msg_id:
                        return ProviderResult(
                            success=False,
                            provider=self.name,
                            error_code="resend_missing_confirmation",
                            error_message="Resend returned 2xx without message confirmation ID.",
                            permanent=False,
                            http_status=status_code,
                            latency_ms=latency,
                        )
                    return ProviderResult(
                        success=True,
                        provider=self.name,
                        message_id=msg_id,
                        http_status=status_code,
                        latency_ms=latency,
                    )
                return ProviderResult(
                    success=False,
                    provider=self.name,
                    error_code=f"resend_http_{status_code}",
                    error_message=redact_email_error(raw_body),
                    permanent=status_code in (400, 401, 403, 404, 422),
                    http_status=status_code,
                    latency_ms=latency,
                )
        except urllib.error.HTTPError as exc:
            latency = int((time.monotonic() - started) * 1000)
            status_code = int(getattr(exc, "code", 500))
            try:
                body = exc.read().decode("utf-8", errors="replace")
            except Exception:
                body = str(exc)
            is_permanent = status_code in (400, 401, 403, 404, 422)
            # Only invalid recipient errors should skip fallback provider
            lower_body = body.lower()
            recipient_perm = status_code in (400, 422) and (
                "invalid `to`" in lower_body
                or "invalid email" in lower_body
                or "validation_error" in lower_body and "to" in lower_body
            )
            return ProviderResult(
                success=False,
                provider=self.name,
                error_code=f"resend_http_{status_code}",
                error_message=redact_email_error(body),
                permanent=is_permanent,
                recipient_permanent=recipient_perm,
                http_status=status_code,
                latency_ms=latency,
            )
        except (urllib.error.URLError, TimeoutError, socket.timeout, OSError) as exc:
            latency = int((time.monotonic() - started) * 1000)
            return ProviderResult(
                success=False,
                provider=self.name,
                error_code="resend_network_error",
                error_message=redact_email_error(str(exc)),
                permanent=False,
                latency_ms=latency,
            )
        except Exception as exc:
            latency = int((time.monotonic() - started) * 1000)
            return ProviderResult(
                success=False,
                provider=self.name,
                error_code="resend_unexpected_error",
                error_message=redact_email_error(str(exc)),
                permanent=False,
                latency_ms=latency,
            )


class GmailSmtpProvider:
    """Secondary fallback delivery via Gmail SMTP with TLS and App Password."""

    name = "gmail"

    def __init__(
        self,
        gmail_email: str | None = None,
        app_password: str | None = None,
        smtp_host: str | None = None,
        smtp_port: int | None = None,
        use_tls: bool | None = None,
        timeout: int | None = None,
    ):
        self.gmail_email = str(
            gmail_email if gmail_email is not None else _get_setting("GMAIL_EMAIL", "")
        ).strip()
        self.app_password = str(
            app_password if app_password is not None else _get_setting("GMAIL_APP_PASSWORD", "")
        ).strip()
        self.smtp_host = str(
            smtp_host if smtp_host is not None else _get_setting("GMAIL_SMTP_HOST", "smtp.gmail.com")
        ).strip()
        self.smtp_port = int(
            smtp_port if smtp_port is not None else _get_setting("GMAIL_SMTP_PORT", 587)
        )
        self.use_tls = bool(
            use_tls if use_tls is not None else _get_setting("GMAIL_USE_TLS", True)
        )
        self.timeout = int(timeout if timeout is not None else _get_setting("EMAIL_REQUEST_TIMEOUT", 15))

    def is_configured(self) -> bool:
        return bool(self.gmail_email and self.app_password and self.smtp_host)

    def send(
        self,
        *,
        to_email: str,
        from_email: str,
        subject: str,
        text_body: str,
        html_body: str = "",
        idempotency_key: str = "",
        reply_to: str = "",
        tags: list[dict[str, str]] | None = None,
    ) -> ProviderResult:
        started = time.monotonic()
        if not self.is_configured():
            return ProviderResult(
                success=False,
                provider=self.name,
                error_code="gmail_not_configured",
                error_message="Gmail SMTP credentials are not configured.",
                permanent=True,
                latency_ms=0,
            )

        safe_to = validate_recipient_email(to_email, field_name="recipient")
        # Gmail SMTP requires authenticated From address to prevent DMARC rejection
        sender_header = self.gmail_email
        if from_email and "<" in from_email:
            display = from_email.split("<", 1)[0].strip()
            if display:
                safe_display = assert_no_header_injection(display, field_name="from_name")
                sender_header = f"{safe_display} <{self.gmail_email}>"
        safe_from = validate_sender_address(sender_header)
        safe_subject = validate_subject(subject)

        msg = MIMEMultipart("alternative")
        msg_id = make_msgid(domain="teamflow.local")
        msg["Message-ID"] = msg_id
        msg["Date"] = formatdate(localtime=True)
        msg["Subject"] = safe_subject
        msg["From"] = safe_from
        msg["To"] = safe_to
        if reply_to:
            msg["Reply-To"] = validate_recipient_email(reply_to, field_name="reply_to")
        if idempotency_key:
            msg["X-TeamFlow-Idempotency-Key"] = assert_no_header_injection(
                idempotency_key, field_name="idempotency_key"
            )[:180]

        msg.attach(MIMEText(str(text_body or ""), "plain", "utf-8"))
        if html_body:
            msg.attach(MIMEText(str(html_body), "html", "utf-8"))

        smtp_client = None
        try:
            smtp_client = smtplib.SMTP(self.smtp_host, self.smtp_port, timeout=self.timeout)
            smtp_client.ehlo()
            if self.use_tls:
                context = ssl.create_default_context()
                smtp_client.starttls(context=context)
                smtp_client.ehlo()
            smtp_client.login(self.gmail_email, self.app_password)
            refused = smtp_client.sendmail(self.gmail_email, [safe_to], msg.as_string())
            latency = int((time.monotonic() - started) * 1000)
            if refused:
                return ProviderResult(
                    success=False,
                    provider=self.name,
                    error_code="gmail_recipient_refused",
                    error_message=redact_email_error(f"Recipient refused: {refused}"),
                    permanent=True,
                    recipient_permanent=True,
                    latency_ms=latency,
                )
            return ProviderResult(
                success=True,
                provider=self.name,
                message_id=msg_id,
                latency_ms=latency,
            )
        except smtplib.SMTPAuthenticationError as exc:
            latency = int((time.monotonic() - started) * 1000)
            return ProviderResult(
                success=False,
                provider=self.name,
                error_code="gmail_auth_failed",
                error_message=redact_email_error(f"Gmail SMTP authentication failed ({exc.smtp_code})."),
                permanent=True,
                latency_ms=latency,
            )
        except smtplib.SMTPRecipientsRefused as exc:
            latency = int((time.monotonic() - started) * 1000)
            return ProviderResult(
                success=False,
                provider=self.name,
                error_code="gmail_recipient_refused",
                error_message=redact_email_error(str(exc)),
                permanent=True,
                recipient_permanent=True,
                latency_ms=latency,
            )
        except smtplib.SMTPDataError as exc:
            latency = int((time.monotonic() - started) * 1000)
            code = int(getattr(exc, "smtp_code", 500))
            return ProviderResult(
                success=False,
                provider=self.name,
                error_code=f"gmail_smtp_{code}",
                error_message=redact_email_error(str(exc)),
                permanent=500 <= code < 600,
                latency_ms=latency,
            )
        except (smtplib.SMTPServerDisconnected, smtplib.SMTPConnectError, TimeoutError, socket.timeout, OSError) as exc:
            latency = int((time.monotonic() - started) * 1000)
            return ProviderResult(
                success=False,
                provider=self.name,
                error_code="gmail_network_error",
                error_message=redact_email_error(str(exc)),
                permanent=False,
                latency_ms=latency,
            )
        except Exception as exc:
            latency = int((time.monotonic() - started) * 1000)
            return ProviderResult(
                success=False,
                provider=self.name,
                error_code="gmail_unexpected_error",
                error_message=redact_email_error(str(exc)),
                permanent=False,
                latency_ms=latency,
            )
        finally:
            if smtp_client is not None:
                try:
                    smtp_client.quit()
                except Exception:
                    pass


def get_provider_registry() -> dict[str, Any]:
    return {
        "resend": ResendProvider(),
        "gmail": GmailSmtpProvider(),
    }


def get_provider_order(primary: str | None = None, fallback: str | None = None) -> list[str]:
    """Return ordered provider list with Resend as primary default and Gmail as fallback."""
    chosen_primary = str(
        primary if primary is not None else _get_setting("EMAIL_PROVIDER", "resend")
    ).strip().lower()
    if chosen_primary not in SUPPORTED_PROVIDERS:
        chosen_primary = "resend"

    default_fallback = "gmail" if chosen_primary == "resend" else "resend"
    chosen_fallback = str(
        fallback if fallback is not None else _get_setting("EMAIL_FALLBACK_PROVIDER", default_fallback)
    ).strip().lower()

    order = [chosen_primary]
    if chosen_fallback in SUPPORTED_PROVIDERS and chosen_fallback != chosen_primary:
        order.append(chosen_fallback)
    return order


def get_provider_health() -> dict[str, Any]:
    """Return non-sensitive provider configuration and readiness status."""
    registry = get_provider_registry()
    order = get_provider_order()
    return {
        "primary_provider": order[0],
        "fallback_provider": order[1] if len(order) > 1 else None,
        "providers": {
            name: {
                "configured": provider.is_configured(),
                "role": "primary" if order[0] == name else ("fallback" if name in order else "disabled"),
                "status": "configured" if provider.is_configured() else "missing_credentials",
            }
            for name, provider in registry.items()
        },
    }
