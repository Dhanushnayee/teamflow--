from rest_framework import serializers

from apps.chat.serializers import MemberSummarySerializer

from .models import (
    CalendarEvent,
    EventParticipant,
    EventRecurrenceRule,
    EventReminder,
    EventStatus,
    EventType,
    EventVisibility,
    RecurrenceFrequency,
    ReminderType,
)


class EventRecurrenceRuleSerializer(serializers.ModelSerializer):
    class Meta:
        model = EventRecurrenceRule
        fields = (
            "id",
            "frequency",
            "interval",
            "weekdays",
            "end_date",
            "occurrence_limit",
            "excluded_dates",
        )


class EventParticipantSerializer(serializers.ModelSerializer):
    member = MemberSummarySerializer(source="organization_membership", read_only=True)

    class Meta:
        model = EventParticipant
        fields = (
            "id",
            "event",
            "organization_membership",
            "member",
            "invitation_status",
            "response_at",
            "is_organizer",
            "created_at",
        )
        read_only_fields = ("id", "event", "response_at", "created_at")


class EventReminderSerializer(serializers.ModelSerializer):
    event_title = serializers.CharField(source="event.title", read_only=True)

    class Meta:
        model = EventReminder
        fields = (
            "id",
            "event",
            "event_title",
            "organization_membership",
            "reminder_type",
            "remind_at",
            "is_sent",
            "sent_at",
            "created_at",
        )
        read_only_fields = ("id", "is_sent", "sent_at", "created_at", "organization_membership")


class CalendarEventSerializer(serializers.ModelSerializer):
    participants = EventParticipantSerializer(many=True, read_only=True)
    reminders = EventReminderSerializer(many=True, read_only=True)
    recurrence_rule = EventRecurrenceRuleSerializer(read_only=True)
    created_by_detail = MemberSummarySerializer(source="created_by", read_only=True)
    related_project_detail = serializers.SerializerMethodField()
    related_team_detail = serializers.SerializerMethodField()
    participant_counts = serializers.SerializerMethodField()

    class Meta:
        model = CalendarEvent
        fields = (
            "id",
            "organization",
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
            "created_by",
            "created_by_detail",
            "visibility",
            "status",
            "related_project",
            "related_project_detail",
            "related_team",
            "related_team_detail",
            "recurrence_rule",
            "series_parent",
            "original_occurrence_date",
            "participants",
            "participant_counts",
            "reminders",
            "created_at",
            "updated_at",
        )

    def get_related_project_detail(self, obj):
        if not obj.related_project_id:
            return None
        return {
            "id": obj.related_project_id,
            "name": obj.related_project.name,
            "project_key": obj.related_project.project_key,
        }

    def get_related_team_detail(self, obj):
        if not obj.related_team_id:
            return None
        return {
            "id": obj.related_team_id,
            "name": obj.related_team.name,
            "department": obj.related_team.department,
        }

    def get_participant_counts(self, obj):
        parts = list(obj.participants.all())
        return {
            "total": len(parts),
            "accepted": sum(1 for p in parts if p.invitation_status == "ACCEPTED"),
            "declined": sum(1 for p in parts if p.invitation_status == "DECLINED"),
            "tentative": sum(1 for p in parts if p.invitation_status == "TENTATIVE"),
            "pending": sum(1 for p in parts if p.invitation_status == "PENDING"),
        }


class RecurrenceInputSerializer(serializers.Serializer):
    frequency = serializers.ChoiceField(choices=RecurrenceFrequency.choices, default=RecurrenceFrequency.NONE)
    interval = serializers.IntegerField(min_value=1, required=False, default=1)
    weekdays = serializers.ListField(child=serializers.IntegerField(min_value=0, max_value=6), required=False, default=list)
    end_date = serializers.DateField(required=False, allow_null=True)
    occurrence_limit = serializers.IntegerField(min_value=1, max_value=365, required=False, allow_null=True)


class CalendarEventWriteSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=200)
    description = serializers.CharField(required=False, allow_blank=True, default="")
    agenda = serializers.CharField(required=False, allow_blank=True, default="")
    event_type = serializers.ChoiceField(choices=EventType.choices, default=EventType.PERSONAL)
    start_datetime = serializers.DateTimeField()
    end_datetime = serializers.DateTimeField()
    all_day = serializers.BooleanField(required=False, default=False)
    timezone = serializers.CharField(max_length=64, required=False, default="UTC")
    location = serializers.CharField(max_length=255, required=False, allow_blank=True, default="")
    meeting_link = serializers.URLField(max_length=500, required=False, allow_blank=True, default="")
    visibility = serializers.ChoiceField(choices=EventVisibility.choices, required=False, default=EventVisibility.PERSONAL)
    status = serializers.ChoiceField(choices=EventStatus.choices, required=False, default=EventStatus.SCHEDULED)
    related_project = serializers.IntegerField(required=False, allow_null=True)
    related_team = serializers.IntegerField(required=False, allow_null=True)
    participant_ids = serializers.ListField(child=serializers.IntegerField(min_value=1), required=False, default=list)
    invite_team_id = serializers.IntegerField(required=False, allow_null=True)
    recurrence = RecurrenceInputSerializer(required=False, allow_null=True)
    reminder_type = serializers.ChoiceField(choices=ReminderType.choices, required=False, allow_null=True)
    custom_remind_at = serializers.DateTimeField(required=False, allow_null=True)

    def validate(self, attrs):
        if attrs["end_datetime"] <= attrs["start_datetime"]:
            raise serializers.ValidationError({"end_datetime": "End date/time must be later than start date/time."})
        return attrs
