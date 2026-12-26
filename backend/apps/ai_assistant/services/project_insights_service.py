"""AI Project Intelligence clearly separating verified facts, metrics, interpretations, and suggestions."""
from django.utils import timezone
from rest_framework.exceptions import NotFound

from apps.ai_assistant.services.gemini_service import generate_text
from apps.ai_assistant.services.prompt_builder import SYSTEM_GUARD, build_context_prompt
from apps.ai_assistant.services.response_validator import sanitize_ai_text
from apps.projects.models import Project
from apps.tasks.models import Task


def build_project_metrics(actor, project_id: int) -> dict:
    project = Project.objects.filter(pk=project_id, organization_id=actor.organization_id).first()
    if not project:
        raise NotFound("Project not found.")
    qs = Task.objects.filter(project_id=project.id, organization_id=actor.organization_id)
    total = qs.count()
    done = qs.filter(status="done").count()
    today = timezone.now().date()
    overdue = qs.filter(due_date__lt=today).exclude(status__in=["done", "cancelled"]).count()
    critical = qs.filter(priority__in=["urgent", "critical"]).exclude(status__in=["done", "cancelled"]).count()
    completion_rate = round((done / total) * 100, 1) if total else 0.0
    return {
        "verified_facts": {
            "project_id": project.id,
            "project_name": project.name,
            "status": project.status,
            "total_tasks": total,
            "completed_tasks": done,
        },
        "calculated_metrics": {
            "completion_rate_pct": completion_rate,
            "overdue_tasks": overdue,
            "critical_open_tasks": critical,
        },
    }


def analyze_project(actor, project_id: int, *, client_override=None) -> dict:
    metrics = build_project_metrics(actor, project_id)
    prompt = build_context_prompt(
        "Analyze project health, bottlenecks, deadline risks, and next steps.",
        metrics,
        instruction="Separate AI Interpretations and Suggestions clearly. Never present predictions as guaranteed outcomes.",
    )
    res = generate_text(prompt, system_instruction=SYSTEM_GUARD, client_override=client_override)
    return {
        **metrics,
        "ai_interpretation": sanitize_ai_text(res["text"]),
        "disclaimer": "AI interpretations and risk notes are suggestions based solely on current database records.",
        "model": res["model"],
    }
