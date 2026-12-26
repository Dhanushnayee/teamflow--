"""Centralized Email Service Manager with fallback, retry, idempotency, and audit tracking."""

import logging
from datetime import timedelta
from typing import Any

from .providers import (
    GmailSmtpProvider,
    ProviderResult,
    ResendProvider,
    get_provider_health,
    get_provider_order,
)
from .security import (
    EmailSecurityError,
    EmailValidationError,
    check_email_rate_limit,
    redact_email_error,
    sanitize_metadata,
    validate_recipient_email,
    validate_sender_address,
    validate_subject,
)

logger = logging.getLogger("teamflow.email")


def compute_backoff_seconds(attempt_number: int, base: int = 30, cap: int = 600) -> int:
    """Exponential backoff capped cleanly for Celery retries."""
    exp = max(0, int(attempt_number) - 1)
    return min(int(base) * (2 ** exp), int(cap))


class EmailServiceManager:
    """
    Orchestrates all TeamFlow transactional emails:
    - Resend primary, Gmail SMTP secondary fallback
    - Idempotent delivery via EmailDelivery.idempotency_key
    - Never marks an email SENT/DELIVERED without provider confirmation ID
    - Records every attempt in EmailDeliveryAttempt
    - Never retries permanent recipient or security failures
    """

    def __init__(self, providers: dict[str, Any] | None = None):
        self._providers = providers

    def _get_providers(self) -> dict[str, Any]:
        if self._providers is not None:
            return self._providers
        return {
            "resend": ResendProvider(),
            "gmail": GmailSmtpProvider(),
        }

    def _get_setting(self, name: str, default: Any) -> Any:
        from django.conf import settings

        return getattr(settings, name, default)

    def render_templates(
        self,
        template_name: str,
        context: dict[str, Any],
    ) -> tuple[str, str]:
        from django.template.loader import render_to_string

        text_body = render_to_string(f"emails/{template_name}.txt", context)
        html_body = render_to_string(f"emails/{template_name}.html", context)
        return text_body, html_body

    def send_email(
        self,
        *,
        recipient_email: str,
        email_type: str,
        subject: str,
        template_name: str = "",
        context: dict[str, Any] | None = None,
        text_body: str = "",
        html_body: str = "",
        idempotency_key: str | None = None,
        organization=None,
        recipient_membership=None,
        notification=None,
        metadata: dict[str, Any] | None = None,
        from_email: str | None = None,
        reply_to: str = "",
        skip_rate_limit: bool = False,
        existing_delivery=None,
    ) -> dict[str, Any]:
        from django.db import IntegrityError, transaction
        from django.utils import timezone
        from apps.notifications.models import (
            EmailDelivery,
            EmailDeliveryAttempt,
            EmailDeliveryStatus,
        )

        # 1. Strict validation & header-injection protection
        try:
            safe_to = validate_recipient_email(recipient_email, field_name="recipient")
            safe_subject = validate_subject(subject)
            safe_from = validate_sender_address(
                from_email or self._get_setting("DEFAULT_FROM_EMAIL", "no-reply@teamflow.local")
            )
            if reply_to:
                reply_to = validate_recipient_email(reply_to, field_name="reply_to")
        except (EmailValidationError, EmailSecurityError) as exc:
            logger.warning("email_validation_rejected type=%s error=%s", email_type, redact_email_error(str(exc)))
            return {
                "success": False,
                "status": EmailDeliveryStatus.PERMANENT_FAILURE,
                "retryable": False,
                "error_code": "invalid_email_payload",
                "error_message": redact_email_error(str(exc)),
                "delivery_id": getattr(existing_delivery, "id", None),
            }

        # 2. Idempotency check + delivery record creation/lock
        order = get_provider_order()
        primary_provider = order[0]
        max_attempts = int(self._get_setting("EMAIL_MAX_RETRIES", 3))
        safe_meta = sanitize_metadata(metadata)
        clean_key = (str(idempotency_key).strip()[:180]) if idempotency_key else None

        with transaction.atomic():
            if existing_delivery is not None:
                delivery = EmailDelivery.objects.select_for_update().get(pk=existing_delivery.pk)
            elif clean_key:
                delivery = (
                    EmailDelivery.objects.select_for_update()
                    .filter(idempotency_key=clean_key)
                    .first()
                )
                if delivery is None:
                    try:
                        delivery = EmailDelivery.objects.create(
                            organization=organization,
                            recipient_membership=recipient_membership,
                            notification=notification,
                            recipient_email=safe_to,
                            email_type=email_type,
                            subject=safe_subject,
                            template_name=template_name,
                            idempotency_key=clean_key,
                            primary_provider=primary_provider,
                            max_attempts=max_attempts,
                            metadata=safe_meta,
                            status=EmailDeliveryStatus.PENDING,
                        )
                    except IntegrityError:
                        delivery = EmailDelivery.objects.select_for_update().get(
                            idempotency_key=clean_key
                        )
            else:
                delivery = EmailDelivery.objects.create(
                    organization=organization,
                    recipient_membership=recipient_membership,
                    notification=notification,
                    recipient_email=safe_to,
                    email_type=email_type,
                    subject=safe_subject,
                    template_name=template_name,
                    primary_provider=primary_provider,
                    max_attempts=max_attempts,
                    metadata=safe_meta,
                    status=EmailDeliveryStatus.PENDING,
                )

            if delivery.status in (EmailDeliveryStatus.SENT, EmailDeliveryStatus.DELIVERED):
                return {
                    "success": True,
                    "status": delivery.status,
                    "provider": delivery.provider,
                    "message_id": delivery.provider_message_id,
                    "duplicate_prevented": True,
                    "delivery_id": delivery.id,
                    "retryable": False,
                }
            if delivery.status == EmailDeliveryStatus.PERMANENT_FAILURE:
                return {
                    "success": False,
                    "status": delivery.status,
                    "provider": delivery.provider,
                    "error_code": delivery.error_code,
                    "error_message": delivery.error_message,
                    "delivery_id": delivery.id,
                    "retryable": False,
                }

        # 3. Rate limit check
        if not skip_rate_limit:
            allowed, reason = check_email_rate_limit(
                safe_to,
                per_recipient_per_hour=int(
                    self._get_setting("EMAIL_RATE_LIMIT_PER_RECIPIENT_PER_HOUR", 10)
                ),
                global_per_minute=int(self._get_setting("EMAIL_RATE_LIMIT_GLOBAL_PER_MINUTE", 120)),
            )
            if not allowed:
                delivery.status = EmailDeliveryStatus.FAILED
                delivery.error_code = reason
                delivery.error_message = "Rate limit reached; email deferred."
                delivery.save(update_fields=["status", "error_code", "error_message", "updated_at"])
                return {
                    "success": False,
                    "status": EmailDeliveryStatus.FAILED,
                    "error_code": reason,
                    "delivery_id": delivery.id,
                    "retryable": True,
                }

        # 4. Render templates (if caller passed template_name)
        if template_name and (not text_body or not html_body):
            rendered_text, rendered_html = self.render_templates(template_name, context or {})
            text_body = text_body or rendered_text
            html_body = html_body or rendered_html

        # 5. Attempt primary provider, then fallback provider on failure
        providers = self._get_providers()
        last_result: ProviderResult | None = None
        any_retryable = False
        fallback_used = False

        for idx, provider_name in enumerate(order):
            provider = providers.get(provider_name)
            if provider is None:
                continue
            if idx > 0:
                fallback_used = True

            delivery.attempt_count += 1
            delivery.last_attempt_at = timezone.now()
            result = provider.send(
                to_email=safe_to,
                from_email=safe_from,
                subject=safe_subject,
                text_body=text_body,
                html_body=html_body,
                idempotency_key=f"{clean_key or delivery.id}:{provider_name}",
                reply_to=reply_to,
                tags=[{"name": "email_type", "value": str(email_type)}],
            )
            last_result = result

            attempt_status = (
                EmailDeliveryStatus.SENT
                if result.success and result.message_id
                else (
                    EmailDeliveryStatus.PERMANENT_FAILURE
                    if result.permanent
                    else EmailDeliveryStatus.FAILED
                )
            )
            EmailDeliveryAttempt.objects.create(
                delivery=delivery,
                attempt_number=delivery.attempt_count,
                provider=provider_name,
                status=attempt_status,
                provider_message_id=result.message_id if result.success else "",
                http_status=result.http_status,
                error_code=result.error_code,
                error_message=redact_email_error(result.error_message),
                latency_ms=result.latency_ms,
            )

            # Never mark sent without explicit provider message ID confirmation
            if result.success and result.message_id:
                delivery.provider = provider_name
                delivery.fallback_used = fallback_used
                delivery.provider_message_id = result.message_id
                delivery.status = EmailDeliveryStatus.SENT
                delivery.sent_at = timezone.now()
                delivery.error_code = ""
                delivery.error_message = ""
                delivery.next_retry_at = None
                delivery.save(
                    update_fields=[
                        "provider",
                        "fallback_used",
                        "provider_message_id",
                        "status",
                        "sent_at",
                        "attempt_count",
                        "last_attempt_at",
                        "error_code",
                        "error_message",
                        "next_retry_at",
                        "updated_at",
                    ]
                )
                logger.info(
                    "email_sent delivery_id=%s type=%s provider=%s fallback=%s message_id=%s",
                    delivery.id,
                    email_type,
                    provider_name,
                    fallback_used,
                    result.message_id,
                )
                return {
                    "success": True,
                    "status": EmailDeliveryStatus.SENT,
                    "provider": provider_name,
                    "fallback_used": fallback_used,
                    "message_id": result.message_id,
                    "delivery_id": delivery.id,
                    "retryable": False,
                }

            if not result.permanent:
                any_retryable = True
            # Stop fallback if recipient address itself is permanently invalid
            if result.recipient_permanent:
                break

        # 6. All attempted providers failed
        delivery.provider = last_result.provider if last_result else primary_provider
        delivery.fallback_used = fallback_used
        delivery.error_code = last_result.error_code if last_result else "no_provider_available"
        delivery.error_message = redact_email_error(
            last_result.error_message if last_result else "No email providers configured."
        )
        can_retry = any_retryable and delivery.attempt_count < delivery.max_attempts
        if can_retry:
            delay = compute_backoff_seconds(
                delivery.attempt_count,
                base=int(self._get_setting("EMAIL_BACKOFF_BASE_SECONDS", 30)),
                cap=int(self._get_setting("EMAIL_BACKOFF_MAX_SECONDS", 600)),
            )
            delivery.status = EmailDeliveryStatus.FAILED
            delivery.next_retry_at = timezone.now() + timedelta(seconds=delay)
        else:
            delivery.status = (
                EmailDeliveryStatus.PERMANENT_FAILURE
                if not any_retryable
                else EmailDeliveryStatus.FAILED
            )
            delivery.next_retry_at = None

        delivery.save(
            update_fields=[
                "provider",
                "fallback_used",
                "status",
                "attempt_count",
                "last_attempt_at",
                "error_code",
                "error_message",
                "next_retry_at",
                "updated_at",
            ]
        )
        logger.warning(
            "email_delivery_failed delivery_id=%s type=%s provider=%s status=%s code=%s retryable=%s",
            delivery.id,
            email_type,
            delivery.provider,
            delivery.status,
            delivery.error_code,
            can_retry,
        )
        return {
            "success": False,
            "status": delivery.status,
            "provider": delivery.provider,
            "fallback_used": fallback_used,
            "error_code": delivery.error_code,
            "error_message": delivery.error_message,
            "delivery_id": delivery.id,
            "retryable": can_retry,
        }

    def queue_email(
        self,
        *,
        recipient_email: str,
        email_type: str,
        subject: str,
        template_name: str = "",
        context: dict[str, Any] | None = None,
        text_body: str = "",
        html_body: str = "",
        idempotency_key: str | None = None,
        organization=None,
        recipient_membership=None,
        notification=None,
        metadata: dict[str, Any] | None = None,
        reply_to: str = "",
        skip_rate_limit: bool = False,
    ) -> dict[str, Any]:
        """
        Queue email delivery asynchronously via Celery without blocking API responses.
        Sensitive template context (tokens/OTPs) is passed only as transient args and
        never persisted in EmailDelivery.metadata.
        """
        from django.db import IntegrityError
        from apps.notifications.models import EmailDelivery, EmailDeliveryStatus

        safe_to = validate_recipient_email(recipient_email, field_name="recipient")
        safe_subject = validate_subject(subject)
        clean_key = (str(idempotency_key).strip()[:180]) if idempotency_key else None
        order = get_provider_order()
        safe_meta = sanitize_metadata(metadata)

        if clean_key:
            existing = EmailDelivery.objects.filter(idempotency_key=clean_key).first()
            if existing and existing.status in (
                EmailDeliveryStatus.SENT,
                EmailDeliveryStatus.DELIVERED,
            ):
                return {
                    "queued": False,
                    "duplicate_prevented": True,
                    "delivery_id": existing.id,
                    "status": existing.status,
                }
            if existing:
                delivery = existing
            else:
                try:
                    delivery = EmailDelivery.objects.create(
                        organization=organization,
                        recipient_membership=recipient_membership,
                        notification=notification,
                        recipient_email=safe_to,
                        email_type=email_type,
                        subject=safe_subject,
                        template_name=template_name,
                        idempotency_key=clean_key,
                        primary_provider=order[0],
                        max_attempts=int(self._get_setting("EMAIL_MAX_RETRIES", 3)),
                        metadata=safe_meta,
                        status=EmailDeliveryStatus.QUEUED,
                    )
                except IntegrityError:
                    delivery = EmailDelivery.objects.get(idempotency_key=clean_key)
        else:
            delivery = EmailDelivery.objects.create(
                organization=organization,
                recipient_membership=recipient_membership,
                notification=notification,
                recipient_email=safe_to,
                email_type=email_type,
                subject=safe_subject,
                template_name=template_name,
                primary_provider=order[0],
                max_attempts=int(self._get_setting("EMAIL_MAX_RETRIES", 3)),
                metadata=safe_meta,
                status=EmailDeliveryStatus.QUEUED,
            )

        # Render bodies immediately when passing transient sensitive context (tokens/OTPs)
        rendered_text = text_body
        rendered_html = html_body
        if template_name and (not rendered_text or not rendered_html):
            rendered_text, rendered_html = self.render_templates(template_name, context or {})

        if bool(self._get_setting("CELERY_TASK_ALWAYS_EAGER", False)):
            res = self.send_email(
                recipient_email=safe_to,
                email_type=email_type,
                subject=safe_subject,
                text_body=rendered_text,
                html_body=rendered_html,
                idempotency_key=clean_key,
                reply_to=reply_to,
                skip_rate_limit=bool(skip_rate_limit),
                existing_delivery=delivery,
            )
            return {
                "queued": False,
                "sync_eager": True,
                "delivery_id": delivery.id,
                **res,
            }

        try:
            from apps.notifications.tasks import send_email_task

            send_email_task.delay(
                delivery.id,
                text_body=rendered_text,
                html_body=rendered_html,
                reply_to=reply_to,
                skip_rate_limit=bool(skip_rate_limit),
            )
            return {
                "queued": True,
                "delivery_id": delivery.id,
                "status": EmailDeliveryStatus.QUEUED,
            }
        except Exception as exc:
            logger.warning(
                "email_celery_enqueue_failed delivery_id=%s error=%s",
                delivery.id,
                redact_email_error(str(exc)),
            )
            # Fall back to direct send only if broker is unreachable so critical auth emails aren't silently lost
            res = self.send_email(
                recipient_email=safe_to,
                email_type=email_type,
                subject=safe_subject,
                text_body=rendered_text,
                html_body=rendered_html,
                idempotency_key=clean_key,
                reply_to=reply_to,
                skip_rate_limit=bool(skip_rate_limit),
                existing_delivery=delivery,
            )
            return {
                "queued": False,
                "fallback_sync": True,
                "delivery_id": delivery.id,
                **res,
            }

    def get_operational_summary(self, recent_limit: int = 15) -> dict[str, Any]:
        """Return safe operational metrics with zero exposed API keys or passwords."""
        from django.db.models import Count, Sum
        from apps.notifications.models import (
            EmailDelivery,
            EmailDeliveryAttempt,
            EmailDeliveryStatus,
        )

        health = get_provider_health()
        status_counts = {
            row["status"]: row["count"]
            for row in EmailDelivery.objects.values("status").annotate(count=Count("id"))
        }
        provider_counts = {
            row["provider"] or "none": row["count"]
            for row in EmailDelivery.objects.values("provider").annotate(count=Count("id"))
        }
        total_attempts = EmailDeliveryAttempt.objects.count()
        total_retries = max(0, total_attempts - EmailDelivery.objects.count())
        fallback_count = EmailDelivery.objects.filter(fallback_used=True).count()
        recent_failures = list(
            EmailDelivery.objects.filter(
                status__in=[
                    EmailDeliveryStatus.FAILED,
                    EmailDeliveryStatus.PERMANENT_FAILURE,
                    EmailDeliveryStatus.BOUNCED,
                ]
            )
            .order_by("-updated_at")
            .values(
                "id",
                "recipient_email",
                "email_type",
                "provider",
                "status",
                "attempt_count",
                "error_code",
                "error_message",
                "updated_at",
            )[:recent_limit]
        )
        return {
            **health,
            "totals": {
                "deliveries": EmailDelivery.objects.count(),
                "attempts": total_attempts,
                "retries": total_retries,
                "fallback_used": fallback_count,
                "sent": status_counts.get(EmailDeliveryStatus.SENT, 0),
                "delivered": status_counts.get(EmailDeliveryStatus.DELIVERED, 0),
                "bounced": status_counts.get(EmailDeliveryStatus.BOUNCED, 0),
                "failed": status_counts.get(EmailDeliveryStatus.FAILED, 0),
                "permanent_failure": status_counts.get(EmailDeliveryStatus.PERMANENT_FAILURE, 0),
                "sum_attempt_counts": EmailDelivery.objects.aggregate(s=Sum("attempt_count"))["s"] or 0,
            },
            "by_status": status_counts,
            "by_provider": provider_counts,
            "recent_failures": recent_failures,
        }


_default_manager = EmailServiceManager()


def get_email_service_manager() -> EmailServiceManager:
    return _default_manager
