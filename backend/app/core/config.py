import os
from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


# Development-only signing key; production refuses to start with it.
DEV_SECRET = "dev-only-insecure-secret-do-not-use-in-production"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    app_name: str = "StudyMate API"
    environment: Literal["development", "production", "test"] = "development"
    database_url: str = "sqlite:///./studymate.db"
    secret_key: str = DEV_SECRET
    access_token_minutes: int = 15
    refresh_token_days: int = 14
    frontend_origin: str = "http://localhost:5173"
    cookie_secure: bool = False
    google_client_id: str = ""
    # Any OpenAI-compatible chat-completions endpoint. Defaults to NVIDIA's free API
    # (build.nvidia.com); leave AI_API_KEY empty to use the built-in rule-based parser.
    ai_base_url: str = "https://integrate.api.nvidia.com/v1"
    ai_api_key: str = ""
    ai_model: str = "meta/llama-3.3-70b-instruct"
    ai_timeout_seconds: float = 60.0
    # Extra JSON fields merged into every request, for provider-specific switches, e.g.
    # AI_EXTRA_BODY={"chat_template_kwargs":{"enable_thinking":false}} turns off "thinking" on NVIDIA reasoning models (about 2x faster).
    ai_extra_body: dict = {}
    # Task reminders (Web Push). Generate keys with `python -m scripts.vapid_keys`; leave empty to disable server pushes.
    vapid_private_key: str = ""
    vapid_public_key: str = ""
    vapid_subject: str = "mailto:admin@example.com"
    # Serverless hosting (Vercel sets VERCEL=1 itself). Many short-lived copies of the API run at once, so:
    # no background reminder loop, no connection pool, and rate limits are kept in the database.
    serverless: bool = False
    rate_limit_store: Literal["memory", "db"] = "memory"
    # Lets an external scheduler call /api/v1/internal/reminders/run. Empty = that endpoint is off.
    cron_secret: str = ""
    # Beta: comma-separated invite codes. When set, new accounts need one of them.
    beta_invite_codes: str = ""

    @property
    def is_serverless(self) -> bool:
        return self.serverless or bool(os.getenv("VERCEL"))

    @property
    def is_production(self) -> bool:
        # Anything running on Vercel (including preview deployments) gets the strict checks: it is on the
        # public internet, and a forgotten ENVIRONMENT=production must not leave development defaults on.
        return self.environment == "production" or self.is_serverless

    def invite_codes(self) -> set[str]:
        return {c.strip().lower() for c in self.beta_invite_codes.split(",") if c.strip()}

    def check_production_safety(self) -> None:
        """Refuse to start a production server with development defaults."""
        if not self.is_production:
            return
        problems = []
        if self.secret_key == DEV_SECRET or len(self.secret_key) < 32:
            problems.append("SECRET_KEY must be set to a random value of at least 32 characters")
        if not self.cookie_secure:
            problems.append("COOKIE_SECURE must be true (cookies over HTTPS only)")
        if not self.frontend_origin.startswith("https://"):
            problems.append("FRONTEND_ORIGIN must be an https:// URL")
        if self.database_url.startswith("sqlite"):
            problems.append("DATABASE_URL should point at PostgreSQL in production")
        if self.cron_secret and len(self.cron_secret) < 24:
            problems.append("CRON_SECRET must be at least 24 characters (or empty to turn the reminder endpoint off)")
        if problems:
            raise RuntimeError("Unsafe production configuration:\n- " + "\n- ".join(problems))


@lru_cache
def get_settings() -> Settings:
    return Settings()
