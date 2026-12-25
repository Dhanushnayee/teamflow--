from rest_framework import serializers

from apps.tasks.models import TaskPriority

from .models import (
    AssigneeRule,
    AutomationExecution,
    AutomationRule,
    DependencyType,
    RecurrenceFrequency,
    TaskChecklistItem,
    TaskDependency,
    TaskRecurrence,
    TaskSLA,
    TaskTemplate,
    TaskTimeEntry,
    TaskWorkflow,
    TaskWorkflowStatus,
    WorkflowCategory,
)


class TaskChecklistItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = TaskChecklistItem
        fields = ["id", "task", "title", "is_completed", "position", "completed_by", "completed_at", "created_at"]
        read_only_fields = ["id", "task", "completed_by", "completed_at", "created_at"]


class TaskDependencySerializer(serializers.ModelSerializer):
    task_key = serializers.CharField(source="task.task_key", read_only=True)
    task_title = serializers.CharField(source="task.title", read_only=True)
    depends_on_key = serializers.CharField(source="depends_on.task_key", read_only=True)
    depends_on_title = serializers.CharField(source="depends_on.title", read_only=True)
    depends_on_status = serializers.CharField(source="depends_on.status", read_only=True)

    class Meta:
        model = TaskDependency
        fields = [
            "id",
            "task",
            "task_key",
            "task_title",
            "depends_on",
            "depends_on_key",
            "depends_on_title",
            "depends_on_status",
            "dependency_type",
            "created_by",
            "created_at",
        ]
        read_only_fields = ["id", "created_by", "created_at"]


class TaskRecurrenceSerializer(serializers.ModelSerializer):
    template_task_key = serializers.CharField(source="template_task.task_key", read_only=True)
    template_task_title = serializers.CharField(source="template_task.title", read_only=True)

    class Meta:
        model = TaskRecurrence
        fields = [
            "id",
            "organization",
            "template_task",
            "template_task_key",
            "template_task_title",
            "frequency",
            "interval",
            "weekdays",
            "monthly_day",
            "timezone",
            "start_date",
            "end_date",
            "never_ends",
            "status",
            "next_run_date",
            "last_generated_for_date",
            "created_by",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "next_run_date", "last_generated_for_date", "created_by", "created_at", "updated_at"]


class TaskWorkflowStatusSerializer(serializers.ModelSerializer):
    class Meta:
        model = TaskWorkflowStatus
        fields = [
            "id",
            "workflow",
            "slug",
            "label",
            "color",
            "category",
            "position",
            "is_terminal",
            "is_default",
            "allowed_transitions",
        ]
        read_only_fields = ["id", "workflow", "is_default"]


class TaskWorkflowSerializer(serializers.ModelSerializer):
    statuses = TaskWorkflowStatusSerializer(many=True, read_only=True)

    class Meta:
        model = TaskWorkflow
        fields = ["id", "organization", "name", "description", "is_default", "statuses", "created_at", "updated_at"]
        read_only_fields = ["id", "created_at", "updated_at"]


class TaskTemplateSerializer(serializers.ModelSerializer):
    class Meta:
        model = TaskTemplate
        fields = [
            "id",
            "organization",
            "name",
            "description",
            "default_priority",
            "default_status",
            "estimated_hours",
            "default_labels",
            "checklist_items",
            "subtasks",
            "default_assignee_rule",
            "created_by",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_by", "created_at", "updated_at"]


class AutomationRuleSerializer(serializers.ModelSerializer):
    execution_count = serializers.IntegerField(source="executions.count", read_only=True)

    class Meta:
        model = AutomationRule
        fields = [
            "id",
            "organization",
            "name",
            "description",
            "trigger",
            "conditions",
            "actions",
            "is_enabled",
            "execution_count",
            "created_by",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_by", "created_at", "updated_at"]


class AutomationExecutionSerializer(serializers.ModelSerializer):
    task_key = serializers.CharField(source="task.task_key", read_only=True, default=None)

    class Meta:
        model = AutomationExecution
        fields = ["id", "rule", "task", "task_key", "trigger", "status", "summary", "executed_at"]


class TaskTimeEntrySerializer(serializers.ModelSerializer):
    user_name = serializers.SerializerMethodField()

    class Meta:
        model = TaskTimeEntry
        fields = [
            "id",
            "task",
            "user",
            "user_name",
            "started_at",
            "ended_at",
            "duration_minutes",
            "note",
            "is_running",
            "created_at",
        ]
        read_only_fields = ["id", "task", "user", "duration_minutes", "is_running", "created_at"]

    def get_user_name(self, obj):
        return obj.user.employee.get_full_name() or obj.user.employee.username


class TaskSLASerializer(serializers.ModelSerializer):
    class Meta:
        model = TaskSLA
        fields = [
            "task",
            "target_hours",
            "reminder_hours_before",
            "started_at",
            "due_at",
            "escalation_enabled",
            "reminder_sent_at",
            "breach_notified_at",
        ]
        read_only_fields = ["task", "reminder_sent_at", "breach_notified_at"]
