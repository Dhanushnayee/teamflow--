"""Celery application configuration for TeamFlow scheduled reminders.

In zero-cost mode (`TEAMFLOW_FREE_TIER=true` / `CELERY_BEAT_ENABLED=False`),
periodic Beat schedules are disabled while tasks execute synchronously in-process.
"""
import os

from celery import Celery

from config.runtime_mode import is_celery_beat_enabled

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

DEFAULT_BEAT_SCHEDULE = {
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

app = Celery("teamflow")
app.config_from_object("django.conf:settings", namespace="CELERY")
app.autodiscover_tasks()

# Periodic beat schedule is enabled only when CELERY_BEAT_ENABLED is True
# (automatically disabled in TEAMFLOW_FREE_TIER=true zero-cost deployments).
# Read from os.environ here to avoid triggering lazy Django settings setup during
# config/__init__.py package import (circular import).
if is_celery_beat_enabled(None, os.environ):
    app.conf.beat_schedule = dict(DEFAULT_BEAT_SCHEDULE)
else:
    app.conf.beat_schedule = {}
