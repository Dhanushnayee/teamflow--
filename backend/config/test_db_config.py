"""Unit tests for pure-stdlib MySQL and TiDB Cloud Starter DB configuration."""
import unittest

from db_config import (
    build_mysql_database_config,
    is_tidb_cloud_host,
    resolve_ssl_mode,
)


class DbConfigTests(unittest.TestCase):
    def test_local_mysql_defaults_without_tls(self):
        cfg = build_mysql_database_config(
            {},
            path_exists=lambda p: p == "/etc/ssl/certs/ca-certificates.crt",
        )
        self.assertEqual(cfg["ENGINE"], "django.db.backends.mysql")
        self.assertEqual(cfg["HOST"], "localhost")
        self.assertEqual(cfg["PORT"], "3306")
        self.assertEqual(cfg["NAME"], "teamflow_db")
        self.assertEqual(cfg["CONN_MAX_AGE"], 60)
        self.assertTrue(cfg["CONN_HEALTH_CHECKS"])
        self.assertEqual(cfg["OPTIONS"]["charset"], "utf8mb4")
        self.assertEqual(cfg["OPTIONS"]["connect_timeout"], 10)
        self.assertEqual(cfg["OPTIONS"]["read_timeout"], 30)
        self.assertEqual(cfg["OPTIONS"]["write_timeout"], 30)
        self.assertNotIn("ssl", cfg["OPTIONS"])

    def test_tidb_cloud_host_enables_verified_tls_automatically(self):
        env = {
            "DB_HOST": "gateway01.ap-southeast-1.prod.aws.tidbcloud.com",
            "DB_PORT": "4000",
            "DB_NAME": "teamflow_db",
            "DB_USER": "demo_user_placeholder",
            "DB_PASSWORD": "placeholder-not-real",
        }
        cfg = build_mysql_database_config(
            env,
            path_exists=lambda p: p == "/etc/ssl/certs/ca-certificates.crt",
        )
        self.assertTrue(is_tidb_cloud_host(cfg["HOST"]))
        self.assertEqual(cfg["PORT"], "4000")
        self.assertEqual(
            cfg["OPTIONS"]["ssl"],
            {"ca": "/etc/ssl/certs/ca-certificates.crt"},
        )
        self.assertNotIn("ssl_mode", cfg["OPTIONS"])

    def test_tidb_cloud_refuses_disabled_tls(self):
        with self.assertRaises(ValueError):
            resolve_ssl_mode(
                {"DB_SSL_MODE": "DISABLED"},
                "gateway01.ap-southeast-1.prod.aws.tidbcloud.com",
                "4000",
            )
        with self.assertRaises(ValueError):
            resolve_ssl_mode(
                {"DB_SSL_ENABLE": "false"},
                "gateway01.ap-southeast-1.prod.aws.tidbcloud.com",
                "4000",
            )

    def test_tidb_cloud_requires_ca_bundle_for_verify_identity(self):
        with self.assertRaises(ValueError):
            build_mysql_database_config(
                {
                    "DB_HOST": "gateway01.ap-southeast-1.prod.aws.tidbcloud.com",
                    "DB_PORT": "4000",
                },
                path_exists=lambda _: False,
                certifi_where=lambda: None,
            )

    def test_certifi_fallback_is_used_when_system_bundle_absent(self):
        cfg = build_mysql_database_config(
            {
                "DB_HOST": "gateway01.ap-southeast-1.prod.aws.tidbcloud.com",
                "DB_PORT": "4000",
            },
            path_exists=lambda p: p == "/venv/certifi/cacert.pem",
            certifi_where=lambda: "/venv/certifi/cacert.pem",
        )
        self.assertEqual(cfg["OPTIONS"]["ssl"], {"ca": "/venv/certifi/cacert.pem"})

    def test_explicit_missing_ssl_ca_raises(self):
        with self.assertRaises(ValueError):
            build_mysql_database_config(
                {
                    "DB_HOST": "localhost",
                    "DB_SSL_CA": "/nonexistent/ca.pem",
                },
                path_exists=lambda _: False,
            )

    def test_invalid_timeout_and_ssl_mode_rejected(self):
        with self.assertRaises(ValueError):
            build_mysql_database_config({"DB_CONNECT_TIMEOUT": "abc"})
        with self.assertRaises(ValueError):
            build_mysql_database_config({"DB_SSL_MODE": "BOGUS"})


if __name__ == "__main__":
    unittest.main()
