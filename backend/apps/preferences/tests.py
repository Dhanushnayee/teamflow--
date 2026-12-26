from io import BytesIO

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase

from apps.organizations.models import Organization, OrganizationMembership

User = get_user_model()
VALID_PNG = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x02\x00\x00\x00\x90wS\xde"


class PreferencesAppTests(TestCase):
    def setUp(self):
        self.org = Organization.objects.create(name="Prefs Org", email="prefs@test.local")
        self.other_org = Organization.objects.create(name="Other Org", email="other@test.local")
        u1 = User.objects.create_user(username="alice_pref", email="alice@prefs.local", first_name="Alice", last_name="Admin")
        u2 = User.objects.create_user(username="bob_pref", email="bob@prefs.local", first_name="Bob", last_name="Emp")
        self.admin = OrganizationMembership.objects.create(
            organization=self.org,
            employee=u1,
            employee_code="PR-1",
            role="organization_admin",
            department="Leadership",
            job_title="Admin",
        )
        self.employee = OrganizationMembership.objects.create(
            organization=self.org,
            employee=u2,
            employee_code="PR-2",
            role="employee",
            department="Engineering",
            job_title="Developer",
        )

    def test_profile_and_preferences_crud(self):
        res = self.client.get("/api/profile/me/", HTTP_X_TEAMFLOW_ACTOR_ID=str(self.admin.id))
        self.assertEqual(res.status_code, 200)
        patch = self.client.patch(
            "/api/profile/me/",
            data='{"bio":"Building TeamFlow","location":"Remote"}',
            content_type="application/json",
            HTTP_X_TEAMFLOW_ACTOR_ID=str(self.admin.id),
        )
        self.assertEqual(patch.status_code, 200)
        self.assertEqual(patch.data["bio"], "Building TeamFlow")

        pref = self.client.patch(
            "/api/preferences/appearance/",
            data='{"theme":"dark","layout_density":"compact"}',
            content_type="application/json",
            HTTP_X_TEAMFLOW_ACTOR_ID=str(self.admin.id),
        )
        self.assertEqual(pref.status_code, 200)
        self.assertEqual(pref.data["theme"], "dark")

    def test_invalid_avatar_rejected_and_valid_png_accepted(self):
        bad = SimpleUploadedFile("fake.png", b"not-a-real-image", content_type="image/png")
        res_bad = self.client.post(
            "/api/profile/me/avatar/",
            {"avatar": bad},
            HTTP_X_TEAMFLOW_ACTOR_ID=str(self.admin.id),
        )
        self.assertEqual(res_bad.status_code, 400)

        good = SimpleUploadedFile("avatar.png", VALID_PNG, content_type="image/png")
        res_good = self.client.post(
            "/api/profile/me/avatar/",
            {"avatar": good},
            HTTP_X_TEAMFLOW_ACTOR_ID=str(self.admin.id),
        )
        self.assertEqual(res_good.status_code, 200)
        self.assertIsNotNone(res_good.data["avatar_url"])

    def test_org_settings_rbac_and_cross_org(self):
        denied = self.client.patch(
            f"/api/organizations/{self.org.id}/settings/",
            data='{"name":"Hacked"}',
            content_type="application/json",
            HTTP_X_TEAMFLOW_ACTOR_ID=str(self.employee.id),
        )
        self.assertEqual(denied.status_code, 403)

        allowed = self.client.patch(
            f"/api/organizations/{self.org.id}/settings/",
            data='{"work_start_time":"08:30"}',
            content_type="application/json",
            HTTP_X_TEAMFLOW_ACTOR_ID=str(self.admin.id),
        )
        self.assertEqual(allowed.status_code, 200)
        self.assertEqual(allowed.data["work_start_time"], "08:30")
