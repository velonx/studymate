"""Minimal client for an OpenAI-compatible chat-completions API (NVIDIA by default).

Server-side only: the key comes from settings and never reaches the browser.
"""

import json
import re

import httpx

from app.core.config import get_settings


class AIUnavailable(Exception):
    """AI is not configured or the provider failed; callers fall back to rules."""


def ai_enabled() -> bool:
    return bool(get_settings().ai_api_key)


def _extract_json(text: str) -> dict:
    # Many free models wrap JSON in prose or ```json fences; take the outermost object.
    match = re.search(r"\{.*\}", text, re.DOTALL)
    if not match:
        raise AIUnavailable("The AI reply contained no JSON")
    try:
        return json.loads(match.group(0))
    except json.JSONDecodeError as e:
        raise AIUnavailable("The AI reply was not valid JSON") from e


def _complete(messages: list[dict], max_tokens: int, temperature: float) -> str:
    s = get_settings()
    if not s.ai_api_key:
        raise AIUnavailable("AI_API_KEY is not set")
    try:
        r = httpx.post(
            f"{s.ai_base_url.rstrip('/')}/chat/completions",
            headers={"Authorization": f"Bearer {s.ai_api_key}", "Accept": "application/json"},
            json={
                "model": s.ai_model,
                "messages": messages,
                "temperature": temperature,
                "max_tokens": max_tokens,
                **s.ai_extra_body,
            },
            timeout=s.ai_timeout_seconds,
        )
        r.raise_for_status()
        return r.json()["choices"][0]["message"]["content"] or ""
    except (httpx.HTTPError, KeyError, IndexError, ValueError) as e:
        raise AIUnavailable(f"AI provider error: {e.__class__.__name__}") from e


def chat_json(system: str, user: str, max_tokens: int = 4000) -> dict:
    content = _complete([{"role": "system", "content": system}, {"role": "user", "content": user}], max_tokens, 0.1)
    return _extract_json(content)


def chat_text(system: str, history: list[dict], max_tokens: int = 1200) -> str:
    """A conversational reply (plain text). `history` is [{"role": "user"|"assistant", "content": str}, ...]."""
    reply = _complete([{"role": "system", "content": system}, *history], max_tokens, 0.5).strip()
    if not reply:
        raise AIUnavailable("The AI reply was empty")
    return reply
