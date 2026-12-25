from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):
    initial = True

    dependencies = [
        ("organizations", "0001_initial"),
        ("teams", "0001_initial"),
        ("projects", "0001_initial"),
    ]

    operations = [
        migrations.CreateModel(
            name="WhiteboardTemplate",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("slug", models.SlugField(max_length=80, unique=True)),
                ("title", models.CharField(max_length=140)),
                ("category", models.CharField(db_index=True, max_length=64)),
                ("description", models.TextField(blank=True, default="")),
                ("objects_template", models.JSONField(default=list)),
                ("is_system", models.BooleanField(default=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "organization",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="whiteboard_templates",
                        to="organizations.organization",
                    ),
                ),
            ],
            options={"db_table": "whiteboard_templates", "ordering": ["category", "title"]},
        ),
        migrations.CreateModel(
            name="Whiteboard",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("title", models.CharField(max_length=180)),
                ("description", models.TextField(blank=True, default="")),
                (
                    "visibility",
                    models.CharField(
                        choices=[
                            ("private", "Private"),
                            ("team", "Team"),
                            ("project", "Project"),
                            ("organization", "Organization"),
                        ],
                        db_index=True,
                        default="organization",
                        max_length=20,
                    ),
                ),
                ("category", models.CharField(db_index=True, default="general", max_length=64)),
                ("background", models.CharField(default="dots", max_length=24)),
                ("viewport", models.JSONField(blank=True, default=dict)),
                ("thumbnail_svg", models.TextField(blank=True, default="")),
                ("revision", models.PositiveIntegerField(default=1)),
                ("is_archived", models.BooleanField(db_index=True, default=False)),
                ("favorite_member_ids", models.JSONField(blank=True, default=list)),
                ("last_opened_at", models.DateTimeField(blank=True, null=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True, db_index=True)),
                (
                    "organization",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="whiteboards",
                        to="organizations.organization",
                    ),
                ),
                (
                    "owner",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="owned_whiteboards",
                        to="organizations.organizationmembership",
                    ),
                ),
                (
                    "project",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="whiteboards",
                        to="projects.project",
                    ),
                ),
                (
                    "team",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="whiteboards",
                        to="teams.team",
                    ),
                ),
            ],
            options={"db_table": "whiteboards", "ordering": ["-updated_at", "-id"]},
        ),
        migrations.CreateModel(
            name="WhiteboardCollaborator",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                (
                    "role",
                    models.CharField(
                        choices=[("owner", "Owner"), ("editor", "Editor"), ("viewer", "Viewer")],
                        default="editor",
                        max_length=16,
                    ),
                ),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "added_by",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="whiteboard_invites_sent",
                        to="organizations.organizationmembership",
                    ),
                ),
                (
                    "board",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="collaborators",
                        to="whiteboards.whiteboard",
                    ),
                ),
                (
                    "member",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="whiteboard_collaborations",
                        to="organizations.organizationmembership",
                    ),
                ),
            ],
            options={"db_table": "whiteboard_collaborators", "ordering": ["id"], "unique_together": {("board", "member")}},
        ),
        migrations.CreateModel(
            name="WhiteboardObject",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("object_id", models.CharField(db_index=True, max_length=64)),
                ("object_type", models.CharField(db_index=True, max_length=32)),
                ("x", models.FloatField(default=0.0)),
                ("y", models.FloatField(default=0.0)),
                ("width", models.FloatField(default=160.0)),
                ("height", models.FloatField(default=100.0)),
                ("rotation", models.FloatField(default=0.0)),
                ("z_index", models.IntegerField(default=0)),
                ("group_id", models.CharField(blank=True, db_index=True, default="", max_length=64)),
                ("locked", models.BooleanField(default=False)),
                ("data", models.JSONField(blank=True, default=dict)),
                ("version", models.PositiveIntegerField(default=1)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                (
                    "board",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="objects",
                        to="whiteboards.whiteboard",
                    ),
                ),
                (
                    "updated_by",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="whiteboard_object_updates",
                        to="organizations.organizationmembership",
                    ),
                ),
            ],
            options={"db_table": "whiteboard_objects", "ordering": ["z_index", "id"], "unique_together": {("board", "object_id")}},
        ),
        migrations.CreateModel(
            name="WhiteboardVersion",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("version_number", models.PositiveIntegerField()),
                ("label", models.CharField(blank=True, default="", max_length=120)),
                ("objects_snapshot", models.JSONField(default=list)),
                ("viewport_snapshot", models.JSONField(blank=True, default=dict)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "board",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="versions",
                        to="whiteboards.whiteboard",
                    ),
                ),
                (
                    "created_by",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="whiteboard_versions",
                        to="organizations.organizationmembership",
                    ),
                ),
            ],
            options={"db_table": "whiteboard_versions", "ordering": ["-version_number", "-id"], "unique_together": {("board", "version_number")}},
        ),
        migrations.CreateModel(
            name="WhiteboardAsset",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("original_filename", models.CharField(max_length=220)),
                ("stored_filename", models.CharField(max_length=255, unique=True)),
                ("mime_type", models.CharField(max_length=80)),
                ("size_bytes", models.PositiveIntegerField(default=0)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                (
                    "board",
                    models.ForeignKey(
                        on_delete=django.db.models.deletion.CASCADE,
                        related_name="assets",
                        to="whiteboards.whiteboard",
                    ),
                ),
                (
                    "uploaded_by",
                    models.ForeignKey(
                        blank=True,
                        null=True,
                        on_delete=django.db.models.deletion.SET_NULL,
                        related_name="whiteboard_assets",
                        to="organizations.organizationmembership",
                    ),
                ),
            ],
            options={"db_table": "whiteboard_assets", "ordering": ["-created_at"]},
        ),
        migrations.AddIndex(
            model_name="whiteboard",
            index=models.Index(fields=["organization", "visibility", "is_archived"], name="whiteboards_organiz_1b3a12_idx"),
        ),
        migrations.AddIndex(
            model_name="whiteboard",
            index=models.Index(fields=["owner", "is_archived"], name="whiteboards_owner_i_6c0b1a_idx"),
        ),
        migrations.AddIndex(
            model_name="whiteboardobject",
            index=models.Index(fields=["board", "z_index"], name="whiteboard__board_i_3e5a21_idx"),
        ),
    ]
