"""Check that the AI key in .env works, without starting the app.

    python -m scripts.check_ai

Makes one tiny request to the configured provider, then runs the real syllabus extraction on a
sample so you see what students will get. Only the first 5 characters of the key are shown.
"""

import sys

import httpx

from app.core.config import get_settings
from app.services.syllabus import extract_syllabus

s = get_settings()
print(f"Provider: {s.ai_base_url}\nModel:    {s.ai_model}")
if not s.ai_api_key:
    print("\nAI_API_KEY is empty in backend/.env, so StudyMate will use its rule-based parser.")
    sys.exit(1)
print(f"Key:      set ({len(s.ai_api_key)} characters, starts with {s.ai_api_key[:5]}…)")

try:
    r = httpx.post(
        f"{s.ai_base_url.rstrip('/')}/chat/completions",
        headers={"Authorization": f"Bearer {s.ai_api_key}"},
        json={"model": s.ai_model, "messages": [{"role": "user", "content": "Reply with the single word: ok"}], "max_tokens": 5},
        timeout=s.ai_timeout_seconds,
    )
except httpx.HTTPError as e:
    print(f"\nFAILED: couldn't reach the provider ({e.__class__.__name__}). Check your internet and AI_BASE_URL.")
    sys.exit(1)

hints = {
    401: "The key was rejected. Copy it again from build.nvidia.com (it starts with nvapi-) and check for extra spaces.",
    403: "The key isn't allowed to use this model. Pick another model on build.nvidia.com and set AI_MODEL.",
    404: "Model or URL not found. Check AI_MODEL and AI_BASE_URL.",
    429: "Rate limited by the provider. Wait a minute and retry.",
}
if r.status_code != 200:
    print(f"\nFAILED: HTTP {r.status_code}. {hints.get(r.status_code, r.text[:200])}")
    sys.exit(1)
print("\nKey works: the provider answered.")

sample = "Unit 1: Arrays and Strings - arrays, two pointers, string basics\nUnit 2: Recursion - base cases, backtracking"
result = extract_syllabus(sample, "DSA")
print(f"\nExtraction on a sample syllabus (parsed by: {result.source}):")
for c in result.chapters:
    print(f"  {c.title}: {', '.join(t.title for t in c.topics)}")
for w in result.warnings:
    print(f"  warning: {w}")
