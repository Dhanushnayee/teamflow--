import csv
import io
from datetime import date

from django.conf import settings
from django.db import transaction
from django.db.models import Avg, Count, Q
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.calendar_events.models import CalendarEvent, EventParticipant
from apps.meeting_intelligence.models import (
    ActionItemStatus,
    AttendanceStatus,
    DecisionStatus,
    MeetingActionItem,
    MeetingActivity,
    MeetingAgendaItem,
    MeetingAttendanceRecord,
    MeetingDecision,
    MeetingMetadata,
    MeetingMinutes,
    MinutesStatus,
)
from apps.meeting_intelligence.serializers import (
    MeetingActionItemSerializer,
    MeetingActivitySerializer,
    MeetingAgendaItemSerializer,
    MeetingAttendanceSerializer,
    MeetingDecisionSerializer,
    MeetingMetadataSerializer,
    MeetingMinutesSerializer,
)
from apps.notifications.models import Notification
from apps.organizations.models import OrganizationMembership
from apps.tasks.models import Task


def resolve_actor(request, expected_org_id=None):
    user = getattr(request, "user", None)
    if user is not None and getattr(user, "is_authenticated", False):
        qs = OrganizationMembership.objects.filter(employee=user)
        if expected_org_id is not None:
            qs = qs.filter(organization_id=int(expected_org_id))
        return qs.first()
    if not getattr(settings, "TEAMFLOW_DEV_ALLOW_HEADER_IDENTITY", False):
        return None
    raw = request.headers.get("X-TeamFlow-Actor-Id") or request.query_params.get("actor_id") or 1
    try:
        actor_id = int(raw)
    except (TypeError, ValueError):
        return None
    actor = OrganizationMembership.objects.filter(pk=actor_id).first()
    if not actor:
        return None
    if expected_org_id is not None and actor.organization_id != int(expected_org_id):
        return None
    return actor


def is_decision_approver(actor):
    return actor and actor.role in ("organization_admin", "project_manager", "team_lead")


def log_activity(meeting, actor, action, metadata=None):
    MeetingActivity.objects.create(
        meeting=meeting,
        actor=actor,
        action=action,
        metadata=metadata or {},
    )


class MeetingMetadataView(APIView):
    def get(self, request, pk):
        meeting = CalendarEvent.objects.filter(pk=pk).first()
        if not meeting:
            return Response({"message": "Meeting not found."}, status=status.HTTP_404_NOT_FOUND)
        actor = resolve_actor(request, meeting.organization_id)
        if not actor:
            return Response({"message": "Cross-organization access denied."}, status=status.HTTP_403_FORBIDDEN)
        meta, _ = MeetingMetadata.objects.get_or_create(event=meeting)
        return Response(MeetingMetadataSerializer(meta).data)

    def patch(self, request, pk):
        meeting = CalendarEvent.objects.filter(pk=pk).first()
        if not meeting:
            return Response({"message": "Meeting not found."}, status=status.HTTP_404_NOT_FOUND)
        actor = resolve_actor(request, meeting.organization_id)
        if not actor:
            return Response({"message": "Cross-organization access denied."}, status=status.HTTP_403_FORBIDDEN)
        meta, _ = MeetingMetadata.objects.get_or_create(event=meeting)
        serializer = MeetingMetadataSerializer(meta, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        log_activity(meeting, actor, "metadata_updated", {"meeting_type": meta.meeting_type})
        return Response(serializer.data)


class MeetingAgendaListCreateView(APIView):
    def get(self, request, pk):
        meeting = CalendarEvent.objects.filter(pk=pk).first()
        if not meeting:
            return Response({"message": "Meeting not found."}, status=status.HTTP_404_NOT_FOUND)
        if not resolve_actor(request, meeting.organization_id):
            return Response({"message": "Access denied."}, status=status.HTTP_403_FORBIDDEN)
        items = MeetingAgendaItem.objects.filter(meeting=meeting)
        total_minutes = sum(i.duration_minutes for i in items)
        meeting_duration = max(0, int((meeting.end_datetime - meeting.start_datetime).total_seconds() // 60))
        return Response({
            "results": MeetingAgendaItemSerializer(items, many=True).data,
            "total_duration_minutes": total_minutes,
            "meeting_duration_minutes": meeting_duration,
            "exceeds_meeting_duration": total_minutes > meeting_duration if meeting_duration else False,
        })

    def post(self, request, pk):
        meeting = CalendarEvent.objects.filter(pk=pk).first()
        if not meeting:
            return Response({"message": "Meeting not found."}, status=status.HTTP_404_NOT_FOUND)
        actor = resolve_actor(request, meeting.organization_id)
        if not actor:
            return Response({"message": "Access denied."}, status=status.HTTP_403_FORBIDDEN)
        serializer = MeetingAgendaItemSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        next_pos = MeetingAgendaItem.objects.filter(meeting=meeting).count()
        item = serializer.save(meeting=meeting, position=request.data.get("position", next_pos))
        log_activity(meeting, actor, "agenda_added", {"title": item.title})
        return Response(MeetingAgendaItemSerializer(item).data, status=status.HTTP_201_CREATED)


class MeetingAgendaDetailView(APIView):
    def patch(self, request, pk):
        item = MeetingAgendaItem.objects.select_related("meeting").filter(pk=pk).first()
        if not item:
            return Response({"message": "Agenda item not found."}, status=status.HTTP_404_NOT_FOUND)
        actor = resolve_actor(request, item.meeting.organization_id)
        if not actor:
            return Response({"message": "Access denied."}, status=status.HTTP_403_FORBIDDEN)
        serializer = MeetingAgendaItemSerializer(item, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        log_activity(item.meeting, actor, "agenda_updated", {"item_id": item.id})
        return Response(serializer.data)

    def delete(self, request, pk):
        item = MeetingAgendaItem.objects.select_related("meeting").filter(pk=pk).first()
        if not item:
            return Response({"message": "Agenda item not found."}, status=status.HTTP_404_NOT_FOUND)
        actor = resolve_actor(request, item.meeting.organization_id)
        if not actor:
            return Response({"message": "Access denied."}, status=status.HTTP_403_FORBIDDEN)
        meeting = item.meeting
        title = item.title
        item.delete()
        log_activity(meeting, actor, "agenda_deleted", {"title": title})
        return Response(status=status.HTTP_204_NO_CONTENT)


class MeetingMinutesListCreateView(APIView):
    def get(self, request, pk):
        meeting = CalendarEvent.objects.filter(pk=pk).first()
        if not meeting:
            return Response({"message": "Meeting not found."}, status=status.HTTP_404_NOT_FOUND)
        if not resolve_actor(request, meeting.organization_id):
            return Response({"message": "Access denied."}, status=status.HTTP_403_FORBIDDEN)
        rows = MeetingMinutes.objects.filter(meeting=meeting)
        return Response({"results": MeetingMinutesSerializer(rows, many=True).data})

    def post(self, request, pk):
        meeting = CalendarEvent.objects.filter(pk=pk).first()
        if not meeting:
            return Response({"message": "Meeting not found."}, status=status.HTTP_404_NOT_FOUND)
        actor = resolve_actor(request, meeting.organization_id)
        if not actor:
            return Response({"message": "Access denied."}, status=status.HTTP_403_FORBIDDEN)
        serializer = MeetingMinutesSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        minutes = serializer.save(meeting=meeting, created_by=actor)
        log_activity(meeting, actor, "minutes_created", {"minutes_id": minutes.id})
        return Response(MeetingMinutesSerializer(minutes).data, status=status.HTTP_201_CREATED)


class AllMeetingMinutesListView(APIView):
    def get(self, request):
        expected_org_id = None
        raw_org = request.query_params.get("organization")
        if raw_org:
            try:
                expected_org_id = int(raw_org)
            except (TypeError, ValueError):
                return Response({"message": "Invalid organization id."}, status=status.HTTP_400_BAD_REQUEST)
        actor = resolve_actor(request, expected_org_id)
        if not actor:
            return Response({"message": "Access denied."}, status=status.HTTP_403_FORBIDDEN)
        qs = (
            MeetingMinutes.objects.filter(meeting__organization_id=actor.organization_id)
            .select_related("meeting", "created_by", "created_by__employee")
            .order_by("-updated_at", "-id")
        )
        raw_status = request.query_params.get("status")
        if raw_status:
            qs = qs.filter(status=str(raw_status).upper())
        rows = list(qs)
        return Response({"count": len(rows), "results": MeetingMinutesSerializer(rows, many=True).data})


class MeetingMinutesDetailView(APIView):
    def patch(self, request, pk):
        minutes = MeetingMinutes.objects.select_related("meeting").filter(pk=pk).first()
        if not minutes:
            return Response({"message": "Minutes not found."}, status=status.HTTP_404_NOT_FOUND)
        actor = resolve_actor(request, minutes.meeting.organization_id)
        if not actor:
            return Response({"message": "Access denied."}, status=status.HTTP_403_FORBIDDEN)
        serializer = MeetingMinutesSerializer(minutes, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        log_activity(minutes.meeting, actor, "minutes_updated", {"minutes_id": minutes.id})
        return Response(serializer.data)


class MeetingMinutesPublishView(APIView):
    def post(self, request, pk):
        minutes = MeetingMinutes.objects.select_related("meeting").filter(pk=pk).first()
        if not minutes:
            return Response({"message": "Minutes not found."}, status=status.HTTP_404_NOT_FOUND)
        actor = resolve_actor(request, minutes.meeting.organization_id)
        if not actor:
            return Response({"message": "Access denied."}, status=status.HTTP_403_FORBIDDEN)
        minutes.status = MinutesStatus.PUBLISHED
        minutes.published_at = timezone.now()
        minutes.save(update_fields=["status", "published_at", "updated_at"])
        log_activity(minutes.meeting, actor, "minutes_published", {"minutes_id": minutes.id})
        for p in EventParticipant.objects.filter(event=minutes.meeting).select_related("organization_membership"):
            if p.organization_membership_id and p.organization_membership_id != actor.id:
                dedup = f"minutes:{minutes.id}:published:user:{p.organization_membership_id}"
                if not Notification.objects.filter(recipient_id=p.organization_membership_id, dedup_key=dedup).exists():
                    Notification.objects.create(
                        organization=minutes.meeting.organization,
                        recipient_id=p.organization_membership_id,
                        sender=actor,
                        notification_type="MINUTES_PUBLISHED",
                        category="CALENDAR",
                        title=f"Minutes published: {minutes.meeting.title}",
                        message=f"{actor.full_name} published meeting minutes.",
                        related_object_type="meeting",
                        related_object_id=str(minutes.meeting_id),
                        action_url=f"/meetings/{minutes.meeting_id}/minutes",
                        dedup_key=dedup,
                    )
        return Response(MeetingMinutesSerializer(minutes).data)


class DecisionListCreateView(APIView):
    def get(self, request):
        actor = resolve_actor(request)
        if not actor:
            return Response({"message": "Identity not found."}, status=status.HTTP_404_NOT_FOUND)
        qs = MeetingDecision.objects.filter(organization_id=actor.organization_id)
        if request.query_params.get("status"):
            qs = qs.filter(status=request.query_params["status"].upper())
        if request.query_params.get("project"):
            qs = qs.filter(project_id=request.query_params["project"])
        if request.query_params.get("team"):
            qs = qs.filter(team_id=request.query_params["team"])
        if request.query_params.get("search"):
            q = request.query_params["search"]
            qs = qs.filter(Q(title__icontains=q) | Q(description__icontains=q) | Q(reasoning__icontains=q))
        return Response({"count": qs.count(), "results": MeetingDecisionSerializer(qs, many=True).data})

    def post(self, request):
        actor = resolve_actor(request)
        if not actor:
            return Response({"message": "Identity not found."}, status=status.HTTP_404_NOT_FOUND)
        payload = request.data.copy()
        payload["organization"] = actor.organization_id
        serializer = MeetingDecisionSerializer(data=payload)
        serializer.is_valid(raise_exception=True)
        decision = serializer.save(
            created_by=actor,
            history=[{"action": "created", "actor": actor.full_name, "at": timezone.now().isoformat(), "status": "PROPOSED"}],
        )
        if decision.meeting:
            log_activity(decision.meeting, actor, "decision_created", {"decision_id": decision.id, "title": decision.title})
        return Response(MeetingDecisionSerializer(decision).data, status=status.HTTP_201_CREATED)


class DecisionDetailView(APIView):
    def patch(self, request, pk):
        decision = MeetingDecision.objects.filter(pk=pk).first()
        if not decision:
            return Response({"message": "Decision not found."}, status=status.HTTP_404_NOT_FOUND)
        actor = resolve_actor(request, decision.organization_id)
        if not actor:
            return Response({"message": "Cross-organization access denied."}, status=status.HTTP_403_FORBIDDEN)
        if not is_decision_approver(actor) and decision.created_by_id != actor.id and decision.owner_id != actor.id:
            return Response({"message": "Not authorized to modify this decision."}, status=status.HTTP_403_FORBIDDEN)
        serializer = MeetingDecisionSerializer(decision, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()
        return Response(MeetingDecisionSerializer(updated).data)


class DecisionTransitionView(APIView):
    target_status = DecisionStatus.APPROVED

    def post(self, request, pk):
        decision = MeetingDecision.objects.filter(pk=pk).first()
        if not decision:
            return Response({"message": "Decision not found."}, status=status.HTTP_404_NOT_FOUND)
        actor = resolve_actor(request, decision.organization_id)
        if not actor or not is_decision_approver(actor):
            return Response(
                {"message": "Only admins, project managers, or team leads can approve or reject decisions."},
                status=status.HTTP_403_FORBIDDEN,
            )
        decision.status = self.target_status
        decision.decided_at = timezone.now()
        history = list(decision.history or [])
        history.append({"action": self.target_status.lower(), "actor": actor.full_name, "at": timezone.now().isoformat()})
        decision.history = history
        decision.save(update_fields=["status", "decided_at", "history", "updated_at"])
        if decision.meeting:
            log_activity(decision.meeting, actor, f"decision_{self.target_status.lower()}", {"decision_id": decision.id})
        if self.target_status == DecisionStatus.APPROVED and decision.owner_id and decision.owner_id != actor.id:
            dedup = f"decision:{decision.id}:approved:user:{decision.owner_id}"
            if not Notification.objects.filter(recipient_id=decision.owner_id, dedup_key=dedup).exists():
                Notification.objects.create(
                    organization_id=decision.organization_id,
                    recipient_id=decision.owner_id,
                    sender=actor,
                    notification_type="DECISION_APPROVED",
                    category="SYSTEM",
                    title=f"Decision approved: {decision.title}",
                    message=f"{actor.full_name} approved decision \"{decision.title}\".",
                    related_object_type="decision",
                    related_object_id=str(decision.id),
                    action_url="/decisions",
                    dedup_key=dedup,
                )
        return Response(MeetingDecisionSerializer(decision).data)


class MeetingActionItemListCreateView(APIView):
    def get(self, request, pk):
        meeting = CalendarEvent.objects.filter(pk=pk).first()
        if not meeting:
            return Response({"message": "Meeting not found."}, status=status.HTTP_404_NOT_FOUND)
        if not resolve_actor(request, meeting.organization_id):
            return Response({"message": "Access denied."}, status=status.HTTP_403_FORBIDDEN)
        rows = MeetingActionItem.objects.filter(meeting=meeting).select_related("linked_task", "assigned_to")
        return Response({"results": MeetingActionItemSerializer(rows, many=True).data})

    def post(self, request, pk):
        meeting = CalendarEvent.objects.filter(pk=pk).first()
        if not meeting:
            return Response({"message": "Meeting not found."}, status=status.HTTP_404_NOT_FOUND)
        actor = resolve_actor(request, meeting.organization_id)
        if not actor:
            return Response({"message": "Access denied."}, status=status.HTTP_403_FORBIDDEN)
        serializer = MeetingActionItemSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        item = serializer.save(meeting=meeting, created_by=actor)
        log_activity(meeting, actor, "action_item_created", {"title": item.title})
        if item.assigned_to_id and item.assigned_to_id != actor.id:
            dedup = f"action_item:{item.id}:assigned:user:{item.assigned_to_id}"
            if not Notification.objects.filter(recipient_id=item.assigned_to_id, dedup_key=dedup).exists():
                Notification.objects.create(
                    organization=meeting.organization,
                    recipient_id=item.assigned_to_id,
                    sender=actor,
                    notification_type="ACTION_ITEM_ASSIGNED",
                    category="TASK",
                    title=f"Action item assigned: {item.title}",
                    message=f"{actor.full_name} assigned you an action item from \"{meeting.title}\".",
                    related_object_type="meeting",
                    related_object_id=str(meeting.id),
                    action_url=f"/meetings/{meeting.id}/action-items",
                    dedup_key=dedup,
                )
        return Response(MeetingActionItemSerializer(item).data, status=status.HTTP_201_CREATED)


class MeetingActionItemDetailView(APIView):
    def patch(self, request, pk):
        item = (
            MeetingActionItem.objects.select_related("meeting", "linked_task", "assigned_to", "assigned_to__employee")
            .filter(pk=pk)
            .first()
        )
        if not item:
            return Response({"message": "Action item not found."}, status=status.HTTP_404_NOT_FOUND)
        actor = resolve_actor(request, item.meeting.organization_id)
        if not actor:
            return Response({"message": "Access denied."}, status=status.HTTP_403_FORBIDDEN)
        serializer = MeetingActionItemSerializer(item, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()
        log_activity(item.meeting, actor, "action_item_updated", {"action_item_id": item.id})
        return Response(MeetingActionItemSerializer(updated).data)


class MeetingActionItemCreateTaskView(APIView):
    def post(self, request, pk):
        with transaction.atomic():
            item = MeetingActionItem.objects.select_for_update().select_related("meeting", "linked_task").filter(pk=pk).first()
            if not item:
                return Response({"message": "Action item not found."}, status=status.HTTP_404_NOT_FOUND)
            actor = resolve_actor(request, item.meeting.organization_id)
            if not actor:
                return Response({"message": "Access denied."}, status=status.HTTP_403_FORBIDDEN)
            if item.linked_task_id:
                return Response({
                    "action_item": MeetingActionItemSerializer(item).data,
                    "created": False,
                    "message": "Task already created for this action item.",
                })
            project_id = item.project_id or item.meeting.related_project_id
            if not project_id:
                return Response({"message": "Link a project to the action item or meeting before creating a task."}, status=status.HTTP_400_BAD_REQUEST)
            task = Task.objects.create(
                organization=item.meeting.organization,
                project_id=project_id,
                team_id=item.team_id or item.meeting.related_team_id,
                title=item.title,
                description=item.description or f"Created from meeting: {item.meeting.title}",
                assigned_to_id=item.assigned_to_id,
                due_date=item.due_date,
                priority=item.priority.lower(),
                created_by=actor,
            )
            item.linked_task = task
            item.save(update_fields=["linked_task", "updated_at"])
            log_activity(item.meeting, actor, "action_item_task_created", {"action_item_id": item.id, "task_id": task.id})
            return Response({"action_item": MeetingActionItemSerializer(item).data, "created": True}, status=status.HTTP_201_CREATED)


class MeetingAttendanceView(APIView):
    def get(self, request, pk):
        meeting = CalendarEvent.objects.filter(pk=pk).first()
        if not meeting:
            return Response({"message": "Meeting not found."}, status=status.HTTP_404_NOT_FOUND)
        if not resolve_actor(request, meeting.organization_id):
            return Response({"message": "Access denied."}, status=status.HTTP_403_FORBIDDEN)
        participants = EventParticipant.objects.filter(event=meeting).select_related("organization_membership")
        records = []
        for p in participants:
            rec, _ = MeetingAttendanceRecord.objects.get_or_create(
                participant=p,
                defaults={"attendance_status": p.invitation_status if p.invitation_status != "PENDING" else AttendanceStatus.INVITED},
            )
            records.append(rec)
        total = len(records)
        attended = sum(1 for r in records if r.attendance_status == AttendanceStatus.ATTENDED)
        return Response({
            "results": MeetingAttendanceSerializer(records, many=True).data,
            "total_participants": total,
            "attended_count": attended,
            "attendance_percentage": round((attended / total) * 100, 1) if total else 0,
        })

    def patch(self, request, pk):
        meeting = CalendarEvent.objects.filter(pk=pk).first()
        if not meeting:
            return Response({"message": "Meeting not found."}, status=status.HTTP_404_NOT_FOUND)
        actor = resolve_actor(request, meeting.organization_id)
        if not actor:
            return Response({"message": "Access denied."}, status=status.HTTP_403_FORBIDDEN)
        participant_id = request.data.get("participant_id")
        next_status = str(request.data.get("attendance_status", "")).upper()
        if next_status not in AttendanceStatus.values:
            return Response({"message": "Invalid attendance status."}, status=status.HTTP_400_BAD_REQUEST)
        participant = EventParticipant.objects.filter(pk=participant_id, event=meeting).first()
        if not participant:
            return Response({"message": "Participant not found."}, status=status.HTTP_404_NOT_FOUND)
        rec, _ = MeetingAttendanceRecord.objects.get_or_create(participant=participant)
        rec.attendance_status = next_status
        rec.notes = str(request.data.get("notes", ""))[:255]
        rec.recorded_by = actor
        rec.save()
        log_activity(meeting, actor, "attendance_updated", {"participant_id": participant.id, "status": next_status})
        return Response(MeetingAttendanceSerializer(rec).data)


def _safe_csv_cell(value):
    text = "" if value is None else str(value)
    if text and text[0] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + text
    return text


class MeetingAttendanceExportView(APIView):
    def get(self, request, pk):
        meeting = CalendarEvent.objects.filter(pk=pk).first()
        if not meeting:
            return Response({"message": "Meeting not found."}, status=status.HTTP_404_NOT_FOUND)
        if not resolve_actor(request, meeting.organization_id):
            return Response({"message": "Access denied."}, status=status.HTTP_403_FORBIDDEN)
        participants = EventParticipant.objects.filter(event=meeting).select_related(
            "organization_membership", "organization_membership__employee"
        )
        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow(["Meeting ID", "Meeting Title", "Member ID", "Participant", "Invitation Status", "Attendance Status", "Notes", "Recorded At"])
        for p in participants:
            rec, _ = MeetingAttendanceRecord.objects.get_or_create(
                participant=p,
                defaults={"attendance_status": p.invitation_status if p.invitation_status != "PENDING" else AttendanceStatus.INVITED},
            )
            member = p.organization_membership
            writer.writerow([
                _safe_csv_cell(meeting.id),
                _safe_csv_cell(meeting.title),
                _safe_csv_cell(p.organization_membership_id or ""),
                _safe_csv_cell(member.full_name if member else ""),
                _safe_csv_cell(p.invitation_status),
                _safe_csv_cell(rec.attendance_status),
                _safe_csv_cell(rec.notes),
                _safe_csv_cell(rec.recorded_at.isoformat() if rec.recorded_at else ""),
            ])
        response = HttpResponse(buf.getvalue(), content_type="text/csv; charset=utf-8")
        response["Content-Disposition"] = f'attachment; filename="meeting-{int(pk)}-attendance.csv"'
        return response


class MeetingActivityListView(APIView):
    def get(self, request, pk):
        meeting = CalendarEvent.objects.filter(pk=pk).first()
        if not meeting:
            return Response({"message": "Meeting not found."}, status=status.HTTP_404_NOT_FOUND)
        if not resolve_actor(request, meeting.organization_id):
            return Response({"message": "Access denied."}, status=status.HTTP_403_FORBIDDEN)
        rows = MeetingActivity.objects.filter(meeting=meeting)[:100]
        return Response({"results": MeetingActivitySerializer(rows, many=True).data})


class MeetingAnalyticsView(APIView):
    def get(self, request):
        actor = resolve_actor(request)
        if not actor:
            return Response({"message": "Identity not found."}, status=status.HTTP_404_NOT_FOUND)
        events = CalendarEvent.objects.filter(organization_id=actor.organization_id, event_type="MEETING")
        if request.query_params.get("team"):
            events = events.filter(related_team_id=request.query_params["team"])
        if request.query_params.get("project"):
            events = events.filter(related_project_id=request.query_params["project"])
        total = events.count()
        cancelled = events.filter(status="CANCELLED").count()
        event_ids = list(events.values_list("id", flat=True))
        durations = [max(0, (e.end_datetime - e.start_datetime).total_seconds() / 60) for e in events]
        avg_duration = round(sum(durations) / len(durations), 1) if durations else 0
        decisions_count = MeetingDecision.objects.filter(organization_id=actor.organization_id).count()
        action_qs = MeetingActionItem.objects.filter(meeting_id__in=event_ids)
        today = date.today()
        total_actions = action_qs.count()
        completed_actions = action_qs.filter(status=ActionItemStatus.DONE).count()
        overdue_actions = action_qs.filter(due_date__lt=today).exclude(status__in=[ActionItemStatus.DONE, ActionItemStatus.CANCELLED]).count()
        att_qs = MeetingAttendanceRecord.objects.filter(participant__event_id__in=event_ids)
        att_total = att_qs.count()
        att_yes = att_qs.filter(attendance_status=AttendanceStatus.ATTENDED).count()
        by_type = list(
            MeetingMetadata.objects.filter(event_id__in=event_ids)
            .values("meeting_type")
            .annotate(count=Count("id"))
        )
        return Response({
            "total_meetings": total,
            "cancelled_meetings": cancelled,
            "average_duration_minutes": avg_duration,
            "attendance_rate": round((att_yes / att_total) * 100, 1) if att_total else 0,
            "decisions_made": decisions_count,
            "action_items_created": total_actions,
            "action_items_completed": completed_actions,
            "overdue_action_items": overdue_actions,
            "meetings_by_type": by_type,
        })
