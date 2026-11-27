"""The Vercel setup files stay consistent with the rest of the project."""

import importlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CONFIG = json.loads((ROOT / "vercel.json").read_text())


def test_security_headers_match_the_nginx_ones():
    nginx = re.findall(r'add_header\s+(\S+)\s+"(.*)"\s+always;', (ROOT / "deploy" / "security-headers.conf").read_text())
    web = next(h for h in CONFIG["headers"] if h["source"] == "/((?!api/).*)")["headers"]
    assert [(h["key"], h["value"]) for h in web] == nginx, "regenerate vercel.json headers from deploy/security-headers.conf"


def test_api_routes_go_to_the_function_and_the_rest_to_the_web_app():
    rewrites = {r["source"]: r["destination"] for r in CONFIG["rewrites"]}
    assert rewrites["/api/:path*"] == "/api/index"
    spa = next(src for src, dest in rewrites.items() if dest == "/index.html")
    assert "api/" in spa and "assets/" in spa and ".well-known" in spa  # never serve index.html for these


def test_build_and_function_settings():
    assert CONFIG["outputDirectory"] == "frontend/dist" and "frontend" in CONFIG["buildCommand"]
    fn = CONFIG["functions"]["api/index.py"]
    assert fn["maxDuration"] <= 60, "Hobby plans without Fluid compute cap functions at 60 s"
    assert "backend/app" in fn["includeFiles"]  # the starter templates are data files the app reads at runtime
    assert (ROOT / "backend" / "app" / "templates_data").is_dir()


def test_python_version_is_supported_by_vercel_and_the_code():
    major, minor = map(int, (ROOT / ".python-version").read_text().strip().split(".")[:2])
    assert (major, minor) >= (3, 12) and (major, minor) <= (3, 14)  # Vercel offers 3.12, 3.13 and 3.14; the code needs 3.11+


def test_entry_point_exposes_the_fastapi_app():
    sys.path.insert(0, str(ROOT))
    try:
        entry = importlib.import_module("api.index")
    finally:
        sys.path.remove(str(ROOT))
    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    assert isinstance(entry.app, FastAPI)
    assert TestClient(entry.app).get("/api/health").json() == {"status": "ok"}  # served under /api, as Vercel forwards it
    assert "/api/v1/auth/login" in entry.app.openapi()["paths"]


def test_nothing_secret_is_in_the_example_env():
    text = (ROOT / ".env.vercel.example").read_text()
    for line in text.splitlines():
        if line.startswith(("SECRET_KEY=", "CRON_SECRET=", "AI_API_KEY=", "VAPID_PRIVATE_KEY=")):
            assert line.split("=", 1)[1] == "", line
    assert "nvapi-" not in text and "supabase.co" not in text.replace("pooler.supabase.com", "")


def test_vercel_ignore_keeps_secrets_out():
    ignored = (ROOT / ".vercelignore").read_text()
    for pattern in (".env", "*.db", "node_modules", ".venv"):
        assert pattern in ignored
