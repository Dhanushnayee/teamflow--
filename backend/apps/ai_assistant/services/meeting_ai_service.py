"""AI meeting assistant helpers (all outputs remain drafts until user review)."""
from apps.ai_assistant.services.gemini_service import generate_text
from apps.ai_assistant.services.prompt_builder import SYSTEM_GUARD, build_context_prompt
from apps.ai_assistant.services.response_validator import sanitize_ai_text
from apps.calendar_events.models import CalendarEvent


def summarize_meeting(actor, meeting_id: int, *, client_override=None) -> dict:
    meeting = CalendarEvent.objects.get(pk=meeting_id, organization_id=actor.organization_id)
    context = {
        "meeting_id": meeting.id,
        "title": meeting.title,
        "description": meeting.description,
        "agenda": meeting.agenda,
        "status": meeting.status,
    }
    prompt = build_context_prompt(
        "Summarize this meeting into Summary, Key Discussion Points, Decisions, Action Items, Risks/Blockers, and Next Steps. Do not invent facts.",
        context,
    )
    res = generate_text(prompt, system_instruction=SYSTEM_GUARD, client_override=client_override)
    return {"draft": True, "summary": sanitize_ai_text(res["text"]), "model": res["model"]}


def generate_meeting_agenda(actor, meeting_id: int, topics: str = "", *, client_override=None) -> dict:
    meeting = CalendarEvent.objects.get(pk=meeting_id, organization_id=actor.organization_id)
    context = {"title": meeting.title, "description": meeting.description, "existing_agenda": meeting.agenda}
    prompt = build_context_prompt(
        topics or f"Prepare a structured agenda for {meeting.title}.",
        context,
        instruction="Produce a time-boxed draft agenda. Mark it strictly as a draft suggestion.",
    )
    res = generate_text(prompt, system_instruction=SYSTEM_GUARD, client_override=client_override)
    return {"draft": True, "agenda": sanitize_ai_text(res["text"]), "model": res["model"]}
