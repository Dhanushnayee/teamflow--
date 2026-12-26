"""Reusable transactional email services for all 13 TeamFlow email types."""

import hashlib
from typing import Any

from .manager import get_email_service_manager
from .security import build_secure_app_url


def _token_key_digest(raw_token: str) -> str:
    return hashlib.sha256(str(raw_token).encode("utf-8")).hexdigest()[:16]


def _recipient_display_name(user) -> str:
    get_full = getattr(user, "get_full_name", None)
    if callable(get_full):
        full = str(get_full() or "").strip()
        if full:
            return full
    return (
        str(getattr(user, "full_name", "") or "").strip()
        or str(getattr(user, "username", "") or "").strip()
        or str(getattr(user, "email", "") or "").strip()
    )


def _base_context() -> tuple[str, bool, dict[str, Any]]:
    from django.conf import settings

    base_url = getattr(settings, "TEAMFLOW_APP_BASE_URL", "http://localhost:3000").rstrip("/")
    force_https = bool(getattr(settings, "EMAIL_FORCE_HTTPS_LINKS", not getattr(settings, "DEBUG", False)))
    common = {
        "brand_name": "TeamFlow",
        "app_url": build_secure_app_url(base_url, "/", force_https=force_https),
        "support_email": getattr(settings, "DEFAULT_FROM_EMAIL", "no-reply@teamflow.local"),
    }
    return base_url, force_https, common


def send_signup_verification_email(user, raw_token: str, *, ttl_hours: int = 24, async_send: bool = True) -> dict[str, Any]:
    from apps.notifications.models import EmailType

    base_url, force_https, common = _base_context()
    verify_url = build_secure_app_url(base_url, f"/verify-email?token={raw_token}", force_https=force_https)
    ctx = {
        **common,
        "recipient_name": _recipient_display_name(user),
        "heading": "Verify your TeamFlow email address",
        "body_text": f"Welcome to TeamFlow! Confirm your email address using the button below. This link expires in {ttl_hours} hours and can be used once.",
        "action_label": "Verify Email Address",
        "action_url": verify_url,
        "otp_code": "",
        "expires_label": f"{ttl_hours} hours",
    }
    mgr = get_email_service_manager()
    sender = mgr.queue_email if async_send else mgr.send_email
    return sender(
        recipient_email=user.email,
        email_type=EmailType.SIGNUP_VERIFICATION,
        subject="Verify your TeamFlow email address",
        template_name="verification",
        context=ctx,
        idempotency_key=f"verify:{user.id}:{_token_key_digest(raw_token)}",
        metadata={"ttl_hours": ttl_hours, "user_id": getattr(user, "id", None)},
    )


def send_otp_verification_email(
    recipient_email: str,
    otp_code: str,
    *,
    recipient_name: str = "",
    ttl_minutes: int = 10,
    purpose: str = "verification",
    skip_rate_limit: bool = False,
    async_send: bool = True,
) -> dict[str, Any]:
    from apps.notifications.models import EmailType

    _, _, common = _base_context()
    ctx = {
        **common,
        "recipient_name": recipient_name or recipient_email,
        "heading": "Your TeamFlow verification code",
        "body_text": f"Use the one-time code below to complete your {purpose}. This code expires in {ttl_minutes} minutes. Never share it with anyone.",
        "action_label": "",
        "action_url": "",
        "otp_code": str(otp_code),
        "expires_label": f"{ttl_minutes} minutes",
    }
    mgr = get_email_service_manager()
    sender = mgr.queue_email if async_send else mgr.send_email
    return sender(
        recipient_email=recipient_email,
        email_type=EmailType.OTP_VERIFICATION,
        subject="Your TeamFlow verification code",
        template_name="verification",
        context=ctx,
        skip_rate_limit=bool(skip_rate_limit),
        metadata={"purpose": purpose, "ttl_minutes": ttl_minutes, "test_otp_bypass": bool(skip_rate_limit)},
    )


def send_password_reset_email(user, raw_token: str, *, ttl_hours: int = 1, async_send: bool = True) -> dict[str, Any]:
    from apps.notifications.models import EmailType

    base_url, force_https, common = _base_context()
    reset_url = build_secure_app_url(base_url, f"/reset-password?token={raw_token}", force_https=force_https)
    ctx = {
        **common,
        "recipient_name": _recipient_display_name(user),
        "heading": "Reset your TeamFlow password",
        "body_text": f"We received a request to reset your password. Use the button below to choose a new password. This link expires in {ttl_hours} hour(s) and can only be used once.",
        "action_label": "Reset Password",
        "action_url": reset_url,
        "expires_label": f"{ttl_hours} hour(s)",
    }
    mgr = get_email_service_manager()
    sender = mgr.queue_email if async_send else mgr.send_email
    return sender(
        recipient_email=user.email,
        email_type=EmailType.PASSWORD_RESET,
        subject="Reset your TeamFlow password",
        template_name="password_reset",
        context=ctx,
        idempotency_key=f"reset:{user.id}:{_token_key_digest(raw_token)}",
        metadata={"ttl_hours": ttl_hours, "user_id": getattr(user, "id", None)},
    )


def send_welcome_email(user, *, organization_name: str = "TeamFlow", async_send: bool = True) -> dict[str, Any]:
    from apps.notifications.models import EmailType

    base_url, force_https, common = _base_context()
    ctx = {
        **common,
        "recipient_name": _recipient_display_name(user),
        "organization_name": organization_name,
        "action_url": build_secure_app_url(base_url, "/workspace", force_https=force_https),
        "action_label": "Open My Workspace",
    }
    mgr = get_email_service_manager()
    sender = mgr.queue_email if async_send else mgr.send_email
    return sender(
        recipient_email=user.email,
        email_type=EmailType.WELCOME,
        subject=f"Welcome to {organization_name} on TeamFlow",
        template_name="welcome",
        context=ctx,
        idempotency_key=f"welcome:{getattr(user, 'id', user.email)}",
        metadata={"organization_name": organization_name},
    )


def send_login_security_alert_email(
    user,
    *,
    ip_address: str = "",
    user_agent: str = "",
    event_time: str = "",
    async_send: bool = True,
) -> dict[str, Any]:
    from apps.notifications.models import EmailType

    base_url, force_https, common = _base_context()
    ctx = {
        **common,
        "recipient_name": _recipient_display_name(user),
        "heading": "New sign-in detected on your TeamFlow account",
        "alert_summary": "A new sign-in occurred on your account. If this was you, no action is needed.",
        "details": [
            {"label": "IP Address", "value": ip_address or "Unknown"},
            {"label": "Device / Browser", "value": (user_agent or "Unknown")[:120]},
            {"label": "Time", "value": event_time or "Just now"},
        ],
        "action_url": build_secure_app_url(base_url, "/settings/account", force_https=force_https),
        "action_label": "Review Active Sessions",
    }
    mgr = get_email_service_manager()
    sender = mgr.queue_email if async_send else mgr.send_email
    return sender(
        recipient_email=user.email,
        email_type=EmailType.LOGIN_SECURITY_ALERT,
        subject="Security alert: New sign-in to your TeamFlow account",
        template_name="security_alert",
        context=ctx,
        metadata={"event": "new_login", "ip_address": ip_address},
    )


def send_account_security_alert_email(
    user,
    *,
    subject: str,
    heading: str,
    alert_summary: str,
    details: list[dict[str, str]] | None = None,
    async_send: bool = True,
) -> dict[str, Any]:
    from apps.notifications.models import EmailType

    base_url, force_https, common = _base_context()
    ctx = {
        **common,
        "recipient_name": _recipient_display_name(user),
        "heading": heading,
        "alert_summary": alert_summary,
        "details": details or [],
        "action_url": build_secure_app_url(base_url, "/settings/account", force_https=force_https),
        "action_label": "Manage Account Security",
    }
    mgr = get_email_service_manager()
    sender = mgr.queue_email if async_send else mgr.send_email
    return sender(
        recipient_email=user.email,
        email_type=EmailType.ACCOUNT_SECURITY_ALERT,
        subject=subject,
        template_name="security_alert",
        context=ctx,
        metadata={"event": heading[:80]},
    )


def send_team_invitation_email(
    recipient_email: str,
    *,
    inviter_name: str,
    team_name: str,
    organization_name: str,
    invite_path: str = "/teams",
    role_label: str = "Member",
    organization=None,
    idempotency_key: str | None = None,
    async_send: bool = True,
) -> dict[str, Any]:
    from apps.notifications.models import EmailType

    base_url, force_https, common = _base_context()
    ctx = {
        **common,
        "invite_kind": "Team",
        "inviter_name": inviter_name,
        "target_name": team_name,
        "organization_name": organization_name,
        "role_label": role_label,
        "action_url": build_secure_app_url(base_url, invite_path, force_https=force_https),
        "action_label": "Accept Team Invitation",
    }
    mgr = get_email_service_manager()
    sender = mgr.queue_email if async_send else mgr.send_email
    return sender(
        recipient_email=recipient_email,
        email_type=EmailType.TEAM_INVITATION,
        subject=f"You're invited to join {team_name} on TeamFlow",
        template_name="invitation",
        context=ctx,
        organization=organization,
        idempotency_key=idempotency_key,
        metadata={"team_name": team_name, "organization_name": organization_name},
    )


def send_project_invitation_email(
    recipient_email: str,
    *,
    inviter_name: str,
    project_name: str,
    organization_name: str,
    invite_path: str = "/projects",
    role_label: str = "Contributor",
    organization=None,
    idempotency_key: str | None = None,
    async_send: bool = True,
) -> dict[str, Any]:
    from apps.notifications.models import EmailType

    base_url, force_https, common = _base_context()
    ctx = {
        **common,
        "invite_kind": "Project",
        "inviter_name": inviter_name,
        "target_name": project_name,
        "organization_name": organization_name,
        "role_label": role_label,
        "action_url": build_secure_app_url(base_url, invite_path, force_https=force_https),
        "action_label": "View Project",
    }
    mgr = get_email_service_manager()
    sender = mgr.queue_email if async_send else mgr.send_email
    return sender(
        recipient_email=recipient_email,
        email_type=EmailType.PROJECT_INVITATION,
        subject=f"You're invited to project {project_name} on TeamFlow",
        template_name="invitation",
        context=ctx,
        organization=organization,
        idempotency_key=idempotency_key,
        metadata={"project_name": project_name, "organization_name": organization_name},
    )


def send_task_assignment_email(
    recipient_email: str,
    *,
    task_key: str,
    task_title: str,
    project_name: str = "",
    assigned_by: str = "",
    due_date: str = "",
    task_path: str = "/tasks",
    priority: str = "",
    organization=None,
    recipient_membership=None,
    idempotency_key: str | None = None,
    async_send: bool = True,
) -> dict[str, Any]:
    from apps.notifications.models import EmailType

    base_url, force_https, common = _base_context()
    ctx = {
        **common,
        "event_label": "Task Assigned",
        "task_key": task_key,
        "task_title": task_title,
        "project_name": project_name,
        "summary": f"{assigned_by or 'A teammate'} assigned you to {task_key}.",
        "due_date": due_date,
        "priority": priority,
        "action_url": build_secure_app_url(base_url, task_path, force_https=force_https),
        "action_label": "Open Task",
    }
    mgr = get_email_service_manager()
    sender = mgr.queue_email if async_send else mgr.send_email
    return sender(
        recipient_email=recipient_email,
        email_type=EmailType.TASK_ASSIGNMENT,
        subject=f"[TeamFlow] Assigned: {task_key} – {task_title}",
        template_name="task_notification",
        context=ctx,
        organization=organization,
        recipient_membership=recipient_membership,
        idempotency_key=idempotency_key,
        metadata={"task_key": task_key, "project_name": project_name},
    )


def send_task_update_email(
    recipient_email: str,
    *,
    task_key: str,
    task_title: str,
    update_summary: str,
    project_name: str = "",
    due_date: str = "",
    task_path: str = "/tasks",
    priority: str = "",
    organization=None,
    recipient_membership=None,
    idempotency_key: str | None = None,
    async_send: bool = True,
) -> dict[str, Any]:
    from apps.notifications.models import EmailType

    base_url, force_https, common = _base_context()
    ctx = {
        **common,
        "event_label": "Task Updated",
        "task_key": task_key,
        "task_title": task_title,
        "project_name": project_name,
        "summary": update_summary,
        "due_date": due_date,
        "priority": priority,
        "action_url": build_secure_app_url(base_url, task_path, force_https=force_https),
        "action_label": "View Task Update",
    }
    mgr = get_email_service_manager()
    sender = mgr.queue_email if async_send else mgr.send_email
    return sender(
        recipient_email=recipient_email,
        email_type=EmailType.TASK_UPDATE,
        subject=f"[TeamFlow] Update: {task_key} – {task_title}",
        template_name="task_notification",
        context=ctx,
        organization=organization,
        recipient_membership=recipient_membership,
        idempotency_key=idempotency_key,
        metadata={"task_key": task_key, "project_name": project_name},
    )


def send_meeting_invitation_email(
    recipient_email: str,
    *,
    meeting_title: str,
    start_label: str,
    organizer_name: str = "",
    location: str = "",
    meeting_path: str = "/calendar",
    organization=None,
    recipient_membership=None,
    idempotency_key: str | None = None,
    async_send: bool = True,
) -> dict[str, Any]:
    from apps.notifications.models import EmailType

    base_url, force_https, common = _base_context()
    ctx = {
        **common,
        "event_label": "Meeting Invitation",
        "meeting_title": meeting_title,
        "start_label": start_label,
        "organizer_name": organizer_name,
        "location": location,
        "summary": f"{organizer_name or 'A teammate'} invited you to a meeting.",
        "action_url": build_secure_app_url(base_url, meeting_path, force_https=force_https),
        "action_label": "View Meeting Details",
    }
    mgr = get_email_service_manager()
    sender = mgr.queue_email if async_send else mgr.send_email
    return sender(
        recipient_email=recipient_email,
        email_type=EmailType.MEETING_INVITATION,
        subject=f"[TeamFlow] Invitation: {meeting_title}",
        template_name="meeting_notification",
        context=ctx,
        organization=organization,
        recipient_membership=recipient_membership,
        idempotency_key=idempotency_key,
        metadata={"meeting_title": meeting_title[:120]},
    )


def send_meeting_reminder_email(
    recipient_email: str,
    *,
    meeting_title: str,
    start_label: str,
    location: str = "",
    meeting_path: str = "/calendar",
    organization=None,
    recipient_membership=None,
    idempotency_key: str | None = None,
    async_send: bool = True,
) -> dict[str, Any]:
    from apps.notifications.models import EmailType

    base_url, force_https, common = _base_context()
    ctx = {
        **common,
        "event_label": "Meeting Reminder",
        "meeting_title": meeting_title,
        "start_label": start_label,
        "organizer_name": "",
        "location": location,
        "summary": "This meeting is starting soon.",
        "action_url": build_secure_app_url(base_url, meeting_path, force_https=force_https),
        "action_label": "Join / View Meeting",
    }
    mgr = get_email_service_manager()
    sender = mgr.queue_email if async_send else mgr.send_email
    return sender(
        recipient_email=recipient_email,
        email_type=EmailType.MEETING_REMINDER,
        subject=f"[TeamFlow] Reminder: {meeting_title}",
        template_name="meeting_notification",
        context=ctx,
        organization=organization,
        recipient_membership=recipient_membership,
        idempotency_key=idempotency_key,
        metadata={"meeting_title": meeting_title[:120]},
    )


def send_notification_email_via_manager(notification, *, to_email: str, action_url: str) -> dict[str, Any]:
    """Bridge existing Notification records to the centralized EmailServiceManager."""
    from apps.notifications.models import EmailType

    base_url, force_https, common = _base_context()
    safe_link = build_secure_app_url(base_url, action_url, force_https=force_https)
    ctx = {
        **common,
        "notification": notification,
        "organization_name": notification.organization.name,
        "action_url": safe_link,
        "action_label": "Open in TeamFlow",
    }
    return get_email_service_manager().send_email(
        recipient_email=to_email,
        email_type=EmailType.NOTIFICATION,
        subject=f"[TeamFlow] {notification.title}",
        template_name="generic_notification",
        context=ctx,
        organization=notification.organization,
        recipient_membership=notification.recipient,
        notification=notification,
        idempotency_key=f"notif:{notification.id}:email",
        metadata={"category": notification.category, "notification_type": notification.notification_type},
    )
