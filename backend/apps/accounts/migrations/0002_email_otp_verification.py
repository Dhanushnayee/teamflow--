from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ("accounts", "0001_initial"),
        ("notifications", "0002_email_delivery_tracking"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="EmailOTPChallenge",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("email", models.EmailField(db_index=True, max_length=254)),
                (
                    "purpose",
                    models.CharField(
                        choices=[
                            ("email_verification", "Email Verification"),
                            ("login_verification", "Login Verification"),
                            ("password_reset", "Password Reset"),
                        ],
                        default="email_verification",
                        max_length=32,
                    ),
                ),
                ("code_hash", models.CharField(max_length=64)),
                ("salt", models.CharField(max_length=32)),
                ("expires_at", models.DateTimeField(db_index=True)),
                ("consumed_at", models.DateTimeField(blank=True, db_index=True, null=True)),
                ("invalidated_at", models.DateTimeField(blank=True, db_index=True, null=True)),
                ("failed_attempts", models.PositiveIntegerField(default=0)),
                ("max_attempts", models.PositiveIntegerField(default=5)),
                ("is_test_bypass", models.BooleanField(default=False)),
                ("request_ip", models.CharField(blank=True, default="", max_length=64)),
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                (
                    "delivery",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="otp_challenges",
                        to="notifications.emaildelivery",
                    ),
                ),
                (
                    "user",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="email_otp_challenges",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={
                "db_table": "teamflow_email_otp_challenges",
                "ordering": ["-created_at"],
                "indexes": [
                    models.Index(fields=["email", "purpose", "-created_at"], name="tf_otp_email_purpose_idx"),
                    models.Index(
                        fields=["email", "purpose", "consumed_at", "invalidated_at"],
                        name="tf_otp_active_lookup_idx",
                    ),
                ],
            },
        ),
    ]
