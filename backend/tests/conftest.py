import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.v1.auth import auth_limiter
from app.core.rate_limit import account_limiter
from app.api.v1.generator import ai_limiter
from app.core.config import get_settings
from app.core.db import Base, get_db
from app.main import app

engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
TestSession = sessionmaker(bind=engine, expire_on_commit=False)


@pytest.fixture(autouse=True)
def fresh_db():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    auth_limiter._hits.clear()
    account_limiter._hits.clear()
    ai_limiter._hits.clear()
    yield


@pytest.fixture(autouse=True)
def no_real_ai(monkeypatch):
    # Tests never call a real AI provider, and never depend on a developer's .env AI settings.
    monkeypatch.setenv("AI_API_KEY", "")
    monkeypatch.setenv("AI_MODEL", "meta/llama-3.3-70b-instruct")
    monkeypatch.setenv("AI_BASE_URL", "https://integrate.api.nvidia.com/v1")
    monkeypatch.setenv("AI_EXTRA_BODY", "{}")
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def _override():
    db = TestSession()
    try:
        yield db
    finally:
        db.close()



def register(client: TestClient, email="asha@example.com"):
    r = client.post("/api/v1/auth/register", json={"full_name": "Asha", "email": email, "password": "longpassword", "accept_terms": True})
    assert r.status_code == 201, r.text
    return r.json()


def csrf(client: TestClient) -> dict:
    return {"X-CSRF-Token": client.cookies.get("sm_csrf")}


@pytest.fixture
def client():
    app.dependency_overrides[get_db] = _override
    return TestClient(app)



def vapid_pair() -> tuple[str, str]:
    """A fresh VAPID key pair for tests, so no key is ever written into the repository."""
    import base64

    from cryptography.hazmat.primitives import serialization
    from py_vapid import Vapid01

    v = Vapid01()
    v.generate_keys()
    b64 = lambda raw: base64.urlsafe_b64encode(raw).rstrip(b"=").decode()
    private = v.private_key.private_numbers().private_value.to_bytes(32, "big")
    public = v.public_key.public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    return b64(private), b64(public)
