from rest_framework.exceptions import PermissionDenied

from apps.chat.permissions import resolve_chat_actor


def resolve_profile_actor(request, organization_id=None):
    return resolve_chat_actor(request, organization_id=organization_id)


def assert_can_view_org_settings(actor, organization_id):
    if int(actor.organization_id) != int(organization_id):
        raise PermissionDenied("Cross-organization settings access is forbidden.")


def assert_can_edit_org_settings(actor, organization_id):
    if int(actor.organization_id) != int(organization_id):
        raise PermissionDenied("Cross-organization settings update is forbidden.")
    if actor.role != "organization_admin":
        raise PermissionDenied("Only organization admins can modify workspace and branding settings.")
