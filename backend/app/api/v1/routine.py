"""The student's daily routine: time blocks for weekdays, Saturday and Sunday."""

import uuid
from datetime import time
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy import case, func, select

from app.api.deps import CurrentUser, DbSession, csrf_protect
from app.models import RoutineBlock
from app.templates_data.routine import OFFICE_DAY_ROUTINE

router = APIRouter(tags=["routine"])
write = [Depends(csrf_protect)]
DayType = Literal["weekday", "saturday", "sunday"]
MAX_BLOCKS = 60
DAY_ORDER = case({"weekday": 0, "saturday": 1, "sunday": 2}, value=RoutineBlock.day_type, else_=3)


class BlockIn(BaseModel):
    day_type: DayType = "weekday"
    start_time: time | None = None
    end_time: time | None = None
    title: str = Field(min_length=1, max_length=120)
    details: str = Field(default="", max_length=1000)

    @model_validator(mode="after")
    def _times(self):
        if self.start_time and self.end_time and self.end_time <= self.start_time:
            raise ValueError("The block must end after it starts")
        return self


class BlockUpdate(BaseModel):
    day_type: DayType | None = None
    start_time: time | None = None
    end_time: time | None = None
    title: str | None = Field(default=None, min_length=1, max_length=120)
    details: str | None = Field(default=None, max_length=1000)


class BlockOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    day_type: str
    start_time: time | None
    end_time: time | None
    title: str
    details: str
    order_index: int


def _blocks(db, user) -> list[RoutineBlock]:
    # Timed blocks in time order; untimed ones (e.g. weekend "90 minutes") in the order added.
    return list(db.scalars(
        select(RoutineBlock).where(RoutineBlock.user_id == user.id)
        .order_by(DAY_ORDER, RoutineBlock.start_time.is_(None), RoutineBlock.start_time, RoutineBlock.order_index)
    ))


def _owned(db, user, block_id: uuid.UUID) -> RoutineBlock:
    block = db.get(RoutineBlock, block_id)
    if not block or block.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Routine block not found")
    return block


@router.get("/routine", response_model=list[BlockOut])
def get_routine(user: CurrentUser, db: DbSession):
    return _blocks(db, user)


@router.post("/routine", response_model=BlockOut, status_code=201, dependencies=write)
def add_block(body: BlockIn, user: CurrentUser, db: DbSession):
    count = db.scalar(select(func.count()).select_from(RoutineBlock).where(RoutineBlock.user_id == user.id)) or 0
    if count >= MAX_BLOCKS:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, f"A routine can have at most {MAX_BLOCKS} blocks")
    block = RoutineBlock(user_id=user.id, order_index=count, **body.model_dump())
    db.add(block)
    db.commit()
    db.refresh(block)
    return block


@router.patch("/routine/{block_id}", response_model=BlockOut, dependencies=write)
def update_block(block_id: uuid.UUID, body: BlockUpdate, user: CurrentUser, db: DbSession):
    block = _owned(db, user, block_id)
    changes = body.model_dump(exclude_unset=True)
    merged = {f: getattr(block, f) for f in BlockIn.model_fields} | {k: v for k, v in changes.items() if v is not None or k in ("start_time", "end_time")}
    try:
        BlockIn.model_validate(merged)
    except ValueError as e:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "The block must end after it starts") from e
    for field, value in merged.items():
        setattr(block, field, value)
    db.commit()
    db.refresh(block)
    return block


@router.delete("/routine/{block_id}", status_code=204, dependencies=write)
def delete_block(block_id: uuid.UUID, user: CurrentUser, db: DbSession):
    db.delete(_owned(db, user, block_id))
    db.commit()


@router.post("/routine/template", response_model=list[BlockOut], dependencies=write)
def apply_office_template(user: CurrentUser, db: DbSession):
    """Fill an empty routine with the office-day template. Never touches an existing routine."""
    if _blocks(db, user):
        raise HTTPException(status.HTTP_409_CONFLICT, "You already have a routine. Delete its blocks first to start from the template.")
    for i, b in enumerate(OFFICE_DAY_ROUTINE):
        db.add(RoutineBlock(user_id=user.id, order_index=i, **b))
    db.commit()
    return _blocks(db, user)
