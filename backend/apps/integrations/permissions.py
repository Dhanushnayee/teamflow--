from django.conf import settings
from rest_framework.permissions import BasePermission

from apps.organizations.models import OrganizationMembership


class IsIntegrationAdminOrDev(BasePermission):
    """Restricts integration management to organization admins; disabled outside DEBUG until prod auth lands."""

    def has_permission(self, request, view):
        if getattr(request, "user", None) and request.user.is_authenticated:
            member = OrganizationMembership.objects.filter(employee=request.user).first()
            if not member:
                return False
            request.teamflow_actor = member
            if request.method in ("GET", "HEAD", "OPTIONS"):
                return True
            return member.role == "organization_admin"
        if settings.DEBUG and getattr(settings, "TEAMFLOW_DEV_ALLOW_HEADER_IDENTITY", False):
            actor_id = request.headers.get("X-TeamFlow-Actor-Id") or request.query_params.get("actor_id")
            if not actor_id:
                return False
            try:
                member = OrganizationMembership.objects.get(pk=int(actor_id))
                request.teamflow_actor = member
                return member.role == "organization_admin" if request.method not in ("GET", "HEAD", "OPTIONS") else True
            except (ValueError, OrganizationMembership.DoesNotExist):
                return False
        return False
