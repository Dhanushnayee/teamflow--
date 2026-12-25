from django.db import migrations, models
import django.db.models.deletion
from django.db.models import Q


class Migration(migrations.Migration):

    dependencies = [
        ("notifications", "0001_initial"),
        ("organizations", "0001_initial"),
    ]

    operations = [
        migrations.CreateModel(
            name="EmailDelivery",
            fields=[
                (
                    "id",
                    models.BigAutoField(
                        auto_created=True,
                        primary_key=True,
                        serialize=False,
                        verbose_name="ID",
                    ),
                ),
                ("recipient_email", models.EmailField(max_length=254)),
                (
                    "email_type",
                    models.CharField(
                        choices=[
                            ("signup_verification", "Signup Verification"),
                            ("otp_verification", "OTP Verification"),
                            ("password_reset", "Password Reset"),
                            ("welcome", "Welcome"),
                            ("login_security_alert", "Login Security Alert"),
                            ("team_invitation", "Team Invitation"),
                            ("project_invitation", "Project Invitation"),
                            ("task_assignment", "Task Assignment"),
                            ("task_update", "Task Update"),
                            ("meeting_invitation", "Meeting Invitation"),
                            ("meeting_reminder", "Meeting Reminder"),
                            ("notification", "Notification"),
                            ("account_security_alert", "Account Security Alert"),
                        ],
                        default="notification",
                        max_length=40,
                    ),
                ),
                ("subject", models.CharField(blank=True, default="", max_length=255)),
                ("template_name", models.CharField(blank=True, default="", max_length=120)),
                ("idempotency_key", models.CharField(blank=True, max_length=180, null=True)),
                (
                    "primary_provider",
                    models.CharField(
                        choices=[("resend", "Resend"), ("gmail", "Gmail SMTP")],
                        default="resend",
                        max_length=20,
                    ),
                ),
                (
                    "provider",
                    models.CharField(
                        blank=True,
                        choices=[("resend", "Resend"), ("gmail", "Gmail SMTP")],
                        default="",
                        max_length=20,
                    ),
                ),
                ("fallback_used", models.BooleanField(default=False)),
                (
                    "status",
                    models.CharField(
                        choices=[
                            ("pending", "Pending"),
                            ("queued", "Queued"),
                            ("sent", "Sent"),
                            ("delivered", "Delivered"),
                            ("bounced", "Bounced"),
                            ("failed", "Failed"),
                            ("permanent_failure", "Permanent Failure"),
                            ("skipped", "Skipped"),
                        ],
                        default="pending",
                        max_length=24,
                    ),
                ),
                ("attempt_count", models.PositiveIntegerField(default=0)),
                ("max_attempts", models.PositiveIntegerField(default=3)),
                ("provider_message_id", models.CharField(blank=True, default="", max_length=180)),
                ("error_code", models.CharField(blank=True, default="", max_length=80)),
                ("error_message", models.TextField(blank=True, default="")),
                ("metadata", models.JSONField(blank=True, default=dict)),
                ("next_retry_at", models.DateTimeField(blank=True, null=True)),
                ("last_attempt_at", models.DateTimeField(blank=True, null=True)),
                ("sent_at", models.DateTimeField(blank=True, null=True)),
                ("delivered_at", models.DateTimeField(blank=True, null=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "notification",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="email_deliveries",
                        to="notifications.notification",
                    ),
                ),
                (
                    "organization",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="email_deliveries",
                        to="organizations.organization",
                    ),
                ),
                (
                    "recipient_membership",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="email_deliveries",
                        to="organizations.organizationmembership",
                    ),
                ),
            ],
            options={
                "db_table": "teamflow_email_deliveries",
                "ordering": ["-created_at"],
            },
        ),
        migrations.CreateModel(
            name="EmailDeliveryAttempt",
            fields=[
                (
                    "id",
                    models.BigAutoField(
                        auto_created=True,
                        primary_key=True,
                        serialize=False,
                        verbose_name="ID",
                    ),
                ),
                ("attempt_number", models.PositiveIntegerField(default=1)),
                (
                    "provider",
                    models.CharField(
                        choices=[("resend", "Resend"), ("gmail", "Gmail SMTP")],
                        max_length=20,
                    ),
                ),
                (
                    "status",
                    models.CharField(
                        choices=[
                            ("pending", "Pending"),
                            ("queued", "Queued"),
                            ("sent", "Sent"),
                            ("delivered", "Delivered"),
                            ("bounced", "Bounced"),
                            ("failed", "Failed"),
                            ("permanent_failure", "Permanent Failure"),
                            ("skipped", "Skipped"),
                        ],
                        max_length=24,
                    ),
                ),
                ("provider_message_id", models.CharField(blank=True, default="", max_length=180)),
                ("http_status", models.PositiveIntegerField(blank=True, null=True)),
                ("error_code", models.CharField(blank=True, default="", max_length=80)),
                ("error_message", models.TextField(blank=True, default="")),
                ("latency_ms", models.PositiveIntegerField(blank=True, null=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "delivery",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="attempts",
                        to="notifications.emaildelivery",
                    ),
                ),
            ],
            options={
                "db_table": "teamflow_email_delivery_attempts",
                "ordering": ["attempt_number", "created_at"],
            },
        ),
        migrations.AddIndex(
            model_name="emaildelivery",
            index=models.Index(fields=["recipient_email"], name="tf_email_recipient_idx"),
        ),
        migrations.AddIndex(
            model_name="emaildelivery",
            index=models.Index(fields=["email_type"], name="tf_email_type_idx"),
        ),
        migrations.AddIndex(
            model_name="emaildelivery",
            index=models.Index(fields=["provider"], name="tf_email_provider_idx"),
        ),
        migrations.AddIndex(
            model_name="emaildelivery",
            index=models.Index(fields=["status"], name="tf_email_status_idx"),
        ),
        migrations.AddIndex(
            model_name="emaildelivery",
            index=models.Index(fields=["provider_message_id"], name="tf_email_msgid_idx"),
        ),
        migrations.AddIndex(
            model_name="emaildelivery",
            index=models.Index(fields=["created_at"], name="tf_email_created_idx"),
        ),
        migrations.AddIndex(
            model_name="emaildelivery",
            index=models.Index(fields=["status", "-created_at"], name="tf_email_status_created_idx"),
        ),
        migrations.AddConstraint(
            model_name="emaildelivery",
            constraint=models.UniqueConstraint(
                condition=Q(idempotency_key__isnull=False) & ~Q(idempotency_key=""),
                fields=("idempotency_key",),
                name="tf_email_unique_idempotency_key",
            ),
        ),
        migrations.AddIndex(
            model_name="emaildeliveryattempt",
            index=models.Index(
                fields=["delivery", "attempt_number"],
                name="tf_email_att_deliv_idx",
            ),
        ),
        migrations.AddIndex(
            model_name="emaildeliveryattempt",
            index=models.Index(fields=["provider", "status"], name="tf_email_att_prov_idx"),
        ),
    ]
