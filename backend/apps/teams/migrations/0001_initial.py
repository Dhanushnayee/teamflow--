import django.db.models.deletion
import django.db.models.functions.text
import django.utils.timezone
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True

    dependencies = [
        ("organizations", "0001_initial"),
    ]

    operations = [
        migrations.CreateModel(
            name="Team",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("name", models.CharField(max_length=140)),
                ("slug", models.SlugField(db_index=True, max_length=160)),
                ("description", models.TextField(blank=True, default="")),
                ("avatar", models.URLField(blank=True, default="", max_length=500)),
                ("department", models.CharField(db_index=True, max_length=100)),
                (
                    "status",
                    models.CharField(
                        choices=[("active", "Active"), ("inactive", "Inactive"), ("archived", "Archived")],
                        db_index=True,
                        default="active",
                        max_length=20,
                    ),
                ),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "leader",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="led_teams",
                        to="organizations.organizationmembership",
                    ),
                ),
                (
                    "organization",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="teams",
                        to="organizations.organization",
                    ),
                ),
            ],
            options={
                "db_table": "teamflow_teams",
                "ordering": ["name"],
                "indexes": [
                    models.Index(fields=["organization", "status"], name="tf_team_org_status_idx"),
                    models.Index(fields=["organization", "department"], name="tf_team_org_dept_idx"),
                    models.Index(fields=["organization", "name"], name="tf_team_org_name_idx"),
                ],
                "constraints": [
                    models.UniqueConstraint(
                        django.db.models.functions.text.Lower("name"),
                        models.F("organization"),
                        name="tf_unique_team_name_per_org",
                    ),
                    models.UniqueConstraint(
                        fields=("organization", "slug"),
                        name="tf_unique_team_slug_per_org",
                    ),
                ],
            },
        ),
        migrations.CreateModel(
            name="TeamActivity",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("action", models.CharField(max_length=80)),
                ("description", models.CharField(max_length=255)),
                ("actor_name", models.CharField(default="Alex Rivera", max_length=120)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "team",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="activities",
                        to="teams.team",
                    ),
                ),
            ],
            options={
                "db_table": "teamflow_team_activities",
                "ordering": ["-created_at"],
                "indexes": [
                    models.Index(fields=["team", "-created_at"], name="tf_team_act_recent_idx"),
                ],
            },
        ),
        migrations.CreateModel(
            name="TeamMembership",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                (
                    "role",
                    models.CharField(
                        choices=[
                            ("team_leader", "Team Leader"),
                            ("senior_member", "Senior Member"),
                            ("member", "Member"),
                            ("contributor", "Contributor"),
                        ],
                        db_index=True,
                        default="member",
                        max_length=32,
                    ),
                ),
                ("joined_at", models.DateField(default=django.utils.timezone.now)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "organization_membership",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="team_memberships",
                        to="organizations.organizationmembership",
                    ),
                ),
                (
                    "team",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="memberships",
                        to="teams.team",
                    ),
                ),
            ],
            options={
                "db_table": "teamflow_team_memberships",
                "ordering": ["-joined_at", "id"],
                "indexes": [
                    models.Index(fields=["team", "role"], name="tf_tmem_team_role_idx"),
                    models.Index(fields=["organization_membership"], name="tf_tmem_org_member_idx"),
                ],
                "constraints": [
                    models.UniqueConstraint(
                        fields=("team", "organization_membership"),
                        name="tf_unique_team_org_membership",
                    ),
                ],
            },
        ),
    ]
