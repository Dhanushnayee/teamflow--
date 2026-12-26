from urllib.parse import urlparse

from django.contrib.auth import get_user_model
from rest_framework import serializers

from .models import (
    MembershipStatus,
    Organization,
    OrganizationActivity,
    OrganizationMembership,
    OrganizationRole,
    OrganizationStatus,
)


def validate_safe_url(value, field_label="URL"):
    if not value:
        return ""
    parsed = urlparse(value)
    if parsed.scheme not in ("http", "https"):
        raise serializers.ValidationError(
            f"{field_label} must start with http:// or https://."
        )
    return value


class OrganizationSerializer(serializers.ModelSerializer):
    slug = serializers.SlugField(required=False, allow_blank=True)

    class Meta:
        model = Organization
        fields = [
            "id",
            "name",
            "slug",
            "description",
            "logo",
            "industry",
            "company_size",
            "location",
            "email",
            "phone",
            "website",
            "address",
            "timezone",
            "date_format",
            "default_language",
            "status",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate_name(self, value):
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise serializers.ValidationError(
                "Organization name must be at least 2 characters."
            )
        return cleaned

    def validate_website(self, value):
        return validate_safe_url(value.strip(), "Website")

    def validate_logo(self, value):
        cleaned = value.strip()
        if cleaned.startswith("/"):
            return cleaned
        return validate_safe_url(cleaned, "Logo URL")

    def validate_status(self, value):
        if value not in OrganizationStatus.values:
            raise serializers.ValidationError("Invalid organization status.")
        return value


class OrganizationEmployeeSerializer(serializers.ModelSerializer):
    employee_id = serializers.CharField(source="employee_code", read_only=True)
    full_name = serializers.SerializerMethodField()
    email = serializers.EmailField(source="employee.email", read_only=True)
    role_label = serializers.CharField(source="get_role_display", read_only=True)
    status_label = serializers.CharField(source="get_status_display", read_only=True)

    class Meta:
        model = OrganizationMembership
        fields = [
            "id",
            "organization",
            "employee_id",
            "full_name",
            "email",
            "phone",
            "job_title",
            "department",
            "role",
            "role_label",
            "joined_at",
            "status",
            "status_label",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "organization", "created_at", "updated_at"]

    def get_full_name(self, obj):
        return obj.employee.get_full_name().strip() or obj.employee.email


class OrganizationEmployeeWriteSerializer(serializers.Serializer):
    employee_id = serializers.CharField(max_length=40)
    full_name = serializers.CharField(max_length=160)
    email = serializers.EmailField(max_length=254)
    phone = serializers.CharField(max_length=40, required=False, allow_blank=True, default="")
    job_title = serializers.CharField(max_length=120)
    department = serializers.CharField(max_length=100)
    role = serializers.ChoiceField(
        choices=OrganizationRole.choices,
        default=OrganizationRole.EMPLOYEE,
    )
    joined_at = serializers.DateField()
    status = serializers.ChoiceField(
        choices=MembershipStatus.choices,
        default=MembershipStatus.ACTIVE,
    )

    def validate_full_name(self, value):
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise serializers.ValidationError("Full name must be at least 2 characters.")
        return cleaned

    def validate_employee_id(self, value):
        cleaned = value.strip().upper()
        if len(cleaned) < 2:
            raise serializers.ValidationError("Employee ID must be at least 2 characters.")
        return cleaned

    def validate_email(self, value):
        return value.strip().lower()

    def split_name(self, full_name):
        parts = full_name.strip().split(None, 1)
        first_name = parts[0]
        last_name = parts[1] if len(parts) > 1 else ""
        return first_name, last_name

    def create(self, validated_data):
        organization = self.context["organization"]
        user_model = get_user_model()
        email = validated_data["email"]
        employee_code = validated_data["employee_id"]

        if OrganizationMembership.objects.filter(
            organization=organization,
            employee_code=employee_code,
        ).exists():
            raise serializers.ValidationError(
                {"employee_id": "An employee with this ID already exists in this organization."}
            )

        first_name, last_name = self.split_name(validated_data["full_name"])
        user, created = user_model.objects.get_or_create(
            email=email,
            defaults={
                "username": email,
                "first_name": first_name,
                "last_name": last_name,
                "is_active": True,
            },
        )
        if not created:
            if not user.first_name and first_name:
                user.first_name = first_name
                user.last_name = last_name
                user.save(update_fields=["first_name", "last_name"])

        if OrganizationMembership.objects.filter(
            organization=organization,
            employee=user,
        ).exists():
            raise serializers.ValidationError(
                {"email": "This employee email is already a member of this organization."}
            )

        return OrganizationMembership.objects.create(
            organization=organization,
            employee=user,
            employee_code=employee_code,
            phone=validated_data.get("phone", ""),
            role=validated_data["role"],
            department=validated_data["department"].strip(),
            job_title=validated_data["job_title"].strip(),
            joined_at=validated_data["joined_at"],
            status=validated_data["status"],
        )

    def update(self, instance, validated_data):
        organization = instance.organization
        if "employee_id" in validated_data:
            new_code = validated_data["employee_id"]
            if (
                OrganizationMembership.objects.exclude(pk=instance.pk)
                .filter(organization=organization, employee_code=new_code)
                .exists()
            ):
                raise serializers.ValidationError(
                    {"employee_id": "Another employee already uses this Employee ID."}
                )
            instance.employee_code = new_code

        user = instance.employee
        user_changed = False
        if "full_name" in validated_data:
            first_name, last_name = self.split_name(validated_data["full_name"])
            user.first_name = first_name
            user.last_name = last_name
            user_changed = True
        if "email" in validated_data and validated_data["email"] != user.email:
            new_email = validated_data["email"]
            if (
                OrganizationMembership.objects.exclude(pk=instance.pk)
                .filter(organization=organization, employee__email=new_email)
                .exists()
            ):
                raise serializers.ValidationError(
                    {"email": "Another employee already uses this email address."}
                )
            user.email = new_email
            user.username = new_email
            user_changed = True
        if user_changed:
            user.save()

        for field in ("phone", "role", "department", "job_title", "joined_at", "status"):
            if field in validated_data:
                setattr(instance, field, validated_data[field])
        instance.save()
        return instance


class OrganizationActivitySerializer(serializers.ModelSerializer):
    class Meta:
        model = OrganizationActivity
        fields = ["id", "action", "description", "actor_name", "created_at"]
