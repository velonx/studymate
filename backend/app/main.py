import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1 import account, assistant, auth, dashboard, focus, generator, internal, learning, notifications, planners, portability, progress, routine, search, tasks, templates
from app.core.config import get_settings
from app.services.reminders import push_enabled, reminder_loop

settings = get_settings()
settings.check_production_safety()

# Interactive API docs are handy locally but needless attack surface in production.
docs = {} if not settings.is_production else {"docs_url": None, "redoc_url": None, "openapi_url": None}


def reminders_in_process() -> bool:
    """Serverless hosts have no process that stays alive, so an outside scheduler calls /internal/reminders/run instead."""
    return push_enabled() and settings.environment != "test" and not get_settings().is_serverless


@asynccontextmanager
async def lifespan(_: FastAPI):
    # One in-process loop sends task reminders. Run a single API worker (see DEPLOY.md).
    task = asyncio.create_task(reminder_loop()) if reminders_in_process() else None
    yield
    if task:
        task.cancel()


app = FastAPI(title=settings.app_name, version="0.1.0", lifespan=lifespan, **docs)

SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    # API responses are JSON, never pages: forbid everything a browser might do with them.
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
}


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    for name, value in SECURITY_HEADERS.items():
        response.headers.setdefault(name, value)
    if request.url.path.startswith("/api/") and request.url.path != "/api/v1/account/export":
        # Student data must not be kept by shared/proxy caches.
        response.headers.setdefault("Cache-Control", "no-store")
    if settings.is_production:
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    return response

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_origin],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Content-Type", "X-CSRF-Token"],
)

for module in (auth, account, dashboard, planners, tasks, generator, learning, progress, search, portability, routine, templates, notifications, assistant, focus, internal):
    app.include_router(module.router, prefix="/api/v1")


@app.get("/api/health")
def health():
    return {"status": "ok"}
