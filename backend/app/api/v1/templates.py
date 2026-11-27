"""Planner templates: starters shipped as files, and each student's own templates.

Students make templates from their own planners ("Save as template"), download them
as files to share, and import files from classmates. Applying any template creates a
new planner; nothing existing is changed.
"""

import uuid
from datetime import date, datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, ValidationError, model_validator
from sqlalchemy import func, select

from app.api.deps import CurrentUser, DbSession, csrf_protect
from app.models import PlannerTemplate
from app.schemas.templates import TemplateData
from app.services.planners import owned_planner
from app.services.templates import apply_template, snapshot_planner, starter_templates

router = APIRouter(tags=["templates"])
write = [Depends(csrf_protect)]
MAX_TEMPLATES = 50
MAX_IMPORT_BYTES = 2 * 1024 * 1024


class TemplateCard(BaseModel):
    id: str
    source: Literal["starter", "mine"]
    title: str
    description: str
    weeks: int
    subjects: list[str]
    topics: int
    tasks: int
    has_routine: bool
    created_at: datetime | None = None


class ApplyIn(BaseModel):
    start_date: date
    exam_date: date | None = None
    include_routine: bool = True

    @model_validator(mode="after")
    def _exam(self):
        if self.exam_date and self.exam_date < self.start_date:
            raise ValueError("Exam date must be after the start date")
        return self


class ApplyOut(BaseModel):
    planner_id: uuid.UUID
    routine_added: bool


class SaveIn(BaseModel):
    title: str = Field(min_length=1, max_length=160)
    description: str = Field(default="", max_length=2000)
    include_routine: bool = False


class RenameIn(BaseModel):
    title: str = Field(min_length=1, max_length=160)
    description: str = Field(default="", max_length=2000)


def _card(id_: str, source, data: TemplateData, created_at=None) -> TemplateCard:
    return TemplateCard(id=id_, source=source, title=data.title, description=data.description, created_at=created_at, **data.counts())


def _owned(db, user, template_id: uuid.UUID) -> PlannerTemplate:
    t = db.get(PlannerTemplate, template_id)
    if not t or t.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Template not found")
    return t


def _store(db, user, data: TemplateData) -> PlannerTemplate:
    count = db.scalar(select(func.count()).select_from(PlannerTemplate).where(PlannerTemplate.user_id == user.id)) or 0
    if count >= MAX_TEMPLATES:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, f"You can keep up to {MAX_TEMPLATES} templates. Delete one to add another.")
    t = PlannerTemplate(user_id=user.id, title=data.title, description=data.description, data=data.model_dump(mode="json"))
    db.add(t)
    db.commit()
    db.refresh(t)
    return t


@router.get("/planner-templates", response_model=list[TemplateCard])
def list_templates(user: CurrentUser, db: DbSession):
    mine = db.scalars(select(PlannerTemplate).where(PlannerTemplate.user_id == user.id).order_by(PlannerTemplate.created_at.desc())).all()
    return [_card(str(t.id), "mine", TemplateData.model_validate(t.data), t.created_at) for t in mine] + [
        _card(key, "starter", data) for key, data in starter_templates().items()
    ]


@router.post("/planner-templates/starter/{key}/apply", response_model=ApplyOut, status_code=201, dependencies=write)
def apply_starter(key: str, body: ApplyIn, user: CurrentUser, db: DbSession):
    data = starter_templates().get(key)
    if not data:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Template not found")
    planner, routine_added = apply_template(db, user, data, start=body.start_date, exam_date=body.exam_date, include_routine=body.include_routine)
    db.commit()
    return ApplyOut(planner_id=planner.id, routine_added=routine_added)


@router.post("/my-templates/{template_id}/apply", response_model=ApplyOut, status_code=201, dependencies=write)
def apply_mine(template_id: uuid.UUID, body: ApplyIn, user: CurrentUser, db: DbSession):
    data = TemplateData.model_validate(_owned(db, user, template_id).data)
    planner, routine_added = apply_template(db, user, data, start=body.start_date, exam_date=body.exam_date, include_routine=body.include_routine)
    db.commit()
    return ApplyOut(planner_id=planner.id, routine_added=routine_added)


@router.post("/planners/{planner_id}/save-as-template", response_model=TemplateCard, status_code=201, dependencies=write)
def save_as_template(planner_id: uuid.UUID, body: SaveIn, user: CurrentUser, db: DbSession):
    planner = owned_planner(db, user, planner_id)
    data = snapshot_planner(db, user, planner, title=body.title.strip(), description=body.description.strip(), include_routine=body.include_routine)
    t = _store(db, user, data)
    return _card(str(t.id), "mine", data, t.created_at)


@router.get("/my-templates/{template_id}")
def download_template(template_id: uuid.UUID, user: CurrentUser, db: DbSession):
    t = _owned(db, user, template_id)
    slug = "".join(c if c.isalnum() else "-" for c in t.title.lower()).strip("-")[:60] or "template"
    return JSONResponse(t.data, headers={"Content-Disposition": f'attachment; filename="{slug}.studymate-template.json"'})


@router.patch("/my-templates/{template_id}", response_model=TemplateCard, dependencies=write)
def rename_template(template_id: uuid.UUID, body: RenameIn, user: CurrentUser, db: DbSession):
    t = _owned(db, user, template_id)
    data = TemplateData.model_validate(t.data).model_copy(update={"title": body.title.strip(), "description": body.description.strip()})
    t.title, t.description, t.data = data.title, data.description, data.model_dump(mode="json")
    db.commit()
    return _card(str(t.id), "mine", data, t.created_at)


@router.delete("/my-templates/{template_id}", status_code=204, dependencies=write)
def delete_template(template_id: uuid.UUID, user: CurrentUser, db: DbSession):
    db.delete(_owned(db, user, template_id))
    db.commit()


@router.post("/my-templates/import", response_model=TemplateCard, status_code=201, dependencies=write)
async def import_template(request: Request, user: CurrentUser, db: DbSession):
    """Add a template from a file (e.g. one a classmate downloaded and shared)."""
    if int(request.headers.get("content-length") or 0) > MAX_IMPORT_BYTES:
        raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, "That file is larger than 2 MB.")
    raw = await request.body()
    if len(raw) > MAX_IMPORT_BYTES:
        raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, "That file is larger than 2 MB.")
    try:
        data = TemplateData.model_validate_json(raw)
    except ValidationError as e:
        first = e.errors()[0]
        detail = first["msg"].removeprefix("Value error, ") if first["type"] == "value_error" else "This isn't a StudyMate template file, or it has been changed."
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, detail) from None
    t = _store(db, user, data)
    return _card(str(t.id), "mine", data, t.created_at)
