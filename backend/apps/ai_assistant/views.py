"""DRF API views for Phase 17 AI-Powered TeamFlow Assistant."""
import os

from django.conf import settings
from django.db.models import Sum
from rest_framework import status
from rest_framework.exceptions import NotFound
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.ai_assistant.models import AIConversation, AIUsageLog
from apps.ai_assistant.permissions import (
    assert_conversation_owner,
    check_user_rate_limit,
    resolve_actor,
)
from apps.ai_assistant.serializers import (
    AIConversationDetailSerializer,
    AIConversationSerializer,
    AIMessageSerializer,
    AIUsageLogSerializer,
)
from apps.ai_assistant.services.assistant_service import send_chat_message
from apps.ai_assistant.services.document_ai_service import summarize_document
from apps.ai_assistant.services.gemini_service import (
    GeminiServiceError,
    generate_text,
    get_configured_model,
    is_ai_enabled,
)
from apps.ai_assistant.services.meeting_ai_service import generate_meeting_agenda, summarize_meeting
from apps.ai_assistant.services.prompt_builder import SYSTEM_GUARD, wrap_untrusted
from apps.ai_assistant.services.project_insights_service import analyze_project, build_project_metrics
from apps.ai_assistant.services.task_ai_service import (
    execute_confirmed_task,
    parse_task_intent,
    validate_task_preview,
)


def _handle_gemini_error(exc: GeminiServiceError):
    return Response(
        {"status": "error", "code": exc.error_code, "message": exc.message},
        status=exc.status_code,
    )


class AIStatusView(APIView):
    def get(self, request):
        resolve_actor(request)
        api_key = getattr(settings, "GEMINI_API_KEY", "") or os.environ.get("GEMINI_API_KEY", "")
        enabled = is_ai_enabled()
        return Response(
            {
                "enabled": enabled,
                "configured": bool(enabled and api_key),
                "model": get_configured_model(),
            }
        )


class AIConversationListCreateView(APIView):
    def get(self, request):
        actor = resolve_actor(request)
        qs = AIConversation.objects.filter(
            organization_id=actor.organization_id, user_id=actor.id
        )
        return Response({"count": qs.count(), "results": AIConversationSerializer(qs, many=True).data})

    def post(self, request):
        actor = resolve_actor(request)
        title = str(request.data.get("title") or "New AI Conversation").strip()[:180]
        scope = str(request.data.get("context_scope") or "general").strip()[:40]
        conv = AIConversation.objects.create(
            user=actor, organization=actor.organization, title=title, context_scope=scope
        )
        return Response(AIConversationDetailSerializer(conv).data, status=status.HTTP_201_CREATED)


class AIConversationDetailView(APIView):
    def _get(self, pk, actor):
        conv = AIConversation.objects.filter(pk=pk).first()
        if not conv:
            raise NotFound("AI conversation not found.")
        assert_conversation_owner(conv, actor)
        return conv

    def get(self, request, pk):
        actor = resolve_actor(request)
        return Response(AIConversationDetailSerializer(self._get(pk, actor)).data)

    def patch(self, request, pk):
        actor = resolve_actor(request)
        conv = self._get(pk, actor)
        if "title" in request.data:
            conv.title = str(request.data["title"]).strip()[:180] or conv.title
            conv.save(update_fields=["title", "updated_at"])
        return Response(AIConversationDetailSerializer(conv).data)

    def delete(self, request, pk):
        actor = resolve_actor(request)
        conv = self._get(pk, actor)
        conv.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class AIConversationMessageView(APIView):
    def post(self, request, pk):
        actor = resolve_actor(request)
        conv = AIConversation.objects.filter(pk=pk).first()
        if not conv:
            raise NotFound("AI conversation not found.")
        assert_conversation_owner(conv, actor)
        prompt = str(request.data.get("content") or request.data.get("prompt") or "").strip()
        if not prompt:
            return Response({"status": "error", "message": "Message content is required."}, status=400)
        check_user_rate_limit(actor)
        try:
            res = send_chat_message(conv, actor, prompt)
            return Response(
                {
                    "user_message": AIMessageSerializer(res["user_message"]).data,
                    "assistant_message": AIMessageSerializer(res["assistant_message"]).data,
                },
                status=status.HTTP_201_CREATED,
            )
        except GeminiServiceError as exc:
            return _handle_gemini_error(exc)


class AITaskParseView(APIView):
    def post(self, request):
        actor = resolve_actor(request)
        check_user_rate_limit(actor)
        text = str(request.data.get("prompt") or "").strip()
        if not text:
            return Response({"status": "error", "message": "Task description prompt is required."}, status=400)
        try:
            return Response(parse_task_intent(actor, text))
        except GeminiServiceError as exc:
            return _handle_gemini_error(exc)
        except ValueError as exc:
            return Response({"status": "error", "message": str(exc)}, status=422)


class AITaskPreviewView(APIView):
    def post(self, request):
        actor = resolve_actor(request)
        return Response(validate_task_preview(actor, request.data or {}))


class AITaskExecuteView(APIView):
    def post(self, request):
        actor = resolve_actor(request)
        confirmed = bool(request.data.get("confirmed", False))
        preview = request.data.get("preview") or {}
        try:
            task = execute_confirmed_task(actor, preview, confirmed)
            return Response({"id": task.id, "title": task.title, "status": task.status}, status=201)
        except ValueError as exc:
            return Response({"status": "error", "message": str(exc)}, status=400)


class AIMeetingSummarizeView(APIView):
    def post(self, request, pk):
        actor = resolve_actor(request)
        check_user_rate_limit(actor)
        try:
            return Response(summarize_meeting(actor, pk))
        except GeminiServiceError as exc:
            return _handle_gemini_error(exc)


class AIMeetingAgendaView(APIView):
    def post(self, request, pk):
        actor = resolve_actor(request)
        check_user_rate_limit(actor)
        try:
            return Response(generate_meeting_agenda(actor, pk, str(request.data.get("topics") or "")))
        except GeminiServiceError as exc:
            return _handle_gemini_error(exc)


class AIMeetingActionItemsView(APIView):
    def post(self, request, pk):
        actor = resolve_actor(request)
        check_user_rate_limit(actor)
        try:
            return Response(summarize_meeting(actor, pk))
        except GeminiServiceError as exc:
            return _handle_gemini_error(exc)


class AIProjectInsightsView(APIView):
    def get(self, request, pk):
        actor = resolve_actor(request)
        return Response(build_project_metrics(actor, pk))


class AIProjectAnalyzeView(APIView):
    def post(self, request, pk):
        actor = resolve_actor(request)
        check_user_rate_limit(actor)
        try:
            return Response(analyze_project(actor, pk))
        except GeminiServiceError as exc:
            return _handle_gemini_error(exc)


class AITeamInsightsView(APIView):
    def get(self, request, pk):
        actor = resolve_actor(request)
        return Response(
            {
                "team_id": pk,
                "organization_id": actor.organization_id,
                "note": "Activity volume is never treated as a direct measure of employee performance.",
            }
        )


class AIEmployeeWorkloadView(APIView):
    def get(self, request, pk):
        actor = resolve_actor(request)
        return Response(
            {
                "employee_id": pk,
                "organization_id": actor.organization_id,
                "note": "Workload metrics describe open assignments only, not personal traits.",
            }
        )


class AIFileSummarizeView(APIView):
    def post(self, request, pk):
        actor = resolve_actor(request)
        check_user_rate_limit(actor)
        try:
            return Response(summarize_document(actor, pk))
        except (PermissionError, ValueError) as exc:
            return Response({"status": "error", "message": str(exc)}, status=400)
        except GeminiServiceError as exc:
            return _handle_gemini_error(exc)


class AIFileAskView(APIView):
    def post(self, request, pk):
        actor = resolve_actor(request)
        question = str(request.data.get("question") or "").strip()
        if not question:
            return Response({"status": "error", "message": "Question is required."}, status=400)
        check_user_rate_limit(actor)
        try:
            res = summarize_document(actor, pk)
            answer = generate_text(
                f"Answer strictly from this summary:\n{wrap_untrusted('untrusted_document', res['summary'])}\nQuestion: {wrap_untrusted('untrusted_user_input', question)}",
                system_instruction=SYSTEM_GUARD,
            )
            return Response({"file_id": pk, "answer": answer["text"], "model": answer["model"]})
        except (PermissionError, ValueError) as exc:
            return Response({"status": "error", "message": str(exc)}, status=400)
        except GeminiServiceError as exc:
            return _handle_gemini_error(exc)


class AIUsageView(APIView):
    def get(self, request):
        actor = resolve_actor(request)
        qs = AIUsageLog.objects.filter(organization_id=actor.organization_id)
        totals = qs.aggregate(
            input_tokens=Sum("input_tokens"),
            output_tokens=Sum("output_tokens"),
            estimated_cost=Sum("estimated_cost"),
        )
        return Response(
            {
                "total_requests": qs.count(),
                "input_tokens": totals["input_tokens"] or 0,
                "output_tokens": totals["output_tokens"] or 0,
                "estimated_cost": float(totals["estimated_cost"] or 0),
                "recent": AIUsageLogSerializer(qs[:50], many=True).data,
            }
        )
