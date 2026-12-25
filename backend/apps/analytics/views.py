"""DRF API views for Phase 11 Reports, Analytics & Business Intelligence."""

from django.http import FileResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.organizations.models import Organization
from apps.tasks.models import Task, TaskStatus

from .exports import safe_resolve_report_path, write_report_file
from .models import Report, ReportStatus, ReportType
from .permissions import (
    PRIVILEGED_REPORT_ROLES,
    SENSITIVE_REPORT_TYPES,
    assert_org_access,
    assert_report_access,
    assert_report_generate_permission,
    resolve_analytics_actor,
)
from .serializers import GenerateReportSerializer, ReportSerializer
from .services import (
    _base_task_qs,
    _parse_filters,
    get_activity_analytics,
    get_employee_analytics,
    get_overview_analytics,
    get_project_analytics,
    get_task_analytics,
    get_team_analytics,
    get_time_and_deadline_analytics,
)

MIME_TYPES = {
    "csv": "text/csv; charset=utf-8",
    "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "pdf": "application/pdf",
}


def _resolve_org_and_actor(request):
    org_param = request.query_params.get("organization") or request.query_params.get("organization_id")
    actor = resolve_analytics_actor(request, organization_id=org_param)
    org_id = int(org_param) if org_param else actor.organization_id
    assert_org_access(actor, org_id)
    return actor, org_id


def _build_report_dataset(report_type, org_id, filters):
    if report_type == ReportType.PROJECT_PERFORMANCE:
        data = get_project_analytics(org_id, filters)
        cols = [
            {"key": "project_key", "label": "Key"},
            {"key": "name", "label": "Project"},
            {"key": "status", "label": "Status"},
            {"key": "priority", "label": "Priority"},
            {"key": "total_tasks", "label": "Tasks"},
            {"key": "completed_tasks", "label": "Completed"},
            {"key": "overdue_tasks", "label": "Overdue"},
            {"key": "progress_percent", "label": "Progress %"},
            {"key": "deadline_status", "label": "Deadline Status"},
        ]
        return cols, data["projects"], data["summary"]

    if report_type == ReportType.TEAM_PERFORMANCE:
        data = get_team_analytics(org_id, filters)
        cols = [
            {"key": "name", "label": "Team"},
            {"key": "department", "label": "Department"},
            {"key": "member_count", "label": "Members"},
            {"key": "tasks_assigned", "label": "Assigned"},
            {"key": "tasks_completed", "label": "Completed"},
            {"key": "tasks_overdue", "label": "Overdue"},
            {"key": "completion_rate", "label": "Completion %"},
        ]
        return cols, data["teams"], {"team_count": len(data["teams"])}

    if report_type == ReportType.EMPLOYEE_WORKLOAD:
        data = get_employee_analytics(org_id, filters)
        cols = [
            {"key": "full_name", "label": "Employee"},
            {"key": "department", "label": "Department"},
            {"key": "assigned_tasks", "label": "Assigned"},
            {"key": "pending_tasks", "label": "Pending"},
            {"key": "completed_tasks", "label": "Completed"},
            {"key": "overdue_tasks", "label": "Overdue"},
            {"key": "completion_rate", "label": "Completion %"},
            {"key": "workload_status", "label": "Workload Status"},
        ]
        return cols, data["employees"], {"employee_count": len(data["employees"])}

    if report_type == ReportType.ORGANIZATION_SUMMARY:
        data = get_overview_analytics(org_id, filters)
        rows = [{"metric": k.replace("_", " ").title(), "value": v} for k, v in data["totals"].items()]
        cols = [{"key": "metric", "label": "Metric"}, {"key": "value", "label": "Value"}]
        return cols, rows, data["totals"]

    # Task-backed reports: task_completion, overdue_tasks, time_tracking
    f = _parse_filters(filters, org_id)
    qs = _base_task_qs(f).select_related("project", "team", "assignee")
    today = timezone.localdate()
    if report_type == ReportType.OVERDUE_TASKS:
        qs = qs.filter(due_date__lt=today).exclude(status__in=[TaskStatus.DONE, TaskStatus.CANCELLED])
    elif report_type == ReportType.TASK_COMPLETION:
        qs = qs.filter(status=TaskStatus.DONE)

    rows = [
        {
            "task_key": t.task_key,
            "title": t.title,
            "project": t.project.name if t.project else "",
            "team": t.team.name if t.team else "",
            "assignee": t.assignee.full_name if t.assignee else "Unassigned",
            "status": t.status,
            "priority": t.priority,
            "due_date": t.due_date.isoformat() if t.due_date else "",
            "estimated_hours": float(t.estimated_hours) if t.estimated_hours is not None else "",
            "actual_hours": float(t.actual_hours) if t.actual_hours is not None else "",
        }
        for t in qs[:1000]
    ]
    cols = [
        {"key": "task_key", "label": "Key"},
        {"key": "title", "label": "Title"},
        {"key": "project", "label": "Project"},
        {"key": "assignee", "label": "Assignee"},
        {"key": "status", "label": "Status"},
        {"key": "priority", "label": "Priority"},
        {"key": "due_date", "label": "Due Date"},
        {"key": "estimated_hours", "label": "Est. Hours"},
        {"key": "actual_hours", "label": "Actual Hours"},
    ]
    return cols, rows, {"row_count": len(rows)}


class OverviewAnalyticsView(APIView):
    def get(self, request):
        _, org_id = _resolve_org_and_actor(request)
        return Response(get_overview_analytics(org_id, request.query_params))


class ProjectAnalyticsView(APIView):
    def get(self, request):
        _, org_id = _resolve_org_and_actor(request)
        return Response(get_project_analytics(org_id, request.query_params))


class ProjectProgressView(APIView):
    def get(self, request):
        _, org_id = _resolve_org_and_actor(request)
        data = get_project_analytics(org_id, request.query_params)
        return Response({"projects": data["projects"], "formulas": data["formulas"]})


class ProjectStatusView(APIView):
    def get(self, request):
        _, org_id = _resolve_org_and_actor(request)
        data = get_project_analytics(org_id, request.query_params)
        return Response(
            {
                "status_distribution": data["status_distribution"],
                "priority_distribution": data["priority_distribution"],
                "deadline_performance": data["deadline_performance"],
            }
        )


class ProjectTrendsView(APIView):
    def get(self, request):
        _, org_id = _resolve_org_and_actor(request)
        data = get_project_analytics(org_id, request.query_params)
        return Response({"completion_trends": data["completion_trends"]})


class TaskAnalyticsView(APIView):
    def get(self, request):
        _, org_id = _resolve_org_and_actor(request)
        return Response(get_task_analytics(org_id, request.query_params))


class TaskStatusView(APIView):
    def get(self, request):
        _, org_id = _resolve_org_and_actor(request)
        return Response({"status_distribution": get_task_analytics(org_id, request.query_params)["status_distribution"]})


class TaskPriorityView(APIView):
    def get(self, request):
        _, org_id = _resolve_org_and_actor(request)
        return Response({"priority_distribution": get_task_analytics(org_id, request.query_params)["priority_distribution"]})


class TaskCompletionTrendsView(APIView):
    def get(self, request):
        _, org_id = _resolve_org_and_actor(request)
        data = get_task_analytics(org_id, request.query_params)
        return Response({"granularity": data["granularity"], "trends": data["completion_trends"]})


class TaskOverdueView(APIView):
    def get(self, request):
        _, org_id = _resolve_org_and_actor(request)
        today = timezone.localdate()
        f = _parse_filters(request.query_params, org_id)
        qs = (
            _base_task_qs(f)
            .filter(due_date__lt=today)
            .exclude(status__in=[TaskStatus.DONE, TaskStatus.CANCELLED])
            .select_related("project", "assignee")
        )
        rows = [
            {
                "id": t.id,
                "task_key": t.task_key,
                "title": t.title,
                "project_id": t.project_id,
                "project_name": t.project.name if t.project else "",
                "assignee_name": t.assignee.full_name if t.assignee else "Unassigned",
                "priority": t.priority,
                "due_date": t.due_date.isoformat() if t.due_date else None,
            }
            for t in qs[:100]
        ]
        return Response({"count": len(rows), "results": rows})


class TeamAnalyticsView(APIView):
    def get(self, request):
        _, org_id = _resolve_org_and_actor(request)
        return Response(get_team_analytics(org_id, request.query_params))


class EmployeeAnalyticsView(APIView):
    def get(self, request):
        _, org_id = _resolve_org_and_actor(request)
        return Response(get_employee_analytics(org_id, request.query_params))


class EmployeeDetailAnalyticsView(APIView):
    def get(self, request, pk):
        _, org_id = _resolve_org_and_actor(request)
        data = get_employee_analytics(org_id, request.query_params, employee_id=pk)
        if not data["employees"]:
            raise NotFound("Employee not found in this organization.")
        return Response(
            {
                "employee": data["employees"][0],
                "thresholds": data["thresholds"],
                "formulas": data["formulas"],
            }
        )


class TimeTrackingAnalyticsView(APIView):
    def get(self, request):
        _, org_id = _resolve_org_and_actor(request)
        return Response(get_time_and_deadline_analytics(org_id, request.query_params))


class ActivityAnalyticsView(APIView):
    def get(self, request):
        _, org_id = _resolve_org_and_actor(request)
        return Response(get_activity_analytics(org_id, request.query_params))


class ReportListView(APIView):
    def get(self, request):
        actor, org_id = _resolve_org_and_actor(request)
        qs = Report.objects.filter(organization_id=org_id).select_related("generated_by")
        if actor.role not in PRIVILEGED_REPORT_ROLES:
            qs = qs.exclude(report_type__in=SENSITIVE_REPORT_TYPES)
        serializer = ReportSerializer(qs[:100], many=True)
        return Response({"count": len(serializer.data), "results": serializer.data})


class ReportGenerateView(APIView):
    def post(self, request):
        serializer = GenerateReportSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        org_id = data["organization"]
        report_type = data["report_type"]
        export_format = data["export_format"]
        filters = data.get("filters") or {}

        actor = resolve_analytics_actor(request, organization_id=org_id)
        assert_org_access(actor, org_id)
        assert_report_generate_permission(actor, report_type)
        get_object_or_404(Organization, pk=org_id)

        title = (data.get("title") or "").strip() or f"{dict(ReportType.choices)[report_type]}"
        cols, rows, summary = _build_report_dataset(report_type, org_id, filters)
        report = Report.objects.create(
            organization_id=org_id,
            generated_by=actor,
            title=title,
            report_type=report_type,
            export_format=export_format,
            filters=filters,
            status=ReportStatus.PENDING,
            row_count=len(rows),
            summary_snapshot=summary,
        )
        try:
            storage_name, file_size = write_report_file(
                report_type, export_format, title, cols, rows
            )
            report.file_path = storage_name
            report.file_size = file_size
            report.status = ReportStatus.COMPLETED
            report.save(update_fields=["file_path", "file_size", "status"])
        except Exception as exc:
            report.status = ReportStatus.FAILED
            report.error_message = str(exc)
            report.save(update_fields=["status", "error_message"])
            return Response(
                {"status": "error", "message": str(exc)},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

        return Response(ReportSerializer(report).data, status=status.HTTP_201_CREATED)


class ReportDetailView(APIView):
    def get(self, request, pk):
        report = get_object_or_404(Report.objects.select_related("generated_by"), pk=pk)
        actor = resolve_analytics_actor(request, organization_id=report.organization_id)
        assert_report_access(actor, report)
        cols, rows, _ = _build_report_dataset(report.report_type, report.organization_id, report.filters)
        payload = ReportSerializer(report).data
        payload["preview"] = {"columns": cols, "rows": rows[:100], "total_rows": len(rows)}
        return Response(payload)


class ReportDownloadView(APIView):
    def get(self, request, pk):
        report = get_object_or_404(Report, pk=pk)
        actor = resolve_analytics_actor(request, organization_id=report.organization_id)
        assert_report_access(actor, report)
        if report.status != ReportStatus.COMPLETED or not report.file_path:
            raise ValidationError("Report file is not ready for download.")
        try:
            abs_path = safe_resolve_report_path(report.file_path)
        except ValueError as exc:
            raise ValidationError(str(exc))
        if not abs_path.exists():
            raise NotFound("Report file not found on storage.")
        download_name = f"{report.report_type}_{report.id}.{report.export_format}"
        return FileResponse(
            open(abs_path, "rb"),
            as_attachment=True,
            filename=download_name,
            content_type=MIME_TYPES.get(report.export_format, "application/octet-stream"),
        )
