# Generated initial migration for TeamFlow Phase 4 Organization Management
import django.db.models.deletion
import django.utils.timezone
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True

    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="Organization",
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
                ("name", models.CharField(max_length=160)),
                ("slug", models.SlugField(max_length=180, unique=True)),
                ("description", models.TextField(blank=True, default="")),
                ("logo", models.URLField(blank=True, default="", max_length=500)),
                ("industry", models.CharField(blank=True, default="", max_length=120)),
                (
                    "company_size",
                    models.CharField(blank=True, default="1-10", max_length=40),
                ),
                ("location", models.CharField(blank=True, default="", max_length=160)),
                ("email", models.EmailField(max_length=254)),
                ("phone", models.CharField(blank=True, default="", max_length=40)),
                ("website", models.URLField(blank=True, default="", max_length=300)),
                ("address", models.TextField(blank=True, default="")),
                ("timezone", models.CharField(default="UTC", max_length=64)),
                ("date_format", models.CharField(default="YYYY-MM-DD", max_length=32)),
                ("default_language", models.CharField(default="en", max_length=16)),
                (
                    "status",
                    models.CharField(
                        choices=[
                            ("active", "Active"),
                            ("inactive", "Inactive"),
                            ("suspended", "Suspended"),
                        ],
                        db_index=True,
                        default="active",
                        max_length=20,
                    ),
                ),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
            ],
            options={
                "db_table": "teamflow_organizations",
                "ordering": ["-created_at"],
            },
        ),
        migrations.CreateModel(
            name="OrganizationActivity",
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
                ("action", models.CharField(max_length=80)),
                ("description", models.CharField(max_length=255)),
                ("actor_name", models.CharField(default="Workspace Admin", max_length=120)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "organization",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="activities",
                        to="organizations.organization",
                    ),
                ),
            ],
            options={
                "db_table": "teamflow_organization_activities",
                "ordering": ["-created_at"],
            },
        ),
        migrations.CreateModel(
            name="OrganizationMembership",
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
                ("employee_code", models.CharField(db_index=True, max_length=40)),
                ("phone", models.CharField(blank=True, default="", max_length=40)),
                (
                    "role",
                    models.CharField(
                        choices=[
                            ("organization_admin", "Organization Admin"),
                            ("project_manager", "Project Manager"),
                            ("team_leader", "Team Leader"),
                            ("employee", "Employee"),
                        ],
                        db_index=True,
                        default="employee",
                        max_length=32,
                    ),
                ),
                ("department", models.CharField(db_index=True, max_length=100)),
                ("job_title", models.CharField(max_length=120)),
                ("joined_at", models.DateField(default=django.utils.timezone.now)),
                (
                    "status",
                    models.CharField(
                        choices=[
                            ("active", "Active"),
                            ("on_leave", "On Leave"),
                            ("inactive", "Inactive"),
                        ],
                        db_index=True,
                        default="active",
                        max_length=20,
                    ),
                ),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "employee",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="organization_memberships",
                        to=settings.AUTH_USER_MODEL,
                    ),
                ),
                (
                    "organization",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="memberships",
                        to="organizations.organization",
                    ),
                ),
            ],
            options={
                "db_table": "teamflow_organization_memberships",
                "ordering": ["-joined_at", "employee_code"],
            },
        ),
        migrations.AddIndex(
            model_name="organization",
            index=models.Index(
                fields=["status", "created_at"], name="tf_org_status_created_idx"
            ),
        ),
        migrations.AddIndex(
            model_name="organization",
            index=models.Index(fields=["industry"], name="tf_org_industry_idx"),
        ),
        migrations.AddIndex(
            model_name="organizationactivity",
            index=models.Index(
                fields=["organization", "-created_at"], name="tf_org_act_recent_idx"
            ),
        ),
        migrations.AddIndex(
            model_name="organizationmembership",
            index=models.Index(
                fields=["organization", "department"], name="tf_mem_org_dept_idx"
            ),
        ),
        migrations.AddIndex(
            model_name="organizationmembership",
            index=models.Index(
                fields=["organization", "role", "status"],
                name="tf_mem_org_role_status_idx",
            ),
        ),
        migrations.AddConstraint(
            model_name="organizationmembership",
            constraint=models.UniqueConstraint(
                fields=("organization", "employee"),
                name="tf_unique_org_employee_user",
            ),
        ),
        migrations.AddConstraint(
            model_name="organizationmembership",
            constraint=models.UniqueConstraint(
                fields=("organization", "employee_code"),
                name="tf_unique_org_employee_code",
            ),
        ),
    ]
