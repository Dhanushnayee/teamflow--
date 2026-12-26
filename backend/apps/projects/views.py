from datetime import timedelta

from django.db import IntegrityError, transaction
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.organizations.models import Organization, OrganizationMembership
from apps.organizations.permissions import require_permission

from .models import (
    Milestone,
    Project,
    ProjectActivity,
    ProjectMemberRole,
    ProjectMembership,
    ProjectPriority,
    ProjectStatus,
)
from .serializers import (
    MilestoneSerializer,
    ProjectActivitySerializer,
    ProjectMembershipSerializer,
    ProjectMembershipWriteSerializer,
    ProjectSerializer,
)
from .services import (
    calculate_project_progress,
    is_project_overdue,
    record_project_activity,
)


def _error_payload(message, errors=None):
    data = {"status": "error", "message": message}
    if errors is not None:
        data["errors"] = errors
    return data


def _project_queryset():
    return Project.objects.select_related(
        "organization", "team", "manager", "manager__employee"
    ).annotate(
        member_count=Count("memberships", distinct=True),
        milestone_count=Count("milestones", distinct=True),
    )


class ProjectStatisticsView(APIView):
    def get(self, request):
        require_permission(request, "project.view")
        org_id = request.query_params.get("organization")
        qs = _project_queryset()
        if org_id:
            organization = get_object_or_404(Organization, pk=org_id)
            qs = qs.filter(organization=organization)
        else:
            organization = Organization.objects.order_by("id").first()
            if organization:
                qs = qs.filter(organization=organization)

        projects = list(qs)
        today = timezone.now().date()
        soon = today + timedelta(days=30)

        overdue = [p for p in projects if is_project_overdue(p, today)]
        upcoming = sorted(
            [
                p
                for p in projects
                if p.end_date
                and today <= p.end_date <= soon
                and p.status not in (ProjectStatus.COMPLETED, ProjectStatus.CANCELLED)
            ],
            key=lambda p: p.end_date,
        )

        status_counts = [
            {
                "status": value,
                "label": label,
                "count": sum(1 for p in projects if p.status == value),
            }
            for value, label in ProjectStatus.choices
        ]
        priority_counts = [
            {
                "priority": value,
                "label": label,
                "count": sum(1 for p in projects if p.priority == value),
            }
            for value, label in ProjectPriority.choices
        ]

        recent_activities = ProjectActivitySerializer(
            ProjectActivity.objects.filter(project__in=projects).select_related("project")[:10],
            many=True,
        ).data

        return Response(
            {
                "organization_id": organization.id if organization else None,
                "total_projects": len(projects),
                "active_projects": sum(1 for p in projects if p.status == ProjectStatus.ACTIVE),
                "completed_projects": sum(1 for p in projects if p.status == ProjectStatus.COMPLETED),
                "on_hold_projects": sum(1 for p in projects if p.status == ProjectStatus.ON_HOLD),
                "planning_projects": sum(1 for p in projects if p.status == ProjectStatus.PLANNING),
                "cancelled_projects": sum(1 for p in projects if p.status == ProjectStatus.CANCELLED),
                "overdue_projects": len(overdue),
                "upcoming_deadlines_count": len(upcoming),
                "status_distribution": status_counts,
                "priority_distribution": priority_counts,
                "upcoming_deadlines": ProjectSerializer(upcoming[:6], many=True).data,
                "recent_activities": recent_activities,
                "task_module_ready": False,
            }
        )


class ProjectListCreateView(APIView):
    def get(self, request):
        require_permission(request, "project.view")
        qs = _project_queryset()

        org_id = request.query_params.get("organization")
        if org_id:
            qs = qs.filter(organization_id=org_id)

        search = (request.query_params.get("search") or "").strip()
        if search:
            qs = qs.filter(
                Q(name__icontains=search)
                | Q(project_key__icontains=search)
                | Q(description__icontains=search)
            )

        proj_status = (request.query_params.get("status") or "").strip()
        if proj_status and proj_status.lower() != "all":
            qs = qs.filter(status=proj_status)

        priority = (request.query_params.get("priority") or "").strip()
        if priority and priority.lower() != "all":
            qs = qs.filter(priority=priority)

        team_id = (request.query_params.get("team") or "").strip()
        if team_id and team_id.lower() != "all":
            qs = qs.filter(team_id=team_id)

        sort = (request.query_params.get("sort") or "-created_at").strip()
        allowed = {
            "created_at",
            "-created_at",
            "end_date",
            "-end_date",
            "name",
            "-name",
            "project_key",
            "-project_key",
            "priority",
            "-priority",
        }
        qs = qs.order_by(sort if sort in allowed else "-created_at")

        try:
            page = max(int(request.query_params.get("page", 1)), 1)
        except (TypeError, ValueError):
            page = 1
        try:
            page_size = min(max(int(request.query_params.get("page_size", 6)), 1), 50)
        except (TypeError, ValueError):
            page_size = 6

        total = qs.count()
        total_pages = max((total + page_size - 1) // page_size, 1)
        page = min(page, total_pages)
        start = (page - 1) * page_size

        return Response(
            {
                "count": total,
                "page": page,
                "page_size": page_size,
                "total_pages": total_pages,
                "results": ProjectSerializer(qs[start : start + page_size], many=True).data,
            }
        )

    def post(self, request):
        require_permission(request, "project.create")
        serializer = ProjectSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                _error_payload("Please fix the highlighted project fields.", serializer.errors),
                status=status.HTTP_400_BAD_REQUEST,
            )

        member_ids = serializer.validated_data.pop("member_ids", [])
        with transaction.atomic():
            project = serializer.save()
            manager = project.manager
            if manager and manager.id not in member_ids:
                member_ids = [manager.id, *member_ids]

            emp_map = {
                m.id: m
                for m in OrganizationMembership.objects.filter(
                    organization=project.organization, id__in=member_ids
                )
            }
            for mid in member_ids:
                emp = emp_map.get(mid)
                if not emp:
                    continue
                role = (
                    ProjectMemberRole.MANAGER
                    if manager and emp.id == manager.id
                    else ProjectMemberRole.CONTRIBUTOR
                )
                ProjectMembership.objects.get_or_create(
                    project=project,
                    organization_membership=emp,
                    defaults={"role": role, "joined_at": timezone.now().date()},
                )
            record_project_activity(
                project,
                "project_created",
                f"Created project '{project.name}' ({project.project_key}).",
            )

        hydrated = _project_queryset().get(pk=project.pk)
        return Response(ProjectSerializer(hydrated).data, status=status.HTTP_201_CREATED)


class ProjectDetailView(APIView):
    def get_project(self, pk):
        return get_object_or_404(_project_queryset(), pk=pk)

    def get(self, request, pk):
        require_permission(request, "project.view")
        return Response(ProjectSerializer(self.get_project(pk)).data)

    def put(self, request, pk):
        return self._update(request, pk, partial=False)

    def patch(self, request, pk):
        return self._update(request, pk, partial=True)

    def _update(self, request, pk, partial):
        require_permission(request, "project.update")
        project = self.get_project(pk)
        old_status = project.status
        serializer = ProjectSerializer(project, data=request.data, partial=partial)
        if not serializer.is_valid():
            return Response(
                _error_payload("Please fix the highlighted project fields.", serializer.errors),
                status=status.HTTP_400_BAD_REQUEST,
            )

        serializer.validated_data.pop("member_ids", None)
        with transaction.atomic():
            updated = serializer.save()
            if updated.manager:
                pm, created = ProjectMembership.objects.get_or_create(
                    project=updated,
                    organization_membership=updated.manager,
                    defaults={
                        "role": ProjectMemberRole.MANAGER,
                        "joined_at": timezone.now().date(),
                    },
                )
                if not created and pm.role != ProjectMemberRole.MANAGER:
                    pm.role = ProjectMemberRole.MANAGER
                    pm.save(update_fields=["role"])
            if old_status != updated.status:
                record_project_activity(
                    updated,
                    "status_changed",
                    f"Changed status from {old_status} to {updated.status}.",
                )
            else:
                record_project_activity(
                    updated,
                    "project_updated",
                    f"Updated project '{updated.name}' details.",
                )

        return Response(ProjectSerializer(self.get_project(pk)).data)

    def delete(self, request, pk):
        require_permission(request, "project.delete")
        project = get_object_or_404(Project, pk=pk)
        project.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class ProjectMemberListCreateView(APIView):
    def get(self, request, pk):
        require_permission(request, "project.view")
        project = get_object_or_404(Project, pk=pk)
        qs = project.memberships.select_related(
            "organization_membership", "organization_membership__employee"
        )
        return Response(
            {
                "count": qs.count(),
                "results": ProjectMembershipSerializer(qs, many=True).data,
            }
        )

    def post(self, request, pk):
        require_permission(request, "project.member_manage")
        project = get_object_or_404(Project, pk=pk)
        serializer = ProjectMembershipWriteSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                _error_payload("Please fix the highlighted member fields.", serializer.errors),
                status=status.HTTP_400_BAD_REQUEST,
            )

        emp = serializer.validated_data["organization_membership"]
        if emp.organization_id != project.organization_id:
            return Response(
                _error_payload(
                    "Project members must belong to the same organization.",
                    {"organization_membership": ["Cross-organization member not allowed."]},
                ),
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            with transaction.atomic():
                membership = ProjectMembership.objects.create(
                    project=project,
                    organization_membership=emp,
                    role=serializer.validated_data.get(
                        "role", ProjectMemberRole.CONTRIBUTOR
                    ),
                    joined_at=serializer.validated_data.get(
                        "joined_at", timezone.now().date()
                    ),
                )
                record_project_activity(
                    project,
                    "member_added",
                    f"Added {emp.employee_code} to {project.project_key}.",
                )
        except IntegrityError:
            return Response(
                _error_payload(
                    "Employee is already a member of this project.",
                    {"organization_membership": ["Duplicate project membership."]},
                ),
                status=status.HTTP_400_BAD_REQUEST,
            )

        return Response(
            ProjectMembershipSerializer(membership).data,
            status=status.HTTP_201_CREATED,
        )


class ProjectMemberDetailView(APIView):
    def patch(self, request, pk, member_id):
        require_permission(request, "project.member_manage")
        project = get_object_or_404(Project, pk=pk)
        membership = get_object_or_404(ProjectMembership, pk=member_id, project=project)
        role = (request.data.get("role") or "").strip()
        if role not in ProjectMemberRole.values:
            return Response(
                _error_payload("Invalid project role.", {"role": ["Select a valid role."]}),
                status=status.HTTP_400_BAD_REQUEST,
            )
        membership.role = role
        membership.save(update_fields=["role"])
        record_project_activity(
            project,
            "member_updated",
            f"Updated role for {membership.organization_membership.employee_code} to {membership.get_role_display()}.",
        )
        return Response(ProjectMembershipSerializer(membership).data)

    def delete(self, request, pk, member_id):
        require_permission(request, "project.member_manage")
        project = get_object_or_404(Project, pk=pk)
        membership = get_object_or_404(ProjectMembership, pk=member_id, project=project)
        emp_code = membership.organization_membership.employee_code
        membership.delete()
        record_project_activity(
            project, "member_removed", f"Removed {emp_code} from {project.project_key}."
        )
        return Response(status=status.HTTP_204_NO_CONTENT)


class MilestoneListView(APIView):
    """List delivery milestones across active organization projects."""

    def get(self, request):
        require_permission(request, "project.view")
        qs = Milestone.objects.select_related("project").filter(project__archived=False)
        org_id = request.query_params.get("organization")
        if org_id:
            if not str(org_id).isdigit():
                return Response(
                    _error_payload("Invalid organization ID.", {"organization": ["Must be an integer."]}),
                    status=status.HTTP_400_BAD_REQUEST,
                )
            qs = qs.filter(project__organization_id=int(org_id))
        rows = list(qs.order_by("due_date", "id"))
        return Response(
            {
                "count": len(rows),
                "results": MilestoneSerializer(rows, many=True).data,
            }
        )


class ProjectMilestoneListCreateView(APIView):
    def get(self, request, pk):
        require_permission(request, "project.view")
        project = get_object_or_404(Project, pk=pk)
        qs = project.milestones.all()
        return Response(
            {
                "count": qs.count(),
                "results": MilestoneSerializer(qs, many=True).data,
            }
        )

    def post(self, request, pk):
        require_permission(request, "project.update")
        project = get_object_or_404(Project, pk=pk)
        data = {**request.data, "project": project.id}
        serializer = MilestoneSerializer(data=data)
        if not serializer.is_valid():
            return Response(
                _error_payload("Please fix the highlighted milestone fields.", serializer.errors),
                status=status.HTTP_400_BAD_REQUEST,
            )
        milestone = serializer.save()
        record_project_activity(
            project,
            "milestone_created",
            f"Added milestone '{milestone.title}' due {milestone.due_date}.",
        )
        return Response(MilestoneSerializer(milestone).data, status=status.HTTP_201_CREATED)


class MilestoneDetailView(APIView):
    def patch(self, request, pk):
        require_permission(request, "project.update")
        milestone = get_object_or_404(Milestone.objects.select_related("project"), pk=pk)
        if "project" in request.data and int(request.data["project"]) != milestone.project_id:
            return Response(
                _error_payload(
                    "Milestones cannot be reassigned to another project.",
                    {"project": ["Invalid project association."]},
                ),
                status=status.HTTP_400_BAD_REQUEST,
            )
        serializer = MilestoneSerializer(milestone, data=request.data, partial=True)
        if not serializer.is_valid():
            return Response(
                _error_payload("Please fix the highlighted milestone fields.", serializer.errors),
                status=status.HTTP_400_BAD_REQUEST,
            )
        updated = serializer.save()
        record_project_activity(
            updated.project,
            "milestone_updated",
            f"Updated milestone '{updated.title}' ({updated.get_status_display()}).",
        )
        return Response(MilestoneSerializer(updated).data)

    def delete(self, request, pk):
        require_permission(request, "project.update")
        milestone = get_object_or_404(Milestone.objects.select_related("project"), pk=pk)
        title = milestone.title
        project = milestone.project
        milestone.delete()
        record_project_activity(
            project, "milestone_deleted", f"Deleted milestone '{title}'."
        )
        return Response(status=status.HTTP_204_NO_CONTENT)


class ProjectActivitiesView(APIView):
    def get(self, request, pk):
        require_permission(request, "project.view")
        project = get_object_or_404(Project, pk=pk)
        qs = project.activities.all()
        return Response(
            {
                "count": qs.count(),
                "results": ProjectActivitySerializer(qs, many=True).data,
            }
        )


class ProjectProgressView(APIView):
    def get(self, request, pk):
        require_permission(request, "project.view")
        project = get_object_or_404(Project, pk=pk)
        return Response(calculate_project_progress(project))
