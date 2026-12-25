from datetime import timedelta

from celery import shared_task
from django.utils import timezone

from apps.calendar_events.models import CalendarEvent, EventParticipant
from apps.meeting_intelligence.models import ActionItemStatus, MeetingActionItem
from apps.notifications.models import Notification


@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def send_meeting_reminder_task(self, event_id: int, minutes_before: int = 15):
    """Idempotent meeting reminder honoring notification preferences via dedup_key."""
    try:
        event = CalendarEvent.objects.select_related("organization").get(pk=event_id)
    except CalendarEvent.DoesNotExist:
        return "event_not_found"

    if event.status == "CANCELLED":
        return "cancelled_skipped"

    participants = EventParticipant.objects.filter(event=event).select_related("organization_membership")
    created = 0
    for participant in participants:
        recipient = participant.organization_membership
        if not recipient:
            continue
        dedup_key = f"meeting:{event.id}:reminder:{minutes_before}:user:{recipient.id}:{event.start_datetime.date().isoformat()}"
        if Notification.objects.filter(recipient=recipient, dedup_key=dedup_key).exists():
            continue
        Notification.objects.create(
            organization=event.organization,
            recipient=recipient,
            notification_type="MEETING_REMINDER",
            category="CALENDAR",
            title=f"Upcoming meeting: {event.title}",
            message=f"Starts in {minutes_before} minutes ({event.start_datetime.isoformat()}).",
            related_object_type="meeting",
            related_object_id=str(event.id),
            action_url=f"/meetings/{event.id}",
            priority="NORMAL",
            dedup_key=dedup_key,
        )
        created += 1
    return f"sent:{created}"


@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def send_action_item_due_soon_task(self):
    """Periodic task alerting assignees of action items due within 24 hours without duplicates."""
    tomorrow = (timezone.now() + timedelta(days=1)).date()
    items = MeetingActionItem.objects.filter(
        status__in=[ActionItemStatus.OPEN, ActionItemStatus.IN_PROGRESS],
        due_date=tomorrow,
        assigned_to__isnull=False,
    ).select_related("meeting", "assigned_to")

    sent = 0
    for item in items:
        dedup_key = f"action_item:{item.id}:due_soon:{tomorrow.isoformat()}:user:{item.assigned_to_id}"
        if Notification.objects.filter(recipient=item.assigned_to, dedup_key=dedup_key).exists():
            continue
        Notification.objects.create(
            organization=item.meeting.organization,
            recipient=item.assigned_to,
            notification_type="ACTION_ITEM_DUE_SOON",
            category="TASK",
            title=f"Action item due tomorrow: {item.title}",
            message=f"From meeting \"{item.meeting.title}\".",
            related_object_type="meeting",
            related_object_id=str(item.meeting_id),
            action_url=f"/meetings/{item.meeting_id}/action-items",
            priority="HIGH",
            dedup_key=dedup_key,
        )
        sent += 1
    return f"sent:{sent}"
