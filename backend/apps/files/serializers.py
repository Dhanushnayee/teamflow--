from rest_framework import serializers

from .models import (
    FileActivity,
    FileComment,
    FileFolder,
    FilePermission,
    FileVersion,
    ManagedFile,
)


class FileFolderSerializer(serializers.ModelSerializer):
    created_by_name = serializers.CharField(source="created_by.full_name", read_only=True, default=None)
    project_name = serializers.CharField(source="related_project.name", read_only=True, default=None)
    team_name = serializers.CharField(source="related_team.name", read_only=True, default=None)

    class Meta:
        model = FileFolder
        fields = [
            "id",
            "organization",
            "parent_folder",
            "name",
            "description",
            "visibility",
            "related_project",
            "project_name",
            "related_team",
            "team_name",
            "created_by",
            "created_by_name",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_by", "created_at", "updated_at"]


class ManagedFileSerializer(serializers.ModelSerializer):
    uploaded_by_name = serializers.CharField(source="uploaded_by.full_name", read_only=True, default=None)
    folder_name = serializers.CharField(source="folder.name", read_only=True, default=None)
    project_name = serializers.CharField(source="related_project.name", read_only=True, default=None)
    team_name = serializers.CharField(source="related_team.name", read_only=True, default=None)
    task_key = serializers.CharField(source="related_task.task_key", read_only=True, default=None)
    download_url = serializers.SerializerMethodField()

    class Meta:
        model = ManagedFile
        # Explicitly exclude stored_filename so internal storage paths are never leaked.
        fields = [
            "id",
            "organization",
            "folder",
            "folder_name",
            "name",
            "original_filename",
            "extension",
            "mime_type",
            "size",
            "current_version",
            "uploaded_by",
            "uploaded_by_name",
            "related_project",
            "project_name",
            "related_team",
            "team_name",
            "related_task",
            "task_key",
            "related_conversation_id",
            "related_meeting_id",
            "status",
            "download_url",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "original_filename",
            "extension",
            "mime_type",
            "size",
            "current_version",
            "uploaded_by",
            "status",
            "created_at",
            "updated_at",
        ]

    def get_download_url(self, obj):
        return f"/api/files/{obj.id}/download/"


class FileVersionSerializer(serializers.ModelSerializer):
    uploaded_by_name = serializers.CharField(source="uploaded_by.full_name", read_only=True, default=None)
    download_url = serializers.SerializerMethodField()

    class Meta:
        model = FileVersion
        fields = [
            "id",
            "managed_file",
            "version_number",
            "original_filename",
            "mime_type",
            "size",
            "change_note",
            "uploaded_by",
            "uploaded_by_name",
            "download_url",
            "created_at",
        ]
        read_only_fields = fields

    def get_download_url(self, obj):
        return f"/api/files/{obj.managed_file_id}/versions/{obj.id}/download/"


class FilePermissionSerializer(serializers.ModelSerializer):
    user_name = serializers.CharField(source="user.full_name", read_only=True)
    user_email = serializers.CharField(source="user.email", read_only=True)
    granted_by_name = serializers.CharField(source="granted_by.full_name", read_only=True, default=None)

    class Meta:
        model = FilePermission
        fields = [
            "id",
            "managed_file",
            "user",
            "user_name",
            "user_email",
            "permission",
            "granted_by",
            "granted_by_name",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "managed_file", "granted_by", "created_at", "updated_at"]


class FileCommentSerializer(serializers.ModelSerializer):
    user_name = serializers.CharField(source="user.full_name", read_only=True)

    class Meta:
        model = FileComment
        fields = [
            "id",
            "managed_file",
            "user",
            "user_name",
            "parent_comment",
            "content",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "managed_file", "user", "created_at", "updated_at"]


class FileActivitySerializer(serializers.ModelSerializer):
    actor_name = serializers.CharField(source="actor.full_name", read_only=True, default=None)

    class Meta:
        model = FileActivity
        fields = [
            "id",
            "managed_file",
            "actor",
            "actor_name",
            "action",
            "metadata",
            "created_at",
        ]
        read_only_fields = fields
