"""DRF views for Phase 20 Authentication, Verification, Reset, Sessions & RBAC."""
from datetime import timedelta

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

import logging

from apps.notifications.email.services import (
    send_account_security_alert_email,
    send_login_security_alert_email,
    send_password_reset_email,
    send_signup_verification_email,
    send_welcome_email,
)
from apps.organizations.models import OrganizationMembership

from .demo_service import (
    get_demo_account_catalog,
    get_or_provision_demo_user,
    is_demo_account_enabled,
    is_demo_user,
)
from .otp_service import (
    is_unlimited_otp_resend_allowed,
    issue_otp_challenge,
    verify_otp_challenge,
)

logger = logging.getLogger(__name__)

from .jwt_service import (
    REFRESH_COOKIE_NAME,
    generate_secure_token,
    hash_token,
    issue_session_pair,
    revoke_all_user_sessions,
    revoke_family,
    verify_jwt,
)
from .models import (
    AuthSession,
    EmailVerificationToken,
    PasswordResetToken,
    SecurityAuditLog,
    UserSecurityProfile,
)
from .permissions import IsOrganizationAdminOrOwner, can_assign_role, resolve_user_role, role_at_least
from .serializers import (
    ChangePasswordSerializer,
    LoginSerializer,
    RegisterSerializer,
    ResetPasswordSerializer,
    RoleUpdateSerializer,
    serialize_user,
)

User = get_user_model()
MAX_FAILED_ATTEMPTS = 5
LOCKOUT_MINUTES = 15
VERIFY_TTL_HOURS = 24
RESET_TTL_HOURS = 1


def _client_ip(request) -> str:
    xff = request.META.get("HTTP_X_FORWARDED_FOR", "")
    if xff:
        return xff.split(",")[0].strip()[:64]
    return str(request.META.get("REMOTE_ADDR", ""))[:64]


def _set_refresh_cookie(response, request, raw_token: str, ttl_seconds: int):
    is_secure = bool(not settings.DEBUG or request.is_secure())
    response.set_cookie(
        key=REFRESH_COOKIE_NAME,
        value=raw_token,
        max_age=ttl_seconds,
        httponly=True,
        secure=is_secure,
        samesite="None" if is_secure else "Lax",
        path="/api/auth",
    )


def _clear_refresh_cookie(response, request):
    is_secure = bool(not settings.DEBUG or request.is_secure())
    response.delete_cookie(
        key=REFRESH_COOKIE_NAME,
        path="/api/auth",
        samesite="None" if is_secure else "Lax",
    )


def _verify_csrf_for_cookie_post(request) -> bool:
    xrw = (request.META.get("HTTP_X_REQUESTED_WITH") or "").strip()
    if xrw in {"TeamFlow-App", "XMLHttpRequest"}:
        return True
    origin = (request.META.get("HTTP_ORIGIN") or "").strip()
    if not origin:
        return True
    return origin in getattr(settings, "CORS_ALLOWED_ORIGINS", []) or origin in getattr(
        settings, "CSRF_TRUSTED_ORIGINS", []
    )


def _audit(action: str, request, *, user=None, actor=None, org_id=None, metadata=None):
    SecurityAuditLog.objects.create(
        user=user,
        actor=actor or user,
        organization_id=org_id,
        action=action,
        ip_address=_client_ip(request),
        metadata=metadata or {},
    )


def _send_verification_email(user, raw_token: str):
    try:
        send_signup_verification_email(
            user,
            raw_token,
            ttl_hours=VERIFY_TTL_HOURS,
            async_send=True,
        )
    except Exception:
        logger.warning("Failed to enqueue verification email for user_id=%s", getattr(user, "pk", None), exc_info=True)


def _send_reset_email(user, raw_token: str):
    try:
        send_password_reset_email(
            user,
            raw_token,
            ttl_hours=RESET_TTL_HOURS,
            async_send=True,
        )
    except Exception:
        logger.warning("Failed to enqueue password reset email for user_id=%s", getattr(user, "pk", None), exc_info=True)


class DemoConfigView(APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        enabled = is_demo_account_enabled()
        return Response(
            {
                "enabled": enabled,
                "demo_account_enabled": enabled,
                "require_email_verification": bool(getattr(settings, "AUTH_REQUIRE_EMAIL_VERIFICATION", False)),
                "accounts": get_demo_account_catalog(),
            }
        )


class DemoLoginView(APIView):
    """Passwordless, OTP-free demo session login backed by real MySQL accounts & JWT sessions."""

    permission_classes = [permissions.AllowAny]
    throttle_scope = "auth"

    def post(self, request):
        if not is_demo_account_enabled():
            return Response(
                {"status": "error", "message": "Demo login is disabled in this environment."},
                status=status.HTTP_403_FORBIDDEN,
            )
        role_key = str(request.data.get("role") or request.data.get("key") or "").strip().lower()
        if not role_key:
            return Response(
                {"status": "error", "message": "Demo role ('admin', 'manager', or 'employee') is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        user = get_or_provision_demo_user(role_key)
        if user is None:
            return Response(
                {"status": "error", "message": "Requested demo account was not found."},
                status=status.HTTP_404_NOT_FOUND,
            )
        if not user.is_active:
            return Response(
                {"status": "error", "message": "This demo account is disabled."},
                status=status.HTTP_403_FORBIDDEN,
            )

        role, membership = resolve_user_role(user)
        pair = issue_session_pair(
            user,
            role=role,
            org_id=membership.organization_id if membership else None,
            membership_id=membership.pk if membership else None,
            remember_me=False,
            user_agent=request.META.get("HTTP_USER_AGENT", ""),
            ip_address=_client_ip(request),
            is_demo=True,
        )
        _audit(
            "demo_login",
            request,
            user=user,
            org_id=membership.organization_id if membership else None,
            metadata={"demo_key": role_key, "is_demo": True},
        )
        response = Response(
            {
                "access_token": pair["access_token"],
                "token_type": "Bearer",
                "expires_in": pair["expires_in"],
                "user": serialize_user(user),
            }
        )
        _set_refresh_cookie(response, request, pair["refresh_token"], pair["refresh_ttl"])
        return response


class RegisterView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_scope = "auth"

    @transaction.atomic
    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        names = data["full_name"].strip().split(" ", 1)
        user = User.objects.create_user(
            username=data["username"],
            email=data["email"],
            password=data["password"],
            first_name=names[0],
            last_name=names[1] if len(names) > 1 else "",
            is_staff=False,
            is_superuser=False,
            is_active=True,
        )
        UserSecurityProfile.objects.create(user=user, is_email_verified=False)
        raw_token = generate_secure_token()
        EmailVerificationToken.objects.create(
            user=user,
            token_hash=hash_token(raw_token),
            expires_at=timezone.now() + timedelta(hours=VERIFY_TTL_HOURS),
        )
        _audit("register", request, user=user, metadata={"email": user.email})
        user_id = user.pk

        def _dispatch_signup_emails():
            _send_verification_email(user, raw_token)
            try:
                send_welcome_email(user, async_send=True)
            except Exception:
                logger.warning("Failed to enqueue welcome email for user_id=%s", user_id, exc_info=True)

        transaction.on_commit(_dispatch_signup_emails)
        return Response(
            {
                "user": serialize_user(user),
                "message": "Account created successfully. Please check your email to verify your account.",
            },
            status=status.HTTP_201_CREATED,
        )


class LoginView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_scope = "auth"

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        ident = serializer.validated_data["identifier"]
        password = serializer.validated_data["password"]
        remember_me = serializer.validated_data["remember_me"]

        user = (
            User.objects.select_related("security_profile")
            .filter(Q(email__iexact=ident) | Q(username__iexact=ident))
            .first()
        )
        if not user:
            _audit("login_failed", request)
            return Response({"message": "Invalid email/username or password."}, status=status.HTTP_401_UNAUTHORIZED)

        profile, _ = UserSecurityProfile.objects.get_or_create(user=user)
        if profile.locked_until and profile.locked_until > timezone.now():
            _audit("login_locked", request, user=user)
            return Response(
                {"message": "Too many failed attempts. Please try again later."},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        if not user.is_active:
            _audit("login_disabled", request, user=user)
            return Response(
                {"message": "This account has been deactivated."},
                status=status.HTTP_403_FORBIDDEN,
            )

        if profile.is_demo:
            _audit("demo_password_login_blocked", request, user=user, metadata={"is_demo": True})
            return Response(
                {"message": "Demo accounts must sign in using the Explore Demo button."},
                status=status.HTTP_403_FORBIDDEN,
            )

        if not user.check_password(password):
            profile.failed_login_attempts += 1
            if profile.failed_login_attempts >= MAX_FAILED_ATTEMPTS:
                profile.locked_until = timezone.now() + timedelta(minutes=LOCKOUT_MINUTES)
                _audit("login_locked", request, user=user)
            else:
                _audit("login_failed", request, user=user)
            profile.save(update_fields=["failed_login_attempts", "locked_until", "updated_at"])
            return Response({"message": "Invalid email/username or password."}, status=status.HTTP_401_UNAUTHORIZED)

        if getattr(settings, "AUTH_REQUIRE_EMAIL_VERIFICATION", False) and not profile.is_email_verified:
            return Response(
                {"message": "Please verify your email address before signing in.", "code": "email_not_verified"},
                status=status.HTTP_403_FORBIDDEN,
            )

        profile.failed_login_attempts = 0
        profile.locked_until = None
        profile.save(update_fields=["failed_login_attempts", "locked_until", "updated_at"])

        role, membership = resolve_user_role(user)
        pair = issue_session_pair(
            user,
            role=role,
            org_id=membership.organization_id if membership else None,
            membership_id=membership.pk if membership else None,
            remember_me=remember_me,
            user_agent=request.META.get("HTTP_USER_AGENT", ""),
            ip_address=_client_ip(request),
        )
        _audit("login_success", request, user=user, org_id=membership.organization_id if membership else None)
        try:
            send_login_security_alert_email(
                user,
                ip_address=_client_ip(request),
                user_agent=request.META.get("HTTP_USER_AGENT", ""),
                event_time=timezone.now().strftime("%Y-%m-%d %H:%M UTC"),
                async_send=True,
            )
        except Exception:
            logger.warning("Failed to enqueue login alert email for user_id=%s", getattr(user, "pk", None), exc_info=True)
        response = Response(
            {
                "access_token": pair["access_token"],
                "token_type": "Bearer",
                "expires_in": pair["expires_in"],
                "user": serialize_user(user),
            }
        )
        _set_refresh_cookie(response, request, pair["refresh_token"], pair["refresh_ttl"])
        return response


class RefreshTokenView(APIView):
    permission_classes = [permissions.AllowAny]

    @transaction.atomic
    def post(self, request):
        if not _verify_csrf_for_cookie_post(request):
            return Response({"message": "Cross-site refresh rejected."}, status=status.HTTP_403_FORBIDDEN)
        raw_refresh = request.COOKIES.get(REFRESH_COOKIE_NAME)
        if not raw_refresh:
            return Response({"message": "No active session."}, status=status.HTTP_401_UNAUTHORIZED)
        claims = verify_jwt(raw_refresh, expected_type="refresh")
        session = (
            AuthSession.objects.select_for_update()
            .select_related("user")
            .filter(jti=claims["jti"], user_id=int(claims["sub"]))
            .first()
        )
        if not session or session.token_hash != hash_token(raw_refresh) or session.revoked_at is not None:
            revoke_family(claims.get("fam", ""), reason="reuse_detected")
            _audit("token_reuse_detected", request, user=session.user if session else None)
            resp = Response({"message": "Session revoked due to invalid token reuse."}, status=status.HTTP_401_UNAUTHORIZED)
            _clear_refresh_cookie(resp, request)
            return resp

        if session.expires_at <= timezone.now() or not session.user.is_active:
            revoke_family(session.family_id, reason="expired_or_inactive")
            resp = Response({"message": "Session expired."}, status=status.HTTP_401_UNAUTHORIZED)
            _clear_refresh_cookie(resp, request)
            return resp

        role, membership = resolve_user_role(session.user)
        next_pair = issue_session_pair(
            session.user,
            role=role,
            org_id=membership.organization_id if membership else None,
            membership_id=membership.pk if membership else None,
            remember_me=bool(claims.get("rm", session.remember_me)),
            user_agent=request.META.get("HTTP_USER_AGENT", ""),
            ip_address=_client_ip(request),
            family_id=session.family_id,
            is_demo=is_demo_user(session.user),
        )
        session.revoked_at = timezone.now()
        session.revoke_reason = "rotated"
        session.replaced_by_jti = next_pair["session"].jti
        session.save(update_fields=["revoked_at", "revoke_reason", "replaced_by_jti"])

        response = Response(
            {
                "access_token": next_pair["access_token"],
                "token_type": "Bearer",
                "expires_in": next_pair["expires_in"],
                "user": serialize_user(session.user),
            }
        )
        _set_refresh_cookie(response, request, next_pair["refresh_token"], next_pair["refresh_ttl"])
        return response


class LogoutView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        if not _verify_csrf_for_cookie_post(request):
            return Response({"message": "Cross-site logout rejected."}, status=status.HTTP_403_FORBIDDEN)
        raw_refresh = request.COOKIES.get(REFRESH_COOKIE_NAME)
        if raw_refresh:
            try:
                claims = verify_jwt(raw_refresh, expected_type="refresh")
                revoke_family(claims.get("fam", ""), reason="logout")
            except Exception:
                pass
        if request.user and request.user.is_authenticated:
            _audit("logout", request, user=request.user)
        response = Response({"message": "Signed out successfully."})
        _clear_refresh_cookie(response, request)
        return response


class LogoutAllView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        count = revoke_all_user_sessions(request.user)
        _audit("logout_all", request, user=request.user, metadata={"revoked_sessions": count})
        response = Response({"message": "Signed out from all devices.", "revoked_sessions": count})
        _clear_refresh_cookie(response, request)
        return response


class CurrentUserView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response({"user": serialize_user(request.user)})

    def patch(self, request):
        full_name = request.data.get("full_name")
        if full_name is not None:
            parts = str(full_name).strip().split(" ", 1)
            request.user.first_name = parts[0]
            request.user.last_name = parts[1] if len(parts) > 1 else ""
            request.user.save(update_fields=["first_name", "last_name"])
        return Response({"user": serialize_user(request.user)})


class VerifyEmailView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_scope = "auth"

    @transaction.atomic
    def post(self, request):
        raw = str(request.data.get("token", "")).strip()
        if not raw:
            return Response({"message": "Verification token is required."}, status=status.HTTP_400_BAD_REQUEST)
        token_obj = (
            EmailVerificationToken.objects.select_for_update()
            .select_related("user")
            .filter(token_hash=hash_token(raw))
            .first()
        )
        if not token_obj or token_obj.used_at is not None or token_obj.expires_at <= timezone.now():
            return Response({"message": "Verification link is invalid or expired."}, status=status.HTTP_400_BAD_REQUEST)
        token_obj.used_at = timezone.now()
        token_obj.save(update_fields=["used_at"])
        profile, _ = UserSecurityProfile.objects.get_or_create(user=token_obj.user)
        profile.is_email_verified = True
        profile.email_verified_at = timezone.now()
        profile.save(update_fields=["is_email_verified", "email_verified_at", "updated_at"])
        _audit("email_verified", request, user=token_obj.user)
        return Response({"message": "Email verified successfully."})


class ResendVerificationView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_scope = "auth"

    def post(self, request):
        email = str(request.data.get("email", "")).strip().lower()
        user = User.objects.select_related("security_profile").filter(email__iexact=email, is_active=True).first()
        if user and (not hasattr(user, "security_profile") or not user.security_profile.is_email_verified):
            EmailVerificationToken.objects.filter(user=user, used_at__isnull=True).update(used_at=timezone.now())
            raw_token = generate_secure_token()
            EmailVerificationToken.objects.create(
                user=user,
                token_hash=hash_token(raw_token),
                expires_at=timezone.now() + timedelta(hours=VERIFY_TTL_HOURS),
            )
            _send_verification_email(user, raw_token)
            _audit("email_verification_resent", request, user=user)
        return Response({"message": "If an unverified account exists for that email, a verification link has been sent."})


class ForgotPasswordView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_scope = "auth"

    def post(self, request):
        email = str(request.data.get("email", "")).strip().lower()
        user = (
            User.objects.select_related("security_profile")
            .filter(email__iexact=email, is_active=True)
            .first()
        )
        if user and not is_demo_user(user):
            PasswordResetToken.objects.filter(user=user, used_at__isnull=True).update(used_at=timezone.now())
            raw_token = generate_secure_token()
            PasswordResetToken.objects.create(
                user=user,
                token_hash=hash_token(raw_token),
                expires_at=timezone.now() + timedelta(hours=RESET_TTL_HOURS),
            )
            _send_reset_email(user, raw_token)
            _audit("password_reset_requested", request, user=user)
        return Response({"message": "If an account matches that email address, we have sent password reset instructions."})


class ResetPasswordView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_scope = "auth"

    @transaction.atomic
    def post(self, request):
        serializer = ResetPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        raw = serializer.validated_data["token"]
        token_obj = (
            PasswordResetToken.objects.select_for_update()
            .select_related("user")
            .filter(token_hash=hash_token(raw))
            .first()
        )
        if not token_obj or token_obj.used_at is not None or token_obj.expires_at <= timezone.now():
            return Response({"message": "Reset link is invalid or expired."}, status=status.HTTP_400_BAD_REQUEST)
        user = token_obj.user
        token_obj.used_at = timezone.now()
        token_obj.save(update_fields=["used_at"])
        user.set_password(serializer.validated_data["new_password"])
        user.save(update_fields=["password"])
        profile, _ = UserSecurityProfile.objects.get_or_create(user=user)
        profile.failed_login_attempts = 0
        profile.locked_until = None
        profile.last_password_change_at = timezone.now()
        profile.save(update_fields=["failed_login_attempts", "locked_until", "last_password_change_at", "updated_at"])
        revoked = revoke_all_user_sessions(user)
        client_ip = _client_ip(request)
        _audit("password_reset_completed", request, user=user, metadata={"revoked_sessions": revoked})

        def _dispatch_reset_alert():
            try:
                send_account_security_alert_email(
                    user,
                    subject="Your TeamFlow password was changed",
                    heading="Your password was reset",
                    alert_summary="Your TeamFlow password was successfully reset and all previous active sessions were signed out. If you did not perform this action, contact your administrator immediately.",
                    details=[
                        {"label": "IP Address", "value": client_ip or "Unknown"},
                        {"label": "Revoked Sessions", "value": str(revoked)},
                    ],
                    async_send=True,
                )
            except Exception:
                logger.warning("Failed to enqueue password reset security alert for user_id=%s", getattr(user, "pk", None), exc_info=True)

        transaction.on_commit(_dispatch_reset_alert)
        response = Response({"message": "Your password has been reset. All previous sessions have been signed out."})
        _clear_refresh_cookie(response, request)
        return response


class ChangePasswordView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        if is_demo_user(request.user):
            return Response(
                {"message": "Demo account passwords cannot be changed."},
                status=status.HTTP_403_FORBIDDEN,
            )
        serializer = ChangePasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if not request.user.check_password(serializer.validated_data["current_password"]):
            return Response({"message": "Current password is incorrect."}, status=status.HTTP_400_BAD_REQUEST)
        request.user.set_password(serializer.validated_data["new_password"])
        request.user.save(update_fields=["password"])
        revoked = revoke_all_user_sessions(request.user)
        try:
            send_account_security_alert_email(
                request.user,
                subject="Your TeamFlow password was updated",
                heading="Your password was changed",
                alert_summary="Your TeamFlow account password was changed and all previous sessions were signed out.",
                details=[
                    {"label": "IP Address", "value": _client_ip(request) or "Unknown"},
                    {"label": "Revoked Sessions", "value": str(revoked)},
                ],
                async_send=True,
            )
        except Exception:
            logger.warning("Failed to enqueue password change alert for user_id=%s", getattr(request.user, "pk", None), exc_info=True)
        _audit("password_changed", request, user=request.user, metadata={"revoked_sessions": revoked})
        response = Response({"message": "Password changed successfully. Please sign in again."})
        _clear_refresh_cookie(response, request)
        return response


class ActiveSessionsView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        claims = getattr(request, "jwt_claims", {})
        current_fam = claims.get("fam")
        rows = AuthSession.objects.filter(
            user=request.user,
            revoked_at__isnull=True,
            expires_at__gt=timezone.now(),
        )
        return Response(
            {
                "results": [
                    {
                        "id": s.pk,
                        "user_agent": s.user_agent,
                        "ip_address": s.ip_address,
                        "remember_me": s.remember_me,
                        "created_at": s.created_at,
                        "last_used_at": s.last_used_at,
                        "expires_at": s.expires_at,
                        "is_current": bool(current_fam and s.family_id == current_fam),
                    }
                    for s in rows
                ]
            }
        )


class RevokeSessionView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def delete(self, request, session_id: int):
        session = AuthSession.objects.filter(pk=session_id, user=request.user).first()
        if not session:
            return Response({"message": "Session not found."}, status=status.HTTP_404_NOT_FOUND)
        revoke_family(session.family_id, reason="user_revoked")
        _audit("session_revoked", request, user=request.user, metadata={"session_id": session_id})
        return Response({"message": "Session revoked."})


class SecurityAuditLogListView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        role, membership = resolve_user_role(request.user)
        if is_demo_user(request.user):
            qs = SecurityAuditLog.objects.filter(Q(user=request.user) | Q(metadata__is_demo=True))
        elif request.user.is_superuser:
            qs = SecurityAuditLog.objects.all()
        elif role_at_least(role, "organization_admin") and membership:
            qs = SecurityAuditLog.objects.filter(
                Q(organization_id=membership.organization_id) | Q(user=request.user)
            )
        else:
            qs = SecurityAuditLog.objects.filter(user=request.user)
        items = list(qs[:100])
        return Response(
            {
                "count": len(items),
                "results": [
                    {
                        "id": log.pk,
                        "action": log.action,
                        "ip_address": log.ip_address,
                        "metadata": log.metadata,
                        "created_at": log.created_at,
                    }
                    for log in items
                ],
            }
        )


class DeactivateAccountView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        if is_demo_user(request.user):
            return Response(
                {"message": "Demo accounts cannot be deactivated."},
                status=status.HTTP_403_FORBIDDEN,
            )
        request.user.is_active = False
        request.user.save(update_fields=["is_active"])
        revoke_all_user_sessions(request.user)
        _audit("account_deactivated", request, user=request.user)
        resp = Response({"message": "Account deactivated."})
        _clear_refresh_cookie(resp, request)
        return resp


class UpdateMemberRoleView(APIView):
    permission_classes = [permissions.IsAuthenticated, IsOrganizationAdminOrOwner]

    def patch(self, request, org_id: int, membership_id: int):
        serializer = RoleUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        target_role = serializer.validated_data["role"]
        if not can_assign_role(request.user, target_role, org_id):
            return Response(
                {"message": "You cannot assign a role higher than your own or outside your organization."},
                status=status.HTTP_403_FORBIDDEN,
            )
        membership = (
            OrganizationMembership.objects.select_related("employee", "employee__security_profile")
            .filter(pk=membership_id, organization_id=org_id)
            .first()
        )
        if not membership:
            return Response({"message": "Membership not found."}, status=status.HTTP_404_NOT_FOUND)
        if is_demo_user(request.user) and not is_demo_user(membership.employee):
            return Response(
                {"message": "Demo accounts cannot modify roles for non-demo users."},
                status=status.HTTP_403_FORBIDDEN,
            )
        membership.role = (
            "project_manager"
            if target_role == "manager"
            else "organization_admin"
            if target_role in {"organization_owner", "super_admin"}
            else "employee"
            if target_role == "guest"
            else target_role
        )
        membership.save(update_fields=["role", "updated_at"])
        _audit(
            "role_updated",
            request,
            user=membership.employee,
            actor=request.user,
            org_id=org_id,
            metadata={"membership_id": membership_id, "new_role": target_role},
        )
        return Response({"id": membership.pk, "role": membership.role})


def _handle_otp_issue_request(request):
    email = str(request.data.get("email", "")).strip()
    purpose = str(request.data.get("purpose", "email_verification")).strip().lower()
    if not email:
        return Response(
            {"message": "Email address is required.", "error_code": "invalid_email"},
            status=status.HTTP_400_BAD_REQUEST,
        )
    # In dev/test for the designated TEST_OTP_EMAIL or when CELERY_TASK_ALWAYS_EAGER is on,
    # deliver synchronously so the caller receives exact provider/fallback status immediately.
    is_bypass = is_unlimited_otp_resend_allowed(email)
    async_send = not (is_bypass or bool(getattr(settings, "CELERY_TASK_ALWAYS_EAGER", False)))
    result = issue_otp_challenge(
        email,
        user=request.user if (request.user and request.user.is_authenticated and request.user.email.lower() == email.lower()) else None,
        purpose=purpose,
        ip_address=_client_ip(request),
        async_send=async_send,
    )
    http_status = int(result.pop("http_status", 200 if result.get("issued") else 400))
    return Response(result, status=http_status)


def _extract_request_email(request) -> str:
    try:
        data = getattr(request, "data", None)
        if isinstance(data, dict):
            return str(data.get("email", "")).strip()
    except Exception:
        return ""
    return ""


class RequestOTPView(APIView):
    """Request a fresh CSPRNG OTP delivered via EmailServiceManager (Resend/Gmail)."""

    permission_classes = [permissions.AllowAny]
    throttle_scope = "auth"

    def get_throttles(self):
        if is_unlimited_otp_resend_allowed(_extract_request_email(self.request)):
            return []
        return super().get_throttles()

    def post(self, request):
        return _handle_otp_issue_request(request)


class ResendOTPView(APIView):
    """Resend a fresh OTP and invalidate the previously issued OTP on success."""

    permission_classes = [permissions.AllowAny]
    throttle_scope = "auth"

    def get_throttles(self):
        if is_unlimited_otp_resend_allowed(_extract_request_email(self.request)):
            return []
        return super().get_throttles()

    def post(self, request):
        return _handle_otp_issue_request(request)


class VerifyOTPView(APIView):
    """Verify an OTP enforcing expiration, single-use, invalidation, and attempt limits."""

    permission_classes = [permissions.AllowAny]
    throttle_scope = "auth"

    def post(self, request):
        email = str(request.data.get("email", "")).strip()
        code = str(request.data.get("otp") or request.data.get("code") or "").strip()
        purpose = str(request.data.get("purpose", "email_verification")).strip().lower()
        result = verify_otp_challenge(
            email,
            code,
            purpose=purpose,
            ip_address=_client_ip(request),
        )
        http_status = int(result.pop("http_status", 200 if result.get("verified") else 400))
        return Response(result, status=http_status)
