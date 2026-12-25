import hashlib
import hmac
import json
import os
import time
from django.test import SimpleTestCase

from apps.integrations.services.token_service import (
    decrypt_secret,
    encrypt_secret,
    sign_webhook_payload,
    validate_safe_webhook_url,
    verify_github_signature,
    verify_timestamp_fresh,
)


class IntegrationSecurityTests(SimpleTestCase):
    def setUp(self):
        self._old_key = os.environ.get("INTEGRATION_ENCRYPTION_KEY")
        os.environ["INTEGRATION_ENCRYPTION_KEY"] = "unit-test-encryption-key-material"

    def tearDown(self):
        if self._old_key is None:
            os.environ.pop("INTEGRATION_ENCRYPTION_KEY", None)
        else:
            os.environ["INTEGRATION_ENCRYPTION_KEY"] = self._old_key

    def test_encrypt_decrypt_roundtrip(self):
        token = "oauth-secret-access-token"
        encrypted = encrypt_secret(token)
        self.assertNotEqual(encrypted, token)
        self.assertEqual(decrypt_secret(encrypted), token)

    def test_ssrf_url_validation(self):
        self.assertEqual(validate_safe_webhook_url("https://hooks.example.com/tf"), "https://hooks.example.com/tf")
        for bad in [
            "http://hooks.example.com/tf",
            "https://localhost/hook",
            "https://127.0.0.1/hook",
            "https://169.254.169.254/latest/meta-data",
            "https://10.0.0.1/hook",
        ]:
            with self.assertRaises(ValueError):
                validate_safe_webhook_url(bad)

    def test_github_and_outgoing_signatures(self):
        secret = "wh-secret"
        body = json.dumps({"ok": True}).encode("utf-8")
        gh_sig = "sha256=" + hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
        self.assertTrue(verify_github_signature(secret, body, gh_sig))
        self.assertFalse(verify_github_signature(secret, body, "sha256=invalid"))
        out_sig = sign_webhook_payload(secret, int(time.time()), body)
        self.assertTrue(out_sig.startswith("t="))
        self.assertTrue(verify_timestamp_fresh(int(time.time())))
