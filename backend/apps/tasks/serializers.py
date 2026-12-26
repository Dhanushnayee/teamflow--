from rest_framework import serializers

from apps.organizations.models import OrganizationMembership
from .models import (
    Task,
    TaskActivity,
    TaskAttachment,
    TaskComment,
    TaskPriority,
    TaskStatus,
    TaskTag,
    TaskTagAssignment,
)
from .services import is_task_overdue


class TaskTagSerializer(serializers.ModelSerializer):
    class Meta:
        model = TaskTag
        fields = ["id", "name", "color"]


class MembershipSummarySerializer(serializers.ModelSerializer):
    employee_id = serializers.CharField(source="employee_code", read_only=True)
    full_name = serializers.SerializerMethodField()
    email = serializers.EmailField(source="employee.email", read_only=True)
    role_label = serializers.CharField(source="get_role_display", read_only=True)

    class Meta:
        model = OrganizationMembership
        fields = ["id", "employee_id", "full_name", "email", "job_title", "department", "role", "role_label"]

    def get_full_name(self, obj):
        return obj.full_name


class TaskCommentSerializer(serializers.ModelSerializer):
    author_details = MembershipSummarySerializer(source="author", read_only=True)

    class Meta:
        model = TaskComment
        fields = ["id", "task", "author", "author_details", "content", "created_at", "updated_at"]
        read_only_fields = ["id", "task", "created_at", "updated_at"]

    def validate_content(self, value):
        cleaned = (value or "").strip()
        if not cleaned:
            raise serializers.ValidationError("Comment content cannot be empty.")
        return cleaned


class TaskAttachmentSerializer(serializers.ModelSerializer):
    uploaded_by_details = MembershipSummarySerializer(source="uploaded_by", read_only=True)
    download_url = serializers.SerializerMethodField()

    class Meta:
        model = TaskAttachment
        fields = [
            "id",
            "task",
            "uploaded_by",
            "uploaded_by_details",
            "original_filename",
            "file_size",
            "uploaded_at",
            "download_url",
        ]
        read_only_fields = fields

    def get_download_url(self, obj):
        return f"/api/tasks/{obj.task_id}/attachments/{obj.id}/download/"


class TaskActivitySerializer(serializers.ModelSerializer):
    actor_details = MembershipSummarySerializer(source="actor", read_only=True)

    class Meta:
        model = TaskActivity
        fields = ["id", "task", "actor", "actor_details", "action", "description", "created_at"]
        read_only_fields = fields


class TaskSerializer(serializers.ModelSerializer):
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    priority_label = serializers.CharField(source="get_priority_display", read_only=True)
    project_name = serializers.CharField(source="project.name", read_only=True)
    project_key = serializers.CharField(source="project.project_key", read_only=True)
    team_name = serializers.CharField(source="team.name", read_only=True, default="")
    assignee_details = MembershipSummarySerializer(source="assignee", read_only=True)
    created_by_details = MembershipSummarySerializer(source="created_by", read_only=True)
    tags = serializers.SerializerMethodField()
    tag_names = serializers.ListField(
        child=serializers.CharField(max_length=40),
        required=False,
        write_only=True,
    )
    comments_count = serializers.IntegerField(source="comments.count", read_only=True)
    attachments_count = serializers.IntegerField(source="attachments.count", read_only=True)
    is_overdue = serializers.SerializerMethodField()

    class Meta:
        model = Task
        fields = [
            "id",
            "organization",
            "project",
            "project_name",
            "project_key",
            "team",
            "team_name",
            "title",
            "task_key",
            "description",
            "assignee",
            "assignee_details",
            "created_by",
            "created_by_details",
            "priority",
            "priority_label",
            "status",
            "status_label",
            "position",
            "start_date",
            "due_date",
            "estimated_hours",
            "actual_hours",
            "tags",
            "tag_names",
            "comments_count",
            "attachments_count",
            "is_overdue",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "task_key", "created_at", "updated_at"]

    def get_tags(self, obj):
        return [
            {"id": a.tag.id, "name": a.tag.name, "color": a.tag.color}
            for a in obj.tag_assignments.select_related("tag").all()
        ]

    def get_is_overdue(self, obj):
        return is_task_overdue(obj)

    def validate(self, attrs):
        instance = self.instance
        org = attrs.get("organization") or (instance.organization if instance else None)
        project = attrs.get("project") or (instance.project if instance else None)
        team = attrs.get("team", instance.team if instance else None)
        assignee = attrs.get("assignee", instance.assignee if instance else None)
        start_date = attrs.get("start_date", instance.start_date if instance else None)
        due_date = attrs.get("due_date", instance.due_date if instance else None)
        est = attrs.get("estimated_hours", instance.estimated_hours if instance else None)
        act = attrs.get("actual_hours", instance.actual_hours if instance else None)

        if project and org and project.organization_id != org.id:
            raise serializers.ValidationError(
                {"project": "Selected project does not belong to this organization."}
            )
        if team and org and team.organization_id != org.id:
            raise serializers.ValidationError(
                {"team": "Selected team must belong to the same organization."}
            )
        if assignee and org and assignee.organization_id != org.id:
            raise serializers.ValidationError(
                {"assignee": "Assignee must belong to the same organization."}
            )
        if start_date and due_date and due_date < start_date:
            raise serializers.ValidationError(
                {"due_date": "Due date cannot be earlier than start date."}
            )
        if est is not None and est < 0:
            raise serializers.ValidationError({"estimated_hours": "Cannot be negative."})
        if act is not None and act < 0:
            raise serializers.ValidationError({"actual_hours": "Cannot be negative."})

        return attrs

    def _sync_tags(self, task, tag_names):
        if tag_names is None:
            return
        TaskTagAssignment.objects.filter(task=task).delete()
        cleaned = []
        seen = set()
        for raw in tag_names:
            name = (raw or "").strip()
            if not name:
                continue
            low = name.lower()
            if low in seen:
                continue
            seen.add(low)
            cleaned.append(name[:40])
        for name in cleaned:
            tag, _ = TaskTag.objects.get_or_create(
                organization=task.organization,
                name__iexact=name,
                defaults={"name": name},
            )
            TaskTagAssignment.objects.get_or_create(task=task, tag=tag)


class TaskStatusUpdateSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=TaskStatus.choices)
    position = serializers.IntegerField(min_value=0, required=False)
