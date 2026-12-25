from django.contrib import admin

from .models import Report


@admin.register(Report)
class ReportAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "title",
        "organization",
        "report_type",
        "export_format",
        "status",
        "row_count",
        "created_at",
    )
    list_filter = ("report_type", "export_format", "status")
    search_fields = ("title", "organization__name")
    readonly_fields = ("created_at", "file_size", "row_count", "summary_snapshot")
