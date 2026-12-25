from django.utils import timezone

from .models import MilestoneStatus, ProjectActivity, ProjectStatus


def record_project_activity(
    project, action, description, actor=None, actor_name="Alex Rivera"
):
    return ProjectActivity.objects.create(
        project=project,
        actor=actor,
        actor_name=actor_name[:120],
        action=action,
        description=description[:255],
    )


def calculate_project_progress(project):
    """
    Calculates real task-based progress using Phase 7 Task records when available.
    """
    milestones = list(project.milestones.all())
    completed_milestones = sum(
        1 for m in milestones if m.status == MilestoneStatus.COMPLETED
    )
    total_tasks = 0
    completed_tasks = 0
    overdue_tasks = 0
    pending_tasks = 0
    task_module_ready = False
    ref_date = timezone.now().date()

    if hasattr(project, "tasks"):
        task_module_ready = True
        active_tasks = [t for t in project.tasks.all() if t.status != "cancelled"]
        total_tasks = len(active_tasks)
        completed_tasks = sum(1 for t in active_tasks if t.status == "done")
        pending_tasks = total_tasks - completed_tasks
        overdue_tasks = sum(
            1 for t in active_tasks if t.due_date and t.due_date < ref_date and t.status != "done"
        )

    progress_percent = round((completed_tasks / total_tasks) * 100) if total_tasks > 0 else None
    progress_status = (
        "completed" if progress_percent == 100
        else "in_progress" if progress_percent is not None
        else "not_started"
    )

    return {
        "project_id": project.id,
        "project_key": project.project_key,
        "project_name": project.name,
        "task_module_ready": task_module_ready,
        "progress_available": total_tasks > 0,
        "progress_percent": progress_percent,
        "progress_status": progress_status,
        "message": (
            f"{completed_tasks} of {total_tasks} active tasks completed."
            if total_tasks > 0
            else "No active tasks assigned to this project yet."
        ),
        "tasks": {
            "total": total_tasks,
            "completed": completed_tasks,
            "pending": pending_tasks,
            "overdue": overdue_tasks,
        },
        "milestones": {
            "total": len(milestones),
            "completed": completed_milestones,
            "in_progress": sum(
                1 for m in milestones if m.status == MilestoneStatus.IN_PROGRESS
            ),
            "delayed": sum(
                1 for m in milestones if m.status == MilestoneStatus.DELAYED
            ),
        },
    }


def is_project_overdue(project, today=None):
    ref_date = today or timezone.now().date()
    return (
        bool(project.end_date)
        and project.end_date < ref_date
        and project.status not in (ProjectStatus.COMPLETED, ProjectStatus.CANCELLED)
    )
