from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion

import apps.preferences.models


class Migration(migrations.Migration):
    initial = True

    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
        ("organizations", "0001_initial"),
    ]

    operations = [
        migrations.CreateModel(
            name="UserProfileExtension",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("bio", models.TextField(blank=True, default="", max_length=600)),
                ("location", models.CharField(blank=True, default="", max_length=160)),
                ("phone", models.CharField(blank=True, default="", max_length=40)),
                ("avatar", models.FileField(blank=True, null=True, upload_to=apps.preferences.models._avatar_upload_path)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "user",
                    models.OneToOneField(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="teamflow_profile",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={"db_table": "teamflow_user_profile_extensions"},
        ),
        migrations.CreateModel(
            name="UserPreference",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                (
                    "theme",
                    models.CharField(
                        choices=[("light", "Light"), ("dark", "Dark"), ("system", "System")],
                        default="light",
                        max_length=12,
                    ),
                ),
                (
                    "layout_density",
                    models.CharField(
                        choices=[("comfortable", "Comfortable"), ("compact", "Compact")],
                        default="comfortable",
                        max_length=16,
                    ),
                ),
                ("sidebar_collapsed", models.BooleanField(default=False)),
                ("reduced_motion", models.BooleanField(default=False)),
                ("timezone", models.CharField(default="UTC", max_length=64)),
                ("language", models.CharField(choices=[("en", "English")], default="en", max_length=16)),
                (
                    "date_format",
                    models.CharField(
                        choices=[
                            ("YYYY-MM-DD", "YYYY-MM-DD"),
                            ("MM/DD/YYYY", "MM/DD/YYYY"),
                            ("DD/MM/YYYY", "DD/MM/YYYY"),
                            ("MMM D, YYYY", "MMM D, YYYY"),
                        ],
                        default="YYYY-MM-DD",
                        max_length=24,
                    ),
                ),
                (
                    "time_format",
                    models.CharField(
                        choices=[("12h", "12-hour"), ("24h", "24-hour")],
                        default="12h",
                        max_length=8,
                    ),
                ),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "user",
                    models.OneToOneField(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="teamflow_preferences",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
            ],
            options={"db_table": "teamflow_user_preferences"},
        ),
        migrations.CreateModel(
            name="WorkspacePreference",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("working_days", models.JSONField(blank=True, default=list)),
                ("work_start_time", models.CharField(default="09:00", max_length=8)),
                ("work_end_time", models.CharField(default="17:00", max_length=8)),
                ("week_starts_on", models.CharField(default="monday", max_length=12)),
                (
                    "default_date_format",
                    models.CharField(
                        choices=[
                            ("YYYY-MM-DD", "YYYY-MM-DD"),
                            ("MM/DD/YYYY", "MM/DD/YYYY"),
                            ("DD/MM/YYYY", "DD/MM/YYYY"),
                            ("MMM D, YYYY", "MMM D, YYYY"),
                        ],
                        default="YYYY-MM-DD",
                        max_length=24,
                    ),
                ),
                (
                    "default_theme",
                    models.CharField(
                        choices=[("light", "Light"), ("dark", "Dark"), ("system", "System")],
                        default="light",
                        max_length=12,
                    ),
                ),
                ("logo_file", models.FileField(blank=True, null=True, upload_to=apps.preferences.models._org_logo_upload_path)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "organization",
                    models.OneToOneField(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="workspace_preferences",
                        to="organizations.organization",
                    ),
                ),
            ],
            options={"db_table": "teamflow_workspace_preferences"},
        ),
    ]
