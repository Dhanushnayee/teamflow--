from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):
    initial = True

    dependencies = [
        ("organizations", "0001_initial"),
    ]

    operations = [
        migrations.CreateModel(
            name="Report",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("title", models.CharField(max_length=200)),
                (
                    "report_type",
                    models.CharField(
                        choices=[
                            ("project_performance", "Project Performance Report"),
                            ("task_completion", "Task Completion Report"),
                            ("team_performance", "Team Performance Report"),
                            ("employee_workload", "Employee Workload Report"),
                            ("overdue_tasks", "Overdue Task Report"),
                            ("time_tracking", "Time Tracking Report"),
                            ("organization_summary", "Organization Summary Report"),
                        ],
                        db_index=True,
                        max_length=40,
                    ),
                ),
                (
                    "export_format",
                    models.CharField(
                        choices=[("csv", "CSV"), ("xlsx", "Excel (XLSX)"), ("pdf", "PDF")],
                        default="csv",
                        max_length=10,
                    ),
                ),
                ("filters", models.JSONField(blank=True, default=dict)),
                (
                    "status",
                    models.CharField(
                        choices=[("pending", "Pending"), ("completed", "Completed"), ("failed", "Failed")],
                        db_index=True,
                        default="pending",
                        max_length=16,
                    ),
                ),
                ("row_count", models.PositiveIntegerField(default=0)),
                ("file_path", models.CharField(blank=True, default="", max_length=255)),
                ("file_size", models.PositiveIntegerField(default=0)),
                ("summary_snapshot", models.JSONField(blank=True, default=dict)),
                ("error_message", models.TextField(blank=True, default="")),
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                (
                    "generated_by",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="generated_reports",
                        to="organizations.organizationmembership",
                    ),
                ),
                (
                    "organization",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="analytics_reports",
                        to="organizations.organization",
                    ),
                ),
            ],
            options={
                "db_table": "teamflow_analytics_reports",
                "ordering": ["-created_at"],
                "indexes": [
                    models.Index(
                        fields=["organization", "report_type", "-created_at"],
                        name="tf_rpt_org_type_idx",
                    ),
                    models.Index(
                        fields=["organization", "status", "-created_at"],
                        name="tf_rpt_org_status_idx",
                    ),
                ],
            },
        ),
    ]
