"""
Authorization layer for Phase 10 Notifications & Activity Center.
Reuses the isolated dev-only identity resolver from Phase 8 chat
(disabled automatically outside DEBUG) so JWT auth can replace it later.
"""

from rest_framework.exceptions import PermissionDenied

from apps.chat.permissions import resolve_chat_actor, resolve_ws_actor


def resolve_notification_actor(request, organization_id=None):
    return resolve_chat_actor(request, organization_id=organization_id)


def resolve_notification_ws_actor(scope, organization_id=None):
    return resolve_ws_actor(scope, organization_id=organization_id)


def assert_owns_notification(notification, actor):
    if actor.organization_id != notification.organization_id:
        raise PermissionDenied("Cross-organization notification access is forbidden.")
    if notification.recipient_id != actor.id:
        raise PermissionDenied("You can only access or modify your own notifications.")
