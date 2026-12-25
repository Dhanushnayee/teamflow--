from rest_framework import serializers

from .models import (
    Notification,
    NotificationCategory,
    NotificationDelivery,
    NotificationPreference,
)


class NotificationDeliverySerializer(serializers.ModelSerializer):
    class Meta:
        model = NotificationDelivery
        fields = [
            "id",
            "delivery_channel",
            "status",
            "attempts",
            "last_attempt_at",
            "delivered_at",
            "error_message",
        ]


class NotificationSerializer(serializers.ModelSerializer):
    sender_name = serializers.SerializerMethodField()
    deliveries = NotificationDeliverySerializer(many=True, read_only=True)

    class Meta:
        model = Notification
        fields = [
            "id",
            "organization",
            "recipient",
            "sender",
            "sender_name",
            "notification_type",
            "category",
            "title",
            "message",
            "related_object_type",
            "related_object_id",
            "action_url",
            "priority",
            "is_read",
            "read_at",
            "is_archived",
            "archived_at",
            "created_at",
            "deliveries",
        ]
        read_only_fields = fields

    def get_sender_name(self, obj):
        if obj.sender and obj.sender.employee:
            return obj.sender.employee.get_full_name() or obj.sender.employee.username
        return "System"


class NotificationPreferenceSerializer(serializers.ModelSerializer):
    class Meta:
        model = NotificationPreference
        fields = [
            "id",
            "category",
            "in_app_enabled",
            "email_enabled",
            "updated_at",
        ]
        read_only_fields = ["id", "updated_at"]


class NotificationPreferenceUpdateItemSerializer(serializers.Serializer):
    category = serializers.ChoiceField(choices=NotificationCategory.choices)
    in_app_enabled = serializers.BooleanField(required=False)
    email_enabled = serializers.BooleanField(required=False)
