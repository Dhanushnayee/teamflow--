from urllib.parse import urlparse

from django.core.exceptions import ValidationError
from django.db import models
from django.utils import timezone

from apps.organizations.models import Organization, OrganizationMembership
from apps.projects.models import Project
from apps.teams.models import Team


def validate_safe_meeting_url(value):
    trimmed = (value or "").strip()
    if not trimmed:
        return
    parsed = urlparse(trimmed)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise ValidationError("Meeting URL must be a valid http:// or https:// address.")


class EventType(models.TextChoices):
    MEETING = "MEETING", "Meeting"
    DEADLINE = "DEADLINE", "Deadline"
    MILESTONE = "MILESTONE", "Milestone"
    PERSONAL = "PERSONAL", "Personal"
    TEAM_EVENT = "TEAM_EVENT", "Team Event"
    COMPANY_EVENT = "COMPANY_EVENT", "Company Event"
    HOLIDAY = "HOLIDAY", "Holiday"
    OTHER = "OTHER", "Other"


class EventStatus(models.TextChoices):
    SCHEDULED = "SCHEDULED", "Scheduled"
    IN_PROGRESS = "IN_PROGRESS", "In Progress"
    COMPLETED = "COMPLETED", "Completed"
    CANCELLED = "CANCELLED", "Cancelled"


class EventVisibility(models.TextChoices):
    PERSONAL = "PERSONAL", "Personal"
    TEAM = "TEAM", "Team"
    PROJECT = "PROJECT", "Project"
    ORGANIZATION = "ORGANIZATION", "Organization"


class InvitationStatus(models.TextChoices):
    PENDING = "PENDING", "Pending"
    ACCEPTED = "ACCEPTED", "Accepted"
    DECLINED = "DECLINED", "Declined"
    TENTATIVE = "TENTATIVE", "Tentative"


class RecurrenceFrequency(models.TextChoices):
    NONE = "NONE", "Does not repeat"
    DAILY = "DAILY", "Daily"
    WEEKLY = "WEEKLY", "Weekly"
    MONTHLY = "MONTHLY", "Monthly"
    YEARLY = "YEARLY", "Yearly"
    CUSTOM = "CUSTOM", "Custom"


class ReminderType(models.TextChoices):
    AT_TIME = "AT_TIME", "At event time"
    MINUTES_5 = "5_MIN", "5 minutes before"
    MINUTES_15 = "15_MIN", "15 minutes before"
    MINUTES_30 = "30_MIN", "30 minutes before"
    HOUR_1 = "1_HOUR", "1 hour before"
    DAY_1 = "1_DAY", "1 day before"
    CUSTOM = "CUSTOM", "Custom"


class EventRecurrenceRule(models.Model):
    frequency = models.CharField(
        max_length=16,
        choices=RecurrenceFrequency.choices,
        default=RecurrenceFrequency.NONE,
    )
    interval = models.PositiveIntegerField(default=1)
    weekdays = models.JSONField(
        default=list,
        blank=True,
        help_text="List of weekday integers (0=Mon .. 6=Sun) for weekly/custom recurrence.",
    )
    end_date = models.DateField(null=True, blank=True)
    occurrence_limit = models.PositiveIntegerField(null=True, blank=True)
    excluded_dates = models.JSONField(
        default=list,
        blank=True,
        help_text="ISO date strings skipped when generating occurrences.",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "teamflow_event_recurrence_rules"

    def clean(self):
        if self.interval < 1:
            raise ValidationError({"interval": "Recurrence interval must be at least 1."})
        if self.occurrence_limit is not None and self.occurrence_limit < 1:
            raise ValidationError({"occurrence_limit": "Occurrence limit must be at least 1."})
        if self.weekdays:
            for d in self.weekdays:
                if not isinstance(d, int) or d < 0 or d > 6:
                    raise ValidationError({"weekdays": "Weekdays must be integers from 0 (Mon) to 6 (Sun)."})

    def save(self, *args, **kwargs):
        self.full_clean()
        super().save(*args, **kwargs)


class CalendarEvent(models.Model):
    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="calendar_events",
    )
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True, default="")
    agenda = models.TextField(blank=True, default="")
    event_type = models.CharField(
        max_length=24,
        choices=EventType.choices,
        default=EventType.PERSONAL,
        db_index=True,
    )
    start_datetime = models.DateTimeField(db_index=True)
    end_datetime = models.DateTimeField(db_index=True)
    all_day = models.BooleanField(default=False)
    timezone = models.CharField(max_length=64, default="UTC")
    location = models.CharField(max_length=255, blank=True, default="")
    meeting_link = models.URLField(
        max_length=500,
        blank=True,
        default="",
        validators=[validate_safe_meeting_url],
    )
    created_by = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_calendar_events",
    )
    visibility = models.CharField(
        max_length=20,
        choices=EventVisibility.choices,
        default=EventVisibility.PERSONAL,
        db_index=True,
    )
    status = models.CharField(
        max_length=20,
        choices=EventStatus.choices,
        default=EventStatus.SCHEDULED,
        db_index=True,
    )
    related_project = models.ForeignKey(
        Project,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="calendar_events",
    )
    related_team = models.ForeignKey(
        Team,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="calendar_events",
    )
    recurrence_rule = models.OneToOneField(
        EventRecurrenceRule,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="event",
    )
    series_parent = models.ForeignKey(
        "self",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="exceptions",
    )
    original_occurrence_date = models.DateField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "teamflow_calendar_events"
        ordering = ["start_datetime", "id"]
        indexes = [
            models.Index(
                fields=["organization", "start_datetime", "end_datetime"],
                name="tf_cal_org_range_idx",
            ),
            models.Index(
                fields=["organization", "event_type", "status"],
                name="tf_cal_org_type_st_idx",
            ),
            models.Index(fields=["related_team", "start_datetime"], name="tf_cal_team_idx"),
            models.Index(fields=["related_project", "start_datetime"], name="tf_cal_proj_idx"),
            models.Index(fields=["visibility"], name="tf_cal_vis_idx"),
        ]

    def clean(self):
        errors = {}
        if self.start_datetime and self.end_datetime and self.end_datetime <= self.start_datetime:
            errors["end_datetime"] = "End date/time must be later than start date/time."
        if self.meeting_link:
            try:
                validate_safe_meeting_url(self.meeting_link)
            except ValidationError as exc:
                errors["meeting_link"] = exc.message
        if self.created_by_id and self.organization_id:
            if self.created_by.organization_id != self.organization_id:
                errors["created_by"] = "Creator must belong to the same organization."
        if self.related_project_id and self.organization_id:
            if self.related_project.organization_id != self.organization_id:
                errors["related_project"] = "Project must belong to the same organization."
        if self.related_team_id and self.organization_id:
            if self.related_team.organization_id != self.organization_id:
                errors["related_team"] = "Team must belong to the same organization."
        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs):
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.title} ({self.event_type})"


class EventParticipant(models.Model):
    event = models.ForeignKey(
        CalendarEvent,
        on_delete=models.CASCADE,
        related_name="participants",
    )
    organization_membership = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.CASCADE,
        related_name="event_participations",
    )
    invitation_status = models.CharField(
        max_length=16,
        choices=InvitationStatus.choices,
        default=InvitationStatus.PENDING,
        db_index=True,
    )
    response_at = models.DateTimeField(null=True, blank=True)
    is_organizer = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "teamflow_event_participants"
        ordering = ["-is_organizer", "created_at", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["event", "organization_membership"],
                name="tf_unique_event_participant",
            ),
        ]
        indexes = [
            models.Index(
                fields=["organization_membership", "invitation_status"],
                name="tf_evpart_mem_st_idx",
            ),
        ]

    def clean(self):
        if self.event_id and self.organization_membership_id:
            if self.event.organization_id != self.organization_membership.organization_id:
                raise ValidationError(
                    {
                        "organization_membership": (
                            "Participant must belong to the same organization as the event."
                        )
                    }
                )

    def save(self, *args, **kwargs):
        self.full_clean()
        super().save(*args, **kwargs)


class EventReminder(models.Model):
    event = models.ForeignKey(
        CalendarEvent,
        on_delete=models.CASCADE,
        related_name="reminders",
    )
    organization_membership = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.CASCADE,
        related_name="event_reminders",
    )
    reminder_type = models.CharField(
        max_length=16,
        choices=ReminderType.choices,
        default=ReminderType.MINUTES_15,
    )
    remind_at = models.DateTimeField(db_index=True)
    is_sent = models.BooleanField(default=False, db_index=True)
    sent_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "teamflow_event_reminders"
        ordering = ["remind_at", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["event", "organization_membership", "remind_at"],
                name="tf_unique_event_member_reminder",
            ),
        ]
        indexes = [
            models.Index(fields=["is_sent", "remind_at"], name="tf_evrem_due_idx"),
        ]

    def clean(self):
        if self.event_id and self.organization_membership_id:
            if self.event.organization_id != self.organization_membership.organization_id:
                raise ValidationError(
                    {
                        "organization_membership": (
                            "Reminder recipient must belong to the event organization."
                        )
                    }
                )

    def save(self, *args, **kwargs):
        self.full_clean()
        super().save(*args, **kwargs)
