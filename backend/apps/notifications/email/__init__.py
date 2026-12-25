"""Centralized dual email provider package (Resend primary + Gmail SMTP fallback)."""

from .manager import EmailServiceManager, get_email_service_manager
from .providers import (
    GmailSmtpProvider,
    ProviderResult,
    ResendProvider,
    get_provider_health,
    get_provider_order,
)
from .security import (
    EmailSecurityError,
    EmailValidationError,
    assert_no_header_injection,
    build_secure_app_url,
    redact_email_error,
    sanitize_metadata,
    validate_recipient_email,
    verify_resend_webhook_signature,
)

__all__ = [
    "EmailSecurityError",
    "EmailServiceManager",
    "EmailValidationError",
    "GmailSmtpProvider",
    "ProviderResult",
    "ResendProvider",
    "assert_no_header_injection",
    "build_secure_app_url",
    "get_email_service_manager",
    "get_provider_health",
    "get_provider_order",
    "redact_email_error",
    "sanitize_metadata",
    "validate_recipient_email",
    "verify_resend_webhook_signature",
]
