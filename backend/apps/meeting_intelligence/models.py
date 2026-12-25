from django.db import models

from apps.calendar_events.models import CalendarEvent, EventParticipant
from apps.files.models import ManagedFile
from apps.organizations.models import Organization, OrganizationMembership
from apps.projects.models import Project
from apps.tasks.models import Task
from apps.teams.models import Team


class MeetingTypeChoices(models.TextChoices):
    TEAM_MEETING = "TEAM_MEETING", "Team Meeting"
    PROJECT_MEETING = "PROJECT_MEETING", "Project Meeting"
    ONE_TO_ONE = "ONE_TO_ONE", "One-to-One Meeting"
    ORGANIZATION_MEETING = "ORGANIZATION_MEETING", "Organization Meeting"
    SPRINT_PLANNING = "SPRINT_PLANNING", "Sprint Planning"
    DAILY_STANDUP = "DAILY_STANDUP", "Daily Standup"
    SPRINT_REVIEW = "SPRINT_REVIEW", "Sprint Review"
    RETROSPECTIVE = "RETROSPECTIVE", "Retrospective"
    CLIENT_MEETING = "CLIENT_MEETING", "Client Meeting"


class MeetingMetadata(models.Model):
    """Extends existing CalendarEvent records with Phase 16 meeting intelligence metadata."""

    event = models.OneToOneField(
        CalendarEvent,
        on_delete=models.CASCADE,
        related_name="meeting_metadata",
    )
    meeting_type = models.CharField(
        max_length=32,
        choices=MeetingTypeChoices.choices,
        default=MeetingTypeChoices.TEAM_MEETING,
        db_index=True,
    )
    organizer = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="organized_meetings",
    )
    attachments = models.ManyToManyField(
        ManagedFile,
        blank=True,
        related_name="linked_meetings",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "teamflow_meeting_metadata"


class AgendaItemStatus(models.TextChoices):
    PENDING = "PENDING", "Pending"
    IN_PROGRESS = "IN_PROGRESS", "In Progress"
    COMPLETED = "COMPLETED", "Completed"
    SKIPPED = "SKIPPED", "Skipped"


class MeetingAgendaItem(models.Model):
    meeting = models.ForeignKey(
        CalendarEvent,
        on_delete=models.CASCADE,
        related_name="agenda_items",
    )
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True, default="")
    presenter = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="presented_agenda_items",
    )
    duration_minutes = models.PositiveIntegerField(default=10)
    position = models.PositiveIntegerField(default=0, db_index=True)
    status = models.CharField(
        max_length=20,
        choices=AgendaItemStatus.choices,
        default=AgendaItemStatus.PENDING,
    )
    notes = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "teamflow_meeting_agenda_items"
        ordering = ["position", "id"]
        indexes = [models.Index(fields=["meeting", "position"])]


class MinutesStatus(models.TextChoices):
    DRAFT = "DRAFT", "Draft"
    PUBLISHED = "PUBLISHED", "Published"


class MeetingMinutes(models.Model):
    meeting = models.ForeignKey(
        CalendarEvent,
        on_delete=models.CASCADE,
        related_name="meeting_minutes_entries",
    )
    summary = models.TextField(blank=True, default="")
    discussion_points = models.TextField(blank=True, default="")
    decisions_summary = models.TextField(blank=True, default="")
    action_items_summary = models.TextField(blank=True, default="")
    risks_and_blockers = models.TextField(blank=True, default="")
    next_steps = models.TextField(blank=True, default="")
    status = models.CharField(
        max_length=16,
        choices=MinutesStatus.choices,
        default=MinutesStatus.DRAFT,
        db_index=True,
    )
    attachments = models.ManyToManyField(
        ManagedFile,
        blank=True,
        related_name="linked_minutes",
    )
    created_by = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="authored_minutes",
    )
    published_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "teamflow_meeting_minutes"
        ordering = ["-updated_at"]


class DecisionStatus(models.TextChoices):
    PROPOSED = "PROPOSED", "Proposed"
    APPROVED = "APPROVED", "Approved"
    REJECTED = "REJECTED", "Rejected"
    SUPERSEDED = "SUPERSEDED", "Superseded"


class MeetingDecision(models.Model):
    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="meeting_decisions",
    )
    meeting = models.ForeignKey(
        CalendarEvent,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="decisions",
    )
    project = models.ForeignKey(
        Project,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="meeting_decisions",
    )
    team = models.ForeignKey(
        Team,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="meeting_decisions",
    )
    title = models.CharField(max_length=220)
    description = models.TextField(blank=True, default="")
    owner = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="owned_decisions",
    )
    reasoning = models.TextField(blank=True, default="")
    status = models.CharField(
        max_length=16,
        choices=DecisionStatus.choices,
        default=DecisionStatus.PROPOSED,
        db_index=True,
    )
    decided_at = models.DateTimeField(null=True, blank=True)
    decision_date = models.DateField(null=True, blank=True)
    linked_tasks = models.ManyToManyField(
        Task,
        blank=True,
        related_name="linked_decisions",
    )
    attachments = models.ManyToManyField(
        ManagedFile,
        blank=True,
        related_name="linked_decisions",
    )
    history = models.JSONField(default=list, blank=True)
    created_by = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_decisions",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "teamflow_meeting_decisions"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["organization", "status"]),
            models.Index(fields=["project", "status"]),
        ]


class ActionItemPriority(models.TextChoices):
    LOW = "LOW", "Low"
    MEDIUM = "MEDIUM", "Medium"
    HIGH = "HIGH", "High"
    URGENT = "URGENT", "Urgent"


class ActionItemStatus(models.TextChoices):
    OPEN = "OPEN", "Open"
    IN_PROGRESS = "IN_PROGRESS", "In Progress"
    DONE = "DONE", "Done"
    CANCELLED = "CANCELLED", "Cancelled"


class MeetingActionItem(models.Model):
    meeting = models.ForeignKey(
        CalendarEvent,
        on_delete=models.CASCADE,
        related_name="action_items",
    )
    title = models.CharField(max_length=220)
    description = models.TextField(blank=True, default="")
    assigned_to = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="meeting_action_items",
    )
    project = models.ForeignKey(
        Project,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="meeting_action_items",
    )
    team = models.ForeignKey(
        Team,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="meeting_action_items",
    )
    linked_task = models.OneToOneField(
        Task,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="source_action_item",
    )
    due_date = models.DateField(null=True, blank=True)
    priority = models.CharField(
        max_length=16,
        choices=ActionItemPriority.choices,
        default=ActionItemPriority.MEDIUM,
    )
    status = models.CharField(
        max_length=16,
        choices=ActionItemStatus.choices,
        default=ActionItemStatus.OPEN,
        db_index=True,
    )
    created_by = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_action_items",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "teamflow_meeting_action_items"
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["meeting", "status"])]


class AttendanceStatus(models.TextChoices):
    INVITED = "INVITED", "Invited"
    ACCEPTED = "ACCEPTED", "Accepted"
    DECLINED = "DECLINED", "Declined"
    TENTATIVE = "TENTATIVE", "Tentative"
    ATTENDED = "ATTENDED", "Attended"
    ABSENT = "ABSENT", "Absent"


class MeetingAttendanceRecord(models.Model):
    participant = models.OneToOneField(
        EventParticipant,
        on_delete=models.CASCADE,
        related_name="attendance_record",
    )
    attendance_status = models.CharField(
        max_length=16,
        choices=AttendanceStatus.choices,
        default=AttendanceStatus.INVITED,
        db_index=True,
    )
    notes = models.CharField(max_length=255, blank=True, default="")
    recorded_by = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="recorded_attendances",
    )
    recorded_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "teamflow_meeting_attendance"


class MeetingActivity(models.Model):
    meeting = models.ForeignKey(
        CalendarEvent,
        on_delete=models.CASCADE,
        related_name="intelligence_activities",
    )
    actor = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="meeting_activities",
    )
    action = models.CharField(max_length=64, db_index=True)
    metadata = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "teamflow_meeting_activities"
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["meeting", "-created_at"])]
