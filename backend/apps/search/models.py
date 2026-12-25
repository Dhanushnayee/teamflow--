from django.core.exceptions import ValidationError
from django.db import models

from apps.organizations.models import Organization, OrganizationMembership


class SearchType(models.TextChoices):
    ALL = "all", "All"
    PROJECTS = "projects", "Projects"
    TASKS = "tasks", "Tasks"
    TEAMS = "teams", "Teams"
    EMPLOYEES = "employees", "Employees"
    ORGANIZATIONS = "organizations", "Organizations"
    CONVERSATIONS = "conversations", "Conversations"
    MESSAGES = "messages", "Messages"
    MEETINGS = "meetings", "Meetings & Events"
    FILES = "files", "Files"
    NOTIFICATIONS = "notifications", "Notifications"
    ACTIVITY = "activity", "Activity"


class SortOrder(models.TextChoices):
    ASC = "asc", "Ascending"
    DESC = "desc", "Descending"


class SavedSearch(models.Model):
    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="saved_searches",
    )
    organization_membership = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.CASCADE,
        related_name="saved_searches",
    )
    name = models.CharField(max_length=120)
    search_type = models.CharField(
        max_length=24,
        choices=SearchType.choices,
        default=SearchType.ALL,
        db_index=True,
    )
    query = models.CharField(max_length=200, blank=True, default="")
    filters = models.JSONField(default=dict, blank=True)
    sort_by = models.CharField(max_length=40, blank=True, default="relevance")
    sort_order = models.CharField(
        max_length=4,
        choices=SortOrder.choices,
        default=SortOrder.DESC,
    )
    is_shared = models.BooleanField(default=False, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True, db_index=True)

    class Meta:
        db_table = "teamflow_saved_searches"
        ordering = ["-updated_at", "-id"]
        indexes = [
            models.Index(
                fields=["organization", "organization_membership"],
                name="tf_saved_search_owner_idx",
            ),
            models.Index(
                fields=["organization", "is_shared"],
                name="tf_saved_search_shared_idx",
            ),
            models.Index(
                fields=["organization", "search_type"],
                name="tf_saved_search_type_idx",
            ),
        ]

    def clean(self):
        if self.organization_id and self.organization_membership_id:
            if self.organization_membership.organization_id != self.organization_id:
                raise ValidationError(
                    {
                        "organization_membership": (
                            "Saved search owner must belong to the same organization."
                        )
                    }
                )
        if not (self.name or "").strip():
            raise ValidationError({"name": "Saved search name is required."})

    def save(self, *args, **kwargs):
        self.name = (self.name or "").strip()
        self.query = (self.query or "").strip()
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.name} ({self.search_type})"


class SearchHistory(models.Model):
    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name="search_history",
    )
    organization_membership = models.ForeignKey(
        OrganizationMembership,
        on_delete=models.CASCADE,
        related_name="search_history",
    )
    query = models.CharField(max_length=200)
    search_type = models.CharField(
        max_length=24,
        choices=SearchType.choices,
        default=SearchType.ALL,
        db_index=True,
    )
    searched_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "teamflow_search_history"
        ordering = ["-searched_at", "-id"]
        indexes = [
            models.Index(
                fields=["organization_membership", "-searched_at"],
                name="tf_search_hist_owner_idx",
            ),
            models.Index(
                fields=["organization", "-searched_at"],
                name="tf_search_hist_org_idx",
            ),
        ]

    def clean(self):
        if self.organization_id and self.organization_membership_id:
            if self.organization_membership.organization_id != self.organization_id:
                raise ValidationError(
                    {
                        "organization_membership": (
                            "Search history owner must belong to the same organization."
                        )
                    }
                )

    def save(self, *args, **kwargs):
        self.query = (self.query or "").strip()[:200]
        self.full_clean()
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.query} ({self.search_type})"
