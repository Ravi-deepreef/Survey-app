"""Schemas for mobile endpoints, responses and answers (B4)."""

from typing import Any, Literal

from pydantic import BaseModel, Field

from app.schemas.surveys import QuestionOut, UTCDateTime

AnswerSource = Literal["manual", "ai", "ai_confirmed"]


class MobileSurveyItem(BaseModel):
    id: int
    code: str
    title: str
    version_id: int
    version_name: str | None = None
    question_count: int


class MobileSurveyInfo(BaseModel):
    id: int
    code: str
    title: str
    description: str | None = None
    intro_script: str | None = None


class MobileVersionInfo(BaseModel):
    id: int
    version_number: int
    version_name: str | None = None
    published_at: UTCDateTime | None = None


class MobileSurveyDetail(BaseModel):
    """``lang``: language of the returned text (``en``|``hi``). If a Hindi translation
    failed, content is English, ``lang`` is ``en`` and ``translation_error`` says why."""

    survey: MobileSurveyInfo
    version: MobileVersionInfo
    questions: list[QuestionOut]
    lang: str = "en"
    translation_error: str | None = None


class TodayStats(BaseModel):
    responses_today: int


class ResponseCreate(BaseModel):
    version_id: int
    respondent_name: str = Field(min_length=1, max_length=255)
    respondent_mobile: str
    consent: bool


class AnswerUpsert(BaseModel):
    """``value``: ``{"option_id"}`` (single) / ``{"option_ids": [...]}`` (multi); null deletes."""

    value: dict[str, Any] | None
    source: AnswerSource = "manual"
    transcript: str | None = None
    confidence: float | None = Field(default=None, ge=0, le=1)
    attempts: int = Field(default=0, ge=0)


class AnswerOut(BaseModel):
    question_id: int
    value: dict[str, Any] | None
    source: AnswerSource
    transcript: str | None = None
    confidence: float | None = None
    attempts: int
    updated_at: UTCDateTime


class SurveyorRef(BaseModel):
    id: int
    name: str


class ResponseOut(BaseModel):
    id: int
    public_id: str
    survey_id: int
    version_id: int
    version_name: str | None = None
    surveyor: SurveyorRef
    respondent_name: str
    respondent_mobile: str | None = None
    consent: bool
    status: Literal["in_progress", "submitted"]
    ai_mode_used: bool
    started_at: UTCDateTime
    submitted_at: UTCDateTime | None = None
    answers: list[AnswerOut]


class SubmitOut(BaseModel):
    id: int
    public_id: str
    status: Literal["in_progress", "submitted"]
    ai_mode_used: bool
    started_at: UTCDateTime
    submitted_at: UTCDateTime | None = None
    duration_seconds: int | None = None
    answers_count: int
