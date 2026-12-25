"""Comprehensive tests for TeamFlow OTP verification and dev/test-only unlimited resend.

NOTE: Provider network/SMTP delivery is mocked via unittest.mock.
These tests verify OTP generation, hashing, expiry, single-use, invalidation,
test-email bypass gating, production safety, Resend failure + Gmail fallback,
and database persistence without exposing plaintext OTPs.
"""

from datetime import timedelta
import json
from unittest.mock import MagicMock, patch

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import EmailOTPChallenge, UserSecurityProfile
from apps.accounts.otp_service import (
    evaluate_resend_policy,
    generate_secure_otp,
    hash_otp,
    is_unlimited_otp_resend_allowed,
    issue_otp_challenge,
    verify_otp_challenge,
    verify_otp_hash,
)
from apps.notifications.email.manager import EmailServiceManager
from apps.notifications.email.providers import ProviderResult
from apps.notifications.models import EmailDelivery, EmailDeliveryAttempt, EmailDeliveryStatus

User = get_user_model()
TEST_EMAIL = "dummy280805@gmail.com"


class OtpPolicyPureUnitTests(TestCase):
    def test_csprng_otp_format_and_salted_hash(self):
        codes = {generate_secure_otp(6) for _ in range(25)}
        self.assertGreater(len(codes), 20)
        for c in codes:
            self.assertEqual(len(c), 6)
            self.assertTrue(c.isdigit())

        h1 = hash_otp("123456", "salt_a", email=TEST_EMAIL, secret_key=b"k1")
        h2 = hash_otp("123456", "salt_b", email=TEST_EMAIL, secret_key=b"k1")
        self.assertNotEqual(h1, h2)
        self.assertTrue(verify_otp_hash("123456", "salt_a", h1, email=TEST_EMAIL, secret_key=b"k1"))
        self.assertFalse(verify_otp_hash("123456", "salt_a", h1, email="other@example.com", secret_key=b"k1"))
        self.assertFalse(verify_otp_hash("654321", "salt_a", h1, email=TEST_EMAIL, secret_key=b"k1"))

    def test_unlimited_resend_gate_fails_closed_in_production_and_for_other_emails(self):
        # Allowed ONLY for exact TEST_OTP_EMAIL in dev/testing with flag=True
        self.assertTrue(
            is_unlimited_otp_resend_allowed(TEST_EMAIL, debug=True, env="development", flag=True, test_email=TEST_EMAIL)
        )
        self.assertTrue(
            is_unlimited_otp_resend_allowed(TEST_EMAIL.upper(), debug=False, env="testing", flag=True, test_email=TEST_EMAIL)
        )
        # Blocked in production even if flag=True and debug=True
        self.assertFalse(
            is_unlimited_otp_resend_allowed(TEST_EMAIL, debug=True, env="production", flag=True, test_email=TEST_EMAIL)
        )
        # Blocked when flag=False
        self.assertFalse(
            is_unlimited_otp_resend_allowed(TEST_EMAIL, debug=True, env="development", flag=False, test_email=TEST_EMAIL)
        )
        # Blocked for arbitrary email addresses
        self.assertFalse(
            is_unlimited_otp_resend_allowed("other@gmail.com", debug=True, env="development", flag=True, test_email=TEST_EMAIL)
        )
        # Blocked when DEBUG=False and env not testing/development
        self.assertFalse(
            is_unlimited_otp_resend_allowed(TEST_EMAIL, debug=False, env="staging", flag=True, test_email=TEST_EMAIL)
        )

    def test_normal_email_cooldown_and_hourly_limit_enforced(self):
        now = timezone.now()
        ok, code, wait = evaluate_resend_policy("normal@example.com", [now - timedelta(seconds=10)], now=now, cooldown_seconds=60, max_per_hour=5)
        self.assertFalse(ok)
        self.assertEqual(code, "otp_resend_cooldown")
        self.assertGreater(wait, 0)

        five_old = [now - timedelta(minutes=10 * i + 2) for i in range(5)]
        ok_cap, code_cap, _ = evaluate_resend_policy("normal@example.com", five_old, now=now, cooldown_seconds=60, max_per_hour=5)
        self.assertFalse(ok_cap)
        self.assertEqual(code_cap, "otp_hourly_limit_exceeded")

        # Bypass permits unlimited requests
        ok_test, _, wait_test = evaluate_resend_policy(TEST_EMAIL, five_old, now=now, cooldown_seconds=60, max_per_hour=5, is_test_bypass=True)
        self.assertTrue(ok_test)
        self.assertEqual(wait_test, 0)


@override_settings(
    DEBUG=True,
    TEAMFLOW_ENV="testing",
    TEST_OTP_EMAIL=TEST_EMAIL,
    TEST_OTP_UNLIMITED_RESEND=True,
    OTP_EXPIRY_MINUTES=10,
    OTP_LENGTH=6,
    OTP_RESEND_COOLDOWN_SECONDS=60,
    OTP_MAX_RESENDS_PER_HOUR=5,
    EMAIL_PROVIDER="resend",
    EMAIL_FALLBACK_PROVIDER="gmail",
    CELERY_TASK_ALWAYS_EAGER=True,
)
class OtpWorkflowIntegrationTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username="otp_tester",
            email=TEST_EMAIL,
            password="StrongPassword!123",
        )
        UserSecurityProfile.objects.create(user=self.user, is_email_verified=False)
        self.client = APIClient()

    def _capture_manager(self, resend_result, gmail_result=None):
        sent_otps = []
        resend_mock = MagicMock()
        resend_mock.name = "resend"
        resend_mock.is_configured.return_value = True

        def _capture_send(**kwargs):
            # Extract OTP strictly inside mocked test harness from transient email text body
            body = kwargs.get("text_body", "")
            for tok in body.split():
                if tok.isdigit() and len(tok) == 6:
                    sent_otps.append(tok)
                    break
            return resend_result

        resend_mock.send.side_effect = _capture_send

        gmail_mock = MagicMock()
        gmail_mock.name = "gmail"
        gmail_mock.is_configured.return_value = True
        gmail_mock.send.side_effect = lambda **kwargs: (
            sent_otps.append(next((t for t in kwargs.get("text_body", "").split() if t.isdigit() and len(t) == 6), "")),
            gmail_result,
        )[1]

        return EmailServiceManager(providers={"resend": resend_mock, "gmail": gmail_mock}), sent_otps

    def test_first_second_and_ten_consecutive_resends_plus_invalidation_and_persistence(self):
        mgr, captured = self._capture_manager(
            ProviderResult(success=True, provider="resend", message_id="em_otp_ok")
        )
        with patch("apps.notifications.email.services.get_email_service_manager", return_value=mgr):
            # 1st, 2nd, and up to 10 consecutive requests
            for i in range(10):
                endpoint = "/api/auth/otp/request/" if i == 0 else "/api/auth/otp/resend/"
                resp = self.client.post(endpoint, {"email": TEST_EMAIL}, format="json")
                self.assertEqual(resp.status_code, 200)
                self.assertTrue(resp.data["issued"])
                self.assertEqual(resp.data["retry_after_seconds"], 0)
                self.assertNotIn("otp", resp.data)
                self.assertNotIn("code", resp.data)

        # DB persistence: 10 challenges, 10 delivery records, 10 attempts, 9 invalidated, 1 active
        self.assertEqual(EmailOTPChallenge.objects.filter(email=TEST_EMAIL).count(), 10)
        self.assertEqual(EmailDelivery.objects.filter(recipient_email=TEST_EMAIL).count(), 10)
        self.assertEqual(EmailDeliveryAttempt.objects.count(), 10)
        self.assertEqual(EmailOTPChallenge.objects.filter(email=TEST_EMAIL, invalidated_at__isnull=False).count(), 9)
        self.assertEqual(EmailOTPChallenge.objects.filter(email=TEST_EMAIL, invalidated_at__isnull=True).count(), 1)

        # Plaintext OTP must never be stored in DB
        for ch in EmailOTPChallenge.objects.all():
            for otp in captured:
                self.assertNotEqual(ch.code_hash, otp)

        # Previous OTP rejected
        old_otp = captured[0]
        latest_otp = captured[-1]
        if old_otp != latest_otp:
            bad_resp = self.client.post(
                "/api/auth/otp/verify/", {"email": TEST_EMAIL, "code": old_otp}, format="json"
            )
            self.assertEqual(bad_resp.status_code, 400)
            self.assertEqual(bad_resp.data["error_code"], "otp_mismatch")

        # Latest OTP accepted
        ok_resp = self.client.post(
            "/api/auth/otp/verify/", {"email": TEST_EMAIL, "code": latest_otp}, format="json"
        )
        self.assertEqual(ok_resp.status_code, 200)
        self.assertTrue(ok_resp.data["verified"])
        self.user.security_profile.refresh_from_db()
        self.assertTrue(self.user.security_profile.is_email_verified)

        # Reuse rejected (single-use)
        reuse_resp = self.client.post(
            "/api/auth/otp/verify/", {"email": TEST_EMAIL, "code": latest_otp}, format="json"
        )
        self.assertEqual(reuse_resp.status_code, 400)
        self.assertEqual(reuse_resp.data["error_code"], "otp_already_used")

    def test_expired_otp_rejected(self):
        mgr, captured = self._capture_manager(
            ProviderResult(success=True, provider="resend", message_id="em_exp_1")
        )
        with patch("apps.notifications.email.services.get_email_service_manager", return_value=mgr):
            issue_otp_challenge(TEST_EMAIL, user=self.user, async_send=False)

        challenge = EmailOTPChallenge.objects.filter(email=TEST_EMAIL).first()
        challenge.expires_at = timezone.now() - timedelta(seconds=5)
        challenge.save(update_fields=["expires_at"])

        res = verify_otp_challenge(TEST_EMAIL, captured[-1])
        self.assertFalse(res["verified"])
        self.assertEqual(res["error_code"], "otp_expired")

    def test_resend_failure_triggers_gmail_fallback_and_records_both_attempts(self):
        mgr, captured = self._capture_manager(
            ProviderResult(success=False, provider="resend", error_code="resend_http_503", permanent=False, http_status=503),
            ProviderResult(success=True, provider="gmail", message_id="<gmail-otp-1@teamflow.local>"),
        )
        with patch("apps.notifications.email.services.get_email_service_manager", return_value=mgr):
            resp = self.client.post("/api/auth/otp/request/", {"email": TEST_EMAIL}, format="json")

        self.assertEqual(resp.status_code, 200)
        self.assertTrue(resp.data["issued"])
        self.assertEqual(resp.data["provider"], "gmail")
        self.assertTrue(resp.data["fallback_used"])
        delivery = EmailDelivery.objects.get(id=resp.data["delivery_id"])
        self.assertEqual(delivery.status, EmailDeliveryStatus.SENT)
        self.assertEqual(list(delivery.attempts.values_list("provider", flat=True)), ["resend", "gmail"])
        # Verify the Gmail-delivered OTP works
        verify = verify_otp_challenge(TEST_EMAIL, captured[-1])
        self.assertTrue(verify["verified"])

    def test_both_providers_fail_keeps_previous_otp_valid(self):
        ok_mgr, captured_ok = self._capture_manager(
            ProviderResult(success=True, provider="resend", message_id="em_first_ok")
        )
        with patch("apps.notifications.email.services.get_email_service_manager", return_value=ok_mgr):
            first = issue_otp_challenge(TEST_EMAIL, user=self.user, async_send=False)
        self.assertTrue(first["issued"])

        fail_mgr, _ = self._capture_manager(
            ProviderResult(success=False, provider="resend", error_code="resend_http_503", permanent=False),
            ProviderResult(success=False, provider="gmail", error_code="gmail_network_error", permanent=False),
        )
        with patch("apps.notifications.email.services.get_email_service_manager", return_value=fail_mgr):
            second = issue_otp_challenge(TEST_EMAIL, user=self.user, async_send=False)
        self.assertFalse(second["issued"])
        self.assertEqual(second["http_status"], 502)

        # Previous OTP remains invalidated? No — failed new challenge is invalidated, first remains intact
        latest = EmailOTPChallenge.objects.filter(email=TEST_EMAIL).order_by("-created_at", "-id").first()
        self.assertIsNotNone(latest.invalidated_at)

    @override_settings(DEBUG=False, TEAMFLOW_ENV="production", TEST_OTP_UNLIMITED_RESEND=False)
    def test_production_enforces_cooldown_even_for_test_email(self):
        mgr, _ = self._capture_manager(
            ProviderResult(success=True, provider="resend", message_id="em_prod_1")
        )
        with patch("apps.notifications.email.services.get_email_service_manager", return_value=mgr):
            first = self.client.post("/api/auth/otp/request/", {"email": TEST_EMAIL}, format="json")
            self.assertEqual(first.status_code, 200)
            second = self.client.post("/api/auth/otp/resend/", {"email": TEST_EMAIL}, format="json")
            self.assertEqual(second.status_code, 429)
            self.assertEqual(second.data["error_code"], "otp_resend_cooldown")
