from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):
    initial = True

    dependencies = [
        ("organizations", "0001_initial"),
    ]

    operations = [
        migrations.CreateModel(
            name="IntegrationConnection",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("provider", models.CharField(choices=[("google_calendar", "Google Calendar"), ("gmail", "Gmail"), ("slack", "Slack"), ("microsoft_teams", "Microsoft Teams"), ("github", "GitHub"), ("google_drive", "Google Drive"), ("onedrive", "OneDrive")], max_length=40)),
                ("external_account_id", models.CharField(blank=True, default="", max_length=160)),
                ("external_account_name", models.CharField(blank=True, default="", max_length=255)),
                ("status", models.CharField(choices=[("not_configured", "Not Configured"), ("disconnected", "Disconnected"), ("connected", "Connected"), ("error", "Error")], default="disconnected", max_length=24)),
                ("granted_scopes", models.JSONField(blank=True, default=list)),
                ("encrypted_access_token", models.TextField(blank=True, default="")),
                ("encrypted_refresh_token", models.TextField(blank=True, default="")),
                ("token_expires_at", models.DateTimeField(blank=True, null=True)),
                ("last_synced_at", models.DateTimeField(blank=True, null=True)),
                ("last_error", models.TextField(blank=True, default="")),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("connected_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="connected_integrations", to="organizations.organizationmembership")),
                ("organization", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="integration_connections", to="organizations.organization")),
            ],
            options={"db_table": "teamflow_integration_connections"},
        ),
        migrations.CreateModel(
            name="IntegrationConfiguration",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("settings", models.JSONField(blank=True, default=dict)),
                ("enabled", models.BooleanField(default=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("connection", models.OneToOneField(on_delete=django.db.models.deletion.CASCADE, related_name="configuration", to="integrations.integrationconnection")),
            ],
            options={"db_table": "teamflow_integration_configurations"},
        ),
        migrations.CreateModel(
            name="ExternalResourceMapping",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("resource_type", models.CharField(max_length=64)),
                ("internal_resource_id", models.CharField(max_length=128)),
                ("external_resource_id", models.CharField(max_length=255)),
                ("sync_direction", models.CharField(choices=[("import", "Import"), ("export", "Export"), ("bidirectional", "Bidirectional")], default="export", max_length=20)),
                ("external_updated_at", models.CharField(blank=True, default="", max_length=64)),
                ("last_synced_at", models.DateTimeField(auto_now=True)),
                ("connection", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="resource_mappings", to="integrations.integrationconnection")),
            ],
            options={"db_table": "teamflow_external_resource_mappings"},
        ),
        migrations.CreateModel(
            name="WebhookEndpoint",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("name", models.CharField(max_length=120)),
                ("destination_url", models.URLField(max_length=500)),
                ("subscribed_events", models.JSONField(default=list)),
                ("encrypted_secret", models.TextField()),
                ("secret_prefix", models.CharField(blank=True, default="", max_length=12)),
                ("enabled", models.BooleanField(default=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("created_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="created_webhooks", to="organizations.organizationmembership")),
                ("organization", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="webhook_endpoints", to="organizations.organization")),
            ],
            options={"db_table": "teamflow_webhook_endpoints"},
        ),
        migrations.CreateModel(
            name="WebhookDelivery",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("event_type", models.CharField(max_length=64)),
                ("delivery_id", models.CharField(max_length=64, unique=True)),
                ("status", models.CharField(choices=[("pending", "Pending"), ("delivered", "Delivered"), ("failed", "Failed")], default="pending", max_length=20)),
                ("response_status", models.PositiveSmallIntegerField(blank=True, null=True)),
                ("attempt_count", models.PositiveSmallIntegerField(default=0)),
                ("next_retry_at", models.DateTimeField(blank=True, null=True)),
                ("sanitized_error", models.TextField(blank=True, default="")),
                ("payload", models.JSONField(blank=True, default=dict)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("last_attempt_at", models.DateTimeField(blank=True, null=True)),
                ("endpoint", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="deliveries", to="integrations.webhookendpoint")),
            ],
            options={"db_table": "teamflow_webhook_deliveries"},
        ),
        migrations.CreateModel(
            name="IntegrationActivity",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("provider", models.CharField(blank=True, default="", max_length=40)),
                ("action", models.CharField(max_length=80)),
                ("status", models.CharField(default="success", max_length=20)),
                ("sanitized_metadata", models.JSONField(blank=True, default=dict)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("connection", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="activities", to="integrations.integrationconnection")),
                ("organization", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="integration_activities", to="organizations.organization")),
            ],
            options={"db_table": "teamflow_integration_activities"},
        ),
        migrations.AddConstraint(
            model_name="integrationconnection",
            constraint=models.UniqueConstraint(fields=("organization", "provider"), name="tf_int_conn_org_provider_uniq"),
        ),
        migrations.AddIndex(
            model_name="integrationconnection",
            index=models.Index(fields=["organization", "status"], name="tf_int_conn_org_status_idx"),
        ),
        migrations.AddIndex(
            model_name="integrationconnection",
            index=models.Index(fields=["provider", "external_account_id"], name="tf_int_conn_ext_idx"),
        ),
        migrations.AddConstraint(
            model_name="externalresourcemapping",
            constraint=models.UniqueConstraint(fields=("connection", "resource_type", "external_resource_id"), name="tf_ext_map_conn_type_ext_uniq"),
        ),
        migrations.AddIndex(
            model_name="externalresourcemapping",
            index=models.Index(fields=["connection", "resource_type", "internal_resource_id"], name="tf_ext_map_internal_idx"),
        ),
        migrations.AddIndex(
            model_name="webhookendpoint",
            index=models.Index(fields=["organization", "enabled"], name="tf_wh_ep_org_enabled_idx"),
        ),
        migrations.AddIndex(
            model_name="webhookdelivery",
            index=models.Index(fields=["endpoint", "status"], name="tf_wh_del_ep_status_idx"),
        ),
        migrations.AddIndex(
            model_name="webhookdelivery",
            index=models.Index(fields=["status", "next_retry_at"], name="tf_wh_del_retry_idx"),
        ),
        migrations.AddIndex(
            model_name="integrationactivity",
            index=models.Index(fields=["organization", "created_at"], name="tf_int_act_org_ts_idx"),
        ),
        migrations.AddIndex(
            model_name="integrationactivity",
            index=models.Index(fields=["connection", "created_at"], name="tf_int_act_conn_ts_idx"),
        ),
    ]
