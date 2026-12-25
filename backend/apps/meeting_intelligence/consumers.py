import json

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncWebsocketConsumer

from apps.calendar_events.models import CalendarEvent
from apps.organizations.models import OrganizationMembership


class MeetingConsumer(AsyncWebsocketConsumer):
    """Real-time meeting room consumer validating organization membership."""

    async def connect(self):
        self.meeting_id = self.scope["url_route"]["kwargs"].get("meeting_id")
        query_string = self.scope.get("query_string", b"").decode("utf-8")
        actor_id = 1
        for pair in query_string.split("&"):
            if pair.startswith("actor_id="):
                raw = pair.split("=", 1)[1]
                if raw.isdigit():
                    actor_id = int(raw)

        allowed = await self._can_access(self.meeting_id, actor_id)
        if not allowed:
            await self.close(code=4403)
            return

        self.group_name = f"meeting_{self.meeting_id}"
        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()
        await self.send(text_data=json.dumps({"type": "connection.ready", "meeting_id": int(self.meeting_id)}))

    async def disconnect(self, close_code):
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
            await self.send(text_data=json.dumps({"type": "pong"}))

    async def meeting_event(self, event):
        await self.send(text_data=json.dumps(event.get("payload", {})))

    @database_sync_to_async
    def _can_access(self, meeting_id, actor_id):
        try:
            meeting = CalendarEvent.objects.get(pk=meeting_id)
            actor = OrganizationMembership.objects.get(pk=actor_id)
            return actor.organization_id == meeting.organization_id
        except (CalendarEvent.DoesNotExist, OrganizationMembership.DoesNotExist):
            return False
