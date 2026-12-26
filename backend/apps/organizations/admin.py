from django.contrib import admin

from .models import Organization, OrganizationActivity, OrganizationMembership


@admin.register(Organization)
class OrganizationAdmin(admin.ModelAdmin):
    list_display = ("name", "slug", "industry", "email", "status", "created_at")
    search_fields = ("name", "slug", "email", "industry")
    list_filter = ("status", "industry")


@admin.register(OrganizationMembership)
class OrganizationMembershipAdmin(admin.ModelAdmin):
    list_display = (
        "employee_code",
        "organization",
        "employee",
        "department",
        "role",
        "status",
        "joined_at",
    )
    search_fields = ("employee_code", "employee__email", "department", "job_title")
    list_filter = ("role", "status", "department")


@admin.register(OrganizationActivity)
class OrganizationActivityAdmin(admin.ModelAdmin):
    list_display = ("organization", "action", "actor_name", "created_at")
    search_fields = ("action", "description", "actor_name")
