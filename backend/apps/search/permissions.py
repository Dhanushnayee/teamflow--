"""Authorization layer for Phase 12 Search & Smart Filtering.

Reuses the isolated dev-only identity resolver from Phase 8 (disabled outside
DEBUG mode). Enforces strict organization isolation, role checks for sharing
presets and viewing confidential employee IDs, saved-search ownership, and
strict personal isolation for search history.
"""

from rest_framework.exceptions import PermissionDenied

from apps.chat.permissions import resolve_chat_actor

PRIVILEGED_ROLES = {"organization_admin", "project_manager", "team_lead"}


def resolve_search_actor(request, organization_id=None):
    return resolve_chat_actor(request, organization_id=organization_id)


def can_view_employee_id(actor, target_membership):
    return (
        actor.role in PRIVILEGED_ROLES
        or int(actor.id) == int(target_membership.id)
    )


def can_share_search(actor):
    return actor.role in PRIVILEGED_ROLES


def assert_saved_search_read(actor, saved_search):
    if int(actor.organization_id) != int(saved_search.organization_id):
        raise PermissionDenied("Cross-organization saved search access is forbidden.")
    is_owner = int(saved_search.organization_membership_id) == int(actor.id)
    if not is_owner and not saved_search.is_shared:
        raise PermissionDenied("You do not have permission to view this saved search.")


def assert_saved_search_modify(actor, saved_search):
    if int(actor.organization_id) != int(saved_search.organization_id):
        raise PermissionDenied("Cross-organization saved search access is forbidden.")
    is_owner = int(saved_search.organization_membership_id) == int(actor.id)
    if not is_owner and actor.role != "organization_admin":
        raise PermissionDenied("Only the owner or an organization admin can modify this saved search.")


def assert_search_history_owner(actor, history_item):
    if int(actor.organization_id) != int(history_item.organization_id):
        raise PermissionDenied("Cross-organization search history access is forbidden.")
    if int(history_item.organization_membership_id) != int(actor.id):
        raise PermissionDenied("You can only manage your own search history.")
