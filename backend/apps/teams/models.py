from django.core.exceptions import ValidationError
from django.db import models
from django.db.models.functions import Lower
from django.utils import timezone
from django.utils.text import slugify

from apps.organizations.models import Organization, OrganizationMembership


class TeamStatus(models.TextChoices):
    ACTIVE = "active", "Active"
    INACTIVE = "inactive", "Inactive"
    ARCHIVED = "archived", "Archived"


class TeamMemberRole(models.TextChoices):
    LEADER = "team_leader", "Team Leader"
    SENIOR_MEMBER = "senior_member", "Senior Member"
    MEMBER = "member", "Member"
    CONTRIBUTOR = "contributor", "Contributor"


class Team(models.Model):
    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="teams",
    )
    name = models.CharField(max_length=140)
    slug = models.SlugField(max_length=160, db_index=True)
    description = models.TextField(blank=True, default="")
    avatar = models.URLField(max_length=500, blank=True, default="")
    department = models.CharField(max_length=100, db_index=True)
    leader = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="led_teams",
    )
    status = models.CharField(
        max_length=20,
        choices=TeamStatus.choices,
        default=TeamStatus.ACTIVE,
        db_index=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "teamflow_teams"
        ordering = ["name"]
        constraints = [
            models.UniqueConstraint(
                Lower("name"),
                "organization",
                name="tf_unique_team_name_per_org",
            ),
            models.UniqueConstraint(
                fields=["organization", "slug"],
                name="tf_unique_team_slug_per_org",
            ),
        ]
        indexes = [
            models.Index(
                fields=["organization", "status"],
                name="tf_team_org_status_idx",
            ),
            models.Index(
                fields=["organization", "department"],
                name="tf_team_org_dept_idx",
            ),
            models.Index(
                fields=["organization", "name"],
                name="tf_team_org_name_idx",
            ),
        ]

    def clean(self):
        if self.leader_id and self.organization_id:
            if self.leader.organization_id != self.organization_id:
                raise ValidationError(
                    {"leader": "Team leader must belong to the same organization."}
                )

    def save(self, *args, **kwargs):
        if not self.slug:
            base_slug = slugify(self.name) or "team"
            candidate = base_slug
            counter = 1
            while (
                Team.objects.exclude(pk=self.pk)
                .filter(organization_id=self.organization_id, slug=candidate)
                .exists()
            ):
                counter += 1
                candidate = f"{base_slug}-{counter}"
            self.slug = candidate
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.name} ({self.organization.name})"


class TeamMembership(models.Model):
    team = models.ForeignKey(
        Team,
        on_delete=models.CASCADE,
        related_name="memberships",
    )
    organization_membership = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.CASCADE,
        related_name="team_memberships",
    )
    role = models.CharField(
        max_length=32,
        choices=TeamMemberRole.choices,
        default=TeamMemberRole.MEMBER,
        db_index=True,
    )
    joined_at = models.DateField(default=timezone.now)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "teamflow_team_memberships"
        ordering = ["-joined_at", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["team", "organization_membership"],
                name="tf_unique_team_org_membership",
            ),
        ]
        indexes = [
            models.Index(
                fields=["team", "role"],
                name="tf_tmem_team_role_idx",
            ),
            models.Index(
                fields=["organization_membership"],
                name="tf_tmem_org_member_idx",
            ),
        ]

    def clean(self):
        if self.team_id and self.organization_membership_id:
            if self.team.organization_id != self.organization_membership.organization_id:
                raise ValidationError(
                    {
                        "organization_membership": (
                            "Only employees from the same organization can be assigned to this team."
                        )
                    }
                )

    def save(self, *args, **kwargs):
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.organization_membership.employee_code} -> {self.team.name}"


class TeamActivity(models.Model):
    team = models.ForeignKey(
        Team,
        on_delete=models.CASCADE,
        related_name="activities",
    )
    action = models.CharField(max_length=80)
    description = models.CharField(max_length=255)
    actor_name = models.CharField(max_length=120, default="Alex Rivera")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "teamflow_team_activities"
        ordering = ["-created_at"]
        indexes = [
            models.Index(
                fields=["team", "-created_at"],
                name="tf_team_act_recent_idx",
            ),
        ]

    def __str__(self):
        return f"{self.team.name}: {self.action}"
