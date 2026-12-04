import pytest

from app import seed
from app.core.config import get_settings


def test_seed_refuses_non_local_database(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgresql+psycopg://u:p@db.example.com:5432/postgres")
    monkeypatch.delenv("STUDYMATE_ALLOW_SEED", raising=False)
    get_settings.cache_clear()
    with pytest.raises(SystemExit):
        seed.run()


def test_seed_refuses_production(monkeypatch):
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv("STUDYMATE_ALLOW_SEED", "1")
    get_settings.cache_clear()
    with pytest.raises(SystemExit):
        seed.run()
