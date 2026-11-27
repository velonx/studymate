import httpx
import pytest

from app.core.config import get_settings
from app.services import ai_client


@pytest.fixture
def configured(monkeypatch):
    monkeypatch.setenv("AI_API_KEY", "nvapi-test")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def test_chat_json_sends_openai_style_request_and_reads_fenced_json(configured, monkeypatch):
    seen = {}

    def fake_post(url, headers, json, timeout):
        seen.update(url=url, auth=headers["Authorization"], model=json["model"], roles=[m["role"] for m in json["messages"]])
        reply = 'Here you go:\n```json\n{"chapters": [{"title": null, "topics": []}]}\n```'
        return httpx.Response(200, json={"choices": [{"message": {"content": reply}}]}, request=httpx.Request("POST", url))

    monkeypatch.setattr(ai_client.httpx, "post", fake_post)
    assert ai_client.chat_json("sys", "user") == {"chapters": [{"title": None, "topics": []}]}
    assert seen == {
        "url": "https://integrate.api.nvidia.com/v1/chat/completions",
        "auth": "Bearer nvapi-test",
        "model": "meta/llama-3.3-70b-instruct",
        "roles": ["system", "user"],
    }


def test_extra_body_is_merged_into_the_request(configured, monkeypatch):
    monkeypatch.setenv("AI_EXTRA_BODY", '{"chat_template_kwargs": {"enable_thinking": false}}')
    get_settings.cache_clear()
    sent = {}

    def fake_post(url, headers, json, timeout):
        sent.update(json)
        return httpx.Response(200, json={"choices": [{"message": {"content": "{}"}}]}, request=httpx.Request("POST", url))

    monkeypatch.setattr(ai_client.httpx, "post", fake_post)
    ai_client.chat_json("sys", "user")
    assert sent["chat_template_kwargs"] == {"enable_thinking": False} and sent["model"] == "meta/llama-3.3-70b-instruct"


def test_chat_json_errors_become_ai_unavailable(configured, monkeypatch):
    monkeypatch.setattr(ai_client.httpx, "post", lambda *a, **k: httpx.Response(401, request=httpx.Request("POST", "http://x")))
    with pytest.raises(ai_client.AIUnavailable):
        ai_client.chat_json("sys", "user")


def test_ai_disabled_without_key():
    assert ai_client.ai_enabled() is False
