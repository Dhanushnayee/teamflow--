from rest_framework import serializers

from .models import (
    Whiteboard,
    WhiteboardCollaborator,
    WhiteboardObject,
    WhiteboardTemplate,
    WhiteboardVersion,
)


class WhiteboardCollaboratorSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(source="member.full_name", read_only=True)
    email = serializers.EmailField(source="member.email", read_only=True)
    job_title = serializers.CharField(source="member.job_title", read_only=True)

    class Meta:
        model = WhiteboardCollaborator
        fields = ["id", "member", "role", "full_name", "email", "job_title", "created_at"]


class WhiteboardObjectSerializer(serializers.ModelSerializer):
    id = serializers.CharField(source="object_id")
    type = serializers.CharField(source="object_type")
    groupId = serializers.CharField(source="group_id", required=False, allow_blank=True)

    class Meta:
        model = WhiteboardObject
        fields = [
            "id",
            "type",
            "x",
            "y",
            "width",
            "height",
            "rotation",
            "z_index",
            "groupId",
            "locked",
            "data",
            "version",
            "updated_at",
        ]


class WhiteboardListSerializer(serializers.ModelSerializer):
    owner_name = serializers.CharField(source="owner.full_name", read_only=True)
    team_name = serializers.CharField(source="team.name", read_only=True, default=None)
    project_name = serializers.CharField(source="project.name", read_only=True, default=None)
    object_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Whiteboard
        fields = [
            "id",
            "organization",
            "team",
            "team_name",
            "project",
            "project_name",
            "owner",
            "owner_name",
            "title",
            "description",
            "visibility",
            "category",
            "background",
            "thumbnail_svg",
            "revision",
            "object_count",
            "favorite_member_ids",
            "last_opened_at",
            "created_at",
            "updated_at",
        ]


class WhiteboardVersionSerializer(serializers.ModelSerializer):
    created_by_name = serializers.CharField(source="created_by.full_name", read_only=True, default="System")

    class Meta:
        model = WhiteboardVersion
        fields = [
            "id",
            "version_number",
            "label",
            "created_by",
            "created_by_name",
            "created_at",
        ]


class WhiteboardTemplateSerializer(serializers.ModelSerializer):
    class Meta:
        model = WhiteboardTemplate
        fields = [
            "id",
            "slug",
            "title",
            "category",
            "description",
            "objects_template",
            "is_system",
        ]
