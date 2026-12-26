from django.conf import settings
from django.db import models
from django.utils import timezone
from django.utils.text import slugify


class OrganizationStatus(models.TextChoices):
    ACTIVE = "active", "Active"
    INACTIVE = "inactive", "Inactive"
    SUSPENDED = "suspended", "Suspended"


class OrganizationRole(models.TextChoices):
    ADMIN = "organization_admin", "Organization Admin"
    PROJECT_MANAGER = "project_manager", "Project Manager"
    TEAM_LEADER = "team_leader", "Team Leader"
    EMPLOYEE = "employee", "Employee"


class MembershipStatus(models.TextChoices):
    ACTIVE = "active", "Active"
    ON_LEAVE = "on_leave", "On Leave"
    INACTIVE = "inactive", "Inactive"


class Organization(models.Model):
    name = models.CharField(max_length=160)
    slug = models.SlugField(max_length=180, unique=True, db_index=True)
    description = models.TextField(blank=True, default="")
    logo = models.URLField(max_length=500, blank=True, default="")
    industry = models.CharField(max_length=120, blank=True, default="")
    company_size = models.CharField(max_length=40, blank=True, default="1-10")
    location = models.CharField(max_length=160, blank=True, default="")
    email = models.EmailField(max_length=254)
    phone = models.CharField(max_length=40, blank=True, default="")
    website = models.URLField(max_length=300, blank=True, default="")
    address = models.TextField(blank=True, default="")
    timezone = models.CharField(max_length=64, default="UTC")
    date_format = models.CharField(max_length=32, default="YYYY-MM-DD")
    default_language = models.CharField(max_length=16, default="en")
    status = models.CharField(
        max_length=20,
        choices=OrganizationStatus.choices,
        default=OrganizationStatus.ACTIVE,
        db_index=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "teamflow_organizations"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["status", "created_at"], name="tf_org_status_created_idx"),
            models.Index(fields=["industry"], name="tf_org_industry_idx"),
        ]

    def save(self, *args, **kwargs):
        if not self.slug:
            base_slug = slugify(self.name) or "organization"
            candidate = base_slug
            counter = 1
            while Organization.objects.exclude(pk=self.pk).filter(slug=candidate).exists():
                counter += 1
                candidate = f"{base_slug}-{counter}"
            self.slug = candidate
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class OrganizationMembership(models.Model):
    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="memberships",
    )
    employee = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="organization_memberships",
    )
    employee_code = models.CharField(max_length=40, db_index=True)
    phone = models.CharField(max_length=40, blank=True, default="")
    role = models.CharField(
        max_length=32,
        choices=OrganizationRole.choices,
        default=OrganizationRole.EMPLOYEE,
        db_index=True,
    )
    department = models.CharField(max_length=100, db_index=True)
    job_title = models.CharField(max_length=120)
    joined_at = models.DateField(default=timezone.now)
    status = models.CharField(
        max_length=20,
        choices=MembershipStatus.choices,
        default=MembershipStatus.ACTIVE,
        db_index=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "teamflow_organization_memberships"
        ordering = ["-joined_at", "employee_code"]
        constraints = [
            models.UniqueConstraint(
                fields=["organization", "employee"],
                name="tf_unique_org_employee_user",
            ),
            models.UniqueConstraint(
                fields=["organization", "employee_code"],
                name="tf_unique_org_employee_code",
            ),
        ]
        indexes = [
            models.Index(
                fields=["organization", "department"],
                name="tf_mem_org_dept_idx",
            ),
            models.Index(
                fields=["organization", "role", "status"],
                name="tf_mem_org_role_status_idx",
            ),
        ]

    @property
    def full_name(self) -> str:
        if not self.employee_id:
            return self.employee_code or ""
        emp = self.employee
        return emp.get_full_name().strip() or emp.username or emp.email or self.employee_code

    @property
    def email(self) -> str:
        if not self.employee_id:
            return ""
        return self.employee.email or ""

    def __str__(self):
        return f"{self.employee_code} - {self.organization.name}"


class OrganizationActivity(models.Model):
    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="activities",
    )
    action = models.CharField(max_length=80)
    description = models.CharField(max_length=255)
    actor_name = models.CharField(max_length=120, default="Workspace Admin")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "teamflow_organization_activities"
        ordering = ["-created_at"]
        indexes = [
            models.Index(
                fields=["organization", "-created_at"],
                name="tf_org_act_recent_idx",
            ),
        ]

    def __str__(self):
        return f"{self.organization.name}: {self.action}"
