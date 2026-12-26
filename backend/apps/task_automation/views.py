from datetime import timedelta

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.db.models import Sum
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.chat.permissions import resolve_chat_actor
from apps.organizations.models import Organization
from apps.projects.models import Project
from apps.tasks.models import Task, TaskActivity

from .models import (
    AutomationExecution,
    AutomationRule,
    RecurrenceStatus,
    TaskChecklistItem,
    TaskDependency,
    TaskHierarchy,
    TaskRecurrence,
    TaskSLA,
    TaskTemplate,
    TaskTimeEntry,
    TaskWorkflow,
    TaskWorkflowStatus,
)
from .serializers import (
    AutomationExecutionSerializer,
    AutomationRuleSerializer,
    TaskChecklistItemSerializer,
    TaskDependencySerializer,
    TaskRecurrenceSerializer,
    TaskTemplateSerializer,
    TaskTimeEntrySerializer,
    TaskWorkflowSerializer,
    TaskWorkflowStatusSerializer,
)
from .services import (
    check_dependency_cycle,
    check_hierarchy_cycle,
    compute_next_occurrence,
    compute_sla_state,
    ensure_default_workflow,
    validate_conditions_and_actions,
)


def _require_admin(actor, org_id):
    if actor.organization_id != org_id:
        raise PermissionDenied("Cross-organization access denied.")
    if actor.role != "organization_admin":
        raise PermissionDenied("Only organization administrators can modify this configuration.")


def _assert_same_org(actor, org_id):
    if actor.organization_id != org_id:
        raise PermissionDenied("Cross-organization access denied.")


class SubtaskListCreateView(APIView):
    def get(self, request, task_id):
        parent = get_object_or_404(Task, pk=task_id)
        actor = resolve_chat_actor(request, parent.organization_id)
        _assert_same_org(actor, parent.organization_id)
        links = TaskHierarchy.objects.select_related("task", "task__assignee").filter(parent=parent)
        items = [
            {
                "id": link.task_id,
                "task_key": link.task.task_key,
                "title": link.task.title,
                "status": link.task.status,
                "priority": link.task.priority,
                "due_date": link.task.due_date.isoformat() if link.task.due_date else None,
                "assignee": link.task.assignee_id,
                "parent_task": parent.id,
            }
            for link in links
        ]
        completed = sum(1 for item in items if item["status"] == "done")
        return Response({
            "parent_task_id": parent.id,
            "completed_count": completed,
            "total_count": len(items),
            "results": items,
        })

    @transaction.atomic
    def post(self, request, task_id):
        parent = get_object_or_404(Task, pk=task_id)
        actor = resolve_chat_actor(request, parent.organization_id)
        _assert_same_org(actor, parent.organization_id)
        title = str(request.data.get("title", "")).strip()
        if len(title) < 2:
            raise ValidationError({"title": "Subtask title must be at least 2 characters."})
        subtask = Task.objects.create(
            organization=parent.organization,
            project=parent.project,
            team=parent.team,
            title=title,
            task_key=f"{parent.task_key}-S{parent.subtask_links.count() + 1}",
            description=str(request.data.get("description", "")).strip(),
            assignee_id=request.data.get("assignee") or None,
            created_by=actor,
            priority=request.data.get("priority") or "medium",
            status=request.data.get("status") or "todo",
            due_date=request.data.get("due_date") or None,
        )
        TaskHierarchy.objects.create(task=subtask, parent=parent)
        TaskActivity.objects.create(
            task=parent, actor=actor, action="subtask_added", description=f"Added subtask {subtask.task_key}."
        )
        return Response(
            {"id": subtask.id, "task_key": subtask.task_key, "title": subtask.title, "parent_task": parent.id},
            status=status.HTTP_201_CREATED,
        )


class SubtaskDetailView(APIView):
    def patch(self, request, subtask_id):
        subtask = get_object_or_404(Task, pk=subtask_id)
        actor = resolve_chat_actor(request, subtask.organization_id)
        _assert_same_org(actor, subtask.organization_id)
        if "parent_task" in request.data and request.data["parent_task"]:
            new_parent_id = int(request.data["parent_task"])
            if check_hierarchy_cycle(subtask.id, new_parent_id):
                raise ValidationError({"parent_task": "Circular parent-child relationship detected."})
        for field in ("title", "description", "status", "priority", "due_date", "assignee_id"):
            if field in request.data:
                setattr(subtask, field, request.data[field])
        subtask.save()
        return Response({"id": subtask.id, "title": subtask.title, "status": subtask.status})

    def delete(self, request, subtask_id):
        subtask = get_object_or_404(Task, pk=subtask_id)
        actor = resolve_chat_actor(request, subtask.organization_id)
        _assert_same_org(actor, subtask.organization_id)
        subtask.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class TaskChecklistListCreateView(APIView):
    def get(self, request, task_id):
        task = get_object_or_404(Task, pk=task_id)
        actor = resolve_chat_actor(request, task.organization_id)
        _assert_same_org(actor, task.organization_id)
        qs = task.checklist_items.all()
        return Response({"count": qs.count(), "results": TaskChecklistItemSerializer(qs, many=True).data})

    def post(self, request, task_id):
        task = get_object_or_404(Task, pk=task_id)
        actor = resolve_chat_actor(request, task.organization_id)
        _assert_same_org(actor, task.organization_id)
        title = str(request.data.get("title", "")).strip()
        if not title:
            raise ValidationError({"title": "Checklist item title is required."})
        item = TaskChecklistItem.objects.create(task=task, title=title, position=task.checklist_items.count())
        return Response(TaskChecklistItemSerializer(item).data, status=status.HTTP_201_CREATED)


class TaskChecklistDetailView(APIView):
    def patch(self, request, item_id):
        item = get_object_or_404(TaskChecklistItem, pk=item_id)
        actor = resolve_chat_actor(request, item.task.organization_id)
        _assert_same_org(actor, item.task.organization_id)
        if "title" in request.data:
            item.title = str(request.data["title"]).strip() or item.title
        if "is_completed" in request.data:
            item.is_completed = bool(request.data["is_completed"])
            item.completed_by = actor if item.is_completed else None
            item.completed_at = timezone.now() if item.is_completed else None
        item.save()
        return Response(TaskChecklistItemSerializer(item).data)

    def delete(self, request, item_id):
        item = get_object_or_404(TaskChecklistItem, pk=item_id)
        actor = resolve_chat_actor(request, item.task.organization_id)
        _assert_same_org(actor, item.task.organization_id)
        item.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class TaskDependencyListCreateView(APIView):
    def get(self, request, task_id):
        task = get_object_or_404(Task, pk=task_id)
        actor = resolve_chat_actor(request, task.organization_id)
        _assert_same_org(actor, task.organization_id)
        blocked_by = TaskDependency.objects.select_related("task", "depends_on").filter(task=task)
        blocking = TaskDependency.objects.select_related("task", "depends_on").filter(depends_on=task)
        has_unfinished_blocker = any(d.depends_on.status not in {"done", "cancelled"} for d in blocked_by)
        return Response({
            "has_unfinished_blocker": has_unfinished_blocker,
            "blocked_by": TaskDependencySerializer(blocked_by, many=True).data,
            "blocking": TaskDependencySerializer(blocking, many=True).data,
        })

    def post(self, request, task_id):
        task = get_object_or_404(Task, pk=task_id)
        actor = resolve_chat_actor(request, task.organization_id)
        _assert_same_org(actor, task.organization_id)
        depends_on = get_object_or_404(Task, pk=request.data.get("depends_on"))
        if task.id == depends_on.id:
            raise ValidationError({"depends_on": "A task cannot depend on itself."})
        if task.organization_id != depends_on.organization_id or task.project_id != depends_on.project_id:
            raise ValidationError({"depends_on": "Dependencies must stay within the same organization and project."})
        if check_dependency_cycle(task.id, depends_on.id):
            raise ValidationError({"depends_on": "Circular dependency detected."})
        dep_type = request.data.get("dependency_type") or "finish_to_start"
        if TaskDependency.objects.filter(task=task, depends_on=depends_on, dependency_type=dep_type).exists():
            raise ValidationError({"depends_on": "This dependency already exists."})
        dep = TaskDependency.objects.create(
            task=task, depends_on=depends_on, dependency_type=dep_type, created_by=actor
        )
        return Response(TaskDependencySerializer(dep).data, status=status.HTTP_201_CREATED)


class TaskDependencyDeleteView(APIView):
    def delete(self, request, dep_id):
        dep = get_object_or_404(TaskDependency, pk=dep_id)
        actor = resolve_chat_actor(request, dep.task.organization_id)
        _assert_same_org(actor, dep.task.organization_id)
        dep.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class TaskRecurrenceListCreateView(APIView):
    def get(self, request):
        org_id = int(request.query_params.get("organization") or 0)
        actor = resolve_chat_actor(request, org_id or None)
        _assert_same_org(actor, actor.organization_id)
        qs = TaskRecurrence.objects.select_related("template_task").filter(organization=actor.organization)
        return Response({"count": qs.count(), "results": TaskRecurrenceSerializer(qs, many=True).data})

    def post(self, request):
        tpl = get_object_or_404(Task, pk=request.data.get("template_task"))
        actor = resolve_chat_actor(request, tpl.organization_id)
        _assert_same_org(actor, tpl.organization_id)
        serializer = TaskRecurrenceSerializer(data={**request.data, "organization": tpl.organization_id})
        serializer.is_valid(raise_exception=True)
        rec = serializer.save(created_by=actor)
        rec.next_run_date = compute_next_occurrence(rec)
        rec.save(update_fields=["next_run_date"])
        return Response(TaskRecurrenceSerializer(rec).data, status=status.HTTP_201_CREATED)


class TaskRecurrenceDetailView(APIView):
    def patch(self, request, rec_id):
        rec = get_object_or_404(TaskRecurrence, pk=rec_id)
        actor = resolve_chat_actor(request, rec.organization_id)
        _assert_same_org(actor, rec.organization_id)
        serializer = TaskRecurrenceSerializer(rec, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        rec = serializer.save()
        if rec.status == RecurrenceStatus.ACTIVE:
            rec.next_run_date = compute_next_occurrence(rec)
            rec.save(update_fields=["next_run_date"])
        return Response(TaskRecurrenceSerializer(rec).data)


class TaskRecurrenceActionView(APIView):
    action_status = RecurrenceStatus.PAUSED

    def post(self, request, rec_id):
        rec = get_object_or_404(TaskRecurrence, pk=rec_id)
        actor = resolve_chat_actor(request, rec.organization_id)
        _assert_same_org(actor, rec.organization_id)
        rec.status = self.action_status
        if self.action_status == RecurrenceStatus.ACTIVE:
            rec.next_run_date = compute_next_occurrence(rec)
        elif self.action_status == RecurrenceStatus.CANCELLED:
            rec.next_run_date = None
        rec.save(update_fields=["status", "next_run_date", "updated_at"])
        return Response(TaskRecurrenceSerializer(rec).data)


class WorkflowListCreateView(APIView):
    def get(self, request):
        actor = resolve_chat_actor(request, request.query_params.get("organization"))
        ensure_default_workflow(actor.organization)
        qs = TaskWorkflow.objects.prefetch_related("statuses").filter(organization=actor.organization)
        return Response({"count": qs.count(), "results": TaskWorkflowSerializer(qs, many=True).data})

    def post(self, request):
        actor = resolve_chat_actor(request, request.data.get("organization"))
        _require_admin(actor, actor.organization_id)
        serializer = TaskWorkflowSerializer(data={**request.data, "organization": actor.organization_id})
        serializer.is_valid(raise_exception=True)
        wf = serializer.save()
        return Response(TaskWorkflowSerializer(wf).data, status=status.HTTP_201_CREATED)


class WorkflowDetailView(APIView):
    def patch(self, request, wf_id):
        wf = get_object_or_404(TaskWorkflow, pk=wf_id)
        actor = resolve_chat_actor(request, wf.organization_id)
        _require_admin(actor, wf.organization_id)
        serializer = TaskWorkflowSerializer(wf, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        return Response(TaskWorkflowSerializer(serializer.save()).data)


class WorkflowStatusListCreateView(APIView):
    def get(self, request, wf_id):
        wf = get_object_or_404(TaskWorkflow, pk=wf_id)
        actor = resolve_chat_actor(request, wf.organization_id)
        _assert_same_org(actor, wf.organization_id)
        return Response({"results": TaskWorkflowStatusSerializer(wf.statuses.all(), many=True).data})

    def post(self, request, wf_id):
        wf = get_object_or_404(TaskWorkflow, pk=wf_id)
        actor = resolve_chat_actor(request, wf.organization_id)
        _require_admin(actor, wf.organization_id)
        serializer = TaskWorkflowStatusSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        st = serializer.save(workflow=wf)
        return Response(TaskWorkflowStatusSerializer(st).data, status=status.HTTP_201_CREATED)


class TaskTemplateListCreateView(APIView):
    def get(self, request):
        actor = resolve_chat_actor(request, request.query_params.get("organization"))
        qs = TaskTemplate.objects.filter(organization=actor.organization)
        return Response({"count": qs.count(), "results": TaskTemplateSerializer(qs, many=True).data})

    def post(self, request):
        actor = resolve_chat_actor(request, request.data.get("organization"))
        _assert_same_org(actor, actor.organization_id)
        serializer = TaskTemplateSerializer(data={**request.data, "organization": actor.organization_id})
        serializer.is_valid(raise_exception=True)
        tpl = serializer.save(created_by=actor)
        return Response(TaskTemplateSerializer(tpl).data, status=status.HTTP_201_CREATED)


class TaskTemplateDetailView(APIView):
    def patch(self, request, tpl_id):
        tpl = get_object_or_404(TaskTemplate, pk=tpl_id)
        actor = resolve_chat_actor(request, tpl.organization_id)
        _assert_same_org(actor, tpl.organization_id)
        serializer = TaskTemplateSerializer(tpl, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        return Response(TaskTemplateSerializer(serializer.save()).data)

    def delete(self, request, tpl_id):
        tpl = get_object_or_404(TaskTemplate, pk=tpl_id)
        actor = resolve_chat_actor(request, tpl.organization_id)
        _assert_same_org(actor, tpl.organization_id)
        tpl.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class TaskTemplateDuplicateView(APIView):
    def post(self, request, tpl_id):
        tpl = get_object_or_404(TaskTemplate, pk=tpl_id)
        actor = resolve_chat_actor(request, tpl.organization_id)
        _assert_same_org(actor, tpl.organization_id)
        base_name = f"{tpl.name} (Copy)"[:120]
        candidate = base_name
        suffix = 2
        while TaskTemplate.objects.filter(organization=tpl.organization, name__iexact=candidate).exists():
            candidate = f"{tpl.name} (Copy {suffix})"[:120]
            suffix += 1
        clone = TaskTemplate.objects.create(
            organization=tpl.organization,
            name=candidate,
            category=tpl.category,
            description=tpl.description,
            default_priority=tpl.default_priority,
            default_status=tpl.default_status,
            default_assignee_rule=tpl.default_assignee_rule,
            estimated_hours=tpl.estimated_hours,
            checklist_items=list(tpl.checklist_items or []),
            default_tags=list(tpl.default_tags or []),
            created_by=actor,
        )
        return Response(TaskTemplateSerializer(clone).data, status=status.HTTP_201_CREATED)


class TaskTemplateCreateTaskView(APIView):
    @transaction.atomic
    def post(self, request, tpl_id):
        tpl = get_object_or_404(TaskTemplate, pk=tpl_id)
        actor = resolve_chat_actor(request, tpl.organization_id)
        _assert_same_org(actor, tpl.organization_id)
        project = get_object_or_404(Project, pk=request.data.get("project"))
        if project.organization_id != tpl.organization_id:
            raise ValidationError({"project": "Project must belong to the same organization as the template."})
        assignee_id = request.data.get("assignee") or None
        if not assignee_id:
            if tpl.default_assignee_rule == "creator":
                assignee_id = actor.id
            elif tpl.default_assignee_rule == "project_manager":
                assignee_id = project.manager_id
        task = Task.objects.create(
            organization=tpl.organization,
            project=project,
            title=request.data.get("title") or tpl.name,
            task_key=f"{project.project_key}-T{Task.objects.filter(project=project).count() + 1}",
            description=request.data.get("description") or tpl.description,
            assignee_id=assignee_id,
            created_by=actor,
            priority=tpl.default_priority,
            status=tpl.default_status or "todo",
            estimated_hours=tpl.estimated_hours,
        )
        for idx, item_title in enumerate(tpl.checklist_items or []):
            TaskChecklistItem.objects.create(task=task, title=str(item_title), position=idx)
        return Response({"id": task.id, "task_key": task.task_key, "title": task.title}, status=status.HTTP_201_CREATED)


class AutomationRuleListCreateView(APIView):
    def get(self, request):
        actor = resolve_chat_actor(request, request.query_params.get("organization"))
        qs = AutomationRule.objects.filter(organization=actor.organization)
        return Response({"count": qs.count(), "results": AutomationRuleSerializer(qs, many=True).data})

    def post(self, request):
        actor = resolve_chat_actor(request, request.data.get("organization"))
        _require_admin(actor, actor.organization_id)
        try:
            validate_conditions_and_actions(request.data.get("conditions", []), request.data.get("actions", []))
        except DjangoValidationError as exc:
            raise ValidationError({"rule": exc.messages[0]})
        serializer = AutomationRuleSerializer(data={**request.data, "organization": actor.organization_id})
        serializer.is_valid(raise_exception=True)
        rule = serializer.save(created_by=actor)
        return Response(AutomationRuleSerializer(rule).data, status=status.HTTP_201_CREATED)


class AutomationRuleDetailView(APIView):
    def patch(self, request, rule_id):
        rule = get_object_or_404(AutomationRule, pk=rule_id)
        actor = resolve_chat_actor(request, rule.organization_id)
        _require_admin(actor, rule.organization_id)
        try:
            validate_conditions_and_actions(
                request.data.get("conditions", rule.conditions),
                request.data.get("actions", rule.actions),
            )
        except DjangoValidationError as exc:
            raise ValidationError({"rule": exc.messages[0]})
        serializer = AutomationRuleSerializer(rule, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        return Response(AutomationRuleSerializer(serializer.save()).data)


class AutomationRuleToggleView(APIView):
    def post(self, request, rule_id):
        rule = get_object_or_404(AutomationRule, pk=rule_id)
        actor = resolve_chat_actor(request, rule.organization_id)
        _require_admin(actor, rule.organization_id)
        rule.is_enabled = not rule.is_enabled
        rule.save(update_fields=["is_enabled", "updated_at"])
        return Response(AutomationRuleSerializer(rule).data)


class AutomationRuleExecutionsView(APIView):
    def get(self, request, rule_id):
        rule = get_object_or_404(AutomationRule, pk=rule_id)
        actor = resolve_chat_actor(request, rule.organization_id)
        _assert_same_org(actor, rule.organization_id)
        qs = AutomationExecution.objects.select_related("task").filter(rule=rule)[:100]
        return Response({"results": AutomationExecutionSerializer(qs, many=True).data})


class TaskTimeEntryListCreateView(APIView):
    def get(self, request, task_id):
        task = get_object_or_404(Task, pk=task_id)
        actor = resolve_chat_actor(request, task.organization_id)
        _assert_same_org(actor, task.organization_id)
        entries = TaskTimeEntry.objects.select_related("user__employee").filter(task=task)
        total_minutes = entries.aggregate(total=Sum("duration_minutes"))["total"] or 0
        running = entries.filter(user=actor, is_running=True).first()
        return Response({
            "total_minutes": total_minutes,
            "total_hours": round(total_minutes / 60, 2),
            "estimated_hours": float(task.estimated_hours) if task.estimated_hours is not None else None,
            "active_timer": TaskTimeEntrySerializer(running).data if running else None,
            "results": TaskTimeEntrySerializer(entries, many=True).data,
        })

    def post(self, request, task_id):
        task = get_object_or_404(Task, pk=task_id)
        actor = resolve_chat_actor(request, task.organization_id)
        _assert_same_org(actor, task.organization_id)
        duration_minutes = int(request.data.get("duration_minutes") or 0)
        if duration_minutes <= 0:
            raise ValidationError({"duration_minutes": "Duration must be greater than 0 minutes."})
        now = timezone.now()
        entry = TaskTimeEntry.objects.create(
            task=task,
            user=actor,
            started_at=now - timedelta(minutes=duration_minutes),
            ended_at=now,
            duration_minutes=duration_minutes,
            note=str(request.data.get("note", "")).strip(),
            is_running=False,
        )
        total_mins = task.time_entries.aggregate(total=Sum("duration_minutes"))["total"] or 0
        task.actual_hours = round(total_mins / 60, 2)
        task.save(update_fields=["actual_hours", "updated_at"])
        return Response(TaskTimeEntrySerializer(entry).data, status=status.HTTP_201_CREATED)


class TaskTimerStartView(APIView):
    def post(self, request, task_id):
        task = get_object_or_404(Task, pk=task_id)
        actor = resolve_chat_actor(request, task.organization_id)
        _assert_same_org(actor, task.organization_id)
        if TaskTimeEntry.objects.filter(task=task, user=actor, is_running=True).exists():
            raise ValidationError({"timer": "A timer is already running for this task."})
        entry = TaskTimeEntry.objects.create(
            task=task,
            user=actor,
            started_at=timezone.now(),
            is_running=True,
            note=str(request.data.get("note", "")).strip(),
        )
        return Response(TaskTimeEntrySerializer(entry).data, status=status.HTTP_201_CREATED)


class TaskTimerStopView(APIView):
    def post(self, request, task_id):
        task = get_object_or_404(Task, pk=task_id)
        actor = resolve_chat_actor(request, task.organization_id)
        _assert_same_org(actor, task.organization_id)
        running = TaskTimeEntry.objects.filter(task=task, user=actor, is_running=True).first()
        if not running:
            raise ValidationError({"timer": "No active timer found for this task."})
        now = timezone.now()
        elapsed = max(1, round((now - running.started_at).total_seconds() / 60))
        running.ended_at = now
        running.duration_minutes = elapsed
        running.is_running = False
        running.save(update_fields=["ended_at", "duration_minutes", "is_running"])
        total_mins = task.time_entries.aggregate(total=Sum("duration_minutes"))["total"] or 0
        task.actual_hours = round(total_mins / 60, 2)
        task.save(update_fields=["actual_hours", "updated_at"])
        return Response(TaskTimeEntrySerializer(running).data)


class TaskSLAView(APIView):
    def get(self, request, task_id):
        task = get_object_or_404(Task, pk=task_id)
        actor = resolve_chat_actor(request, task.organization_id)
        _assert_same_org(actor, task.organization_id)
        sla = TaskSLA.objects.filter(task=task).first()
        if not sla:
            return Response({"configured": False})
        return Response({"configured": True, **compute_sla_state(sla)})

    def put(self, request, task_id):
        task = get_object_or_404(Task, pk=task_id)
        actor = resolve_chat_actor(request, task.organization_id)
        _assert_same_org(actor, task.organization_id)
        target_hours = float(request.data.get("target_hours") or 24)
        if target_hours <= 0:
            raise ValidationError({"target_hours": "SLA target hours must be positive."})
        reminder_before = max(0, int(request.data.get("reminder_hours_before") or 4))
        now = timezone.now()
        sla, _ = TaskSLA.objects.update_or_create(
            task=task,
            defaults={
                "target_hours": target_hours,
                "reminder_hours_before": reminder_before,
                "started_at": now,
                "due_at": now + timedelta(hours=target_hours),
                "escalation_enabled": bool(request.data.get("escalation_enabled", True)),
                "reminder_sent_at": None,
                "breach_notified_at": None,
            },
        )
        return Response({"configured": True, **compute_sla_state(sla)})
