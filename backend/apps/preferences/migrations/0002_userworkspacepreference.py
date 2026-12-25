from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion

import apps.preferences.models


class Migration(migrations.Migration):

    dependencies = [
        ("preferences", "0001_initial"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="UserWorkspacePreference",
            fields=[
                (
                    "id",
                    models.BigAutoField(
                        auto_created=True,
                        primary_key=True,
                        serialize=False,
                        verbose_name="ID",
                    ),
                ),
                ("pinned_project_ids", models.JSONField(blank=True, default=list)),
                ("recent_projects", models.JSONField(blank=True, default=list)),
                ("recent_tasks", models.JSONField(blank=True, default=list)),
                (
                    "layout_preferences",
                    models.JSONField(
                        blank=True,
                        default=apps.preferences.models.default_workspace_layout,
                    ),
                ),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "user",
                    models.OneToOneField(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="workspace_dashboard_preferences",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={
                "db_table": "teamflow_user_workspace_preferences",
            },
        ),
    ]
