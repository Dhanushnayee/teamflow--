from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.organizations.models import Organization, OrganizationMembership, OrganizationRole

from .models import (
    DeliveryChannel,
    DeliveryStatus,
    Notification,
    NotificationCategory,
    NotificationDelivery,
    validate_safe_action_url,
)
from .services import create_notification

User = get_user_model()


@override_settings(
    DEBUG=True,
    TEAMFLOW_DEV_ALLOW_HEADER_IDENTITY=True,
    CELERY_TASK_ALWAYS_EAGER=True,
    EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
)
class NotificationTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.org = Organization.objects.create(name="Acme Corp", slug="acme-corp")
        self.other_org = Organization.objects.create(name="Other Corp", slug="other-corp")
        self.u1 = User.objects.create_user(username="alice", email="alice@example.com")
        self.u2 = User.objects.create_user(username="bob", email="bob@example.com")
        self.u3 = User.objects.create_user(username="eve", email="eve@example.com")
        self.m1 = OrganizationMembership.objects.create(
            organization=self.org, employee=self.u1, role=OrganizationRole.ADMIN
        )
        self.m2 = OrganizationMembership.objects.create(
            organization=self.org, employee=self.u2, role=OrganizationRole.MEMBER
        )
        self.m3 = OrganizationMembership.objects.create(
            organization=self.other_org, employee=self.u3, role=OrganizationRole.ADMIN
        )

    def test_validate_safe_action_url(self):
        self.assertEqual(validate_safe_action_url("/tasks/10"), "/tasks/10")
        self.assertEqual(validate_safe_action_url("https://example.com/x"), "https://example.com/x")
        with self.assertRaises(ValidationError):
            validate_safe_action_url("javascript:alert(1)")
        with self.assertRaises(ValidationError):
            validate_safe_action_url("//evil.example/path")

    def test_create_dedup_and_self_suppression(self):
        self_notif = create_notification(
            organization=self.org,
            recipient=self.m1,
            sender=self.m1,
            notification_type="TASK_ASSIGNED",
            category=NotificationCategory.TASK,
            title="Self assign",
            action_url="/tasks/1",
            queue_email=False,
        )
        self.assertIsNone(self_notif)

        first = create_notification(
            organization=self.org,
            recipient=self.m2,
            sender=self.m1,
            notification_type="TASK_ASSIGNED",
            category=NotificationCategory.TASK,
            title="Assigned task TF-1",
            action_url="/tasks/1",
            dedup_key="task:1:m2",
            queue_email=False,
        )
        second = create_notification(
            organization=self.org,
            recipient=self.m2,
            sender=self.m1,
            notification_type="TASK_ASSIGNED",
            category=NotificationCategory.TASK,
            title="Assigned task TF-1",
            action_url="/tasks/1",
            dedup_key="task:1:m2",
            queue_email=False,
        )
        self.assertEqual(first.id, second.id)
        self.assertEqual(Notification.objects.filter(recipient=self.m2).count(), 1)
        self.assertTrue(
            NotificationDelivery.objects.filter(
                notification=first,
                delivery_channel=DeliveryChannel.IN_APP,
                status=DeliveryStatus.SENT,
            ).exists()
        )

    def test_recipient_isolation_and_read_archive_flow(self):
        n = create_notification(
            organization=self.org,
            recipient=self.m2,
            sender=self.m1,
            notification_type="PROJECT_MEMBER_ADDED",
            category=NotificationCategory.PROJECT,
            title="Added to Project Alpha",
            action_url="/projects/1",
            queue_email=False,
        )
        # Cross-user and cross-org attempts must fail
        res_other_user = self.client.post(
            f"/api/notifications/{n.id}/read/",
            HTTP_X_TEAMFLOW_ACTOR_ID=str(self.m1.id),
        )
        self.assertEqual(res_other_user.status_code, 403)
        res_other_org = self.client.get(
            f"/api/notifications/{n.id}/",
            HTTP_X_TEAMFLOW_ACTOR_ID=str(self.m3.id),
        )
        self.assertEqual(res_other_org.status_code, 403)

        # Recipient marks read & archives
        res_read = self.client.post(
            f"/api/notifications/{n.id}/read/",
            HTTP_X_TEAMFLOW_ACTOR_ID=str(self.m2.id),
        )
        self.assertEqual(res_read.status_code, 200)
        self.assertEqual(res_read.data["unread_count"], 0)

        res_archive = self.client.post(
            f"/api/notifications/{n.id}/archive/",
            HTTP_X_TEAMFLOW_ACTOR_ID=str(self.m2.id),
        )
        self.assertEqual(res_archive.status_code, 200)
        res_archived = self.client.get(
            "/api/notifications/archived/",
            HTTP_X_TEAMFLOW_ACTOR_ID=str(self.m2.id),
        )
        self.assertEqual(res_archived.data["count"], 1)

    def test_preferences_update(self):
        res = self.client.patch(
            "/api/notifications/preferences/",
            {"category": "CHAT", "in_app_enabled": True, "email_enabled": False},
            format="json",
            HTTP_X_TEAMFLOW_ACTOR_ID=str(self.m2.id),
        )
        self.assertEqual(res.status_code, 200)
        chat_pref = next(r for r in res.data["results"] if r["category"] == "CHAT")
        self.assertTrue(chat_pref["in_app_enabled"])
        self.assertFalse(chat_pref["email_enabled"])
