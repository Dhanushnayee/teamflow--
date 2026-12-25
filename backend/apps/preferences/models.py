import os
import uuid

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models

from apps.organizations.models import Organization

ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
ALLOWED_IMAGE_MIME_TYPES = {"image/jpeg", "image/png", "image/webp"}
IMPLEMENTED_LANGUAGES = [("en", "English")]


def _avatar_upload_path(instance, filename):
    ext = os.path.splitext(filename or "")[1].lower()
    if ext not in ALLOWED_IMAGE_EXTENSIONS:
        ext = ".png"
    return f"avatars/user_{instance.user_id}/{uuid.uuid4().hex}{ext}"


def _org_logo_upload_path(instance, filename):
    ext = os.path.splitext(filename or "")[1].lower()
    if ext not in ALLOWED_IMAGE_EXTENSIONS:
        ext = ".png"
    return f"org_logos/org_{instance.organization_id}/{uuid.uuid4().hex}{ext}"


def validate_image_upload(uploaded_file):
    if not uploaded_file:
        raise ValidationError("Image file is required.")
    max_bytes = getattr(settings, "PROFILE_IMAGE_MAX_BYTES", 2 * 1024 * 1024)
    if uploaded_file.size > max_bytes:
        raise ValidationError(f"Image exceeds maximum allowed size of {max_bytes // (1024 * 1024)} MB.")
    ext = os.path.splitext(uploaded_file.name or "")[1].lower()
    if ext not in ALLOWED_IMAGE_EXTENSIONS:
        raise ValidationError("Only JPG, JPEG, PNG, and WebP images are allowed.")
    content_type = (getattr(uploaded_file, "content_type", "") or "").lower()
    if content_type and content_type not in ALLOWED_IMAGE_MIME_TYPES:
        raise ValidationError("Unsupported image MIME type.")
    # Inspect magic bytes to prevent spoofed extensions
    pos = uploaded_file.tell()
    header = uploaded_file.read(16)
    uploaded_file.seek(pos)
    is_jpeg = header[:3] == b"\xff\xd8\xff"
    is_png = header[:8] == b"\x89PNG\r\n\x1a\n"
    is_webp = len(header) >= 12 and header[:4] == b"RIFF" and header[8:12] == b"WEBP"
    if not (is_jpeg or is_png or is_webp):
        raise ValidationError("Uploaded file content is not a valid JPG, PNG, or WebP image.")


class ThemeChoice(models.TextChoices):
    LIGHT = "light", "Light"
    DARK = "dark", "Dark"
    SYSTEM = "system", "System"


class LayoutDensityChoice(models.TextChoices):
    COMFORTABLE = "comfortable", "Comfortable"
    COMPACT = "compact", "Compact"


class TimeFormatChoice(models.TextChoices):
    HOUR_12 = "12h", "12-hour"
    HOUR_24 = "24h", "24-hour"


class DateFormatChoice(models.TextChoices):
    ISO = "YYYY-MM-DD", "YYYY-MM-DD"
    US = "MM/DD/YYYY", "MM/DD/YYYY"
    EU = "DD/MM/YYYY", "DD/MM/YYYY"
    MEDIUM = "MMM D, YYYY", "MMM D, YYYY"


class UserProfileExtension(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="teamflow_profile",
    )
    bio = models.TextField(blank=True, default="", max_length=600)
    location = models.CharField(max_length=160, blank=True, default="")
    phone = models.CharField(max_length=40, blank=True, default="")
    avatar = models.FileField(upload_to=_avatar_upload_path, null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "teamflow_user_profile_extensions"

    def __str__(self):
        return f"Profile extension for user {self.user_id}"


class UserPreference(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="teamflow_preferences",
    )
    theme = models.CharField(
        max_length=12,
        choices=ThemeChoice.choices,
        default=ThemeChoice.LIGHT,
    )
    layout_density = models.CharField(
        max_length=16,
        choices=LayoutDensityChoice.choices,
        default=LayoutDensityChoice.COMFORTABLE,
    )
    sidebar_collapsed = models.BooleanField(default=False)
    reduced_motion = models.BooleanField(default=False)
    timezone = models.CharField(max_length=64, default="UTC")
    language = models.CharField(
        max_length=16,
        choices=IMPLEMENTED_LANGUAGES,
        default="en",
    )
    date_format = models.CharField(
        max_length=24,
        choices=DateFormatChoice.choices,
        default=DateFormatChoice.ISO,
    )
    time_format = models.CharField(
        max_length=8,
        choices=TimeFormatChoice.choices,
        default=TimeFormatChoice.HOUR_12,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "teamflow_user_preferences"

    def __str__(self):
        return f"Preferences for user {self.user_id}"


class WorkspacePreference(models.Model):
    organization = models.OneToOneField(
        Organization,
        on_delete=models.CASCADE,
        related_name="workspace_preferences",
    )
    working_days = models.JSONField(default=list, blank=True)
    work_start_time = models.CharField(max_length=8, default="09:00")
    work_end_time = models.CharField(max_length=8, default="17:00")
    week_starts_on = models.CharField(max_length=12, default="monday")
    default_date_format = models.CharField(
        max_length=24,
        choices=DateFormatChoice.choices,
        default=DateFormatChoice.ISO,
    )
    default_theme = models.CharField(
        max_length=12,
        choices=ThemeChoice.choices,
        default=ThemeChoice.LIGHT,
    )
    logo_file = models.FileField(upload_to=_org_logo_upload_path, null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "teamflow_workspace_preferences"

    def save(self, *args, **kwargs):
        if not self.working_days:
            self.working_days = ["mon", "tue", "wed", "thu", "fri"]
        super().save(*args, **kwargs)

    def __str__(self):
        return f"Workspace preferences for {self.organization.name}"


def default_workspace_layout():
    return {
        "show_pinned_projects": True,
        "show_focus": True,
        "show_schedule": True,
        "show_recent_updates": True,
        "show_recent_items": True,
        "focus_default_tab": "all",
        "compact_cards": False,
    }


class UserWorkspacePreference(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="workspace_dashboard_preferences",
    )
    pinned_project_ids = models.JSONField(default=list, blank=True)
    recent_projects = models.JSONField(default=list, blank=True)
    recent_tasks = models.JSONField(default=list, blank=True)
    layout_preferences = models.JSONField(default=default_workspace_layout, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "teamflow_user_workspace_preferences"

    def __str__(self):
        return f"My Workspace preferences for user {self.user_id}"
