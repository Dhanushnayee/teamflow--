from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from .models import Organization, OrganizationMembership, OrganizationRole


class OrganizationApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.org = Organization.objects.create(
            name="Acme Cloud Labs",
            email="ops@acmecloud.example",
            industry="Software",
            location="Austin, TX",
        )

    def test_organization_slug_auto_generated(self):
        self.assertEqual(self.org.slug, "acme-cloud-labs")

    def test_organization_crud_and_validation(self):
        create_res = self.client.post(
            "/api/organizations/",
            {
                "name": "Northstar Labs",
                "email": "hello@northstar.example",
                "website": "https://northstar.example",
                "industry": "FinTech",
            },
            format="json",
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        org_id = create_res.data["id"]

        bad_url_res = self.client.patch(
            f"/api/organizations/{org_id}/",
            {"website": "javascript:alert(1)"},
            format="json",
        )
        self.assertEqual(bad_url_res.status_code, status.HTTP_400_BAD_REQUEST)

        patch_res = self.client.patch(
            f"/api/organizations/{org_id}/",
            {"timezone": "America/New_York"},
            format="json",
        )
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_res.data["timezone"], "America/New_York")

        delete_res = self.client.delete(f"/api/organizations/{org_id}/")
        self.assertEqual(delete_res.status_code, status.HTTP_204_NO_CONTENT)

    def test_role_based_permission_enforced_on_api(self):
        forbidden_create = self.client.post(
            "/api/organizations/",
            {"name": "Blocked Org", "email": "block@example.com"},
            format="json",
            HTTP_X_TEAMFLOW_ROLE=OrganizationRole.EMPLOYEE,
        )
        self.assertEqual(forbidden_create.status_code, status.HTTP_403_FORBIDDEN)

        forbidden_delete = self.client.delete(
            f"/api/organizations/{self.org.id}/",
            HTTP_X_TEAMFLOW_ROLE=OrganizationRole.PROJECT_MANAGER,
        )
        self.assertEqual(forbidden_delete.status_code, status.HTTP_403_FORBIDDEN)

    def test_employee_crud_filtering_and_statistics(self):
        add_res = self.client.post(
            f"/api/organizations/{self.org.id}/employees/",
            {
                "employee_id": "EMP-101",
                "full_name": "Priya Nair",
                "email": "priya@acmecloud.example",
                "phone": "+1 555 0101",
                "job_title": "Senior Engineer",
                "department": "Engineering",
                "role": OrganizationRole.TEAM_LEADER,
                "joined_at": "2025-02-10",
                "status": "active",
            },
            format="json",
        )
        self.assertEqual(add_res.status_code, status.HTTP_201_CREATED)
        membership_id = add_res.data["id"]
        self.assertEqual(add_res.data["employee_id"], "EMP-101")
        self.assertEqual(
            OrganizationMembership.objects.get(pk=membership_id).employee_code, "EMP-101"
        )

        dup_res = self.client.post(
            f"/api/organizations/{self.org.id}/employees/",
            {
                "employee_id": "EMP-101",
                "full_name": "Duplicate User",
                "email": "dup@acmecloud.example",
                "job_title": "QA",
                "department": "Engineering",
                "role": OrganizationRole.EMPLOYEE,
                "joined_at": "2025-02-11",
                "status": "active",
            },
            format="json",
        )
        self.assertEqual(dup_res.status_code, status.HTTP_400_BAD_REQUEST)

        stats_res = self.client.get(f"/api/organizations/{self.org.id}/statistics/")
        self.assertEqual(stats_res.status_code, status.HTTP_200_OK)
        self.assertEqual(stats_res.data["total_employees"], 1)
        self.assertEqual(stats_res.data["active_members"], 1)

        remove_res = self.client.delete(
            f"/api/organizations/{self.org.id}/employees/{membership_id}/"
        )
        self.assertEqual(remove_res.status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(
            OrganizationMembership.objects.filter(organization=self.org).count(), 0
        )
        self.assertEqual(get_user_model().objects.filter(email="priya@acmecloud.example").count(), 1)
