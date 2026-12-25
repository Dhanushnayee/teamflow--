import calendar
from datetime import datetime, timedelta, timezone as dt_timezone

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.organizations.models import OrganizationMembership
from apps.projects.models import Milestone, Project
from apps.tasks.models import Task, TaskStatus
from apps.teams.models import Team, TeamMembership

from .models import (
    CalendarEvent,
    EventParticipant,
    EventRecurrenceRule,
    EventReminder,
    EventStatus,
    EventType,
    EventVisibility,
    InvitationStatus,
    RecurrenceFrequency,
    ReminderType,
)

REMINDER_OFFSETS = {
    ReminderType.AT_TIME: timedelta(minutes=0),
    ReminderType.MINUTES_5: timedelta(minutes=5),
    ReminderType.MINUTES_15: timedelta(minutes=15),
    ReminderType.MINUTES_30: timedelta(minutes=30),
    ReminderType.HOUR_1: timedelta(hours=1),
    ReminderType.DAY_1: timedelta(days=1),
}


def compute_remind_at(start_datetime, reminder_type, custom_remind_at=None):
    if reminder_type == ReminderType.CUSTOM:
        if not custom_remind_at:
            raise ValidationError({"remind_at": "Custom reminder requires remind_at datetime."})
        return custom_remind_at
    offset = REMINDER_OFFSETS.get(reminder_type, timedelta(minutes=15))
    return start_datetime - offset


def _add_months(dt, months):
    month = dt.month - 1 + months
    year = dt.year + month // 12
    month = month % 12 + 1
    day = min(dt.day, calendar.monthrange(year, month)[1])
    return dt.replace(year=year, month=month, day=day)


def expand_event_occurrences(event, range_start, range_end, max_cap=120):
    """
    Generate occurrence dicts strictly within [range_start, range_end] without
    materializing unlimited records in MySQL.
    """
    rule = getattr(event, "recurrence_rule", None)
    duration = event.end_datetime - event.start_datetime

    if not rule or rule.frequency == RecurrenceFrequency.NONE:
        if event.end_datetime >= range_start and event.start_datetime <= range_end:
            return [
                {
                    "occurrence_id": str(event.id),
                    "event": event,
                    "start_datetime": event.start_datetime,
                    "end_datetime": event.end_datetime,
                    "is_recurring_instance": bool(event.series_parent_id),
                    "occurrence_date": event.start_datetime.date().isoformat(),
                }
            ]
        return []

    excluded = set(rule.excluded_dates or [])
    interval = max(int(rule.interval or 1), 1)
    end_limit = (
        datetime.combine(rule.end_date, datetime.max.time(), tzinfo=dt_timezone.utc)
        if rule.end_date
        else range_end
    )
    effective_end = min(range_end, end_limit)
    limit = int(rule.occurrence_limit) if rule.occurrence_limit else max_cap

    results = []
    produced = 0
    cursor = event.start_datetime
    weekdays = sorted(set(rule.weekdays or [])) if rule.weekdays else []

    if rule.frequency in {RecurrenceFrequency.WEEKLY, RecurrenceFrequency.CUSTOM} and weekdays:
        week_start = cursor - timedelta(days=cursor.weekday())
        while week_start <= effective_end and produced < limit and len(results) < max_cap:
            for wd in weekdays:
                candidate = (week_start + timedelta(days=wd)).replace(
                    hour=cursor.hour,
                    minute=cursor.minute,
                    second=cursor.second,
                    microsecond=cursor.microsecond,
                )
                if candidate < event.start_datetime:
                    continue
                if candidate > effective_end or produced >= limit:
                    break
                produced += 1
                date_key = candidate.date().isoformat()
                if date_key not in excluded and candidate + duration >= range_start and candidate <= range_end:
                    results.append(
                        {
                            "occurrence_id": f"{event.id}_{date_key}",
                            "event": event,
                            "start_datetime": candidate,
                            "end_datetime": candidate + duration,
                            "is_recurring_instance": True,
                            "occurrence_date": date_key,
                        }
                    )
            week_start += timedelta(weeks=interval)
        return results

    while cursor <= effective_end and produced < limit and len(results) < max_cap:
        produced += 1
        date_key = cursor.date().isoformat()
        if date_key not in excluded and cursor + duration >= range_start and cursor <= range_end:
            results.append(
                {
                    "occurrence_id": f"{event.id}_{date_key}",
                    "event": event,
                    "start_datetime": cursor,
                    "end_datetime": cursor + duration,
                    "is_recurring_instance": True,
                    "occurrence_date": date_key,
                }
            )
        if rule.frequency == RecurrenceFrequency.DAILY:
            cursor += timedelta(days=interval)
        elif rule.frequency == RecurrenceFrequency.WEEKLY:
            cursor += timedelta(weeks=interval)
        elif rule.frequency == RecurrenceFrequency.MONTHLY:
            cursor = _add_months(cursor, interval)
        elif rule.frequency == RecurrenceFrequency.YEARLY:
            cursor = _add_months(cursor, 12 * interval)
        else:
            cursor += timedelta(days=interval)

    return results


@transaction.atomic
def create_calendar_event(actor, data):
    recurrence_data = data.pop("recurrence", None)
    participant_ids = set(data.pop("participant_ids", None) or [])
    team_invite_id = data.pop("invite_team_id", None)
    reminder_data = data.pop("reminder_type", None)
    custom_remind_at = data.pop("custom_remind_at", None)

    project = None
    if data.get("related_project"):
        project = Project.objects.filter(
            pk=data["related_project"], organization=actor.organization
        ).first()
        if not project:
            raise ValidationError({"related_project": "Project not found in organization."})

    team = None
    if data.get("related_team"):
        team = Team.objects.filter(
            pk=data["related_team"], organization=actor.organization
        ).first()
        if not team:
            raise ValidationError({"related_team": "Team not found in organization."})

    recurrence_rule = None
    if recurrence_data and recurrence_data.get("frequency", RecurrenceFrequency.NONE) != RecurrenceFrequency.NONE:
        recurrence_rule = EventRecurrenceRule.objects.create(
            frequency=recurrence_data["frequency"],
            interval=recurrence_data.get("interval", 1),
            weekdays=recurrence_data.get("weekdays", []),
            end_date=recurrence_data.get("end_date"),
            occurrence_limit=recurrence_data.get("occurrence_limit"),
        )

    event = CalendarEvent.objects.create(
        organization=actor.organization,
        title=data["title"],
        description=data.get("description", ""),
        agenda=data.get("agenda", ""),
        event_type=data.get("event_type", EventType.PERSONAL),
        start_datetime=data["start_datetime"],
        end_datetime=data["end_datetime"],
        all_day=data.get("all_day", False),
        timezone=data.get("timezone", actor.organization.timezone or "UTC"),
        location=data.get("location", ""),
        meeting_link=data.get("meeting_link", ""),
        created_by=actor,
        visibility=data.get("visibility", EventVisibility.PERSONAL),
        status=data.get("status", EventStatus.SCHEDULED),
        related_project=project,
        related_team=team,
        recurrence_rule=recurrence_rule,
    )

    EventParticipant.objects.create(
        event=event,
        organization_membership=actor,
        invitation_status=InvitationStatus.ACCEPTED,
        response_at=timezone.now(),
        is_organizer=True,
    )

    if team_invite_id:
        team_members = TeamMembership.objects.filter(
            team_id=team_invite_id, team__organization=actor.organization
        ).values_list("organization_membership_id", flat=True)
        participant_ids.update(team_members)

    valid_members = OrganizationMembership.objects.filter(
        organization=actor.organization, pk__in=participant_ids
    ).exclude(pk=actor.id)

    for member in valid_members:
        EventParticipant.objects.create(
            event=event,
            organization_membership=member,
            invitation_status=InvitationStatus.PENDING,
            is_organizer=False,
        )

    if reminder_data:
        remind_at = compute_remind_at(event.start_datetime, reminder_data, custom_remind_at)
        EventReminder.objects.get_or_create(
            event=event,
            organization_membership=actor,
            remind_at=remind_at,
            defaults={"reminder_type": reminder_data},
        )

    return event


def project_tasks_and_milestones(organization_id, range_start, range_end, project_id=None, team_id=None, assignee_id=None):
    """
    Read existing Task and Milestone models into calendar item dicts
    without duplicating records in CalendarEvent.
    """
    items = []
    start_date = range_start.date()
    end_date = range_end.date()
    today = timezone.now().date()

    task_qs = Task.objects.filter(
        organization_id=organization_id,
        due_date__isnull=False,
        due_date__gte=start_date,
        due_date__lte=end_date,
    ).select_related("project", "team", "assignee", "assignee__employee")
    if project_id:
        task_qs = task_qs.filter(project_id=project_id)
    if team_id:
        task_qs = task_qs.filter(team_id=team_id)
    if assignee_id:
        task_qs = task_qs.filter(assignee_id=assignee_id)

    for task in task_qs:
        is_overdue = task.due_date < today and task.status not in {TaskStatus.DONE, TaskStatus.CANCELLED}
        items.append(
            {
                "id": f"task-{task.id}",
                "source_type": "TASK",
                "source_id": task.id,
                "title": f"{task.task_key}: {task.title}",
                "event_type": "DEADLINE",
                "status": "COMPLETED" if task.status == TaskStatus.DONE else ("CANCELLED" if task.status == TaskStatus.CANCELLED else "SCHEDULED"),
                "is_overdue": is_overdue,
                "start_datetime": datetime.combine(task.due_date, datetime.min.time(), tzinfo=dt_timezone.utc).isoformat(),
                "end_datetime": datetime.combine(task.due_date, datetime.min.time(), tzinfo=dt_timezone.utc).isoformat(),
                "all_day": True,
                "related_project": task.project_id,
                "related_team": task.team_id,
                "link_url": f"/tasks/{task.id}",
            }
        )

    ms_qs = Milestone.objects.filter(
        project__organization_id=organization_id,
        due_date__gte=start_date,
        due_date__lte=end_date,
    ).select_related("project")
    if project_id:
        ms_qs = ms_qs.filter(project_id=project_id)
    if team_id:
        ms_qs = ms_qs.filter(project__team_id=team_id)

    for ms in ms_qs:
        items.append(
            {
                "id": f"milestone-{ms.id}",
                "source_type": "MILESTONE",
                "source_id": ms.id,
                "title": f"Milestone: {ms.title}",
                "event_type": "MILESTONE",
                "status": "COMPLETED" if ms.status == "completed" else "SCHEDULED",
                "start_datetime": datetime.combine(ms.due_date, datetime.min.time(), tzinfo=dt_timezone.utc).isoformat(),
                "end_datetime": datetime.combine(ms.due_date, datetime.min.time(), tzinfo=dt_timezone.utc).isoformat(),
                "all_day": True,
                "related_project": ms.project_id,
                "related_team": ms.project.team_id,
                "link_url": f"/projects/{ms.project_id}/milestones",
            }
        )

    return items
