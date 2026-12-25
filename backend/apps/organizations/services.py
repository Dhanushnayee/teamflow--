from django.db.models import Count

from .models import MembershipStatus, OrganizationActivity, OrganizationMembership


def record_activity(organization, action, description, actor_name="Workspace Admin"):
    return OrganizationActivity.objects.create(
        organization=organization,
        action=action,
        description=description,
        actor_name=actor_name,
    )


def build_organization_statistics(organization):
    memberships = OrganizationMembership.objects.filter(organization=organization)
    total_employees = memberships.count()
    active_members = memberships.filter(status=MembershipStatus.ACTIVE).count()
    departments = (
        memberships.values("department")
        .annotate(count=Count("id"))
        .order_by("department")
    )
    roles = (
        memberships.values("role")
        .annotate(count=Count("id"))
        .order_by("role")
    )
    recent_activities = list(
        OrganizationActivity.objects.filter(organization=organization)[:10].values(
            "id", "action", "description", "actor_name", "created_at"
        )
    )

    return {
        "organization_id": organization.id,
        "organization_name": organization.name,
        "created_at": organization.created_at,
        "total_employees": total_employees,
        "active_members": active_members,
        # Teams and Projects modules arrive in later phases
        "total_teams": 0,
        "total_projects": 0,
        "departments": list(departments),
        "roles": list(roles),
        "recent_activities": recent_activities,
    }
