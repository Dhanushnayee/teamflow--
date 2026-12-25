from rest_framework import serializers

from apps.ai_assistant.models import AIConversation, AIMessage, AIUsageLog


class AIMessageSerializer(serializers.ModelSerializer):
    class Meta:
        model = AIMessage
        fields = ["id", "conversation", "role", "content", "metadata", "created_at"]
        read_only_fields = ["id", "created_at"]


class AIConversationSerializer(serializers.ModelSerializer):
    message_count = serializers.IntegerField(source="messages.count", read_only=True)

    class Meta:
        model = AIConversation
        fields = ["id", "user", "organization", "title", "context_scope", "message_count", "created_at", "updated_at"]
        read_only_fields = ["id", "user", "organization", "created_at", "updated_at"]


class AIConversationDetailSerializer(AIConversationSerializer):
    messages = AIMessageSerializer(many=True, read_only=True)

    class Meta(AIConversationSerializer.Meta):
        fields = AIConversationSerializer.Meta.fields + ["messages"]


class AIUsageLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = AIUsageLog
        fields = [
            "id",
            "feature",
            "provider",
            "model",
            "input_tokens",
            "output_tokens",
            "request_status",
            "estimated_cost",
            "error_code",
            "latency_ms",
            "created_at",
        ]
