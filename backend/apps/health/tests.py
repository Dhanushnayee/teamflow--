from unittest.mock import patch

from django.test import SimpleTestCase
from rest_framework.test import APIClient

from apps.health.exceptions import safe_api_exception_handler
from apps.health.logging_utils import redact_sensitive_text


class HealthCheckTests(SimpleTestCase):
    def setUp(self):
        self.client = APIClient()

    def test_health_endpoint_returns_expected_payload(self):
        response = self.client.get("/api/health/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json(),
            {
                "status": "success",
                "message": "TeamFlow API is running",
            },
        )

    def test_liveness_endpoint_returns_ok(self):
        response = self.client.get("/api/health/live/")
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["status"], "ok")
        self.assertEqual(data["service"], "teamflow-api")

    @patch("apps.health.views._check_redis", return_value={"status": "ok"})
    @patch("apps.health.views._check_database", return_value={"status": "ok", "engine": "mysql"})
    @patch("apps.health.views._check_celery", return_value={"status": "ok", "mode": "eager"})
    def test_readiness_endpoint_ready_when_dependencies_ok(self, _celery, _db, _redis):
        response = self.client.get("/api/health/ready/")
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data["status"], "ready")
        self.assertEqual(data["checks"]["database"]["engine"], "mysql")

    @patch("apps.health.views._check_redis", return_value={"status": "error"})
    @patch("apps.health.views._check_database", return_value={"status": "ok", "engine": "mysql"})
    @patch("apps.health.views._check_celery", return_value={"status": "configured", "mode": "async"})
    def test_readiness_endpoint_returns_503_when_dependency_fails(self, _celery, _db, _redis):
        response = self.client.get("/api/health/ready/")
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json()["status"], "degraded")

    def test_log_redaction_masks_sensitive_tokens(self):
        raw = "authorization=BearerSuperSecret password=my-pass access_token=tok123"
        redacted = redact_sensitive_text(raw)
        self.assertNotIn("BearerSuperSecret", redacted)
        self.assertNotIn("my-pass", redacted)
        self.assertNotIn("tok123", redacted)
        self.assertIn("[REDACTED]", redacted)

    def test_safe_exception_handler_masks_internal_error(self):
        response = safe_api_exception_handler(RuntimeError("db password leaked"), {})
        self.assertEqual(response.status_code, 500)
        self.assertNotIn("password", str(response.data).lower())
