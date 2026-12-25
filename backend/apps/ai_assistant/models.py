"""Database models for Phase 17 AI-Powered TeamFlow Assistant (MySQL)."""
from django.db import models

from apps.organizations.models import Organization, OrganizationMembership


class AIConversation(models.Model):
    user = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.CASCADE,
        related_name="ai_conversations",
    )
    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="ai_conversations",
    )
    title = models.CharField(max_length=180, default="New AI Conversation")
    context_scope = models.CharField(max_length=40, default="general")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "teamflow_ai_conversations"
        ordering = ["-updated_at"]
        indexes = [
            models.Index(fields=["organization", "user", "-updated_at"]),
        ]

    def __str__(self):
        return f"{self.title} ({self.user_id})"


class AIMessage(models.Model):
    ROLE_USER = "user"
    ROLE_ASSISTANT = "assistant"
    ROLE_SYSTEM = "system"
    ROLE_CHOICES = [
        (ROLE_USER, "User"),
        (ROLE_ASSISTANT, "Assistant"),
        (ROLE_SYSTEM, "System"),
    ]

    conversation = models.ForeignKey(
        AIConversation,
        on_delete=models.CASCADE,
        related_name="messages",
    )
    role = models.CharField(max_length=16, choices=ROLE_CHOICES)
    content = models.TextField()
    metadata = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "teamflow_ai_messages"
        ordering = ["created_at", "id"]
        indexes = [
            models.Index(fields=["conversation", "created_at"]),
        ]

    def __str__(self):
        return f"{self.role} message #{self.id}"


class AIUsageLog(models.Model):
    STATUS_SUCCESS = "success"
    STATUS_ERROR = "error"
    STATUS_RATE_LIMITED = "rate_limited"
    STATUS_CHOICES = [
        (STATUS_SUCCESS, "Success"),
        (STATUS_ERROR, "Error"),
        (STATUS_RATE_LIMITED, "Rate Limited"),
    ]

    user = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        related_name="ai_usage_logs",
    )
    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="ai_usage_logs",
    )
    feature = models.CharField(max_length=60, default="chat")
    provider = models.CharField(max_length=32, default="gemini")
    model = models.CharField(max_length=80, blank=True, default="")
    input_tokens = models.PositiveIntegerField(default=0)
    output_tokens = models.PositiveIntegerField(default=0)
    request_status = models.CharField(max_length=20, choices=STATUS_CHOICES, default=STATUS_SUCCESS)
    estimated_cost = models.DecimalField(max_digits=10, decimal_places=6, default=0)
    error_code = models.CharField(max_length=60, blank=True, default="")
    latency_ms = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "teamflow_ai_usage_logs"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["organization", "user", "-created_at"]),
            models.Index(fields=["organization", "feature", "-created_at"]),
        ]

    def __str__(self):
        return f"{self.feature} ({self.request_status}) #{self.id}"
