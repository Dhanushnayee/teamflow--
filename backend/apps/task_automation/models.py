from django.core.exceptions import ValidationError
from django.db import models
from django.db.models.functions import Lower

from apps.organizations.models import Organization, OrganizationMembership
from apps.tasks.models import Task, TaskPriority


class DependencyType(models.TextChoices):
    FINISH_TO_START = "finish_to_start", "Finish to Start"
    START_TO_START = "start_to_start", "Start to Start"
    FINISH_TO_FINISH = "finish_to_finish", "Finish to Finish"
    START_TO_FINISH = "start_to_finish", "Start to Finish"


class RecurrenceFrequency(models.TextChoices):
    DAILY = "daily", "Daily"
    WEEKLY = "weekly", "Weekly"
    MONTHLY = "monthly", "Monthly"
    YEARLY = "yearly", "Yearly"
    CUSTOM = "custom", "Custom Interval (Days)"


class RecurrenceStatus(models.TextChoices):
    ACTIVE = "active", "Active"
    PAUSED = "paused", "Paused"
    CANCELLED = "cancelled", "Cancelled"


class WorkflowCategory(models.TextChoices):
    BACKLOG = "backlog", "Backlog"
    TODO = "todo", "Todo"
    IN_PROGRESS = "in_progress", "In Progress"
    REVIEW = "review", "In Review"
    DONE = "done", "Done"
    CANCELLED = "cancelled", "Cancelled"


class AssigneeRule(models.TextChoices):
    NONE = "none", "Unassigned"
    CREATOR = "creator", "Task Creator"
    PROJECT_MANAGER = "project_manager", "Project Manager"


class AutomationTrigger(models.TextChoices):
    STATUS_CHANGED = "status_changed", "Task Status Changed"
    TASK_ASSIGNED = "task_assigned", "Task Assigned"
    DUE_APPROACHING = "due_approaching", "Due Date Approaching"
    TASK_OVERDUE = "task_overdue", "Task Became Overdue"
    PRIORITY_CHANGED = "priority_changed", "Priority Changed"


class ExecutionStatus(models.TextChoices):
    EXECUTED = "executed", "Executed"
    SKIPPED = "skipped", "Skipped"
    FAILED = "failed", "Failed"


class TaskHierarchy(models.Model):
    """Real parent-child relationship extending existing Task without breaking Phase 7 tables."""

    task = models.OneToOneField(
        Task,
        on_delete=models.CASCADE,
        related_name="hierarchy",
    )
    parent = models.ForeignKey(
        Task,
        on_delete=models.CASCADE,
        related_name="subtask_links",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "teamflow_task_hierarchy"
        indexes = [
            models.Index(fields=["parent"], name="tf_task_hier_parent_idx"),
        ]

    def clean(self):
        if self.task_id and self.parent_id:
            if self.task_id == self.parent_id:
                raise ValidationError({"parent": "A task cannot be its own parent."})
            if self.task.organization_id != self.parent.organization_id:
                raise ValidationError({"parent": "Parent task must belong to the same organization."})
            if self.task.project_id != self.parent.project_id:
                raise ValidationError({"parent": "Parent task must belong to the same project."})
            # Cycle check
            visited = {self.task_id}
            current = self.parent_id
            while current:
                if current in visited:
                    raise ValidationError({"parent": "Circular parent-child relationship detected."})
                visited.add(current)
                link = TaskHierarchy.objects.filter(task_id=current).values_list("parent_id", flat=True).first()
                current = link

    def save(self, *args, **kwargs):
        self.full_clean()
        super().save(*args, **kwargs)


class TaskChecklistItem(models.Model):
    task = models.ForeignKey(
        Task,
        on_delete=models.CASCADE,
        related_name="checklist_items",
    )
    title = models.CharField(max_length=240)
    is_completed = models.BooleanField(default=False)
    position = models.PositiveIntegerField(default=0)
    completed_by = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="completed_checklists",
    )
    completed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "teamflow_task_checklist_items"
        ordering = ["position", "id"]
        indexes = [
            models.Index(fields=["task", "position"], name="tf_task_chk_pos_idx"),
        ]


class TaskDependency(models.Model):
    """Task depends_on must precede/coordinate with task according to dependency_type."""

    task = models.ForeignKey(
        Task,
        on_delete=models.CASCADE,
        related_name="dependencies",
    )
    depends_on = models.ForeignKey(
        Task,
        on_delete=models.CASCADE,
        related_name="dependents",
    )
    dependency_type = models.CharField(
        max_length=24,
        choices=DependencyType.choices,
        default=DependencyType.FINISH_TO_START,
    )
    created_by = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_dependencies",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "teamflow_task_dependencies"
        constraints = [
            models.UniqueConstraint(
                fields=["task", "depends_on", "dependency_type"],
                name="tf_unique_task_dependency",
            ),
        ]
        indexes = [
            models.Index(fields=["task"], name="tf_task_dep_task_idx"),
            models.Index(fields=["depends_on"], name="tf_task_dep_target_idx"),
        ]

    def clean(self):
        if self.task_id and self.depends_on_id:
            if self.task_id == self.depends_on_id:
                raise ValidationError({"depends_on": "A task cannot depend on itself."})
            if self.task.organization_id != self.depends_on.organization_id:
                raise ValidationError({"depends_on": "Dependent task must belong to the same organization."})
            if self.task.project_id != self.depends_on.project_id:
                raise ValidationError({"depends_on": "Dependent task must belong to the same project."})

    def save(self, *args, **kwargs):
        self.full_clean()
        super().save(*args, **kwargs)


class TaskRecurrence(models.Model):
    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="task_recurrences",
    )
    template_task = models.ForeignKey(
        Task,
        on_delete=models.CASCADE,
        related_name="recurrence_rules",
    )
    frequency = models.CharField(
        max_length=16,
        choices=RecurrenceFrequency.choices,
        default=RecurrenceFrequency.WEEKLY,
    )
    interval = models.PositiveIntegerField(default=1)
    weekdays = models.JSONField(default=list, blank=True)  # e.g. ["mon", "wed", "fri"]
    monthly_day = models.PositiveSmallIntegerField(null=True, blank=True)
    timezone = models.CharField(max_length=64, default="UTC")
    start_date = models.DateField()
    end_date = models.DateField(null=True, blank=True)
    never_ends = models.BooleanField(default=False)
    status = models.CharField(
        max_length=16,
        choices=RecurrenceStatus.choices,
        default=RecurrenceStatus.ACTIVE,
        db_index=True,
    )
    next_run_date = models.DateField(null=True, blank=True, db_index=True)
    last_generated_for_date = models.DateField(null=True, blank=True)
    created_by = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_recurrences",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "teamflow_task_recurrences"
        ordering = ["-updated_at"]
        indexes = [
            models.Index(fields=["status", "next_run_date"], name="tf_rec_status_next_idx"),
            models.Index(fields=["organization", "status"], name="tf_rec_org_status_idx"),
        ]

    def clean(self):
        if self.interval < 1:
            raise ValidationError({"interval": "Repeat interval must be at least 1."})
        if self.end_date and self.start_date and self.end_date < self.start_date:
            raise ValidationError({"end_date": "End date cannot precede start date."})
        if self.monthly_day is not None and not (1 <= self.monthly_day <= 31):
            raise ValidationError({"monthly_day": "Monthly day must be between 1 and 31."})
        if self.template_task_id and self.organization_id:
            if self.template_task.organization_id != self.organization_id:
                raise ValidationError({"template_task": "Template task must belong to the same organization."})


class TaskRecurrenceLog(models.Model):
    """Idempotency ledger preventing duplicate recurring task creation on retries."""

    recurrence = models.ForeignKey(
        TaskRecurrence,
        on_delete=models.CASCADE,
        related_name="generation_logs",
    )
    scheduled_date = models.DateField()
    generated_task = models.ForeignKey(
        Task,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="generated_from_recurrence",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "teamflow_task_recurrence_logs"
        constraints = [
            models.UniqueConstraint(
                fields=["recurrence", "scheduled_date"],
                name="tf_unique_recurrence_generation",
            ),
        ]


class TaskWorkflow(models.Model):
    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="task_workflows",
    )
    name = models.CharField(max_length=120)
    description = models.CharField(max_length=255, blank=True, default="")
    is_default = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "teamflow_task_workflows"
        ordering = ["-is_default", "name"]
        constraints = [
            models.UniqueConstraint(
                Lower("name"),
                "organization",
                name="tf_unique_workflow_name_per_org",
            ),
        ]


class TaskWorkflowStatus(models.Model):
    workflow = models.ForeignKey(
        TaskWorkflow,
        on_delete=models.CASCADE,
        related_name="statuses",
    )
    slug = models.CharField(max_length=40)
    label = models.CharField(max_length=60)
    color = models.CharField(max_length=16, default="#64748B")
    category = models.CharField(
        max_length=20,
        choices=WorkflowCategory.choices,
        default=WorkflowCategory.TODO,
    )
    position = models.PositiveIntegerField(default=0)
    is_terminal = models.BooleanField(default=False)
    is_default = models.BooleanField(default=False)
    allowed_transitions = models.JSONField(default=list, blank=True)  # list of allowed target slugs

    class Meta:
        db_table = "teamflow_task_workflow_statuses"
        ordering = ["position", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["workflow", "slug"],
                name="tf_unique_workflow_status_slug",
            ),
        ]


class TaskTemplate(models.Model):
    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="task_templates",
    )
    name = models.CharField(max_length=140)
    description = models.TextField(blank=True, default="")
    default_priority = models.CharField(
        max_length=16,
        choices=TaskPriority.choices,
        default=TaskPriority.MEDIUM,
    )
    default_status = models.CharField(max_length=40, default="todo")
    estimated_hours = models.DecimalField(
        max_digits=7,
        decimal_places=2,
        null=True,
        blank=True,
    )
    default_labels = models.JSONField(default=list, blank=True)
    checklist_items = models.JSONField(default=list, blank=True)
    subtasks = models.JSONField(default=list, blank=True)
    default_assignee_rule = models.CharField(
        max_length=24,
        choices=AssigneeRule.choices,
        default=AssigneeRule.NONE,
    )
    created_by = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_task_templates",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "teamflow_task_templates"
        ordering = ["name"]
        constraints = [
            models.UniqueConstraint(
                Lower("name"),
                "organization",
                name="tf_unique_task_template_per_org",
            ),
        ]


class AutomationRule(models.Model):
    """Safe declarative automation rule — never executes arbitrary user code."""

    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="automation_rules",
    )
    name = models.CharField(max_length=140)
    description = models.CharField(max_length=255, blank=True, default="")
    trigger = models.CharField(
        max_length=32,
        choices=AutomationTrigger.choices,
        db_index=True,
    )
    conditions = models.JSONField(default=list, blank=True)
    actions = models.JSONField(default=list, blank=True)
    is_enabled = models.BooleanField(default=True, db_index=True)
    created_by = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_automation_rules",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "teamflow_automation_rules"
        ordering = ["name"]
        indexes = [
            models.Index(fields=["organization", "trigger", "is_enabled"], name="tf_auto_org_trig_idx"),
        ]


class AutomationExecution(models.Model):
    rule = models.ForeignKey(
        AutomationRule,
        on_delete=models.CASCADE,
        related_name="executions",
    )
    task = models.ForeignKey(
        Task,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="automation_executions",
    )
    trigger = models.CharField(max_length=32)
    dedup_key = models.CharField(max_length=160, unique=True)
    status = models.CharField(
        max_length=16,
        choices=ExecutionStatus.choices,
        default=ExecutionStatus.EXECUTED,
    )
    summary = models.CharField(max_length=255, blank=True, default="")
    executed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "teamflow_automation_executions"
        ordering = ["-executed_at"]
        indexes = [
            models.Index(fields=["rule", "-executed_at"], name="tf_auto_exec_rule_idx"),
        ]


class TaskTimeEntry(models.Model):
    task = models.ForeignKey(
        Task,
        on_delete=models.CASCADE,
        related_name="time_entries",
    )
    user = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.CASCADE,
        related_name="task_time_entries",
    )
    started_at = models.DateTimeField()
    ended_at = models.DateTimeField(null=True, blank=True)
    duration_minutes = models.PositiveIntegerField(default=0)
    note = models.CharField(max_length=255, blank=True, default="")
    is_running = models.BooleanField(default=False, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "teamflow_task_time_entries"
        ordering = ["-started_at"]
        indexes = [
            models.Index(fields=["task", "-started_at"], name="tf_time_task_idx"),
            models.Index(fields=["user", "is_running"], name="tf_time_user_run_idx"),
        ]


class TaskSLA(models.Model):
    """Wall-clock SLA target (business-hours calculation is intentionally not claimed)."""

    task = models.OneToOneField(
        Task,
        on_delete=models.CASCADE,
        related_name="sla",
    )
    target_hours = models.DecimalField(max_digits=7, decimal_places=2, default=24)
    reminder_hours_before = models.PositiveIntegerField(default=4)
    started_at = models.DateTimeField()
    due_at = models.DateTimeField(db_index=True)
    escalation_enabled = models.BooleanField(default=True)
    reminder_sent_at = models.DateTimeField(null=True, blank=True)
    breach_notified_at = models.DateTimeField(null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "teamflow_task_slas"
