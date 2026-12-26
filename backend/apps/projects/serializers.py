from urllib.parse import urlparse

from rest_framework import serializers

from apps.organizations.models import OrganizationMembership

from .models import (
    Milestone,
    MilestoneStatus,
    Project,
    ProjectActivity,
    ProjectMemberRole,
    ProjectMembership,
    ProjectPriority,
    ProjectStatus,
)


def validate_safe_logo_url(value):
    trimmed = (value or "").strip()
    if not trimmed:
        return ""
    if trimmed.startswith("/") and not trimmed.startswith("//"):
        return trimmed
    parsed = urlparse(trimmed)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise serializers.ValidationError("Logo URL must start with http://, https://, or /.")
    return trimmed


def _employee_summary(org_membership):
    if not org_membership:
        return None
    user = org_membership.employee
    full_name = (
        user.get_full_name()
        if hasattr(user, "get_full_name") and user.get_full_name()
        else org_membership.employee_code
    )
    return {
        "id": org_membership.id,
        "organization": org_membership.organization_id,
        "employee_id": org_membership.employee_code,
        "full_name": full_name,
        "email": getattr(user, "email", ""),
        "job_title": org_membership.job_title,
        "department": org_membership.department,
        "status": org_membership.status,
    }


class ProjectActivitySerializer(serializers.ModelSerializer):
    project_name = serializers.CharField(source="project.name", read_only=True)
    project_key = serializers.CharField(source="project.project_key", read_only=True)

    class Meta:
        model = ProjectActivity
        fields = [
            "id",
            "project",
            "project_name",
            "project_key",
            "actor",
            "actor_name",
            "action",
            "description",
            "created_at",
        ]
        read_only_fields = fields


class MilestoneSerializer(serializers.ModelSerializer):
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    project_name = serializers.CharField(source="project.name", read_only=True)
    project_key = serializers.CharField(source="project.project_key", read_only=True)

    class Meta:
        model = Milestone
        fields = [
            "id",
            "project",
            "project_name",
            "project_key",
            "title",
            "description",
            "due_date",
            "status",
            "status_label",
            "completed_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "project_name",
            "project_key",
            "status_label",
            "completed_at",
            "created_at",
            "updated_at",
        ]

    def validate_title(self, value):
        cleaned = (value or "").strip()
        if len(cleaned) < 2:
            raise serializers.ValidationError("Milestone title must be at least 2 characters.")
        return cleaned

    def validate_status(self, value):
        if value not in MilestoneStatus.values:
            raise serializers.ValidationError("Select a valid milestone status.")
        return value


class ProjectMembershipSerializer(serializers.ModelSerializer):
    role_label = serializers.CharField(source="get_role_display", read_only=True)
    employee = serializers.SerializerMethodField()

    class Meta:
        model = ProjectMembership
        fields = [
            "id",
            "project",
            "organization_membership",
            "role",
            "role_label",
            "joined_at",
            "employee",
        ]
        read_only_fields = ["id", "role_label", "employee"]

    def get_employee(self, obj):
        return _employee_summary(obj.organization_membership)


class ProjectMembershipWriteSerializer(serializers.Serializer):
    organization_membership = serializers.PrimaryKeyRelatedField(
        queryset=OrganizationMembership.objects.select_related("organization", "employee")
    )
    role = serializers.ChoiceField(
        choices=ProjectMemberRole.choices,
        default=ProjectMemberRole.CONTRIBUTOR,
        required=False,
    )
    joined_at = serializers.DateField(required=False)


class ProjectSerializer(serializers.ModelSerializer):
    organization_name = serializers.CharField(source="organization.name", read_only=True)
    team_name = serializers.CharField(source="team.name", read_only=True, default="")
    manager_details = serializers.SerializerMethodField()
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    priority_label = serializers.CharField(source="get_priority_display", read_only=True)
    member_count = serializers.IntegerField(read_only=True)
    milestone_count = serializers.IntegerField(read_only=True)
    progress_percent = serializers.SerializerMethodField()
    member_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1),
        write_only=True,
        required=False,
        default=list,
    )
    logo = serializers.CharField(required=False, allow_blank=True, default="")

    class Meta:
        model = Project
        fields = [
            "id",
            "organization",
            "organization_name",
            "team",
            "team_name",
            "name",
            "project_key",
            "description",
            "logo",
            "manager",
            "manager_details",
            "start_date",
            "end_date",
            "priority",
            "priority_label",
            "status",
            "status_label",
            "budget",
            "archived",
            "member_count",
            "milestone_count",
            "progress_percent",
            "member_ids",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "organization_name",
            "team_name",
            "manager_details",
            "priority_label",
            "status_label",
            "member_count",
            "milestone_count",
            "progress_percent",
            "created_at",
            "updated_at",
        ]

    def get_manager_details(self, obj):
        return _employee_summary(obj.manager)

    def get_progress_percent(self, _obj):
        # Task Management arrives in Phase 7; do not invent completed task progress.
        return None

    def validate_logo(self, value):
        return validate_safe_logo_url(value)

    def validate_name(self, value):
        cleaned = (value or "").strip()
        if len(cleaned) < 2:
            raise serializers.ValidationError("Project name must be at least 2 characters.")
        return cleaned

    def validate_project_key(self, value):
        cleaned = (value or "").strip().upper()
        if len(cleaned) < 2 or len(cleaned) > 24:
            raise serializers.ValidationError("Project key must be 2–24 characters.")
        return cleaned

    def validate_priority(self, value):
        if value not in ProjectPriority.values:
            raise serializers.ValidationError("Invalid project priority.")
        return value

    def validate_status(self, value):
        if value not in ProjectStatus.values:
            raise serializers.ValidationError("Invalid project status.")
        return value

    def validate(self, attrs):
        org = attrs.get("organization") or (self.instance.organization if self.instance else None)
        name = attrs.get("name") or (self.instance.name if self.instance else None)
        key = attrs.get("project_key") or (self.instance.project_key if self.instance else None)
        team = attrs.get("team", self.instance.team if self.instance else None)
        manager = attrs.get("manager", self.instance.manager if self.instance else None)
        start_date = attrs.get("start_date", self.instance.start_date if self.instance else None)
        end_date = attrs.get("end_date", self.instance.end_date if self.instance else None)
        budget = attrs.get("budget", self.instance.budget if self.instance else None)
        member_ids = attrs.get("member_ids", None)

        if start_date and end_date and end_date < start_date:
            raise serializers.ValidationError(
                {"end_date": "End date cannot be earlier than start date."}
            )
        if budget is not None and budget < 0:
            raise serializers.ValidationError({"budget": "Budget cannot be negative."})

        if org and key:
            dup_key = Project.objects.filter(organization=org, project_key__iexact=key)
            if self.instance:
                dup_key = dup_key.exclude(pk=self.instance.pk)
            if dup_key.exists():
                raise serializers.ValidationError(
                    {"project_key": "Project key must be unique within this organization."}
                )

        if org and name:
            dup_name = Project.objects.filter(organization=org, name__iexact=name)
            if self.instance:
                dup_name = dup_name.exclude(pk=self.instance.pk)
            if dup_name.exists():
                raise serializers.ValidationError(
                    {"name": "A project with this name already exists in this organization."}
                )

        if team and org and team.organization_id != org.id:
            raise serializers.ValidationError(
                {"team": "Assigned team must belong to the same organization."}
            )

        if manager and org and manager.organization_id != org.id:
            raise serializers.ValidationError(
                {"manager": "Project manager must belong to the same organization."}
            )

        if member_ids is not None and org:
            unique_ids = list(dict.fromkeys(member_ids))
            memberships = list(OrganizationMembership.objects.filter(id__in=unique_ids))
            found_ids = {m.id for m in memberships}
            missing = [mid for mid in unique_ids if mid not in found_ids]
            if missing:
                raise serializers.ValidationError(
                    {"member_ids": f"Employee membership(s) not found: {missing}."}
                )
            cross_org = [m.id for m in memberships if m.organization_id != org.id]
            if cross_org:
                raise serializers.ValidationError(
                    {"member_ids": "Project members must belong to the same organization."}
                )
            attrs["member_ids"] = unique_ids

        return attrs
