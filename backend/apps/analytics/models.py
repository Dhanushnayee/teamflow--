"""Phase 11 Report metadata model.

All analytics metrics are computed dynamically from existing Organization,
OrganizationMembership, Team, Project, Milestone, Task, CalendarEvent, and
Activity models via Django ORM aggregations. Only generated report metadata
is persisted here.
"""

from django.db import models

from apps.organizations.models import Organization, OrganizationMembership


class ReportType(models.TextChoices):
    PROJECT_PERFORMANCE = "project_performance", "Project Performance Report"
    TASK_COMPLETION = "task_completion", "Task Completion Report"
    TEAM_PERFORMANCE = "team_performance", "Team Performance Report"
    EMPLOYEE_WORKLOAD = "employee_workload", "Employee Workload Report"
    OVERDUE_TASKS = "overdue_tasks", "Overdue Task Report"
    TIME_TRACKING = "time_tracking", "Time Tracking Report"
    ORGANIZATION_SUMMARY = "organization_summary", "Organization Summary Report"


class ReportFormat(models.TextChoices):
    CSV = "csv", "CSV"
    XLSX = "xlsx", "Excel (XLSX)"
    PDF = "pdf", "PDF"


class ReportStatus(models.TextChoices):
    PENDING = "pending", "Pending"
    COMPLETED = "completed", "Completed"
    FAILED = "failed", "Failed"


class Report(models.Model):
    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="analytics_reports",
    )
    generated_by = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="generated_reports",
    )
    title = models.CharField(max_length=200)
    report_type = models.CharField(
        max_length=40,
        choices=ReportType.choices,
        db_index=True,
    )
    export_format = models.CharField(
        max_length=10,
        choices=ReportFormat.choices,
        default=ReportFormat.CSV,
    )
    filters = models.JSONField(default=dict, blank=True)
    status = models.CharField(
        max_length=16,
        choices=ReportStatus.choices,
        default=ReportStatus.PENDING,
        db_index=True,
    )
    row_count = models.PositiveIntegerField(default=0)
    file_path = models.CharField(max_length=255, blank=True, default="")
    file_size = models.PositiveIntegerField(default=0)
    summary_snapshot = models.JSONField(default=dict, blank=True)
    error_message = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "teamflow_analytics_reports"
        ordering = ["-created_at"]
        indexes = [
            models.Index(
                fields=["organization", "report_type", "-created_at"],
                name="tf_rpt_org_type_idx",
            ),
            models.Index(
                fields=["organization", "status", "-created_at"],
                name="tf_rpt_org_status_idx",
            ),
        ]

    def __str__(self):
        return f"{self.title} ({self.export_format.upper()})"
