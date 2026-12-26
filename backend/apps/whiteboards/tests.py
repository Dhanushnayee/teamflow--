"""Regression tests for TeamFlow Whiteboards model manager and API endpoints."""
from django.contrib.auth import get_user_model
from django.db import models
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient

from apps.organizations.models import Organization, OrganizationMembership, OrganizationRole
from apps.projects.models import Project, ProjectMembership
from apps.teams.models import Team, TeamMembership

from .models import Whiteboard, WhiteboardObject, WhiteboardVisibility
from .templates_data import BUILT_IN_TEMPLATES


class WhiteboardManagerAndAPITests(TestCase):
    def setUp(self):
        self.client = APIClient()
        User = get_user_model()

        self.org_a = Organization.objects.create(name="Org Alpha", email="wb-alpha@example.com")
        self.org_b = Organization.objects.create(name="Org Beta", email="wb-beta@example.com")

        self.user_a1 = User.objects.create_user(
            username="wb_a1", email="wb_a1@example.com", first_name="Alex", last_name="Owner"
        )
        self.user_a2 = User.objects.create_user(
            username="wb_a2", email="wb_a2@example.com", first_name="Priya", last_name="Member"
        )
        self.user_b1 = User.objects.create_user(
            username="wb_b1", email="wb_b1@example.com", first_name="Sam", last_name="OtherOrg"
        )

        self.member_a1 = OrganizationMembership.objects.create(
            organization=self.org_a,
            employee=self.user_a1,
            employee_code="WB-A1",
            department="Engineering",
            job_title="Lead",
            role=OrganizationRole.EMPLOYEE,
        )
        self.member_a2 = OrganizationMembership.objects.create(
            organization=self.org_a,
            employee=self.user_a2,
            employee_code="WB-A2",
            department="Design",
            job_title="Designer",
            role=OrganizationRole.EMPLOYEE,
        )
        self.member_b1 = OrganizationMembership.objects.create(
            organization=self.org_b,
            employee=self.user_b1,
            employee_code="WB-B1",
            department="Product",
            job_title="PM",
            role=OrganizationRole.EMPLOYEE,
        )

        self.team_a = Team.objects.create(
            organization=self.org_a, name="Core Team", department="Engineering"
        )
        TeamMembership.objects.create(
            team=self.team_a, organization_membership=self.member_a1
        )
        self.project_a = Project.objects.create(
            organization=self.org_a, name="Alpha Launch", project_key="WBA-1"
        )
        ProjectMembership.objects.create(
            project=self.project_a, organization_membership=self.member_a1
        )

    def test_whiteboard_is_django_model_with_real_manager(self):
        self.assertTrue(issubclass(Whiteboard, models.Model))
        self.assertIsInstance(Whiteboard.objects, models.Manager)
        self.assertIs(Whiteboard.objects.model, Whiteboard)
        self.assertTrue(callable(getattr(Whiteboard.objects, "filter", None)))
        self.assertTrue(callable(getattr(Whiteboard.objects, "create", None)))

        created = Whiteboard.objects.create(
            organization=self.org_a,
            owner=self.member_a1,
            title="Direct Manager Board",
            visibility=WhiteboardVisibility.ORGANIZATION,
        )
        qs = Whiteboard.objects.filter(pk=created.pk)
        self.assertEqual(qs.count(), 1)
        self.assertTrue(hasattr(created, "board_objects"))
        self.assertEqual(created.board_objects.count(), 0)

    def test_list_create_and_return_created_board(self):
        self.client.force_authenticate(user=self.user_a1)

        empty_resp = self.client.get(f"/api/whiteboards/?organization={self.org_a.id}")
        self.assertEqual(empty_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(empty_resp.data["count"], 0)
        self.assertEqual(empty_resp.data["results"], [])

        create_resp = self.client.post(
            "/api/whiteboards/",
            {
                "organization": self.org_a.id,
                "title": "Architecture Map",
                "description": "System topology diagram",
                "visibility": WhiteboardVisibility.ORGANIZATION,
                "background": "dots",
            },
            format="json",
        )
        self.assertEqual(create_resp.status_code, status.HTTP_201_CREATED)
        board_id = create_resp.data["id"]
        self.assertEqual(create_resp.data["title"], "Architecture Map")
        self.assertEqual(create_resp.data["objects"], [])
        self.assertEqual(create_resp.data["object_count"], 0)

        list_resp = self.client.get(f"/api/whiteboards/?organization={self.org_a.id}")
        self.assertEqual(list_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(list_resp.data["count"], 1)
        self.assertEqual(list_resp.data["results"][0]["id"], board_id)

    def test_org_isolation_and_visibility_permissions(self):
        private_board = Whiteboard.objects.create(
            organization=self.org_a,
            owner=self.member_a1,
            title="Owner Private",
            visibility=WhiteboardVisibility.PRIVATE,
        )
        team_board = Whiteboard.objects.create(
            organization=self.org_a,
            owner=self.member_a1,
            team=self.team_a,
            title="Team Only",
            visibility=WhiteboardVisibility.TEAM,
        )
        project_board = Whiteboard.objects.create(
            organization=self.org_a,
            owner=self.member_a1,
            project=self.project_a,
            title="Project Only",
            visibility=WhiteboardVisibility.PROJECT,
        )
        org_board = Whiteboard.objects.create(
            organization=self.org_a,
            owner=self.member_a1,
            title="Org Shared",
            visibility=WhiteboardVisibility.ORGANIZATION,
        )

        # Peer in same org without team/project membership sees only org board
        self.client.force_authenticate(user=self.user_a2)
        peer_list = self.client.get(f"/api/whiteboards/?organization={self.org_a.id}")
        self.assertEqual(peer_list.status_code, status.HTTP_200_OK)
        peer_ids = {row["id"] for row in peer_list.data["results"]}
        self.assertEqual(peer_ids, {org_board.id})

        for restricted in (private_board, team_board, project_board):
            detail = self.client.get(f"/api/whiteboards/{restricted.id}/")
            self.assertEqual(detail.status_code, status.HTTP_403_FORBIDDEN)

        # User in different org cannot list org_a boards or view any org_a board
        self.client.force_authenticate(user=self.user_b1)
        cross_list = self.client.get(f"/api/whiteboards/?organization={self.org_a.id}")
        self.assertEqual(cross_list.status_code, status.HTTP_403_FORBIDDEN)
        cross_detail = self.client.get(f"/api/whiteboards/{org_board.id}/")
        self.assertEqual(cross_detail.status_code, status.HTTP_403_FORBIDDEN)

        # Cross-org list returns only org_b boards
        own_list = self.client.get(f"/api/whiteboards/?organization={self.org_b.id}")
        self.assertEqual(own_list.status_code, status.HTTP_200_OK)
        self.assertEqual(own_list.data["count"], 0)

    def test_template_based_board_creation_and_duplicate(self):
        self.client.force_authenticate(user=self.user_a1)
        tpl = BUILT_IN_TEMPLATES[0]
        expected_count = len(tpl["objects"])

        resp = self.client.post(
            "/api/whiteboards/",
            {
                "organization": self.org_a.id,
                "title": "Decision Flow From Template",
                "visibility": WhiteboardVisibility.ORGANIZATION,
                "template_slug": tpl["slug"],
            },
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED)
        board_id = resp.data["id"]
        self.assertEqual(resp.data["object_count"], expected_count)
        self.assertEqual(len(resp.data["objects"]), expected_count)
        self.assertEqual(WhiteboardObject.objects.filter(board_id=board_id).count(), expected_count)

        # Duplicate uses source.board_objects.all() and preserves objects
        dup_resp = self.client.post(f"/api/whiteboards/{board_id}/duplicate/", format="json")
        self.assertEqual(dup_resp.status_code, status.HTTP_201_CREATED)
        self.assertEqual(dup_resp.data["object_count"], expected_count)
        self.assertEqual(len(dup_resp.data["objects"]), expected_count)

        # List view annotation Count("board_objects") matches created counts
        list_resp = self.client.get(f"/api/whiteboards/?organization={self.org_a.id}")
        self.assertEqual(list_resp.status_code, status.HTTP_200_OK)
        self.assertEqual(list_resp.data["count"], 2)
        for row in list_resp.data["results"]:
            self.assertEqual(row["object_count"], expected_count)

        # Snapshot version creation uses board.board_objects.all()
        ver_resp = self.client.post(
            f"/api/whiteboards/{board_id}/versions/",
            {"label": "Initial"},
            format="json",
        )
        self.assertEqual(ver_resp.status_code, status.HTTP_201_CREATED)

        # Export SVG uses board.board_objects.all()
        svg_resp = self.client.get(f"/api/whiteboards/{board_id}/export/?format=svg")
        self.assertEqual(svg_resp.status_code, status.HTTP_200_OK)
        self.assertIn("<svg", svg_resp.content.decode("utf-8"))
