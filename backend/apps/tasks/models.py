import os
import uuid
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models.functions import Lower

from apps.organizations.models import Organization, OrganizationMembership
from apps.projects.models import Project
from apps.teams.models import Team

ALLOWED_ATTACHMENT_EXTENSIONS = {
    ".pdf",
    ".png",
    ".jpg",
    ".jpeg",
    ".gif",
    ".webp",
    ".txt",
    ".md",
    ".csv",
    ".json",
    ".doc",
    ".docx",
    ".xls",
    ".xlsx",
    ".zip",
}
MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024  # 5 MB


def task_attachment_upload_path(instance, filename):
    ext = os.path.splitext(filename or "")[1].lower()
    if ext not in ALLOWED_ATTACHMENT_EXTENSIONS:
        ext = ".bin"
    return f"tasks/org_{instance.task.organization_id}/task_{instance.task_id}/{uuid.uuid4().hex}{ext}"


class TaskStatus(models.TextChoices):
    BACKLOG = "backlog", "Backlog"
    TODO = "todo", "Todo"
    IN_PROGRESS = "in_progress", "In Progress"
    IN_REVIEW = "in_review", "In Review"
    DONE = "done", "Done"
    CANCELLED = "cancelled", "Cancelled"


class TaskPriority(models.TextChoices):
    LOW = "low", "Low"
    MEDIUM = "medium", "Medium"
    HIGH = "high", "High"
    CRITICAL = "critical", "Critical"


class Task(models.Model):
    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="tasks",
    )
    project = models.ForeignKey(
        Project,
        on_delete=models.CASCADE,
        related_name="tasks",
    )
    team = models.ForeignKey(
        Team,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="tasks",
    )
    title = models.CharField(max_length=200)
    task_key = models.CharField(max_length=32, db_index=True)
    description = models.TextField(blank=True, default="")
    assignee = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="assigned_tasks",
    )
    created_by = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_tasks",
    )
    priority = models.CharField(
        max_length=16,
        choices=TaskPriority.choices,
        default=TaskPriority.MEDIUM,
        db_index=True,
    )
    status = models.CharField(
        max_length=20,
        choices=TaskStatus.choices,
        default=TaskStatus.TODO,
        db_index=True,
    )
    position = models.PositiveIntegerField(default=0, db_index=True)
    start_date = models.DateField(null=True, blank=True)
    due_date = models.DateField(null=True, blank=True, db_index=True)
    estimated_hours = models.DecimalField(
        max_digits=7,
        decimal_places=2,
        null=True,
        blank=True,
    )
    actual_hours = models.DecimalField(
        max_digits=7,
        decimal_places=2,
        null=True,
        blank=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "teamflow_tasks"
        ordering = ["position", "-updated_at"]
        constraints = [
            models.UniqueConstraint(
                Lower("task_key"),
                "organization",
                name="tf_unique_task_key_per_org",
            ),
        ]
        indexes = [
            models.Index(
                fields=["organization", "status", "position"],
                name="tf_task_org_status_pos_idx",
            ),
            models.Index(
                fields=["project", "status"],
                name="tf_task_proj_status_idx",
            ),
            models.Index(
                fields=["organization", "assignee", "status"],
                name="tf_task_assignee_status_idx",
            ),
            models.Index(
                fields=["organization", "priority"],
                name="tf_task_org_priority_idx",
            ),
            models.Index(
                fields=["organization", "due_date"],
                name="tf_task_org_due_idx",
            ),
        ]

    def clean(self):
        errors = {}
        if self.project_id and self.organization_id:
            if self.project.organization_id != self.organization_id:
                errors["project"] = "Project must belong to the same organization."
        if self.team_id and self.organization_id:
            if self.team.organization_id != self.organization_id:
                errors["team"] = "Assigned team must belong to the same organization."
        if self.assignee_id and self.organization_id:
            if self.assignee.organization_id != self.organization_id:
                errors["assignee"] = "Assignee must belong to the same organization."
        if self.created_by_id and self.organization_id:
            if self.created_by.organization_id != self.organization_id:
                errors["created_by"] = "Creator must belong to the same organization."
        if self.start_date and self.due_date and self.due_date < self.start_date:
            errors["due_date"] = "Due date cannot be earlier than start date."
        if self.estimated_hours is not None and self.estimated_hours < 0:
            errors["estimated_hours"] = "Estimated hours cannot be negative."
        if self.actual_hours is not None and self.actual_hours < 0:
            errors["actual_hours"] = "Actual hours cannot be negative."
        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs):
        if self.task_key:
            self.task_key = self.task_key.strip().upper()
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.task_key}: {self.title}"


class TaskTag(models.Model):
    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="task_tags",
    )
    name = models.CharField(max_length=40)
    color = models.CharField(max_length=16, default="#3B82F6")

    class Meta:
        db_table = "teamflow_task_tags"
        ordering = ["name"]
        constraints = [
            models.UniqueConstraint(
                Lower("name"),
                "organization",
                name="tf_unique_task_tag_per_org",
            ),
        ]

    def __str__(self):
        return self.name


class TaskTagAssignment(models.Model):
    task = models.ForeignKey(
        Task,
        on_delete=models.CASCADE,
        related_name="tag_assignments",
    )
    tag = models.ForeignKey(
        TaskTag,
        on_delete=models.CASCADE,
        related_name="task_assignments",
    )

    class Meta:
        db_table = "teamflow_task_tag_assignments"
        constraints = [
            models.UniqueConstraint(
                fields=["task", "tag"],
                name="tf_unique_task_tag_assignment",
            ),
        ]

    def clean(self):
        if self.task_id and self.tag_id:
            if self.task.organization_id != self.tag.organization_id:
                raise ValidationError("Tag must belong to the same organization as the task.")


class TaskComment(models.Model):
    task = models.ForeignKey(
        Task,
        on_delete=models.CASCADE,
        related_name="comments",
    )
    author = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="task_comments",
    )
    content = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "teamflow_task_comments"
        ordering = ["created_at"]
        indexes = [
            models.Index(
                fields=["task", "created_at"],
                name="tf_task_comment_idx",
            ),
        ]


class TaskAttachment(models.Model):
    task = models.ForeignKey(
        Task,
        on_delete=models.CASCADE,
        related_name="attachments",
    )
    uploaded_by = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="uploaded_task_attachments",
    )
    file = models.FileField(upload_to=task_attachment_upload_path)
    original_filename = models.CharField(max_length=255)
    file_size = models.PositiveIntegerField()
    uploaded_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "teamflow_task_attachments"
        ordering = ["-uploaded_at"]
        indexes = [
            models.Index(
                fields=["task", "-uploaded_at"],
                name="tf_task_attach_idx",
            ),
        ]


class TaskActivity(models.Model):
    task = models.ForeignKey(
        Task,
        on_delete=models.CASCADE,
        related_name="activities",
    )
    actor = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="task_activities",
    )
    action = models.CharField(max_length=80)
    description = models.CharField(max_length=255)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "teamflow_task_activities"
        ordering = ["-created_at"]
        indexes = [
            models.Index(
                fields=["task", "-created_at"],
                name="tf_task_act_recent_idx",
            ),
        ]
