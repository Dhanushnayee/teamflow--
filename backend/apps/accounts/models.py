"""Phase 20 Authentication, Session, Token & Security Audit models (MySQL-compatible).

Reuses Django's built-in AUTH_USER_MODEL and apps.organizations.OrganizationMembership.
Does NOT create duplicate user or organization membership tables.
"""
from django.conf import settings
from django.db import models


class UserSecurityProfile(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="security_profile",
    )
    is_email_verified = models.BooleanField(default=False, db_index=True)
    email_verified_at = models.DateTimeField(null=True, blank=True)
    is_demo = models.BooleanField(default=False, db_index=True)
    demo_key = models.CharField(max_length=24, blank=True, default="")
    failed_login_attempts = models.PositiveIntegerField(default=0)
    locked_until = models.DateTimeField(null=True, blank=True, db_index=True)
    last_password_change_at = models.DateTimeField(null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "teamflow_user_security_profiles"

    def __str__(self):
        return f"SecurityProfile({self.user_id})"


class AuthSession(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="auth_sessions",
    )
    family_id = models.CharField(max_length=64, db_index=True)
    jti = models.CharField(max_length=64, unique=True, db_index=True)
    token_hash = models.CharField(max_length=64, db_index=True)
    remember_me = models.BooleanField(default=False)
    user_agent = models.CharField(max_length=255, blank=True, default="")
    ip_address = models.CharField(max_length=64, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    last_used_at = models.DateTimeField(auto_now=True)
    expires_at = models.DateTimeField(db_index=True)
    revoked_at = models.DateTimeField(null=True, blank=True, db_index=True)
    revoke_reason = models.CharField(max_length=40, blank=True, default="")
    replaced_by_jti = models.CharField(max_length=64, blank=True, default="")

    class Meta:
        db_table = "teamflow_auth_sessions"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["user", "revoked_at", "expires_at"], name="tf_sess_active_idx"),
            models.Index(fields=["family_id", "revoked_at"], name="tf_sess_family_idx"),
        ]


class EmailVerificationToken(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="email_verification_tokens",
    )
    token_hash = models.CharField(max_length=64, unique=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField(db_index=True)
    used_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "teamflow_email_verification_tokens"
        indexes = [
            models.Index(fields=["user", "used_at"], name="tf_ev_user_used_idx"),
        ]


class PasswordResetToken(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="password_reset_tokens",
    )
    token_hash = models.CharField(max_length=64, unique=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField(db_index=True)
    used_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "teamflow_password_reset_tokens"
        indexes = [
            models.Index(fields=["user", "used_at"], name="tf_pr_user_used_idx"),
        ]


class SecurityAuditLog(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="security_audit_logs",
    )
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="acted_security_audit_logs",
    )
    organization = models.ForeignKey(
        "organizations.Organization",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="security_audit_logs",
    )
    action = models.CharField(max_length=64, db_index=True)
    ip_address = models.CharField(max_length=64, blank=True, default="")
    metadata = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "teamflow_security_audit_logs"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["user", "-created_at"], name="tf_sec_audit_user_idx"),
            models.Index(fields=["organization", "-created_at"], name="tf_sec_audit_org_idx"),
        ]


class OtpPurpose(models.TextChoices):
    EMAIL_VERIFICATION = "email_verification", "Email Verification"
    LOGIN_VERIFICATION = "login_verification", "Login Verification"
    PASSWORD_RESET = "password_reset", "Password Reset"


class EmailOTPChallenge(models.Model):
    """
    One-time password challenge for email/login/reset verification (MySQL-compatible).
    Never stores plaintext OTP codes — only salted HMAC-SHA256 digests.
    Links directly to EmailDelivery to record delivery attempts and provider responses.
    """

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="email_otp_challenges",
    )
    email = models.EmailField(max_length=254, db_index=True)
    purpose = models.CharField(
        max_length=32,
        choices=OtpPurpose.choices,
        default=OtpPurpose.EMAIL_VERIFICATION,
    )
    code_hash = models.CharField(max_length=64)
    salt = models.CharField(max_length=32)
    expires_at = models.DateTimeField(db_index=True)
    consumed_at = models.DateTimeField(null=True, blank=True, db_index=True)
    invalidated_at = models.DateTimeField(null=True, blank=True, db_index=True)
    failed_attempts = models.PositiveIntegerField(default=0)
    max_attempts = models.PositiveIntegerField(default=5)
    delivery = models.ForeignKey(
        "notifications.EmailDelivery",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="otp_challenges",
    )
    is_test_bypass = models.BooleanField(default=False)
    request_ip = models.CharField(max_length=64, blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "teamflow_email_otp_challenges"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["email", "purpose", "-created_at"], name="tf_otp_email_purpose_idx"),
            models.Index(
                fields=["email", "purpose", "consumed_at", "invalidated_at"],
                name="tf_otp_active_lookup_idx",
            ),
        ]

    def __str__(self):
        return f"OTP({self.purpose}, {self.email}, id={self.pk})"
