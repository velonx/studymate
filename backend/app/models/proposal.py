import uuid

from sqlalchemy import JSON, ForeignKey, String, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.models.mixins import IdMixin, TimestampMixin

PROPOSAL_STATUSES = ("pending", "approved", "discarded")


class PlanProposal(IdMixin, TimestampMixin, Base):
    """A generated plan awaiting the student's review. Nothing reaches their planners until approval."""

    __tablename__ = "plan_proposals"

    user_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id", ondelete="CASCADE"), index=True)
    status: Mapped[str] = mapped_column(String(12), default="pending")
    request: Mapped[dict] = mapped_column(JSON)
    result: Mapped[dict] = mapped_column(JSON)
    planner_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("planners.id", ondelete="SET NULL"))
