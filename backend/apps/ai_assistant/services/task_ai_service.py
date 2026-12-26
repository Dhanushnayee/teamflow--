"""Natural-language task parsing, preview validation, and execution via existing Task model."""
from apps.ai_assistant.services.gemini_service import generate_text
from apps.ai_assistant.services.prompt_builder import SYSTEM_GUARD, build_context_prompt
from apps.ai_assistant.services.response_validator import parse_json_payload, sanitize_ai_text
from apps.organizations.models import OrganizationMembership
from apps.projects.models import Project
from apps.tasks.models import Task
from apps.teams.models import Team

VALID_PRIORITIES = {"low", "medium", "high", "urgent", "critical"}


def parse_task_intent(actor, user_text: str, *, client_override=None) -> dict:
    projects = list(Project.objects.filter(organization_id=actor.organization_id).values("id", "name")[:20])
    teams = list(Team.objects.filter(organization_id=actor.organization_id).values("id", "name")[:20])
    members = [
        {"id": m.id, "full_name": m.full_name}
        for m in OrganizationMembership.objects.filter(organization_id=actor.organization_id)
        .select_related("employee")[:30]
    ]
    prompt = build_context_prompt(
        user_text,
        {"projects": projects, "teams": teams, "members": members},
        instruction=(
            "Extract a task creation draft as JSON with keys: title, description, priority "
            "(low/medium/high/urgent), project_id (integer or null), team_id (integer or null), "
            "assignee_id (integer or null), due_date (YYYY-MM-DD or null), estimated_hours (number or null), "
            "subtasks (array of strings)."
        ),
    )
    res = generate_text(prompt, system_instruction=SYSTEM_GUARD, client_override=client_override)
    parsed = parse_json_payload(res["text"], required_keys=["title"])
    return validate_task_preview(actor, parsed)


def validate_task_preview(actor, draft: dict) -> dict:
    missing = []
    title = sanitize_ai_text(draft.get("title", ""), 200)
    if not title:
        missing.append("title")

    priority = str(draft.get("priority") or "medium").lower()
    if priority == "critical":
        priority = "urgent"
    if priority not in VALID_PRIORITIES:
        priority = "medium"

    project_id = draft.get("project_id") or draft.get("project")
    project = Project.objects.filter(pk=project_id, organization_id=actor.organization_id).first() if project_id else None
    if not project:
        missing.append("project")

    team_id = draft.get("team_id") or draft.get("team")
    team = Team.objects.filter(pk=team_id, organization_id=actor.organization_id).first() if team_id else None

    assignee_id = draft.get("assignee_id") or draft.get("assignee")
    assignee = (
        OrganizationMembership.objects.filter(pk=assignee_id, organization_id=actor.organization_id).first()
        if assignee_id
        else None
    )

    return {
        "valid": len(missing) == 0,
        "missing_fields": missing,
        "preview": {
            "title": title,
            "description": sanitize_ai_text(draft.get("description", ""), 4000),
            "priority": priority,
            "project": project.id if project else None,
            "project_name": project.name if project else None,
            "team": team.id if team else None,
            "team_name": team.name if team else None,
            "assignee": assignee.id if assignee else None,
            "assignee_name": assignee.full_name if assignee else None,
            "due_date": draft.get("due_date") or None,
            "estimated_hours": draft.get("estimated_hours") or None,
            "subtasks": [sanitize_ai_text(s, 180) for s in (draft.get("subtasks") or []) if str(s).strip()][:10],
        },
    }


def execute_confirmed_task(actor, preview: dict, confirmed: bool) -> Task:
    if not confirmed:
        raise ValueError("Explicit user confirmation is required before creating a task.")
    checked = validate_task_preview(actor, preview)
    if not checked["valid"]:
        raise ValueError(f"Missing required fields: {', '.join(checked['missing_fields'])}")
    p = checked["preview"]
    return Task.objects.create(
        organization_id=actor.organization_id,
        project_id=p["project"],
        team_id=p["team"],
        assignee_id=p["assignee"],
        title=p["title"],
        description=p["description"],
        priority=p["priority"],
        due_date=p["due_date"],
        estimated_hours=p["estimated_hours"],
        status="todo",
    )
