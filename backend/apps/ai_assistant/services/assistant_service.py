"""General AI Assistant orchestration reusing authorized TeamFlow records."""
from apps.ai_assistant.models import AIConversation, AIMessage, AIUsageLog
from apps.ai_assistant.services.gemini_service import generate_text
from apps.ai_assistant.services.prompt_builder import SYSTEM_GUARD, build_context_prompt
from apps.ai_assistant.services.response_validator import sanitize_ai_text
from apps.projects.models import Project
from apps.tasks.models import Task


def collect_org_context(actor) -> dict:
    tasks = list(
        Task.objects.filter(organization_id=actor.organization_id)
        .values("id", "task_key", "title", "status", "priority", "due_date", "project_id")[:25]
    )
    projects = list(
        Project.objects.filter(organization_id=actor.organization_id)
        .values("id", "name", "status")[:15]
    )
    return {
        "organization_id": actor.organization_id,
        "actor_role": actor.role,
        "projects": projects,
        "recent_tasks": tasks,
    }


def send_chat_message(conversation: AIConversation, actor, prompt: str, *, client_override=None) -> dict:
    clean_prompt = sanitize_ai_text(prompt, 4000)
    user_msg = AIMessage.objects.create(
        conversation=conversation,
        role=AIMessage.ROLE_USER,
        content=clean_prompt,
    )
    context = collect_org_context(actor)
    full_prompt = build_context_prompt(
        clean_prompt,
        context,
        instruction="Answer the user's question concisely using only verified TeamFlow data.",
    )
    try:
        result = generate_text(
            full_prompt,
            system_instruction=SYSTEM_GUARD,
            client_override=client_override,
        )
        AIUsageLog.objects.create(
            user=actor,
            organization=actor.organization,
            feature="chat",
            provider="gemini",
            model=result["model"],
            input_tokens=result["input_tokens"],
            output_tokens=result["output_tokens"],
            request_status=AIUsageLog.STATUS_SUCCESS,
            estimated_cost=result["estimated_cost"],
            latency_ms=result["latency_ms"],
        )
        assistant_msg = AIMessage.objects.create(
            conversation=conversation,
            role=AIMessage.ROLE_ASSISTANT,
            content=sanitize_ai_text(result["text"]),
            metadata={"model": result["model"], "tokens": result["input_tokens"] + result["output_tokens"]},
        )
        conversation.save(update_fields=["updated_at"])
        return {"user_message": user_msg, "assistant_message": assistant_msg}
    except Exception as exc:
        AIUsageLog.objects.create(
            user=actor,
            organization=actor.organization,
            feature="chat",
            provider="gemini",
            request_status=AIUsageLog.STATUS_ERROR,
            error_code=getattr(exc, "error_code", "ERROR"),
        )
        raise
