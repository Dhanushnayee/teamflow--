from django.contrib import admin

from .models import Milestone, Project, ProjectActivity, ProjectMembership


@admin.register(Project)
class ProjectAdmin(admin.ModelAdmin):
    list_display = ("project_key", "name", "organization", "team", "priority", "status", "end_date")
    list_filter = ("status", "priority", "organization")
    search_fields = ("name", "project_key", "description")


@admin.register(ProjectMembership)
class ProjectMembershipAdmin(admin.ModelAdmin):
    list_display = ("project", "organization_membership", "role", "joined_at")
    list_filter = ("role", "project")


@admin.register(Milestone)
class MilestoneAdmin(admin.ModelAdmin):
    list_display = ("title", "project", "due_date", "status", "completed_at")
    list_filter = ("status", "project")


@admin.register(ProjectActivity)
class ProjectActivityAdmin(admin.ModelAdmin):
    list_display = ("project", "action", "actor_name", "created_at")
    list_filter = ("action", "project")
