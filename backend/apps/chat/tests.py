from io import BytesIO

from channels.testing import WebsocketCommunicator
from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TransactionTestCase, override_settings
from rest_framework.test import APIClient

from config.asgi import application

from apps.organizations.models import Organization, OrganizationMembership, OrganizationRole
from apps.projects.models import Project
from apps.teams.models import Team, TeamMembership

from .models import Conversation, ConversationType, Message, MessageReadReceipt

User = get_user_model()


@override_settings(
    TEAMFLOW_DEV_ALLOW_HEADER_IDENTITY=True,
    CHANNEL_LAYERS={"default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}},
)
class ChatModuleTests(TransactionTestCase):
    def setUp(self):
        self.client = APIClient()
        self.org_a = Organization.objects.create(name="Org Alpha", email="a@example.com")
        self.org_b = Organization.objects.create(name="Org Beta", email="b@example.com")

        self.u1 = User.objects.create_user(username="u1", first_name="Alex", last_name="Rivera", email="u1@example.com")
        self.u2 = User.objects.create_user(username="u2", first_name="Priya", last_name="Nair", email="u2@example.com")
        self.u3 = User.objects.create_user(username="u3", first_name="Other", last_name="Org", email="u3@example.com")

        self.m1 = OrganizationMembership.objects.create(
            organization=self.org_a,
            employee=self.u1,
            employee_code="TF-1",
            department="Engineering",
            job_title="Lead",
            role=OrganizationRole.ADMIN,
        )
        self.m2 = OrganizationMembership.objects.create(
            organization=self.org_a,
            employee=self.u2,
            employee_code="TF-2",
            department="Engineering",
            job_title="Engineer",
            role=OrganizationRole.EMPLOYEE,
        )
        self.m3 = OrganizationMembership.objects.create(
            organization=self.org_b,
            employee=self.u3,
            employee_code="OB-1",
            department="Ops",
            job_title="Manager",
            role=OrganizationRole.ADMIN,
        )

        self.team = Team.objects.create(organization=self.org_a, name="Platform", department="Engineering")
        TeamMembership.objects.create(team=self.team, organization_membership=self.m1)
        TeamMembership.objects.create(team=self.team, organization_membership=self.m2)

        self.project = Project.objects.create(organization=self.org_a, name="Apollo", project_key="APO")

    def _headers(self, member):
        return {"HTTP_X_TEAMFLOW_ACTOR_ID": str(member.id)}

    def test_direct_conversation_and_duplicate_prevention(self):
        r1 = self.client.post(
            "/api/chat/conversations/",
            {"conversation_type": "DIRECT", "participant_ids": [self.m2.id]},
            format="json",
            **self._headers(self.m1),
        )
        self.assertEqual(r1.status_code, 201)
        r2 = self.client.post(
            "/api/chat/conversations/",
            {"conversation_type": "DIRECT", "participant_ids": [self.m1.id]},
            format="json",
            **self._headers(self.m2),
        )
        self.assertEqual(r2.status_code, 200)
        self.assertEqual(r1.data["id"], r2.data["id"])
        self.assertEqual(Conversation.objects.filter(conversation_type=ConversationType.DIRECT).count(), 1)

    def test_group_project_and_team_channels(self):
        rg = self.client.post(
            "/api/chat/conversations/",
            {"conversation_type": "GROUP", "name": "Launch War Room", "participant_ids": [self.m2.id]},
            format="json",
            **self._headers(self.m1),
        )
        self.assertEqual(rg.status_code, 201)
        rp = self.client.post(
            "/api/chat/conversations/",
            {
                "conversation_type": "PROJECT_CHANNEL",
                "name": "apollo-general",
                "related_project": self.project.id,
            },
            format="json",
            **self._headers(self.m1),
        )
        self.assertEqual(rp.status_code, 201)
        rt = self.client.post(
            "/api/chat/conversations/",
            {
                "conversation_type": "TEAM_CHANNEL",
                "name": "platform-team",
                "related_team": self.team.id,
            },
            format="json",
            **self._headers(self.m1),
        )
        self.assertEqual(rt.status_code, 201)

    def test_message_send_edit_soft_delete_and_permissions(self):
        conv = self.client.post(
            "/api/chat/conversations/",
            {"conversation_type": "DIRECT", "participant_ids": [self.m2.id]},
            format="json",
            **self._headers(self.m1),
        ).data
        msg = self.client.post(
            f"/api/chat/conversations/{conv['id']}/messages/",
            {"content": "Hello Priya", "sender": self.m2.id},  # forged sender ignored
            format="json",
            **self._headers(self.m1),
        )
        self.assertEqual(msg.status_code, 201)
        self.assertEqual(msg.data["sender"], self.m1.id)

        # Unauthorized edit by m2
        forbidden_edit = self.client.patch(
            f"/api/chat/messages/{msg.data['id']}/",
            {"content": "Hijacked"},
            format="json",
            **self._headers(self.m2),
        )
        self.assertEqual(forbidden_edit.status_code, 403)

        # Own edit by m1
        edited = self.client.patch(
            f"/api/chat/messages/{msg.data['id']}/",
            {"content": "Hello Priya!"},
            format="json",
            **self._headers(self.m1),
        )
        self.assertEqual(edited.status_code, 200)
        self.assertIsNotNone(edited.data["edited_at"])

        # Cross-org access denied
        cross_org = self.client.get(
            f"/api/chat/conversations/{conv['id']}/messages/",
            **self._headers(self.m3),
        )
        self.assertEqual(cross_org.status_code, 403)

        # Read receipt uniqueness
        rr1 = self.client.post(f"/api/chat/messages/{msg.data['id']}/read/", **self._headers(self.m2))
        rr2 = self.client.post(f"/api/chat/messages/{msg.data['id']}/read/", **self._headers(self.m2))
        self.assertEqual(rr1.status_code, 200)
        self.assertEqual(rr2.status_code, 200)
        self.assertEqual(MessageReadReceipt.objects.count(), 1)

        # Soft delete
        deleted = self.client.delete(
            f"/api/chat/messages/{msg.data['id']}/",
            **self._headers(self.m1),
        )
        self.assertEqual(deleted.status_code, 200)
        self.assertTrue(Message.objects.get(pk=msg.data["id"]).is_deleted)

    def test_attachment_validation_rejects_spoofed_png(self):
        conv = self.client.post(
            "/api/chat/conversations/",
            {"conversation_type": "DIRECT", "participant_ids": [self.m2.id]},
            format="json",
            **self._headers(self.m1),
        ).data
        msg = self.client.post(
            f"/api/chat/conversations/{conv['id']}/messages/",
            {"content": "See file"},
            format="json",
            **self._headers(self.m1),
        ).data
        fake_png = SimpleUploadedFile("fake.png", b"not actually a png", content_type="image/png")
        resp = self.client.post(
            f"/api/chat/messages/{msg['id']}/attachments/",
            {"file": fake_png},
            format="multipart",
            **self._headers(self.m1),
        )
        self.assertEqual(resp.status_code, 400)

    async def test_websocket_message_delivery_and_typing(self):
        conv = await self._create_direct_conv_async()
        communicator = WebsocketCommunicator(
            application,
            f"/ws/chat/conversations/{conv.id}/?actor_id={self.m1.id}",
        )
        connected, _ = await communicator.connect()
        self.assertTrue(connected)

        await communicator.send_json_to({"type": "typing", "is_typing": True})
        typing_event = await communicator.receive_json_from()
        self.assertEqual(typing_event["type"], "typing.update")

        await communicator.send_json_to({"type": "message.send", "content": "Live via WS"})
        msg_event = await communicator.receive_json_from()
        self.assertEqual(msg_event["type"], "message.created")
        self.assertEqual(msg_event["data"]["content"], "Live via WS")
        await communicator.disconnect()

    def _create_direct_conv_async(self):
        from channels.db import database_sync_to_async
        from .services import create_or_get_direct_conversation

        return database_sync_to_async(lambda: create_or_get_direct_conversation(self.org_a, self.m1, self.m2.id)[0])()
