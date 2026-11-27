"""AI Study Assistant chat. Read-only: it answers, it never changes a student's data."""

import uuid
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, field_validator

from app.api.deps import CurrentUser, DbSession, csrf_protect
from app.core.rate_limit import RateLimiter
from app.services.ai_client import AIUnavailable, ai_enabled, chat_text
from app.services.assistant import build_context, system_prompt
from app.services.planners import owned_planner

router = APIRouter(prefix="/assistant", tags=["assistant"])

MAX_MESSAGES = 20
MAX_MESSAGE_CHARS = 4000
MAX_TOTAL_CHARS = 20_000
# Each reply costs the operator money and time; limit per student, not per address.
limiter = RateLimiter(limit=40, window_seconds=3600)


def per_user_limit(user: CurrentUser) -> None:
    limiter.hit(f"assistant:{user.id}")


class Message(BaseModel):
    role: Literal["user", "assistant"]  # students can't inject "system" messages
    content: str = Field(min_length=1, max_length=MAX_MESSAGE_CHARS)

    @field_validator("content")
    @classmethod
    def _not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Message is empty")
        return v


class ChatIn(BaseModel):
    messages: list[Message] = Field(min_length=1, max_length=MAX_MESSAGES)
    planner_id: uuid.UUID | None = None  # limit what the assistant knows to one planner


class ChatOut(BaseModel):
    reply: str


class AssistantStatus(BaseModel):
    enabled: bool


@router.get("/status", response_model=AssistantStatus)
def assistant_status(user: CurrentUser):
    return AssistantStatus(enabled=ai_enabled())


@router.post("/chat", response_model=ChatOut, dependencies=[Depends(csrf_protect), Depends(per_user_limit)])
def chat(body: ChatIn, user: CurrentUser, db: DbSession):
    if not ai_enabled():
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "The study assistant isn't switched on for this server yet.")
    if body.messages[-1].role != "user":
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "The last message must be yours.")
    if sum(len(m.content) for m in body.messages) > MAX_TOTAL_CHARS:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "This conversation is too long. Start a new chat.")
    if body.planner_id:
        owned_planner(db, user, body.planner_id)  # 404 for anyone else's planner

    system = system_prompt(build_context(db, user, body.planner_id))
    try:
        reply = chat_text(system, [m.model_dump() for m in body.messages])
    except AIUnavailable:
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "The assistant couldn't answer just now. Please try again in a moment.") from None
    return ChatOut(reply=reply)
