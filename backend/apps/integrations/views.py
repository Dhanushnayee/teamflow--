import os
import secrets

from django.conf import settings
from django.utils import timezone
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.integrations.models import (
    IntegrationActivity,
    IntegrationConfiguration,
    IntegrationConnection,
    IntegrationProvider,
    WebhookDelivery,
    WebhookEndpoint,
)
from apps.integrations.permissions import IsIntegrationAdminOrDev
from apps.integrations.serializers import (
    IntegrationActivitySerializer,
    IntegrationConnectionSerializer,
    WebhookDeliverySerializer,
    WebhookEndpointSerializer,
)
from apps.integrations.services.token_service import (
    encrypt_secret,
    generate_webhook_secret,
    validate_safe_webhook_url,
    verify_github_signature,
)
from apps.integrations.tasks import deliver_webhook_task

PROVIDER_ENV_MAP = {
    "google_calendar": ("GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"),
    "gmail": ("GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"),
    "google_drive": ("GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"),
    "slack": ("SLACK_CLIENT_ID", "SLACK_CLIENT_SECRET"),
    "microsoft_teams": ("MICROSOFT_CLIENT_ID", "MICROSOFT_CLIENT_SECRET"),
    "onedrive": ("MICROSOFT_CLIENT_ID", "MICROSOFT_CLIENT_SECRET"),
    "github": ("GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET"),
}


PROVIDER_CATEGORIES = [
    {"id": "calendar", "label": "Calendar & Scheduling"},
    {"id": "email", "label": "Email"},
    {"id": "messaging", "label": "Messaging"},
    {"id": "developer", "label": "Developer Tools"},
    {"id": "storage", "label": "Cloud Storage"},
    {"id": "webhooks", "label": "Webhooks"},
]

PROVIDER_CATEGORY_MAP = {
    "google_calendar": "calendar",
    "gmail": "email",
    "google_drive": "storage",
    "slack": "messaging",
    "microsoft_teams": "messaging",
    "onedrive": "storage",
    "github": "developer",
}


class AvailableIntegrationsView(APIView):
    permission_classes = [IsIntegrationAdminOrDev]

    def get(self, request):
        org_id = request.query_params.get("organization")
        connections_by_provider = {}
        if org_id:
            try:
                parsed_org_id = int(org_id)
            except (TypeError, ValueError):
                return Response({"message": "Invalid organization id."}, status=status.HTTP_400_BAD_REQUEST)
            for conn in IntegrationConnection.objects.filter(organization_id=parsed_org_id).select_related("configuration"):
                connections_by_provider[conn.provider] = conn

        results = []
        for value, label in IntegrationProvider.choices:
            env_vars = PROVIDER_ENV_MAP.get(value, ())
            missing = [v for v in env_vars if not os.environ.get(v, "").strip()]
            configured = len(missing) == 0
            conn = connections_by_provider.get(value)
            if conn:
                conn_status = conn.status
            else:
                conn_status = "disconnected" if configured else "not_configured"
            results.append(
                {
                    "provider": value,
                    "name": label,
                    "category": PROVIDER_CATEGORY_MAP.get(value, "developer"),
                    "configured": configured,
                    "status": conn_status,
                    "connection_id": conn.id if conn else None,
                    "missing_env": missing,
                }
            )
        return Response(
            {
                "integrations_enabled": settings.INTEGRATIONS_ENABLED,
                "encryption_key_configured": bool(os.environ.get("INTEGRATION_ENCRYPTION_KEY", "").strip()),
                "categories": PROVIDER_CATEGORIES,
                "results": results,
            }
        )


class IntegrationListView(APIView):
    permission_classes = [IsIntegrationAdminOrDev]

    def get(self, request):
        org_id = request.query_params.get("organization")
        qs = IntegrationConnection.objects.select_related("configuration").order_by("provider")
        webhook_qs = WebhookEndpoint.objects.all()
        activity_qs = IntegrationActivity.objects.all()
        if org_id:
            try:
                parsed_org_id = int(org_id)
            except (TypeError, ValueError):
                return Response({"message": "Invalid organization id."}, status=status.HTTP_400_BAD_REQUEST)
            qs = qs.filter(organization_id=parsed_org_id)
            webhook_qs = webhook_qs.filter(organization_id=parsed_org_id)
            activity_qs = activity_qs.filter(organization_id=parsed_org_id)

        rows = list(qs)
        configured_count = sum(
            1
            for value, _ in IntegrationProvider.choices
            if all(os.environ.get(v, "").strip() for v in PROVIDER_ENV_MAP.get(value, ()))
        )
        total_available = len(IntegrationProvider.choices)
        connected_count = sum(1 for r in rows if r.status == "connected")
        error_count = sum(1 for r in rows if r.status == "error")
        disconnected_count = max(0, total_available - connected_count - error_count)
        last_success = max((r.last_synced_at for r in rows if r.last_synced_at), default=None)
        last_failed_act = activity_qs.filter(status="failed").order_by("-created_at").values_list("created_at", flat=True).first()
        summary = {
            "available": total_available,
            "configured": configured_count,
            "not_configured": total_available - configured_count,
            "connected": connected_count,
            "disconnected": disconnected_count,
            "errors": error_count,
            "webhooks": webhook_qs.count(),
            "last_successful_sync": last_success.isoformat() if last_success else None,
            "last_failed_sync": last_failed_act.isoformat() if last_failed_act else None,
        }
        return Response(
            {
                "count": len(rows),
                "summary": summary,
                "results": IntegrationConnectionSerializer(rows, many=True).data,
            }
        )


class IntegrationDetailView(APIView):
    permission_classes = [IsIntegrationAdminOrDev]

    def get(self, request, pk):
        try:
            conn = IntegrationConnection.objects.select_related("configuration").get(pk=pk)
        except IntegrationConnection.DoesNotExist:
            return Response({"message": "Integration not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response(IntegrationConnectionSerializer(conn).data)


class IntegrationSettingsView(APIView):
    permission_classes = [IsIntegrationAdminOrDev]

    def patch(self, request, pk):
        from apps.accounts.demo_service import is_demo_user

        if is_demo_user(request.user):
            return Response(
                {"message": "Demo accounts cannot modify external integrations or credentials."},
                status=status.HTTP_403_FORBIDDEN,
            )
        try:
            conn = IntegrationConnection.objects.get(pk=pk)
        except IntegrationConnection.DoesNotExist:
            return Response({"message": "Integration not found."}, status=status.HTTP_404_NOT_FOUND)
        cfg, _ = IntegrationConfiguration.objects.get_or_create(connection=conn)
        if isinstance(request.data.get("enabled"), bool):
            cfg.enabled = request.data["enabled"]
        if isinstance(request.data.get("settings"), dict):
            safe = {
                k: v for k, v in request.data["settings"].items()
                if not any(s in k.lower() for s in ("token", "secret", "password", "key"))
            }
            cfg.settings = {**cfg.settings, **safe}
        cfg.save()
        return Response(IntegrationConnectionSerializer(conn).data)


class IntegrationDisconnectView(APIView):
    permission_classes = [IsIntegrationAdminOrDev]

    def post(self, request, pk):
        from apps.accounts.demo_service import is_demo_user

        if is_demo_user(request.user):
            return Response(
                {"message": "Demo accounts cannot disconnect external integrations."},
                status=status.HTTP_403_FORBIDDEN,
            )
        try:
            conn = IntegrationConnection.objects.get(pk=pk)
        except IntegrationConnection.DoesNotExist:
            return Response({"message": "Integration not found."}, status=status.HTTP_404_NOT_FOUND)
        conn.encrypted_access_token = ""
        conn.encrypted_refresh_token = ""
        conn.token_expires_at = None
        conn.status = "disconnected"
        conn.last_error = ""
        conn.save()
        IntegrationActivity.objects.create(
            organization=conn.organization,
            connection=conn,
            provider=conn.provider,
            action="integration.disconnected",
            status="success",
        )
        return Response(IntegrationConnectionSerializer(conn).data)


class IntegrationActivityListView(APIView):
    permission_classes = [IsIntegrationAdminOrDev]

    def get(self, request):
        from apps.accounts.demo_service import DEMO_ORG_SLUG, is_demo_user

        org_id = request.query_params.get("organization")
        qs = IntegrationActivity.objects.order_by("-created_at")
        if is_demo_user(request.user):
            qs = qs.filter(organization__slug=DEMO_ORG_SLUG)
        elif org_id:
            qs = qs.filter(organization_id=org_id)
        return Response({"count": qs.count(), "results": IntegrationActivitySerializer(qs[:100], many=True).data})


class WebhookListCreateView(APIView):
    permission_classes = [IsIntegrationAdminOrDev]

    def get(self, request):
        from apps.accounts.demo_service import DEMO_ORG_SLUG, is_demo_user

        org_id = request.query_params.get("organization")
        qs = WebhookEndpoint.objects.order_by("-created_at")
        if is_demo_user(request.user):
            qs = qs.filter(organization__slug=DEMO_ORG_SLUG)
        elif org_id:
            qs = qs.filter(organization_id=org_id)
        return Response({"count": qs.count(), "results": WebhookEndpointSerializer(qs, many=True).data})

    def post(self, request):
        from apps.accounts.demo_service import is_demo_user

        if is_demo_user(request.user):
            return Response(
                {"message": "Demo accounts cannot create webhooks or access signing secrets."},
                status=status.HTTP_403_FORBIDDEN,
            )
        try:
            safe_url = validate_safe_webhook_url(request.data.get("destination_url", ""))
            secret_plain = generate_webhook_secret()
            encrypted = encrypt_secret(secret_plain)
        except (ValueError, RuntimeError) as exc:
            return Response({"message": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        wh = WebhookEndpoint.objects.create(
            organization_id=request.data.get("organization"),
            name=str(request.data.get("name", "")).strip()[:120],
            destination_url=safe_url,
            subscribed_events=request.data.get("subscribed_events") or [],
            encrypted_secret=encrypted,
            secret_prefix=secret_plain[:6],
            enabled=bool(request.data.get("enabled", True)),
        )
        data = WebhookEndpointSerializer(wh).data
        data["signing_secret_once"] = secret_plain
        return Response(data, status=status.HTTP_201_CREATED)


class WebhookDetailView(APIView):
    permission_classes = [IsIntegrationAdminOrDev]

    def patch(self, request, pk):
        from apps.accounts.demo_service import is_demo_user

        if is_demo_user(request.user):
            return Response(
                {"message": "Demo accounts cannot modify webhooks."},
                status=status.HTTP_403_FORBIDDEN,
            )
        try:
            wh = WebhookEndpoint.objects.get(pk=pk)
        except WebhookEndpoint.DoesNotExist:
            return Response({"message": "Webhook not found."}, status=status.HTTP_404_NOT_FOUND)
        if "destination_url" in request.data:
            try:
                wh.destination_url = validate_safe_webhook_url(request.data["destination_url"])
            except ValueError as exc:
                return Response({"message": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        if "name" in request.data:
            wh.name = str(request.data["name"]).strip()[:120]
        if isinstance(request.data.get("subscribed_events"), list):
            wh.subscribed_events = request.data["subscribed_events"]
        if isinstance(request.data.get("enabled"), bool):
            wh.enabled = request.data["enabled"]
        wh.save()
        return Response(WebhookEndpointSerializer(wh).data)

    def delete(self, request, pk):
        from apps.accounts.demo_service import is_demo_user

        if is_demo_user(request.user):
            return Response(
                {"message": "Demo accounts cannot delete webhooks."},
                status=status.HTTP_403_FORBIDDEN,
            )
        WebhookEndpoint.objects.filter(pk=pk).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class WebhookRotateSecretView(APIView):
    permission_classes = [IsIntegrationAdminOrDev]

    def post(self, request, pk):
        from apps.accounts.demo_service import is_demo_user

        if is_demo_user(request.user):
            return Response(
                {"message": "Demo accounts cannot rotate webhook signing secrets."},
                status=status.HTTP_403_FORBIDDEN,
            )
        wh = WebhookEndpoint.objects.filter(pk=pk).first()
        if not wh:
            return Response({"message": "Webhook not found."}, status=status.HTTP_404_NOT_FOUND)
        try:
            secret_plain = generate_webhook_secret()
            encrypted = encrypt_secret(secret_plain)
        except (ValueError, RuntimeError) as exc:
            return Response({"message": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        wh.encrypted_secret = encrypted
        wh.secret_prefix = secret_plain[:6]
        wh.save(update_fields=["encrypted_secret", "secret_prefix", "updated_at"])
        data = WebhookEndpointSerializer(wh).data
        data["signing_secret_once"] = secret_plain
        return Response(data)


class WebhookDeliveriesView(APIView):
    permission_classes = [IsIntegrationAdminOrDev]

    def get(self, request, pk):
        from apps.accounts.demo_service import DEMO_ORG_SLUG, is_demo_user

        qs = WebhookDelivery.objects.filter(endpoint_id=pk)
        if is_demo_user(request.user):
            qs = qs.filter(endpoint__organization__slug=DEMO_ORG_SLUG)
        qs = qs.order_by("-created_at")[:50]
        return Response({"count": len(qs), "results": WebhookDeliverySerializer(qs, many=True).data})


class WebhookRetryView(APIView):
    permission_classes = [IsIntegrationAdminOrDev]

    def post(self, request, pk):
        from apps.accounts.demo_service import is_demo_user

        if is_demo_user(request.user):
            return Response(
                {"message": "Demo accounts cannot retry webhook deliveries."},
                status=status.HTTP_403_FORBIDDEN,
            )
        failed = WebhookDelivery.objects.filter(endpoint_id=pk, status="failed", attempt_count__lt=5)[:5]
        for delivery in failed:
            delivery.next_retry_at = timezone.now()
            delivery.save(update_fields=["next_retry_at"])
            deliver_webhook_task.delay(delivery.id)
        return Response({"retried_count": len(failed)})


class GitHubIncomingWebhookView(APIView):
    authentication_classes = []
    permission_classes = []

    def post(self, request):
        secret = os.environ.get("GITHUB_WEBHOOK_SECRET", "").strip()
        if not secret:
            return Response({"message": "GitHub webhook secret not configured."}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        sig = request.headers.get("X-Hub-Signature-256", "")
        if not verify_github_signature(secret, request.body, sig):
            return Response({"message": "Invalid signature."}, status=status.HTTP_401_UNAUTHORIZED)
        delivery_id = request.headers.get("X-GitHub-Delivery", "").strip() or secrets.token_hex(8)
        return Response({"accepted": True, "delivery_id": delivery_id})
