from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from django.utils import timezone

from .models import Conversation, Message, MessageType
from .permissions import assert_can_access_conversation, resolve_ws_actor
from .serializers import MessageReadReceiptSerializer, MessageSerializer
from .services import conversation_group_name, mark_message_read, presence_group_name


class ConversationConsumer(AsyncJsonWebsocketConsumer):
    """
    Real-time WebSocket consumer for a single conversation room.
    Persists messages to MySQL before broadcasting via Redis channel layer.
    """

    async def connect(self):
        self.conversation_id = int(self.scope["url_route"]["kwargs"]["conversation_id"])
        self.room_group_name = conversation_group_name(self.conversation_id)

        allowed, actor_info = await self._authorize_connection()
        if not allowed:
            await self.close(code=4403)
            return

        self.actor_id = actor_info["id"]
        self.actor_name = actor_info["full_name"]

        await self.channel_layer.group_add(self.room_group_name, self.channel_name)
        await self.accept()

    async def disconnect(self, close_code):
        if hasattr(self, "room_group_name"):
            await self.channel_layer.group_send(
                self.room_group_name,
                {
                    "type": "typing.update",
                    "payload": {
                        "conversation_id": self.conversation_id,
                        "member_id": getattr(self, "actor_id", None),
                        "full_name": getattr(self, "actor_name", ""),
                        "is_typing": False,
                    },
                },
            )
            await self.channel_layer.group_discard(self.room_group_name, self.channel_name)

    async def receive_json(self, content, **kwargs):
        event_type = content.get("type")

        if event_type == "typing":
            await self.channel_layer.group_send(
                self.room_group_name,
                {
                    "type": "typing.update",
                    "payload": {
                        "conversation_id": self.conversation_id,
                        "member_id": self.actor_id,
                        "full_name": self.actor_name,
                        "is_typing": bool(content.get("is_typing")),
                    },
                },
            )
            return

        if event_type == "message.send":
            text = (content.get("content") or "").strip()
            if not text:
                await self.send_json({"type": "error", "message": "Message content cannot be empty."})
                return
            payload = await self._persist_message(text)
            if payload:
                await self.channel_layer.group_send(
                    self.room_group_name,
                    {"type": "message.created", "payload": payload},
                )
            return

        if event_type == "message.read":
            message_id = content.get("message_id")
            if message_id:
                receipt = await self._persist_read_receipt(message_id)
                if receipt:
                    await self.channel_layer.group_send(
                        self.room_group_name,
                        {"type": "message.read", "payload": receipt},
                    )
            return

        if event_type == "ping":
            await self.send_json({"type": "pong", "ts": timezone.now().isoformat()})

    async def message_created(self, event):
        await self.send_json({"type": "message.created", "data": event["payload"]})

    async def message_updated(self, event):
        await self.send_json({"type": "message.updated", "data": event["payload"]})

    async def message_deleted(self, event):
        await self.send_json({"type": "message.deleted", "data": event["payload"]})

    async def message_read(self, event):
        await self.send_json({"type": "message.read", "data": event["payload"]})

    async def typing_update(self, event):
        await self.send_json({"type": "typing.update", "data": event["payload"]})

    async def participant_joined(self, event):
        await self.send_json({"type": "participant.joined", "data": event["payload"]})

    async def participant_left(self, event):
        await self.send_json({"type": "participant.left", "data": event["payload"]})

    async def conversation_updated(self, event):
        await self.send_json({"type": "conversation.updated", "data": event["payload"]})

    @database_sync_to_async
    def _authorize_connection(self):
        conversation = Conversation.objects.filter(pk=self.conversation_id).first()
        if not conversation:
            return False, None
        actor = resolve_ws_actor(self.scope, organization_id=conversation.organization_id)
        if not actor:
            return False, None
        try:
            assert_can_access_conversation(conversation, actor)
        except Exception:
            return False, None
        full_name = actor.employee.get_full_name().strip() or actor.employee.username or actor.employee_code
        return True, {"id": actor.id, "full_name": full_name}

    @database_sync_to_async
    def _persist_message(self, text):
        conversation = Conversation.objects.filter(pk=self.conversation_id).first()
        actor = resolve_ws_actor(self.scope, organization_id=conversation.organization_id) if conversation else None
        if not conversation or not actor:
            return None
        assert_can_access_conversation(conversation, actor)
        msg = Message.objects.create(
            conversation=conversation,
            sender=actor,
            message_type=MessageType.TEXT,
            content=text,
        )
        conversation.updated_at = timezone.now()
        conversation.save(update_fields=["updated_at"])
        return MessageSerializer(msg).data

    @database_sync_to_async
    def _persist_read_receipt(self, message_id):
        msg = (
            Message.objects.select_related("conversation")
            .filter(pk=message_id, conversation_id=self.conversation_id)
            .first()
        )
        if not msg:
            return None
        actor = resolve_ws_actor(self.scope, organization_id=msg.conversation.organization_id)
        if not actor:
            return None
        receipt = mark_message_read(msg, actor)
        return MessageReadReceiptSerializer(receipt).data


class PresenceConsumer(AsyncJsonWebsocketConsumer):
    """Tracks online/offline presence scoped to an organization."""

    # In-process connection tracking (multi-worker deployments should back this with Redis sets)
    _connections_by_org = {}

    async def connect(self):
        actor_info = await self._authorize_actor()
        if not actor_info:
            await self.close(code=4403)
            return

        self.org_id = actor_info["organization_id"]
        self.actor_id = actor_info["id"]
        self.group_name = presence_group_name(self.org_id)

        org_map = self._connections_by_org.setdefault(self.org_id, {})
        org_map[self.actor_id] = org_map.get(self.actor_id, 0) + 1

        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()

        await self.send_json(
            {
                "type": "presence.snapshot",
                "data": {"online_member_ids": sorted(org_map.keys())},
            }
        )
        await self.channel_layer.group_send(
            self.group_name,
            {
                "type": "presence.update",
                "payload": {
                    "member_id": self.actor_id,
                    "status": "online",
                    "online_member_ids": sorted(org_map.keys()),
                },
            },
        )

    async def disconnect(self, close_code):
        if not hasattr(self, "org_id"):
            return
        org_map = self._connections_by_org.get(self.org_id, {})
        if self.actor_id in org_map:
            org_map[self.actor_id] -= 1
            if org_map[self.actor_id] <= 0:
                del org_map[self.actor_id]

        await self.channel_layer.group_send(
            self.group_name,
            {
                "type": "presence.update",
                "payload": {
                    "member_id": self.actor_id,
                    "status": "online" if self.actor_id in org_map else "offline",
                    "online_member_ids": sorted(org_map.keys()),
                },
            },
        )
        await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def presence_update(self, event):
        await self.send_json({"type": "presence.update", "data": event["payload"]})

    @database_sync_to_async
    def _authorize_actor(self):
        from urllib.parse import parse_qs

        params = parse_qs((self.scope.get("query_string") or b"").decode("utf-8"))
        raw_org = (params.get("organization") or [""])[0].strip()
        org_id = int(raw_org) if raw_org.isdigit() else None
        actor = resolve_ws_actor(self.scope, organization_id=org_id)
        if not actor:
            return None
        return {"id": actor.id, "organization_id": actor.organization_id}
