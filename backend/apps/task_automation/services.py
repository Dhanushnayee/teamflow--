import calendar
from datetime import date, timedelta
from zoneinfo import ZoneInfo

from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone

from apps.notifications.models import Notification
from apps.tasks.models import Task, TaskActivity

from .models import (
    AutomationExecution,
    AutomationRule,
    ExecutionStatus,
    RecurrenceFrequency,
    TaskDependency,
    TaskHierarchy,
    TaskSLA,
    TaskWorkflow,
    TaskWorkflowStatus,
)

DEFAULT_WORKFLOW_STATUSES = [
    ("backlog", "Backlog", "#94A3B8", "backlog", 0, False, True),
    ("todo", "Todo", "#0EA5E9", "todo", 1, False, True),
    ("in_progress", "In Progress", "#2563EB", "in_progress", 2, False, True),
    ("in_review", "In Review", "#F59E0B", "review", 3, False, True),
    ("done", "Done", "#10B981", "done", 4, True, True),
    ("cancelled", "Cancelled", "#F43F5E", "cancelled", 5, True, True),
]

ALLOWED_CONDITION_FIELDS = {"status", "priority", "assignee", "project", "team"}
ALLOWED_CONDITION_OPS = {"eq", "neq", "in", "exists"}
ALLOWED_ACTION_TYPES = {
    "record_activity",
    "notify_assignee",
    "notify_project_members",
    "notify_project_manager",
    "create_reminder",
    "set_priority",
}

WEEKDAY_MAP = {"mon": 0, "tue": 1, "wed": 2, "thu": 3, "fri": 4, "sat": 5, "sun": 6}


def ensure_default_workflow(organization):
    workflow, created = TaskWorkflow.objects.get_or_create(
        organization=organization,
        is_default=True,
        defaults={"name": "Default Workflow", "description": "Standard TeamFlow delivery workflow."},
    )
    if created or not workflow.statuses.exists():
        all_slugs = [row[0] for row in DEFAULT_WORKFLOW_STATUSES]
        for slug, label, color, category, pos, is_terminal, is_default in DEFAULT_WORKFLOW_STATUSES:
            TaskWorkflowStatus.objects.get_or_create(
                workflow=workflow,
                slug=slug,
                defaults={
                    "label": label,
                    "color": color,
                    "category": category,
                    "position": pos,
                    "is_terminal": is_terminal,
                    "is_default": is_default,
                    "allowed_transitions": [s for s in all_slugs if s != slug],
                },
            )
    return workflow


def check_dependency_cycle(task_id, depends_on_id):
    """Return True if adding edge (task -> depends_on) introduces a cycle."""
    if task_id == depends_on_id:
        return True
    stack = [depends_on_id]
    visited = set()
    while stack:
        current = stack.pop()
        if current == task_id:
            return True
        if current in visited:
            continue
        visited.add(current)
        next_ids = TaskDependency.objects.filter(task_id=current).values_list("depends_on_id", flat=True)
        stack.extend(next_ids)
    return False


def check_hierarchy_cycle(task_id, parent_id):
    """Return True if assigning parent_id to task_id introduces a circular parent chain."""
    if task_id == parent_id:
        return True
    visited = {task_id}
    current = parent_id
    while current:
        if current in visited:
            return True
        visited.add(current)
        current = (
            TaskHierarchy.objects.filter(task_id=current)
            .values_list("parent_id", flat=True)
            .first()
        )
    return False


def compute_next_occurrence(recurrence, from_date=None):
    """Timezone-aware next scheduled occurrence date for a TaskRecurrence."""
    try:
        tz = ZoneInfo(recurrence.timezone or "UTC")
    except Exception:
        tz = ZoneInfo("UTC")

    base = from_date or recurrence.last_generated_for_date
    today_local = timezone.now().astimezone(tz).date()

    if base is None:
        candidate = recurrence.start_date
        if candidate < today_local:
            candidate = today_local
    else:
        interval = max(1, int(recurrence.interval or 1))
        freq = recurrence.frequency
        if freq in (RecurrenceFrequency.DAILY, RecurrenceFrequency.CUSTOM):
            candidate = base + timedelta(days=interval)
        elif freq == RecurrenceFrequency.WEEKLY:
            selected = sorted(
                {WEEKDAY_MAP[d.lower()[:3]] for d in (recurrence.weekdays or []) if d.lower()[:3] in WEEKDAY_MAP}
            )
            if selected:
                candidate = base + timedelta(days=1)
                found = None
                for _ in range(14 * interval):
                    if candidate.weekday() in selected:
                        found = candidate
                        break
                    candidate += timedelta(days=1)
                candidate = found or (base + timedelta(weeks=interval))
            else:
                candidate = base + timedelta(weeks=interval)
        elif freq == RecurrenceFrequency.MONTHLY:
            month_idx = base.month - 1 + interval
            year = base.year + month_idx // 12
            month = month_idx % 12 + 1
            last_day = calendar.monthrange(year, month)[1]
            target_day = min(recurrence.monthly_day or base.day, last_day)
            candidate = date(year, month, target_day)
        elif freq == RecurrenceFrequency.YEARLY:
            year = base.year + interval
            last_day = calendar.monthrange(year, base.month)[1]
            candidate = date(year, base.month, min(base.day, last_day))
        else:
            candidate = base + timedelta(days=interval)

    if not recurrence.never_ends and recurrence.end_date and candidate > recurrence.end_date:
        return None
    return candidate


def evaluate_condition(task, condition):
    """Strictly declarative condition evaluator — zero eval/exec."""
    if not isinstance(condition, dict):
        return False
    field = condition.get("field")
    op = condition.get("operator", "eq")
    expected = condition.get("value")
    if field not in ALLOWED_CONDITION_FIELDS or op not in ALLOWED_CONDITION_OPS:
        return False

    actual = getattr(task, f"{field}_id", None) if field in {"assignee", "project", "team"} else getattr(task, field, None)
    if op == "exists":
        return actual is not None
    if op == "eq":
        return str(actual) == str(expected)
    if op == "neq":
        return str(actual) != str(expected)
    if op == "in":
        items = expected if isinstance(expected, list) else [expected]
        return str(actual) in {str(v) for v in items}
    return False


def validate_conditions_and_actions(conditions, actions):
    for cond in conditions or []:
        if not isinstance(cond, dict):
            raise ValidationError("Each condition must be an object.")
        if cond.get("field") not in ALLOWED_CONDITION_FIELDS:
            raise ValidationError(f"Unsupported condition field: {cond.get('field')}")
        if cond.get("operator", "eq") not in ALLOWED_CONDITION_OPS:
            raise ValidationError(f"Unsupported condition operator: {cond.get('operator')}")

    for act in actions or []:
        if not isinstance(act, dict):
            raise ValidationError("Each action must be an object.")
        if act.get("type") not in ALLOWED_ACTION_TYPES:
            raise ValidationError(f"Unsupported action type: {act.get('type')}")


@transaction.atomic
def run_automations(task, trigger, event_key=None, actor=None, depth=0):
    """Safe, loop-guarded, deduplicated automation runner."""
    if depth > 1:
        return []
    rules = AutomationRule.objects.filter(
        organization_id=task.organization_id,
        trigger=trigger,
        is_enabled=True,
    )
    executed = []
    for rule in rules:
        dedup = f"rule:{rule.id}:task:{task.id}:trig:{trigger}:key:{event_key or timezone.now().strftime('%Y%m%d%H')}"
        if AutomationExecution.objects.filter(dedup_key=dedup).exists():
            continue
        conds = rule.conditions or []
        if not all(evaluate_condition(task, c) for c in conds):
            AutomationExecution.objects.create(
                rule=rule,
                task=task,
                trigger=trigger,
                dedup_key=dedup,
                status=ExecutionStatus.SKIPPED,
                summary="Conditions did not match.",
            )
            continue

        summaries = []
        for action in rule.actions or []:
            act_type = action.get("type")
            msg = action.get("message") or f"Automation '{rule.name}' triggered on {task.task_key}."
            if act_type == "record_activity":
                TaskActivity.objects.create(
                    task=task,
                    actor=actor,
                    action="automation_triggered",
                    description=msg[:255],
                )
                summaries.append("Recorded activity")
            elif act_type == "notify_assignee" and task.assignee_id:
                Notification.objects.create(
                    organization_id=task.organization_id,
                    recipient=task.assignee,
                    category="TASK",
                    title=f"Automation: {task.task_key}",
                    message=msg,
                    action_url=f"/tasks/{task.id}",
                )
                summaries.append("Notified assignee")
            elif act_type == "notify_project_manager" and task.project.project_manager_id:
                Notification.objects.create(
                    organization_id=task.organization_id,
                    recipient=task.project.project_manager,
                    category="TASK",
                    title=f"SLA/Escalation: {task.task_key}",
                    message=msg,
                    action_url=f"/tasks/{task.id}",
                )
                summaries.append("Notified project manager")
            elif act_type == "notify_project_members":
                member_ids = set(
                    task.project.memberships.values_list("employee_id", flat=True)
                )
                if task.assignee_id:
                    member_ids.add(task.assignee_id)
                for mid in member_ids:
                    Notification.objects.create(
                        organization_id=task.organization_id,
                        recipient_id=mid,
                        category="TASK",
                        title=f"Project Update: {task.task_key}",
                        message=msg,
                        action_url=f"/tasks/{task.id}",
                    )
                summaries.append(f"Notified {len(member_ids)} member(s)")
            elif act_type == "create_reminder" and task.assignee_id:
                Notification.objects.create(
                    organization_id=task.organization_id,
                    recipient=task.assignee,
                    category="REMINDER",
                    title=f"Reminder: {task.task_key}",
                    message=msg,
                    action_url=f"/tasks/{task.id}",
                )
                summaries.append("Created reminder")
            elif act_type == "set_priority":
                target_prio = action.get("value")
                if target_prio in {"low", "medium", "high", "critical"} and task.priority != target_prio:
                    task.priority = target_prio
                    task.save(update_fields=["priority", "updated_at"])
                    summaries.append(f"Set priority to {target_prio}")

        record = AutomationExecution.objects.create(
            rule=rule,
            task=task,
            trigger=trigger,
            dedup_key=dedup,
            status=ExecutionStatus.EXECUTED,
            summary="; ".join(summaries) or "Executed with no effects.",
        )
        executed.append(record)
    return executed


def compute_sla_state(sla):
    """Wall-clock SLA status calculation."""
    now = timezone.now()
    remaining_seconds = (sla.due_at - now).total_seconds()
    task_done = sla.task.status in {"done", "cancelled"}
    breached = not task_done and remaining_seconds < 0
    return {
        "target_hours": float(sla.target_hours),
        "reminder_hours_before": sla.reminder_hours_before,
        "started_at": sla.started_at.isoformat(),
        "due_at": sla.due_at.isoformat(),
        "escalation_enabled": sla.escalation_enabled,
        "remaining_minutes": round(remaining_seconds / 60),
        "is_breached": breached,
        "is_warning": not task_done and 0 <= remaining_seconds <= sla.reminder_hours_before * 3600,
        "calculation_basis": "wall_clock",
        "reminder_sent_at": sla.reminder_sent_at.isoformat() if sla.reminder_sent_at else None,
        "breach_notified_at": sla.breach_notified_at.isoformat() if sla.breach_notified_at else None,
    }
