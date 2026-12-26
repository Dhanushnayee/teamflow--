from datetime import timedelta

from django.contrib.auth import get_user_model
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from apps.organizations.models import Organization, OrganizationMembership, OrganizationRole

from .models import CalendarEvent, EventReminder, EventStatus, InvitationStatus
from .tasks import send_single_reminder

User = get_user_model()


@override_settings(TEAMFLOW_DEV_ALLOW_HEADER_IDENTITY=True, CELERY_TASK_ALWAYS_EAGER=True)
class CalendarModuleTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.org_a = Organization.objects.create(name="Org Alpha", email="a@example.com")
        self.org_b = Organization.objects.create(name="Org Beta", email="b@example.com")
        u1 = User.objects.create_user(username="cal1", first_name="Alex", email="c1@example.com")
        u2 = User.objects.create_user(username="cal2", first_name="Priya", email="c2@example.com")
        u3 = User.objects.create_user(username="cal3", first_name="Other", email="c3@example.com")

        self.m1 = OrganizationMembership.objects.create(
            organization=self.org_a, employee=u1, employee_code="TF-1", department="Eng", job_title="Lead", role=OrganizationRole.ADMIN
        )
        self.m2 = OrganizationMembership.objects.create(
            organization=self.org_a, employee=u2, employee_code="TF-2", department="Eng", job_title="Dev", role=OrganizationRole.EMPLOYEE
        )
        self.m3 = OrganizationMembership.objects.create(
            organization=self.org_b, employee=u3, employee_code="OB-1", department="Ops", job_title="Lead", role=OrganizationRole.ADMIN
        )

    def _headers(self, member):
        return {"HTTP_X_TEAMFLOW_ACTOR_ID": str(member.id)}

    def test_event_validation_and_cross_org_isolation(self):
        now = timezone.now()
        bad = self.client.post(
            "/api/calendar/events/",
            {
                "title": "Invalid range",
                "start_datetime": (now + timedelta(hours=2)).isoformat(),
                "end_datetime": (now + timedelta(hours=1)).isoformat(),
            },
            format="json",
            **self._headers(self.m1),
        )
        self.assertEqual(bad.status_code, 400)

        created = self.client.post(
            "/api/calendar/events/",
            {
                "title": "Sprint Review",
                "event_type": "MEETING",
                "visibility": "PERSONAL",
                "start_datetime": (now + timedelta(hours=1)).isoformat(),
                "end_datetime": (now + timedelta(hours=2)).isoformat(),
                "participant_ids": [self.m2.id],
                "reminder_type": "15_MIN",
            },
            format="json",
            **self._headers(self.m1),
        )
        self.assertEqual(created.status_code, 201)
        event_id = created.data["id"]

        cross = self.client.get(f"/api/calendar/events/{event_id}/", **self._headers(self.m3))
        self.assertEqual(cross.status_code, 403)

    def test_meeting_rsvp_cancel_reschedule_and_reminder_idempotency(self):
        now = timezone.now()
        created = self.client.post(
            "/api/meetings/",
            {
                "title": "Architecture Sync",
                "start_datetime": (now + timedelta(days=1)).isoformat(),
                "end_datetime": (now + timedelta(days=1, hours=1)).isoformat(),
                "participant_ids": [self.m2.id],
                "reminder_type": "30_MIN",
            },
            format="json",
            **self._headers(self.m1),
        )
        self.assertEqual(created.status_code, 201)
        mid = created.data["id"]

        acc = self.client.post(f"/api/meetings/{mid}/accept/", **self._headers(self.m2))
        self.assertEqual(acc.status_code, 200)
        self.assertEqual(acc.data["invitation_status"], InvitationStatus.ACCEPTED)

        reminder = EventReminder.objects.get(event_id=mid)
        r1 = send_single_reminder(reminder.id)
        r2 = send_single_reminder(reminder.id)
        self.assertEqual(r1["status"], "sent")
        self.assertEqual(r2["status"], "skipped")

        cancelled = self.client.post(f"/api/meetings/{mid}/cancel/", **self._headers(self.m1))
        self.assertEqual(cancelled.status_code, 200)
        self.assertEqual(CalendarEvent.objects.get(pk=mid).status, EventStatus.CANCELLED)
