from typing import Annotated

from fastapi import Cookie, Depends, Header, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.security import decode_token
from app.models import User

ACCESS_COOKIE = "sm_access"
REFRESH_COOKIE = "sm_refresh"
CSRF_COOKIE = "sm_csrf"

DbSession = Annotated[Session, Depends(get_db)]


def csrf_protect(
    request: Request,
    csrf_cookie: Annotated[str | None, Cookie(alias=CSRF_COOKIE)] = None,
    csrf_header: Annotated[str | None, Header(alias="X-CSRF-Token")] = None,
) -> None:
    """Double-submit check for cookie-authenticated state changes."""
    if request.method in ("GET", "HEAD", "OPTIONS"):
        return
    if not csrf_cookie or csrf_cookie != csrf_header:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "CSRF check failed")


def get_current_user(
    db: DbSession,
    access: Annotated[str | None, Cookie(alias=ACCESS_COOKIE)] = None,
) -> User:
    decoded = decode_token(access, "access") if access else None
    user = db.get(User, decoded[0]) if decoded else None
    if not user or not user.is_active or decoded[1] != user.session_version:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated")
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]
