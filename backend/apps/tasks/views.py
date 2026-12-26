import os
from datetime import timedelta
from django.conf import settings
from django.db.models import Q
from django.http import FileResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.organizations.models import OrganizationMembership, OrganizationRole
from apps.organizations.permissions import require_permission, resolve_actor_role
from apps.projects.models import Project, ProjectMembership
from apps.teams.models import Team, TeamMembership
from .models import (
    Task,
    TaskAttachment,
    TaskComment,
    TaskPriority,
    TaskStatus,
)
from .serializers import (
    TaskActivitySerializer,
    TaskAttachmentSerializer,
    TaskCommentSerializer,
    TaskSerializer,
    TaskStatusUpdateSerializer,
)
from .services import (
    generate_task_key,
    is_task_overdue,
    next_column_position,
    record_task_activity,
    validate_attachment_file,
)


def _get_actor_membership(request, org_id=None):
    user = getattr(request, "user", None)
    if user is not None and getattr(user, "is_authenticated", False):
        qs = OrganizationMembership.objects.filter(employee=user)
        if org_id:
            qs = qs.filter(organization_id=org_id)
        return qs.first()
    if not getattr(settings, "TEAMFLOW_DEV_ALLOW_HEADER_IDENTITY", False):
        return None
    raw_id = request.headers.get("X-TeamFlow-Actor-Id") or request.query_params.get("actor_id")
    if raw_id:
        try:
            actor_id = int(raw_id)
        except (TypeError, ValueError):
            return None
        qs = OrganizationMembership.objects.filter(id=actor_id)
        if org_id:
            qs = qs.filter(organization_id=org_id)
        return qs.first()
    return None


def _resolve_role_tier(role):
    cleaned = (role or "").strip().lower()
    if cleaned in ("super_admin", "organization_owner", OrganizationRole.ADMIN):
        return "admin"
    if cleaned in ("manager", OrganizationRole.PROJECT_MANAGER, OrganizationRole.TEAM_LEADER):
        return "manager"
    return "employee"


def _resolve_actor_scope(request, org_id=None):
    role = resolve_actor_role(request)
    role_tier = _resolve_role_tier(role)
    actor = _get_actor_membership(request, org_id)
    actor_id = actor.id if actor else None

    if role_tier == "admin":
        return {
            "role_tier": role_tier,
            "actor_id": actor_id,
            "team_ids": None,
            "project_ids": None,
            "can_create": True,
            "can_filter_team": True,
            "can_filter_assignee": True,
            "can_filter_project": True,
        }

    team_ids = set()
    project_ids = set()
    if actor_id:
        team_qs = Team.objects.filter(leader_id=actor_id)
        mem_team_qs = TeamMembership.objects.filter(organization_membership_id=actor_id)
        if org_id:
            team_qs = team_qs.filter(organization_id=org_id)
            mem_team_qs = mem_team_qs.filter(team__organization_id=org_id)
        team_ids.update(team_qs.values_list("id", flat=True))
        team_ids.update(mem_team_qs.values_list("team_id", flat=True))

        proj_qs = Project.objects.filter(manager_id=actor_id)
        mem_proj_qs = ProjectMembership.objects.filter(organization_membership_id=actor_id)
        if org_id:
            proj_qs = proj_qs.filter(organization_id=org_id)
            mem_proj_qs = mem_proj_qs.filter(project__organization_id=org_id)
        project_ids.update(proj_qs.values_list("id", flat=True))
        project_ids.update(mem_proj_qs.values_list("project_id", flat=True))
        if role_tier == "manager" and team_ids:
            team_proj_qs = Project.objects.filter(team_id__in=team_ids)
            if org_id:
                team_proj_qs = team_proj_qs.filter(organization_id=org_id)
            project_ids.update(team_proj_qs.values_list("id", flat=True))

    return {
        "role_tier": role_tier,
        "actor_id": actor_id,
        "team_ids": team_ids,
        "project_ids": project_ids,
        "can_create": role_tier == "manager",
        "can_filter_team": role_tier == "manager",
        "can_filter_assignee": role_tier == "manager",
        "can_filter_project": True,
    }


def _scope_queryset_for_actor(queryset, scope):
    if scope["role_tier"] == "admin":
        return queryset
    q = Q()
    if scope["actor_id"]:
        q |= Q(assignee_id=scope["actor_id"]) | Q(created_by_id=scope["actor_id"])
    if scope["role_tier"] == "manager" and scope["team_ids"]:
        q |= Q(team_id__in=scope["team_ids"])
    if scope["project_ids"]:
        q |= Q(project_id__in=scope["project_ids"])
    return queryset.filter(q) if q else queryset.none()


def _can_actor_access_task(task, scope):
    if scope["role_tier"] == "admin":
        return True
    if scope["actor_id"] and task.assignee_id == scope["actor_id"]:
        return True
    if scope["actor_id"] and task.created_by_id == scope["actor_id"]:
        return True
    if scope["role_tier"] == "manager" and task.team_id in (scope["team_ids"] or set()):
        return True
    if task.project_id in (scope["project_ids"] or set()):
        return True
    return False


def _can_actor_edit_task(task, scope):
    if not _can_actor_access_task(task, scope):
        return False
    return scope["role_tier"] in ("admin", "manager")


def _can_actor_update_status(task, scope):
    if not _can_actor_access_task(task, scope):
        return False
    if scope["role_tier"] in ("admin", "manager"):
        return True
    return bool(
        scope["actor_id"]
        and (task.assignee_id == scope["actor_id"] or task.created_by_id == scope["actor_id"])
    )


def _apply_filters(queryset, params):
    org_id = params.get("organization")
    if org_id:
        queryset = queryset.filter(organization_id=org_id)
    project_id = params.get("project")
    if project_id and project_id != "all":
        queryset = queryset.filter(project_id=project_id)
    team_id = params.get("team")
    if team_id and team_id != "all":
        queryset = queryset.filter(team_id=team_id)
    assignee_id = params.get("assignee")
    if assignee_id and assignee_id != "all":
        queryset = queryset.filter(assignee_id=assignee_id)
    task_status = params.get("status")
    if task_status and task_status != "all":
        queryset = queryset.filter(status=task_status)
    priority = params.get("priority")
    if priority and priority != "all":
        queryset = queryset.filter(priority=priority)
    due = params.get("due_date")
    if due == "today":
        queryset = queryset.filter(due_date=timezone.now().date())
    elif due == "overdue":
        queryset = queryset.filter(due_date__lt=timezone.now().date()).exclude(
            status__in=[TaskStatus.DONE, TaskStatus.CANCELLED]
        )
    elif due == "upcoming":
        today = timezone.now().date()
        queryset = queryset.filter(due_date__gte=today, due_date__lte=today + timedelta(days=14))
    elif due and len(due) == 10:
        queryset = queryset.filter(due_date=due)

    search = (params.get("search") or "").strip()
    if search:
        queryset = queryset.filter(
            Q(title__icontains=search)
            | Q(task_key__icontains=search)
            | Q(description__icontains=search)
            | Q(project__name__icontains=search)
            | Q(assignee__employee__first_name__icontains=search)
            | Q(assignee__employee__last_name__icontains=search)
            | Q(assignee__employee__email__icontains=search)
            | Q(assignee__employee__username__icontains=search)
        )
    return queryset


class TaskStatisticsView(APIView):
    def get(self, request):
        require_permission(request, "task.view")
        qs = _apply_filters(
            Task.objects.select_related("project", "assignee", "assignee__employee"),
            {"organization": request.query_params.get("organization")},
        )
        all_tasks = list(qs)
        today = timezone.now().date()
        actor_id = request.query_params.get("assignee") or request.headers.get("X-TeamFlow-Actor-Id")

        status_dist = [
            {
                "status": val,
                "label": label,
                "count": sum(1 for t in all_tasks if t.status == val),
            }
            for val, label in TaskStatus.choices
        ]
        priority_dist = [
            {
                "priority": val,
                "label": label,
                "count": sum(1 for t in all_tasks if t.priority == val),
            }
            for val, label in TaskPriority.choices
        ]
        upcoming = sorted(
            [
                t
                for t in all_tasks
                if t.due_date
                and today <= t.due_date <= today + timedelta(days=21)
                and t.status not in (TaskStatus.DONE, TaskStatus.CANCELLED)
            ],
            key=lambda t: t.due_date,
        )[:6]
        recent = sorted(all_tasks, key=lambda t: t.updated_at, reverse=True)[:6]

        return Response(
            {
                "total_tasks": len(all_tasks),
                "my_tasks": sum(1 for t in all_tasks if str(t.assignee_id) == str(actor_id)) if actor_id else 0,
                "todo_tasks": sum(1 for t in all_tasks if t.status == TaskStatus.TODO),
                "in_progress_tasks": sum(1 for t in all_tasks if t.status == TaskStatus.IN_PROGRESS),
                "in_review_tasks": sum(1 for t in all_tasks if t.status == TaskStatus.IN_REVIEW),
                "completed_tasks": sum(1 for t in all_tasks if t.status == TaskStatus.DONE),
                "overdue_tasks": sum(1 for t in all_tasks if is_task_overdue(t, today)),
                "status_distribution": status_dist,
                "priority_distribution": priority_dist,
                "upcoming_deadlines": TaskSerializer(upcoming, many=True).data,
                "recently_updated": TaskSerializer(recent, many=True).data,
            }
        )


class TaskListCreateView(APIView):
    def get(self, request):
        require_permission(request, "task.view")
        org_id = request.query_params.get("organization")
        scope = _resolve_actor_scope(request, org_id)
        qs = Task.objects.select_related("project", "team", "assignee", "created_by")
        qs = _scope_queryset_for_actor(qs, scope)
        qs = _apply_filters(qs, request.query_params)

        sort = request.query_params.get("sort", "-updated_at")
        allowed = {"due_date", "-due_date", "priority", "-priority", "updated_at", "-updated_at", "created_at", "-created_at", "title", "-title", "task_key", "-task_key"}
        qs = qs.order_by(sort if sort in allowed else "-updated_at")

        page = max(int(request.query_params.get("page", 1) or 1), 1)
        page_size = min(max(int(request.query_params.get("page_size", 10) or 10), 1), 50)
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
                "results": TaskSerializer(qs[start : start + page_size], many=True).data,
            }
        )

    def post(self, request):
        require_permission(request, "task.create")
        serializer = TaskSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        project = serializer.validated_data["project"]
        scope = _resolve_actor_scope(request, project.organization_id)
        if scope["role_tier"] == "manager":
            team_obj = serializer.validated_data.get("team")
            if (
                project.id not in (scope["project_ids"] or set())
                and (not team_obj or team_obj.id not in (scope["team_ids"] or set()))
            ):
                raise PermissionDenied(
                    "Managers can only create tasks in their authorized teams or projects."
                )
        tag_names = serializer.validated_data.pop("tag_names", None)
        task_status = serializer.validated_data.get("status", TaskStatus.TODO)
        actor = _get_actor_membership(request, project.organization_id)
        task = serializer.save(
            task_key=generate_task_key(project),
            position=next_column_position(project.organization_id, task_status),
            created_by=serializer.validated_data.get("created_by") or actor,
        )
        serializer._sync_tags(task, tag_names)
        record_task_activity(task, "task_created", f"Created task {task.task_key}: {task.title}", actor)
        if task.assignee:
            record_task_activity(task, "task_assigned", f"Assigned to {task.assignee.full_name}.", actor)
        return Response(TaskSerializer(task).data, status=status.HTTP_201_CREATED)


class MyTasksView(APIView):
    def get(self, request):
        require_permission(request, "task.view")
        org_id = request.query_params.get("organization")
        actor_id = request.query_params.get("assignee") or request.headers.get("X-TeamFlow-Actor-Id")
        tab = request.query_params.get("tab", "all")
        qs = Task.objects.select_related("project", "team", "assignee", "created_by")
        if org_id:
            qs = qs.filter(organization_id=org_id)
        if actor_id:
            qs = qs.filter(assignee_id=actor_id)
        today = timezone.now().date()
        if tab == "today":
            qs = qs.filter(due_date=today).exclude(status__in=[TaskStatus.DONE, TaskStatus.CANCELLED])
        elif tab == "upcoming":
            qs = qs.filter(due_date__gt=today).exclude(status__in=[TaskStatus.DONE, TaskStatus.CANCELLED])
        elif tab == "overdue":
            qs = qs.filter(due_date__lt=today).exclude(status__in=[TaskStatus.DONE, TaskStatus.CANCELLED])
        elif tab == "completed":
            qs = qs.filter(status=TaskStatus.DONE)
        return Response({"count": qs.count(), "results": TaskSerializer(qs, many=True).data})


class TaskKanbanView(APIView):
    def get(self, request):
        require_permission(request, "task.view")
        qs = Task.objects.select_related("project", "team", "assignee", "created_by")
        qs = _apply_filters(qs, request.query_params).order_by("position", "id")
        tasks = list(qs)
        columns = [
            {
                "status": val,
                "label": label,
                "count": len([t for t in tasks if t.status == val]),
                "tasks": TaskSerializer([t for t in tasks if t.status == val], many=True).data,
            }
            for val, label in TaskStatus.choices
        ]
        return Response({"total_tasks": len(tasks), "columns": columns})


class TaskCalendarView(APIView):
    def get(self, request):
        require_permission(request, "task.view")
        org_id = request.query_params.get("organization")
        scope = _resolve_actor_scope(request, org_id)

        base_qs = Task.objects.select_related("project", "team", "assignee", "created_by")
        if org_id:
            base_qs = base_qs.filter(organization_id=org_id)
        accessible_qs = _scope_queryset_for_actor(base_qs, scope)
        accessible_tasks = list(accessible_qs)

        filtered_qs = _apply_filters(accessible_qs, request.query_params)
        start = request.query_params.get("start")
        end = request.query_params.get("end")
        if start and len(start) == 10:
            filtered_qs = filtered_qs.filter(due_date__gte=start)
        if end and len(end) == 10:
            filtered_qs = filtered_qs.filter(due_date__lte=end)
        filtered_tasks = list(filtered_qs.order_by("due_date", "-priority", "id"))

        today = timezone.now().date()
        soon = today + timedelta(days=14)
        results = []
        for task in filtered_tasks:
            item = TaskSerializer(task).data
            item["can_edit"] = _can_actor_edit_task(task, scope)
            item["can_reschedule"] = _can_actor_edit_task(task, scope)
            item["can_update_status"] = _can_actor_update_status(task, scope)
            results.append(item)

        teams_qs = Team.objects.all()
        projects_qs = Project.objects.all()
        if org_id:
            teams_qs = teams_qs.filter(organization_id=org_id)
            projects_qs = projects_qs.filter(organization_id=org_id)
        if scope["role_tier"] != "admin":
            teams_qs = teams_qs.filter(id__in=(scope["team_ids"] or set()))
            projects_qs = projects_qs.filter(id__in=(scope["project_ids"] or set()))

        assignee_map = {}
        if scope["role_tier"] != "employee":
            for t in accessible_tasks:
                if t.assignee_id and t.assignee_id not in assignee_map:
                    assignee_map[t.assignee_id] = {
                        "id": t.assignee_id,
                        "full_name": t.assignee.full_name,
                        "employee_id": t.assignee.employee_code,
                    }
        elif scope["actor_id"]:
            self_emp = OrganizationMembership.objects.filter(id=scope["actor_id"]).first()
            if self_emp:
                assignee_map[self_emp.id] = {
                    "id": self_emp.id,
                    "full_name": self_emp.full_name,
                    "employee_id": self_emp.employee_code,
                }

        return Response(
            {
                "count": len(results),
                "results": results,
                "summary": {
                    "total": len(accessible_tasks),
                    "scheduled": sum(1 for t in accessible_tasks if t.due_date is not None),
                    "unscheduled": sum(1 for t in accessible_tasks if t.due_date is None),
                    "overdue": sum(1 for t in accessible_tasks if is_task_overdue(t, today)),
                    "upcoming": sum(
                        1
                        for t in accessible_tasks
                        if t.due_date
                        and today <= t.due_date <= soon
                        and t.status not in (TaskStatus.DONE, TaskStatus.CANCELLED)
                    ),
                    "completed": sum(1 for t in accessible_tasks if t.status == TaskStatus.DONE),
                },
                "scope": {
                    "role_tier": scope["role_tier"],
                    "authorized_team_ids": None if scope["team_ids"] is None else sorted(scope["team_ids"]),
                    "authorized_project_ids": None if scope["project_ids"] is None else sorted(scope["project_ids"]),
                    "can_create": scope["can_create"],
                    "can_filter_team": scope["can_filter_team"],
                    "can_filter_assignee": scope["can_filter_assignee"],
                    "can_filter_project": scope["can_filter_project"],
                },
                "filter_options": {
                    "teams": [{"id": t.id, "name": t.name} for t in teams_qs],
                    "projects": [
                        {"id": p.id, "name": p.name, "project_key": p.project_key}
                        for p in projects_qs
                    ],
                    "assignees": sorted(assignee_map.values(), key=lambda x: x["full_name"]),
                },
            }
        )


class TaskDetailView(APIView):
    def get(self, request, pk):
        require_permission(request, "task.view")
        task = get_object_or_404(Task.objects.select_related("project", "team", "assignee", "created_by"), pk=pk)
        scope = _resolve_actor_scope(request, task.organization_id)
        if not _can_actor_access_task(task, scope):
            raise PermissionDenied("You do not have permission to view this task.")
        data = TaskSerializer(task).data
        data["can_edit"] = _can_actor_edit_task(task, scope)
        data["can_reschedule"] = _can_actor_edit_task(task, scope)
        data["can_update_status"] = _can_actor_update_status(task, scope)
        return Response(data)

    def put(self, request, pk):
        return self._update(request, pk, partial=False)

    def patch(self, request, pk):
        return self._update(request, pk, partial=True)

    def _update(self, request, pk, partial=True):
        require_permission(request, "task.update")
        task = get_object_or_404(Task, pk=pk)
        scope = _resolve_actor_scope(request, task.organization_id)
        keys = set(request.data.keys()) if hasattr(request.data, "keys") else set()
        status_only = bool(keys) and keys.issubset({"status", "position"})
        if status_only:
            if not _can_actor_update_status(task, scope):
                raise PermissionDenied("You do not have permission to update this task status.")
        elif not _can_actor_edit_task(task, scope):
            raise PermissionDenied("You do not have permission to edit or reschedule this task.")
        prev = {
            "status": task.status,
            "priority": task.priority,
            "assignee_id": task.assignee_id,
            "due_date": task.due_date,
            "description": task.description,
        }
        serializer = TaskSerializer(task, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        tag_names = serializer.validated_data.pop("tag_names", None)
        updated = serializer.save()
        if tag_names is not None:
            serializer._sync_tags(updated, tag_names)
        actor = _get_actor_membership(request, updated.organization_id)
        if updated.status != prev["status"]:
            record_task_activity(updated, "status_changed", f"Status changed to {updated.get_status_display()}.", actor)
        if updated.priority != prev["priority"]:
            record_task_activity(updated, "priority_changed", f"Priority changed to {updated.get_priority_display()}.", actor)
        if updated.assignee_id != prev["assignee_id"]:
            name = updated.assignee.full_name if updated.assignee else "Unassigned"
            record_task_activity(updated, "task_assigned", f"Reassigned to {name}.", actor)
        if updated.due_date != prev["due_date"]:
            record_task_activity(updated, "due_date_updated", f"Due date updated to {updated.due_date or 'none'}.", actor)
        if updated.description != prev["description"]:
            record_task_activity(updated, "description_updated", "Task description updated.", actor)
        return Response(TaskSerializer(updated).data)

    def delete(self, request, pk):
        require_permission(request, "task.delete")
        task = get_object_or_404(Task, pk=pk)
        task.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class TaskStatusUpdateView(APIView):
    def patch(self, request, pk):
        require_permission(request, "task.update")
        task = get_object_or_404(Task, pk=pk)
        scope = _resolve_actor_scope(request, task.organization_id)
        if not _can_actor_update_status(task, scope):
            raise PermissionDenied("You do not have permission to update this task status.")
        serializer = TaskStatusUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        next_status = serializer.validated_data["status"]
        next_pos = serializer.validated_data.get("position")
        prev_status = task.status
        task.status = next_status
        task.position = (
            next_pos
            if next_pos is not None
            else next_column_position(task.organization_id, next_status)
        )
        task.save()
        if next_status != prev_status:
            actor = _get_actor_membership(request, task.organization_id)
            record_task_activity(
                task,
                "status_changed",
                f"Moved from {TaskStatus(prev_status).label} to {TaskStatus(next_status).label}.",
                actor,
            )
        return Response(TaskSerializer(task).data)


class TaskActivitiesView(APIView):
    def get(self, request, pk):
        require_permission(request, "task.view")
        task = get_object_or_404(Task, pk=pk)
        rows = task.activities.select_related("actor")
        return Response({"count": rows.count(), "results": TaskActivitySerializer(rows, many=True).data})


class TaskCommentListCreateView(APIView):
    def get(self, request, pk):
        require_permission(request, "task.view")
        task = get_object_or_404(Task, pk=pk)
        rows = task.comments.select_related("author")
        return Response({"count": rows.count(), "results": TaskCommentSerializer(rows, many=True).data})

    def post(self, request, pk):
        require_permission(request, "task.comment")
        task = get_object_or_404(Task, pk=pk)
        serializer = TaskCommentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        actor = _get_actor_membership(request, task.organization_id)
        comment = serializer.save(task=task, author=serializer.validated_data.get("author") or actor)
        record_task_activity(task, "comment_added", "Added a comment.", comment.author)
        return Response(TaskCommentSerializer(comment).data, status=status.HTTP_201_CREATED)


class TaskCommentDetailView(APIView):
    def _assert_can_modify(self, request, comment):
        role = resolve_actor_role(request)
        actor_id = request.headers.get("X-TeamFlow-Actor-Id")
        if role == OrganizationRole.ADMIN:
            return
        if actor_id and str(comment.author_id) == str(actor_id):
            return
        raise PermissionDenied("You can only edit or delete your own comments.")

    def patch(self, request, pk, comment_id):
        require_permission(request, "task.comment")
        comment = get_object_or_404(TaskComment, pk=comment_id, task_id=pk)
        self._assert_can_modify(request, comment)
        serializer = TaskCommentSerializer(comment, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()
        return Response(TaskCommentSerializer(updated).data)

    def delete(self, request, pk, comment_id):
        require_permission(request, "task.comment")
        comment = get_object_or_404(TaskComment, pk=comment_id, task_id=pk)
        self._assert_can_modify(request, comment)
        comment.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class TaskAttachmentListCreateView(APIView):
    parser_classes = [MultiPartParser, FormParser]

    def get(self, request, pk):
        require_permission(request, "task.view")
        task = get_object_or_404(Task, pk=pk)
        rows = task.attachments.select_related("uploaded_by")
        return Response({"count": rows.count(), "results": TaskAttachmentSerializer(rows, many=True).data})

    def post(self, request, pk):
        require_permission(request, "task.attachment")
        task = get_object_or_404(Task, pk=pk)
        uploaded = request.FILES.get("file")
        err = validate_attachment_file(uploaded)
        if err:
            raise ValidationError({"file": err})
        actor = _get_actor_membership(request, task.organization_id)
        safe_name = os.path.basename(uploaded.name)
        attachment = TaskAttachment.objects.create(
            task=task,
            uploaded_by=actor,
            file=uploaded,
            original_filename=safe_name[:255],
            file_size=uploaded.size,
        )
        record_task_activity(task, "attachment_uploaded", f"Uploaded attachment '{safe_name}'.", actor)
        return Response(TaskAttachmentSerializer(attachment).data, status=status.HTTP_201_CREATED)


class TaskAttachmentDownloadView(APIView):
    def get(self, request, pk, attachment_id):
        require_permission(request, "task.view")
        attachment = get_object_or_404(TaskAttachment, pk=attachment_id, task_id=pk)
        response = FileResponse(
            attachment.file.open("rb"),
            as_attachment=True,
            filename=attachment.original_filename,
        )
        response["X-Content-Type-Options"] = "nosniff"
        return response


class TaskAttachmentDetailView(APIView):
    def delete(self, request, pk, attachment_id):
        require_permission(request, "task.attachment")
        attachment = get_object_or_404(TaskAttachment, pk=attachment_id, task_id=pk)
        role = resolve_actor_role(request)
        actor_id = request.headers.get("X-TeamFlow-Actor-Id")
        if role != OrganizationRole.ADMIN and (not actor_id or str(attachment.uploaded_by_id) != str(actor_id)):
            raise PermissionDenied("You can only delete attachments you uploaded.")
        attachment.file.delete(save=False)
        attachment.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
