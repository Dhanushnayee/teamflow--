from django.db.models import Count, Q
from django.http import FileResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.organizations.models import OrganizationMembership

from .models import (
    Conversation,
    ConversationParticipant,
    ConversationType,
    Message,
    MessageAttachment,
    MessageReadReceipt,
    MessageType,
    ParticipantRole,
)
from .permissions import (
    assert_can_access_conversation,
    assert_can_delete_message,
    assert_can_edit_message,
    assert_can_manage_conversation,
    resolve_chat_actor,
)
from .serializers import (
    ConversationCreateSerializer,
    ConversationParticipantSerializer,
    ConversationSerializer,
    ConversationUpdateSerializer,
    MessageAttachmentSerializer,
    MessageReadReceiptSerializer,
    MessageSerializer,
    MessageWriteSerializer,
)
from .services import (
    broadcast_to_group,
    conversation_group_name,
    create_conversation,
    mark_message_read,
    search_chat_for_actor,
    validate_uploaded_attachment,
)


def _org_id_from_request(request):
    raw = request.query_params.get("organization") or request.data.get("organization")
    return int(raw) if raw and str(raw).isdigit() else None


class ConversationListCreateView(APIView):
    def get(self, request):
        actor = resolve_chat_actor(request, _org_id_from_request(request))
        conv_type = (request.query_params.get("type") or "").strip().upper()
        qs = (
            Conversation.objects.filter(
                organization=actor.organization,
                is_active=True,
                participants__organization_membership=actor,
                participants__is_active=True,
            )
            .select_related("created_by", "created_by__employee", "related_project", "related_team")
            .distinct()
            .order_by("-updated_at", "-id")
        )
        if conv_type in ConversationType.values:
            qs = qs.filter(conversation_type=conv_type)
        serializer = ConversationSerializer(qs, many=True, context={"actor": actor})
        return Response({"count": qs.count(), "results": serializer.data})

    def post(self, request):
        actor = resolve_chat_actor(request, _org_id_from_request(request))
        serializer = ConversationCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        conversation, created = create_conversation(actor, serializer.validated_data)
        data = ConversationSerializer(conversation, context={"actor": actor}).data
        return Response(
            data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class ConversationDetailView(APIView):
    def _get_conversation(self, pk):
        return get_object_or_404(
            Conversation.objects.select_related(
                "created_by", "created_by__employee", "related_project", "related_team"
            ),
            pk=pk,
        )

    def get(self, request, pk):
        conversation = self._get_conversation(pk)
        actor = resolve_chat_actor(request, conversation.organization_id)
        assert_can_access_conversation(conversation, actor)
        return Response(ConversationSerializer(conversation, context={"actor": actor}).data)

    def patch(self, request, pk):
        conversation = self._get_conversation(pk)
        actor = resolve_chat_actor(request, conversation.organization_id)
        assert_can_manage_conversation(conversation, actor)
        serializer = ConversationUpdateSerializer(conversation, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        payload = ConversationSerializer(conversation, context={"actor": actor}).data
        broadcast_to_group(conversation_group_name(conversation.id), "conversation.updated", payload)
        return Response(payload)

    def delete(self, request, pk):
        conversation = self._get_conversation(pk)
        actor = resolve_chat_actor(request, conversation.organization_id)
        assert_can_manage_conversation(conversation, actor)
        conversation.is_active = False
        conversation.save(update_fields=["is_active", "updated_at"])
        return Response(status=status.HTTP_204_NO_CONTENT)


class ConversationParticipantListCreateView(APIView):
    def get(self, request, pk):
        conversation = get_object_or_404(Conversation, pk=pk)
        actor = resolve_chat_actor(request, conversation.organization_id)
        assert_can_access_conversation(conversation, actor)
        participants = conversation.participants.filter(is_active=True).select_related(
            "organization_membership", "organization_membership__employee"
        )
        return Response(
            {
                "count": participants.count(),
                "results": ConversationParticipantSerializer(participants, many=True).data,
            }
        )

    def post(self, request, pk):
        conversation = get_object_or_404(Conversation, pk=pk)
        actor = resolve_chat_actor(request, conversation.organization_id)
        assert_can_manage_conversation(conversation, actor)
        member_id = request.data.get("organization_membership")
        if not member_id:
            raise ValidationError({"organization_membership": "Member ID is required."})
        member = OrganizationMembership.objects.filter(
            pk=member_id, organization=conversation.organization
        ).first()
        if not member:
            raise ValidationError(
                {"organization_membership": "Member must belong to the same organization."}
            )
        role = request.data.get("role", ParticipantRole.MEMBER)
        if role not in ParticipantRole.values:
            role = ParticipantRole.MEMBER
        participant, _created = ConversationParticipant.objects.update_or_create(
            conversation=conversation,
            organization_membership=member,
            defaults={"role": role, "is_active": True},
        )
        payload = ConversationParticipantSerializer(participant).data
        broadcast_to_group(conversation_group_name(conversation.id), "participant.joined", payload)
        return Response(payload, status=status.HTTP_201_CREATED)


class ConversationParticipantDeleteView(APIView):
    def delete(self, request, pk, participant_id):
        conversation = get_object_or_404(Conversation, pk=pk)
        actor = resolve_chat_actor(request, conversation.organization_id)
        assert_can_manage_conversation(conversation, actor)
        participant = get_object_or_404(
            ConversationParticipant, pk=participant_id, conversation=conversation, is_active=True
        )
        participant.is_active = False
        participant.save(update_fields=["is_active"])
        broadcast_to_group(
            conversation_group_name(conversation.id),
            "participant.left",
            {"id": participant.id, "organization_membership": participant.organization_membership_id},
        )
        return Response(status=status.HTTP_204_NO_CONTENT)


class ConversationMessageListCreateView(APIView):
    def get(self, request, pk):
        conversation = get_object_or_404(Conversation, pk=pk)
        actor = resolve_chat_actor(request, conversation.organization_id)
        assert_can_access_conversation(conversation, actor)

        limit = min(max(int(request.query_params.get("limit", 30) or 30), 1), 100)
        before_id = request.query_params.get("before")

        qs = (
            conversation.messages.select_related("sender", "sender__employee")
            .prefetch_related(
                "attachments",
                "read_receipts",
                "read_receipts__organization_membership",
                "read_receipts__organization_membership__employee",
            )
            .order_by("-id")
        )
        if before_id and str(before_id).isdigit():
            qs = qs.filter(id__lt=int(before_id))

        rows = list(qs[: limit + 1])
        has_more = len(rows) > limit
        rows = list(reversed(rows[:limit]))
        return Response(
            {
                "count": len(rows),
                "has_more": has_more,
                "results": MessageSerializer(rows, many=True).data,
            }
        )

    def post(self, request, pk):
        conversation = get_object_or_404(Conversation, pk=pk)
        actor = resolve_chat_actor(request, conversation.organization_id)
        assert_can_access_conversation(conversation, actor)

        # Always enforce sender server-side; ignore any sender field in request body
        serializer = MessageWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        parent_message = None
        parent_id = serializer.validated_data.get("parent_message")
        if parent_id is not None:
            parent_message = Message.objects.filter(
                pk=parent_id, conversation=conversation, deleted_at__isnull=True
            ).first()
            if not parent_message:
                raise ValidationError(
                    {"parent_message": "Parent message not found in this conversation."}
                )

        msg = Message.objects.create(
            conversation=conversation,
            sender=actor,
            parent_message=parent_message,
            topic=serializer.validated_data.get("topic") or "",
            message_type=serializer.validated_data["message_type"],
            content=serializer.validated_data["content"],
        )
        conversation.updated_at = timezone.now()
        conversation.save(update_fields=["updated_at"])

        payload = MessageSerializer(msg).data
        broadcast_to_group(conversation_group_name(conversation.id), "message.created", payload)
        return Response(payload, status=status.HTTP_201_CREATED)


class ConversationThreadListView(APIView):
    def get(self, request, pk):
        conversation = get_object_or_404(Conversation, pk=pk)
        actor = resolve_chat_actor(request, conversation.organization_id)
        assert_can_access_conversation(conversation, actor)

        qs = (
            conversation.messages.filter(deleted_at__isnull=True)
            .select_related("sender", "sender__employee")
            .prefetch_related(
                "attachments",
                "read_receipts",
                "read_receipts__organization_membership",
                "read_receipts__organization_membership__employee",
            )
            .annotate(reply_count=Count("replies", filter=Q(replies__deleted_at__isnull=True)))
            .order_by("created_at", "id")
        )
        topic = (request.query_params.get("topic") or "").strip()
        if topic:
            qs = qs.filter(topic__icontains=topic)
        query = (request.query_params.get("q") or "").strip()
        if query:
            qs = qs.filter(Q(content__icontains=query) | Q(topic__icontains=query))
        pinned = (request.query_params.get("pinned") or "").strip().lower()
        if pinned in {"1", "true", "yes"}:
            qs = qs.filter(is_pinned=True)

        rows = list(qs[:200])
        return Response(
            {
                "count": len(rows),
                "results": MessageSerializer(rows, many=True).data,
            }
        )


class MessagePinToggleView(APIView):
    def post(self, request, pk):
        msg = get_object_or_404(Message.objects.select_related("conversation"), pk=pk)
        actor = resolve_chat_actor(request, msg.conversation.organization_id)
        assert_can_access_conversation(msg.conversation, actor)

        msg.is_pinned = not msg.is_pinned
        msg.save(update_fields=["is_pinned", "updated_at"])

        payload = MessageSerializer(msg).data
        broadcast_to_group(conversation_group_name(msg.conversation_id), "message.updated", payload)
        return Response(payload, status=status.HTTP_200_OK)


class MessageDetailView(APIView):
    def patch(self, request, pk):
        msg = get_object_or_404(Message.objects.select_related("conversation"), pk=pk)
        actor = resolve_chat_actor(request, msg.conversation.organization_id)
        assert_can_edit_message(msg, actor)

        content = (request.data.get("content") or "").strip()
        if not content:
            raise ValidationError({"content": "Edited message content cannot be empty."})
        msg.content = content
        msg.edited_at = timezone.now()
        msg.save(update_fields=["content", "edited_at", "updated_at"])

        payload = MessageSerializer(msg).data
        broadcast_to_group(conversation_group_name(msg.conversation_id), "message.updated", payload)
        return Response(payload)

    def delete(self, request, pk):
        msg = get_object_or_404(Message.objects.select_related("conversation"), pk=pk)
        actor = resolve_chat_actor(request, msg.conversation.organization_id)
        assert_can_delete_message(msg, actor)

        msg.deleted_at = timezone.now()
        msg.content = ""
        msg.save(update_fields=["deleted_at", "content", "updated_at"])

        payload = MessageSerializer(msg).data
        broadcast_to_group(conversation_group_name(msg.conversation_id), "message.deleted", payload)
        return Response(payload)


class MessageReadReceiptCreateView(APIView):
    def post(self, request, pk):
        msg = get_object_or_404(Message.objects.select_related("conversation"), pk=pk)
        actor = resolve_chat_actor(request, msg.conversation.organization_id)
        assert_can_access_conversation(msg.conversation, actor)

        receipt = mark_message_read(msg, actor)
        payload = MessageReadReceiptSerializer(receipt).data
        broadcast_to_group(conversation_group_name(msg.conversation_id), "message.read", payload)
        return Response(payload, status=status.HTTP_200_OK)


class ConversationReadStatusView(APIView):
    def get(self, request, pk):
        conversation = get_object_or_404(Conversation, pk=pk)
        actor = resolve_chat_actor(request, conversation.organization_id)
        assert_can_access_conversation(conversation, actor)

        participants = conversation.participants.filter(is_active=True).select_related(
            "organization_membership", "organization_membership__employee"
        )
        return Response(
            {
                "conversation": conversation.id,
                "participants": [
                    {
                        "organization_membership": p.organization_membership_id,
                        "last_read_at": p.last_read_at,
                    }
                    for p in participants
                ],
                "receipts": MessageReadReceiptSerializer(
                    MessageReadReceipt.objects.filter(message__conversation=conversation).select_related(
                        "organization_membership", "organization_membership__employee"
                    ),
                    many=True,
                ).data,
            }
        )


class MessageAttachmentUploadView(APIView):
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request, pk):
        msg = get_object_or_404(Message.objects.select_related("conversation"), pk=pk)
        actor = resolve_chat_actor(request, msg.conversation.organization_id)
        assert_can_access_conversation(msg.conversation, actor)
        if msg.sender_id != actor.id:
            return Response(
                {"message": "Only the message sender can attach files to this message."},
                status=status.HTTP_403_FORBIDDEN,
            )

        uploaded = request.FILES.get("file")
        filename, mime_type, size = validate_uploaded_attachment(uploaded)
        attachment = MessageAttachment.objects.create(
            message=msg,
            file=uploaded,
            original_filename=filename,
            file_size=size,
            mime_type=mime_type,
            uploaded_by=actor,
        )
        if msg.message_type == MessageType.TEXT and mime_type.startswith("image/"):
            msg.message_type = MessageType.IMAGE
            msg.save(update_fields=["message_type", "updated_at"])
        elif msg.message_type == MessageType.TEXT:
            msg.message_type = MessageType.FILE
            msg.save(update_fields=["message_type", "updated_at"])

        payload = MessageAttachmentSerializer(attachment).data
        broadcast_to_group(
            conversation_group_name(msg.conversation_id),
            "message.updated",
            MessageSerializer(msg).data,
        )
        return Response(payload, status=status.HTTP_201_CREATED)


class MessageAttachmentDetailView(APIView):
    def get(self, request, pk):
        attachment = get_object_or_404(
            MessageAttachment.objects.select_related("message", "message__conversation"), pk=pk
        )
        actor = resolve_chat_actor(request, attachment.message.conversation.organization_id)
        assert_can_access_conversation(attachment.message.conversation, actor)

        response = FileResponse(
            attachment.file.open("rb"),
            content_type=attachment.mime_type or "application/octet-stream",
        )
        safe_name = attachment.original_filename.replace('"', "").replace("\r", "").replace("\n", "")
        disposition = "inline" if attachment.mime_type.startswith("image/") else "attachment"
        response["Content-Disposition"] = f'{disposition}; filename="{safe_name}"'
        response["X-Content-Type-Options"] = "nosniff"
        return response

    def delete(self, request, pk):
        attachment = get_object_or_404(
            MessageAttachment.objects.select_related("message", "message__conversation"), pk=pk
        )
        actor = resolve_chat_actor(request, attachment.message.conversation.organization_id)
        assert_can_delete_message(attachment.message, actor)
        if attachment.file:
            attachment.file.delete(save=False)
        attachment.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class ChatSearchView(APIView):
    def get(self, request):
        actor = resolve_chat_actor(request, _org_id_from_request(request))
        query = request.query_params.get("q", "")
        result = search_chat_for_actor(actor, query)
        return Response(
            {
                "query": query,
                "conversations": ConversationSerializer(
                    result["conversations"], many=True, context={"actor": actor}
                ).data,
                "messages": MessageSerializer(result["messages"], many=True).data,
            }
        )
