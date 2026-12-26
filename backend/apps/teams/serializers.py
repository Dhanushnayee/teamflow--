from urllib.parse import urlparse

from rest_framework import serializers

from apps.organizations.models import Organization, OrganizationMembership

from .models import Team, TeamActivity, TeamMemberRole, TeamMembership, TeamStatus


def validate_safe_avatar_url(value):
    trimmed = (value or "").strip()
    if not trimmed:
        return ""
    if trimmed.startswith("/") and not trimmed.startswith("//"):
        return trimmed
    parsed = urlparse(trimmed)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise serializers.ValidationError("Avatar URL must start with http://, https://, or /.")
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
        "phone": org_membership.phone,
        "job_title": org_membership.job_title,
        "department": org_membership.department,
        "org_role": org_membership.role,
        "org_role_label": org_membership.get_role_display(),
        "status": org_membership.status,
    }


class TeamActivitySerializer(serializers.ModelSerializer):
    team_name = serializers.CharField(source="team.name", read_only=True)

    class Meta:
        model = TeamActivity
        fields = [
            "id",
            "team",
            "team_name",
            "action",
            "description",
            "actor_name",
            "created_at",
        ]
        read_only_fields = fields


class TeamMembershipSerializer(serializers.ModelSerializer):
    role_label = serializers.CharField(source="get_role_display", read_only=True)
    employee = serializers.SerializerMethodField()
    team_name = serializers.CharField(source="team.name", read_only=True)
    department = serializers.CharField(source="team.department", read_only=True)

    class Meta:
        model = TeamMembership
        fields = [
            "id",
            "team",
            "team_name",
            "department",
            "organization_membership",
            "role",
            "role_label",
            "joined_at",
            "employee",
        ]
        read_only_fields = ["id", "team_name", "department", "role_label", "employee"]

    def get_employee(self, obj):
        return _employee_summary(obj.organization_membership)


class TeamMembershipWriteSerializer(serializers.Serializer):
    organization_membership = serializers.PrimaryKeyRelatedField(
        queryset=OrganizationMembership.objects.select_related("organization", "employee")
    )
    role = serializers.ChoiceField(
        choices=TeamMemberRole.choices,
        default=TeamMemberRole.MEMBER,
        required=False,
    )
    joined_at = serializers.DateField(required=False)


class TeamMembershipUpdateSerializer(serializers.Serializer):
    role = serializers.ChoiceField(choices=TeamMemberRole.choices, required=False)
    target_team = serializers.PrimaryKeyRelatedField(
        queryset=Team.objects.all(),
        required=False,
    )


class TeamLeaderAssignSerializer(serializers.Serializer):
    leader = serializers.PrimaryKeyRelatedField(
        queryset=OrganizationMembership.objects.select_related("organization", "employee"),
        allow_null=True,
    )


class TeamSerializer(serializers.ModelSerializer):
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    leader_details = serializers.SerializerMethodField()
    member_count = serializers.IntegerField(read_only=True)
    organization_name = serializers.CharField(source="organization.name", read_only=True)
    member_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1),
        write_only=True,
        required=False,
        default=list,
    )
    slug = serializers.SlugField(required=False, allow_blank=True)
    avatar = serializers.CharField(required=False, allow_blank=True, default="")

    class Meta:
        model = Team
        fields = [
            "id",
            "organization",
            "organization_name",
            "name",
            "slug",
            "description",
            "avatar",
            "department",
            "leader",
            "leader_details",
            "status",
            "status_label",
            "member_count",
            "member_ids",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "organization_name",
            "leader_details",
            "status_label",
            "member_count",
            "created_at",
            "updated_at",
        ]

    def get_leader_details(self, obj):
        return _employee_summary(obj.leader)

    def validate_avatar(self, value):
        return validate_safe_avatar_url(value)

    def validate_name(self, value):
        cleaned = (value or "").strip()
        if len(cleaned) < 2:
            raise serializers.ValidationError("Team name must be at least 2 characters.")
        return cleaned

    def validate_department(self, value):
        cleaned = (value or "").strip()
        if not cleaned:
            raise serializers.ValidationError("Department is required.")
        return cleaned

    def validate_status(self, value):
        if value not in TeamStatus.values:
            raise serializers.ValidationError("Invalid team status.")
        return value

    def validate(self, attrs):
        org = attrs.get("organization") or (self.instance.organization if self.instance else None)
        name = attrs.get("name") or (self.instance.name if self.instance else None)
        leader = attrs.get("leader", self.instance.leader if self.instance else None)
        member_ids = attrs.get("member_ids", None)

        if org and name:
            dup_qs = Team.objects.filter(organization=org, name__iexact=name)
            if self.instance:
                dup_qs = dup_qs.exclude(pk=self.instance.pk)
            if dup_qs.exists():
                raise serializers.ValidationError(
                    {"name": "A team with this name already exists in this organization."}
                )

        if leader and org and leader.organization_id != org.id:
            raise serializers.ValidationError(
                {"leader": "Team leader must belong to the same organization."}
            )

        if member_ids is not None and org:
            unique_ids = list(dict.fromkeys(member_ids))
            memberships = list(
                OrganizationMembership.objects.filter(id__in=unique_ids)
            )
            found_ids = {m.id for m in memberships}
            missing = [mid for mid in unique_ids if mid not in found_ids]
            if missing:
                raise serializers.ValidationError(
                    {"member_ids": f"Employee membership(s) not found: {missing}."}
                )
            cross_org = [m.id for m in memberships if m.organization_id != org.id]
            if cross_org:
                raise serializers.ValidationError(
                    {
                        "member_ids": (
                            "Cannot assign employees from a different organization."
                        )
                    }
                )
            attrs["member_ids"] = unique_ids

        return attrs
