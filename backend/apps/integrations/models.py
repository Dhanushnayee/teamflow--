from django.db import models

from apps.organizations.models import Organization, OrganizationMembership


class IntegrationProvider(models.TextChoices):
    GOOGLE_CALENDAR = "google_calendar", "Google Calendar"
    GMAIL = "gmail", "Gmail"
    SLACK = "slack", "Slack"
    MICROSOFT_TEAMS = "microsoft_teams", "Microsoft Teams"
    GITHUB = "github", "GitHub"
    GOOGLE_DRIVE = "google_drive", "Google Drive"
    ONEDRIVE = "onedrive", "OneDrive"


class ConnectionStatus(models.TextChoices):
    NOT_CONFIGURED = "not_configured", "Not Configured"
    DISCONNECTED = "disconnected", "Disconnected"
    CONNECTED = "connected", "Connected"
    ERROR = "error", "Error"


class SyncDirection(models.TextChoices):
    IMPORT = "import", "Import"
    EXPORT = "export", "Export"
    BIDIRECTIONAL = "bidirectional", "Bidirectional"


class DeliveryStatus(models.TextChoices):
    PENDING = "pending", "Pending"
    DELIVERED = "delivered", "Delivered"
    FAILED = "failed", "Failed"


class IntegrationConnection(models.Model):
    organization = models.ForeignKey(
        Organization, on_delete=models.CASCADE, related_name="integration_connections"
    )
    provider = models.CharField(max_length=40, choices=IntegrationProvider.choices)
    connected_by = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="connected_integrations",
    )
    external_account_id = models.CharField(max_length=160, blank=True, default="")
    external_account_name = models.CharField(max_length=255, blank=True, default="")
    status = models.CharField(
        max_length=24, choices=ConnectionStatus.choices, default=ConnectionStatus.DISCONNECTED
    )
    granted_scopes = models.JSONField(default=list, blank=True)
    # Encrypted server-side via INTEGRATION_ENCRYPTION_KEY (Fernet / AES-GCM). Never exposed via API.
    encrypted_access_token = models.TextField(blank=True, default="")
    encrypted_refresh_token = models.TextField(blank=True, default="")
    token_expires_at = models.DateTimeField(null=True, blank=True)
    last_synced_at = models.DateTimeField(null=True, blank=True)
    last_error = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "teamflow_integration_connections"
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "provider"],
                name="tf_int_conn_org_provider_uniq",
            ),
        ]
        indexes = [
            models.Index(fields=["organization", "status"], name="tf_int_conn_org_status_idx"),
            models.Index(fields=["provider", "external_account_id"], name="tf_int_conn_ext_idx"),
        ]

    def __str__(self):
        return f"{self.organization_id}:{self.provider} ({self.status})"


class IntegrationConfiguration(models.Model):
    connection = models.OneToOneField(
        IntegrationConnection, on_delete=models.CASCADE, related_name="configuration"
    )
    settings = models.JSONField(default=dict, blank=True)
    enabled = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "teamflow_integration_configurations"


class ExternalResourceMapping(models.Model):
    connection = models.ForeignKey(
        IntegrationConnection, on_delete=models.CASCADE, related_name="resource_mappings"
    )
    resource_type = models.CharField(max_length=64)
    internal_resource_id = models.CharField(max_length=128)
    external_resource_id = models.CharField(max_length=255)
    sync_direction = models.CharField(
        max_length=20, choices=SyncDirection.choices, default=SyncDirection.EXPORT
    )
    external_updated_at = models.CharField(max_length=64, blank=True, default="")
    last_synced_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "teamflow_external_resource_mappings"
        constraints = [
            models.UniqueConstraint(
                fields=["connection", "resource_type", "external_resource_id"],
                name="tf_ext_map_conn_type_ext_uniq",
            ),
        ]
        indexes = [
            models.Index(
                fields=["connection", "resource_type", "internal_resource_id"],
                name="tf_ext_map_internal_idx",
            ),
        ]


class WebhookEndpoint(models.Model):
    organization = models.ForeignKey(
        Organization, on_delete=models.CASCADE, related_name="webhook_endpoints"
    )
    name = models.CharField(max_length=120)
    destination_url = models.URLField(max_length=500)
    subscribed_events = models.JSONField(default=list)
    encrypted_secret = models.TextField()
    secret_prefix = models.CharField(max_length=12, blank=True, default="")
    enabled = models.BooleanField(default=True)
    created_by = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_webhooks",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "teamflow_webhook_endpoints"
        indexes = [
            models.Index(fields=["organization", "enabled"], name="tf_wh_ep_org_enabled_idx"),
        ]


class WebhookDelivery(models.Model):
    endpoint = models.ForeignKey(
        WebhookEndpoint, on_delete=models.CASCADE, related_name="deliveries"
    )
    event_type = models.CharField(max_length=64)
    delivery_id = models.CharField(max_length=64, unique=True)
    status = models.CharField(
        max_length=20, choices=DeliveryStatus.choices, default=DeliveryStatus.PENDING
    )
    response_status = models.PositiveSmallIntegerField(null=True, blank=True)
    attempt_count = models.PositiveSmallIntegerField(default=0)
    next_retry_at = models.DateTimeField(null=True, blank=True)
    sanitized_error = models.TextField(blank=True, default="")
    payload = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    last_attempt_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "teamflow_webhook_deliveries"
        indexes = [
            models.Index(fields=["endpoint", "status"], name="tf_wh_del_ep_status_idx"),
            models.Index(fields=["status", "next_retry_at"], name="tf_wh_del_retry_idx"),
        ]


class IntegrationActivity(models.Model):
    organization = models.ForeignKey(
        Organization, on_delete=models.CASCADE, related_name="integration_activities"
    )
    connection = models.ForeignKey(
        IntegrationConnection,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="activities",
    )
    provider = models.CharField(max_length=40, blank=True, default="")
    action = models.CharField(max_length=80)
    status = models.CharField(max_length=20, default="success")
    sanitized_metadata = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "teamflow_integration_activities"
        indexes = [
            models.Index(fields=["organization", "created_at"], name="tf_int_act_org_ts_idx"),
            models.Index(fields=["connection", "created_at"], name="tf_int_act_conn_ts_idx"),
        ]
