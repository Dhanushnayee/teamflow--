"""Access-control helpers enforcing organization isolation and rate limits."""
from datetime import timedelta

from django.conf import settings
from django.utils import timezone
from rest_framework.exceptions import PermissionDenied, Throttled

from apps.ai_assistant.models import AIConversation, AIUsageLog
from apps.organizations.models import OrganizationMembership


def resolve_actor(request):
    """Resolve the active authenticated or development identity membership safely."""
    user = getattr(request, "user", None)
    if user is not None and getattr(user, "is_authenticated", False):
        actor = (
            OrganizationMembership.objects.select_related("organization")
            .filter(employee=user)
            .first()
        )
        if not actor:
            raise PermissionDenied("Authenticated user has no active organization membership.")
        return actor
    if not getattr(settings, "TEAMFLOW_DEV_ALLOW_HEADER_IDENTITY", False):
        raise PermissionDenied("Authentication required.")
    raw_id = request.headers.get("X-TeamFlow-Actor-Id") or request.query_params.get("actor_id")
    if raw_id:
        try:
            actor = OrganizationMembership.objects.select_related("organization").get(pk=int(raw_id))
            return actor
        except (ValueError, OrganizationMembership.DoesNotExist):
            raise PermissionDenied("Active employee identity not found.")
    actor = OrganizationMembership.objects.select_related("organization").order_by("id").first()
    if not actor:
        raise PermissionDenied("No active organization membership available.")
    return actor


def assert_conversation_owner(conversation: AIConversation, actor: OrganizationMembership):
    if (
        conversation.organization_id != actor.organization_id
        or conversation.user_id != actor.id
    ):
        raise PermissionDenied("You do not have access to this AI conversation.")


def check_user_rate_limit(actor: OrganizationMembership):
    limit = int(getattr(settings, "AI_MAX_REQUESTS_PER_USER", 30))
    window_start = timezone.now() - timedelta(minutes=60)
    used = AIUsageLog.objects.filter(
        organization_id=actor.organization_id,
        user_id=actor.id,
        created_at__gte=window_start,
    ).count()
    if used >= limit:
        AIUsageLog.objects.create(
            user=actor,
            organization=actor.organization,
            feature="rate_limit",
            provider="gemini",
            model=getattr(settings, "GEMINI_MODEL", "gemini-helium"),
            request_status=AIUsageLog.STATUS_RATE_LIMITED,
            error_code="RATE_LIMIT_EXCEEDED",
        )
        raise Throttled(detail=f"AI request limit reached ({limit}/hour). Please retry shortly.")
