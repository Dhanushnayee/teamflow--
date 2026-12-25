"""Comprehensive mocked tests for TeamFlow Resend + Gmail dual email provider system.

NOTE: All provider HTTP/SMTP interactions in this module are mocked with unittest.mock.
These tests verify application logic, fallback, retry policy, idempotency, security,
templates, webhooks, and admin endpoints — they do NOT prove live external provider delivery.
"""

import base64
import hashlib
import hmac
import io
import json
import smtplib
import time
import urllib.error
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.notifications.email.manager import EmailServiceManager, compute_backoff_seconds
from apps.notifications.email.providers import (
    GmailSmtpProvider,
    ProviderResult,
    ResendProvider,
    get_provider_health,
    get_provider_order,
)
from apps.notifications.email.security import (
    EmailSecurityError,
    EmailValidationError,
    build_secure_app_url,
    redact_email_error,
    sanitize_metadata,
    validate_recipient_email,
    validate_sender_address,
    validate_subject,
    verify_resend_webhook_signature,
)
from apps.notifications.email.services import (
    send_account_security_alert_email,
    send_login_security_alert_email,
    send_meeting_invitation_email,
    send_meeting_reminder_email,
    send_otp_verification_email,
    send_password_reset_email,
    send_project_invitation_email,
    send_signup_verification_email,
    send_task_assignment_email,
    send_task_update_email,
    send_team_invitation_email,
    send_welcome_email,
)
from apps.notifications.models import (
    DeliveryChannel,
    DeliveryStatus,
    EmailDelivery,
    EmailDeliveryAttempt,
    EmailDeliveryStatus,
    EmailType,
    Notification,
    NotificationCategory,
    NotificationDelivery,
    NotificationPreference,
)
from apps.notifications.tasks import send_email_task, send_notification_email
from apps.organizations.models import Organization, OrganizationMembership

User = get_user_model()


def _sign_svix(secret_b64: str, svix_id: str, ts: str, body: bytes) -> str:
    raw_secret = secret_b64[6:] if secret_b64.startswith("whsec_") else secret_b64
    key = base64.b64decode(raw_secret)
    signed = f"{svix_id}.{ts}.{body.decode('utf-8')}".encode("utf-8")
    digest = hmac.new(key, signed, hashlib.sha256).digest()
    return f"v1,{base64.b64encode(digest).decode('ascii')}"


class _FakeHttpResponse:
    def __init__(self, status: int, body: str):
        self.status = status
        self._body = body.encode("utf-8")

    def read(self):
        return self._body

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False


class EmailSecurityAndProviderUnitTests(TestCase):
    """Pure unit tests for security guards, backoff math, and mocked provider clients."""

    def test_header_injection_and_validation_rejected(self):
        with self.assertRaises(EmailSecurityError):
            validate_recipient_email("user@example.com\r\nBcc: evil@attacker.com")
        with self.assertRaises(EmailSecurityError):
            validate_subject("Hello\nInjected: header")
        with self.assertRaises(EmailSecurityError):
            validate_sender_address("TeamFlow\x00 <no-reply@teamflow.local>")
        with self.assertRaises(EmailValidationError):
            validate_recipient_email("not-an-email")
        with self.assertRaises(EmailValidationError):
            validate_recipient_email("user..name@example.com")
        self.assertEqual(validate_recipient_email(" User@Example.COM "), "user@example.com")

    def test_secure_app_url_enforces_https_and_blocks_javascript(self):
        self.assertEqual(
            build_secure_app_url("http://app.teamflow.io", "/verify-email?token=abc", force_https=True),
            "https://app.teamflow.io/verify-email?token=abc",
        )
        self.assertEqual(
            build_secure_app_url("https://app.teamflow.io", "javascript:alert(1)", force_https=True),
            "https://app.teamflow.io",
        )
        self.assertEqual(
            build_secure_app_url("https://app.teamflow.io", "//evil.example/phish", force_https=True),
            "https://app.teamflow.io",
        )

    def test_secret_redaction_and_metadata_sanitization(self):
        err = "Failed with re_1234567890abcdef and Bearer secret_token_xyz and token=abc123456 and otp=482910"
        cleaned = redact_email_error(err)
        self.assertNotIn("re_1234567890abcdef", cleaned)
        self.assertNotIn("secret_token_xyz", cleaned)
        self.assertNotIn("abc123456", cleaned)
        self.assertNotIn("482910", cleaned)

        safe = sanitize_metadata(
            {
                "task_key": "TF-101",
                "api_key": "re_should_drop",
                "password": "plain",
                "otp_code": "123456",
                "reset_token": "tok_xyz",
                "retries": 2,
            }
        )
        self.assertEqual(safe, {"task_key": "TF-101", "retries": 2})

    def test_backoff_calculation(self):
        self.assertEqual(compute_backoff_seconds(1, base=30, cap=600), 30)
        self.assertEqual(compute_backoff_seconds(2, base=30, cap=600), 60)
        self.assertEqual(compute_backoff_seconds(3, base=30, cap=600), 120)
        self.assertEqual(compute_backoff_seconds(10, base=30, cap=600), 600)

    def test_provider_order_defaults_to_resend_then_gmail(self):
        self.assertEqual(get_provider_order("resend", "gmail"), ["resend", "gmail"])
        self.assertEqual(get_provider_order("gmail", "resend"), ["gmail", "resend"])
        self.assertEqual(get_provider_order("unknown", "gmail"), ["resend", "gmail"])

    def test_svix_webhook_signature_verification(self):
        secret = "whsec_" + base64.b64encode(b"supersecretkey123456").decode("ascii")
        body = b'{"type":"email.delivered","data":{"email_id":"em_123"}}'
        now_ts = int(time.time())
        sig = _sign_svix(secret, "msg_1", str(now_ts), body)

        ok, reason = verify_resend_webhook_signature(
            body,
            {"svix-id": "msg_1", "svix-timestamp": str(now_ts), "svix-signature": sig},
            secret,
            now_ts=now_ts,
        )
        self.assertTrue(ok)
        self.assertEqual(reason, "ok")

        bad, bad_reason = verify_resend_webhook_signature(
            body,
            {"svix-id": "msg_1", "svix-timestamp": str(now_ts), "svix-signature": "v1,invalid"},
            secret,
            now_ts=now_ts,
        )
        self.assertFalse(bad)
        self.assertEqual(bad_reason, "signature_mismatch")

        old_ts = str(now_ts - 900)
        old_sig = _sign_svix(secret, "msg_1", old_ts, body)
        replayed, replay_reason = verify_resend_webhook_signature(
            body,
            {"svix-id": "msg_1", "svix-timestamp": old_ts, "svix-signature": old_sig},
            secret,
            tolerance_seconds=300,
            now_ts=now_ts,
        )
        self.assertFalse(replayed)
        self.assertEqual(replay_reason, "timestamp_out_of_tolerance")

        missing, missing_reason = verify_resend_webhook_signature(body, {}, "")
        self.assertFalse(missing)
        self.assertEqual(missing_reason, "webhook_secret_not_configured")

    @patch("apps.notifications.email.providers.urllib.request.urlopen")
    def test_resend_provider_success_and_missing_id(self, mock_urlopen):
        provider = ResendProvider(api_key="re_test_key_123456")
        mock_urlopen.return_value = _FakeHttpResponse(200, '{"id":"em_resend_001"}')
        res = provider.send(
            to_email="alice@example.com",
            from_email="TeamFlow <no-reply@teamflow.local>",
            subject="Hello",
            text_body="Hi",
            html_body="<p>Hi</p>",
            idempotency_key="idem-1",
        )
        self.assertTrue(res.success)
        self.assertEqual(res.provider, "resend")
        self.assertEqual(res.message_id, "em_resend_001")

        # Must never report success without explicit confirmation ID
        mock_urlopen.return_value = _FakeHttpResponse(200, "{}")
        no_id = provider.send(
            to_email="alice@example.com",
            from_email="no-reply@teamflow.local",
            subject="Hello",
            text_body="Hi",
        )
        self.assertFalse(no_id.success)
        self.assertEqual(no_id.error_code, "resend_missing_confirmation")

    @patch("apps.notifications.email.providers.urllib.request.urlopen")
    def test_resend_provider_error_classification(self, mock_urlopen):
        provider = ResendProvider(api_key="re_test_key_123456")
        mock_urlopen.side_effect = urllib.error.HTTPError(
            url="https://api.resend.com/emails",
            code=422,
            msg="Unprocessable",
            hdrs=None,
            fp=io.BytesIO(b'{"message":"Invalid `to` field"}'),
        )
        invalid_to = provider.send(
            to_email="bad@example.com",
            from_email="no-reply@teamflow.local",
            subject="Hi",
            text_body="Hi",
        )
        self.assertFalse(invalid_to.success)
        self.assertTrue(invalid_to.permanent)
        self.assertTrue(invalid_to.recipient_permanent)

        mock_urlopen.side_effect = urllib.error.HTTPError(
            url="https://api.resend.com/emails",
            code=503,
            msg="Unavailable",
            hdrs=None,
            fp=io.BytesIO(b"temporary outage"),
        )
        temp_err = provider.send(
            to_email="alice@example.com",
            from_email="no-reply@teamflow.local",
            subject="Hi",
            text_body="Hi",
        )
        self.assertFalse(temp_err.success)
        self.assertFalse(temp_err.permanent)

    @patch("apps.notifications.email.providers.smtplib.SMTP")
    def test_gmail_smtp_provider_success_and_auth_failure(self, mock_smtp_cls):
        smtp = MagicMock()
        smtp.sendmail.return_value = {}
        mock_smtp_cls.return_value = smtp

        provider = GmailSmtpProvider(
            gmail_email="sender@gmail.com",
            app_password="abcd efgh ijkl mnop",
        )
        res = provider.send(
            to_email="bob@example.com",
            from_email="TeamFlow <no-reply@teamflow.local>",
            subject="Fallback Test",
            text_body="Hello",
            html_body="<p>Hello</p>",
        )
        self.assertTrue(res.success)
        self.assertEqual(res.provider, "gmail")
        self.assertTrue(res.message_id.startswith("<"))
        smtp.starttls.assert_called_once()
        smtp.login.assert_called_once_with("sender@gmail.com", "abcd efgh ijkl mnop")
        smtp.sendmail.assert_called_once()

        smtp.login.side_effect = smtplib.SMTPAuthenticationError(535, b"Bad credentials")
        auth_fail = provider.send(
            to_email="bob@example.com",
            from_email="sender@gmail.com",
            subject="Fallback Test",
            text_body="Hello",
        )
        self.assertFalse(auth_fail.success)
        self.assertTrue(auth_fail.permanent)
        self.assertEqual(auth_fail.error_code, "gmail_auth_failed")


@override_settings(
    EMAIL_PROVIDER="resend",
    EMAIL_FALLBACK_PROVIDER="gmail",
    RESEND_API_KEY="re_mocked_key_12345",
    GMAIL_EMAIL="mock@gmail.com",
    GMAIL_APP_PASSWORD="mock-app-password",
    RESEND_WEBHOOK_SECRET="whsec_" + base64.b64encode(b"testwebhooksecret123").decode("ascii"),
    EMAIL_MAX_RETRIES=3,
    DEFAULT_FROM_EMAIL="TeamFlow <no-reply@teamflow.local>",
    TEAMFLOW_APP_BASE_URL="https://app.teamflow.local",
)
class EmailManagerIntegrationTests(TestCase):
    """Django integration tests with mocked providers covering fallback, idempotency, templates, webhooks & admin APIs."""

    def setUp(self):
        self.admin_user = User.objects.create_user(
            username="email_admin",
            email="admin@teamflow.local",
            password="StrongPassword!123",
            first_name="Admin",
            last_name="User",
        )
        self.member_user = User.objects.create_user(
            username="email_member",
            email="member@teamflow.local",
            password="StrongPassword!123",
            first_name="Member",
            last_name="User",
        )
        self.org = Organization.objects.create(name="EmailTest Org", slug="emailtest-org")
        self.admin_membership = OrganizationMembership.objects.create(
            organization=self.org,
            employee=self.admin_user,
            role="organization_admin",
            status="active",
        )
        self.member_membership = OrganizationMembership.objects.create(
            organization=self.org,
            employee=self.member_user,
            role="employee",
            status="active",
        )

    def _mock_provider(self, name: str, result: ProviderResult):
        mock = MagicMock()
        mock.name = name
        mock.is_configured.return_value = True
        mock.send.return_value = result
        return mock

    def test_primary_resend_success_and_idempotency(self):
        resend = self._mock_provider(
            "resend", ProviderResult(success=True, provider="resend", message_id="em_123")
        )
        gmail = self._mock_provider(
            "gmail", ProviderResult(success=True, provider="gmail", message_id="<g1@tf>")
        )
        manager = EmailServiceManager(providers={"resend": resend, "gmail": gmail})

        first = manager.send_email(
            recipient_email="member@teamflow.local",
            email_type=EmailType.WELCOME,
            subject="Welcome",
            text_body="Hi",
            idempotency_key="welcome:test:1",
            skip_rate_limit=True,
        )
        self.assertTrue(first["success"])
        self.assertEqual(first["provider"], "resend")
        self.assertFalse(first["fallback_used"])
        gmail.send.assert_not_called()

        second = manager.send_email(
            recipient_email="member@teamflow.local",
            email_type=EmailType.WELCOME,
            subject="Welcome",
            text_body="Hi",
            idempotency_key="welcome:test:1",
            skip_rate_limit=True,
        )
        self.assertTrue(second["success"])
        self.assertTrue(second["duplicate_prevented"])
        self.assertEqual(resend.send.call_count, 1)

        delivery = EmailDelivery.objects.get(id=first["delivery_id"])
        self.assertEqual(delivery.status, EmailDeliveryStatus.SENT)
        self.assertEqual(delivery.attempts.count(), 1)

    def test_resend_temporary_failure_triggers_gmail_fallback(self):
        resend = self._mock_provider(
            "resend",
            ProviderResult(
                success=False,
                provider="resend",
                error_code="resend_http_503",
                error_message="Service unavailable",
                permanent=False,
                http_status=503,
            ),
        )
        gmail = self._mock_provider(
            "gmail",
            ProviderResult(success=True, provider="gmail", message_id="<fallback1@teamflow.local>"),
        )
        manager = EmailServiceManager(providers={"resend": resend, "gmail": gmail})

        res = manager.send_email(
            recipient_email="member@teamflow.local",
            email_type=EmailType.TASK_ASSIGNMENT,
            subject="Assigned task",
            text_body="Task assigned",
            skip_rate_limit=True,
        )
        self.assertTrue(res["success"])
        self.assertEqual(res["provider"], "gmail")
        self.assertTrue(res["fallback_used"])
        delivery = EmailDelivery.objects.get(id=res["delivery_id"])
        self.assertEqual(delivery.status, EmailDeliveryStatus.SENT)
        self.assertEqual(delivery.attempt_count, 2)
        self.assertEqual(list(delivery.attempts.values_list("provider", flat=True)), ["resend", "gmail"])

    def test_permanent_invalid_recipient_skips_fallback_and_retries(self):
        resend = self._mock_provider(
            "resend",
            ProviderResult(
                success=False,
                provider="resend",
                error_code="resend_http_422",
                error_message="Invalid `to` address",
                permanent=True,
                recipient_permanent=True,
                http_status=422,
            ),
        )
        gmail = self._mock_provider(
            "gmail", ProviderResult(success=True, provider="gmail", message_id="<never@tf>")
        )
        manager = EmailServiceManager(providers={"resend": resend, "gmail": gmail})

        res = manager.send_email(
            recipient_email="invalid-box@example.com",
            email_type=EmailType.NOTIFICATION,
            subject="Hello",
            text_body="Hi",
            skip_rate_limit=True,
        )
        self.assertFalse(res["success"])
        self.assertEqual(res["status"], EmailDeliveryStatus.PERMANENT_FAILURE)
        self.assertFalse(res["retryable"])
        gmail.send.assert_not_called()

    def test_both_providers_temporary_failure_schedules_retry(self):
        resend = self._mock_provider(
            "resend",
            ProviderResult(success=False, provider="resend", error_code="resend_timeout", permanent=False),
        )
        gmail = self._mock_provider(
            "gmail",
            ProviderResult(success=False, provider="gmail", error_code="gmail_network_error", permanent=False),
        )
        manager = EmailServiceManager(providers={"resend": resend, "gmail": gmail})

        res = manager.send_email(
            recipient_email="member@teamflow.local",
            email_type=EmailType.MEETING_REMINDER,
            subject="Reminder",
            text_body="Starts in 15m",
            skip_rate_limit=True,
        )
        self.assertFalse(res["success"])
        self.assertEqual(res["status"], EmailDeliveryStatus.FAILED)
        self.assertTrue(res["retryable"])
        delivery = EmailDelivery.objects.get(id=res["delivery_id"])
        self.assertIsNotNone(delivery.next_retry_at)

    def test_all_13_email_services_and_templates_render(self):
        fake_user = SimpleNamespace(id=99, email="member@teamflow.local", full_name="Member User")
        with patch("apps.notifications.email.services.get_email_service_manager") as mock_get_mgr:
            mgr = EmailServiceManager(
                providers={
                    "resend": self._mock_provider(
                        "resend", ProviderResult(success=True, provider="resend", message_id="em_tpl")
                    ),
                    "gmail": self._mock_provider(
                        "gmail", ProviderResult(success=True, provider="gmail", message_id="<g@tf>")
                    ),
                }
            )
            mock_get_mgr.return_value = mgr

            calls = [
                send_signup_verification_email(fake_user, "raw_verify_tok_123", async_send=False),
                send_otp_verification_email("member@teamflow.local", "492817", async_send=False),
                send_password_reset_email(fake_user, "raw_reset_tok_456", async_send=False),
                send_welcome_email(fake_user, organization_name="EmailTest Org", async_send=False),
                send_login_security_alert_email(fake_user, ip_address="203.0.113.1", async_send=False),
                send_team_invitation_email(
                    "member@teamflow.local",
                    inviter_name="Admin",
                    team_name="Core",
                    organization_name="EmailTest Org",
                    async_send=False,
                ),
                send_project_invitation_email(
                    "member@teamflow.local",
                    inviter_name="Admin",
                    project_name="TeamFlow",
                    organization_name="EmailTest Org",
                    async_send=False,
                ),
                send_task_assignment_email(
                    "member@teamflow.local", task_key="TF-1", task_title="Ship email", async_send=False
                ),
                send_task_update_email(
                    "member@teamflow.local",
                    task_key="TF-1",
                    task_title="Ship email",
                    update_summary="Moved to In Review",
                    async_send=False,
                ),
                send_meeting_invitation_email(
                    "member@teamflow.local",
                    meeting_title="Weekly Sync",
                    start_label="2026-12-26 10:00 UTC",
                    async_send=False,
                ),
                send_meeting_reminder_email(
                    "member@teamflow.local",
                    meeting_title="Weekly Sync",
                    start_label="2026-12-26 10:00 UTC",
                    async_send=False,
                ),
                send_account_security_alert_email(
                    fake_user,
                    subject="Security update",
                    heading="Password changed",
                    alert_summary="Your password was updated.",
                    async_send=False,
                ),
            ]
            for r in calls:
                self.assertTrue(r["success"])

            # Verify raw tokens/OTP never persisted in EmailDelivery metadata or subject
            for delivery in EmailDelivery.objects.all():
                blob = json.dumps(delivery.metadata) + delivery.subject + delivery.error_message
                self.assertNotIn("raw_verify_tok_123", blob)
                self.assertNotIn("raw_reset_tok_456", blob)
                self.assertNotIn("492817", blob)

    def test_send_notification_email_task_delegates_to_manager(self):
        NotificationPreference.objects.create(
            organization_membership=self.member_membership,
            category=NotificationCategory.TASK,
            in_app_enabled=True,
            email_enabled=True,
        )
        notif = Notification.objects.create(
            organization=self.org,
            recipient=self.member_membership,
            notification_type="TASK_ASSIGNED",
            category=NotificationCategory.TASK,
            title="New task assigned",
            message="You were assigned TF-42",
            action_url="/tasks/42",
        )
        mgr = EmailServiceManager(
            providers={
                "resend": self._mock_provider(
                    "resend", ProviderResult(success=True, provider="resend", message_id="em_notif_42")
                )
            }
        )
        with patch("apps.notifications.email.services.get_email_service_manager", return_value=mgr):
            outcome = send_notification_email.run(notif.id)
        self.assertEqual(outcome, "sent")
        nd = NotificationDelivery.objects.get(notification=notif, delivery_channel=DeliveryChannel.EMAIL)
        self.assertEqual(nd.status, DeliveryStatus.SENT)

    def test_send_email_task_skips_permanent_failure(self):
        delivery = EmailDelivery.objects.create(
            recipient_email="bad@example.com",
            email_type=EmailType.NOTIFICATION,
            subject="Skipped",
            status=EmailDeliveryStatus.PERMANENT_FAILURE,
        )
        self.assertEqual(send_email_task.run(delivery.id), "permanent_failure")

    def test_resend_webhook_updates_delivery_status(self):
        delivery = EmailDelivery.objects.create(
            recipient_email="member@teamflow.local",
            email_type=EmailType.WELCOME,
            subject="Welcome",
            provider="resend",
            provider_message_id="em_hook_99",
            status=EmailDeliveryStatus.SENT,
        )
        secret = "whsec_" + base64.b64encode(b"testwebhooksecret123").decode("ascii")
        payload = json.dumps({"type": "email.delivered", "data": {"email_id": "em_hook_99"}}).encode("utf-8")
        ts = str(int(time.time()))
        sig = _sign_svix(secret, "svix_msg_1", ts, payload)

        client = APIClient()
        bad_resp = client.post(
            "/api/email/webhooks/resend/",
            data=payload,
            content_type="application/json",
            HTTP_SVIX_ID="svix_msg_1",
            HTTP_SVIX_TIMESTAMP=ts,
            HTTP_SVIX_SIGNATURE="v1,wrong",
        )
        self.assertEqual(bad_resp.status_code, 401)

        ok_resp = client.post(
            "/api/email/webhooks/resend/",
            data=payload,
            content_type="application/json",
            HTTP_SVIX_ID="svix_msg_1",
            HTTP_SVIX_TIMESTAMP=ts,
            HTTP_SVIX_SIGNATURE=sig,
        )
        self.assertEqual(ok_resp.status_code, 200)
        delivery.refresh_from_db()
        self.assertEqual(delivery.status, EmailDeliveryStatus.DELIVERED)
        self.assertIsNotNone(delivery.delivered_at)

    def test_admin_endpoints_enforce_rbac_and_hide_secrets(self):
        client = APIClient()
        # Unauthenticated rejected
        self.assertIn(client.get("/api/email/admin/status/").status_code, (401, 403))

        # Regular employee rejected
        client.force_authenticate(user=self.member_user)
        self.assertEqual(client.get("/api/email/admin/status/").status_code, 403)

        # Admin allowed & response contains zero secrets
        client.force_authenticate(user=self.admin_user)
        status_resp = client.get("/api/email/admin/status/")
        self.assertEqual(status_resp.status_code, 200)
        body_text = json.dumps(status_resp.data)
        self.assertNotIn("re_mocked_key_12345", body_text)
        self.assertNotIn("mock-app-password", body_text)
        self.assertNotIn("testwebhooksecret123", body_text)
        self.assertEqual(status_resp.data["primary_provider"], "resend")
        self.assertEqual(status_resp.data["fallback_provider"], "gmail")

        list_resp = client.get("/api/email/admin/deliveries/")
        self.assertEqual(list_resp.status_code, 200)
        self.assertIn("results", list_resp.data)

    def test_provider_health_never_exposes_credentials(self):
        health = get_provider_health()
        serialized = json.dumps(health)
        self.assertNotIn("re_mocked_key_12345", serialized)
        self.assertNotIn("mock-app-password", serialized)
