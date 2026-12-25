from django.contrib import admin

from .models import (
    EmailDelivery,
    EmailDeliveryAttempt,
    Notification,
    NotificationDelivery,
    NotificationPreference,
)


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = ("id", "title", "category", "priority", "recipient", "is_read", "is_archived", "created_at")
    list_filter = ("category", "priority", "is_read", "is_archived")
    search_fields = ("title", "message", "notification_type")


@admin.register(NotificationPreference)
class NotificationPreferenceAdmin(admin.ModelAdmin):
    list_display = ("organization_membership", "category", "in_app_enabled", "email_enabled", "updated_at")
    list_filter = ("category", "in_app_enabled", "email_enabled")


@admin.register(NotificationDelivery)
class NotificationDeliveryAdmin(admin.ModelAdmin):
    list_display = ("notification", "delivery_channel", "status", "attempts", "delivered_at")
    list_filter = ("delivery_channel", "status")


class EmailDeliveryAttemptInline(admin.TabularInline):
    model = EmailDeliveryAttempt
    extra = 0
    can_delete = False
    readonly_fields = (
        "attempt_number",
        "provider",
        "status",
        "provider_message_id",
        "http_status",
        "error_code",
        "error_message",
        "latency_ms",
        "created_at",
    )

    def has_add_permission(self, request, obj=None):
        return False


@admin.register(EmailDelivery)
class EmailDeliveryAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "recipient_email",
        "email_type",
        "status",
        "primary_provider",
        "provider",
        "fallback_used",
        "attempt_count",
        "sent_at",
        "delivered_at",
        "created_at",
    )
    list_filter = ("status", "email_type", "primary_provider", "provider", "fallback_used")
    search_fields = ("recipient_email", "subject", "provider_message_id", "idempotency_key")
    readonly_fields = (
        "organization",
        "recipient_membership",
        "notification",
        "recipient_email",
        "email_type",
        "subject",
        "template_name",
        "idempotency_key",
        "primary_provider",
        "provider",
        "fallback_used",
        "status",
        "attempt_count",
        "max_attempts",
        "provider_message_id",
        "error_code",
        "error_message",
        "metadata",
        "next_retry_at",
        "last_attempt_at",
        "sent_at",
        "delivered_at",
        "created_at",
        "updated_at",
    )
    inlines = [EmailDeliveryAttemptInline]

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(EmailDeliveryAttempt)
class EmailDeliveryAttemptAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "delivery",
        "attempt_number",
        "provider",
        "status",
        "http_status",
        "error_code",
        "latency_ms",
        "created_at",
    )
    list_filter = ("provider", "status")
    search_fields = ("provider_message_id", "error_code", "delivery__recipient_email")
    readonly_fields = (
        "delivery",
        "attempt_number",
        "provider",
        "status",
        "provider_message_id",
        "http_status",
        "error_code",
        "error_message",
        "latency_ms",
        "created_at",
    )

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
