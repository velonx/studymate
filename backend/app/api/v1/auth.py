import hmac
from datetime import UTC, datetime

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import select

from app.api.deps import ACCESS_COOKIE, CSRF_COOKIE, REFRESH_COOKIE, CurrentUser, DbSession, csrf_protect
from app.core.config import get_settings
from app.core.rate_limit import account_limiter, auth_limiter
from app.core.security import burn_password_check, create_token, decode_token, hash_password, new_csrf_token, verify_password
from app.models import Profile, User, UserPreferences
from app.schemas.auth import GoogleIn, LoginIn, MeOut, RegisterIn
from app.services.users import to_me

router = APIRouter(prefix="/auth", tags=["auth"])


def _set_session(response: Response, user: User) -> None:
    s = get_settings()
    common = {"secure": s.cookie_secure, "samesite": "lax"}
    response.set_cookie(ACCESS_COOKIE, create_token(user.id, "access", user.session_version), httponly=True,
                        max_age=s.access_token_minutes * 60, path="/", **common)
    response.set_cookie(REFRESH_COOKIE, create_token(user.id, "refresh", user.session_version), httponly=True,
                        max_age=s.refresh_token_days * 86400, path="/api/v1/auth", **common)
    # Readable by the SPA so it can echo it back in X-CSRF-Token.
    response.set_cookie(CSRF_COOKIE, new_csrf_token(), httponly=False,
                        max_age=s.refresh_token_days * 86400, path="/", **common)


def _clear_session(response: Response) -> None:
    response.delete_cookie(ACCESS_COOKIE, path="/")
    response.delete_cookie(REFRESH_COOKIE, path="/api/v1/auth")
    response.delete_cookie(CSRF_COOKIE, path="/")


def _check_signup(accept_terms: bool, invite_code: str | None) -> None:
    if not accept_terms:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Please accept the terms to create an account")
    codes = get_settings().invite_codes()
    if codes:
        given = (invite_code or "").strip().lower()
        # Compare against every code in constant time so timing doesn't hint at valid codes.
        if not any(hmac.compare_digest(given, c) for c in codes):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "StudyMate is in private beta. Please enter a valid invite code.")


def _create_user(db: DbSession, email: str, full_name: str, **fields) -> User:
    user = User(email=email.lower(), terms_accepted_at=datetime.now(UTC), **fields)
    user.profile = Profile(full_name=full_name)
    user.preferences = UserPreferences()
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@router.post("/register", response_model=MeOut, status_code=201, dependencies=[Depends(auth_limiter)])
def register(body: RegisterIn, response: Response, db: DbSession):
    _check_signup(body.accept_terms, body.invite_code)
    if db.scalar(select(User).where(User.email == body.email.lower())):
        raise HTTPException(status.HTTP_409_CONFLICT, "An account with this email already exists")
    user = _create_user(db, body.email, body.full_name, password_hash=hash_password(body.password))
    _set_session(response, user)
    return to_me(user)


@router.post("/login", response_model=MeOut, dependencies=[Depends(auth_limiter)])
def login(body: LoginIn, response: Response, db: DbSession):
    account_limiter.hit(f"login:{body.email.lower()}")
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    if not user or not user.password_hash:
        burn_password_check(body.password)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Incorrect email or password")
    if not verify_password(body.password, user.password_hash) or not user.is_active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Incorrect email or password")
    _set_session(response, user)
    return to_me(user)


@router.post("/google", response_model=MeOut, dependencies=[Depends(auth_limiter)])
def google_login(body: GoogleIn, response: Response, db: DbSession):
    client_id = get_settings().google_client_id
    if not client_id:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Google sign-in is not configured")
    try:
        r = httpx.get("https://oauth2.googleapis.com/tokeninfo", params={"id_token": body.credential}, timeout=10)
        info = r.json() if r.status_code == 200 else {}
    except (httpx.HTTPError, ValueError):
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Couldn't reach Google. Please try again.") from None
    if info.get("aud") != client_id or info.get("email_verified") not in ("true", True):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Google sign-in failed")

    user = db.scalar(select(User).where(User.google_sub == info["sub"]))
    if not user:
        user = db.scalar(select(User).where(User.email == info["email"].lower()))
        if user:
            user.google_sub = info["sub"]
            if user.password_hash:
                # Sign-up doesn't verify email ownership, so whoever set this password may not own the address
                # (pre-hijacking). Google has verified it: keep the account, drop the password, end old sessions.
                user.password_hash = None
                user.session_version += 1
            db.commit()
        else:
            _check_signup(body.accept_terms, body.invite_code)
            user = _create_user(db, info["email"], info.get("name") or info["email"].split("@")[0],
                                auth_provider="google", google_sub=info["sub"])
            if info.get("picture"):
                user.profile.avatar_url = info["picture"]
                db.commit()
    _set_session(response, user)
    return to_me(user)


@router.post("/refresh", status_code=204, dependencies=[Depends(csrf_protect)])
def refresh(request: Request, response: Response, db: DbSession):
    token = request.cookies.get(REFRESH_COOKIE)
    decoded = decode_token(token, "refresh") if token else None
    user = db.get(User, decoded[0]) if decoded else None
    if not user or not user.is_active or decoded[1] != user.session_version:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Session expired")
    _set_session(response, user)


@router.post("/logout", status_code=204, dependencies=[Depends(csrf_protect)])
def logout(response: Response):
    _clear_session(response)


@router.post("/logout-all", status_code=204, dependencies=[Depends(csrf_protect)])
def logout_everywhere(user: CurrentUser, response: Response, db: DbSession):
    """Invalidate every session on every device, including stolen tokens."""
    user.session_version += 1
    db.commit()
    _clear_session(response)


@router.get("/me", response_model=MeOut)
def me(user: CurrentUser):
    return to_me(user)


@router.get("/config")
def auth_config():
    """Public: what the sign-up form needs to show. Never reveals the codes themselves."""
    s = get_settings()
    return {"invite_required": bool(s.invite_codes()), "google_enabled": bool(s.google_client_id)}
