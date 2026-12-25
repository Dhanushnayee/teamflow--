"""Safe text sanitization for meeting minutes and collaboration records.

Strips arbitrary HTML tags, scripts, and control characters while preserving
clean structured plain text for safe React rendering.
"""
import html
import re

SCRIPT_STYLE_RE = re.compile(r"<(script|style)[^>]*>.*?</\1>", re.IGNORECASE | re.DOTALL)
HTML_TAG_RE = re.compile(r"<[^>]+>")
CTRL_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


def sanitize_rich_text(value: str, max_length: int = 20000) -> str:
    raw = str(value or "")
    cleaned = SCRIPT_STYLE_RE.sub("", raw)
    cleaned = HTML_TAG_RE.sub("", cleaned)
    cleaned = html.unescape(cleaned)
    cleaned = CTRL_RE.sub("", cleaned)
    cleaned = cleaned.replace("\r\n", "\n").replace("\r", "\n")
    return cleaned.strip()[:max_length]
