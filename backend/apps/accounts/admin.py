from django.contrib import admin

from .models import EmailOTPChallenge


@admin.register(EmailOTPChallenge)
class EmailOTPChallengeAdmin(admin.ModelAdmin):
    """Read-only audit view for OTP challenges; never exposes code_hash or salt."""

    list_display = (
        "id",
        "email",
        "purpose",
        "is_test_bypass",
        "failed_attempts",
        "max_attempts",
        "delivery",
        "expires_at",
        "consumed_at",
        "invalidated_at",
        "created_at",
    )
    list_filter = ("purpose", "is_test_bypass")
    search_fields = ("email",)
    exclude = ("code_hash", "salt")
    readonly_fields = (
        "user",
        "email",
        "purpose",
        "expires_at",
        "consumed_at",
        "invalidated_at",
        "failed_attempts",
        "max_attempts",
        "delivery",
        "is_test_bypass",
        "request_ip",
        "created_at",
    )

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
