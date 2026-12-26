from datetime import timedelta

from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.organizations.models import Organization, OrganizationMembership
from apps.projects.models import Project, ProjectStatus
from apps.tasks.models import Task, TaskPriority, TaskStatus
from apps.teams.models import Team


class AnalyticsApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.org1 = Organization.objects.create(name="Acme Corp", slug="acme-corp")
        self.org2 = Organization.objects.create(name="Other Corp", slug="other-corp")
        self.admin = OrganizationMembership.objects.create(
            organization=self.org1,
            employee_code="EMP-001",
            full_name="Alex Rivera",
            email="alex@acme.local",
            role="organization_admin",
        )
        self.other_user = OrganizationMembership.objects.create(
            organization=self.org2,
            employee_code="EMP-999",
            full_name="External User",
            email="ext@other.local",
            role="employee",
        )
        self.team = Team.objects.create(organization=self.org1, name="Engineering")
        self.project = Project.objects.create(
            organization=self.org1,
            team=self.team,
            name="Core API",
            project_key="CORE",
            status=ProjectStatus.ACTIVE,
        )
        Task.objects.create(
            organization=self.org1,
            project=self.project,
            team=self.team,
            assignee=self.admin,
            title="Ship endpoints",
            task_key="CORE-1",
            status=TaskStatus.DONE,
            priority=TaskPriority.HIGH,
            due_date=timezone.localdate() + timedelta(days=2),
            estimated_hours=4,
            actual_hours=5,
        )
        Task.objects.create(
            organization=self.org1,
            project=self.project,
            team=self.team,
            assignee=self.admin,
            title="Fix overdue bug",
            task_key="CORE-2",
            status=TaskStatus.IN_PROGRESS,
            priority=TaskPriority.CRITICAL,
            due_date=timezone.localdate() - timedelta(days=3),
            estimated_hours=3,
        )

    def test_overview_stats_and_cross_org_denial(self):
        res = self.client.get(
            f"/api/analytics/overview/?organization={self.org1.id}",
            HTTP_X_TEAMFLOW_ACTOR_ID=str(self.admin.id),
        )
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["totals"]["total_tasks"], 2)
        self.assertEqual(res.data["totals"]["overdue_tasks"], 1)

        denied = self.client.get(
            f"/api/analytics/overview/?organization={self.org1.id}",
            HTTP_X_TEAMFLOW_ACTOR_ID=str(self.other_user.id),
        )
        self.assertEqual(denied.status_code, 403)

    def test_generate_and_download_csv_report(self):
        res = self.client.post(
            "/api/reports/generate/",
            {
                "organization": self.org1.id,
                "report_type": "overdue_tasks",
                "export_format": "csv",
            },
            format="json",
            HTTP_X_TEAMFLOW_ACTOR_ID=str(self.admin.id),
        )
        self.assertEqual(res.status_code, 201)
        dl = self.client.get(
            f"/api/reports/{res.data['id']}/download/",
            HTTP_X_TEAMFLOW_ACTOR_ID=str(self.admin.id),
        )
        self.assertEqual(dl.status_code, 200)
