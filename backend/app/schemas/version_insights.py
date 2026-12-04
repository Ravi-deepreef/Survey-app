"""X6 publish diff + asked-% hints (docs/api-examples.json "GET /api/versions/{id}/diff").

``fields``, ``removed_options``, ``question_id``, ``summary.options_removed`` and
``hints`` extend the documented example additively.
"""

from typing import Literal

from pydantic import BaseModel

from app.schemas.surveys import Option


class BaseVersionRef(BaseModel):
    id: int
    version_name: str | None


class DiffSummary(BaseModel):
    added: int
    edited: int
    removed: int
    options_added: int
    options_removed: int


class QuestionChange(BaseModel):
    position: int
    change: Literal["added", "edited", "removed", "options_added"]
    question_id: int | None  # draft question id; None when removed
    question_text: str
    fields: list[str]  # edited fields: text|type|required|condition|section|correct_option_id|options
    added_options: list[Option]
    removed_options: list[Option]


class AskedHint(BaseModel):
    position: int
    question_id: int  # draft question at this position
    asked_pct: float
    n_asked: int
    n_total: int


class VersionDiffOut(BaseModel):
    draft_version_id: int
    base_version: BaseVersionRef | None
    summary: DiffSummary
    changes: list[QuestionChange]
    hints: list[AskedHint]
