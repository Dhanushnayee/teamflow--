from datetime import datetime, timedelta, timezone as dt_timezone

from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.organizations.models import OrganizationMembership

from .models import (
    CalendarEvent,
    EventParticipant,
    EventRecurrenceRule,
    EventReminder,
    EventStatus,
    EventType,
    EventVisibility,
    InvitationStatus,
    ReminderType,
)
from .permissions import (
    assert_can_manage_event,
    assert_can_view_event,
    can_view_event,
    resolve_calendar_actor,
)
from .serializers import (
    CalendarEventSerializer,
    CalendarEventWriteSerializer,
    EventParticipantSerializer,
    EventReminderSerializer,
)
from .services import (
    compute_remind_at,
    create_calendar_event,
    expand_event_occurrences,
    project_tasks_and_milestones,
)


def _parse_range(request):
    now = timezone.now()
    default_start = (now - timedelta(days=35)).replace(hour=0, minute=0, second=0, microsecond=0)
    default_end = (now + timedelta(days=65)).replace(hour=23, minute=59, second=59, microsecond=0)
    raw_start = request.query_params.get("start")
    raw_end = request.query_params.get("end")
    try:
        start = (
            datetime.fromisoformat(raw_start.replace("Z", "+00:00"))
            if raw_start and "T" in raw_start
            else datetime.strptime(raw_start, "%Y-%m-%d").replace(tzinfo=dt_timezone.utc)
            if raw_start
            else default_start
        )
        end = (
            datetime.fromisoformat(raw_end.replace("Z", "+00:00"))
            if raw_end and "T" in raw_end
            else datetime.strptime(raw_end, "%Y-%m-%d").replace(hour=23, minute=59, second=59, tzinfo=dt_timezone.utc)
            if raw_end
            else default_end
        )
    except ValueError:
        raise ValidationError({"start": "Use YYYY-MM-DD or ISO datetime format."})
    if start.tzinfo is None:
        start = start.replace(tzinfo=dt_timezone.utc)
    if end.tzinfo is None:
        end = end.replace(tzinfo=dt_timezone.utc)
    return start, end


def _filtered_events_for_actor(actor, request, only_meetings=False, scope=None):
    qs = (
        CalendarEvent.objects.filter(organization=actor.organization)
        .select_related("created_by", "created_by__employee", "related_project", "related_team", "recurrence_rule")
        .prefetch_related("participants", "participants__organization_membership", "participants__organization_membership__employee", "reminders")
    )
    if only_meetings:
        qs = qs.filter(event_type=EventType.MEETING)
    if scope == "my":
        qs = qs.filter(Q(created_by=actor) | Q(participants__organization_membership=actor)).distinct()
    elif scope == "team":
        qs = qs.filter(Q(visibility=EventVisibility.TEAM) | Q(related_team__isnull=False))
    elif scope == "project":
        qs = qs.filter(Q(visibility=EventVisibility.PROJECT) | Q(related_project__isnull=False))
    elif scope == "organization":
        qs = qs.filter(visibility=EventVisibility.ORGANIZATION)

    event_type = (request.query_params.get("type") or "").strip().upper()
    if event_type in EventType.values:
        qs = qs.filter(event_type=event_type)
    ev_status = (request.query_params.get("status") or "").strip().upper()
    if ev_status in EventStatus.values:
        qs = qs.filter(status=ev_status)
    team_id = request.query_params.get("team_id")
    if team_id and str(team_id).isdigit():
        qs = qs.filter(related_team_id=int(team_id))
    project_id = request.query_params.get("project_id")
    if project_id and str(project_id).isdigit():
        qs = qs.filter(related_project_id=int(project_id))

    return [ev for ev in qs if can_view_event(ev, actor)]


class EventListCreateView(APIView):
    def get(self, request):
        org_raw = request.query_params.get("organization")
        actor = resolve_calendar_actor(request, int(org_raw) if org_raw and org_raw.isdigit() else None)
        range_start, range_end = _parse_range(request)
        visible = _filtered_events_for_actor(actor, request)
        items = []
        for ev in visible:
            for occ in expand_event_occurrences(ev, range_start, range_end):
                serialized = CalendarEventSerializer(ev).data
                serialized["occurrence_id"] = occ["occurrence_id"]
                serialized["start_datetime"] = occ["start_datetime"].isoformat()
                serialized["end_datetime"] = occ["end_datetime"].isoformat()
                serialized["is_recurring_instance"] = occ["is_recurring_instance"]
                serialized["occurrence_date"] = occ["occurrence_date"]
                serialized["source_type"] = "EVENT"
                items.append(serialized)
        include_tasks = request.query_params.get("include_integrations", "true").lower() != "false"
        if include_tasks:
            items.extend(
                project_tasks_and_milestones(
                    actor.organization_id,
                    range_start,
                    range_end,
                    project_id=request.query_params.get("project_id"),
                    team_id=request.query_params.get("team_id"),
                )
            )
        items.sort(key=lambda x: x["start_datetime"])
        return Response({"count": len(items), "results": items})

    def post(self, request):
        org_raw = request.data.get("organization")
        actor = resolve_calendar_actor(request, int(org_raw) if org_raw and str(org_raw).isdigit() else None)
        serializer = CalendarEventWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        event = create_calendar_event(actor, dict(serializer.validated_data))
        return Response(CalendarEventSerializer(event).data, status=status.HTTP_201_CREATED)


class EventDetailView(APIView):
    def get(self, request, pk):
        event = get_object_or_404(CalendarEvent, pk=pk)
        actor = resolve_calendar_actor(request, event.organization_id)
        assert_can_view_event(event, actor)
        return Response(CalendarEventSerializer(event).data)

    def patch(self, request, pk):
        event = get_object_or_404(CalendarEvent, pk=pk)
        actor = resolve_calendar_actor(request, event.organization_id)
        assert_can_manage_event(event, actor)

        scope = request.data.get("edit_scope", "all")
        occurrence_date = request.data.get("occurrence_date")
        if scope == "this" and event.recurrence_rule and occurrence_date:
            excluded = set(event.recurrence_rule.excluded_dates or [])
            excluded.add(str(occurrence_date))
            event.recurrence_rule.excluded_dates = sorted(excluded)
            event.recurrence_rule.save(update_fields=["excluded_dates"])
            # Clone single detached exception occurrence
            clone = CalendarEvent.objects.create(
                organization=event.organization,
                title=request.data.get("title", event.title),
                description=request.data.get("description", event.description),
                event_type=request.data.get("event_type", event.event_type),
                start_datetime=request.data.get("start_datetime", event.start_datetime),
                end_datetime=request.data.get("end_datetime", event.end_datetime),
                all_day=request.data.get("all_day", event.all_day),
                timezone=request.data.get("timezone", event.timezone),
                location=request.data.get("location", event.location),
                meeting_link=request.data.get("meeting_link", event.meeting_link),
                created_by=actor,
                visibility=request.data.get("visibility", event.visibility),
                status=request.data.get("status", event.status),
                series_parent=event,
                original_occurrence_date=occurrence_date,
            )
            return Response(CalendarEventSerializer(clone).data)

        if scope == "following" and event.recurrence_rule and occurrence_date:
            occ_dt = datetime.fromisoformat(str(occurrence_date))
            prev_day = (occ_dt - timedelta(days=1)).date()
            old_rule = event.recurrence_rule
            old_rule.end_date = prev_day
            old_rule.save(update_fields=["end_date"])
            new_rule = EventRecurrenceRule.objects.create(
                frequency=old_rule.frequency,
                interval=old_rule.interval,
                weekdays=old_rule.weekdays,
                end_date=None,
                occurrence_limit=old_rule.occurrence_limit,
                excluded_dates=[],
            )
            split_event = CalendarEvent.objects.create(
                organization=event.organization,
                title=request.data.get("title", event.title),
                description=request.data.get("description", event.description),
                agenda=request.data.get("agenda", event.agenda),
                event_type=request.data.get("event_type", event.event_type),
                start_datetime=request.data.get("start_datetime", event.start_datetime),
                end_datetime=request.data.get("end_datetime", event.end_datetime),
                all_day=request.data.get("all_day", event.all_day),
                timezone=request.data.get("timezone", event.timezone),
                location=request.data.get("location", event.location),
                meeting_link=request.data.get("meeting_link", event.meeting_link),
                created_by=actor,
                visibility=request.data.get("visibility", event.visibility),
                status=request.data.get("status", event.status),
                related_project=event.related_project,
                related_team=event.related_team,
                recurrence_rule=new_rule,
                series_parent=event,
                original_occurrence_date=occurrence_date,
            )
            return Response(CalendarEventSerializer(split_event).data)

        for field in (
            "title",
            "description",
            "agenda",
            "event_type",
            "start_datetime",
            "end_datetime",
            "all_day",
            "timezone",
            "location",
            "meeting_link",
            "visibility",
            "status",
        ):
            if field in request.data:
                setattr(event, field, request.data[field])
        event.save()
        return Response(CalendarEventSerializer(event).data)

    def delete(self, request, pk):
        event = get_object_or_404(CalendarEvent, pk=pk)
        actor = resolve_calendar_actor(request, event.organization_id)
        assert_can_manage_event(event, actor)
        event.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class ScopedCalendarView(APIView):
    scope = None

    def get(self, request):
        org_raw = request.query_params.get("organization")
        actor = resolve_calendar_actor(request, int(org_raw) if org_raw and org_raw.isdigit() else None)
        range_start, range_end = _parse_range(request)
        visible = _filtered_events_for_actor(actor, request, scope=self.scope)
        items = []
        for ev in visible:
            for occ in expand_event_occurrences(ev, range_start, range_end):
                data = CalendarEventSerializer(ev).data
                data["occurrence_id"] = occ["occurrence_id"]
                data["start_datetime"] = occ["start_datetime"].isoformat()
                data["end_datetime"] = occ["end_datetime"].isoformat()
                data["source_type"] = "EVENT"
                items.append(data)
        if self.scope in {"my", "project", "team"}:
            items.extend(
                project_tasks_and_milestones(
                    actor.organization_id,
                    range_start,
                    range_end,
                    project_id=request.query_params.get("project_id"),
                    team_id=request.query_params.get("team_id"),
                    assignee_id=actor.id if self.scope == "my" else None,
                )
            )
        items.sort(key=lambda x: x["start_datetime"])
        return Response({"count": len(items), "results": items})


class EventParticipantListCreateView(APIView):
    def get(self, request, pk):
        event = get_object_or_404(CalendarEvent, pk=pk)
        actor = resolve_calendar_actor(request, event.organization_id)
        assert_can_view_event(event, actor)
        return Response(
            {
                "count": event.participants.count(),
                "results": EventParticipantSerializer(event.participants.all(), many=True).data,
            }
        )

    def post(self, request, pk):
        event = get_object_or_404(CalendarEvent, pk=pk)
        actor = resolve_calendar_actor(request, event.organization_id)
        assert_can_manage_event(event, actor)
        member_id = request.data.get("organization_membership")
        member = OrganizationMembership.objects.filter(
            pk=member_id, organization=event.organization
        ).first()
        if not member:
            raise ValidationError({"organization_membership": "Member not found in organization."})
        part, created = EventParticipant.objects.get_or_create(
            event=event,
            organization_membership=member,
            defaults={"invitation_status": InvitationStatus.PENDING, "is_organizer": False},
        )
        return Response(
            EventParticipantSerializer(part).data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class EventParticipantDetailView(APIView):
    def patch(self, request, pk, participant_id):
        event = get_object_or_404(CalendarEvent, pk=pk)
        actor = resolve_calendar_actor(request, event.organization_id)
        part = get_object_or_404(EventParticipant, pk=participant_id, event=event)
        if part.organization_membership_id != actor.id:
            assert_can_manage_event(event, actor)
        next_status = (request.data.get("invitation_status") or "").strip().upper()
        if next_status not in InvitationStatus.values:
            raise ValidationError({"invitation_status": "Invalid invitation status."})
        part.invitation_status = next_status
        part.response_at = timezone.now()
        part.save(update_fields=["invitation_status", "response_at"])
        return Response(EventParticipantSerializer(part).data)

    def delete(self, request, pk, participant_id):
        event = get_object_or_404(CalendarEvent, pk=pk)
        actor = resolve_calendar_actor(request, event.organization_id)
        assert_can_manage_event(event, actor)
        part = get_object_or_404(EventParticipant, pk=participant_id, event=event)
        part.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class MeetingListCreateView(APIView):
    def get(self, request):
        org_raw = request.query_params.get("organization")
        actor = resolve_calendar_actor(request, int(org_raw) if org_raw and org_raw.isdigit() else None)
        visible = _filtered_events_for_actor(actor, request, only_meetings=True)
        return Response({"count": len(visible), "results": CalendarEventSerializer(visible, many=True).data})

    def post(self, request):
        org_raw = request.data.get("organization")
        actor = resolve_calendar_actor(request, int(org_raw) if org_raw and str(org_raw).isdigit() else None)
        payload = dict(request.data)
        payload["event_type"] = EventType.MEETING
        serializer = CalendarEventWriteSerializer(data=payload)
        serializer.is_valid(raise_exception=True)
        event = create_calendar_event(actor, dict(serializer.validated_data))
        return Response(CalendarEventSerializer(event).data, status=status.HTTP_201_CREATED)


class MeetingResponseView(APIView):
    response_status = InvitationStatus.ACCEPTED

    def post(self, request, pk):
        event = get_object_or_404(CalendarEvent, pk=pk, event_type=EventType.MEETING)
        actor = resolve_calendar_actor(request, event.organization_id)
        assert_can_view_event(event, actor)
        part, _created = EventParticipant.objects.update_or_create(
            event=event,
            organization_membership=actor,
            defaults={"invitation_status": self.response_status, "response_at": timezone.now()},
        )
        return Response(EventParticipantSerializer(part).data)


class MeetingCancelView(APIView):
    def post(self, request, pk):
        event = get_object_or_404(CalendarEvent, pk=pk, event_type=EventType.MEETING)
        actor = resolve_calendar_actor(request, event.organization_id)
        assert_can_manage_event(event, actor)
        event.status = EventStatus.CANCELLED
        event.save(update_fields=["status", "updated_at"])
        return Response(CalendarEventSerializer(event).data)


class MeetingRescheduleView(APIView):
    def post(self, request, pk):
        event = get_object_or_404(CalendarEvent, pk=pk, event_type=EventType.MEETING)
        actor = resolve_calendar_actor(request, event.organization_id)
        assert_can_manage_event(event, actor)
        if "start_datetime" not in request.data or "end_datetime" not in request.data:
            raise ValidationError({"start_datetime": "Both start_datetime and end_datetime are required."})
        event.start_datetime = request.data["start_datetime"]
        event.end_datetime = request.data["end_datetime"]
        event.status = EventStatus.SCHEDULED
        event.save()
        return Response(CalendarEventSerializer(event).data)


class ReminderListCreateView(APIView):
    def get(self, request):
        actor = resolve_calendar_actor(request)
        qs = EventReminder.objects.filter(organization_membership=actor).select_related("event")
        return Response({"count": qs.count(), "results": EventReminderSerializer(qs, many=True).data})

    def post(self, request):
        actor = resolve_calendar_actor(request)
        event = get_object_or_404(CalendarEvent, pk=request.data.get("event"))
        assert_can_view_event(event, actor)
        reminder_type = request.data.get("reminder_type", ReminderType.MINUTES_15)
        custom = request.data.get("remind_at")
        remind_at = compute_remind_at(event.start_datetime, reminder_type, custom)
        reminder, created = EventReminder.objects.get_or_create(
            event=event,
            organization_membership=actor,
            remind_at=remind_at,
            defaults={"reminder_type": reminder_type},
        )
        return Response(
            EventReminderSerializer(reminder).data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class ReminderDetailView(APIView):
    def patch(self, request, pk):
        actor = resolve_calendar_actor(request)
        reminder = get_object_or_404(EventReminder, pk=pk, organization_membership=actor)
        if "reminder_type" in request.data:
            reminder.reminder_type = request.data["reminder_type"]
            reminder.remind_at = compute_remind_at(
                reminder.event.start_datetime,
                reminder.reminder_type,
                request.data.get("remind_at"),
            )
            reminder.is_sent = False
            reminder.sent_at = None
        reminder.save()
        return Response(EventReminderSerializer(reminder).data)

    def delete(self, request, pk):
        actor = resolve_calendar_actor(request)
        reminder = get_object_or_404(EventReminder, pk=pk, organization_membership=actor)
        reminder.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class CalendarSearchView(APIView):
    def get(self, request):
        org_raw = request.query_params.get("organization")
        actor = resolve_calendar_actor(request, int(org_raw) if org_raw and org_raw.isdigit() else None)
        q = (request.query_params.get("q") or "").strip().lower()
        visible = _filtered_events_for_actor(actor, request)
        matched = [
            ev
            for ev in visible
            if not q
            or q in ev.title.lower()
            or q in ev.description.lower()
            or q in ev.location.lower()
        ]
        return Response({"count": len(matched), "results": CalendarEventSerializer(matched, many=True).data})
