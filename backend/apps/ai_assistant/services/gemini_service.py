"""Reusable Google Gemini API client wrapper (server-side only)."""
import os
import time

from django.conf import settings


class GeminiServiceError(Exception):
    def __init__(self, message: str, status_code: int = 502, error_code: str = "GEMINI_ERROR"):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.error_code = error_code


def _estimate_cost(input_tokens: int, output_tokens: int) -> float:
    return round((input_tokens / 1_000_000) * 0.15 + (output_tokens / 1_000_000) * 0.60, 6)


def is_ai_enabled() -> bool:
    return bool(getattr(settings, "AI_ASSISTANT_ENABLED", True))


def get_configured_model() -> str:
    return (getattr(settings, "GEMINI_MODEL", "") or os.environ.get("GEMINI_MODEL", "") or "gemini-helium").strip()


def generate_text(
    prompt: str,
    *,
    system_instruction: str = "",
    response_schema: dict | None = None,
    max_retries: int = 2,
    client_override=None,
) -> dict:
    """Invoke Gemini via official google-genai SDK with safe retry for transient errors."""
    if not is_ai_enabled():
        raise GeminiServiceError("AI Assistant is disabled by configuration.", 503, "AI_DISABLED")

    api_key = getattr(settings, "GEMINI_API_KEY", "") or os.environ.get("GEMINI_API_KEY", "")
    if not api_key and client_override is None:
        raise GeminiServiceError(
            "GEMINI_API_KEY is not configured on the backend server.",
            503,
            "MISSING_API_KEY",
        )

    model = get_configured_model()
    max_chars = int(getattr(settings, "AI_MAX_INPUT_CHARS", 12000))
    safe_prompt = str(prompt or "")[:max_chars]

    client = client_override
    if client is None:
        try:
            from google import genai  # type: ignore
            client = genai.Client(api_key=api_key)
        except ImportError as exc:
            raise GeminiServiceError(
                "google-genai SDK is not installed on the backend environment.",
                503,
                "SDK_MISSING",
            ) from exc

    started = time.monotonic()
    last_exc = None
    for attempt in range(max_retries + 1):
        try:
            kwargs = {"model": model, "contents": safe_prompt}
            if system_instruction:
                config = {"system_instruction": system_instruction}
                if response_schema:
                    config["response_mime_type"] = "application/json"
                    config["response_schema"] = response_schema
                kwargs["config"] = config
            elif response_schema:
                kwargs["config"] = {
                    "response_mime_type": "application/json",
                    "response_schema": response_schema,
                }
            response = client.models.generate_content(**kwargs)
            text = getattr(response, "text", "") or ""
            usage = getattr(response, "usage_metadata", None)
            in_tok = int(getattr(usage, "prompt_token_count", 0) or max(1, len(safe_prompt) // 4))
            out_tok = int(getattr(usage, "candidates_token_count", 0) or max(1, len(text) // 4))
            return {
                "text": text,
                "model": model,
                "input_tokens": in_tok,
                "output_tokens": out_tok,
                "estimated_cost": _estimate_cost(in_tok, out_tok),
                "latency_ms": int((time.monotonic() - started) * 1000),
            }
        except Exception as exc:  # noqa: BLE001
            last_exc = exc
            msg = str(exc).lower()
            transient = any(tok in msg for tok in ("429", "503", "500", "timeout", "temporarily"))
            if attempt < max_retries and transient:
                time.sleep(0.5 * (2 ** attempt))
                continue
            break

    err_text = str(last_exc) if last_exc else "Unknown Gemini error."
    if "429" in err_text or "resource_exhausted" in err_text.lower():
        raise GeminiServiceError("Gemini API rate limit reached. Please retry shortly.", 429, "RATE_LIMITED")
    if "403" in err_text or "api_key" in err_text.lower():
        raise GeminiServiceError("Gemini API key was rejected or lacks permission.", 403, "API_KEY_INVALID")
    if "404" in err_text:
        raise GeminiServiceError(f"Configured Gemini model '{model}' was not found.", 404, "MODEL_NOT_FOUND")
    raise GeminiServiceError(f"Gemini request failed: {err_text[:240]}", 502, "GEMINI_UPSTREAM_ERROR")
