"""Vercel entry point: serves the FastAPI app that lives in backend/ for every /api/* request.

Vercel looks for a top-level `app` (an ASGI application) in this file. vercel.json rewrites /api/* here,
and FastAPI sees the original path (/api/v1/...), so the routes are the same as everywhere else.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))

from app.main import app  # noqa: E402,F401
