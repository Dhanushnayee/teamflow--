import logging

from celery import shared_task
from django.db import transaction
from django.utils import timezone

from .models import EventReminder, EventStatus

logger = logging.getLogger(__name__)


@shared_task(bind=True, max_retries=3, default_retry_delay=30)
def send_single_reminder(self, reminder_id):
    """
    Idempotently mark and dispatch a single due EventReminder.
    Uses select_for_update inside a transaction to prevent duplicate delivery.
    """
    try:
        with transaction.atomic():
            reminder = (
                EventReminder.objects.select_for_update()
                .select_related("event", "organization_membership")
                .filter(pk=reminder_id, is_sent=False)
                .first()
            )
            if not reminder:
                return {"status": "skipped", "reminder_id": reminder_id}

            if reminder.event.status == EventStatus.CANCELLED:
                reminder.is_sent = True
                reminder.sent_at = timezone.now()
                reminder.save(update_fields=["is_sent", "sent_at"])
                return {"status": "cancelled_event", "reminder_id": reminder_id}

            now = timezone.now()
            reminder.is_sent = True
            reminder.sent_at = now
            reminder.save(update_fields=["is_sent", "sent_at"])

            # In-app notification dispatch hook (no full notification center in Phase 9)
            logger.info(
                "Dispatched reminder #%s for event '%s' to member #%s",
                reminder.id,
                reminder.event.title,
                reminder.organization_membership_id,
            )
            return {
                "status": "sent",
                "reminder_id": reminder.id,
                "sent_at": now.isoformat(),
            }
    except Exception as exc:
        logger.exception("Failed dispatching reminder #%s", reminder_id)
        from django.conf import settings

        if bool(getattr(settings, "CELERY_TASK_ALWAYS_EAGER", False)) or bool(
            getattr(self.request, "is_eager", False)
        ):
            return {"status": "retryable_failed", "reminder_id": reminder_id}
        raise self.retry(exc=exc)


@shared_task
def dispatch_due_reminders():
    """Periodic Celery Beat task that enqueues all unsent due reminders."""
    now = timezone.now()
    due_ids = list(
        EventReminder.objects.filter(
            is_sent=False,
            remind_at__lte=now,
        )
        .values_list("id", flat=True)[:200]
    )
    for rid in due_ids:
        send_single_reminder.delay(rid)
    return {"queued": len(due_ids)}
