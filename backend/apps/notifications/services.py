from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.db import IntegrityError, transaction
from django.db.models import Q
from django.utils import timezone

from apps.calendar_events.models import CalendarEvent
from apps.organizations.models import OrganizationActivity, OrganizationMembership
from apps.projects.models import ProjectActivity
from apps.tasks.models import TaskActivity
from apps.teams.models import TeamActivity

from .models import (
    DEFAULT_EMAIL_ENABLED_CATEGORIES,
    DeliveryChannel,
    DeliveryStatus,
    Notification,
    NotificationCategory,
    NotificationDelivery,
    NotificationPreference,
    NotificationPriority,
    validate_safe_action_url,
)


def notification_group_name(membership_id):
    return f"notifications_member_{int(membership_id)}"


def get_unread_count(recipient):
    return Notification.objects.filter(
        recipient=recipient,
        is_read=False,
        is_archived=False,
    ).count()


def get_or_create_preference(membership, category):
    pref, _created = NotificationPreference.objects.get_or_create(
        organization_membership=membership,
        category=category,
        defaults={
            "in_app_enabled": True,
            "email_enabled": category in DEFAULT_EMAIL_ENABLED_CATEGORIES,
            "push_enabled": False,
        },
    )
    return pref


def get_all_preferences(membership):
    rows = []
    for category, _label in NotificationCategory.choices:
        rows.append(get_or_create_preference(membership, category))
    return rows


def broadcast_to_recipient(recipient_id, event_type, data):
    """Push real-time notification payload to recipient Channels group."""
    channel_layer = get_channel_layer()
    if not channel_layer:
        return
    try:
        async_to_sync(channel_layer.group_send)(
            notification_group_name(recipient_id),
            {
                "type": "notification_event",
                "event_type": event_type,
                "data": data,
            },
        )
    except Exception:
        # Never fail persisted DB mutation when Redis/channel layer is temporarily offline
        pass


def serialize_notification_minimal(notification):
    return {
        "id": notification.id,
        "organization": notification.organization_id,
        "recipient": notification.recipient_id,
        "sender": notification.sender_id,
        "notification_type": notification.notification_type,
        "category": notification.category,
        "title": notification.title,
        "message": notification.message,
        "related_object_type": notification.related_object_type,
        "related_object_id": notification.related_object_id,
        "action_url": notification.action_url,
        "priority": notification.priority,
        "is_read": notification.is_read,
        "read_at": notification.read_at.isoformat() if notification.read_at else None,
        "is_archived": notification.is_archived,
        "created_at": notification.created_at.isoformat() if notification.created_at else None,
    }


def create_notification(
    *,
    organization,
    recipient,
    notification_type,
    category,
    title,
    message="",
    sender=None,
    related_object_type="",
    related_object_id="",
    action_url="",
    priority=NotificationPriority.NORMAL,
    dedup_key=None,
    allow_self=False,
    queue_email=True,
):
    """
    Centralized domain service for creating persisted notifications.
    - Skips inactive members and self-notifications unless allow_self=True.
    - Respects NotificationPreference for in-app and email delivery.
    - Deduplicates using (recipient, dedup_key).
    - Broadcasts over Channels only after DB transaction commits.
    - Queues Celery email delivery asynchronously without blocking API responses.
    """
    if recipient is None:
        return None
    if recipient.organization_id != organization.id:
        return None
    if getattr(recipient, "status", "active") != "active":
        return None
    if not allow_self and sender is not None and sender.id == recipient.id:
        return None

    safe_url = validate_safe_action_url(action_url)
    pref = get_or_create_preference(recipient, category)

    if not pref.in_app_enabled and not (queue_email and pref.email_enabled):
        return None

    if dedup_key:
        existing = Notification.objects.filter(recipient=recipient, dedup_key=dedup_key).first()
        if existing:
            return existing

    try:
        with transaction.atomic():
            notification = Notification.objects.create(
                organization=organization,
                recipient=recipient,
                sender=sender,
                notification_type=notification_type,
                category=category,
                title=title[:180],
                message=message,
                related_object_type=str(related_object_type or "")[:60],
                related_object_id=str(related_object_id or "")[:60],
                action_url=safe_url[:255],
                priority=priority,
                dedup_key=dedup_key[:160] if dedup_key else None,
            )

            now = timezone.now()
            NotificationDelivery.objects.create(
                notification=notification,
                delivery_channel=DeliveryChannel.IN_APP,
                status=DeliveryStatus.SENT if pref.in_app_enabled else DeliveryStatus.SKIPPED,
                attempts=1 if pref.in_app_enabled else 0,
                last_attempt_at=now if pref.in_app_enabled else None,
                delivered_at=now if pref.in_app_enabled else None,
            )

            should_send_email = bool(queue_email and pref.email_enabled)
            if should_send_email:
                NotificationDelivery.objects.create(
                    notification=notification,
                    delivery_channel=DeliveryChannel.EMAIL,
                    status=DeliveryStatus.PENDING,
                    attempts=0,
                )

            def _after_commit():
                if pref.in_app_enabled:
                    broadcast_to_recipient(
                        recipient.id,
                        "notification.created",
                        {
                            "notification": serialize_notification_minimal(notification),
                            "unread_count": get_unread_count(recipient),
                        },
                    )
                if should_send_email:
                    from .tasks import send_notification_email

                    try:
                        send_notification_email.delay(notification.id)
                    except Exception:
                        # Broker offline: leave delivery PENDING for retry sweep; never delete notification
                        pass

            transaction.on_commit(_after_commit)
            return notification
    except IntegrityError:
        if dedup_key:
            return Notification.objects.filter(recipient=recipient, dedup_key=dedup_key).first()
        raise


def notify_task_assigned(task, assignee, actor=None):
    return create_notification(
        organization=task.organization,
        recipient=assignee,
        sender=actor,
        notification_type="TASK_ASSIGNED",
        category=NotificationCategory.TASK,
        title=f"Assigned task {task.task_key}",
        message=f"You have been assigned to '{task.title}'.",
        related_object_type="task",
        related_object_id=task.id,
        action_url=f"/tasks/{task.id}",
        priority=NotificationPriority.HIGH if task.priority in ("high", "urgent") else NotificationPriority.NORMAL,
        dedup_key=f"task_assigned:{task.id}:{assignee.id}",
    )


def notify_meeting_invited(event, participant_memberships, organizer=None):
    created = []
    for member in participant_memberships:
        n = create_notification(
            organization=event.organization,
            recipient=member,
            sender=organizer,
            notification_type="MEETING_INVITATION",
            category=NotificationCategory.MEETING,
            title=f"Meeting invite: {event.title}",
            message=f"You are invited to '{event.title}' starting {event.start_datetime.isoformat()}.",
            related_object_type="meeting",
            related_object_id=event.id,
            action_url=f"/calendar/events/{event.id}",
            dedup_key=f"meeting_invite:{event.id}:{member.id}",
        )
        if n:
            created.append(n)
    return created


def notify_chat_message(conversation, message, recipients, active_viewer_ids=None):
    """Do not notify users actively viewing the same conversation."""
    active_ids = set(active_viewer_ids or ())
    created = []
    for member in recipients:
        if member.id in active_ids:
            continue
        is_direct = conversation.conversation_type == "DIRECT"
        n = create_notification(
            organization=conversation.organization,
            recipient=member,
            sender=message.sender,
            notification_type="DIRECT_MESSAGE" if is_direct else "GROUP_MESSAGE",
            category=NotificationCategory.CHAT,
            title=conversation.name or "New message",
            message=(message.content or "")[:200],
            related_object_type="conversation",
            related_object_id=conversation.id,
            action_url=f"/messages/{conversation.id}",
            dedup_key=f"chat_msg:{message.id}:{member.id}",
            queue_email=False,
        )
        if n:
            created.append(n)
    return created


def build_unified_activity_feed(
    organization_id,
    *,
    category=None,
    user_id=None,
    project_id=None,
    team_id=None,
    start_date=None,
    end_date=None,
    limit=50,
    offset=0,
):
    """
    Reuses existing OrganizationActivity, TeamActivity, ProjectActivity,
    TaskActivity, and CalendarEvent records without duplicating activity tables.
    """
    items = []
    cat_filter = (category or "").strip().upper()

    def _in_date_range(dt):
        if start_date and dt.date() < start_date:
            return False
        if end_date and dt.date() > end_date:
            return False
        return True

    if cat_filter in ("", "ORGANIZATION") and not project_id and not team_id:
        for row in OrganizationActivity.objects.filter(organization_id=organization_id).order_by("-created_at")[:100]:
            if not _in_date_range(row.created_at):
                continue
            items.append({
                "id": f"org_act_{row.id}",
                "category": NotificationCategory.ORGANIZATION,
                "action": row.action,
                "description": row.description,
                "actor_name": row.actor_name,
                "actor_id": None,
                "related_object_type": "organization",
                "related_object_id": str(row.organization_id),
                "action_url": "/organization",
                "created_at": row.created_at.isoformat(),
            })

    if cat_filter in ("", "TEAM") and not project_id:
        qs = TeamActivity.objects.select_related("team").filter(team__organization_id=organization_id)
        if team_id:
            qs = qs.filter(team_id=team_id)
        for row in qs.order_by("-created_at")[:100]:
            if not _in_date_range(row.created_at):
                continue
            items.append({
                "id": f"team_act_{row.id}",
                "category": NotificationCategory.TEAM,
                "action": row.action,
                "description": row.description,
                "actor_name": row.actor_name,
                "actor_id": None,
                "related_object_type": "team",
                "related_object_id": str(row.team_id),
                "action_url": f"/teams/{row.team_id}",
                "created_at": row.created_at.isoformat(),
            })

    if cat_filter in ("", "PROJECT") and not team_id:
        qs = ProjectActivity.objects.select_related("project", "actor__employee").filter(
            project__organization_id=organization_id
        )
        if project_id:
            qs = qs.filter(project_id=project_id)
        if user_id:
            qs = qs.filter(actor_id=user_id)
        for row in qs.order_by("-created_at")[:100]:
            if not _in_date_range(row.created_at):
                continue
            items.append({
                "id": f"proj_act_{row.id}",
                "category": NotificationCategory.PROJECT,
                "action": row.action,
                "description": row.description,
                "actor_name": row.actor_name,
                "actor_id": row.actor_id,
                "related_object_type": "project",
                "related_object_id": str(row.project_id),
                "action_url": f"/projects/{row.project_id}",
                "created_at": row.created_at.isoformat(),
            })

    if cat_filter in ("", "TASK"):
        qs = TaskActivity.objects.select_related("task", "actor__employee").filter(
            task__organization_id=organization_id
        )
        if project_id:
            qs = qs.filter(task__project_id=project_id)
        if team_id:
            qs = qs.filter(task__team_id=team_id)
        if user_id:
            qs = qs.filter(actor_id=user_id)
        for row in qs.order_by("-created_at")[:100]:
            if not _in_date_range(row.created_at):
                continue
            actor_name = (
                row.actor.employee.get_full_name() or row.actor.employee.username
                if row.actor and row.actor.employee
                else "TeamFlow Member"
            )
            items.append({
                "id": f"task_act_{row.id}",
                "category": NotificationCategory.TASK,
                "action": row.action,
                "description": row.description,
                "actor_name": actor_name,
                "actor_id": row.actor_id,
                "related_object_type": "task",
                "related_object_id": str(row.task_id),
                "action_url": f"/tasks/{row.task_id}",
                "created_at": row.created_at.isoformat(),
            })

    if cat_filter in ("", "CALENDAR", "MEETING"):
        qs = CalendarEvent.objects.select_related("created_by__employee").filter(
            organization_id=organization_id
        )
        if cat_filter == "MEETING":
            qs = qs.filter(event_type="MEETING")
        elif cat_filter == "CALENDAR":
            qs = qs.exclude(event_type="MEETING")
        if project_id:
            qs = qs.filter(related_project_id=project_id)
        if team_id:
            qs = qs.filter(related_team_id=team_id)
        if user_id:
            qs = qs.filter(created_by_id=user_id)
        for ev in qs.order_by("-updated_at")[:100]:
            if not _in_date_range(ev.updated_at):
                continue
            actor_name = (
                ev.created_by.employee.get_full_name() or ev.created_by.employee.username
                if ev.created_by and ev.created_by.employee
                else "Organizer"
            )
            items.append({
                "id": f"event_act_{ev.id}",
                "category": NotificationCategory.MEETING if ev.event_type == "MEETING" else NotificationCategory.CALENDAR,
                "action": "meeting_cancelled" if ev.status == "CANCELLED" else "meeting_scheduled",
                "description": f"{ev.title} ({ev.get_status_display()})",
                "actor_name": actor_name,
                "actor_id": ev.created_by_id,
                "related_object_type": "meeting" if ev.event_type == "MEETING" else "event",
                "related_object_id": str(ev.id),
                "action_url": f"/calendar/events/{ev.id}",
                "created_at": ev.updated_at.isoformat(),
            })

    items.sort(key=lambda item: item["created_at"], reverse=True)
    total = len(items)
    sliced = items[offset : offset + limit]
    return {"count": total, "results": sliced}
