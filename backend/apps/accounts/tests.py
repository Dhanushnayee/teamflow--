from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import AuthSession, EmailVerificationToken

User = get_user_model()


class AccountsAuthTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_register_never_grants_admin_and_blocks_duplicates(self):
        payload = {
            "full_name": "Jane Doe",
            "email": "jane@example.com",
            "username": "janedoe",
            "password": "StrongPassword!1",
            "confirm_password": "StrongPassword!1",
            "accepted_terms": True,
        }
        res = self.client.post("/api/auth/register/", payload, format="json")
        self.assertEqual(res.status_code, 201)
        user = User.objects.get(email="jane@example.com")
        self.assertFalse(user.is_superuser)
        self.assertFalse(user.is_staff)
        self.assertTrue(EmailVerificationToken.objects.filter(user=user).exists())

        dup = self.client.post("/api/auth/register/", payload, format="json")
        self.assertEqual(dup.status_code, 400)

    def test_login_refresh_rotation_and_logout(self):
        User.objects.create_user(username="bob", email="bob@example.com", password="StrongPassword!1")
        login_res = self.client.post(
            "/api/auth/login/",
            {"identifier": "bob@example.com", "password": "StrongPassword!1"},
            format="json",
        )
        self.assertEqual(login_res.status_code, 200)
        token = login_res.json()["access_token"]
        self.assertIn("tf_refresh_token", login_res.cookies)

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
        me = self.client.get("/api/auth/me/")
        self.assertEqual(me.status_code, 200)

        refresh_res = self.client.post("/api/auth/refresh/", {}, format="json")
        self.assertEqual(refresh_res.status_code, 200)
        self.assertEqual(AuthSession.objects.filter(revoked_at__isnull=False).count(), 1)

        logout_res = self.client.post("/api/auth/logout-all/", {}, format="json")
        self.assertEqual(logout_res.status_code, 200)
        self.assertEqual(AuthSession.objects.filter(revoked_at__isnull=True).count(), 0)

    def test_forgot_password_prevents_email_enumeration(self):
        res_unknown = self.client.post("/api/auth/forgot-password/", {"email": "nobody@example.com"}, format="json")
        self.assertEqual(res_unknown.status_code, 200)
        self.assertIn("If an account matches", res_unknown.json()["message"])


class AccountsDemoTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_demo_config_enabled_by_default_and_exposes_no_secrets(self):
        res = self.client.get("/api/auth/demo-config/")
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertTrue(body["enabled"])
        self.assertTrue(body["demo_account_enabled"])
        keys = [acc["key"] for acc in body["accounts"]]
        self.assertEqual(keys, ["admin", "manager", "employee"])
        for acc in body["accounts"]:
            self.assertNotIn("password", acc)
            self.assertNotIn("password_hash", acc)
            self.assertNotIn("token", acc)

    def test_demo_login_all_roles_refresh_logout_and_permissions(self):
        from apps.accounts.demo_service import DEMO_ORG_SLUG
        from apps.organizations.models import Organization

        expected = {
            "admin": ("organization_admin", True, True),
            "manager": ("project_manager", False, True),
            "employee": ("employee", False, False),
        }
        seen_ids = set()
        for role_key, (expected_role, can_manage_org, can_view_analytics) in expected.items():
            res = self.client.post("/api/auth/demo-login/", {"role": role_key}, format="json")
            self.assertEqual(res.status_code, 200)
            data = res.json()
            user = data["user"]
            seen_ids.add(user["id"])
            self.assertTrue(user["is_demo"])
            self.assertFalse(user["is_super_admin"])
            self.assertEqual(user["role"], expected_role)
            self.assertEqual("organization.settings.manage" in user["permissions"], can_manage_org)
            self.assertEqual("integrations.manage" in user["permissions"], can_manage_org)
            self.assertEqual("analytics.view" in user["permissions"], can_view_analytics)

            token = data["access_token"]
            self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")
            me = self.client.get("/api/auth/me/")
            self.assertEqual(me.status_code, 200)
            self.assertEqual(me.json()["user"]["role"], expected_role)

            # Demo accounts cannot change passwords or deactivate themselves
            self.assertEqual(
                self.client.post(
                    "/api/auth/change-password/",
                    {"current_password": "x", "new_password": "StrongPassword!1", "confirm_password": "StrongPassword!1"},
                    format="json",
                ).status_code,
                403,
            )
            self.assertEqual(self.client.post("/api/auth/deactivate/", {}, format="json").status_code, 403)

            # Refresh rotation persists demo session
            ref = self.client.post("/api/auth/refresh/", {}, format="json")
            self.assertEqual(ref.status_code, 200)
            self.assertTrue(ref.json()["user"]["is_demo"])

            # Logout ends session cleanly
            self.assertEqual(self.client.post("/api/auth/logout/", {}, format="json").status_code, 200)
            self.client.credentials()

        self.assertEqual(len(seen_ids), 3)
        self.assertTrue(Organization.objects.filter(slug=DEMO_ORG_SLUG).exists())

    def test_demo_login_respects_explicit_disable(self):
        from django.test import override_settings

        with override_settings(DEMO_ACCOUNT_ENABLED=False, DEMO_MODE=False):
            cfg = self.client.get("/api/auth/demo-config/")
            self.assertEqual(cfg.status_code, 200)
            self.assertFalse(cfg.json()["enabled"])
            login_res = self.client.post("/api/auth/demo-login/", {"role": "admin"}, format="json")
            self.assertEqual(login_res.status_code, 403)

    def test_ensure_demo_accounts_is_idempotent_and_preserves_real_users(self):
        from django.core.management import call_command

        from apps.accounts.demo_service import DEMO_ORG_SLUG
        from apps.organizations.models import Organization
        from apps.projects.models import Project
        from apps.tasks.models import Task
        from apps.teams.models import Team

        real_user = User.objects.create_user(
            username="realuser", email="real@company.com", password="StrongPassword!1"
        )
        call_command("ensure_demo_accounts")
        call_command("ensure_demo_accounts")

        self.assertTrue(User.objects.filter(pk=real_user.pk).exists())
        self.assertEqual(Organization.objects.filter(slug=DEMO_ORG_SLUG).count(), 1)
        demo_org = Organization.objects.get(slug=DEMO_ORG_SLUG)
        self.assertEqual(Team.objects.filter(organization=demo_org).count(), 2)
        self.assertEqual(Project.objects.filter(organization=demo_org).count(), 2)
        self.assertEqual(Task.objects.filter(organization=demo_org).count(), 6)

