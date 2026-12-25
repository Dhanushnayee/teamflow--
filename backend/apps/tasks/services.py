import os
from django.db.models import Max
from django.utils import timezone

from .models import (
    ALLOWED_ATTACHMENT_EXTENSIONS,
    MAX_ATTACHMENT_BYTES,
    Task,
    TaskActivity,
    TaskStatus,
)


def record_task_activity(task, action, description, actor=None):
    return TaskActivity.objects.create(
        task=task,
        actor=actor,
        action=action,
        description=description[:255],
    )


def generate_task_key(project):
    prefix = (project.project_key or "TASK").strip().upper()
    existing_keys = list(
        Task.objects.filter(organization_id=project.organization_id, task_key__startswith=f"{prefix}-")
        .values_list("task_key", flat=True)
    )
    max_num = 0
    for key in existing_keys:
        suffix = key[len(prefix) + 1 :]
        if suffix.isdigit():
            max_num = max(max_num, int(suffix))
    return f"{prefix}-{max_num + 1:03d}"


def next_column_position(organization_id, status):
    max_pos = (
        Task.objects.filter(organization_id=organization_id, status=status)
        .aggregate(max_pos=Max("position"))
        .get("max_pos")
    )
    return (max_pos + 1) if max_pos is not None else 0


def is_task_overdue(task, today=None):
    ref_date = today or timezone.now().date()
    return (
        bool(task.due_date)
        and task.due_date < ref_date
        and task.status not in (TaskStatus.DONE, TaskStatus.CANCELLED)
    )


def validate_attachment_file(uploaded_file):
    if not uploaded_file:
        return "A file is required."
    ext = os.path.splitext(uploaded_file.name or "")[1].lower()
    if ext not in ALLOWED_ATTACHMENT_EXTENSIONS:
        allowed_list = ", ".join(sorted(ALLOWED_ATTACHMENT_EXTENSIONS))
        return f"File type '{ext or 'unknown'}' is not allowed. Allowed: {allowed_list}."
    if uploaded_file.size > MAX_ATTACHMENT_BYTES:
        return "File size exceeds the 5 MB maximum limit."
    return None
