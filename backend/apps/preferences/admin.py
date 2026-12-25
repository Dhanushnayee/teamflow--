from django.contrib import admin

from .models import UserPreference, UserProfileExtension, WorkspacePreference


@admin.register(UserProfileExtension)
class UserProfileExtensionAdmin(admin.ModelAdmin):
    list_display = ("user", "location", "phone", "updated_at")


@admin.register(UserPreference)
class UserPreferenceAdmin(admin.ModelAdmin):
    list_display = ("user", "theme", "layout_density", "timezone", "language", "date_format", "time_format")


@admin.register(WorkspacePreference)
class WorkspacePreferenceAdmin(admin.ModelAdmin):
    list_display = ("organization", "week_starts_on", "work_start_time", "work_end_time", "default_theme")
