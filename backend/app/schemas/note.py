import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.patch import reject_null


class NoteBase(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    content: str | None = None
    trip_id: uuid.UUID | None = None


class NoteCreate(NoteBase):
    pass


class NoteUpdate(BaseModel):
    _no_null = reject_null("title")

    title: str | None = Field(default=None, min_length=1, max_length=200)
    content: str | None = None
    trip_id: uuid.UUID | None = None


class NoteRead(NoteBase):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    created_at: datetime
    updated_at: datetime


class NoteList(BaseModel):
    items: list[NoteRead]
    total: int
    page: int
    page_size: int
