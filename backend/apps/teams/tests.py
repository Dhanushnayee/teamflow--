from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from apps.organizations.models import Organization, OrganizationMembership, OrganizationRole

from .models import Team, TeamMemberRole, TeamMembership


class TeamManagementAPITests(TestCase):
    def setUp(self):
        self.client = APIClient()
        User = get_user_model()
        self.org_a = Organization.objects.create(
            name="Org Alpha", email="alpha@example.com"
        )
        self.org_b = Organization.objects.create(
            name="Org Beta", email="beta@example.com"
        )
        self.user_a1 = User.objects.create_user(
            username="a1", email="a1@example.com", first_name="Alex", last_name="One"
        )
        self.user_a2 = User.objects.create_user(
            username="a2", email="a2@example.com", first_name="Priya", last_name="Two"
        )
        self.user_b1 = User.objects.create_user(
            username="b1", email="b1@example.com", first_name="Sam", last_name="Beta"
        )
        self.emp_a1 = OrganizationMembership.objects.create(
            organization=self.org_a,
            employee=self.user_a1,
            employee_code="A-001",
            department="Engineering",
            job_title="Lead Engineer",
            role=OrganizationRole.TEAM_LEADER,
        )
        self.emp_a2 = OrganizationMembership.objects.create(
            organization=self.org_a,
            employee=self.user_a2,
            employee_code="A-002",
            department="Engineering",
            job_title="Frontend Engineer",
            role=OrganizationRole.EMPLOYEE,
        )
        self.emp_b1 = OrganizationMembership.objects.create(
            organization=self.org_b,
            employee=self.user_b1,
            employee_code="B-001",
            department="Design",
            job_title="Designer",
            role=OrganizationRole.EMPLOYEE,
        )

    def test_create_team_and_enforce_unique_name_and_cross_org_leader(self):
        resp = self.client.post(
            "/api/teams/",
            {
                "organization": self.org_a.id,
                "name": "Core Platform",
                "department": "Engineering",
                "leader": self.emp_a1.id,
                "member_ids": [self.emp_a2.id],
                "status": "active",
            },
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED)
        team_id = resp.data["id"]
        self.assertEqual(resp.data["member_count"], 2)

        # Duplicate team name in same org
        dup = self.client.post(
            "/api/teams/",
            {
                "organization": self.org_a.id,
                "name": "core platform",
                "department": "Engineering",
            },
            format="json",
        )
        self.assertEqual(dup.status_code, status.HTTP_400_BAD_REQUEST)

        # Cross-org leader rejected
        cross = self.client.post(
            "/api/teams/",
            {
                "organization": self.org_a.id,
                "name": "Design Guild",
                "department": "Design",
                "leader": self.emp_b1.id,
            },
            format="json",
        )
        self.assertEqual(cross.status_code, status.HTTP_400_BAD_REQUEST)

        # Cross-org member rejected
        cross_mem = self.client.post(
            f"/api/teams/{team_id}/members/",
            {"organization_membership": self.emp_b1.id},
            format="json",
        )
        self.assertEqual(cross_mem.status_code, status.HTTP_400_BAD_REQUEST)

        # Duplicate membership rejected
        dup_mem = self.client.post(
            f"/api/teams/{team_id}/members/",
            {"organization_membership": self.emp_a2.id},
            format="json",
        )
        self.assertEqual(dup_mem.status_code, status.HTTP_400_BAD_REQUEST)

        # Workload returns empty task counts (no fake tasks)
        wl = self.client.get(f"/api/teams/{team_id}/workload/")
        self.assertEqual(wl.status_code, status.HTTP_200_OK)
        self.assertEqual(wl.data["summary"]["assigned_tasks"], 0)
        self.assertFalse(wl.data["task_module_ready"])

    def test_leader_change_and_permission_denial(self):
        team = Team.objects.create(
            organization=self.org_a,
            name="QA Squad",
            department="Quality Assurance",
            leader=self.emp_a1,
        )
        TeamMembership.objects.create(
            team=team,
            organization_membership=self.emp_a1,
            role=TeamMemberRole.LEADER,
        )

        # Employee role cannot delete team
        denied = self.client.delete(
            f"/api/teams/{team.id}/",
            HTTP_X_TEAMFLOW_ROLE=OrganizationRole.EMPLOYEE,
        )
        self.assertEqual(denied.status_code, status.HTTP_403_FORBIDDEN)

        # Admin reassigns leader
        reassign = self.client.patch(
            f"/api/teams/{team.id}/leader/",
            {"leader": self.emp_a2.id},
            format="json",
        )
        self.assertEqual(reassign.status_code, status.HTTP_200_OK)
        self.assertEqual(reassign.data["leader"], self.emp_a2.id)
