from apps.teams.models import TeamActivity


def record_team_activity(team, action, description, actor_name="Alex Rivera"):
    return TeamActivity.objects.create(
        team=team,
        action=action,
        description=description[:255],
        actor_name=actor_name[:120],
    )


def build_team_statistics(team):
    memberships = list(
        team.memberships.select_related("organization_membership")
    )
    active_count = sum(
        1 for m in memberships if m.organization_membership.status == "active"
    )
    role_counts = {}
    for m in memberships:
        label = m.get_role_display()
        key = m.role
        if key not in role_counts:
            role_counts[key] = {"role": key, "role_label": label, "count": 0}
        role_counts[key]["count"] += 1

    recent_activities = [
        {
            "id": act.id,
            "team": act.team_id,
            "team_name": team.name,
            "action": act.action,
            "description": act.description,
            "actor_name": act.actor_name,
            "created_at": act.created_at,
        }
        for act in team.activities.all()[:10]
    ]

    return {
        "team_id": team.id,
        "team_name": team.name,
        "organization_id": team.organization_id,
        "status": team.status,
        "created_at": team.created_at,
        "member_count": len(memberships),
        "active_member_count": active_count,
        # Projects module arrives in Phase 6
        "assigned_projects_count": 0,
        "roles": sorted(role_counts.values(), key=lambda x: -x["count"]),
        "recent_activities": recent_activities,
    }


def build_team_workload(team):
    """
    Prepare workload structure for future Task Management integration.
    Do NOT invent fake tasks — return empty-state counts until Phase 7.
    """
    memberships = team.memberships.select_related(
        "organization_membership", "organization_membership__employee"
    )
    members = []
    for m in memberships:
        emp = m.organization_membership
        user = emp.employee
        full_name = (
            user.get_full_name()
            if hasattr(user, "get_full_name") and user.get_full_name()
            else emp.employee_code
        )
        members.append(
            {
                "membership_id": m.id,
                "organization_membership": emp.id,
                "employee_id": emp.employee_code,
                "full_name": full_name,
                "job_title": emp.job_title,
                "role": m.role,
                "role_label": m.get_role_display(),
                "assigned_tasks": 0,
                "completed_tasks": 0,
                "pending_tasks": 0,
                "overdue_tasks": 0,
                "workload_percent": 0,
            }
        )

    return {
        "team_id": team.id,
        "team_name": team.name,
        "task_module_ready": False,
        "message": (
            "Task workload metrics will populate automatically once the Task Management module is connected."
        ),
        "summary": {
            "assigned_tasks": 0,
            "completed_tasks": 0,
            "pending_tasks": 0,
            "overdue_tasks": 0,
        },
        "members": members,
    }
