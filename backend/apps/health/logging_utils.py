"""Structured JSON logging and secret redaction filters for TeamFlow."""
import json
import logging
import re
from datetime import datetime, timezone

_SECRET_PATTERN = re.compile(
    r"(?i)(authorization|bearer|password|secret|api[_-]?key|access[_-]?token|refresh[_-]?token|cookie|set-cookie)"
    r"([\"']?\s*[:=]\s*[\"']?)([^\s,\"';}]+)"
)


def redact_sensitive_text(value: str) -> str:
    if not value:
        return value
    return _SECRET_PATTERN.sub(r"\1\2[REDACTED]", str(value))


class RedactingLogFilter(logging.Filter):
    """Scrubs accidental credentials, tokens, or passwords from log messages."""

    def filter(self, record: logging.LogRecord) -> bool:
        try:
            message = record.getMessage()
            redacted = redact_sensitive_text(message)
            if redacted != message:
                record.msg = redacted
                record.args = ()
        except Exception:
            pass
        return True


class JsonLogFormatter(logging.Formatter):
    """Emits single-line structured JSON log records suitable for Render/container logs."""

    def format(self, record: logging.LogRecord) -> str:
        payload = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": redact_sensitive_text(record.getMessage()),
        }
        if hasattr(record, "request_id"):
            payload["request_id"] = record.request_id
        if hasattr(record, "status_code"):
            payload["status_code"] = record.status_code
        if record.exc_info:
            payload["exception"] = redact_sensitive_text(self.formatException(record.exc_info))
        return json.dumps(payload, ensure_ascii=False)
