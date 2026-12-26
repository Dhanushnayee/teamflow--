from django.core.exceptions import ValidationError
from django.db import models
from django.db.models.functions import Lower
from django.utils import timezone

from apps.organizations.models import Organization, OrganizationMembership
from apps.teams.models import Team


class ProjectStatus(models.TextChoices):
    PLANNING = "planning", "Planning"
    ACTIVE = "active", "Active"
    ON_HOLD = "on_hold", "On Hold"
    COMPLETED = "completed", "Completed"
    CANCELLED = "cancelled", "Cancelled"


class ProjectPriority(models.TextChoices):
    LOW = "low", "Low"
    MEDIUM = "medium", "Medium"
    HIGH = "high", "High"
    CRITICAL = "critical", "Critical"


class ProjectMemberRole(models.TextChoices):
    MANAGER = "project_manager", "Project Manager"
    LEAD = "lead", "Lead"
    CONTRIBUTOR = "contributor", "Contributor"
    VIEWER = "viewer", "Viewer"


class MilestoneStatus(models.TextChoices):
    NOT_STARTED = "not_started", "Not Started"
    IN_PROGRESS = "in_progress", "In Progress"
    COMPLETED = "completed", "Completed"
    DELAYED = "delayed", "Delayed"


class Project(models.Model):
    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="projects",
    )
    team = models.ForeignKey(
        Team,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="projects",
    )
    name = models.CharField(max_length=160)
    project_key = models.CharField(max_length=24, db_index=True)
    description = models.TextField(blank=True, default="")
    logo = models.URLField(max_length=500, blank=True, default="")
    manager = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="managed_projects",
    )
    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True, db_index=True)
    priority = models.CharField(
        max_length=16,
        choices=ProjectPriority.choices,
        default=ProjectPriority.MEDIUM,
        db_index=True,
    )
    status = models.CharField(
        max_length=20,
        choices=ProjectStatus.choices,
        default=ProjectStatus.PLANNING,
        db_index=True,
    )
    budget = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        null=True,
        blank=True,
    )
    archived = models.BooleanField(default=False, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "teamflow_projects"
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(
                Lower("project_key"),
                "organization",
                name="tf_unique_project_key_per_org",
            ),
            models.UniqueConstraint(
                Lower("name"),
                "organization",
                name="tf_unique_project_name_per_org",
            ),
        ]
        indexes = [
            models.Index(
                fields=["organization", "status"],
                name="tf_proj_org_status_idx",
            ),
            models.Index(
                fields=["organization", "priority"],
                name="tf_proj_org_priority_idx",
            ),
            models.Index(
                fields=["organization", "end_date"],
                name="tf_proj_org_deadline_idx",
            ),
            models.Index(
                fields=["team"],
                name="tf_proj_team_idx",
            ),
        ]

    def clean(self):
        errors = {}
        if self.start_date and self.end_date and self.end_date < self.start_date:
            errors["end_date"] = "End date cannot be earlier than start date."
        if self.team_id and self.organization_id:
            if self.team.organization_id != self.organization_id:
                errors["team"] = "Assigned team must belong to the same organization."
        if self.manager_id and self.organization_id:
            if self.manager.organization_id != self.organization_id:
                errors["manager"] = "Project manager must belong to the same organization."
        if self.budget is not None and self.budget < 0:
            errors["budget"] = "Budget cannot be negative."
        if errors:
            raise ValidationError(errors)

    def save(self, *args, **kwargs):
        if self.project_key:
            self.project_key = self.project_key.strip().upper()
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.project_key} - {self.name}"


class ProjectMembership(models.Model):
    project = models.ForeignKey(
        Project,
        on_delete=models.CASCADE,
        related_name="memberships",
    )
    organization_membership = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.CASCADE,
        related_name="project_memberships",
    )
    role = models.CharField(
        max_length=24,
        choices=ProjectMemberRole.choices,
        default=ProjectMemberRole.CONTRIBUTOR,
        db_index=True,
    )
    joined_at = models.DateField(default=timezone.now)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "teamflow_project_memberships"
        ordering = ["-joined_at", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["project", "organization_membership"],
                name="tf_unique_project_member",
            ),
        ]
        indexes = [
            models.Index(
                fields=["project", "role"],
                name="tf_pmem_proj_role_idx",
            ),
            models.Index(
                fields=["organization_membership"],
                name="tf_pmem_org_member_idx",
            ),
        ]

    def clean(self):
        if self.project_id and self.organization_membership_id:
            if self.project.organization_id != self.organization_membership.organization_id:
                raise ValidationError(
                    {
                        "organization_membership": (
                            "Project members must belong to the same organization as the project."
                        )
                    }
                )

    def save(self, *args, **kwargs):
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.organization_membership.employee_code} -> {self.project.project_key}"


class Milestone(models.Model):
    project = models.ForeignKey(
        Project,
        on_delete=models.CASCADE,
        related_name="milestones",
    )
    title = models.CharField(max_length=160)
    description = models.TextField(blank=True, default="")
    due_date = models.DateField(db_index=True)
    status = models.CharField(
        max_length=20,
        choices=MilestoneStatus.choices,
        default=MilestoneStatus.NOT_STARTED,
        db_index=True,
    )
    completed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "teamflow_milestones"
        ordering = ["due_date", "id"]
        indexes = [
            models.Index(
                fields=["project", "status"],
                name="tf_ms_proj_status_idx",
            ),
            models.Index(
                fields=["project", "due_date"],
                name="tf_ms_proj_due_idx",
            ),
        ]

    def save(self, *args, **kwargs):
        if self.status == MilestoneStatus.COMPLETED and not self.completed_at:
            self.completed_at = timezone.now()
        elif self.status != MilestoneStatus.COMPLETED and self.completed_at:
            self.completed_at = None
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.project.project_key}: {self.title}"


class ProjectActivity(models.Model):
    project = models.ForeignKey(
        Project,
        on_delete=models.CASCADE,
        related_name="activities",
    )
    actor = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="project_activities",
    )
    actor_name = models.CharField(max_length=120, default="Alex Rivera")
    action = models.CharField(max_length=80)
    description = models.CharField(max_length=255)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "teamflow_project_activities"
        ordering = ["-created_at"]
        indexes = [
            models.Index(
                fields=["project", "-created_at"],
                name="tf_proj_act_recent_idx",
            ),
        ]

    def __str__(self):
        return f"{self.project.project_key}: {self.action}"
