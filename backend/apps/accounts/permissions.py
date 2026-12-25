"""Backend-enforced 7-role RBAC reusing OrganizationMembership."""
from rest_framework import permissions

from apps.organizations.models import MembershipStatus, OrganizationMembership

ROLE_RANK = {
    "guest": 10,
    "employee": 20,
    "team_leader": 30,
    "manager": 40,
    "project_manager": 40,
    "organization_admin": 50,
    "organization_owner": 60,
    "super_admin": 70,
}


ROLE_LABELS = {
    "guest": "Guest / Viewer",
    "employee": "Employee",
    "team_leader": "Team Leader",
    "manager": "Manager",
    "project_manager": "Project Manager",
    "organization_admin": "Organization Admin",
    "organization_owner": "Organization Owner",
    "super_admin": "Super Admin",
}

ROLE_PERMISSIONS = {
    "organization_admin": [
        "ai.project_insights",
        "analytics.view",
        "automations.manage",
        "calendar.all.view",
        "calendar.org.view",
        "calendar.project.view",
        "chat.attachment",
        "chat.create",
        "chat.manage",
        "chat.message",
        "chat.view",
        "decision_register.view",
        "employee.create",
        "employee.delete",
        "employee.manage",
        "employee.update",
        "employee.view",
        "files.all.view",
        "integrations.manage",
        "meeting_minutes.view",
        "organization.create",
        "organization.delete",
        "organization.details.manage",
        "organization.settings.manage",
        "organization.update",
        "organization.view",
        "project.create",
        "project.delete",
        "project.member_manage",
        "project.overview.view",
        "project.update",
        "project.view",
        "reports.view",
        "statistics.view",
        "task.all.view",
        "task.attachment",
        "task.comment",
        "task.create",
        "task.delete",
        "task.overview.view",
        "task.templates.view",
        "task.update",
        "task.view",
        "team.create",
        "team.delete",
        "team.member_manage",
        "team.overview.view",
        "team.update",
        "team.view",
        "whiteboard.create",
        "whiteboard.share",
        "whiteboard.view",
        "workflows.manage",
        "workspace.settings.manage",
    ],
    "project_manager": [
        "ai.project_insights",
        "analytics.view",
        "calendar.all.view",
        "calendar.project.view",
        "chat.attachment",
        "chat.create",
        "chat.manage",
        "chat.message",
        "chat.view",
        "decision_register.view",
        "employee.create",
        "employee.update",
        "employee.view",
        "meeting_minutes.view",
        "organization.view",
        "project.create",
        "project.member_manage",
        "project.overview.view",
        "project.update",
        "project.view",
        "reports.view",
        "statistics.view",
        "task.all.view",
        "task.attachment",
        "task.comment",
        "task.create",
        "task.overview.view",
        "task.templates.view",
        "task.update",
        "task.view",
        "team.create",
        "team.member_manage",
        "team.overview.view",
        "team.update",
        "team.view",
        "whiteboard.create",
        "whiteboard.share",
        "whiteboard.view",
        "workspace.settings.manage",
    ],
    "team_leader": [
        "ai.project_insights",
        "analytics.view",
        "calendar.all.view",
        "calendar.project.view",
        "chat.attachment",
        "chat.create",
        "chat.message",
        "chat.view",
        "decision_register.view",
        "employee.view",
        "meeting_minutes.view",
        "organization.view",
        "project.member_manage",
        "project.overview.view",
        "project.view",
        "reports.view",
        "statistics.view",
        "task.all.view",
        "task.attachment",
        "task.comment",
        "task.create",
        "task.overview.view",
        "task.templates.view",
        "task.update",
        "task.view",
        "team.member_manage",
        "team.overview.view",
        "team.view",
        "whiteboard.create",
        "whiteboard.share",
        "whiteboard.view",
    ],
    "employee": [
        "chat.attachment",
        "chat.create",
        "chat.message",
        "chat.view",
        "employee.view",
        "organization.view",
        "project.view",
        "statistics.view",
        "task.attachment",
        "task.comment",
        "task.update",
        "task.view",
        "team.view",
        "whiteboard.create",
        "whiteboard.share",
        "whiteboard.view",
    ],
}


def normalize_permission_role(role: str) -> str:
    cleaned = str(role or "").strip().lower()
    if cleaned in {"super_admin", "organization_owner", "organization_admin"}:
        return "organization_admin"
    if cleaned in {"manager", "project_manager"}:
        return "project_manager"
    if cleaned == "team_leader":
        return "team_leader"
    return "employee"


def get_permissions_for_role(role: str) -> list[str]:
    return list(ROLE_PERMISSIONS.get(normalize_permission_role(role), ROLE_PERMISSIONS["employee"]))


def resolve_user_role(user, organization_id=None) -> tuple[str, OrganizationMembership | None]:
    if not user or not user.is_authenticated:
        return ("guest", None)
    if getattr(user, "is_superuser", False):
        return ("super_admin", None)
    qs = OrganizationMembership.objects.filter(employee=user, status=MembershipStatus.ACTIVE)
    if organization_id:
        membership = qs.filter(organization_id=organization_id).first()
    else:
        membership = qs.order_by("id").first()
    if membership:
        return (membership.role, membership)
    return ("employee", None)


def role_at_least(role: str, required_role: str) -> bool:
    return ROLE_RANK.get(role, 0) >= ROLE_RANK.get(required_role, 999)


def can_assign_role(actor_user, target_role: str, organization_id: int) -> bool:
    actor_role, membership = resolve_user_role(actor_user, organization_id)
    if getattr(actor_user, "is_superuser", False):
        return True
    if membership is None or not role_at_least(actor_role, "organization_admin"):
        return False
    return ROLE_RANK.get(target_role, 999) <= ROLE_RANK.get(actor_role, 0)


class IsVerifiedUser(permissions.BasePermission):
    message = "Please verify your email address before accessing this resource."

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        from django.conf import settings

        if not getattr(settings, "AUTH_REQUIRE_EMAIL_VERIFICATION", False):
            return True
        profile = getattr(request.user, "security_profile", None)
        return bool(profile and profile.is_email_verified)


class IsOrganizationAdminOrOwner(permissions.BasePermission):
    message = "Organization admin or owner permission is required."

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        org_id = view.kwargs.get("org_id") or request.data.get("organization")
        role, _ = resolve_user_role(request.user, org_id)
        return role_at_least(role, "organization_admin")
