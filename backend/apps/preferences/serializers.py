from zoneinfo import available_timezones

from rest_framework import serializers

from apps.organizations.models import Organization

from .models import (
    DateFormatChoice,
    IMPLEMENTED_LANGUAGES,
    LayoutDensityChoice,
    ThemeChoice,
    TimeFormatChoice,
    UserPreference,
    UserProfileExtension,
    WorkspacePreference,
)

VALID_TIMEZONES = available_timezones() or {"UTC", "America/New_York", "America/Los_Angeles", "Europe/London", "Asia/Kolkata", "Asia/Tokyo"}
VALID_DAYS = {"mon", "tue", "wed", "thu", "fri", "sat", "sun"}
VALID_WEEK_STARTS = {"sunday", "monday", "saturday"}


def compute_profile_completion(membership, ext):
    checks = [
        bool(membership.employee.get_full_name() or membership.employee.username),
        bool(membership.employee.email),
        bool(ext.phone or membership.phone),
        bool(membership.job_title),
        bool(membership.department),
        bool(ext.bio),
        bool(ext.location),
        bool(ext.avatar),
    ]
    return round((sum(checks) / len(checks)) * 100)


class UserPreferenceSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserPreference
        fields = [
            "theme",
            "layout_density",
            "sidebar_collapsed",
            "reduced_motion",
            "timezone",
            "language",
            "date_format",
            "time_format",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["created_at", "updated_at"]

    def validate_timezone(self, value):
        tz = str(value or "UTC").strip()
        if tz not in VALID_TIMEZONES:
            raise serializers.ValidationError("Select a valid IANA timezone.")
        return tz

    def validate_language(self, value):
        allowed = {code for code, _ in IMPLEMENTED_LANGUAGES}
        if value not in allowed:
            raise serializers.ValidationError("Selected language is not currently supported.")
        return value

    def validate_theme(self, value):
        if value not in ThemeChoice.values:
            raise serializers.ValidationError("Theme must be light, dark, or system.")
        return value

    def validate_layout_density(self, value):
        if value not in LayoutDensityChoice.values:
            raise serializers.ValidationError("Density must be comfortable or compact.")
        return value

    def validate_date_format(self, value):
        if value not in DateFormatChoice.values:
            raise serializers.ValidationError("Unsupported date format.")
        return value

    def validate_time_format(self, value):
        if value not in TimeFormatChoice.values:
            raise serializers.ValidationError("Time format must be 12h or 24h.")
        return value


class ProfileUpdateSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=150, required=False, allow_blank=False)
    phone = serializers.CharField(max_length=40, required=False, allow_blank=True)
    bio = serializers.CharField(max_length=600, required=False, allow_blank=True)
    location = serializers.CharField(max_length=160, required=False, allow_blank=True)
    job_title = serializers.CharField(max_length=120, required=False, allow_blank=False)
    timezone = serializers.CharField(max_length=64, required=False)
    language = serializers.CharField(max_length=16, required=False)

    def validate_timezone(self, value):
        tz = str(value or "").strip()
        if tz and tz not in VALID_TIMEZONES:
            raise serializers.ValidationError("Select a valid IANA timezone.")
        return tz

    def validate_language(self, value):
        allowed = {code for code, _ in IMPLEMENTED_LANGUAGES}
        if value and value not in allowed:
            raise serializers.ValidationError("Selected language is not currently supported.")
        return value


class WorkspaceSettingsSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=160, required=False)
    description = serializers.CharField(required=False, allow_blank=True)
    industry = serializers.CharField(max_length=120, required=False, allow_blank=True)
    website = serializers.URLField(max_length=300, required=False, allow_blank=True)
    email = serializers.EmailField(max_length=254, required=False)
    phone = serializers.CharField(max_length=40, required=False, allow_blank=True)
    address = serializers.CharField(required=False, allow_blank=True)
    location = serializers.CharField(max_length=160, required=False, allow_blank=True)
    timezone = serializers.CharField(max_length=64, required=False)
    date_format = serializers.CharField(max_length=32, required=False)
    default_language = serializers.CharField(max_length=16, required=False)
    working_days = serializers.ListField(
        child=serializers.CharField(max_length=4),
        required=False,
    )
    work_start_time = serializers.CharField(max_length=8, required=False)
    work_end_time = serializers.CharField(max_length=8, required=False)
    week_starts_on = serializers.CharField(max_length=12, required=False)
    default_date_format = serializers.CharField(max_length=24, required=False)
    default_theme = serializers.CharField(max_length=12, required=False)

    def validate_working_days(self, value):
        cleaned = [str(d).lower()[:3] for d in value]
        if any(d not in VALID_DAYS for d in cleaned):
            raise serializers.ValidationError("Working days must be valid weekday codes (mon..sun).")
        return list(dict.fromkeys(cleaned))

    def validate_week_starts_on(self, value):
        low = str(value).lower()
        if low not in VALID_WEEK_STARTS:
            raise serializers.ValidationError("week_starts_on must be sunday, monday, or saturday.")
        return low

    def validate_timezone(self, value):
        if value not in VALID_TIMEZONES:
            raise serializers.ValidationError("Select a valid IANA timezone.")
        return value


VALID_FOCUS_TABS = {"all", "overdue", "today", "upcoming", "high_priority"}
WORKSPACE_BOOL_KEYS = {
    "show_pinned_projects",
    "show_focus",
    "show_schedule",
    "show_recent_updates",
    "show_recent_items",
    "compact_cards",
}


class UserWorkspacePreferenceUpdateSerializer(serializers.Serializer):
    pinned_project_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1),
        max_length=12,
        required=False,
    )
    layout_preferences = serializers.DictField(required=False)

    def validate_layout_preferences(self, value):
        if not isinstance(value, dict):
            raise serializers.ValidationError("layout_preferences must be an object.")
        cleaned = {}
        for key in WORKSPACE_BOOL_KEYS:
            if key in value:
                if not isinstance(value[key], bool):
                    raise serializers.ValidationError(f"{key} must be a boolean.")
                cleaned[key] = value[key]
        if "focus_default_tab" in value:
            tab = str(value["focus_default_tab"]).strip().lower()
            if tab not in VALID_FOCUS_TABS:
                raise serializers.ValidationError("Invalid focus_default_tab value.")
            cleaned["focus_default_tab"] = tab
        return cleaned


class RecentWorkspaceItemSerializer(serializers.Serializer):
    item_type = serializers.ChoiceField(choices=["project", "task"])
    item_id = serializers.IntegerField(min_value=1)
