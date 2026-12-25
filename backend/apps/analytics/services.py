"""ORM-aggregated business intelligence calculations for Phase 11.

Every metric is derived strictly from existing TeamFlow models via Django ORM
aggregations. No fake data, placeholder series, or fabricated productivity
scores are produced.
"""

from datetime import datetime, timedelta
from decimal import Decimal

from django.db.models import Avg, Count, DurationField, ExpressionWrapper, F, Q, Sum
from django.db.models.functions import TruncDate, TruncMonth, TruncWeek
from django.utils import timezone
from django.utils.dateparse import parse_date

from apps.calendar_events.models import CalendarEvent
from apps.organizations.models import Organization, OrganizationMembership
from apps.projects.models import Milestone, MilestoneStatus, Project, ProjectActivity, ProjectStatus
from apps.tasks.models import Task, TaskActivity, TaskPriority, TaskStatus
from apps.teams.models import Team, TeamActivity

ACTIVE_TASK_STATUSES = [
    TaskStatus.BACKLOG,
    TaskStatus.TODO,
    TaskStatus.IN_PROGRESS,
    TaskStatus.IN_REVIEW,
]

DEFAULT_OVERLOAD_ACTIVE = 8
DEFAULT_OVERLOAD_OVERDUE = 2
DEFAULT_UNDERUTILIZED_ACTIVE = 1
DEFAULT_MIN_SAMPLE_TASKS = 2

FORMULAS = {
    "task_completion_rate": "completed_tasks / (total_tasks - cancelled_tasks) * 100 (returns null when denominator is 0)",
    "project_progress": "Uses task completion % when tasks exist; falls back to milestone completion % when milestones exist; otherwise null",
    "avg_completion_time_hours": "AVG(updated_at - created_at) for completed tasks in hours (proxy until dedicated completed_at exists)",
    "time_variance_hours": "actual_hours - estimated_hours across tasks where BOTH values are present",
    "on_time_rate": "completed_on_time / (completed_on_time + completed_late) * 100 for completed tasks with due_date",
    "workload_status": (
        "Insufficient data if assigned < min_sample_tasks; Overloaded if active >= overload_active "
        "or overdue >= overload_overdue; Underutilized if active <= underutilized_active; otherwise Balanced"
    ),
}


def _safe_pct(numerator, denominator):
    if not denominator:
        return None
    return round((float(numerator) / float(denominator)) * 100.0, 1)


def _to_float(val):
    if val is None:
        return None
    if isinstance(val, Decimal):
        return round(float(val), 2)
    return round(float(val), 2)


def _parse_filters(params, organization_id):
    return {
        "organization_id": int(organization_id),
        "start_date": parse_date(str(params.get("start_date", "") or "")) or None,
        "end_date": parse_date(str(params.get("end_date", "") or "")) or None,
        "team_id": _to_int(params.get("team") or params.get("team_id")),
        "project_id": _to_int(params.get("project") or params.get("project_id")),
        "employee_id": _to_int(params.get("employee") or params.get("employee_id") or params.get("assignee")),
        "status": str(params.get("status", "") or "").strip() or None,
        "priority": str(params.get("priority", "") or "").strip() or None,
        "granularity": str(params.get("granularity", "weekly") or "weekly").strip().lower(),
    }


def _to_int(value):
    try:
        num = int(value)
        return num if num > 0 else None
    except (TypeError, ValueError):
        return None


def _base_task_qs(f):
    qs = Task.objects.filter(organization_id=f["organization_id"])
    if f["team_id"]:
        qs = qs.filter(team_id=f["team_id"])
    if f["project_id"]:
        qs = qs.filter(project_id=f["project_id"])
    if f["employee_id"]:
        qs = qs.filter(assignee_id=f["employee_id"])
    if f["status"] and f["status"] != "all":
        qs = qs.filter(status=f["status"])
    if f["priority"] and f["priority"] != "all":
        qs = qs.filter(priority=f["priority"])
    if f["start_date"]:
        qs = qs.filter(created_at__date__gte=f["start_date"])
    if f["end_date"]:
        qs = qs.filter(created_at__date__lte=f["end_date"])
    return qs


def _base_project_qs(f):
    qs = Project.objects.filter(organization_id=f["organization_id"], archived=False)
    if f["team_id"]:
        qs = qs.filter(team_id=f["team_id"])
    if f["project_id"]:
        qs = qs.filter(id=f["project_id"])
    if f["priority"] and f["priority"] != "all":
        qs = qs.filter(priority=f["priority"])
    if f["start_date"]:
        qs = qs.filter(created_at__date__gte=f["start_date"])
    if f["end_date"]:
        qs = qs.filter(created_at__date__lte=f["end_date"])
    return qs


def get_overview_analytics(organization_id, params):
    f = _parse_filters(params, organization_id)
    today = timezone.localdate()

    proj_qs = _base_project_qs(f)
    task_qs = _base_task_qs(f)

    proj_agg = proj_qs.aggregate(
        total=Count("id"),
        active=Count("id", filter=Q(status=ProjectStatus.ACTIVE)),
        completed=Count("id", filter=Q(status=ProjectStatus.COMPLETED)),
        on_hold=Count("id", filter=Q(status=ProjectStatus.ON_HOLD)),
        planning=Count("id", filter=Q(status=ProjectStatus.PLANNING)),
        delayed=Count(
            "id",
            filter=Q(end_date__lt=today)
            & ~Q(status__in=[ProjectStatus.COMPLETED, ProjectStatus.CANCELLED]),
        ),
    )

    task_agg = task_qs.aggregate(
        total=Count("id"),
        completed=Count("id", filter=Q(status=TaskStatus.DONE)),
        cancelled=Count("id", filter=Q(status=TaskStatus.CANCELLED)),
        pending=Count("id", filter=Q(status__in=ACTIVE_TASK_STATUSES)),
        overdue=Count(
            "id",
            filter=Q(due_date__lt=today)
            & ~Q(status__in=[TaskStatus.DONE, TaskStatus.CANCELLED]),
        ),
    )

    effective_total = (task_agg["total"] or 0) - (task_agg["cancelled"] or 0)
    completion_rate = _safe_pct(task_agg["completed"] or 0, effective_total)

    return {
        "organization_id": f["organization_id"],
        "filters": {k: (v.isoformat() if hasattr(v, "isoformat") else v) for k, v in f.items()},
        "totals": {
            "total_organizations": Organization.objects.filter(id=f["organization_id"]).count(),
            "total_employees": OrganizationMembership.objects.filter(
                organization_id=f["organization_id"]
            ).count(),
            "total_teams": Team.objects.filter(organization_id=f["organization_id"]).count(),
            "total_projects": proj_agg["total"] or 0,
            "active_projects": proj_agg["active"] or 0,
            "completed_projects": proj_agg["completed"] or 0,
            "on_hold_projects": proj_agg["on_hold"] or 0,
            "delayed_projects": proj_agg["delayed"] or 0,
            "total_tasks": task_agg["total"] or 0,
            "completed_tasks": task_agg["completed"] or 0,
            "pending_tasks": task_agg["pending"] or 0,
            "overdue_tasks": task_agg["overdue"] or 0,
            "avg_task_completion_rate": completion_rate,
        },
        "formulas": {
            "avg_task_completion_rate": FORMULAS["task_completion_rate"],
        },
    }


def get_project_analytics(organization_id, params):
    f = _parse_filters(params, organization_id)
    today = timezone.localdate()

    proj_qs = _base_project_qs(f).select_related("team", "manager").annotate(
        total_tasks=Count("tasks", distinct=True),
        completed_tasks=Count("tasks", filter=Q(tasks__status=TaskStatus.DONE), distinct=True),
        cancelled_tasks=Count("tasks", filter=Q(tasks__status=TaskStatus.CANCELLED), distinct=True),
        overdue_tasks=Count(
            "tasks",
            filter=Q(tasks__due_date__lt=today)
            & ~Q(tasks__status__in=[TaskStatus.DONE, TaskStatus.CANCELLED]),
            distinct=True,
        ),
        milestones_total=Count("milestones", distinct=True),
        milestones_completed=Count(
            "milestones", filter=Q(milestones__status=MilestoneStatus.COMPLETED), distinct=True
        ),
        milestones_delayed=Count(
            "milestones", filter=Q(milestones__status=MilestoneStatus.DELAYED), distinct=True
        ),
    )

    items = []
    status_counts = {}
    priority_counts = {}
    on_track = 0
    at_risk = 0
    delayed_count = 0

    for p in proj_qs:
        status_counts[p.status] = status_counts.get(p.status, 0) + 1
        priority_counts[p.priority] = priority_counts.get(p.priority, 0) + 1

        eff_tasks = p.total_tasks - p.cancelled_tasks
        task_pct = _safe_pct(p.completed_tasks, eff_tasks)
        ms_pct = _safe_pct(p.milestones_completed, p.milestones_total)

        if eff_tasks > 0:
            progress_pct = task_pct
            progress_source = "tasks"
        elif p.milestones_total > 0:
            progress_pct = ms_pct
            progress_source = "milestones"
        else:
            progress_pct = None
            progress_source = "insufficient_data"

        duration_days = (
            (p.end_date - p.start_date).days
            if p.start_date and p.end_date and p.end_date >= p.start_date
            else None
        )

        is_delayed = bool(
            p.end_date
            and p.end_date < today
            and p.status not in (ProjectStatus.COMPLETED, ProjectStatus.CANCELLED)
        )
        if p.status == ProjectStatus.COMPLETED:
            deadline_status = "completed"
            on_track += 1
        elif is_delayed or p.milestones_delayed > 0:
            deadline_status = "delayed"
            delayed_count += 1
        elif p.overdue_tasks > 0:
            deadline_status = "at_risk"
            at_risk += 1
        else:
            deadline_status = "on_track"
            on_track += 1

        items.append(
            {
                "id": p.id,
                "name": p.name,
                "project_key": p.project_key,
                "status": p.status,
                "priority": p.priority,
                "team_name": p.team.name if p.team else None,
                "manager_name": p.manager.full_name if p.manager else None,
                "start_date": p.start_date.isoformat() if p.start_date else None,
                "end_date": p.end_date.isoformat() if p.end_date else None,
                "duration_days": duration_days,
                "total_tasks": p.total_tasks,
                "completed_tasks": p.completed_tasks,
                "overdue_tasks": p.overdue_tasks,
                "milestones_total": p.milestones_total,
                "milestones_completed": p.milestones_completed,
                "milestones_delayed": p.milestones_delayed,
                "milestone_completion_pct": ms_pct,
                "progress_percent": progress_pct,
                "progress_source": progress_source,
                "deadline_status": deadline_status,
            }
        )

    trends_qs = (
        _base_project_qs(f)
        .filter(status=ProjectStatus.COMPLETED)
        .annotate(period=TruncMonth("updated_at"))
        .values("period")
        .annotate(completed_count=Count("id"))
        .order_by("period")
    )
    completion_trends = [
        {"period": row["period"].strftime("%Y-%m"), "completed": row["completed_count"]}
        for row in trends_qs
        if row["period"]
    ]

    return {
        "summary": {
            "total_projects": len(items),
            "active_projects": status_counts.get(ProjectStatus.ACTIVE, 0),
            "completed_projects": status_counts.get(ProjectStatus.COMPLETED, 0),
            "on_hold_projects": status_counts.get(ProjectStatus.ON_HOLD, 0),
            "planning_projects": status_counts.get(ProjectStatus.PLANNING, 0),
            "delayed_projects": delayed_count,
        },
        "status_distribution": [
            {"status": k, "count": v} for k, v in status_counts.items()
        ],
        "priority_distribution": [
            {"priority": k, "count": v} for k, v in priority_counts.items()
        ],
        "deadline_performance": [
            {"bucket": "On Track / Completed", "count": on_track},
            {"bucket": "At Risk", "count": at_risk},
            {"bucket": "Delayed", "count": delayed_count},
        ],
        "completion_trends": completion_trends,
        "projects": items,
        "formulas": {
            "project_progress": FORMULAS["project_progress"],
        },
    }


def get_task_analytics(organization_id, params):
    f = _parse_filters(params, organization_id)
    today = timezone.localdate()
    qs = _base_task_qs(f)

    agg = qs.aggregate(
        total=Count("id"),
        backlog=Count("id", filter=Q(status=TaskStatus.BACKLOG)),
        todo=Count("id", filter=Q(status=TaskStatus.TODO)),
        in_progress=Count("id", filter=Q(status=TaskStatus.IN_PROGRESS)),
        in_review=Count("id", filter=Q(status=TaskStatus.IN_REVIEW)),
        done=Count("id", filter=Q(status=TaskStatus.DONE)),
        cancelled=Count("id", filter=Q(status=TaskStatus.CANCELLED)),
        overdue=Count(
            "id",
            filter=Q(due_date__lt=today)
            & ~Q(status__in=[TaskStatus.DONE, TaskStatus.CANCELLED]),
        ),
        avg_estimated_hours=Avg("estimated_hours"),
        total_estimated_hours=Sum("estimated_hours"),
        total_actual_hours=Sum("actual_hours"),
        avg_actual_hours=Avg("actual_hours"),
    )

    duration_agg = (
        qs.filter(status=TaskStatus.DONE)
        .annotate(
            dur=ExpressionWrapper(
                F("updated_at") - F("created_at"), output_field=DurationField()
            )
        )
        .aggregate(avg_dur=Avg("dur"))
    )
    avg_completion_hours = (
        round(duration_agg["avg_dur"].total_seconds() / 3600.0, 1)
        if duration_agg["avg_dur"]
        else None
    )

    status_dist = [
        {"status": s.value, "label": s.label, "count": agg.get(s.value, 0) or 0}
        for s in TaskStatus
    ]

    prio_rows = qs.values("priority").annotate(count=Count("id"))
    prio_map = {r["priority"]: r["count"] for r in prio_rows}
    priority_dist = [
        {"priority": p.value, "label": p.label, "count": prio_map.get(p.value, 0)}
        for p in TaskPriority
    ]

    gran = f["granularity"]
    trunc_fn = (
        TruncDate if gran == "daily" else TruncMonth if gran == "monthly" else TruncWeek
    )
    created_rows = (
        qs.annotate(period=trunc_fn("created_at"))
        .values("period")
        .annotate(created=Count("id"))
        .order_by("period")
    )
    completed_rows = (
        qs.filter(status=TaskStatus.DONE)
        .annotate(period=trunc_fn("updated_at"))
        .values("period")
        .annotate(completed=Count("id"))
        .order_by("period")
    )
    overdue_rows = (
        qs.filter(due_date__lt=today)
        .exclude(status__in=[TaskStatus.DONE, TaskStatus.CANCELLED])
        .annotate(period=trunc_fn("due_date"))
        .values("period")
        .annotate(overdue=Count("id"))
        .order_by("period")
    )

    trend_map = {}
    def _fmt(dt):
        if not dt:
            return None
        return dt.strftime("%Y-%m") if gran == "monthly" else dt.strftime("%Y-%m-%d")

    for r in created_rows:
        key = _fmt(r["period"])
        if key:
            trend_map.setdefault(key, {"period": key, "created": 0, "completed": 0, "overdue": 0})
            trend_map[key]["created"] = r["created"]
    for r in completed_rows:
        key = _fmt(r["period"])
        if key:
            trend_map.setdefault(key, {"period": key, "created": 0, "completed": 0, "overdue": 0})
            trend_map[key]["completed"] = r["completed"]
    for r in overdue_rows:
        key = _fmt(r["period"])
        if key:
            trend_map.setdefault(key, {"period": key, "created": 0, "completed": 0, "overdue": 0})
            trend_map[key]["overdue"] = r["overdue"]

    trends = [trend_map[k] for k in sorted(trend_map.keys())]

    effective_total = (agg["total"] or 0) - (agg["cancelled"] or 0)

    return {
        "summary": {
            "total_tasks": agg["total"] or 0,
            "backlog_tasks": agg["backlog"] or 0,
            "todo_tasks": agg["todo"] or 0,
            "in_progress_tasks": agg["in_progress"] or 0,
            "in_review_tasks": agg["in_review"] or 0,
            "completed_tasks": agg["done"] or 0,
            "cancelled_tasks": agg["cancelled"] or 0,
            "overdue_tasks": agg["overdue"] or 0,
            "completion_rate": _safe_pct(agg["done"] or 0, effective_total),
            "avg_completion_hours": avg_completion_hours,
            "avg_estimated_hours": _to_float(agg["avg_estimated_hours"]),
            "total_estimated_hours": _to_float(agg["total_estimated_hours"]),
            "total_actual_hours": _to_float(agg["total_actual_hours"]),
            "avg_actual_hours": _to_float(agg["avg_actual_hours"]),
        },
        "status_distribution": status_dist,
        "priority_distribution": priority_dist,
        "completion_trends": trends,
        "granularity": gran,
        "formulas": {
            "completion_rate": FORMULAS["task_completion_rate"],
            "avg_completion_hours": FORMULAS["avg_completion_time_hours"],
        },
    }


def get_team_analytics(organization_id, params):
    f = _parse_filters(params, organization_id)
    today = timezone.localdate()

    teams_qs = Team.objects.filter(organization_id=f["organization_id"]).select_related("leader")
    if f["team_id"]:
        teams_qs = teams_qs.filter(id=f["team_id"])

    teams_qs = teams_qs.annotate(
        member_count=Count("memberships", distinct=True),
        tasks_assigned=Count("tasks", distinct=True),
        tasks_completed=Count("tasks", filter=Q(tasks__status=TaskStatus.DONE), distinct=True),
        tasks_cancelled=Count("tasks", filter=Q(tasks__status=TaskStatus.CANCELLED), distinct=True),
        tasks_active=Count(
            "tasks", filter=Q(tasks__status__in=ACTIVE_TASK_STATUSES), distinct=True
        ),
        tasks_overdue=Count(
            "tasks",
            filter=Q(tasks__due_date__lt=today)
            & ~Q(tasks__status__in=[TaskStatus.DONE, TaskStatus.CANCELLED]),
            distinct=True,
        ),
        activity_count=Count("activities", distinct=True),
    )

    items = []
    for t in teams_qs:
        eff_total = t.tasks_assigned - t.tasks_cancelled
        items.append(
            {
                "id": t.id,
                "name": t.name,
                "department": t.department,
                "leader_name": t.leader.full_name if t.leader else None,
                "member_count": t.member_count,
                "tasks_assigned": t.tasks_assigned,
                "tasks_active": t.tasks_active,
                "tasks_completed": t.tasks_completed,
                "tasks_overdue": t.tasks_overdue,
                "completion_rate": _safe_pct(t.tasks_completed, eff_total),
                "tasks_per_member": (
                    round(t.tasks_active / t.member_count, 1) if t.member_count else None
                ),
                "activity_count": t.activity_count,
            }
        )

    return {
        "teams": items,
        "formulas": {
            "completion_rate": FORMULAS["task_completion_rate"],
            "tasks_per_member": "tasks_active / member_count (no fabricated productivity score)",
        },
    }


def get_employee_analytics(organization_id, params, employee_id=None):
    f = _parse_filters(params, organization_id)
    today = timezone.localdate()

    overload_active = _to_int(params.get("overload_active")) or DEFAULT_OVERLOAD_ACTIVE
    overload_overdue = _to_int(params.get("overload_overdue")) or DEFAULT_OVERLOAD_OVERDUE
    underutilized_active = (
        _to_int(params.get("underutilized_active"))
        if params.get("underutilized_active") not in (None, "")
        else DEFAULT_UNDERUTILIZED_ACTIVE
    )
    min_sample = _to_int(params.get("min_sample_tasks")) or DEFAULT_MIN_SAMPLE_TASKS

    members_qs = OrganizationMembership.objects.filter(organization_id=f["organization_id"])
    if employee_id:
        members_qs = members_qs.filter(id=employee_id)
    elif f["employee_id"]:
        members_qs = members_qs.filter(id=f["employee_id"])

    task_filter = Q()
    if f["project_id"]:
        task_filter &= Q(assigned_tasks__project_id=f["project_id"])
    if f["team_id"]:
        task_filter &= Q(assigned_tasks__team_id=f["team_id"])
    if f["start_date"]:
        task_filter &= Q(assigned_tasks__created_at__date__gte=f["start_date"])
    if f["end_date"]:
        task_filter &= Q(assigned_tasks__created_at__date__lte=f["end_date"])

    members_qs = members_qs.annotate(
        assigned=Count("assigned_tasks", filter=task_filter, distinct=True),
        completed=Count(
            "assigned_tasks",
            filter=task_filter & Q(assigned_tasks__status=TaskStatus.DONE),
            distinct=True,
        ),
        cancelled=Count(
            "assigned_tasks",
            filter=task_filter & Q(assigned_tasks__status=TaskStatus.CANCELLED),
            distinct=True,
        ),
        active=Count(
            "assigned_tasks",
            filter=task_filter & Q(assigned_tasks__status__in=ACTIVE_TASK_STATUSES),
            distinct=True,
        ),
        overdue=Count(
            "assigned_tasks",
            filter=task_filter
            & Q(assigned_tasks__due_date__lt=today)
            & ~Q(assigned_tasks__status__in=[TaskStatus.DONE, TaskStatus.CANCELLED]),
            distinct=True,
        ),
        high_priority_active=Count(
            "assigned_tasks",
            filter=task_filter
            & Q(
                assigned_tasks__status__in=ACTIVE_TASK_STATUSES,
                assigned_tasks__priority__in=[TaskPriority.HIGH, TaskPriority.CRITICAL],
            ),
            distinct=True,
        ),
        estimated_hours=Sum("assigned_tasks__estimated_hours", filter=task_filter),
        actual_hours=Sum("assigned_tasks__actual_hours", filter=task_filter),
    )

    items = []
    for m in members_qs:
        eff_total = m.assigned - m.cancelled
        if m.assigned < min_sample:
            workload_status = "insufficient_data"
        elif m.active >= overload_active or m.overdue >= overload_overdue:
            workload_status = "overloaded"
        elif m.active <= underutilized_active:
            workload_status = "underutilized"
        else:
            workload_status = "balanced"

        items.append(
            {
                "id": m.id,
                "full_name": m.full_name,
                "email": m.email,
                "job_title": m.job_title,
                "department": m.department,
                "role": m.role,
                "assigned_tasks": m.assigned,
                "completed_tasks": m.completed,
                "pending_tasks": m.active,
                "overdue_tasks": m.overdue,
                "high_priority_active": m.high_priority_active,
                "completion_rate": _safe_pct(m.completed, eff_total),
                "estimated_hours": _to_float(m.estimated_hours),
                "actual_hours": _to_float(m.actual_hours),
                "workload_status": workload_status,
            }
        )

    return {
        "employees": items,
        "thresholds": {
            "overload_active": overload_active,
            "overload_overdue": overload_overdue,
            "underutilized_active": underutilized_active,
            "min_sample_tasks": min_sample,
        },
        "formulas": {
            "completion_rate": FORMULAS["task_completion_rate"],
            "workload_status": FORMULAS["workload_status"],
        },
    }


def get_time_and_deadline_analytics(organization_id, params):
    f = _parse_filters(params, organization_id)
    today = timezone.localdate()
    qs = _base_task_qs(f)

    hours_agg = qs.aggregate(
        total_estimated=Sum("estimated_hours"),
        total_actual=Sum("actual_hours"),
        tasks_with_both=Count(
            "id", filter=Q(estimated_hours__isnull=False, actual_hours__isnull=False)
        ),
        both_estimated=Sum(
            "estimated_hours",
            filter=Q(estimated_hours__isnull=False, actual_hours__isnull=False),
        ),
        both_actual=Sum(
            "actual_hours",
            filter=Q(estimated_hours__isnull=False, actual_hours__isnull=False),
        ),
    )

    on_time = qs.filter(
        status=TaskStatus.DONE, due_date__isnull=False, updated_at__date__lte=F("due_date")
    ).count()
    late = qs.filter(
        status=TaskStatus.DONE, due_date__isnull=False, updated_at__date__gt=F("due_date")
    ).count()
    overdue_now = qs.filter(due_date__lt=today).exclude(
        status__in=[TaskStatus.DONE, TaskStatus.CANCELLED]
    ).count()

    both_est = _to_float(hours_agg["both_estimated"])
    both_act = _to_float(hours_agg["both_actual"])
    variance = (
        round(both_act - both_est, 2)
        if both_est is not None and both_act is not None
        else None
    )

    return {
        "summary": {
            "estimated_hours": _to_float(hours_agg["total_estimated"]),
            "actual_hours": _to_float(hours_agg["total_actual"]),
            "tasks_with_both_hours": hours_agg["tasks_with_both"] or 0,
            "time_variance_hours": variance,
            "completed_on_time": on_time,
            "completed_late": late,
            "currently_overdue": overdue_now,
            "on_time_rate": _safe_pct(on_time, on_time + late),
        },
        "formulas": {
            "time_variance_hours": FORMULAS["time_variance_hours"],
            "on_time_rate": FORMULAS["on_time_rate"],
        },
    }


def get_activity_analytics(organization_id, params):
    f = _parse_filters(params, organization_id)
    category = str(params.get("category", "") or "").upper().strip()
    search = str(params.get("search", "") or "").lower().strip()

    items = []
    if not category or category == "TASK":
        t_acts = TaskActivity.objects.filter(
            task__organization_id=f["organization_id"]
        ).select_related("task", "actor")
        if f["project_id"]:
            t_acts = t_acts.filter(task__project_id=f["project_id"])
        if f["team_id"]:
            t_acts = t_acts.filter(task__team_id=f["team_id"])
        if f["employee_id"]:
            t_acts = t_acts.filter(actor_id=f["employee_id"])
        for a in t_acts[:100]:
            items.append(
                {
                    "id": f"task_{a.id}",
                    "category": "TASK",
                    "action": a.action,
                    "description": f"{a.task.task_key}: {a.description}",
                    "actor_name": a.actor.full_name if a.actor else "Member",
                    "action_url": f"/tasks/{a.task_id}",
                    "created_at": a.created_at.isoformat(),
                }
            )

    if not category or category == "PROJECT":
        p_acts = ProjectActivity.objects.filter(
            project__organization_id=f["organization_id"]
        ).select_related("project")
        if f["project_id"]:
            p_acts = p_acts.filter(project_id=f["project_id"])
        for a in p_acts[:100]:
            items.append(
                {
                    "id": f"proj_{a.id}",
                    "category": "PROJECT",
                    "action": a.action,
                    "description": f"{a.project.project_key}: {a.description}",
                    "actor_name": a.actor_name,
                    "action_url": f"/projects/{a.project_id}",
                    "created_at": a.created_at.isoformat(),
                }
            )

    if not category or category == "TEAM":
        tm_acts = TeamActivity.objects.filter(
            team__organization_id=f["organization_id"]
        ).select_related("team")
        if f["team_id"]:
            tm_acts = tm_acts.filter(team_id=f["team_id"])
        for a in tm_acts[:100]:
            items.append(
                {
                    "id": f"team_{a.id}",
                    "category": "TEAM",
                    "action": a.action,
                    "description": a.description,
                    "actor_name": a.actor_name,
                    "action_url": f"/teams/{a.team_id}",
                    "created_at": a.created_at.isoformat(),
                }
            )

    if search:
        items = [
            i
            for i in items
            if search in i["description"].lower() or search in i["actor_name"].lower()
        ]

    items.sort(key=lambda x: x["created_at"], reverse=True)
    return {"count": len(items), "results": items[:100]}
