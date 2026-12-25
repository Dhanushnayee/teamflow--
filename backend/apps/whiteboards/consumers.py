"""Django Channels WebSocket consumer for real-time collaborative whiteboard editing."""
from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer

from apps.organizations.models import MembershipStatus, OrganizationMembership

from .models import Whiteboard, WhiteboardObject, WhiteboardRole
from .permissions import get_board_access_role

CURSOR_PALETTE = [
    "#2563eb",
    "#dc2626",
    "#16a34a",
    "#d97706",
    "#7c3aed",
    "#0891b2",
    "#db2777",
    "#4f46e5",
]

# In-process room presence registry (multi-worker presence broadcasts through Redis channel layer)
_ROOM_PRESENCE: dict[int, dict[str, dict]] = {}


class WhiteboardConsumer(AsyncJsonWebsocketConsumer):
    async def connect(self):
        self.board_id = int(self.scope["url_route"]["kwargs"]["board_id"])
        self.group_name = f"whiteboard_{self.board_id}"
        self.membership = await self._resolve_membership()
        self.role = await self._resolve_board_role()

        if not self.membership or not self.role:
            await self.close(code=4403)
            return

        color = CURSOR_PALETTE[self.membership.id % len(CURSOR_PALETTE)]
        self.user_info = {
            "id": self.membership.id,
            "name": self.membership.full_name,
            "role": self.role,
            "color": color,
        }

        await self.channel_layer.group_add(self.group_name, self.channel_name)
        await self.accept()

        room = _ROOM_PRESENCE.setdefault(self.board_id, {})
        room[self.channel_name] = self.user_info

        await self.send_json(
            {
                "type": "presence.snapshot",
                "data": {"users": self._unique_users(room)},
            }
        )
        await self.channel_layer.group_send(
            self.group_name,
            {
                "type": "wb_event",
                "event_type": "user.joined",
                "data": {"user": self.user_info, "users": self._unique_users(room)},
                "sender_channel": self.channel_name,
            },
        )

    async def disconnect(self, close_code):
        if hasattr(self, "group_name"):
            room = _ROOM_PRESENCE.get(self.board_id, {})
            room.pop(self.channel_name, None)
            if not room and self.board_id in _ROOM_PRESENCE:
                _ROOM_PRESENCE.pop(self.board_id, None)
            await self.channel_layer.group_send(
                self.group_name,
                {
                    "type": "wb_event",
                    "event_type": "user.left",
                    "data": {
                        "user_id": getattr(self, "membership", None).id if getattr(self, "membership", None) else None,
                        "users": self._unique_users(room),
                    },
                    "sender_channel": self.channel_name,
                },
            )
            await self.channel_layer.group_discard(self.group_name, self.channel_name)

    async def receive_json(self, content, **kwargs):
        event_type = content.get("type")
        if event_type == "ping":
            await self.send_json({"type": "pong"})
            return

        if event_type == "cursor.move":
            await self.channel_layer.group_send(
                self.group_name,
                {
                    "type": "wb_event",
                    "event_type": "cursor.moved",
                    "data": {
                        "user_id": self.user_info["id"],
                        "name": self.user_info["name"],
                        "color": self.user_info["color"],
                        "x": float(content.get("x") or 0),
                        "y": float(content.get("y") or 0),
                    },
                    "sender_channel": self.channel_name,
                },
            )
            return

        if self.role == WhiteboardRole.VIEWER:
            await self.send_json({"type": "error", "message": "View-only access cannot modify this board."})
            return

        if event_type in {"object.create", "object.update", "object.delete"}:
            payload = content.get("data") or {}
            if event_type == "object.create" and payload.get("id"):
                await self._upsert_object(payload)
                await self._broadcast(event_type="object.created", data=payload)
            elif event_type == "object.update" and payload.get("id"):
                await self._upsert_object(payload)
                await self._broadcast(event_type="object.updated", data=payload)
            elif event_type == "object.delete" and payload.get("id"):
                await self._delete_object(payload["id"])
                await self._broadcast(event_type="object.deleted", data={"id": payload["id"]})

    async def _broadcast(self, event_type, data):
        await self.channel_layer.group_send(
            self.group_name,
            {
                "type": "wb_event",
                "event_type": event_type,
                "data": data,
                "sender_channel": self.channel_name,
            },
        )

    async def wb_event(self, event):
        if event.get("sender_channel") == self.channel_name and event.get("event_type") == "cursor.moved":
            return
        await self.send_json(
            {
                "type": event["event_type"],
                "data": event["data"],
            }
        )

    def _unique_users(self, room):
        seen = {}
        for info in room.values():
            seen[info["id"]] = info
        return list(seen.values())

    @database_sync_to_async
    def _resolve_membership(self):
        user = self.scope.get("user")
        if user and getattr(user, "is_authenticated", False):
            return (
                OrganizationMembership.objects.filter(employee=user, status=MembershipStatus.ACTIVE)
                .order_by("id")
                .first()
            )
        return None

    @database_sync_to_async
    def _resolve_board_role(self):
        if not self.membership:
            return None
        board = Whiteboard.objects.filter(pk=self.board_id, is_archived=False).first()
        return get_board_access_role(board, self.membership)

    @database_sync_to_async
    def _upsert_object(self, payload):
        board = Whiteboard.objects.filter(pk=self.board_id, is_archived=False).first()
        if not board:
            return
        WhiteboardObject.objects.update_or_create(
            board=board,
            object_id=str(payload["id"])[:64],
            defaults={
                "object_type": str(payload.get("type") or "rect")[:32],
                "x": float(payload.get("x") or 0),
                "y": float(payload.get("y") or 0),
                "width": float(payload.get("width") or 0),
                "height": float(payload.get("height") or 0),
                "rotation": float(payload.get("rotation") or 0),
                "z_index": int(payload.get("z_index") or 0),
                "group_id": str(payload.get("groupId") or "")[:64],
                "locked": bool(payload.get("locked", False)),
                "data": payload.get("data") if isinstance(payload.get("data"), dict) else {},
                "updated_by": self.membership,
            },
        )
        board.revision += 1
        board.save(update_fields=["revision", "updated_at"])

    @database_sync_to_async
    def _delete_object(self, object_id):
        WhiteboardObject.objects.filter(board_id=self.board_id, object_id=str(object_id)[:64]).delete()
