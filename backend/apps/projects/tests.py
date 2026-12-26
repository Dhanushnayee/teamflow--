from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from apps.organizations.models import Organization, OrganizationMembership, OrganizationRole
from apps.teams.models import Team


class ProjectManagementAPITests(TestCase):
    def setUp(self):
        self.client = APIClient()
        User = get_user_model()
        self.org_a = Organization.objects.create(name="Alpha Corp", email="a@example.com")
        self.org_b = Organization.objects.create(name="Beta Corp", email="b@example.com")
        self.team_a = Team.objects.create(
            organization=self.org_a, name="Engineering", department="Engineering"
        )
        self.team_b = Team.objects.create(
            organization=self.org_b, name="Beta Eng", department="Engineering"
        )
        u1 = User.objects.create_user(username="p1", email="p1@example.com", first_name="Alex", last_name="One")
        u2 = User.objects.create_user(username="p2", email="p2@example.com", first_name="Priya", last_name="Two")
        ub = User.objects.create_user(username="pb", email="pb@example.com", first_name="Sam", last_name="Beta")
        self.emp_a1 = OrganizationMembership.objects.create(
            organization=self.org_a,
            employee=u1,
            employee_code="A-101",
            department="Product",
            job_title="PM",
            role=OrganizationRole.PROJECT_MANAGER,
        )
        self.emp_a2 = OrganizationMembership.objects.create(
            organization=self.org_a,
            employee=u2,
            employee_code="A-102",
            department="Engineering",
            job_title="Developer",
            role=OrganizationRole.EMPLOYEE,
        )
        self.emp_b1 = OrganizationMembership.objects.create(
            organization=self.org_b,
            employee=ub,
            employee_code="B-101",
            department="Engineering",
            job_title="Developer",
            role=OrganizationRole.EMPLOYEE,
        )

    def test_project_crud_validation_milestones_and_progress(self):
        resp = self.client.post(
            "/api/projects/",
            {
                "organization": self.org_a.id,
                "team": self.team_a.id,
                "name": "TeamFlow Web",
                "project_key": "TEAM-001",
                "manager": self.emp_a1.id,
                "member_ids": [self.emp_a2.id],
                "start_date": "2026-01-01",
                "end_date": "2026-06-30",
                "priority": "high",
                "status": "active",
            },
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED)
        pid = resp.data["id"]

        # Duplicate key in same org rejected
        dup = self.client.post(
            "/api/projects/",
            {
                "organization": self.org_a.id,
                "name": "Duplicate Key",
                "project_key": "team-001",
            },
            format="json",
        )
        self.assertEqual(dup.status_code, status.HTTP_400_BAD_REQUEST)

        # Invalid date range rejected
        bad_date = self.client.post(
            "/api/projects/",
            {
                "organization": self.org_a.id,
                "name": "Bad Dates",
                "project_key": "TEAM-002",
                "start_date": "2026-08-01",
                "end_date": "2026-07-01",
            },
            format="json",
        )
        self.assertEqual(bad_date.status_code, status.HTTP_400_BAD_REQUEST)

        # Cross-org team rejected
        cross_team = self.client.post(
            "/api/projects/",
            {
                "organization": self.org_a.id,
                "team": self.team_b.id,
                "name": "Cross Team",
                "project_key": "TEAM-003",
            },
            format="json",
        )
        self.assertEqual(cross_team.status_code, status.HTTP_400_BAD_REQUEST)

        # Cross-org member rejected
        cross_mem = self.client.post(
            f"/api/projects/{pid}/members/",
            {"organization_membership": self.emp_b1.id},
            format="json",
        )
        self.assertEqual(cross_mem.status_code, status.HTTP_400_BAD_REQUEST)

        # Milestone create & complete
        ms = self.client.post(
            f"/api/projects/{pid}/milestones/",
            {"title": "Beta Launch", "due_date": "2026-04-15", "status": "in_progress"},
            format="json",
        )
        self.assertEqual(ms.status_code, status.HTTP_201_CREATED)
        ms_id = ms.data["id"]
        ms_patch = self.client.patch(
            f"/api/milestones/{ms_id}/",
            {"status": "completed"},
            format="json",
        )
        self.assertEqual(ms_patch.status_code, status.HTTP_200_OK)
        self.assertIsNotNone(ms_patch.data["completed_at"])

        # Progress returns task_module_ready=False without fake counts
        prog = self.client.get(f"/api/projects/{pid}/progress/")
        self.assertEqual(prog.status_code, status.HTTP_200_OK)
        self.assertFalse(prog.data["task_module_ready"])
        self.assertIsNone(prog.data["progress_percent"])

        # RBAC check
        denied = self.client.delete(
            f"/api/projects/{pid}/",
            HTTP_X_TEAMFLOW_ROLE=OrganizationRole.EMPLOYEE,
        )
        self.assertEqual(denied.status_code, status.HTTP_403_FORBIDDEN)
