import mimetypes
import os

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.db import IntegrityError, transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.organizations.models import Organization, OrganizationMembership
from apps.projects.models import Project, ProjectMembership
from apps.teams.models import Team, TeamMembership

from .models import (
    ALLOWED_CHAT_EXTENSIONS,
    ALLOWED_CHAT_MIME_TYPES,
    IMAGE_EXTENSIONS,
    MAX_CHAT_ATTACHMENT_BYTES,
    Conversation,
    ConversationParticipant,
    ConversationType,
    Message,
    MessageAttachment,
    MessageReadReceipt,
    MessageType,
    ParticipantRole,
    compute_direct_key,
)


def conversation_group_name(conversation_id):
    return f"chat_conv_{int(conversation_id)}"


def presence_group_name(organization_id):
    return f"chat_presence_org_{int(organization_id)}"


def broadcast_to_group(group_name, event_type, payload):
    """Safely publish an event to a Django Channels group via Redis."""
    channel_layer = get_channel_layer()
    if channel_layer is None:
        return
    try:
        async_to_sync(channel_layer.group_send)(
            group_name,
            {
                "type": event_type,
                "payload": payload,
            },
        )
    except Exception:
        # Channel layer outage should never break committed DB mutations
        pass


def detect_mime_from_bytes(header_bytes, filename):
    """
    Validate file content using magic bytes / extension rather than trusting
    the client-supplied Content-Type header alone.
    """
    ext = os.path.splitext(filename or "")[1].lower()
    if header_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if header_bytes.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if header_bytes.startswith((b"GIF87a", b"GIF89a")):
        return "image/gif"
    if header_bytes.startswith(b"RIFF") and header_bytes[8:12] == b"WEBP":
        return "image/webp"
    if header_bytes.startswith(b"%PDF-"):
        return "application/pdf"
    if header_bytes.startswith(b"PK\x03\x04"):
        if ext == ".docx":
            return "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        if ext == ".xlsx":
            return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        return "application/zip"
    if header_bytes.startswith(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"):
        if ext == ".xls":
            return "application/vnd.ms-excel"
        return "application/msword"

    if ext in {".txt", ".md", ".csv", ".json"}:
        # Ensure content is valid UTF-8 text without null bytes
        if b"\x00" in header_bytes:
            raise ValidationError({"file": "Text file appears to contain binary content."})
        try:
            header_bytes.decode("utf-8")
        except UnicodeDecodeError:
            raise ValidationError({"file": "Text file must be valid UTF-8."})
        guessed, _ = mimetypes.guess_type(filename)
        if ext == ".md":
            return "text/markdown"
        return guessed or "text/plain"

    raise ValidationError({"file": f"File signature does not match allowed type for '{ext}'."})


def validate_uploaded_attachment(uploaded_file):
    if not uploaded_file:
        raise ValidationError({"file": "No file was uploaded."})

    original_filename = os.path.basename(uploaded_file.name or "").strip()
    if not original_filename:
        raise ValidationError({"file": "Uploaded file must have a valid filename."})

    ext = os.path.splitext(original_filename)[1].lower()
    if ext not in ALLOWED_CHAT_EXTENSIONS:
        raise ValidationError({"file": f"File extension '{ext}' is not permitted."})

    if uploaded_file.size <= 0:
        raise ValidationError({"file": "Uploaded file is empty."})
    if uploaded_file.size > MAX_CHAT_ATTACHMENT_BYTES:
        raise ValidationError({"file": "File exceeds the 5 MB maximum upload size."})

    current_pos = uploaded_file.tell()
    sample = uploaded_file.read(2048)
    uploaded_file.seek(current_pos)

    detected_mime = detect_mime_from_bytes(sample, original_filename)
    if detected_mime not in ALLOWED_CHAT_MIME_TYPES:
        raise ValidationError({"file": f"Detected MIME type '{detected_mime}' is not allowed."})

    # For image extensions ensure detected mime matches image/*
    if ext in IMAGE_EXTENSIONS and not detected_mime.startswith("image/"):
        raise ValidationError({"file": "File contents do not match the declared image extension."})

    return original_filename, detected_mime, uploaded_file.size


@transaction.atomic
def create_or_get_direct_conversation(organization, actor, target_membership_id):
    if int(target_membership_id) == actor.id:
        raise ValidationError({"participant_ids": "Cannot start a direct conversation with yourself."})

    target = OrganizationMembership.objects.filter(
        pk=target_membership_id, organization=organization
    ).first()
    if not target:
        raise ValidationError({"participant_ids": "Recipient must belong to the same organization."})

    direct_key = compute_direct_key(actor.id, target.id)
    existing = Conversation.objects.filter(
        organization=organization,
        conversation_type=ConversationType.DIRECT,
        direct_key=direct_key,
    ).first()
    if existing:
        if not existing.is_active:
            existing.is_active = True
            existing.save(update_fields=["is_active", "updated_at"])
        for member in (actor, target):
            ConversationParticipant.objects.update_or_create(
                conversation=existing,
                organization_membership=member,
                defaults={"is_active": True},
            )
        return existing, False

    try:
        conversation = Conversation.objects.create(
            organization=organization,
            conversation_type=ConversationType.DIRECT,
            direct_key=direct_key,
            created_by=actor,
        )
    except IntegrityError:
        conversation = Conversation.objects.get(
            organization=organization,
            conversation_type=ConversationType.DIRECT,
            direct_key=direct_key,
        )
        return conversation, False

    ConversationParticipant.objects.create(
        conversation=conversation,
        organization_membership=actor,
        role=ParticipantRole.MEMBER,
    )
    ConversationParticipant.objects.create(
        conversation=conversation,
        organization_membership=target,
        role=ParticipantRole.MEMBER,
    )
    return conversation, True


@transaction.atomic
def create_conversation(actor, validated_data):
    conv_type = validated_data["conversation_type"]
    organization = actor.organization
    participant_ids = set(validated_data.get("participant_ids") or [])

    if conv_type == ConversationType.DIRECT:
        other_ids = [pid for pid in participant_ids if int(pid) != actor.id]
        if len(other_ids) != 1:
            raise ValidationError(
                {"participant_ids": "Direct conversations require exactly one other participant."}
            )
        return create_or_get_direct_conversation(organization, actor, other_ids[0])

    name = (validated_data.get("name") or "").strip()
    description = (validated_data.get("description") or "").strip()
    related_project = None
    related_team = None

    if conv_type == ConversationType.PROJECT_CHANNEL:
        project_id = validated_data.get("related_project")
        if not project_id:
            raise ValidationError({"related_project": "Select a project for this channel."})
        related_project = Project.objects.filter(
            pk=project_id, organization=organization
        ).first()
        if not related_project:
            raise ValidationError(
                {"related_project": "Project not found in the active organization."}
            )
        # Include project members by default if none explicitly supplied
        if not participant_ids:
            participant_ids = set(
                ProjectMembership.objects.filter(project=related_project).values_list(
                    "organization_membership_id", flat=True
                )
            )

    if conv_type == ConversationType.TEAM_CHANNEL:
        team_id = validated_data.get("related_team")
        if not team_id:
            raise ValidationError({"related_team": "Select a team for this channel."})
        related_team = Team.objects.filter(pk=team_id, organization=organization).first()
        if not related_team:
            raise ValidationError({"related_team": "Team not found in the active organization."})
        team_member_ids = set(
            TeamMembership.objects.filter(team=related_team).values_list(
                "organization_membership_id", flat=True
            )
        )
        participant_ids = participant_ids.intersection(team_member_ids) if participant_ids else team_member_ids

    conversation = Conversation.objects.create(
        organization=organization,
        conversation_type=conv_type,
        name=name,
        description=description,
        created_by=actor,
        related_project=related_project,
        related_team=related_team,
    )

    ConversationParticipant.objects.create(
        conversation=conversation,
        organization_membership=actor,
        role=ParticipantRole.ADMIN,
    )

    valid_members = OrganizationMembership.objects.filter(
        organization=organization, pk__in=participant_ids
    ).exclude(pk=actor.id)

    for member in valid_members:
        ConversationParticipant.objects.create(
            conversation=conversation,
            organization_membership=member,
            role=ParticipantRole.MEMBER,
        )

    Message.objects.create(
        conversation=conversation,
        sender=actor,
        message_type=MessageType.SYSTEM,
        content=f"{actor.employee.get_full_name() or actor.employee_code} created #{conversation.name}.",
    )
    return conversation, True


def unread_count_for_participant(conversation, participant):
    qs = conversation.messages.filter(deleted_at__isnull=True).exclude(
        sender_id=participant.organization_membership_id
    )
    if participant.last_read_at:
        qs = qs.filter(created_at__gt=participant.last_read_at)
    return qs.count()


@transaction.atomic
def mark_message_read(message, actor):
    receipt, _created = MessageReadReceipt.objects.get_or_create(
        message=message,
        organization_membership=actor,
        defaults={"read_at": timezone.now()},
    )
    participant = ConversationParticipant.objects.filter(
        conversation=message.conversation,
        organization_membership=actor,
        is_active=True,
    ).first()
    if participant and (not participant.last_read_at or message.created_at > participant.last_read_at):
        participant.last_read_at = message.created_at
        participant.save(update_fields=["last_read_at"])
    return receipt


def search_chat_for_actor(actor, query):
    q = (query or "").strip()
    if not q:
        return {"conversations": [], "messages": []}

    accessible_ids = ConversationParticipant.objects.filter(
        organization_membership=actor,
        is_active=True,
        conversation__organization_id=actor.organization_id,
        conversation__is_active=True,
    ).values_list("conversation_id", flat=True)

    conversations = (
        Conversation.objects.filter(pk__in=accessible_ids)
        .filter(
            Q(name__icontains=q)
            | Q(description__icontains=q)
            | Q(participants__organization_membership__employee__first_name__icontains=q)
            | Q(participants__organization_membership__employee__last_name__icontains=q)
            | Q(participants__organization_membership__employee_code__icontains=q)
        )
        .distinct()[:20]
    )

    messages = (
        Message.objects.filter(
            conversation_id__in=accessible_ids,
            deleted_at__isnull=True,
            content__icontains=q,
        )
        .select_related("conversation", "sender", "sender__employee")
        .order_by("-created_at")[:30]
    )

    return {"conversations": list(conversations), "messages": list(messages)}
