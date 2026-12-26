from rest_framework import serializers

from apps.organizations.models import OrganizationMembership

from .models import (
    Conversation,
    ConversationParticipant,
    ConversationType,
    Message,
    MessageAttachment,
    MessageReadReceipt,
    MessageType,
)
from .services import unread_count_for_participant


class MemberSummarySerializer(serializers.ModelSerializer):
    employee_id = serializers.CharField(source="employee_code", read_only=True)
    full_name = serializers.SerializerMethodField()
    email = serializers.SerializerMethodField()

    class Meta:
        model = OrganizationMembership
        fields = (
            "id",
            "employee_id",
            "full_name",
            "email",
            "job_title",
            "department",
            "role",
            "status",
        )

    def get_full_name(self, obj):
        name = obj.employee.get_full_name().strip() if obj.employee_id else ""
        return name or obj.employee.username or obj.employee_code

    def get_email(self, obj):
        return obj.employee.email if obj.employee_id else ""


class ConversationParticipantSerializer(serializers.ModelSerializer):
    member = MemberSummarySerializer(source="organization_membership", read_only=True)

    class Meta:
        model = ConversationParticipant
        fields = (
            "id",
            "conversation",
            "organization_membership",
            "member",
            "role",
            "joined_at",
            "last_read_at",
            "is_muted",
            "is_active",
        )
        read_only_fields = ("id", "joined_at", "conversation")


class MessageAttachmentSerializer(serializers.ModelSerializer):
    download_url = serializers.SerializerMethodField()

    class Meta:
        model = MessageAttachment
        fields = (
            "id",
            "message",
            "original_filename",
            "file_size",
            "mime_type",
            "uploaded_by",
            "uploaded_at",
            "download_url",
        )
        read_only_fields = fields

    def get_download_url(self, obj):
        return f"/api/chat/attachments/{obj.id}/"


class MessageReadReceiptSerializer(serializers.ModelSerializer):
    member_name = serializers.SerializerMethodField()

    class Meta:
        model = MessageReadReceipt
        fields = ("id", "message", "organization_membership", "member_name", "read_at")
        read_only_fields = fields

    def get_member_name(self, obj):
        emp = obj.organization_membership.employee
        return emp.get_full_name().strip() or emp.username or obj.organization_membership.employee_code


class MessageSerializer(serializers.ModelSerializer):
    sender_detail = MemberSummarySerializer(source="sender", read_only=True)
    sender_name = serializers.SerializerMethodField()
    attachments = MessageAttachmentSerializer(many=True, read_only=True)
    read_receipts = MessageReadReceiptSerializer(many=True, read_only=True)
    is_deleted = serializers.BooleanField(read_only=True)
    content = serializers.SerializerMethodField()
    reply_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Message
        fields = (
            "id",
            "conversation",
            "sender",
            "sender_name",
            "sender_detail",
            "parent_message",
            "topic",
            "is_pinned",
            "reply_count",
            "message_type",
            "content",
            "edited_at",
            "deleted_at",
            "is_deleted",
            "created_at",
            "updated_at",
            "attachments",
            "read_receipts",
        )
        read_only_fields = (
            "id",
            "conversation",
            "sender",
            "sender_name",
            "is_pinned",
            "reply_count",
            "edited_at",
            "deleted_at",
            "created_at",
            "updated_at",
        )

    def get_sender_name(self, obj):
        if not obj.sender_id:
            return "Member"
        emp = obj.sender.employee
        return emp.get_full_name().strip() or emp.username or obj.sender.employee_code

    def get_content(self, obj):
        if obj.deleted_at is not None:
            return "This message was deleted."
        return obj.content


class MessageWriteSerializer(serializers.Serializer):
    content = serializers.CharField(required=False, allow_blank=True, default="", max_length=10000)
    message_type = serializers.ChoiceField(
        choices=MessageType.choices, required=False, default=MessageType.TEXT
    )
    has_attachment = serializers.BooleanField(required=False, default=False)
    topic = serializers.CharField(required=False, allow_blank=True, default="", max_length=80)
    parent_message = serializers.IntegerField(required=False, allow_null=True, default=None)

    def validate(self, attrs):
        content = (attrs.get("content") or "").strip()
        if not content and not attrs.get("has_attachment"):
            raise serializers.ValidationError(
                {"content": "Message cannot be empty unless it includes an attachment."}
            )
        attrs["content"] = content
        attrs["topic"] = (attrs.get("topic") or "").strip()[:80]
        return attrs


class ConversationCreateSerializer(serializers.Serializer):
    conversation_type = serializers.ChoiceField(choices=ConversationType.choices)
    name = serializers.CharField(required=False, allow_blank=True, max_length=160, default="")
    description = serializers.CharField(required=False, allow_blank=True, default="")
    related_project = serializers.IntegerField(required=False, allow_null=True)
    related_team = serializers.IntegerField(required=False, allow_null=True)
    participant_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1),
        required=False,
        default=list,
    )


class ConversationUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Conversation
        fields = ("name", "description", "is_active")


class ConversationSerializer(serializers.ModelSerializer):
    participants = serializers.SerializerMethodField()
    last_message = serializers.SerializerMethodField()
    unread_count = serializers.SerializerMethodField()
    created_by_detail = MemberSummarySerializer(source="created_by", read_only=True)
    related_project_detail = serializers.SerializerMethodField()
    related_team_detail = serializers.SerializerMethodField()

    class Meta:
        model = Conversation
        fields = (
            "id",
            "organization",
            "conversation_type",
            "name",
            "description",
            "created_by",
            "created_by_detail",
            "related_project",
            "related_project_detail",
            "related_team",
            "related_team_detail",
            "is_active",
            "created_at",
            "updated_at",
            "participants",
            "last_message",
            "unread_count",
        )

    def get_participants(self, obj):
        qs = obj.participants.filter(is_active=True).select_related(
            "organization_membership", "organization_membership__employee"
        )
        return ConversationParticipantSerializer(qs, many=True).data

    def get_last_message(self, obj):
        msg = (
            obj.messages.select_related("sender", "sender__employee")
            .prefetch_related("attachments")
            .order_by("-created_at", "-id")
            .first()
        )
        if not msg:
            return None
        return MessageSerializer(msg).data

    def get_unread_count(self, obj):
        actor = self.context.get("actor")
        if not actor:
            return 0
        participant = obj.participants.filter(
            organization_membership=actor, is_active=True
        ).first()
        if not participant:
            return 0
        return unread_count_for_participant(obj, participant)

    def get_related_project_detail(self, obj):
        if not obj.related_project_id:
            return None
        return {
            "id": obj.related_project_id,
            "name": obj.related_project.name,
            "project_key": obj.related_project.project_key,
            "status": obj.related_project.status,
        }

    def get_related_team_detail(self, obj):
        if not obj.related_team_id:
            return None
        return {
            "id": obj.related_team_id,
            "name": obj.related_team.name,
            "department": obj.related_team.department,
            "status": obj.related_team.status,
        }
