from django.contrib import admin

from .models import (
    Task,
    TaskActivity,
    TaskAttachment,
    TaskComment,
    TaskTag,
    TaskTagAssignment,
)


@admin.register(Task)
class TaskAdmin(admin.ModelAdmin):
    list_display = ("task_key", "title", "project", "assignee", "priority", "status", "due_date")
    list_filter = ("status", "priority", "organization")
    search_fields = ("task_key", "title", "description")


admin.site.register(TaskTag)
admin.site.register(TaskTagAssignment)
admin.site.register(TaskComment)
admin.site.register(TaskAttachment)
admin.site.register(TaskActivity)
