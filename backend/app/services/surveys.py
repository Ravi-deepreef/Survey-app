"""Survey / version / question business rules (B3)."""

import re
import secrets
import string
from collections.abc import Callable
from datetime import UTC, datetime

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Question, Response, Survey, SurveyVersion
from app.schemas.surveys import (
    LatestVersion,
    QuestionIn,
    QuestionOut,
    SurveyCreate,
    SurveyListItem,
    SurveyOut,
    SurveyUpdate,
    VersionOut,
    VersionSummary,
)

CODE_ALPHABET = string.ascii_uppercase + string.digits
CODE_RE = re.compile(r"^[A-Z0-9-]{3,32}$")


def _err(code: int, detail: str) -> HTTPException:
    return HTTPException(status_code=code, detail=detail)


# --- codes -------------------------------------------------------------------


def normalize_code(code: str) -> str:
    return code.strip().upper()


def generate_survey_code(taken: Callable[[str], bool]) -> str:
    """Random ``SRV-XXXX`` (uppercase alnum) not already ``taken``."""
    while True:
        code = "SRV-" + "".join(secrets.choice(CODE_ALPHABET) for _ in range(4))
        if not taken(code):
            return code


def _code_taken(db: Session, code: str, exclude_id: int | None = None) -> bool:
    stmt = select(Survey.id).where(Survey.code == code)
    if exclude_id is not None:
        stmt = stmt.where(Survey.id != exclude_id)
    return db.scalar(stmt) is not None


def _checked_code(db: Session, raw: str, exclude_id: int | None = None) -> str:
    code = normalize_code(raw)
    if not CODE_RE.match(code):
        raise _err(422, "Survey code must be 3-32 letters, digits or dashes")
    if _code_taken(db, code, exclude_id):
        raise _err(409, "Survey code already exists")
    return code


# --- lookups -----------------------------------------------------------------


def get_survey_or_404(db: Session, survey_id: int) -> Survey:
    survey = db.get(Survey, survey_id)
    if survey is None:
        raise _err(404, "Survey not found")
    return survey


def get_version_or_404(db: Session, version_id: int) -> SurveyVersion:
    version = db.get(SurveyVersion, version_id)
    if version is None:
        raise _err(404, "Version not found")
    return version


def latest_published(survey: Survey) -> SurveyVersion | None:
    published = [v for v in survey.versions if v.status == "published"]
    return max(published, key=lambda v: v.version_number) if published else None


def _draft_of(survey: Survey) -> SurveyVersion | None:
    return next((v for v in survey.versions if v.status == "draft"), None)


def _response_counts(db: Session, version_ids: list[int]) -> dict[int, int]:
    if not version_ids:
        return {}
    rows = db.execute(
        select(Response.version_id, func.count(Response.id))
        .where(Response.version_id.in_(version_ids))
        .group_by(Response.version_id)
    )
    return dict(rows.all())


# --- serializers -------------------------------------------------------------


def version_out(version: SurveyVersion) -> VersionOut:
    return VersionOut.model_validate(
        {
            **{k: getattr(version, k) for k in VersionSummary.model_fields if hasattr(version, k)},
            "questions": [QuestionOut.model_validate(q) for q in version.questions],
        }
    )


def survey_out(db: Session, survey: Survey) -> SurveyOut:
    counts = _response_counts(db, [v.id for v in survey.versions])
    versions = [
        VersionSummary(
            id=v.id,
            survey_id=v.survey_id,
            version_number=v.version_number,
            version_name=v.version_name,
            status=v.status,
            published_at=v.published_at,
            created_at=v.created_at,
            question_count=len(v.questions),
            response_count=counts.get(v.id, 0),
        )
        for v in survey.versions
    ]
    return SurveyOut(
        id=survey.id,
        code=survey.code,
        title=survey.title,
        description=survey.description,
        intro_script=survey.intro_script,
        status=survey.status,
        created_at=survey.created_at,
        assigned_surveyor_ids=[u.id for u in survey.assigned_surveyors],
        versions=versions,
    )


def list_surveys(db: Session, status_filter: str | None) -> list[SurveyListItem]:
    stmt = select(Survey).order_by(Survey.id)
    if status_filter:
        stmt = stmt.where(Survey.status == status_filter)
    surveys = list(db.scalars(stmt))
    counts = _response_counts(db, [v.id for s in surveys for v in s.versions])
    items = []
    for s in surveys:
        latest = latest_published(s) or (s.versions[-1] if s.versions else None)
        items.append(
            SurveyListItem(
                id=s.id,
                code=s.code,
                title=s.title,
                status=s.status,
                latest_version=LatestVersion(
                    id=latest.id,
                    version_number=latest.version_number,
                    version_name=latest.version_name,
                    status=latest.status,
                )
                if latest
                else None,
                has_draft=_draft_of(s) is not None,
                response_count=sum(counts.get(v.id, 0) for v in s.versions),
                created_at=s.created_at,
            )
        )
    return items


# --- mutations ---------------------------------------------------------------


def create_survey(db: Session, body: SurveyCreate) -> Survey:
    if body.code:
        code = _checked_code(db, body.code)
    else:
        code = generate_survey_code(lambda c: _code_taken(db, c))
    survey = Survey(
        code=code,
        title=body.title.strip(),
        description=body.description,
        intro_script=body.intro_script,
        status="draft",
    )
    survey.versions.append(SurveyVersion(version_number=1, status="draft"))
    db.add(survey)
    db.commit()
    db.refresh(survey)
    return survey


def update_survey(db: Session, survey: Survey, body: SurveyUpdate) -> Survey:
    data = body.model_dump(exclude_unset=True)
    if data.get("code") is not None:
        survey.code = _checked_code(db, data["code"], exclude_id=survey.id)
    for field in ("title", "description", "intro_script"):
        if field in data and (data[field] is not None or field != "title"):
            setattr(survey, field, data[field])
    if data.get("status") is not None:
        if data["status"] == "active" and latest_published(survey) is None:
            raise _err(422, "Cannot activate a survey without a published version")
        survey.status = data["status"]
    db.commit()
    db.refresh(survey)
    return survey


def _copy_questions(source: list[Question], target: SurveyVersion) -> None:
    """Copy questions into ``target`` with new ids, remapping conditions."""
    id_map: dict[int, Question] = {}
    for q in source:
        new = Question(
            position=q.position,
            text=q.text,
            type=q.type,
            required=q.required,
            options=[dict(o) for o in q.options],
            help_text=q.help_text,
            section=q.section,
            correct_option_id=q.correct_option_id,
        )
        target.questions.append(new)
        id_map[q.id] = new
    return id_map


def clone_version(db: Session, survey: Survey) -> SurveyVersion:
    if _draft_of(survey) is not None:
        raise _err(409, "Survey already has a draft version")
    base = latest_published(survey)
    if base is None:
        raise _err(409, "No published version to clone")
    new_version = SurveyVersion(
        survey_id=survey.id,
        version_number=max(v.version_number for v in survey.versions) + 1,
        status="draft",
    )
    id_map = _copy_questions(base.questions, new_version)
    db.add(new_version)
    db.flush()
    for old in base.questions:
        if old.condition:
            parent = id_map[old.condition["question_id"]]
            id_map[old.id].condition = {**old.condition, "question_id": parent.id}
    db.commit()
    db.refresh(new_version)
    return new_version


def _require_draft(version: SurveyVersion) -> None:
    if version.status != "draft":
        raise _err(409, "Version is already published and cannot be changed")


def _validate_questions(version: SurveyVersion, items: list[QuestionIn]) -> None:
    existing = {q.id for q in version.questions}
    seen: dict[int, QuestionIn] = {}  # earlier questions by client id
    for idx, q in enumerate(items, start=1):
        label = f"Question {idx}"
        if q.id is not None:
            if q.id > 0 and q.id not in existing:
                raise _err(422, f"{label}: question {q.id} does not belong to this version")
            if q.id == 0:
                raise _err(422, f"{label}: id 0 is not allowed")
            if q.id in seen:
                raise _err(422, f"{label}: duplicate question id {q.id}")
        if q.type == "open_text" and q.options:
            raise _err(422, f"{label}: an open-ended question cannot have options")
        if q.type != "open_text" and not q.options:
            raise _err(422, f"{label}: add at least one option")
        option_ids = [o.id for o in q.options]
        if len(set(option_ids)) != len(option_ids):
            raise _err(422, f"{label}: option ids must be unique")
        if q.correct_option_id is not None and q.correct_option_id not in option_ids:
            raise _err(422, f"{label}: correct_option_id '{q.correct_option_id}' is not an option")
        if q.condition is not None:
            parent = seen.get(q.condition.question_id)
            if parent is None:
                raise _err(422, f"{label}: condition must reference an earlier question")
            if parent.type == "open_text":
                raise _err(422, f"{label}: an open-ended question cannot be a condition parent")
            if q.condition.option_id not in {o.id for o in parent.options}:
                raise _err(
                    422, f"{label}: condition option '{q.condition.option_id}' is not on the parent"
                )
            expected = "equals" if parent.type == "single_choice" else "includes"
            if q.condition.operator != expected:
                raise _err(422, f"{label}: use '{expected}' for a {parent.type} parent")
        if q.id is not None:
            seen[q.id] = q


def replace_questions(db: Session, version: SurveyVersion, items: list[QuestionIn]) -> SurveyVersion:
    _require_draft(version)
    _validate_questions(version, items)
    by_id = {q.id: q for q in version.questions}
    keep_ids = {q.id for q in items if q.id is not None and q.id > 0}
    for q in list(version.questions):
        if q.id not in keep_ids:
            version.questions.remove(q)
    db.flush()

    rows: list[tuple[QuestionIn, Question]] = []
    id_map: dict[int, int] = {}
    for pos, item in enumerate(items, start=1):
        row = by_id.get(item.id) if item.id and item.id > 0 else None
        if row is None:
            row = Question(version_id=version.id)
            version.questions.append(row)
        row.position = pos
        row.text = item.text.strip()
        row.type = item.type
        row.required = item.required
        row.options = [o.model_dump() for o in item.options]
        row.help_text = item.help_text
        row.section = item.section
        row.correct_option_id = item.correct_option_id
        row.condition = None
        rows.append((item, row))
    db.flush()
    for item, row in rows:
        if item.id is not None:
            id_map[item.id] = row.id
    for item, row in rows:
        if item.condition is not None:
            row.condition = {
                **item.condition.model_dump(),
                "question_id": id_map[item.condition.question_id],
            }
    db.commit()
    db.refresh(version)
    return version


def publish_version(db: Session, version: SurveyVersion, version_name: str) -> SurveyVersion:
    if version.status != "draft":
        raise _err(409, "Version is already published")
    if not version.questions:
        raise _err(422, "Cannot publish a version without questions")
    version.status = "published"
    version.version_name = version_name
    version.published_at = datetime.now(UTC)
    db.commit()
    db.refresh(version)
    return version
