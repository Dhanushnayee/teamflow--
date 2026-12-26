"""Centralized Django ORM search service for Phase 12.

Uses MySQL-compatible ORM queries (Q objects, icontains, select_related,
prefetch_related, annotated counts, and DB-level slicing/pagination).
Designed behind clean category methods so a dedicated search engine can be
swapped in later without modifying views or frontend contracts.
"""

from datetime import date

from django.db.models import Case, Count, IntegerField, Q, Value, When
from django.utils import timezone

from apps.calendar_events.models import CalendarEvent, EventVisibility
from apps.chat.models import (
    Conversation,
    ConversationParticipant,
    Message,
    MessageAttachment,
)
from apps.notifications.models import Notification
from apps.organizations.models import Organization, OrganizationActivity, OrganizationMembership
from apps.projects.models import Project, ProjectActivity
from apps.tasks.models import Task, TaskActivity, TaskAttachment, TaskStatus
from apps.teams.models import Team, TeamActivity

from .filters import (
    parse_bool,
    parse_iso_date,
    parse_list,
    parse_pagination,
    parse_positive_int,
)
from .models import SearchHistory
from .permissions import can_view_employee_id

PRIORITY_WEIGHT = Case(
    When(priority="critical", then=Value(4)),
    When(priority="high", then=Value(3)),
    When(priority="medium", then=Value(2)),
    When(priority="low", then=Value(1)),
    default=Value(0),
    output_field=IntegerField(),
)


def _accessible_conversation_ids(actor):
    return ConversationParticipant.objects.filter(
        organization_membership_id=actor.id,
        is_active=True,
        conversation__organization_id=actor.organization_id,
        conversation__is_active=True,
    ).values_list("conversation_id", flat=True)


def _accessible_events_qs(actor):
    team_ids = actor.team_memberships.values_list("team_id", flat=True)
    return CalendarEvent.objects.filter(organization_id=actor.organization_id).filter(
        Q(visibility=EventVisibility.ORGANIZATION)
        | Q(created_by_id=actor.id)
        | Q(participants__organization_membership_id=actor.id)
        | Q(visibility=EventVisibility.TEAM, related_team_id__in=team_ids)
        | Q(visibility=EventVisibility.PROJECT)
    ).distinct()


def _snippet(text, query, radius=70):
    raw = str(text or "")
    if not query or len(raw) <= radius * 2:
        return raw[:180]
    idx = raw.lower().find(query.lower())
    if idx == -1:
        return raw[:180]
    start = max(0, idx - radius)
    end = min(len(raw), idx + len(query) + radius)
    prefix = "..." if start > 0 else ""
    suffix = "..." if end < len(raw) else ""
    return f"{prefix}{raw[start:end]}{suffix}"


def _record_history(actor, query, search_type):
    clean_q = (query or "").strip()
    if len(clean_q) < 2:
        return
    # Avoid duplicating the immediately preceding identical search
    latest = (
        SearchHistory.objects.filter(
            organization_membership_id=actor.id,
        )
        .order_by("-searched_at", "-id")
        .first()
    )
    if latest and latest.query.lower() == clean_q.lower() and latest.search_type == search_type:
        return
    SearchHistory.objects.create(
        organization_id=actor.organization_id,
        organization_membership_id=actor.id,
        query=clean_q[:200],
        search_type=search_type,
    )


def search_organizations(actor, query, limit=5):
    qs = Organization.objects.filter(id=actor.organization_id)
    if query:
        qs = qs.filter(
            Q(name__icontains=query)
            | Q(description__icontains=query)
            | Q(industry__icontains=query)
        )
    total = qs.count()
    items = [
        {
            "id": o.id,
            "type": "organizations",
            "title": o.name,
            "subtitle": o.industry or "Organization",
            "description": _snippet(o.description, query),
            "status": o.status,
            "url": "/organization",
        }
        for o in qs[:limit]
    ]
    return {"count": total, "results": items}


def search_projects(actor, query="", params=None, paginate=True):
    params = params or {}
    today = date.today()
    qs = (
        Project.objects.filter(organization_id=actor.organization_id)
        .select_related("manager", "manager__employee", "team")
        .annotate(
            total_tasks=Count("tasks", distinct=True),
            done_tasks=Count("tasks", filter=Q(tasks__status=TaskStatus.DONE), distinct=True),
        )
    )
    if query:
        qs = qs.filter(
            Q(name__icontains=query)
            | Q(project_key__icontains=query)
            | Q(description__icontains=query)
        )
    statuses = parse_list(params.get("status"))
    if statuses:
        qs = qs.filter(status__in=statuses)
    priorities = parse_list(params.get("priority"))
    if priorities:
        qs = qs.filter(priority__in=priorities)
    manager_id = parse_positive_int(params.get("manager") or params.get("project_manager"))
    if manager_id:
        qs = qs.filter(manager_id=manager_id)
    team_id = parse_positive_int(params.get("team"))
    if team_id:
        qs = qs.filter(team_id=team_id)
    start_date = parse_iso_date(params.get("start_date"))
    if start_date:
        qs = qs.filter(start_date__gte=start_date)
    end_date = parse_iso_date(params.get("end_date"))
    if end_date:
        qs = qs.filter(end_date__lte=end_date)
    deadline_from = parse_iso_date(params.get("deadline_from"))
    if deadline_from:
        qs = qs.filter(end_date__gte=deadline_from)
    deadline_to = parse_iso_date(params.get("deadline_to"))
    if deadline_to:
        qs = qs.filter(end_date__lte=deadline_to)
    if parse_bool(params.get("active_only")):
        qs = qs.filter(status="active")
    if parse_bool(params.get("completed_only")):
        qs = qs.filter(status="completed")
    if parse_bool(params.get("delayed_only")):
        qs = qs.filter(end_date__lt=today).exclude(status__in=["completed", "cancelled"])

    sort_by = params.get("sort_by") or "relevance"
    sort_order = params.get("sort_order") or "desc"
    prefix = "" if sort_order == "asc" else "-"
    if sort_by == "name":
        qs = qs.order_by(f"{prefix}name", "id")
    elif sort_by == "deadline":
        qs = qs.order_by(f"{prefix}end_date", "id")
    elif sort_by == "priority":
        qs = qs.annotate(p_weight=PRIORITY_WEIGHT).order_by(f"{prefix}p_weight", "id")
    elif sort_by == "created_at":
        qs = qs.order_by(f"{prefix}created_at", "id")
    else:
        qs = qs.order_by("-updated_at", "-id")

    min_progress = params.get("min_progress")
    max_progress = params.get("max_progress")
    page, page_size, offset = parse_pagination(params)
    rows = []
    for p in qs:
        progress = round((p.done_tasks / p.total_tasks) * 100, 1) if p.total_tasks else None
        if min_progress not in (None, "") and (progress is None or progress < float(min_progress)):
            continue
        if max_progress not in (None, "") and (progress is None or progress > float(max_progress)):
            continue
        rows.append(
            {
                "id": p.id,
                "type": "projects",
                "title": p.name,
                "project_key": p.project_key,
                "description": _snippet(p.description, query),
                "status": p.status,
                "priority": p.priority,
                "manager_name": p.manager.full_name if p.manager else "Unassigned",
                "team_name": p.team.name if p.team else None,
                "start_date": p.start_date.isoformat() if p.start_date else None,
                "end_date": p.end_date.isoformat() if p.end_date else None,
                "progress": progress,
                "url": f"/projects/{p.id}",
            }
        )
    if sort_by == "progress":
        rows.sort(
            key=lambda item: (-1 if item["progress"] is None else item["progress"]),
            reverse=(sort_order != "asc"),
        )
    total = len(rows)
    results = rows[offset : offset + page_size] if paginate else rows[:page_size]
    return {"count": total, "page": page, "page_size": page_size, "results": results}


def search_tasks(actor, query="", params=None, paginate=True):
    params = params or {}
    today = date.today()
    qs = (
        Task.objects.filter(organization_id=actor.organization_id)
        .select_related("project", "team", "assignee", "created_by")
        .prefetch_related("tag_assignments__tag")
    )
    if query:
        qs = qs.filter(
            Q(title__icontains=query)
            | Q(task_key__icontains=query)
            | Q(description__icontains=query)
            | Q(project__name__icontains=query)
        )
    project_id = parse_positive_int(params.get("project"))
    if project_id:
        qs = qs.filter(project_id=project_id)
    team_id = parse_positive_int(params.get("team"))
    if team_id:
        qs = qs.filter(team_id=team_id)
    assignee_id = parse_positive_int(params.get("assignee"))
    if assignee_id:
        qs = qs.filter(assignee_id=assignee_id)
    creator_id = parse_positive_int(params.get("creator"))
    if creator_id:
        qs = qs.filter(created_by_id=creator_id)
    statuses = parse_list(params.get("status"))
    if statuses:
        qs = qs.filter(status__in=statuses)
    priorities = parse_list(params.get("priority"))
    if priorities:
        qs = qs.filter(priority__in=priorities)
    due_from = parse_iso_date(params.get("due_from"))
    if due_from:
        qs = qs.filter(due_date__gte=due_from)
    due_to = parse_iso_date(params.get("due_to"))
    if due_to:
        qs = qs.filter(due_date__lte=due_to)
    created_from = parse_iso_date(params.get("created_from"))
    if created_from:
        qs = qs.filter(created_at__date__gte=created_from)
    created_to = parse_iso_date(params.get("created_to"))
    if created_to:
        qs = qs.filter(created_at__date__lte=created_to)
    if parse_bool(params.get("overdue")):
        qs = qs.filter(due_date__lt=today).exclude(status__in=[TaskStatus.DONE, TaskStatus.CANCELLED])
    if parse_bool(params.get("completed")):
        qs = qs.filter(status=TaskStatus.DONE)
    if parse_bool(params.get("unassigned")):
        qs = qs.filter(assignee__isnull=True)
    tags = parse_list(params.get("tags"))
    if tags:
        qs = qs.filter(tag_assignments__tag__name__in=tags).distinct()

    sort_by = params.get("sort_by") or "relevance"
    sort_order = params.get("sort_order") or "desc"
    prefix = "" if sort_order == "asc" else "-"
    if sort_by == "title":
        qs = qs.order_by(f"{prefix}title", "id")
    elif sort_by == "due_date":
        qs = qs.order_by(f"{prefix}due_date", "id")
    elif sort_by == "priority":
        qs = qs.annotate(p_weight=PRIORITY_WEIGHT).order_by(f"{prefix}p_weight", "id")
    elif sort_by == "status":
        qs = qs.order_by(f"{prefix}status", "id")
    elif sort_by == "created_at":
        qs = qs.order_by(f"{prefix}created_at", "id")
    else:
        qs = qs.order_by(f"{prefix}updated_at", "-id")

    total = qs.count()
    page, page_size, offset = parse_pagination(params)
    sliced = qs[offset : offset + page_size] if paginate else qs[:page_size]
    results = [
        {
            "id": t.id,
            "type": "tasks",
            "title": t.title,
            "task_key": t.task_key,
            "status": t.status,
            "priority": t.priority,
            "assignee_name": t.assignee.full_name if t.assignee else "Unassigned",
            "project_name": t.project.name if t.project else None,
            "project_id": t.project_id,
            "team_name": t.team.name if t.team else None,
            "due_date": t.due_date.isoformat() if t.due_date else None,
            "is_overdue": bool(
                t.due_date
                and t.due_date < today
                and t.status not in {TaskStatus.DONE, TaskStatus.CANCELLED}
            ),
            "tags": [ta.tag.name for ta in t.tag_assignments.all()],
            "url": f"/tasks/{t.id}",
        }
        for t in sliced
    ]
    return {"count": total, "page": page, "page_size": page_size, "results": results}


def search_teams(actor, query="", params=None, paginate=True):
    params = params or {}
    qs = (
        Team.objects.filter(organization_id=actor.organization_id)
        .select_related("leader", "leader__employee")
        .annotate(member_count=Count("memberships", distinct=True))
    )
    if query:
        qs = qs.filter(
            Q(name__icontains=query)
            | Q(department__icontains=query)
            | Q(description__icontains=query)
        )
    department = params.get("department")
    if department:
        qs = qs.filter(department__icontains=department)
    leader_id = parse_positive_int(params.get("leader"))
    if leader_id:
        qs = qs.filter(leader_id=leader_id)
    status = params.get("status")
    if status:
        qs = qs.filter(status=status)
    min_size = parse_positive_int(params.get("min_size"))
    if min_size is not None:
        qs = qs.filter(member_count__gte=min_size)
    max_size = parse_positive_int(params.get("max_size"))
    if max_size is not None:
        qs = qs.filter(member_count__lte=max_size)

    sort_by = params.get("sort_by") or "relevance"
    sort_order = params.get("sort_order") or "asc"
    prefix = "" if sort_order == "asc" else "-"
    if sort_by == "member_count":
        qs = qs.order_by(f"{prefix}member_count", "name")
    elif sort_by == "created_at":
        qs = qs.order_by(f"{prefix}created_at", "id")
    else:
        qs = qs.order_by(f"{prefix}name", "id")

    total = qs.count()
    page, page_size, offset = parse_pagination(params)
    sliced = qs[offset : offset + page_size] if paginate else qs[:page_size]
    results = [
        {
            "id": team.id,
            "type": "teams",
            "title": team.name,
            "department": team.department,
            "leader_name": team.leader.full_name if team.leader else "Unassigned",
            "member_count": team.member_count,
            "status": team.status,
            "url": f"/teams/{team.id}",
        }
        for team in sliced
    ]
    return {"count": total, "page": page, "page_size": page_size, "results": results}


def search_employees(actor, query="", params=None, paginate=True):
    params = params or {}
    qs = OrganizationMembership.objects.filter(
        organization_id=actor.organization_id
    ).select_related("employee").prefetch_related("team_memberships__team")
    if query:
        q_filter = (
            Q(employee__first_name__icontains=query)
            | Q(employee__last_name__icontains=query)
            | Q(employee__username__icontains=query)
            | Q(job_title__icontains=query)
            | Q(department__icontains=query)
            | Q(employee__email__icontains=query)
        )
        if actor.role in {"organization_admin", "project_manager", "team_lead"}:
            q_filter |= Q(employee_code__icontains=query)
        qs = qs.filter(q_filter)
    department = params.get("department")
    if department:
        qs = qs.filter(department__icontains=department)
    job_title = params.get("job_title")
    if job_title:
        qs = qs.filter(job_title__icontains=job_title)
    team_id = parse_positive_int(params.get("team"))
    if team_id:
        qs = qs.filter(team_memberships__team_id=team_id).distinct()
    status = params.get("status")
    if status:
        qs = qs.filter(status=status)
    roles = parse_list(params.get("role"))
    if roles:
        qs = qs.filter(role__in=roles)
    joined_from = parse_iso_date(params.get("joined_from"))
    if joined_from:
        qs = qs.filter(joined_at__gte=joined_from)
    joined_to = parse_iso_date(params.get("joined_to"))
    if joined_to:
        qs = qs.filter(joined_at__lte=joined_to)

    sort_by = params.get("sort_by") or "full_name"
    sort_order = params.get("sort_order") or "asc"
    prefix = "" if sort_order == "asc" else "-"
    order_field_map = {
        "joined_at": "joined_at",
        "department": "department",
        "role": "role",
        "full_name": "employee__first_name",
    }
    if sort_by in order_field_map:
        qs = qs.order_by(f"{prefix}{order_field_map[sort_by]}", "id")
    else:
        qs = qs.order_by("employee__first_name", "id")

    total = qs.count()
    page, page_size, offset = parse_pagination(params)
    sliced = qs[offset : offset + page_size] if paginate else qs[:page_size]
    results = [
        {
            "id": emp.id,
            "type": "employees",
            "title": emp.full_name,
            "job_title": emp.job_title,
            "department": emp.department,
            "role": emp.role,
            "status": emp.status,
            "employee_id": emp.employee_code if can_view_employee_id(actor, emp) else None,
            "joined_at": emp.joined_at.isoformat() if emp.joined_at else None,
            "teams": [tm.team.name for tm in emp.team_memberships.all()],
            "url": f"/organization/employees/{emp.id}",
        }
        for emp in sliced
    ]
    return {"count": total, "page": page, "page_size": page_size, "results": results}


def search_conversations(actor, query="", limit=10):
    conv_ids = _accessible_conversation_ids(actor)
    qs = Conversation.objects.filter(id__in=conv_ids)
    if query:
        qs = qs.filter(Q(name__icontains=query) | Q(description__icontains=query))
    total = qs.count()
    items = [
        {
            "id": c.id,
            "type": "conversations",
            "title": c.name or f"{c.conversation_type.title()} Conversation",
            "conversation_type": c.conversation_type,
            "description": _snippet(c.description, query),
            "url": f"/messages/{c.id}",
        }
        for c in qs.order_by("-updated_at")[:limit]
    ]
    return {"count": total, "results": items}


def search_messages(actor, query="", params=None, paginate=True):
    params = params or {}
    conv_ids = _accessible_conversation_ids(actor)
    qs = (
        Message.objects.filter(conversation_id__in=conv_ids, deleted_at__isnull=True)
        .select_related("sender", "conversation")
        .annotate(attachment_count=Count("attachments"))
    )
    if query:
        qs = qs.filter(content__icontains=query)
    conv_id = parse_positive_int(params.get("conversation"))
    if conv_id:
        qs = qs.filter(conversation_id=conv_id)
    sender_id = parse_positive_int(params.get("sender"))
    if sender_id:
        qs = qs.filter(sender_id=sender_id)
    msg_type = params.get("message_type")
    if msg_type:
        qs = qs.filter(message_type=msg_type.upper())
    if parse_bool(params.get("has_attachments")):
        qs = qs.filter(attachment_count__gt=0)
    date_from = parse_iso_date(params.get("date_from"))
    if date_from:
        qs = qs.filter(created_at__date__gte=date_from)
    date_to = parse_iso_date(params.get("date_to"))
    if date_to:
        qs = qs.filter(created_at__date__lte=date_to)

    qs = qs.order_by("-created_at", "-id")
    total = qs.count()
    page, page_size, offset = parse_pagination(params)
    sliced = qs[offset : offset + page_size] if paginate else qs[:page_size]
    results = [
        {
            "id": m.id,
            "type": "messages",
            "title": m.conversation.name or "Direct Conversation",
            "snippet": _snippet(m.content, query),
            "sender_name": m.sender.full_name if m.sender else "System",
            "conversation_id": m.conversation_id,
            "conversation_name": m.conversation.name or "Direct Conversation",
            "message_type": m.message_type,
            "has_attachments": m.attachment_count > 0,
            "created_at": m.created_at.isoformat(),
            "url": f"/messages/{m.conversation_id}",
        }
        for m in sliced
    ]
    return {"count": total, "page": page, "page_size": page_size, "results": results}


def search_meetings(actor, query="", params=None, paginate=True):
    params = params or {}
    qs = _accessible_events_qs(actor).select_related("related_project", "related_team")
    if query:
        qs = qs.filter(
            Q(title__icontains=query)
            | Q(description__icontains=query)
            | Q(agenda__icontains=query)
            | Q(location__icontains=query)
        )
    event_type = params.get("event_type")
    if event_type:
        qs = qs.filter(event_type=event_type.upper())
    status = params.get("status")
    if status:
        qs = qs.filter(status=status.upper())
    project_id = parse_positive_int(params.get("project"))
    if project_id:
        qs = qs.filter(related_project_id=project_id)
    team_id = parse_positive_int(params.get("team"))
    if team_id:
        qs = qs.filter(related_team_id=team_id)
    date_from = parse_iso_date(params.get("date_from"))
    if date_from:
        qs = qs.filter(start_datetime__date__gte=date_from)
    date_to = parse_iso_date(params.get("date_to"))
    if date_to:
        qs = qs.filter(start_datetime__date__lte=date_to)

    qs = qs.order_by("-start_datetime", "-id")
    total = qs.count()
    page, page_size, offset = parse_pagination(params)
    sliced = qs[offset : offset + page_size] if paginate else qs[:page_size]
    results = [
        {
            "id": ev.id,
            "type": "meetings",
            "title": ev.title,
            "event_type": ev.event_type,
            "status": ev.status,
            "start_datetime": ev.start_datetime.isoformat(),
            "related_project_name": ev.related_project.name if ev.related_project else None,
            "related_team_name": ev.related_team.name if ev.related_team else None,
            "url": f"/calendar/events/{ev.id}",
        }
        for ev in sliced
    ]
    return {"count": total, "page": page, "page_size": page_size, "results": results}


def search_files(actor, query="", params=None, paginate=True):
    params = params or {}
    file_type = (params.get("file_type") or "").strip().lower()
    uploader_id = parse_positive_int(params.get("uploader"))
    project_id = parse_positive_int(params.get("project"))
    task_id = parse_positive_int(params.get("task"))
    conv_id = parse_positive_int(params.get("conversation"))
    date_from = parse_iso_date(params.get("date_from"))
    date_to = parse_iso_date(params.get("date_to"))

    results = []

    if not conv_id:
        t_qs = TaskAttachment.objects.filter(
            task__organization_id=actor.organization_id
        ).select_related("task", "task__project", "uploaded_by")
        if query:
            t_qs = t_qs.filter(
                Q(original_filename__icontains=query) | Q(task__title__icontains=query)
            )
        if file_type:
            t_qs = t_qs.filter(original_filename__iendswith=file_type.lstrip("."))
        if uploader_id:
            t_qs = t_qs.filter(uploaded_by_id=uploader_id)
        if project_id:
            t_qs = t_qs.filter(task__project_id=project_id)
        if task_id:
            t_qs = t_qs.filter(task_id=task_id)
        if date_from:
            t_qs = t_qs.filter(uploaded_at__date__gte=date_from)
        if date_to:
            t_qs = t_qs.filter(uploaded_at__date__lte=date_to)
        for att in t_qs[:100]:
            results.append(
                {
                    "id": f"task-{att.id}",
                    "type": "files",
                    "source": "task",
                    "title": att.original_filename,
                    "original_filename": att.original_filename,
                    "file_type": att.original_filename.rsplit(".", 1)[-1].lower() if "." in att.original_filename else "file",
                    "file_size": att.file_size,
                    "uploaded_by_name": att.uploaded_by.full_name if att.uploaded_by else "Member",
                    "uploaded_at": att.uploaded_at.isoformat(),
                    "related_label": att.task.task_key,
                    "url": f"/tasks/{att.task_id}",
                    "download_url": f"/api/tasks/{att.task_id}/attachments/{att.id}/download/",
                }
            )

    if not task_id and not project_id:
        accessible_ids = _accessible_conversation_ids(actor)
        c_qs = MessageAttachment.objects.filter(
            message__conversation_id__in=accessible_ids,
            message__deleted_at__isnull=True,
        ).select_related("message", "message__conversation", "uploaded_by")
        if query:
            c_qs = c_qs.filter(original_filename__icontains=query)
        if file_type:
            c_qs = c_qs.filter(
                Q(mime_type__icontains=file_type)
                | Q(original_filename__iendswith=file_type.lstrip("."))
            )
        if uploader_id:
            c_qs = c_qs.filter(uploaded_by_id=uploader_id)
        if conv_id:
            c_qs = c_qs.filter(message__conversation_id=conv_id)
        if date_from:
            c_qs = c_qs.filter(uploaded_at__date__gte=date_from)
        if date_to:
            c_qs = c_qs.filter(uploaded_at__date__lte=date_to)
        for att in c_qs[:100]:
            results.append(
                {
                    "id": f"chat-{att.id}",
                    "type": "files",
                    "source": "chat",
                    "title": att.original_filename,
                    "original_filename": att.original_filename,
                    "file_type": att.mime_type or "file",
                    "file_size": att.file_size,
                    "uploaded_by_name": att.uploaded_by.full_name if att.uploaded_by else "Member",
                    "uploaded_at": att.uploaded_at.isoformat(),
                    "related_label": att.message.conversation.name or "Direct Conversation",
                    "url": f"/messages/{att.message.conversation_id}",
                    "download_url": f"/api/chat/attachments/{att.id}/",
                }
            )

    results.sort(key=lambda r: r["uploaded_at"], reverse=True)
    total = len(results)
    page, page_size, offset = parse_pagination(params)
    sliced = results[offset : offset + page_size] if paginate else results[:page_size]
    return {"count": total, "page": page, "page_size": page_size, "results": sliced}


def search_notifications(actor, query="", limit=10):
    qs = Notification.objects.filter(
        organization_id=actor.organization_id,
        recipient_id=actor.id,
    )
    if query:
        qs = qs.filter(Q(title__icontains=query) | Q(message__icontains=query))
    total = qs.count()
    items = [
        {
            "id": n.id,
            "type": "notifications",
            "title": n.title,
            "description": _snippet(n.message, query),
            "category": n.category,
            "created_at": n.created_at.isoformat(),
            "url": n.action_url or "/notifications",
        }
        for n in qs.order_by("-created_at")[:limit]
    ]
    return {"count": total, "results": items}


def search_activity(actor, query="", limit=10):
    items = []
    for act in TaskActivity.objects.filter(
        task__organization_id=actor.organization_id,
        description__icontains=query,
    ).select_related("task", "actor")[:limit]:
        items.append(
            {
                "id": f"task-act-{act.id}",
                "type": "activity",
                "title": act.description,
                "actor_name": act.actor.full_name if act.actor else "System",
                "created_at": act.created_at.isoformat(),
                "url": f"/tasks/{act.task_id}",
            }
        )
    for act in ProjectActivity.objects.filter(
        project__organization_id=actor.organization_id,
        description__icontains=query,
    ).select_related("project", "actor")[:limit]:
        items.append(
            {
                "id": f"proj-act-{act.id}",
                "type": "activity",
                "title": act.description,
                "actor_name": act.actor.full_name if act.actor else "System",
                "created_at": act.created_at.isoformat(),
                "url": f"/projects/{act.project_id}/activity",
            }
        )
    for act in TeamActivity.objects.filter(
        team__organization_id=actor.organization_id,
        description__icontains=query,
    ).select_related("team", "actor")[:limit]:
        items.append(
            {
                "id": f"team-act-{act.id}",
                "type": "activity",
                "title": act.description,
                "actor_name": act.actor.full_name if act.actor else "System",
                "created_at": act.created_at.isoformat(),
                "url": f"/teams/{act.team_id}",
            }
        )
    for act in OrganizationActivity.objects.filter(
        organization_id=actor.organization_id,
        description__icontains=query,
    ).select_related("actor")[:limit]:
        items.append(
            {
                "id": f"org-act-{act.id}",
                "type": "activity",
                "title": act.description,
                "actor_name": act.actor.full_name if act.actor else "System",
                "created_at": act.created_at.isoformat(),
                "url": "/activity",
            }
        )
    items.sort(key=lambda r: r["created_at"], reverse=True)
    return {"count": len(items), "results": items[:limit]}


def global_search(actor, query, record_history=True, per_category=5):
    if record_history and query:
        _record_history(actor, query, "all")
    categories = {
        "projects": search_projects(actor, query, {"page_size": per_category}, paginate=False),
        "tasks": search_tasks(actor, query, {"page_size": per_category}, paginate=False),
        "teams": search_teams(actor, query, {"page_size": per_category}, paginate=False),
        "employees": search_employees(actor, query, {"page_size": per_category}, paginate=False),
        "organizations": search_organizations(actor, query, limit=per_category),
        "conversations": search_conversations(actor, query, limit=per_category),
        "messages": search_messages(actor, query, {"page_size": per_category}, paginate=False),
        "meetings": search_meetings(actor, query, {"page_size": per_category}, paginate=False),
        "files": search_files(actor, query, {"page_size": per_category}, paginate=False),
        "notifications": search_notifications(actor, query, limit=per_category),
        "activity": search_activity(actor, query, limit=per_category),
    }
    total_count = sum(section["count"] for section in categories.values())
    return {
        "query": query,
        "total_count": total_count,
        "generated_at": timezone.now().isoformat(),
        "categories": categories,
    }


def search_suggestions(actor, query):
    data = global_search(actor, query, record_history=False, per_category=4)
    recent = list(
        SearchHistory.objects.filter(organization_membership_id=actor.id)
        .values("id", "query", "search_type", "searched_at")[:6]
    )
    return {
        "query": query,
        "total_count": data["total_count"],
        "suggestions": {
            key: data["categories"][key]["results"]
            for key in ("projects", "tasks", "teams", "employees", "messages", "meetings", "files")
        },
        "recent_searches": recent,
    }
