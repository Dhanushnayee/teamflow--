from django.db import models

from apps.organizations.models import Organization, OrganizationMembership
from apps.projects.models import Project
from apps.tasks.models import Task
from apps.teams.models import Team


class FileFolder(models.Model):
    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="file_folders",
    )
    parent_folder = models.ForeignKey(
        "self",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="subfolders",
    )
    name = models.CharField(max_length=160)
    description = models.TextField(blank=True, default="")
    visibility = models.CharField(
        max_length=20,
        choices=[
            ("organization", "Organization"),
            ("team", "Team"),
            ("project", "Project"),
            ("private", "Private"),
        ],
        default="organization",
    )
    related_project = models.ForeignKey(
        Project,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="document_folders",
    )
    related_team = models.ForeignKey(
        Team,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="document_folders",
    )
    created_by = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_folders",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "file_folders"
        ordering = ["name", "id"]
        indexes = [
            models.Index(fields=["organization", "parent_folder"]),
        ]

    def __str__(self):
        return self.name


class ManagedFile(models.Model):
    STATUS_CHOICES = [
        ("active", "Active"),
        ("deleted", "Deleted"),
    ]

    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="managed_files",
    )
    folder = models.ForeignKey(
        FileFolder,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="files",
    )
    name = models.CharField(max_length=220)
    original_filename = models.CharField(max_length=220)
    stored_filename = models.CharField(max_length=255, unique=True)
    extension = models.CharField(max_length=16, db_index=True)
    mime_type = models.CharField(max_length=120)
    size = models.PositiveBigIntegerField(default=0)
    current_version = models.PositiveIntegerField(default=1)
    uploaded_by = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="uploaded_managed_files",
    )
    related_project = models.ForeignKey(
        Project,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="managed_files",
    )
    related_team = models.ForeignKey(
        Team,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="managed_files",
    )
    related_task = models.ForeignKey(
        Task,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="managed_files",
    )
    related_conversation_id = models.PositiveBigIntegerField(null=True, blank=True)
    related_meeting_id = models.PositiveBigIntegerField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="active")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "managed_files"
        ordering = ["-updated_at", "-id"]
        indexes = [
            models.Index(fields=["organization", "status", "folder"]),
            models.Index(fields=["organization", "related_project"]),
            models.Index(fields=["organization", "related_team"]),
            models.Index(fields=["organization", "uploaded_by"]),
        ]

    def __str__(self):
        return f"{self.name} (v{self.current_version})"


class FileVersion(models.Model):
    managed_file = models.ForeignKey(
        ManagedFile,
        on_delete=models.CASCADE,
        related_name="versions",
    )
    version_number = models.PositiveIntegerField()
    stored_filename = models.CharField(max_length=255, unique=True)
    original_filename = models.CharField(max_length=220)
    mime_type = models.CharField(max_length=120)
    size = models.PositiveBigIntegerField(default=0)
    change_note = models.CharField(max_length=255, blank=True, default="")
    uploaded_by = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="uploaded_file_versions",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "file_versions"
        ordering = ["-version_number"]
        constraints = [
            models.UniqueConstraint(
                fields=["managed_file", "version_number"],
                name="uniq_file_version_number",
            )
        ]


class FilePermission(models.Model):
    PERMISSION_CHOICES = [
        ("owner", "Owner"),
        ("editor", "Editor"),
        ("viewer", "Viewer"),
    ]

    managed_file = models.ForeignKey(
        ManagedFile,
        on_delete=models.CASCADE,
        related_name="permissions",
    )
    user = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.CASCADE,
        related_name="file_permissions",
    )
    permission = models.CharField(max_length=20, choices=PERMISSION_CHOICES, default="viewer")
    granted_by = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="granted_file_permissions",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "file_permissions"
        constraints = [
            models.UniqueConstraint(
                fields=["managed_file", "user"],
                name="uniq_managed_file_user_permission",
            )
        ]


class FileComment(models.Model):
    managed_file = models.ForeignKey(
        ManagedFile,
        on_delete=models.CASCADE,
        related_name="comments",
    )
    user = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.CASCADE,
        related_name="file_comments",
    )
    parent_comment = models.ForeignKey(
        "self",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="replies",
    )
    content = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "file_comments"
        ordering = ["created_at", "id"]


class FileActivity(models.Model):
    managed_file = models.ForeignKey(
        ManagedFile,
        on_delete=models.CASCADE,
        related_name="activities",
    )
    actor = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="file_activities",
    )
    action = models.CharField(max_length=60, db_index=True)
    metadata = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "file_activities"
        ordering = ["-created_at", "-id"]
