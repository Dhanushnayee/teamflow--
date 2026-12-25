from rest_framework import serializers

from apps.integrations.models import (
    IntegrationActivity,
    IntegrationConnection,
    WebhookDelivery,
    WebhookEndpoint,
)


class IntegrationConnectionSerializer(serializers.ModelSerializer):
    settings = serializers.SerializerMethodField()
    enabled = serializers.SerializerMethodField()
    has_refresh_token = serializers.SerializerMethodField()

    class Meta:
        model = IntegrationConnection
        # Strictly exclude encrypted_access_token and encrypted_refresh_token
        fields = [
            "id",
            "organization",
            "provider",
            "connected_by",
            "external_account_id",
            "external_account_name",
            "status",
            "granted_scopes",
            "token_expires_at",
            "has_refresh_token",
            "last_synced_at",
            "last_error",
            "settings",
            "enabled",
            "created_at",
            "updated_at",
        ]
        read_only_fields = fields

    def get_settings(self, obj):
        cfg = getattr(obj, "configuration", None)
        return cfg.settings if cfg else {}

    def get_enabled(self, obj):
        cfg = getattr(obj, "configuration", None)
        return cfg.enabled if cfg else False

    def get_has_refresh_token(self, obj):
        return bool(obj.encrypted_refresh_token)


class WebhookEndpointSerializer(serializers.ModelSerializer):
    secret_preview = serializers.SerializerMethodField()

    class Meta:
        model = WebhookEndpoint
        # Strictly exclude encrypted_secret
        fields = [
            "id",
            "organization",
            "name",
            "destination_url",
            "subscribed_events",
            "secret_preview",
            "enabled",
            "created_by",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "secret_preview", "created_by", "created_at", "updated_at"]

    def get_secret_preview(self, obj):
        return f"{obj.secret_prefix}••••••••" if obj.secret_prefix else "••••••••"


class WebhookDeliverySerializer(serializers.ModelSerializer):
    class Meta:
        model = WebhookDelivery
        fields = [
            "id",
            "endpoint",
            "event_type",
            "delivery_id",
            "status",
            "response_status",
            "attempt_count",
            "next_retry_at",
            "sanitized_error",
            "created_at",
            "last_attempt_at",
        ]
        read_only_fields = fields


class IntegrationActivitySerializer(serializers.ModelSerializer):
    class Meta:
        model = IntegrationActivity
        fields = [
            "id",
            "organization",
            "connection",
            "provider",
            "action",
            "status",
            "sanitized_metadata",
            "created_at",
        ]
        read_only_fields = fields
