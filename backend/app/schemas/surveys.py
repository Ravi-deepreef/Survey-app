"""Schemas for surveys, versions and questions (PROJECT_CONTEXT §9, docs/api-examples.json)."""

from datetime import UTC, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, PlainSerializer, field_validator


def _to_utc_z(dt: datetime) -> str:
    # SQLite drops tzinfo; every stored timestamp is UTC.
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


UTCDateTime = Annotated[datetime, PlainSerializer(_to_utc_z, return_type=str)]

SurveyStatus = Literal["draft", "active", "closed"]
QuestionType = Literal["single_choice", "multi_choice", "open_text"]


class Option(BaseModel):
    id: str = Field(min_length=1, max_length=64)
    label: str = Field(min_length=1)


class Condition(BaseModel):
    question_id: int
    operator: Literal["equals", "includes"]
    option_id: str


class QuestionIn(BaseModel):
    """``id``: an existing question id of this version, or a negative temp id (or null) for new ones."""

    id: int | None = None
    position: int | None = None  # ignored; list order is the position
    text: str = Field(min_length=1)
    type: QuestionType
    required: bool = True
    options: list[Option] = []  # >=1 for choice types, none for open_text
    condition: Condition | None = None
    help_text: str | None = None
    section: str | None = None
    correct_option_id: str | None = None


class QuestionsReplace(BaseModel):
    questions: list[QuestionIn]


class QuestionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    position: int
    text: str
    type: QuestionType
    required: bool
    options: list[Option]
    condition: Condition | None = None
    help_text: str | None = None
    section: str | None = None
    correct_option_id: str | None = None


class VersionBase(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    survey_id: int
    version_number: int
    version_name: str | None = None
    status: Literal["draft", "published"]
    published_at: UTCDateTime | None = None
    created_at: UTCDateTime


class VersionSummary(VersionBase):
    question_count: int
    response_count: int


class VersionOut(VersionBase):
    questions: list[QuestionOut]


class PublishRequest(BaseModel):
    version_name: str

    @field_validator("version_name")
    @classmethod
    def _not_blank(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("version_name is required")
        return v


class LatestVersion(BaseModel):
    id: int
    version_number: int
    version_name: str | None = None
    status: Literal["draft", "published"]


class SurveyListItem(BaseModel):
    id: int
    code: str
    title: str
    status: SurveyStatus
    latest_version: LatestVersion | None = None
    has_draft: bool
    response_count: int
    created_at: UTCDateTime


class SurveyOut(BaseModel):
    id: int
    code: str
    title: str
    description: str | None = None
    intro_script: str | None = None
    status: SurveyStatus
    created_at: UTCDateTime
    assigned_surveyor_ids: list[int]
    versions: list[VersionSummary]


class SurveyCreate(BaseModel):
    title: str = Field(min_length=1)
    description: str | None = None
    intro_script: str | None = None
    code: str | None = None


class SurveyUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1)
    description: str | None = None
    intro_script: str | None = None
    code: str | None = None
    status: SurveyStatus | None = None


class VersionTranslationOut(BaseModel):
    """Cached translation of a version's content, keyed ``title``, ``intro``, ``q<id>.text``,
    ``q<id>.opt.<option_id>``."""

    model_config = ConfigDict(from_attributes=True)

    version_id: int
    lang: str
    translations: dict[str, str] = Field(validation_alias="payload")
    created_at: UTCDateTime
