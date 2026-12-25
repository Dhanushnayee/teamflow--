"""
Authorization rules for Phase 9 calendar & meetings.
Reuses the isolated dev-only identity resolver from apps.chat.permissions
so JWT authentication can replace identity resolution cleanly in the final phase.
"""

from rest_framework.exceptions import PermissionDenied

from apps.chat.permissions import resolve_chat_actor
from apps.organizations.models import OrganizationRole
from apps.projects.models import ProjectMembership
from apps.teams.models import TeamMembership

from .models import EventParticipant, EventVisibility


def resolve_calendar_actor(request, organization_id=None):
    return resolve_chat_actor(request, organization_id=organization_id)


def can_view_event(event, actor):
    if actor.organization_id != event.organization_id:
        return False
    if event.visibility == EventVisibility.ORGANIZATION:
        return True
    if event.created_by_id == actor.id:
        return True
    if EventParticipant.objects.filter(event=event, organization_membership=actor).exists():
        return True
    if actor.role == OrganizationRole.ADMIN:
        return True
    if event.visibility == EventVisibility.TEAM and event.related_team_id:
        return TeamMembership.objects.filter(
            team_id=event.related_team_id, organization_membership=actor
        ).exists()
    if event.visibility == EventVisibility.PROJECT and event.related_project_id:
        return ProjectMembership.objects.filter(
            project_id=event.related_project_id, organization_membership=actor
        ).exists()
    return False


def assert_can_view_event(event, actor):
    if not can_view_event(event, actor):
        raise PermissionDenied("You do not have permission to access this calendar event.")


def assert_can_manage_event(event, actor):
    if actor.organization_id != event.organization_id:
        raise PermissionDenied("Cross-organization calendar access is forbidden.")
    if event.created_by_id == actor.id:
        return
    if actor.role == OrganizationRole.ADMIN:
        return
    if event.visibility == EventVisibility.TEAM and actor.role in {
        OrganizationRole.TEAM_LEADER,
        OrganizationRole.PROJECT_MANAGER,
    }:
        return
    if event.visibility == EventVisibility.PROJECT and actor.role == OrganizationRole.PROJECT_MANAGER:
        return
    is_org_participant = EventParticipant.objects.filter(
        event=event, organization_membership=actor, is_organizer=True
    ).exists()
    if not is_org_participant:
        raise PermissionDenied("Only the organizer or an authorized manager can modify this event.")
