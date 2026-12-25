from django.db import migrations, models
import django.db.models.deletion

import apps.notifications.models


class Migration(migrations.Migration):
    initial = True

    dependencies = [
        ("organizations", "0001_initial"),
    ]

    operations = [
        migrations.CreateModel(
            name="Notification",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("notification_type", models.CharField(max_length=80)),
                (
                    "category",
                    models.CharField(
                        choices=[
                            ("TASK", "Task"),
                            ("PROJECT", "Project"),
                            ("TEAM", "Team"),
                            ("CHAT", "Chat"),
                            ("CALENDAR", "Calendar"),
                            ("MEETING", "Meeting"),
                            ("ORGANIZATION", "Organization"),
                            ("SYSTEM", "System"),
                        ],
                        default="SYSTEM",
                        max_length=20,
                    ),
                ),
                ("title", models.CharField(max_length=180)),
                ("message", models.TextField(blank=True, default="")),
                ("related_object_type", models.CharField(blank=True, default="", max_length=60)),
                ("related_object_id", models.CharField(blank=True, default="", max_length=60)),
                (
                    "action_url",
                    models.CharField(
                        blank=True,
                        default="",
                        max_length=255,
                        validators=[apps.notifications.models.validate_safe_action_url],
                    ),
                ),
                (
                    "priority",
                    models.CharField(
                        choices=[
                            ("LOW", "Low"),
                            ("NORMAL", "Normal"),
                            ("HIGH", "High"),
                            ("URGENT", "Urgent"),
                        ],
                        default="NORMAL",
                        max_length=10,
                    ),
                ),
                ("is_read", models.BooleanField(default=False)),
                ("read_at", models.DateTimeField(blank=True, null=True)),
                ("is_archived", models.BooleanField(default=False)),
                ("archived_at", models.DateTimeField(blank=True, null=True)),
                ("dedup_key", models.CharField(blank=True, max_length=160, null=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "organization",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="notifications",
                        to="organizations.organization",
                    ),
                ),
                (
                    "recipient",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="notifications_received",
                        to="organizations.organizationmembership",
                    ),
                ),
                (
                    "sender",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="notifications_sent",
                        to="organizations.organizationmembership",
                    ),
                ),
            ],
            options={
                "db_table": "teamflow_notifications",
                "ordering": ["-created_at"],
            },
        ),
        migrations.CreateModel(
            name="NotificationPreference",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                (
                    "category",
                    models.CharField(
                        choices=[
                            ("TASK", "Task"),
                            ("PROJECT", "Project"),
                            ("TEAM", "Team"),
                            ("CHAT", "Chat"),
                            ("CALENDAR", "Calendar"),
                            ("MEETING", "Meeting"),
                            ("ORGANIZATION", "Organization"),
                            ("SYSTEM", "System"),
                        ],
                        max_length=20,
                    ),
                ),
                ("in_app_enabled", models.BooleanField(default=True)),
                ("email_enabled", models.BooleanField(default=False)),
                ("push_enabled", models.BooleanField(default=False)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "organization_membership",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="notification_preferences",
                        to="organizations.organizationmembership",
                    ),
                ),
            ],
            options={
                "db_table": "teamflow_notification_preferences",
            },
        ),
        migrations.CreateModel(
            name="NotificationDelivery",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                (
                    "delivery_channel",
                    models.CharField(
                        choices=[("IN_APP", "In-App"), ("EMAIL", "Email")],
                        max_length=16,
                    ),
                ),
                (
                    "status",
                    models.CharField(
                        choices=[
                            ("PENDING", "Pending"),
                            ("SENT", "Sent"),
                            ("FAILED", "Failed"),
                            ("SKIPPED", "Skipped"),
                        ],
                        default="PENDING",
                        max_length=16,
                    ),
                ),
                ("attempts", models.PositiveIntegerField(default=0)),
                ("last_attempt_at", models.DateTimeField(blank=True, null=True)),
                ("delivered_at", models.DateTimeField(blank=True, null=True)),
                ("error_message", models.TextField(blank=True, default="")),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "notification",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="deliveries",
                        to="notifications.notification",
                    ),
                ),
            ],
            options={
                "db_table": "teamflow_notification_deliveries",
                "ordering": ["-created_at"],
            },
        ),
        migrations.AddIndex(
            model_name="notification",
            index=models.Index(fields=["recipient"], name="tf_notif_recipient_idx"),
        ),
        migrations.AddIndex(
            model_name="notification",
            index=models.Index(fields=["organization"], name="tf_notif_org_idx"),
        ),
        migrations.AddIndex(
            model_name="notification",
            index=models.Index(fields=["is_read"], name="tf_notif_is_read_idx"),
        ),
        migrations.AddIndex(
            model_name="notification",
            index=models.Index(fields=["category"], name="tf_notif_category_idx"),
        ),
        migrations.AddIndex(
            model_name="notification",
            index=models.Index(fields=["created_at"], name="tf_notif_created_idx"),
        ),
        migrations.AddIndex(
            model_name="notification",
            index=models.Index(
                fields=["recipient", "is_read", "is_archived", "-created_at"],
                name="tf_notif_inbox_idx",
            ),
        ),
        migrations.AddConstraint(
            model_name="notification",
            constraint=models.UniqueConstraint(
                condition=models.Q(("dedup_key__isnull", False)) & ~models.Q(("dedup_key", "")),
                fields=("recipient", "dedup_key"),
                name="tf_notif_unique_dedup_per_recipient",
            ),
        ),
        migrations.AddConstraint(
            model_name="notificationpreference",
            constraint=models.UniqueConstraint(
                fields=("organization_membership", "category"),
                name="tf_notif_pref_unique_member_category",
            ),
        ),
        migrations.AddConstraint(
            model_name="notificationdelivery",
            constraint=models.UniqueConstraint(
                fields=("notification", "delivery_channel"),
                name="tf_notif_delivery_unique_channel",
            ),
        ),
    ]
