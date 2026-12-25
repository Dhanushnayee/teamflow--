from django.contrib import admin

from .models import (
    AutomationExecution,
    AutomationRule,
    TaskChecklistItem,
    TaskDependency,
    TaskHierarchy,
    TaskRecurrence,
    TaskRecurrenceLog,
    TaskSLA,
    TaskTemplate,
    TaskTimeEntry,
    TaskWorkflow,
    TaskWorkflowStatus,
)

for model in (
    TaskHierarchy,
    TaskChecklistItem,
    TaskDependency,
    TaskRecurrence,
    TaskRecurrenceLog,
    TaskWorkflow,
    TaskWorkflowStatus,
    TaskTemplate,
    AutomationRule,
    AutomationExecution,
    TaskTimeEntry,
    TaskSLA,
):
    admin.site.register(model)
