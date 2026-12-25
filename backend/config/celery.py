"""Celery application configuration for TeamFlow scheduled reminders."""
import os

from celery import Celery

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

app = Celery("teamflow")
app.config_from_object("django.conf:settings", namespace="CELERY")
app.autodiscover_tasks()

# Periodic beat schedule for checking due event reminders
app.conf.beat_schedule = {
    "dispatch-due-event-reminders": {
        "task": "apps.calendar_events.tasks.dispatch_due_reminders",
        "schedule": 60.0,  # every 60 seconds
    },
    "dispatch-deadline-reminders": {
        "task": "apps.notifications.tasks.dispatch_deadline_reminders",
        "schedule": 300.0,  # every 5 minutes
    },
    "generate-recurring-tasks": {
        "task": "apps.task_automation.tasks.generate_recurring_tasks",
        "schedule": 300.0,  # every 5 minutes
    },
    "evaluate-task-sla-and-reminders": {
        "task": "apps.task_automation.tasks.evaluate_task_sla_and_reminders",
        "schedule": 120.0,  # every 2 minutes
    },
    "retry-failed-webhooks": {
        "task": "apps.integrations.tasks.retry_failed_webhooks",
        "schedule": 60.0,  # every 60 seconds
    },
    "sync-connected-calendars": {
        "task": "apps.integrations.tasks.sync_connected_calendars",
        "schedule": 900.0,  # every 15 minutes
    },
}
