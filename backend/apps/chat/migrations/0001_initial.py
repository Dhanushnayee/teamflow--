import django.db.models.deletion
import django.utils.timezone
from django.db import migrations, models
from django.db.models import Q

import apps.chat.models


class Migration(migrations.Migration):
    initial = True

    dependencies = [
        ("organizations", "0001_initial"),
        ("teams", "0001_initial"),
        ("projects", "0001_initial"),
    ]

    operations = [
        migrations.CreateModel(
            name="Conversation",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                (
                    "conversation_type",
                    models.CharField(
                        choices=[
                            ("DIRECT", "Direct Message"),
                            ("GROUP", "Group Conversation"),
                            ("PROJECT_CHANNEL", "Project Channel"),
                            ("TEAM_CHANNEL", "Team Channel"),
                        ],
                        db_index=True,
                        max_length=24,
                    ),
                ),
                ("name", models.CharField(blank=True, default="", max_length=160)),
                ("description", models.TextField(blank=True, default="")),
                (
                    "direct_key",
                    models.CharField(
                        blank=True,
                        db_index=True,
                        help_text="Deterministic key for duplicate DIRECT conversation prevention within an organization.",
                        max_length=64,
                        null=True,
                    ),
                ),
                ("is_active", models.BooleanField(db_index=True, default=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True, db_index=True)),
                (
                    "created_by",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="created_conversations",
                        to="organizations.organizationmembership",
                    ),
                ),
                (
                    "organization",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="conversations",
                        to="organizations.organization",
                    ),
                ),
                (
                    "related_project",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="chat_channels",
                        to="projects.project",
                    ),
                ),
                (
                    "related_team",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="chat_channels",
                        to="teams.team",
                    ),
                ),
            ],
            options={
                "db_table": "teamflow_chat_conversations",
                "ordering": ["-updated_at", "-id"],
            },
        ),
        migrations.CreateModel(
            name="ConversationParticipant",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                (
                    "role",
                    models.CharField(
                        choices=[("admin", "Admin"), ("member", "Member")],
                        db_index=True,
                        default="member",
                        max_length=20,
                    ),
                ),
                ("joined_at", models.DateTimeField(default=django.utils.timezone.now)),
                ("last_read_at", models.DateTimeField(blank=True, null=True)),
                ("is_muted", models.BooleanField(default=False)),
                ("is_active", models.BooleanField(db_index=True, default=True)),
                (
                    "conversation",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="participants",
                        to="chat.conversation",
                    ),
                ),
                (
                    "organization_membership",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="chat_participations",
                        to="organizations.organizationmembership",
                    ),
                ),
            ],
            options={
                "db_table": "teamflow_chat_participants",
                "ordering": ["joined_at", "id"],
            },
        ),
        migrations.CreateModel(
            name="Message",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                (
                    "message_type",
                    models.CharField(
                        choices=[
                            ("TEXT", "Text"),
                            ("FILE", "File"),
                            ("IMAGE", "Image"),
                            ("SYSTEM", "System"),
                        ],
                        db_index=True,
                        default="TEXT",
                        max_length=16,
                    ),
                ),
                ("content", models.TextField(blank=True, default="")),
                ("edited_at", models.DateTimeField(blank=True, null=True)),
                ("deleted_at", models.DateTimeField(blank=True, db_index=True, null=True)),
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "conversation",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="messages",
                        to="chat.conversation",
                    ),
                ),
                (
                    "sender",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="sent_chat_messages",
                        to="organizations.organizationmembership",
                    ),
                ),
            ],
            options={
                "db_table": "teamflow_chat_messages",
                "ordering": ["created_at", "id"],
            },
        ),
        migrations.CreateModel(
            name="MessageReadReceipt",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("read_at", models.DateTimeField(default=django.utils.timezone.now)),
                (
                    "message",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="read_receipts",
                        to="chat.message",
                    ),
                ),
                (
                    "organization_membership",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="chat_read_receipts",
                        to="organizations.organizationmembership",
                    ),
                ),
            ],
            options={
                "db_table": "teamflow_chat_read_receipts",
                "ordering": ["read_at", "id"],
            },
        ),
        migrations.CreateModel(
            name="MessageAttachment",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("file", models.FileField(upload_to=apps.chat.models.chat_attachment_upload_path)),
                ("original_filename", models.CharField(max_length=255)),
                ("file_size", models.PositiveIntegerField()),
                ("mime_type", models.CharField(max_length=120)),
                ("uploaded_at", models.DateTimeField(auto_now_add=True)),
                (
                    "message",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="attachments",
                        to="chat.message",
                    ),
                ),
                (
                    "uploaded_by",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="uploaded_chat_attachments",
                        to="organizations.organizationmembership",
                    ),
                ),
            ],
            options={
                "db_table": "teamflow_chat_attachments",
                "ordering": ["-uploaded_at", "-id"],
            },
        ),
        migrations.AddConstraint(
            model_name="conversation",
            constraint=models.UniqueConstraint(
                condition=Q(conversation_type="DIRECT") & Q(direct_key__isnull=False),
                fields=("organization", "direct_key"),
                name="tf_unique_direct_conv_per_org",
            ),
        ),
        migrations.AddIndex(
            model_name="conversation",
            index=models.Index(
                fields=["organization", "conversation_type", "is_active"],
                name="tf_chat_conv_org_type_idx",
            ),
        ),
        migrations.AddIndex(
            model_name="conversation",
            index=models.Index(
                fields=["organization", "-updated_at"],
                name="tf_chat_conv_org_upd_idx",
            ),
        ),
        migrations.AddIndex(
            model_name="conversation",
            index=models.Index(fields=["related_project"], name="tf_chat_conv_proj_idx"),
        ),
        migrations.AddIndex(
            model_name="conversation",
            index=models.Index(fields=["related_team"], name="tf_chat_conv_team_idx"),
        ),
        migrations.AddConstraint(
            model_name="conversationparticipant",
            constraint=models.UniqueConstraint(
                condition=Q(is_active=True),
                fields=("conversation", "organization_membership"),
                name="tf_unique_active_conv_participant",
            ),
        ),
        migrations.AddIndex(
            model_name="conversationparticipant",
            index=models.Index(
                fields=["conversation", "is_active"],
                name="tf_chat_part_conv_act_idx",
            ),
        ),
        migrations.AddIndex(
            model_name="conversationparticipant",
            index=models.Index(
                fields=["organization_membership", "is_active"],
                name="tf_chat_part_mem_act_idx",
            ),
        ),
        migrations.AddIndex(
            model_name="message",
            index=models.Index(
                fields=["conversation", "created_at"],
                name="tf_chat_msg_conv_crt_idx",
            ),
        ),
        migrations.AddIndex(
            model_name="message",
            index=models.Index(
                fields=["conversation", "deleted_at"],
                name="tf_chat_msg_conv_del_idx",
            ),
        ),
        migrations.AddIndex(
            model_name="message",
            index=models.Index(
                fields=["sender", "created_at"],
                name="tf_chat_msg_sender_idx",
            ),
        ),
        migrations.AddConstraint(
            model_name="messagereadreceipt",
            constraint=models.UniqueConstraint(
                fields=("message", "organization_membership"),
                name="tf_unique_msg_read_receipt",
            ),
        ),
        migrations.AddIndex(
            model_name="messagereadreceipt",
            index=models.Index(fields=["message", "read_at"], name="tf_chat_rr_msg_idx"),
        ),
        migrations.AddIndex(
            model_name="messagereadreceipt",
            index=models.Index(
                fields=["organization_membership", "read_at"],
                name="tf_chat_rr_mem_idx",
            ),
        ),
        migrations.AddIndex(
            model_name="messageattachment",
            index=models.Index(fields=["message", "-uploaded_at"], name="tf_chat_att_msg_idx"),
        ),
    ]
