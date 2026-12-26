from django.contrib import admin

from .models import Team, TeamActivity, TeamMembership


@admin.register(Team)
class TeamAdmin(admin.ModelAdmin):
    list_display = ("name", "organization", "department", "leader", "status", "created_at")
    list_filter = ("status", "department", "organization")
    search_fields = ("name", "description", "department")


@admin.register(TeamMembership)
class TeamMembershipAdmin(admin.ModelAdmin):
    list_display = ("team", "organization_membership", "role", "joined_at")
    list_filter = ("role", "team")
    search_fields = ("organization_membership__employee_code", "team__name")


@admin.register(TeamActivity)
class TeamActivityAdmin(admin.ModelAdmin):
    list_display = ("team", "action", "actor_name", "created_at")
    list_filter = ("action", "team")
    search_fields = ("description", "actor_name")
