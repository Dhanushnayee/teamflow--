"""MySQL-backed models for TeamFlow Infinite Whiteboard module."""
from django.db import models

from apps.organizations.models import Organization, OrganizationMembership
from apps.projects.models import Project
from apps.teams.models import Team


class WhiteboardVisibility(models.TextChoices):
    PRIVATE = "private", "Private"
    TEAM = "team", "Team"
    PROJECT = "project", "Project"
    ORGANIZATION = "organization", "Organization"


class WhiteboardRole(models.TextChoices):
    OWNER = "owner", "Owner"
    EDITOR = "editor", "Editor"
    VIEWER = "viewer", "Viewer"


class Whiteboard(models.Model):
    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="whiteboards",
    )
    team = models.ForeignKey(
        Team,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="whiteboards",
    )
    project = models.ForeignKey(
        Project,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="whiteboards",
    )
    owner = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.CASCADE,
        related_name="owned_whiteboards",
    )
    title = models.CharField(max_length=180)
    description = models.TextField(blank=True, default="")
    visibility = models.CharField(
        max_length=20,
        choices=WhiteboardVisibility.choices,
        default=WhiteboardVisibility.ORGANIZATION,
        db_index=True,
    )
    category = models.CharField(max_length=64, default="general", db_index=True)
    background = models.CharField(max_length=24, default="dots")
    viewport = models.JSONField(default=dict, blank=True)
    thumbnail_svg = models.TextField(blank=True, default="")
    revision = models.PositiveIntegerField(default=1)
    is_archived = models.BooleanField(default=False, db_index=True)
    favorite_member_ids = models.JSONField(default=list, blank=True)
    last_opened_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True, db_index=True)

    class Meta:
        db_table = "whiteboards"
        ordering = ["-updated_at", "-id"]
        indexes = [
            models.Index(fields=["organization", "visibility", "is_archived"]),
            models.Index(fields=["owner", "is_archived"]),
        ]

    def __str__(self):
        return self.title


class WhiteboardCollaborator(models.Model):
    board = models.ForeignKey(
        Whiteboard,
        on_delete=models.CASCADE,
        related_name="collaborators",
    )
    member = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.CASCADE,
        related_name="whiteboard_collaborations",
    )
    role = models.CharField(
        max_length=16,
        choices=WhiteboardRole.choices,
        default=WhiteboardRole.EDITOR,
    )
    added_by = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="whiteboard_invites_sent",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "whiteboard_collaborators"
        unique_together = [("board", "member")]
        ordering = ["id"]

    def __str__(self):
        return f"{self.board_id}:{self.member_id} ({self.role})"


class WhiteboardObject(models.Model):
    board = models.ForeignKey(
        Whiteboard,
        on_delete=models.CASCADE,
        related_name="board_objects",
    )
    object_id = models.CharField(max_length=64, db_index=True)
    object_type = models.CharField(max_length=32, db_index=True)
    x = models.FloatField(default=0.0)
    y = models.FloatField(default=0.0)
    width = models.FloatField(default=160.0)
    height = models.FloatField(default=100.0)
    rotation = models.FloatField(default=0.0)
    z_index = models.IntegerField(default=0)
    group_id = models.CharField(max_length=64, blank=True, default="", db_index=True)
    locked = models.BooleanField(default=False)
    data = models.JSONField(default=dict, blank=True)
    version = models.PositiveIntegerField(default=1)
    updated_by = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="whiteboard_object_updates",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "whiteboard_objects"
        unique_together = [("board", "object_id")]
        ordering = ["z_index", "id"]
        indexes = [
            models.Index(fields=["board", "z_index"]),
        ]

    def __str__(self):
        return f"{self.board_id}:{self.object_id} ({self.object_type})"


class WhiteboardVersion(models.Model):
    board = models.ForeignKey(
        Whiteboard,
        on_delete=models.CASCADE,
        related_name="versions",
    )
    version_number = models.PositiveIntegerField()
    label = models.CharField(max_length=120, blank=True, default="")
    objects_snapshot = models.JSONField(default=list)
    viewport_snapshot = models.JSONField(default=dict, blank=True)
    created_by = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="whiteboard_versions",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "whiteboard_versions"
        ordering = ["-version_number", "-id"]
        unique_together = [("board", "version_number")]


class WhiteboardTemplate(models.Model):
    slug = models.SlugField(max_length=80, unique=True)
    title = models.CharField(max_length=140)
    category = models.CharField(max_length=64, db_index=True)
    description = models.TextField(blank=True, default="")
    objects_template = models.JSONField(default=list)
    is_system = models.BooleanField(default=True)
    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="whiteboard_templates",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "whiteboard_templates"
        ordering = ["category", "title"]

    def __str__(self):
        return self.title


class WhiteboardAsset(models.Model):
    board = models.ForeignKey(
        Whiteboard,
        on_delete=models.CASCADE,
        related_name="assets",
    )
    original_filename = models.CharField(max_length=220)
    stored_filename = models.CharField(max_length=255, unique=True)
    mime_type = models.CharField(max_length=80)
    size_bytes = models.PositiveIntegerField(default=0)
    uploaded_by = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="whiteboard_assets",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "whiteboard_assets"
        ordering = ["-created_at"]
