from datetime import timedelta

from celery import shared_task
from django.conf import settings
from django.db import transaction
from django.utils import timezone

from apps.calendar_events.models import CalendarEvent, EventParticipant
from apps.tasks.models import Task

from .email.manager import compute_backoff_seconds, get_email_service_manager
from .email.services import send_notification_email_via_manager
from .models import (
    DeliveryChannel,
    DeliveryStatus,
    EmailDelivery,
    EmailDeliveryStatus,
    Notification,
    NotificationCategory,
    NotificationDelivery,
    NotificationPriority,
)
from .services import create_notification, get_or_create_preference


@shared_task(bind=True, max_retries=3, default_retry_delay=30)
def send_email_task(self, delivery_id, *, text_body="", html_body="", reply_to="", skip_rate_limit=False):
    """
    Asynchronous Celery email sender backed by Resend (primary) + Gmail SMTP (fallback).
    - Uses exponential backoff for temporary failures only.
    - Never retries permanent failures (invalid recipient, rejected payload).
    - Prevents duplicate sends using EmailDelivery row state.
    """
    delivery = EmailDelivery.objects.filter(pk=delivery_id).first()
    if not delivery:
        return "missing_delivery"
    if delivery.status in (EmailDeliveryStatus.SENT, EmailDeliveryStatus.DELIVERED):
        return "already_sent"
    if delivery.status == EmailDeliveryStatus.PERMANENT_FAILURE:
        return "permanent_failure"

    allow_skip = False
    if skip_rate_limit:
        try:
            from apps.accounts.otp_service import is_unlimited_otp_resend_allowed

            allow_skip = is_unlimited_otp_resend_allowed(delivery.recipient_email)
        except Exception:
            allow_skip = False

    manager = get_email_service_manager()
    result = manager.send_email(
        recipient_email=delivery.recipient_email,
        email_type=delivery.email_type,
        subject=delivery.subject,
        template_name=delivery.template_name,
        text_body=text_body,
        html_body=html_body,
        idempotency_key=delivery.idempotency_key,
        reply_to=reply_to,
        skip_rate_limit=allow_skip,
        existing_delivery=delivery,
    )
    if result.get("success"):
        return "duplicate_prevented" if result.get("duplicate_prevented") else "sent"
    if result.get("retryable"):
        if bool(getattr(settings, "CELERY_TASK_ALWAYS_EAGER", False)) or bool(
            getattr(self.request, "is_eager", False)
        ):
            return "retryable_failed"
        base = int(getattr(settings, "EMAIL_BACKOFF_BASE_SECONDS", 30))
        cap = int(getattr(settings, "EMAIL_BACKOFF_MAX_SECONDS", 600))
        countdown = compute_backoff_seconds(self.request.retries + 1, base=base, cap=cap)
        raise self.retry(
            exc=RuntimeError(result.get("error_code") or "temporary_email_failure"),
            countdown=countdown,
        )
    return "permanent_failure"


@shared_task(bind=True, max_retries=3, default_retry_delay=60)
def send_notification_email(self, notification_id):
    """
    Idempotent asynchronous email delivery for a persisted Notification.
    Delegates to EmailServiceManager (Resend primary + Gmail SMTP fallback) while
    keeping NotificationDelivery synchronized and never deleting in-app notifications.
    """
    with transaction.atomic():
        notification = (
            Notification.objects.select_related("recipient__employee", "organization")
            .filter(pk=notification_id)
            .first()
        )
        if not notification:
            return "missing_notification"

        delivery, _ = NotificationDelivery.objects.select_for_update().get_or_create(
            notification=notification,
            delivery_channel=DeliveryChannel.EMAIL,
            defaults={"status": DeliveryStatus.PENDING, "attempts": 0},
        )
        if delivery.status == DeliveryStatus.SENT:
            return "already_sent"

        pref = get_or_create_preference(notification.recipient, notification.category)
        if not pref.email_enabled:
            delivery.status = DeliveryStatus.SKIPPED
            delivery.error_message = "Email disabled by recipient preference."
            delivery.save(update_fields=["status", "error_message"])
            return "skipped_disabled"

        to_email = getattr(notification.recipient.employee, "email", "")
        if not to_email:
            delivery.status = DeliveryStatus.SKIPPED
            delivery.error_message = "Recipient has no email address configured."
            delivery.save(update_fields=["status", "error_message"])
            return "skipped_no_email"

        delivery.attempts += 1
        delivery.last_attempt_at = timezone.now()
        delivery.save(update_fields=["attempts", "last_attempt_at"])

    result = send_notification_email_via_manager(
        notification,
        to_email=to_email,
        action_url=notification.action_url or "/",
    )
    if result.get("success"):
        NotificationDelivery.objects.filter(
            notification_id=notification_id,
            delivery_channel=DeliveryChannel.EMAIL,
        ).update(
            status=DeliveryStatus.SENT,
            delivered_at=timezone.now(),
            error_message="",
        )
        return "sent"

    NotificationDelivery.objects.filter(
        notification_id=notification_id,
        delivery_channel=DeliveryChannel.EMAIL,
    ).update(
        status=DeliveryStatus.FAILED,
        error_message=str(result.get("error_message") or "")[:1000],
    )
    if result.get("retryable"):
        if bool(getattr(settings, "CELERY_TASK_ALWAYS_EAGER", False)) or bool(
            getattr(self.request, "is_eager", False)
        ):
            return "retryable_failed"
        base = int(getattr(settings, "EMAIL_BACKOFF_BASE_SECONDS", 30))
        cap = int(getattr(settings, "EMAIL_BACKOFF_MAX_SECONDS", 600))
        countdown = compute_backoff_seconds(self.request.retries + 1, base=base, cap=cap)
        raise self.retry(
            exc=RuntimeError(result.get("error_code") or "email_delivery_failed"),
            countdown=countdown,
        )
    return "permanent_failure"


@shared_task
def dispatch_deadline_reminders():
    """
    Periodic Celery Beat task creating deduplicated notifications for:
    - Tasks due within the next 24 hours or overdue.
    - Meetings starting within the next 60 minutes.
    """
    now = timezone.now()
    today = now.date()
    tomorrow = today + timedelta(days=1)
    created_count = 0

    due_tasks = (
        Task.objects.select_related("organization", "assignee")
        .filter(
            assignee__isnull=False,
            due_date__isnull=False,
            due_date__lte=tomorrow,
        )
        .exclude(status__in=["done", "cancelled"])
    )

    for task in due_tasks:
        is_overdue = task.due_date < today
        dedup = (
            f"task_overdue:{task.id}:{today.isoformat()}"
            if is_overdue
            else f"task_due_soon:{task.id}:{task.due_date.isoformat()}"
        )
        n = create_notification(
            organization=task.organization,
            recipient=task.assignee,
            notification_type="TASK_OVERDUE" if is_overdue else "TASK_DUE_APPROACHING",
            category=NotificationCategory.TASK,
            title=f"Overdue task: {task.task_key}" if is_overdue else f"Due soon: {task.task_key}",
            message=(
                f"'{task.title}' was due on {task.due_date.isoformat()}."
                if is_overdue
                else f"'{task.title}' is due on {task.due_date.isoformat()}."
            ),
            related_object_type="task",
            related_object_id=task.id,
            action_url=f"/tasks/{task.id}",
            priority=NotificationPriority.URGENT if is_overdue else NotificationPriority.HIGH,
            dedup_key=dedup,
            allow_self=True,
        )
        if n:
            created_count += 1

    window_end = now + timedelta(minutes=60)
    upcoming_meetings = CalendarEvent.objects.select_related("organization").filter(
        event_type="MEETING",
        status="SCHEDULED",
        start_datetime__gte=now,
        start_datetime__lte=window_end,
    )
    for meeting in upcoming_meetings:
        participants = (
            EventParticipant.objects.select_related("organization_membership")
            .filter(event=meeting)
            .exclude(invitation_status="DECLINED")
        )
        for part in participants:
            n = create_notification(
                organization=meeting.organization,
                recipient=part.organization_membership,
                notification_type="UPCOMING_MEETING_REMINDER",
                category=NotificationCategory.MEETING,
                title=f"Starting soon: {meeting.title}",
                message=f"Meeting starts at {meeting.start_datetime.strftime('%H:%M UTC')}.",
                related_object_type="meeting",
                related_object_id=meeting.id,
                action_url=f"/calendar/events/{meeting.id}",
                priority=NotificationPriority.HIGH,
                dedup_key=f"meeting_soon:{meeting.id}:{meeting.start_datetime.date().isoformat()}",
                allow_self=True,
            )
            if n:
                created_count += 1

    return created_count
