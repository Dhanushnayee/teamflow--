from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from apps.organizations.models import MembershipStatus, OrganizationMembership

from .permissions import ROLE_LABELS, ROLE_RANK, get_permissions_for_role, resolve_user_role

User = get_user_model()


class RegisterSerializer(serializers.Serializer):
    full_name = serializers.CharField(min_length=2, max_length=150)
    email = serializers.EmailField(max_length=254)
    username = serializers.RegexField(regex=r"^[a-zA-Z0-9._-]{3,32}$")
    password = serializers.CharField(write_only=True, min_length=8)
    confirm_password = serializers.CharField(write_only=True)
    accepted_terms = serializers.BooleanField()

    def validate_email(self, value):
        normalized = value.strip().lower()
        if User.objects.filter(email__iexact=normalized).exists():
            raise serializers.ValidationError("This email address is already registered.")
        return normalized

    def validate_username(self, value):
        normalized = value.strip().lower()
        if User.objects.filter(username__iexact=normalized).exists():
            raise serializers.ValidationError("This username is already taken.")
        return normalized

    def validate(self, attrs):
        if not attrs.get("accepted_terms"):
            raise serializers.ValidationError({"accepted_terms": "You must accept the Terms and Conditions."})
        if attrs["password"] != attrs["confirm_password"]:
            raise serializers.ValidationError({"confirm_password": "Passwords do not match."})
        try:
            validate_password(attrs["password"])
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"password": list(exc.messages)}) from exc
        return attrs


class LoginSerializer(serializers.Serializer):
    identifier = serializers.CharField(required=False, allow_blank=True)
    email = serializers.CharField(required=False, allow_blank=True)
    username = serializers.CharField(required=False, allow_blank=True)
    password = serializers.CharField(write_only=True)
    remember_me = serializers.BooleanField(default=False)

    def validate(self, attrs):
        ident = (attrs.get("identifier") or attrs.get("email") or attrs.get("username") or "").strip().lower()
        if not ident:
            raise serializers.ValidationError("Email or username is required.")
        attrs["identifier"] = ident
        return attrs


class ResetPasswordSerializer(serializers.Serializer):
    token = serializers.CharField()
    new_password = serializers.CharField(write_only=True, min_length=8)
    confirm_password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        if attrs["new_password"] != attrs["confirm_password"]:
            raise serializers.ValidationError({"confirm_password": "Passwords do not match."})
        try:
            validate_password(attrs["new_password"])
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"new_password": list(exc.messages)}) from exc
        return attrs


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True, min_length=8)
    confirm_password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        if attrs["new_password"] != attrs["confirm_password"]:
            raise serializers.ValidationError({"confirm_password": "Passwords do not match."})
        try:
            validate_password(attrs["new_password"])
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"new_password": list(exc.messages)}) from exc
        return attrs


class RoleUpdateSerializer(serializers.Serializer):
    role = serializers.ChoiceField(choices=[(r, r) for r in ROLE_RANK.keys()])


def serialize_user(user) -> dict:
    role, membership = resolve_user_role(user)
    profile = getattr(user, "security_profile", None)
    memberships_qs = (
        OrganizationMembership.objects.select_related("organization")
        .filter(employee=user, status=MembershipStatus.ACTIVE)
        .order_by("id")
    )
    memberships = [
        {
            "id": m.pk,
            "organization_id": m.organization_id,
            "organization_name": m.organization.name if m.organization else "",
            "role": "super_admin" if user.is_superuser else m.role,
            "role_label": ROLE_LABELS.get("super_admin" if user.is_superuser else m.role, m.role),
            "permissions": get_permissions_for_role("super_admin" if user.is_superuser else m.role),
            "job_title": getattr(m, "job_title", "") or "",
            "department": getattr(m, "department", "") or "",
        }
        for m in memberships_qs
    ]
    org_name = ""
    if membership and getattr(membership, "organization", None):
        org_name = membership.organization.name
    return {
        "id": user.pk,
        "full_name": f"{user.first_name} {user.last_name}".strip() or user.username,
        "email": user.email,
        "username": user.username,
        "role": role,
        "role_label": ROLE_LABELS.get(role, role),
        "permissions": get_permissions_for_role(role),
        "is_super_admin": bool(user.is_superuser),
        "is_verified": bool(profile.is_email_verified) if profile else False,
        "is_active": bool(user.is_active),
        "is_demo": bool(profile.is_demo) if profile else False,
        "organization_id": membership.organization_id if membership else None,
        "organization_name": org_name,
        "membership_id": membership.pk if membership else None,
        "memberships": memberships,
    }
