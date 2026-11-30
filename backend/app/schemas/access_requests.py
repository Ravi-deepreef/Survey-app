"""Schemas for access requests (W01 form, W07 Requests tab)."""

import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.surveys import UTCDateTime

# Deliberately simple (no email-validator dependency): local@domain.tld, no whitespace.
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

AccessRequestStatus = Literal["pending", "approved", "rejected"]


class AccessRequestCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    email: str = Field(max_length=255)
    note: str | None = Field(default=None, max_length=2000)

    @field_validator("name")
    @classmethod
    def _strip_name(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Name is required")
        return v

    @field_validator("email")
    @classmethod
    def _check_email(cls, v: str) -> str:
        v = v.strip().lower()
        if not EMAIL_RE.match(v):
            raise ValueError("Enter a valid email address")
        return v

    @field_validator("note")
    @classmethod
    def _blank_note_is_none(cls, v: str | None) -> str | None:
        if v is None:
            return None
        return v.strip() or None


class AccessRequestUpdate(BaseModel):
    status: Literal["approved", "rejected"]


class AccessRequestOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: str
    note: str | None
    status: AccessRequestStatus
    created_at: UTCDateTime
