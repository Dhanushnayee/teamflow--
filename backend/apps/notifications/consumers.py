import json

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncWebsocketConsumer
from django.utils import timezone

from .permissions import resolve_notification_ws_actor
from .services import get_unread_count, notification_group_name


class NotificationConsumer(AsyncWebsocketConsumer):
    """Real-time notification stream scoped strictly to the authorized recipient."""

    async def connect(self):
        self.actor = await database_sync_to_async(resolve_notification_ws_actor)(self.scope)
        if not self.actor:
            await self.close(code=4403)
            return

        self.group_name = notification_group_name(self.actor.id)
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()

        unread_count = await database_sync_to_async(get_unread_count)(self.actor)
        await self.send(
            text_data=json.dumps(
                {
                    "type": "notification.snapshot",
                    "data": {
                        "actor_id": self.actor.id,
                        "unread_count": unread_count,
                    },
                }
            )
        )

    async def disconnect(self, _close_code):
        if hasattr(self, "group_name"):
            await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def receive(self, text_data=None, bytes_data=None):
        if not text_data:
            return
        try:
            payload = json.loads(text_data)
        except json.JSONDecodeError:
            return
        if payload.get("type") == "ping":
            await self.send(
                text_data=json.dumps(
                    {"type": "pong", "ts": timezone.now().isoformat()}
                )
            )

    async def notification_event(self, event):
        await self.send(
            text_data=json.dumps(
                {
                    "type": event.get("event_type", "notification.created"),
                    "data": event.get("data", {}),
                }
            )
        )
