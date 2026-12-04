"""Linking Google to an existing password account must remove the password (pre-hijack defence)."""
from unittest.mock import patch

from sqlalchemy import select

from app.core.config import get_settings
from app.models import User
from tests.conftest import TestSession, register


class _Google:
    status_code = 200

    def json(self):
        return {"aud": "cid", "email_verified": "true", "sub": "g-123", "email": "victim@example.com", "name": "Victim"}


def test_google_link_drops_password_and_ends_sessions(client, monkeypatch):
    monkeypatch.setenv("GOOGLE_CLIENT_ID", "cid")
    get_settings.cache_clear()
    register(client, "victim@example.com")  # password: longpassword (the "attacker" chose it)
    attacker_session = client.cookies.get("sm_access")

    with patch("app.api.v1.auth.httpx.get", return_value=_Google()):
        r = client.post("/api/v1/auth/google", json={"credential": "x" * 20})
    assert r.status_code == 200

    with TestSession() as db:
        user = db.scalar(select(User).where(User.email == "victim@example.com"))
        assert user.google_sub == "g-123" and user.password_hash is None

    client.cookies.clear()
    assert client.post("/api/v1/auth/login", json={"email": "victim@example.com", "password": "longpassword"}).status_code == 401
    client.cookies.set("sm_access", attacker_session)
    assert client.get("/api/v1/auth/me").status_code == 401
