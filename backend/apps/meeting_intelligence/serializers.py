from rest_framework import serializers

from apps.meeting_intelligence.models import (
    MeetingActionItem,
    MeetingActivity,
    MeetingAgendaItem,
    MeetingAttendanceRecord,
    MeetingDecision,
    MeetingMetadata,
    MeetingMinutes,
)
from apps.meeting_intelligence.sanitizers import sanitize_rich_text


class MeetingMetadataSerializer(serializers.ModelSerializer):
    organizer_name = serializers.CharField(source="organizer.full_name", read_only=True, default=None)

    class Meta:
        model = MeetingMetadata
        fields = ["id", "event", "meeting_type", "organizer", "organizer_name", "attachments", "updated_at"]


class MeetingAgendaItemSerializer(serializers.ModelSerializer):
    presenter_name = serializers.CharField(source="presenter.full_name", read_only=True, default=None)

    class Meta:
        model = MeetingAgendaItem
        fields = [
            "id",
            "meeting",
            "title",
            "description",
            "presenter",
            "presenter_name",
            "duration_minutes",
            "position",
            "status",
            "notes",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "meeting", "created_at", "updated_at"]

    def validate_title(self, value):
        return sanitize_rich_text(value, 200)

    def validate_description(self, value):
        return sanitize_rich_text(value, 4000)

    def validate_notes(self, value):
        return sanitize_rich_text(value, 4000)

    def validate_duration_minutes(self, value):
        if value < 1 or value > 480:
            raise serializers.ValidationError("Duration must be between 1 and 480 minutes.")
        return value


class MeetingMinutesSerializer(serializers.ModelSerializer):
    created_by_name = serializers.CharField(source="created_by.full_name", read_only=True, default=None)
    meeting_title = serializers.CharField(source="meeting.title", read_only=True, default=None)

    class Meta:
        model = MeetingMinutes
        fields = [
            "id",
            "meeting",
            "meeting_title",
            "summary",
            "discussion_points",
            "decisions_summary",
            "action_items_summary",
            "risks_and_blockers",
            "next_steps",
            "status",
            "attachments",
            "created_by",
            "created_by_name",
            "published_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "meeting", "created_by", "published_at", "created_at", "updated_at"]

    def validate(self, attrs):
        for field in (
            "summary",
            "discussion_points",
            "decisions_summary",
            "action_items_summary",
            "risks_and_blockers",
            "next_steps",
        ):
            if field in attrs:
                attrs[field] = sanitize_rich_text(attrs[field])
        return attrs


class MeetingDecisionSerializer(serializers.ModelSerializer):
    owner_name = serializers.CharField(source="owner.full_name", read_only=True, default=None)
    meeting_title = serializers.CharField(source="meeting.title", read_only=True, default=None)
    project_name = serializers.CharField(source="project.name", read_only=True, default=None)
    team_name = serializers.CharField(source="team.name", read_only=True, default=None)

    class Meta:
        model = MeetingDecision
        fields = [
            "id",
            "organization",
            "meeting",
            "meeting_title",
            "project",
            "project_name",
            "team",
            "team_name",
            "title",
            "description",
            "owner",
            "owner_name",
            "reasoning",
            "status",
            "decided_at",
            "decision_date",
            "linked_tasks",
            "attachments",
            "history",
            "created_by",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "decided_at", "history", "created_by", "created_at", "updated_at"]

    def validate(self, attrs):
        for field in ("title", "description", "reasoning"):
            if field in attrs:
                attrs[field] = sanitize_rich_text(attrs[field])
        return attrs


class MeetingActionItemSerializer(serializers.ModelSerializer):
    assigned_to_name = serializers.CharField(source="assigned_to.full_name", read_only=True, default=None)
    linked_task_key = serializers.CharField(source="linked_task.task_key", read_only=True, default=None)
    linked_task_status = serializers.CharField(source="linked_task.status", read_only=True, default=None)

    class Meta:
        model = MeetingActionItem
        fields = [
            "id",
            "meeting",
            "title",
            "description",
            "assigned_to",
            "assigned_to_name",
            "project",
            "team",
            "linked_task",
            "linked_task_key",
            "linked_task_status",
            "due_date",
            "priority",
            "status",
            "created_by",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "meeting", "linked_task", "created_by", "created_at", "updated_at"]


class MeetingAttendanceSerializer(serializers.ModelSerializer):
    member_id = serializers.IntegerField(source="participant.organization_membership_id", read_only=True)
    full_name = serializers.CharField(source="participant.organization_membership.full_name", read_only=True)
    invitation_status = serializers.CharField(source="participant.invitation_status", read_only=True)

    class Meta:
        model = MeetingAttendanceRecord
        fields = [
            "id",
            "participant",
            "member_id",
            "full_name",
            "invitation_status",
            "attendance_status",
            "notes",
            "recorded_at",
        ]
        read_only_fields = ["id", "participant", "recorded_at"]


class MeetingActivitySerializer(serializers.ModelSerializer):
    actor_name = serializers.CharField(source="actor.full_name", read_only=True, default="System")

    class Meta:
        model = MeetingActivity
        fields = ["id", "meeting", "actor", "actor_name", "action", "metadata", "created_at"]
