import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True

    dependencies = [
        ("organizations", "0001_initial"),
        ("projects", "0001_initial"),
        ("tasks", "0001_initial"),
        ("teams", "0001_initial"),
    ]

    operations = [
        migrations.CreateModel(
            name="FileFolder",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("name", models.CharField(max_length=160)),
                ("description", models.TextField(blank=True, default="")),
                ("visibility", models.CharField(choices=[("organization", "Organization"), ("team", "Team"), ("project", "Project"), ("private", "Private")], default="organization", max_length=20)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("created_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="created_folders", to="organizations.organizationmembership")),
                ("organization", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="file_folders", to="organizations.organization")),
                ("parent_folder", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.CASCADE, related_name="subfolders", to="files.filefolder")),
                ("related_project", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="document_folders", to="projects.project")),
                ("related_team", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="document_folders", to="teams.team")),
            ],
            options={"db_table": "file_folders", "ordering": ["name", "id"]},
        ),
        migrations.CreateModel(
            name="ManagedFile",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("name", models.CharField(max_length=220)),
                ("original_filename", models.CharField(max_length=220)),
                ("stored_filename", models.CharField(max_length=255, unique=True)),
                ("extension", models.CharField(db_index=True, max_length=16)),
                ("mime_type", models.CharField(max_length=120)),
                ("size", models.PositiveBigIntegerField(default=0)),
                ("current_version", models.PositiveIntegerField(default=1)),
                ("related_conversation_id", models.PositiveBigIntegerField(blank=True, null=True)),
                ("related_meeting_id", models.PositiveBigIntegerField(blank=True, null=True)),
                ("status", models.CharField(choices=[("active", "Active"), ("deleted", "Deleted")], default="active", max_length=20)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("folder", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="files", to="files.filefolder")),
                ("organization", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="managed_files", to="organizations.organization")),
                ("related_project", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="managed_files", to="projects.project")),
                ("related_task", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="managed_files", to="tasks.task")),
                ("related_team", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="managed_files", to="teams.team")),
                ("uploaded_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="uploaded_managed_files", to="organizations.organizationmembership")),
            ],
            options={"db_table": "managed_files", "ordering": ["-updated_at", "-id"]},
        ),
        migrations.CreateModel(
            name="FileVersion",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("version_number", models.PositiveIntegerField()),
                ("stored_filename", models.CharField(max_length=255, unique=True)),
                ("original_filename", models.CharField(max_length=220)),
                ("mime_type", models.CharField(max_length=120)),
                ("size", models.PositiveBigIntegerField(default=0)),
                ("change_note", models.CharField(blank=True, default="", max_length=255)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("managed_file", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="versions", to="files.managedfile")),
                ("uploaded_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="uploaded_file_versions", to="organizations.organizationmembership")),
            ],
            options={"db_table": "file_versions", "ordering": ["-version_number"]},
        ),
        migrations.CreateModel(
            name="FilePermission",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("permission", models.CharField(choices=[("owner", "Owner"), ("editor", "Editor"), ("viewer", "Viewer")], default="viewer", max_length=20)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("granted_by", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="granted_file_permissions", to="organizations.organizationmembership")),
                ("managed_file", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="permissions", to="files.managedfile")),
                ("user", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="file_permissions", to="organizations.organizationmembership")),
            ],
            options={"db_table": "file_permissions"},
        ),
        migrations.CreateModel(
            name="FileComment",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("content", models.TextField()),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("managed_file", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="comments", to="files.managedfile")),
                ("parent_comment", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.CASCADE, related_name="replies", to="files.filecomment")),
                ("user", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="file_comments", to="organizations.organizationmembership")),
            ],
            options={"db_table": "file_comments", "ordering": ["created_at", "id"]},
        ),
        migrations.CreateModel(
            name="FileActivity",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("action", models.CharField(db_index=True, max_length=60)),
                ("metadata", models.JSONField(blank=True, default=dict)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("actor", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="file_activities", to="organizations.organizationmembership")),
                ("managed_file", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="activities", to="files.managedfile")),
            ],
            options={"db_table": "file_activities", "ordering": ["-created_at", "-id"]},
        ),
        migrations.AddIndex(model_name="filefolder", index=models.Index(fields=["organization", "parent_folder"], name="file_folder_org_parent_idx")),
        migrations.AddIndex(model_name="managedfile", index=models.Index(fields=["organization", "status", "folder"], name="managed_file_org_st_fld_idx")),
        migrations.AddIndex(model_name="managedfile", index=models.Index(fields=["organization", "related_project"], name="managed_file_org_proj_idx")),
        migrations.AddIndex(model_name="managedfile", index=models.Index(fields=["organization", "related_team"], name="managed_file_org_team_idx")),
        migrations.AddIndex(model_name="managedfile", index=models.Index(fields=["organization", "uploaded_by"], name="managed_file_org_upl_idx")),
        migrations.AddConstraint(model_name="fileversion", constraint=models.UniqueConstraint(fields=("managed_file", "version_number"), name="uniq_file_version_number")),
        migrations.AddConstraint(model_name="filepermission", constraint=models.UniqueConstraint(fields=("managed_file", "user"), name="uniq_managed_file_user_permission")),
    ]
