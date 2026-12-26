import hashlib
import os
import uuid

from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import Q
from django.utils import timezone

from apps.organizations.models import Organization, OrganizationMembership
from apps.projects.models import Project
from apps.teams.models import Team

ALLOWED_CHAT_EXTENSIONS = {
    ".pdf",
    ".png",
    ".jpg",
    ".jpeg",
    ".gif",
    ".webp",
    ".txt",
    ".md",
    ".csv",
    ".json",
    ".doc",
    ".docx",
    ".xls",
    ".xlsx",
    ".zip",
}

ALLOWED_CHAT_MIME_TYPES = {
    "application/pdf",
    "image/png",
    "image/jpeg",
    "image/gif",
    "image/webp",
    "text/plain",
    "text/markdown",
    "text/csv",
    "application/json",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/zip",
    "application/octet-stream",
}

IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".gif", ".webp"}
MAX_CHAT_ATTACHMENT_BYTES = 5 * 1024 * 1024  # 5 MB


def chat_attachment_upload_path(instance, filename):
    ext = os.path.splitext(filename or "")[1].lower()
    if ext not in ALLOWED_CHAT_EXTENSIONS:
        ext = ".bin"
    org_id = instance.message.conversation.organization_id
    conv_id = instance.message.conversation_id
    return f"chat/org_{org_id}/conv_{conv_id}/{uuid.uuid4().hex}{ext}"


def compute_direct_key(member_a_id, member_b_id):
    low, high = sorted((int(member_a_id), int(member_b_id)))
    raw = f"direct:{low}:{high}".encode("utf-8")
    return hashlib.sha256(raw).hexdigest()[:32]


class ConversationType(models.TextChoices):
    DIRECT = "DIRECT", "Direct Message"
    GROUP = "GROUP", "Group Conversation"
    PROJECT_CHANNEL = "PROJECT_CHANNEL", "Project Channel"
    TEAM_CHANNEL = "TEAM_CHANNEL", "Team Channel"


class ParticipantRole(models.TextChoices):
    ADMIN = "admin", "Admin"
    MEMBER = "member", "Member"


class MessageType(models.TextChoices):
    TEXT = "TEXT", "Text"
    FILE = "FILE", "File"
    IMAGE = "IMAGE", "Image"
    SYSTEM = "SYSTEM", "System"


class Conversation(models.Model):
    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="conversations",
    )
    conversation_type = models.CharField(
        max_length=24,
        choices=ConversationType.choices,
        db_index=True,
    )
    name = models.CharField(max_length=160, blank=True, default="")
    description = models.TextField(blank=True, default="")
    direct_key = models.CharField(
        max_length=64,
        null=True,
        blank=True,
        db_index=True,
        help_text="Deterministic key for duplicate DIRECT conversation prevention within an organization.",
    )
    created_by = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_conversations",
    )
    related_project = models.ForeignKey(
        Project,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="chat_channels",
    )
    related_team = models.ForeignKey(
        Team,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="chat_channels",
    )
    is_active = models.BooleanField(default=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True, db_index=True)

    class Meta:
        db_table = "teamflow_chat_conversations"
        ordering = ["-updated_at", "-id"]
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "direct_key"],
                condition=Q(conversation_type=ConversationType.DIRECT) & Q(direct_key__isnull=False),
                name="tf_unique_direct_conv_per_org",
            ),
        ]
        indexes = [
            models.Index(
                fields=["organization", "conversation_type", "is_active"],
                name="tf_chat_conv_org_type_idx",
            ),
            models.Index(
                fields=["organization", "-updated_at"],
                name="tf_chat_conv_org_upd_idx",
            ),
            models.Index(fields=["related_project"], name="tf_chat_conv_proj_idx"),
            models.Index(fields=["related_team"], name="tf_chat_conv_team_idx"),
        ]

    def clean(self):
        errors = {}
        if self.created_by_id and self.organization_id:
            if self.created_by.organization_id != self.organization_id:
                errors["created_by"] = "Creator must belong to the same organization."

        if self.conversation_type == ConversationType.PROJECT_CHANNEL:
            if not self.related_project_id:
                errors["related_project"] = "Project channel must be linked to a project."
            elif self.organization_id and self.related_project.organization_id != self.organization_id:
                errors["related_project"] = "Project must belong to the same organization."
            if not (self.name or "").strip():
                errors["name"] = "Project channel name is required."

        if self.conversation_type == ConversationType.TEAM_CHANNEL:
            if not self.related_team_id:
                errors["related_team"] = "Team channel must be linked to a team."
            elif self.organization_id and self.related_team.organization_id != self.organization_id:
                errors["related_team"] = "Team must belong to the same organization."
            if not (self.name or "").strip():
                errors["name"] = "Team channel name is required."

        if self.conversation_type == ConversationType.GROUP and not (self.name or "").strip():
            errors["name"] = "Group conversation name is required."

        if self.related_project_id and self.organization_id:
            if self.related_project.organization_id != self.organization_id:
                errors["related_project"] = "Related project must belong to the same organization."

        if self.related_team_id and self.organization_id:
            if self.related_team.organization_id != self.organization_id:
                errors["related_team"] = "Related team must belong to the same organization."

        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs):
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.conversation_type}: {self.name or self.pk}"


class ConversationParticipant(models.Model):
    conversation = models.ForeignKey(
        Conversation,
        on_delete=models.CASCADE,
        related_name="participants",
    )
    organization_membership = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.CASCADE,
        related_name="chat_participations",
    )
    role = models.CharField(
        max_length=20,
        choices=ParticipantRole.choices,
        default=ParticipantRole.MEMBER,
        db_index=True,
    )
    joined_at = models.DateTimeField(default=timezone.now)
    last_read_at = models.DateTimeField(null=True, blank=True)
    is_muted = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True, db_index=True)

    class Meta:
        db_table = "teamflow_chat_participants"
        ordering = ["joined_at", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["conversation", "organization_membership"],
                condition=Q(is_active=True),
                name="tf_unique_active_conv_participant",
            ),
        ]
        indexes = [
            models.Index(
                fields=["conversation", "is_active"],
                name="tf_chat_part_conv_act_idx",
            ),
            models.Index(
                fields=["organization_membership", "is_active"],
                name="tf_chat_part_mem_act_idx",
            ),
        ]

    def clean(self):
        if self.conversation_id and self.organization_membership_id:
            if self.conversation.organization_id != self.organization_membership.organization_id:
                raise ValidationError(
                    {
                        "organization_membership": (
                            "Participant must belong to the same organization as the conversation."
                        )
                    }
                )

    def save(self, *args, **kwargs):
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.organization_membership.employee_code} in {self.conversation_id}"


class Message(models.Model):
    conversation = models.ForeignKey(
        Conversation,
        on_delete=models.CASCADE,
        related_name="messages",
    )
    sender = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="sent_chat_messages",
    )
    parent_message = models.ForeignKey(
        "self",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="replies",
    )
    topic = models.CharField(max_length=80, blank=True, default="", db_index=True)
    is_pinned = models.BooleanField(default=False, db_index=True)
    message_type = models.CharField(
        max_length=16,
        choices=MessageType.choices,
        default=MessageType.TEXT,
        db_index=True,
    )
    content = models.TextField(blank=True, default="")
    edited_at = models.DateTimeField(null=True, blank=True)
    deleted_at = models.DateTimeField(null=True, blank=True, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "teamflow_chat_messages"
        ordering = ["created_at", "id"]
        indexes = [
            models.Index(
                fields=["conversation", "created_at"],
                name="tf_chat_msg_conv_crt_idx",
            ),
            models.Index(
                fields=["conversation", "deleted_at"],
                name="tf_chat_msg_conv_del_idx",
            ),
            models.Index(
                fields=["sender", "created_at"],
                name="tf_chat_msg_sender_idx",
            ),
        ]

    @property
    def is_deleted(self):
        return self.deleted_at is not None

    def clean(self):
        if self.sender_id and self.conversation_id:
            if self.sender.organization_id != self.conversation.organization_id:
                raise ValidationError(
                    {"sender": "Sender must belong to the same organization as the conversation."}
                )
        if self.parent_message_id and self.conversation_id:
            if self.parent_message.conversation_id != self.conversation_id:
                raise ValidationError(
                    {"parent_message": "Parent message must belong to the same conversation."}
                )

    def save(self, *args, **kwargs):
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"Msg {self.pk} in Conv {self.conversation_id}"


class MessageReadReceipt(models.Model):
    message = models.ForeignKey(
        Message,
        on_delete=models.CASCADE,
        related_name="read_receipts",
    )
    organization_membership = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.CASCADE,
        related_name="chat_read_receipts",
    )
    read_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "teamflow_chat_read_receipts"
        ordering = ["read_at", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["message", "organization_membership"],
                name="tf_unique_msg_read_receipt",
            ),
        ]
        indexes = [
            models.Index(
                fields=["message", "read_at"],
                name="tf_chat_rr_msg_idx",
            ),
            models.Index(
                fields=["organization_membership", "read_at"],
                name="tf_chat_rr_mem_idx",
            ),
        ]

    def clean(self):
        if self.message_id and self.organization_membership_id:
            if (
                self.message.conversation.organization_id
                != self.organization_membership.organization_id
            ):
                raise ValidationError(
                    {
                        "organization_membership": (
                            "Read receipt member must belong to the conversation organization."
                        )
                    }
                )

    def save(self, *args, **kwargs):
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"Read msg {self.message_id} by {self.organization_membership_id}"


class MessageAttachment(models.Model):
    message = models.ForeignKey(
        Message,
        on_delete=models.CASCADE,
        related_name="attachments",
    )
    file = models.FileField(upload_to=chat_attachment_upload_path)
    original_filename = models.CharField(max_length=255)
    file_size = models.PositiveIntegerField()
    mime_type = models.CharField(max_length=120)
    uploaded_by = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="uploaded_chat_attachments",
    )
    uploaded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "teamflow_chat_attachments"
        ordering = ["-uploaded_at", "-id"]
        indexes = [
            models.Index(
                fields=["message", "-uploaded_at"],
                name="tf_chat_att_msg_idx",
            ),
        ]

    def clean(self):
        if self.file_size is not None and self.file_size > MAX_CHAT_ATTACHMENT_BYTES:
            raise ValidationError({"file_size": "Attachment exceeds 5 MB limit."})
        ext = os.path.splitext(self.original_filename or "")[1].lower()
        if ext not in ALLOWED_CHAT_EXTENSIONS:
            raise ValidationError({"original_filename": f"File extension '{ext}' is not allowed."})
        if self.mime_type not in ALLOWED_CHAT_MIME_TYPES:
            raise ValidationError({"mime_type": f"MIME type '{self.mime_type}' is not allowed."})
        if self.uploaded_by_id and self.message_id:
            if (
                self.uploaded_by.organization_id
                != self.message.conversation.organization_id
            ):
                raise ValidationError(
                    {"uploaded_by": "Uploader must belong to the conversation organization."}
                )

    def save(self, *args, **kwargs):
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.original_filename} (msg {self.message_id})"
