"""
Isolated development-only identity & authorization layer for Phase 8 chat.

IMPORTANT:
- Login/Signup and JWT authentication arrive in the final phase.
- When settings.DEBUG is False, development header identity fallback is
  strictly DISABLED and requests must carry an authenticated Django user.
- Authorization functions accept an `OrganizationMembership` actor object so
  the JWT auth middleware can replace `resolve_chat_actor` cleanly later.
"""

from django.conf import settings
from rest_framework.exceptions import PermissionDenied

from apps.organizations.models import OrganizationMembership, OrganizationRole
from apps.teams.models import TeamMembership

from .models import ConversationParticipant, ConversationType, ParticipantRole


def _lookup_membership(actor_id=None, org_id=None):
    qs = OrganizationMembership.objects.select_related("organization", "employee")
    if org_id is not None:
        qs = qs.filter(organization_id=org_id)
    if actor_id is not None:
        return qs.filter(pk=actor_id).first()
    return None


def resolve_chat_actor(request, organization_id=None):
    """
    Resolve the acting OrganizationMembership server-side.
    Never trust a sender_id supplied in the message body.
    """
    user = getattr(request, "user", None)
    if user is not None and getattr(user, "is_authenticated", False):
        qs = OrganizationMembership.objects.select_related("organization", "employee").filter(
            employee=user
        )
        if organization_id is not None:
            qs = qs.filter(organization_id=organization_id)
        membership = qs.first()
        if membership:
            return membership
        raise PermissionDenied("Authenticated user does not belong to this organization.")

    # Isolated development-only fallback (strictly disabled outside DEBUG)
    if not getattr(settings, "TEAMFLOW_DEV_ALLOW_HEADER_IDENTITY", False):
        raise PermissionDenied(
            "Authentication required. Development identity fallback is disabled."
        )

    raw_actor_id = (
        request.headers.get("X-TeamFlow-Actor-Id")
        or request.query_params.get("actor_id")
        or ""
    ).strip()

    actor_id = int(raw_actor_id) if raw_actor_id.isdigit() and int(raw_actor_id) > 0 else None
    if actor_id is not None:
        membership = _lookup_membership(actor_id=actor_id, org_id=organization_id)
        if not membership:
            raise PermissionDenied(
                "Development actor does not belong to the requested organization."
            )
        return membership

    # Local dev default: first active membership in requested organization (or globally)
    qs = OrganizationMembership.objects.select_related("organization", "employee").order_by("id")
    if organization_id is not None:
        qs = qs.filter(organization_id=organization_id)
    membership = qs.first()
    if not membership:
        raise PermissionDenied("No active organization membership available for dev identity.")
    return membership


def resolve_ws_actor(scope, organization_id=None):
    """
    Resolve OrganizationMembership for WebSocket connections.
    Reuses Django Channels AuthMiddleware user if authenticated, otherwise uses
    isolated dev-only query parameter when TEAMFLOW_DEV_ALLOW_HEADER_IDENTITY is True.
    """
    user = scope.get("user")
    if user is not None and getattr(user, "is_authenticated", False):
        qs = OrganizationMembership.objects.select_related("organization", "employee").filter(
            employee=user
        )
        if organization_id is not None:
            qs = qs.filter(organization_id=organization_id)
        membership = qs.first()
        if membership:
            return membership
        return None

    if not getattr(settings, "TEAMFLOW_DEV_ALLOW_HEADER_IDENTITY", False):
        return None

    from urllib.parse import parse_qs

    query_string = (scope.get("query_string") or b"").decode("utf-8")
    params = parse_qs(query_string)
    raw_actor = (params.get("actor_id") or [""])[0].strip()
    actor_id = int(raw_actor) if raw_actor.isdigit() and int(raw_actor) > 0 else None
    if actor_id is not None:
        return _lookup_membership(actor_id=actor_id, org_id=organization_id)

    qs = OrganizationMembership.objects.select_related("organization", "employee").order_by("id")
    if organization_id is not None:
        qs = qs.filter(organization_id=organization_id)
    return qs.first()


def get_active_participation(conversation, actor):
    return ConversationParticipant.objects.filter(
        conversation=conversation,
        organization_membership=actor,
        is_active=True,
    ).first()


def assert_can_access_conversation(conversation, actor):
    if not conversation.is_active:
        raise PermissionDenied("Conversation is no longer active.")
    if actor.organization_id != conversation.organization_id:
        raise PermissionDenied("Cross-organization conversation access is forbidden.")

    if conversation.conversation_type == ConversationType.TEAM_CHANNEL and conversation.related_team_id:
        in_team = TeamMembership.objects.filter(
            team_id=conversation.related_team_id,
            organization_membership=actor,
        ).exists()
        is_org_admin = actor.role == OrganizationRole.ADMIN
        if not in_team and not is_org_admin:
            raise PermissionDenied("Only members of the associated team can access this channel.")

    participation = get_active_participation(conversation, actor)
    if not participation:
        raise PermissionDenied("You are not an active participant in this conversation.")
    return participation


def assert_can_manage_conversation(conversation, actor):
    participation = assert_can_access_conversation(conversation, actor)
    if conversation.conversation_type == ConversationType.DIRECT:
        raise PermissionDenied("Participants cannot be changed on a direct conversation.")
    if (
        participation.role != ParticipantRole.ADMIN
        and conversation.created_by_id != actor.id
        and actor.role != OrganizationRole.ADMIN
    ):
        raise PermissionDenied("Only conversation admins or the creator can manage this conversation.")
    return participation


def assert_can_edit_message(message, actor):
    assert_can_access_conversation(message.conversation, actor)
    if message.deleted_at is not None:
        raise PermissionDenied("Deleted messages cannot be edited.")
    if message.sender_id != actor.id:
        raise PermissionDenied("You can only edit your own messages.")


def assert_can_delete_message(message, actor):
    participation = assert_can_access_conversation(message.conversation, actor)
    is_owner = message.sender_id == actor.id
    is_admin = participation.role == ParticipantRole.ADMIN or actor.role == OrganizationRole.ADMIN
    if not is_owner and not is_admin:
        raise PermissionDenied("You can only delete your own messages.")
