"""Schemas for surveyor management (W07, docs/api-examples.json "/api/users")."""

import re
import unicodedata

from pydantic import BaseModel, Field, field_validator

from app.schemas.surveys import UTCDateTime

# Lowercase English letters, digits, . _ - and Hindi (Devanagari block U+0900-U+097F).
USERNAME_RE = re.compile(r"^[a-z0-9._ऀ-ॿ-]{1,64}$")


def canonical_username(v: str) -> str:
    """Trimmed and Unicode-NFC, so a Hindi name typed on any keyboard matches the stored one."""
    return unicodedata.normalize("NFC", v.strip())


class UserCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    username: str
    password: str = Field(min_length=8, max_length=128)
    region: str | None = Field(default=None, max_length=255)
    survey_ids: list[int] = Field(default_factory=list)
    must_change_password: bool = True

    @field_validator("name")
    @classmethod
    def _strip_name(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Name is required")
        return v

    @field_validator("username")
    @classmethod
    def _check_username(cls, v: str) -> str:
        v = canonical_username(v).lower()
        if not USERNAME_RE.match(v):
            raise ValueError(
                "Username must be 1-64 lowercase English or Hindi letters, digits, dots, "
                "dashes or underscores"
            )
        return v


class UserOut(BaseModel):
    id: int
    name: str
    username: str
    role: str
    must_change_password: bool
    region: str | None
    response_count: int
    last_active_at: UTCDateTime | None
    survey_ids: list[int]
    created_at: UTCDateTime


class AssignmentsUpdate(BaseModel):
    survey_ids: list[int]


class AssignmentsOut(BaseModel):
    user_id: int
    survey_ids: list[int]


class PasswordResetOut(BaseModel):
    user_id: int
    temporary_password: str
    must_change_password: bool
