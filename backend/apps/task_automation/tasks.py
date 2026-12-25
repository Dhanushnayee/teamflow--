from datetime import timedelta

from celery import shared_task
from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.notifications.models import Notification
from apps.tasks.models import Task, TaskActivity

from .models import (
    AutomationTrigger,
    RecurrenceStatus,
    TaskRecurrence,
    TaskRecurrenceLog,
    TaskSLA,
)
from .services import compute_next_occurrence, run_automations


@shared_task(name="apps.task_automation.tasks.generate_recurring_tasks")
def generate_recurring_tasks():
    """Idempotently generate due recurring tasks without duplicates on retries."""
    today = timezone.now().date()
    due_rules = TaskRecurrence.objects.select_related(
        "template_task", "template_task__project", "template_task__team", "template_task__assignee"
    ).filter(status=RecurrenceStatus.ACTIVE, next_run_date__lte=today)

    created_count = 0
    for rule in due_rules:
        scheduled = rule.next_run_date
        if not scheduled:
            continue
        try:
            with transaction.atomic():
                if TaskRecurrenceLog.objects.filter(recurrence=rule, scheduled_date=scheduled).exists():
                    continue
                tpl = rule.template_task
                new_task = Task.objects.create(
                    organization_id=rule.organization_id,
                    project_id=tpl.project_id,
                    team_id=tpl.team_id,
                    title=tpl.title,
                    task_key=f"{tpl.project.project_key}-R{rule.id}-{scheduled.strftime('%y%m%d')}",
                    description=tpl.description,
                    assignee_id=tpl.assignee_id,
                    created_by_id=rule.created_by_id,
                    priority=tpl.priority,
                    status="todo",
                    start_date=scheduled,
                    due_date=scheduled + timedelta(days=max(0, (tpl.due_date - tpl.start_date).days))
                    if (tpl.start_date and tpl.due_date and tpl.due_date >= tpl.start_date)
                    else scheduled,
                    estimated_hours=tpl.estimated_hours,
                )
                TaskRecurrenceLog.objects.create(
                    recurrence=rule,
                    scheduled_date=scheduled,
                    generated_task=new_task,
                )
                TaskActivity.objects.create(
                    task=new_task,
                    actor_id=rule.created_by_id,
                    action="recurrence_generated",
                    description=f"Generated from recurring rule #{rule.id} for {scheduled.isoformat()}.",
                )
                rule.last_generated_for_date = scheduled
                next_dt = compute_next_occurrence(rule, from_date=scheduled)
                rule.next_run_date = next_dt
                if next_dt is None:
                    rule.status = RecurrenceStatus.CANCELLED
                rule.save(update_fields=["last_generated_for_date", "next_run_date", "status", "updated_at"])
                created_count += 1
        except IntegrityError:
            continue

    return {"generated": created_count}


@shared_task(name="apps.task_automation.tasks.evaluate_task_sla_and_reminders")
def evaluate_task_sla_and_reminders():
    """Check approaching deadlines and SLA breaches using wall-clock durations."""
    now = timezone.now()
    slas = TaskSLA.objects.select_related("task", "task__project", "task__assignee").all()
    reminders = 0
    breaches = 0

    for sla in slas:
        task = sla.task
        if task.status in {"done", "cancelled"}:
            continue
        warning_at = sla.due_at - timedelta(hours=sla.reminder_hours_before)

        if sla.reminder_sent_at is None and warning_at <= now < sla.due_at:
            if task.assignee_id:
                Notification.objects.create(
                    organization_id=task.organization_id,
                    recipient=task.assignee,
                    category="REMINDER",
                    title=f"SLA Reminder: {task.task_key}",
                    message=f"Task '{task.title}' is approaching its SLA target ({sla.due_at.isoformat()}).",
                    action_url=f"/tasks/{task.id}",
                )
            sla.reminder_sent_at = now
            sla.save(update_fields=["reminder_sent_at", "updated_at"])
            run_automations(
                task,
                AutomationTrigger.DUE_APPROACHING,
                event_key=sla.due_at.strftime("%Y%m%d"),
            )
            reminders += 1

        if sla.breach_notified_at is None and now >= sla.due_at and sla.escalation_enabled:
            recipients = {task.assignee_id, task.project.project_manager_id} - {None}
            for rid in recipients:
                Notification.objects.create(
                    organization_id=task.organization_id,
                    recipient_id=rid,
                    category="TASK",
                    title=f"SLA Breached: {task.task_key}",
                    message=f"Task '{task.title}' has breached its SLA target.",
                    action_url=f"/tasks/{task.id}",
                )
            sla.breach_notified_at = now
            sla.save(update_fields=["breach_notified_at", "updated_at"])
            run_automations(
                task,
                AutomationTrigger.TASK_OVERDUE,
                event_key=sla.due_at.strftime("%Y%m%d"),
            )
            breaches += 1

    return {"reminders_sent": reminders, "breaches_notified": breaches}
