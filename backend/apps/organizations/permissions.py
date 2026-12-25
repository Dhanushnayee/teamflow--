from django.conf import settings
from rest_framework.exceptions import PermissionDenied

from .models import OrganizationMembership, OrganizationRole

# Server-side role permission matrix (Phase 4 foundation).
# Never rely on frontend button hiding alone for security.
ROLE_PERMISSIONS = {
    OrganizationRole.ADMIN: {
        "organization.view",
        "organization.create",
        "organization.update",
        "organization.delete",
        "employee.view",
        "employee.create",
        "employee.update",
        "employee.delete",
        "statistics.view",
        "team.view",
        "team.create",
        "team.update",
        "team.delete",
        "team.member_manage",
        "project.view",
        "project.create",
        "project.update",
        "project.delete",
        "project.member_manage",
        "task.view",
        "task.create",
        "task.update",
        "task.delete",
        "task.comment",
        "task.attachment",
        "chat.view",
        "chat.create",
        "chat.manage",
        "chat.message",
        "chat.attachment",
    },
    OrganizationRole.PROJECT_MANAGER: {
        "organization.view",
        "employee.view",
        "employee.create",
        "employee.update",
        "statistics.view",
        "team.view",
        "team.create",
        "team.update",
        "team.member_manage",
        "project.view",
        "project.create",
        "project.update",
        "project.member_manage",
        "task.view",
        "task.create",
        "task.update",
        "task.comment",
        "task.attachment",
        "chat.view",
        "chat.create",
        "chat.manage",
        "chat.message",
        "chat.attachment",
    },
    OrganizationRole.TEAM_LEADER: {
        "organization.view",
        "employee.view",
        "statistics.view",
        "team.view",
        "team.member_manage",
        "project.view",
        "project.member_manage",
        "task.view",
        "task.create",
        "task.update",
        "task.comment",
        "task.attachment",
        "chat.view",
        "chat.create",
        "chat.message",
        "chat.attachment",
    },
    OrganizationRole.EMPLOYEE: {
        "organization.view",
        "employee.view",
        "statistics.view",
        "team.view",
        "project.view",
        "task.view",
        "task.update",
        "task.comment",
        "task.attachment",
        "chat.view",
        "chat.create",
        "chat.message",
        "chat.attachment",
    },
}


def resolve_actor_role(request):
    """
    Resolve effective organization role for the current request.
    Authenticated users always derive role from their OrganizationMembership.
    Header role fallback is strictly gated behind TEAMFLOW_DEV_ALLOW_HEADER_IDENTITY.
    """
    user = getattr(request, "user", None)
    if user is not None and getattr(user, "is_authenticated", False):
        if getattr(user, "is_superuser", False):
            return OrganizationRole.ADMIN
        membership = OrganizationMembership.objects.filter(employee=user).first()
        if membership:
            return membership.role
        raise PermissionDenied("Authenticated user does not belong to an organization.")
    if not getattr(settings, "TEAMFLOW_DEV_ALLOW_HEADER_IDENTITY", False):
        raise PermissionDenied("Authentication required.")
    header_role = (request.headers.get("X-TeamFlow-Role") or "").strip()
    if header_role in OrganizationRole.values:
        return header_role
    return OrganizationRole.ADMIN


def has_permission(role, permission_key):
    return permission_key in ROLE_PERMISSIONS.get(role, set())


def require_permission(request, permission_key):
    role = resolve_actor_role(request)
    if not has_permission(role, permission_key):
        raise PermissionDenied(
            f"Role '{role}' does not have permission '{permission_key}'."
        )
    return role
