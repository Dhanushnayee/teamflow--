from django.test import TestCase

from apps.organizations.models import Organization, OrganizationMembership
from apps.projects.models import Project
from apps.search.filters import validate_saved_filters
from apps.search.models import SavedSearch, SearchHistory
from apps.tasks.models import Task


class SearchAppTests(TestCase):
    def setUp(self):
        self.org = Organization.objects.create(name="Search Corp", email="search@test.local")
        self.other_org = Organization.objects.create(name="Other Corp", email="other@test.local")
        self.admin = OrganizationMembership.objects.create(
            organization=self.org,
            employee_code="SR-1",
            full_name="Alice Search",
            email="alice@search.local",
            role="organization_admin",
            job_title="Lead",
            department="Engineering",
        )
        self.member = OrganizationMembership.objects.create(
            organization=self.org,
            employee_code="SR-2",
            full_name="Bob Member",
            email="bob@search.local",
            role="employee",
            job_title="Engineer",
            department="Engineering",
        )
        self.outsider = OrganizationMembership.objects.create(
            organization=self.other_org,
            employee_code="OT-1",
            full_name="Eve Outside",
            email="eve@other.local",
            role="organization_admin",
            job_title="Admin",
            department="Ops",
        )
        self.project = Project.objects.create(
            organization=self.org,
            name="Phoenix Portal",
            project_key="PHX",
            project_manager=self.admin,
            status="active",
            priority="high",
        )
        self.task = Task.objects.create(
            organization=self.org,
            project=self.project,
            title="Optimize MySQL Indexes",
            task_key="PHX-1",
            assignee=self.member,
            status="in_progress",
            priority="high",
        )

    def test_global_and_category_search_respect_org_isolation(self):
        res = self.client.get(
            "/api/search/?q=Phoenix",
            HTTP_X_TEAMFLOW_ACTOR_ID=str(self.admin.id),
        )
        self.assertEqual(res.status_code, 200)
        self.assertGreaterEqual(res.data["categories"]["projects"]["count"], 1)

        iso = self.client.get(
            "/api/search/?q=Phoenix",
            HTTP_X_TEAMFLOW_ACTOR_ID=str(self.outsider.id),
        )
        self.assertEqual(iso.status_code, 200)
        self.assertEqual(iso.data["categories"]["projects"]["count"], 0)

    def test_saved_search_filter_validation_and_ownership(self):
        cleaned = validate_saved_filters("tasks", {"priority": "high", "overdue": True})
        self.assertEqual(cleaned["priority"], "high")
        with self.assertRaises(Exception):
            validate_saved_filters("tasks", {"__proto__": "bad"})

        saved = SavedSearch.objects.create(
            organization=self.org,
            organization_membership=self.admin,
            name="High Priority Tasks",
            search_type="tasks",
            filters={"priority": "high"},
            is_shared=False,
        )
        denied = self.client.get(
            f"/api/search/saved/{saved.id}/",
            HTTP_X_TEAMFLOW_ACTOR_ID=str(self.member.id),
        )
        self.assertEqual(denied.status_code, 403)

    def test_search_history_is_strictly_personal(self):
        h = SearchHistory.objects.create(
            organization=self.org,
            organization_membership=self.admin,
            query="Phoenix",
            search_type="projects",
        )
        res = self.client.delete(
            f"/api/search/history/{h.id}/",
            HTTP_X_TEAMFLOW_ACTOR_ID=str(self.member.id),
        )
        self.assertEqual(res.status_code, 403)
