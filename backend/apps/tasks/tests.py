from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from rest_framework.test import APIClient

from apps.organizations.models import Organization, OrganizationMembership, OrganizationRole
from apps.projects.models import Project
from apps.teams.models import Team
from .models import Task, TaskStatus
from .services import validate_attachment_file


class TaskManagementTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.org = Organization.objects.create(name="Acme Corp", email="ops@acme.test")
        self.org_b = Organization.objects.create(name="Other Corp", email="ops@other.test")
        self.emp = OrganizationMembership.objects.create(
            organization=self.org,
            employee_code="AC-01",
            full_name="Sam Rivera",
            email="sam@acme.test",
            job_title="Engineer",
            department="Engineering",
            role=OrganizationRole.ADMIN,
        )
        self.emp_b = OrganizationMembership.objects.create(
            organization=self.org_b,
            employee_code="OT-01",
            full_name="Pat Lee",
            email="pat@other.test",
            job_title="Engineer",
            department="Engineering",
            role=OrganizationRole.EMPLOYEE,
        )
        self.team = Team.objects.create(organization=self.org, name="Platform", department="Engineering")
        self.project = Project.objects.create(
            organization=self.org,
            team=self.team,
            name="Core API",
            project_key="CORE-1",
            start_date="2026-12-01",
        )

    def test_task_crud_and_status_persistence(self):
        res = self.client.post(
            "/api/tasks/",
            {
                "organization": self.org.id,
                "project": self.project.id,
                "team": self.team.id,
                "assignee": self.emp.id,
                "title": "Build auth middleware",
                "priority": "high",
                "status": "todo",
                "start_date": "2026-12-02",
                "due_date": "2026-12-20",
                "tag_names": ["Backend", "API"],
            },
            format="json",
        )
        self.assertEqual(res.status_code, 201)
        task_id = res.data["id"]

        patch_res = self.client.patch(
            f"/api/tasks/{task_id}/status/",
            {"status": "in_progress", "position": 0},
            format="json",
        )
        self.assertEqual(patch_res.status_code, 200)
        self.assertEqual(patch_res.data["status"], TaskStatus.IN_PROGRESS)

        act_res = self.client.get(f"/api/tasks/{task_id}/activities/")
        self.assertGreaterEqual(act_res.data["count"], 2)

    def test_cross_org_assignee_rejected(self):
        with self.assertRaises(ValidationError):
            Task.objects.create(
                organization=self.org,
                project=self.project,
                assignee=self.emp_b,
                title="Invalid cross org",
                task_key="CORE-99",
            )

    def test_attachment_validation(self):
        bad_file = SimpleUploadedFile("exploit.exe", b"mz", content_type="application/octet-stream")
        self.assertIsNotNone(validate_attachment_file(bad_file))
        good_file = SimpleUploadedFile("spec.txt", b"hello", content_type="text/plain")
        self.assertIsNone(validate_attachment_file(good_file))
