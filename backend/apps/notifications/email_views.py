"""Admin operational email endpoints and signed Resend webhook handler."""

import json

from django.conf import settings
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsOrganizationAdminOrOwner

from .email.manager import get_email_service_manager
from .email.security import redact_email_error, verify_resend_webhook_signature
from .models import EmailDelivery, EmailDeliveryAttempt, EmailDeliveryStatus


class EmailAdminStatusView(APIView):
    """Operational overview: active provider, health (no secrets!), counts, recent failures."""

    permission_classes = [permissions.IsAuthenticated, IsOrganizationAdminOrOwner]

    def get(self, request):
        summary = get_email_service_manager().get_operational_summary()
        return Response(summary, status=status.HTTP_200_OK)


class EmailAdminDeliveryListView(APIView):
    """Filterable delivery audit history for organization admins."""

    permission_classes = [permissions.IsAuthenticated, IsOrganizationAdminOrOwner]

    def get(self, request):
        qs = EmailDelivery.objects.all().order_by("-created_at")
        status_filter = request.query_params.get("status", "").strip()
        email_type = request.query_params.get("email_type", "").strip()
        provider = request.query_params.get("provider", "").strip()
        recipient = request.query_params.get("recipient", "").strip()
        if status_filter:
            qs = qs.filter(status=status_filter)
        if email_type:
            qs = qs.filter(email_type=email_type)
        if provider:
            qs = qs.filter(provider=provider)
        if recipient:
            qs = qs.filter(recipient_email__icontains=recipient)

        try:
            limit = max(1, min(int(request.query_params.get("page_size", 25)), 100))
            page = max(1, int(request.query_params.get("page", 1)))
        except ValueError:
            limit, page = 25, 1

        total = qs.count()
        offset = (page - 1) * limit
        items = list(
            qs[offset : offset + limit].values(
                "id",
                "recipient_email",
                "email_type",
                "subject",
                "primary_provider",
                "provider",
                "fallback_used",
                "status",
                "attempt_count",
                "max_attempts",
                "provider_message_id",
                "error_code",
                "error_message",
                "sent_at",
                "delivered_at",
                "created_at",
                "updated_at",
            )
        )
        return Response(
            {"count": total, "page": page, "page_size": limit, "results": items},
            status=status.HTTP_200_OK,
        )


class EmailAdminDeliveryAttemptsView(APIView):
    """Per-provider attempt timeline for a single EmailDelivery record."""

    permission_classes = [permissions.IsAuthenticated, IsOrganizationAdminOrOwner]

    def get(self, request, pk):
        delivery = get_object_or_404(EmailDelivery, pk=pk)
        attempts = list(
            EmailDeliveryAttempt.objects.filter(delivery=delivery)
            .order_by("attempt_number", "created_at")
            .values(
                "id",
                "attempt_number",
                "provider",
                "status",
                "provider_message_id",
                "http_status",
                "error_code",
                "error_message",
                "latency_ms",
                "created_at",
            )
        )
        return Response(
            {"delivery_id": delivery.id, "status": delivery.status, "results": attempts},
            status=status.HTTP_200_OK,
        )


class ResendWebhookView(APIView):
    """
    Receives signed Resend delivery lifecycle webhooks (Svix HMAC-SHA256).
    Reconciles email.delivered / email.bounced / email.complained / email.delivery_delayed.
    """

    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    def post(self, request):
        raw_body = request.body or b""
        secret = getattr(settings, "RESEND_WEBHOOK_SECRET", "")
        tolerance = int(getattr(settings, "EMAIL_WEBHOOK_TOLERANCE_SECONDS", 300))

        valid, reason = verify_resend_webhook_signature(
            raw_body,
            dict(request.headers),
            secret,
            tolerance_seconds=tolerance,
        )
        if not valid:
            return Response(
                {"status": "error", "message": "Invalid webhook signature.", "reason": reason},
                status=status.HTTP_401_UNAUTHORIZED if reason != "webhook_secret_not_configured" else status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        try:
            payload = json.loads(raw_body.decode("utf-8"))
        except Exception:
            return Response({"status": "error", "message": "Invalid JSON payload."}, status=status.HTTP_400_BAD_REQUEST)

        event_type = str(payload.get("type") or "").strip().lower()
        data = payload.get("data") or {}
        message_id = str(data.get("email_id") or data.get("id") or "").strip()
        if not message_id:
            return Response({"status": "ignored", "reason": "missing_email_id"}, status=status.HTTP_200_OK)

        delivery = EmailDelivery.objects.filter(provider_message_id=message_id).first()
        if not delivery:
            return Response({"status": "ignored", "reason": "delivery_not_found"}, status=status.HTTP_200_OK)

        now = timezone.now()
        if event_type == "email.delivered":
            delivery.status = EmailDeliveryStatus.DELIVERED
            delivery.delivered_at = now
            delivery.error_code = ""
            delivery.error_message = ""
            delivery.save(update_fields=["status", "delivered_at", "error_code", "error_message", "updated_at"])
        elif event_type in ("email.bounced", "email.complained"):
            delivery.status = EmailDeliveryStatus.BOUNCED
            delivery.error_code = event_type.replace("email.", "resend_")
            delivery.error_message = redact_email_error(str(data.get("bounce") or data.get("reason") or event_type))
            delivery.save(update_fields=["status", "error_code", "error_message", "updated_at"])
        elif event_type == "email.delivery_delayed":
            delivery.error_code = "resend_delayed"
            delivery.error_message = redact_email_error("Provider reported delivery delay.")
            delivery.save(update_fields=["error_code", "error_message", "updated_at"])

        return Response({"status": "ok", "event": event_type, "delivery_id": delivery.id}, status=status.HTTP_200_OK)
