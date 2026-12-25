"""Validation helpers for AI-generated JSON payloads and plain-text responses."""
import json
import re


def sanitize_ai_text(value: str, max_chars: int = 12000) -> str:
    cleaned = re.sub(r"<(script|style)[^>]*>[\s\S]*?</\1>", "", str(value or ""), flags=re.I)
    cleaned = re.sub(r"<[^>]+>", "", cleaned)
    return cleaned.strip()[:max_chars]


def parse_json_payload(raw_text: str, required_keys: list[str] | None = None) -> dict:
    text = str(raw_text or "").strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text, flags=re.I)
    try:
        parsed = json.loads(text)
    except json.JSONDecodeError as exc:
        raise ValueError("AI returned malformed JSON output.") from exc
    if not isinstance(parsed, dict):
        raise ValueError("AI JSON output must be an object.")
    for key in required_keys or []:
        if key not in parsed:
            raise ValueError(f"AI JSON output missing required field: {key}")
    return parsed
