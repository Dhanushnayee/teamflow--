from urllib.parse import urlparse

from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import Q

from apps.organizations.models import Organization, OrganizationMembership


class NotificationCategory(models.TextChoices):
    TASK = "TASK", "Task"
    PROJECT = "PROJECT", "Project"
    TEAM = "TEAM", "Team"
    CHAT = "CHAT", "Chat"
    CALENDAR = "CALENDAR", "Calendar"
    MEETING = "MEETING", "Meeting"
    ORGANIZATION = "ORGANIZATION", "Organization"
    SYSTEM = "SYSTEM", "System"


class NotificationPriority(models.TextChoices):
    LOW = "LOW", "Low"
    NORMAL = "NORMAL", "Normal"
    HIGH = "HIGH", "High"
    URGENT = "URGENT", "Urgent"


class DeliveryChannel(models.TextChoices):
    IN_APP = "IN_APP", "In-App"
    EMAIL = "EMAIL", "Email"


class DeliveryStatus(models.TextChoices):
    PENDING = "PENDING", "Pending"
    SENT = "SENT", "Sent"
    FAILED = "FAILED", "Failed"
    SKIPPED = "SKIPPED", "Skipped"


DEFAULT_EMAIL_ENABLED_CATEGORIES = {
    NotificationCategory.TASK,
    NotificationCategory.PROJECT,
    NotificationCategory.CALENDAR,
    NotificationCategory.MEETING,
    NotificationCategory.ORGANIZATION,
}


def validate_safe_action_url(value):
    """Allow safe relative app routes or http/https URLs only."""
    if not value:
        return ""
    cleaned = str(value).strip()
    if cleaned.startswith("/") and not cleaned.startswith("//"):
        return cleaned
    parsed = urlparse(cleaned)
    if parsed.scheme in ("http", "https") and parsed.netloc:
        return cleaned
    raise ValidationError("Action URL must be a relative path or an http(s) URL.")


class Notification(models.Model):
    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="notifications",
    )
    recipient = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.CASCADE,
        related_name="notifications_received",
    )
    sender = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="notifications_sent",
    )
    notification_type = models.CharField(max_length=80)
    category = models.CharField(
        max_length=20,
        choices=NotificationCategory.choices,
        default=NotificationCategory.SYSTEM,
    )
    title = models.CharField(max_length=180)
    message = models.TextField(blank=True, default="")
    related_object_type = models.CharField(max_length=60, blank=True, default="")
    related_object_id = models.CharField(max_length=60, blank=True, default="")
    action_url = models.CharField(
        max_length=255,
        blank=True,
        default="",
        validators=[validate_safe_action_url],
    )
    priority = models.CharField(
        max_length=10,
        choices=NotificationPriority.choices,
        default=NotificationPriority.NORMAL,
    )
    is_read = models.BooleanField(default=False)
    read_at = models.DateTimeField(null=True, blank=True)
    is_archived = models.BooleanField(default=False)
    archived_at = models.DateTimeField(null=True, blank=True)
    dedup_key = models.CharField(max_length=160, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "teamflow_notifications"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["recipient"], name="tf_notif_recipient_idx"),
            models.Index(fields=["organization"], name="tf_notif_org_idx"),
            models.Index(fields=["is_read"], name="tf_notif_is_read_idx"),
            models.Index(fields=["category"], name="tf_notif_category_idx"),
            models.Index(fields=["created_at"], name="tf_notif_created_idx"),
            models.Index(
                fields=["recipient", "is_read", "is_archived", "-created_at"],
                name="tf_notif_inbox_idx",
            ),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=["recipient", "dedup_key"],
                condition=Q(dedup_key__isnull=False) & ~Q(dedup_key=""),
                name="tf_notif_unique_dedup_per_recipient",
            ),
        ]

    def __str__(self):
        return f"[{self.category}] {self.title} -> {self.recipient_id}"


class NotificationPreference(models.Model):
    organization_membership = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.CASCADE,
        related_name="notification_preferences",
    )
    category = models.CharField(
        max_length=20,
        choices=NotificationCategory.choices,
    )
    in_app_enabled = models.BooleanField(default=True)
    email_enabled = models.BooleanField(default=False)
    # Reserved for future mobile/web push integration; hidden in UI until implemented
    push_enabled = models.BooleanField(default=False)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "teamflow_notification_preferences"
        constraints = [
            models.UniqueConstraint(
                fields=["organization_membership", "category"],
                name="tf_notif_pref_unique_member_category",
            ),
        ]

    def __str__(self):
        return f"{self.organization_membership_id}:{self.category}"


class NotificationDelivery(models.Model):
    notification = models.ForeignKey(
        Notification,
        on_delete=models.CASCADE,
        related_name="deliveries",
    )
    delivery_channel = models.CharField(
        max_length=16,
        choices=DeliveryChannel.choices,
    )
    status = models.CharField(
        max_length=16,
        choices=DeliveryStatus.choices,
        default=DeliveryStatus.PENDING,
    )
    attempts = models.PositiveIntegerField(default=0)
    last_attempt_at = models.DateTimeField(null=True, blank=True)
    delivered_at = models.DateTimeField(null=True, blank=True)
    error_message = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "teamflow_notification_deliveries"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["notification", "delivery_channel"],
                name="tf_notif_delivery_unique_channel",
            ),
        ]

    def __str__(self):
        return f"{self.notification_id}:{self.delivery_channel}:{self.status}"


class EmailProviderChoice(models.TextChoices):
    RESEND = "resend", "Resend"
    GMAIL = "gmail", "Gmail SMTP"


class EmailType(models.TextChoices):
    SIGNUP_VERIFICATION = "signup_verification", "Signup Verification"
    OTP_VERIFICATION = "otp_verification", "OTP Verification"
    PASSWORD_RESET = "password_reset", "Password Reset"
    WELCOME = "welcome", "Welcome"
    LOGIN_SECURITY_ALERT = "login_security_alert", "Login Security Alert"
    TEAM_INVITATION = "team_invitation", "Team Invitation"
    PROJECT_INVITATION = "project_invitation", "Project Invitation"
    TASK_ASSIGNMENT = "task_assignment", "Task Assignment"
    TASK_UPDATE = "task_update", "Task Update"
    MEETING_INVITATION = "meeting_invitation", "Meeting Invitation"
    MEETING_REMINDER = "meeting_reminder", "Meeting Reminder"
    NOTIFICATION = "notification", "Notification"
    ACCOUNT_SECURITY_ALERT = "account_security_alert", "Account Security Alert"


class EmailDeliveryStatus(models.TextChoices):
    PENDING = "pending", "Pending"
    QUEUED = "queued", "Queued"
    SENT = "sent", "Sent"
    DELIVERED = "delivered", "Delivered"
    BOUNCED = "bounced", "Bounced"
    FAILED = "failed", "Failed"
    PERMANENT_FAILURE = "permanent_failure", "Permanent Failure"
    SKIPPED = "skipped", "Skipped"


class EmailDelivery(models.Model):
    """
    Centralized delivery tracking record for all outbound TeamFlow emails.
    Never stores passwords, OTPs, reset/verification tokens, or API keys.
    """

    organization = models.ForeignKey(
        Organization,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="email_deliveries",
    )
    recipient_membership = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="email_deliveries",
    )
    notification = models.ForeignKey(
        Notification,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="email_deliveries",
    )
    recipient_email = models.EmailField(max_length=254)
    email_type = models.CharField(
        max_length=40,
        choices=EmailType.choices,
        default=EmailType.NOTIFICATION,
    )
    subject = models.CharField(max_length=255, blank=True, default="")
    template_name = models.CharField(max_length=120, blank=True, default="")
    idempotency_key = models.CharField(max_length=180, null=True, blank=True)
    primary_provider = models.CharField(
        max_length=20,
        choices=EmailProviderChoice.choices,
        default=EmailProviderChoice.RESEND,
    )
    provider = models.CharField(
        max_length=20,
        choices=EmailProviderChoice.choices,
        blank=True,
        default="",
    )
    fallback_used = models.BooleanField(default=False)
    status = models.CharField(
        max_length=24,
        choices=EmailDeliveryStatus.choices,
        default=EmailDeliveryStatus.PENDING,
    )
    attempt_count = models.PositiveIntegerField(default=0)
    max_attempts = models.PositiveIntegerField(default=3)
    provider_message_id = models.CharField(max_length=180, blank=True, default="")
    error_code = models.CharField(max_length=80, blank=True, default="")
    error_message = models.TextField(blank=True, default="")
    metadata = models.JSONField(default=dict, blank=True)
    next_retry_at = models.DateTimeField(null=True, blank=True)
    last_attempt_at = models.DateTimeField(null=True, blank=True)
    sent_at = models.DateTimeField(null=True, blank=True)
    delivered_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "teamflow_email_deliveries"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["recipient_email"], name="tf_email_recipient_idx"),
            models.Index(fields=["email_type"], name="tf_email_type_idx"),
            models.Index(fields=["provider"], name="tf_email_provider_idx"),
            models.Index(fields=["status"], name="tf_email_status_idx"),
            models.Index(fields=["provider_message_id"], name="tf_email_msgid_idx"),
            models.Index(fields=["created_at"], name="tf_email_created_idx"),
            models.Index(fields=["status", "-created_at"], name="tf_email_status_created_idx"),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=["idempotency_key"],
                condition=Q(idempotency_key__isnull=False) & ~Q(idempotency_key=""),
                name="tf_email_unique_idempotency_key",
            ),
        ]

    def __str__(self):
        return f"{self.email_type}:{self.recipient_email}:{self.status}"


class EmailDeliveryAttempt(models.Model):
    """Per-provider attempt audit trail for retry and fallback observability."""

    delivery = models.ForeignKey(
        EmailDelivery,
        on_delete=models.CASCADE,
        related_name="attempts",
    )
    attempt_number = models.PositiveIntegerField(default=1)
    provider = models.CharField(max_length=20, choices=EmailProviderChoice.choices)
    status = models.CharField(max_length=24, choices=EmailDeliveryStatus.choices)
    provider_message_id = models.CharField(max_length=180, blank=True, default="")
    http_status = models.PositiveIntegerField(null=True, blank=True)
    error_code = models.CharField(max_length=80, blank=True, default="")
    error_message = models.TextField(blank=True, default="")
    latency_ms = models.PositiveIntegerField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "teamflow_email_delivery_attempts"
        ordering = ["attempt_number", "created_at"]
        indexes = [
            models.Index(fields=["delivery", "attempt_number"], name="tf_email_att_deliv_idx"),
            models.Index(fields=["provider", "status"], name="tf_email_att_prov_idx"),
        ]

    def __str__(self):
        return f"delivery={self.delivery_id} #{self.attempt_number} {self.provider}:{self.status}"
