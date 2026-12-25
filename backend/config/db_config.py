"""Pure-stdlib MySQL & TiDB Cloud Starter database configuration builder.

Credentials are strictly read from environment variables; no secrets are hardcoded.
Local MySQL connections default to plaintext unless TLS env vars are explicitly set.
TiDB Cloud Starter hosts (*.tidbcloud.com) and port 4000 enforce verified TLS by default.
"""
from __future__ import annotations

import os
from collections.abc import Mapping
from pathlib import Path

LOCAL_DB_HOSTS = frozenset({"", "localhost", "127.0.0.1", "::1", "mysql", "db"})
VALID_SSL_MODES = frozenset(
    {"DISABLED", "PREFERRED", "REQUIRED", "VERIFY_CA", "VERIFY_IDENTITY"}
)
DEFAULT_CA_BUNDLE_PATHS = (
    "/etc/ssl/certs/ca-certificates.crt",  # Debian / Ubuntu / Render Docker
    "/etc/pki/tls/certs/ca-bundle.crt",    # RHEL / Fedora / Amazon Linux
    "/etc/ssl/cert.pem",                   # macOS / Alpine
)


def _parse_int_env(
    env: Mapping[str, str],
    key: str,
    default: int,
    minimum: int = 0,
) -> int:
    raw = str(env.get(key, "")).strip()
    if not raw:
        return default
    try:
        value = int(raw)
    except ValueError as exc:
        raise ValueError(f"{key} must be an integer, got {raw!r}.") from exc
    return max(minimum, value)


def _parse_optional_bool(env: Mapping[str, str], key: str) -> bool | None:
    raw = str(env.get(key, "")).strip().lower()
    if not raw:
        return None
    if raw in {"true", "1", "yes", "on"}:
        return True
    if raw in {"false", "0", "no", "off"}:
        return False
    raise ValueError(f"{key} must be a boolean (true/false), got {raw!r}.")


def is_tidb_cloud_host(host: str) -> bool:
    normalized = (host or "").strip().lower().rstrip(".")
    return normalized.endswith(".tidbcloud.com") or normalized == "tidbcloud.com"


def is_local_db_host(host: str) -> bool:
    return (host or "").strip().lower() in LOCAL_DB_HOSTS


def resolve_ca_bundle(
    env: Mapping[str, str],
    *,
    path_exists=None,
    certifi_where=None,
) -> str | None:
    """Resolve a trusted CA certificate bundle path for TLS verification."""
    exists = path_exists or (lambda p: Path(p).is_file())
    explicit_ca = str(env.get("DB_SSL_CA", "")).strip()
    if explicit_ca:
        if not exists(explicit_ca):
            raise ValueError(
                f"DB_SSL_CA points to a missing certificate file: {explicit_ca}"
            )
        return explicit_ca

    for candidate in DEFAULT_CA_BUNDLE_PATHS:
        if exists(candidate):
            return candidate

    if certifi_where is not None:
        ca_path = certifi_where()
        if ca_path and exists(ca_path):
            return str(ca_path)
    else:
        try:
            import certifi

            ca_path = certifi.where()
            if ca_path and exists(ca_path):
                return str(ca_path)
        except ImportError:
            pass

    return None


def resolve_ssl_mode(env: Mapping[str, str], host: str, port: str) -> str:
    """Determine the effective TLS mode for MySQL or TiDB Cloud Starter."""
    tidb_host = is_tidb_cloud_host(host)
    requires_tls_by_default = tidb_host or str(port).strip() == "4000"

    explicit_mode = str(env.get("DB_SSL_MODE", "")).strip().upper()
    explicit_enable = _parse_optional_bool(env, "DB_SSL_ENABLE")
    explicit_ca = str(env.get("DB_SSL_CA", "")).strip()

    if explicit_mode:
        if explicit_mode not in VALID_SSL_MODES:
            allowed = ", ".join(sorted(VALID_SSL_MODES))
            raise ValueError(
                f"Invalid DB_SSL_MODE={explicit_mode!r}. Expected one of: {allowed}."
            )
        if tidb_host and explicit_mode == "DISABLED":
            raise ValueError(
                "DB_SSL_MODE=DISABLED is not allowed for TiDB Cloud Starter hosts (*.tidbcloud.com). "
                "TLS is required."
            )
        return explicit_mode

    if explicit_enable is False:
        if tidb_host:
            raise ValueError(
                "DB_SSL_ENABLE=false is not allowed for TiDB Cloud Starter hosts (*.tidbcloud.com). "
                "TLS is required."
            )
        return "DISABLED"

    if explicit_enable is True:
        return "VERIFY_IDENTITY"

    if explicit_ca:
        return "VERIFY_IDENTITY"

    if requires_tls_by_default:
        return "VERIFY_IDENTITY"

    if is_local_db_host(host):
        return "DISABLED"

    return "DISABLED"


def build_mysql_database_config(
    env: Mapping[str, str] | None = None,
    *,
    path_exists=None,
    certifi_where=None,
) -> dict:
    """Build Django's DATABASES['default'] dict for local MySQL or TiDB Cloud Starter."""
    source = os.environ if env is None else env

    name = str(source.get("DB_NAME", "")).strip() or "teamflow_db"
    user = str(source.get("DB_USER", "")).strip() or "root"
    password = str(source.get("DB_PASSWORD", ""))
    host = str(source.get("DB_HOST", "")).strip() or "localhost"
    port = str(source.get("DB_PORT", "")).strip() or "3306"

    conn_max_age = _parse_int_env(source, "DB_CONN_MAX_AGE", 60, minimum=0)
    connect_timeout = _parse_int_env(source, "DB_CONNECT_TIMEOUT", 10, minimum=1)
    read_timeout = _parse_int_env(source, "DB_READ_TIMEOUT", 30, minimum=1)
    write_timeout = _parse_int_env(source, "DB_WRITE_TIMEOUT", 30, minimum=1)

    options: dict = {
        "charset": "utf8mb4",
        "connect_timeout": connect_timeout,
        "read_timeout": read_timeout,
        "write_timeout": write_timeout,
        "init_command": "SET sql_mode='STRICT_TRANS_TABLES'",
    }

    ssl_mode = resolve_ssl_mode(source, host, port)
    if ssl_mode != "DISABLED":
        ca_bundle = resolve_ca_bundle(
            source,
            path_exists=path_exists,
            certifi_where=certifi_where,
        )
        if ssl_mode in {"VERIFY_CA", "VERIFY_IDENTITY"} and not ca_bundle:
            raise ValueError(
                f"TLS verification requested (DB_SSL_MODE={ssl_mode}) for {host}:{port}, "
                "but no CA certificate bundle was found. Install ca-certificates/certifi "
                "or set DB_SSL_CA to a valid PEM bundle path."
            )
        # mysqlclient accepts `ssl={"ca": ...}` on both libmysqlclient and MariaDB Connector/C.
        # Avoid unconditionally passing MySQL-only `ssl_mode` kwargs that fail on libmariadb.
        options["ssl_mode"] = ssl_mode 
        options["ssl_mode"] = ssl_mode 
        if ca_bundle:     
            options["ssl"] = {"ca": ca_bundle}

    return {
        "ENGINE": "django.db.backends.mysql",
        "NAME": name,
        "USER": user,
        "PASSWORD": password,
        "HOST": host,
        "PORT": port,
        "CONN_MAX_AGE": conn_max_age,
        "CONN_HEALTH_CHECKS": True,
        "OPTIONS": options,
    }
