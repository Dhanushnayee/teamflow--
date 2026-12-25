"""Authorization layer for Phase 11 Analytics & Reports.

Reuses the isolated dev-only identity resolver from Phase 8 (disabled outside
DEBUG mode). Enforces strict organization isolation and role checks for
sensitive report generation and downloads.
"""

from rest_framework.exceptions import PermissionDenied

from apps.chat.permissions import resolve_chat_actor

PRIVILEGED_REPORT_ROLES = {"organization_admin", "project_manager", "team_lead"}
SENSITIVE_REPORT_TYPES = {"employee_workload", "organization_summary", "time_tracking"}


def resolve_analytics_actor(request, organization_id=None):
    return resolve_chat_actor(request, organization_id=organization_id)


def assert_org_access(actor, organization_id):
    if organization_id is not None and int(actor.organization_id) != int(organization_id):
        raise PermissionDenied("Cross-organization analytics access is forbidden.")


def assert_report_generate_permission(actor, report_type):
    if report_type in SENSITIVE_REPORT_TYPES and actor.role not in PRIVILEGED_REPORT_ROLES:
        raise PermissionDenied(
            "Only admins, project managers, and team leads can generate this report."
        )


def assert_report_access(actor, report):
    if int(actor.organization_id) != int(report.organization_id):
        raise PermissionDenied("Cross-organization report access is forbidden.")
    if (
        report.report_type in SENSITIVE_REPORT_TYPES
        and actor.role not in PRIVILEGED_REPORT_ROLES
        and report.generated_by_id != actor.id
    ):
        raise PermissionDenied("You do not have permission to access this report.")
