# Generated for Phase 17 – AI-Powered TeamFlow Assistant
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    initial = True

    dependencies = [
        ("organizations", "0001_initial"),
    ]

    operations = [
        migrations.CreateModel(
            name="AIConversation",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("title", models.CharField(default="New AI Conversation", max_length=180)),
                ("context_scope", models.CharField(default="general", max_length=40)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "organization",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="ai_conversations",
                        to="organizations.organization",
                    ),
                ),
                (
                    "user",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="ai_conversations",
                        to="organizations.organizationmembership",
                    ),
                ),
            ],
            options={
                "db_table": "teamflow_ai_conversations",
                "ordering": ["-updated_at"],
            },
        ),
        migrations.CreateModel(
            name="AIMessage",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                (
                    "role",
                    models.CharField(
                        choices=[("user", "User"), ("assistant", "Assistant"), ("system", "System")],
                        max_length=16,
                    ),
                ),
                ("content", models.TextField()),
                ("metadata", models.JSONField(blank=True, default=dict)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "conversation",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="messages",
                        to="ai_assistant.aiconversation",
                    ),
                ),
            ],
            options={
                "db_table": "teamflow_ai_messages",
                "ordering": ["created_at", "id"],
            },
        ),
        migrations.CreateModel(
            name="AIUsageLog",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("feature", models.CharField(default="chat", max_length=60)),
                ("provider", models.CharField(default="gemini", max_length=32)),
                ("model", models.CharField(blank=True, default="", max_length=80)),
                ("input_tokens", models.PositiveIntegerField(default=0)),
                ("output_tokens", models.PositiveIntegerField(default=0)),
                (
                    "request_status",
                    models.CharField(
                        choices=[("success", "Success"), ("error", "Error"), ("rate_limited", "Rate Limited")],
                        default="success",
                        max_length=20,
                    ),
                ),
                ("estimated_cost", models.DecimalField(decimal_places=6, default=0, max_digits=10)),
                ("error_code", models.CharField(blank=True, default="", max_length=60)),
                ("latency_ms", models.PositiveIntegerField(default=0)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "organization",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="ai_usage_logs",
                        to="organizations.organization",
                    ),
                ),
                (
                    "user",
                    models.ForeignKey(
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="ai_usage_logs",
                        to="organizations.organizationmembership",
                    ),
                ),
            ],
            options={
                "db_table": "teamflow_ai_usage_logs",
                "ordering": ["-created_at"],
            },
        ),
        migrations.AddIndex(
            model_name="aiconversation",
            index=models.Index(fields=["organization", "user", "-updated_at"], name="teamflow_ai_org_user_upd_idx"),
        ),
        migrations.AddIndex(
            model_name="aimessage",
            index=models.Index(fields=["conversation", "created_at"], name="teamflow_ai_msg_conv_crt_idx"),
        ),
        migrations.AddIndex(
            model_name="aiusagelog",
            index=models.Index(fields=["organization", "user", "-created_at"], name="teamflow_ai_use_org_usr_idx"),
        ),
        migrations.AddIndex(
            model_name="aiusagelog",
            index=models.Index(fields=["organization", "feature", "-created_at"], name="teamflow_ai_use_org_ft_idx"),
        ),
    ]
