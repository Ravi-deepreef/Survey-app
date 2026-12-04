"""Mobile survey loading, responses, answers and submit (B4)."""

import re
from datetime import UTC, datetime, time
from typing import Any

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Answer, Question, Response, Survey, SurveyVersion, User
from app.schemas.responses import (
    AnswerOut,
    AnswerUpsert,
    MobileSurveyDetail,
    MobileSurveyInfo,
    MobileSurveyItem,
    MobileVersionInfo,
    ResponseCreate,
    ResponseOut,
    SubmitOut,
    SurveyorRef,
)
from app.schemas.surveys import QuestionOut
from app.services import translation
from app.services.surveys import latest_published
from app.services.visibility import visible_question_ids

MOBILE_RE = re.compile(r"^[6-9]\d{9}$")
AI_SOURCES = {"ai", "ai_confirmed"}


def _err(code: int, detail: str) -> HTTPException:
    return HTTPException(status_code=code, detail=detail)


def _utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=UTC) if dt.tzinfo is None else dt.astimezone(UTC)


# --- mobile ------------------------------------------------------------------


def _fillable(survey: Survey) -> SurveyVersion | None:
    """Latest published version if the survey is active, else None."""
    return latest_published(survey) if survey.status == "active" else None


def _translate(
    db: Session | None, version: SurveyVersion, lang: str, gemini: Any
) -> tuple[dict[str, str] | None, str | None]:
    """(payload, error). English or any failure -> no payload (English content)."""
    if lang == "en" or db is None:
        return None, None
    try:
        return translation.get_translated_version(db, version, lang, gemini), None
    except translation.TranslationError as exc:
        return None, str(exc) or "Translation failed"


def mobile_surveys(
    user: User, db: Session | None = None, lang: str = "en", gemini: Any = None
) -> list[MobileSurveyItem]:
    """``lang="hi"``: titles from the per-version translation cache (failures stay English)."""
    lang = translation.normalize_lang(lang)
    items = []
    for s in user.assigned_surveys:
        v = _fillable(s)
        if v is not None:
            payload, _err = _translate(db, v, lang, gemini)
            items.append(
                MobileSurveyItem(
                    id=s.id,
                    code=s.code,
                    title=translation.localize(s.title, payload, "title"),
                    version_id=v.id,
                    version_name=v.version_name,
                    question_count=len(v.questions),
                )
            )
    return items


def _localized_question(q: Question, payload: dict[str, str] | None) -> QuestionOut:
    out = QuestionOut.model_validate(q)
    if not payload:
        return out
    return out.model_copy(
        update={
            "text": translation.localize(q.text, payload, f"q{q.id}.text"),
            "options": [
                o.model_copy(
                    update={"label": translation.localize(o.label, payload, f"q{q.id}.opt.{o.id}")}
                )
                for o in out.options
            ],
        }
    )


def mobile_survey_by_code(
    user: User, code: str, db: Session | None = None, lang: str = "en", gemini: Any = None
) -> MobileSurveyDetail:
    """``lang="hi"``: title/intro/question text/option labels in Hindi (ids unchanged).
    Translation failure -> English with ``lang="en"`` + ``translation_error`` (never 5xx)."""
    code = code.strip().upper()
    survey = next((s for s in user.assigned_surveys if s.code.upper() == code), None)
    version = _fillable(survey) if survey else None
    if survey is None or version is None:
        raise _err(404, "Survey not found")
    lang = translation.normalize_lang(lang)
    payload, error = _translate(db, version, lang, gemini)
    return MobileSurveyDetail(
        lang=lang if payload is not None else "en",
        translation_error=error,
        survey=MobileSurveyInfo(
            id=survey.id,
            code=survey.code,
            title=translation.localize(survey.title, payload, "title"),
            description=survey.description,
            intro_script=translation.localize(survey.intro_script, payload, "intro"),
        ),
        version=MobileVersionInfo(
            id=version.id,
            version_number=version.version_number,
            version_name=version.version_name,
            published_at=version.published_at,
        ),
        questions=[_localized_question(q, payload) for q in version.questions],
    )


def responses_today(db: Session, user: User) -> int:
    start = datetime.combine(datetime.now(UTC).date(), time.min, tzinfo=UTC)
    return db.scalar(
        select(func.count(Response.id)).where(
            Response.surveyor_id == user.id,
            Response.status == "submitted",
            Response.submitted_at >= start,
        )
    )


# --- responses ---------------------------------------------------------------


def answer_out(a: Answer) -> AnswerOut:
    return AnswerOut(
        question_id=a.question_id,
        value=a.value,
        source=a.source,
        transcript=a.transcript,
        confidence=a.confidence,
        attempts=a.attempts,
        updated_at=a.updated_at,
    )


def response_out(r: Response) -> ResponseOut:
    return ResponseOut(
        id=r.id,
        public_id=r.public_id,
        survey_id=r.version.survey_id,
        version_id=r.version_id,
        version_name=r.version.version_name,
        surveyor=SurveyorRef(id=r.surveyor.id, name=r.surveyor.name),
        respondent_name=r.respondent_name,
        respondent_mobile=r.respondent_mobile,
        consent=r.consent,
        status=r.status,
        ai_mode_used=r.ai_mode_used,
        started_at=r.started_at,
        submitted_at=r.submitted_at,
        answers=[answer_out(a) for a in sorted(r.answers, key=lambda a: a.question.position)],
    )


def create_response(db: Session, user: User, body: ResponseCreate) -> Response:
    if not MOBILE_RE.match(body.respondent_mobile.strip()):
        raise _err(422, "respondent_mobile must be a valid 10-digit Indian mobile number")
    if not body.consent:
        raise _err(422, "consent is required")
    version = db.get(SurveyVersion, body.version_id)
    if version is None:
        raise _err(404, "Version not found")
    if version.status != "published":
        raise _err(409, "Version is not published")
    if version.survey not in user.assigned_surveys:
        raise _err(403, "Survey not assigned to you")
    if version.survey.status != "active":
        raise _err(409, "Survey is not active")
    r = Response(
        version_id=version.id,
        surveyor_id=user.id,
        respondent_name=body.respondent_name.strip(),
        respondent_mobile=body.respondent_mobile.strip(),
        consent=True,
        status="in_progress",
    )
    db.add(r)
    db.flush()
    r.public_id = f"R-{r.id:04d}"
    db.commit()
    db.refresh(r)
    return r


def get_response(db: Session, user: User, response_id: int) -> Response:
    r = db.get(Response, response_id)
    if r is None:
        raise _err(404, "Response not found")
    if user.role != "admin" and r.surveyor_id != user.id:
        raise _err(403, "Not your response")
    return r


def _own_open_response(db: Session, user: User, response_id: int) -> Response:
    r = db.get(Response, response_id)
    if r is None:
        raise _err(404, "Response not found")
    if r.surveyor_id != user.id:
        raise _err(403, "Not your response")
    if r.status == "submitted":
        raise _err(409, "Response already submitted")
    return r


MAX_TEXT_ANSWER = 1000


def validate_value(q: Question, value: Any) -> dict:
    option_ids = {o["id"] for o in q.options}
    if not isinstance(value, dict):
        raise _err(422, "Answer value must be an object")
    if q.type == "open_text":
        text = value.get("text")
        if set(value) != {"text"} or not isinstance(text, str) or not text.strip():
            raise _err(422, "open_text answer must have a non-empty text")
        if len(text.strip()) > MAX_TEXT_ANSWER:
            raise _err(422, f"open_text answer must be at most {MAX_TEXT_ANSWER} characters")
        return {"text": text.strip()}
    if q.type == "single_choice":
        oid = value.get("option_id")
        if set(value) != {"option_id"} or not isinstance(oid, str):
            raise _err(422, "single_choice answer must have exactly one option_id")
        if oid not in option_ids:
            raise _err(422, f"Option '{oid}' does not exist on question {q.id}")
        return {"option_id": oid}
    oids = value.get("option_ids")
    if (
        set(value) != {"option_ids"}
        or not isinstance(oids, list)
        or not oids
        or not all(isinstance(o, str) for o in oids)
        or len(set(oids)) != len(oids)
    ):
        raise _err(422, "multi_choice answer must have a non-empty list of unique option_ids")
    for oid in oids:
        if oid not in option_ids:
            raise _err(422, f"Option '{oid}' does not exist on question {q.id}")
    return {"option_ids": oids}


def upsert_answer(
    db: Session, user: User, response_id: int, question_id: int, body: AnswerUpsert
) -> AnswerOut:
    r = _own_open_response(db, user, response_id)
    q = db.get(Question, question_id)
    if q is None or q.version_id != r.version_id:
        raise _err(404, "Question not in this response's version")
    existing = db.scalar(
        select(Answer).where(Answer.response_id == r.id, Answer.question_id == q.id)
    )
    if body.value is None:
        if existing is not None:
            db.delete(existing)
            db.commit()
        return AnswerOut(
            question_id=q.id,
            value=None,
            source=body.source,
            transcript=None,
            confidence=None,
            attempts=0,
            updated_at=datetime.now(UTC),
        )
    value = validate_value(q, body.value)
    a = existing or Answer(response_id=r.id, question_id=q.id)
    a.value = value
    a.source = body.source
    a.transcript = body.transcript
    a.confidence = body.confidence
    a.attempts = body.attempts
    a.updated_at = datetime.now(UTC)
    if existing is None:
        db.add(a)
    if body.source in AI_SOURCES:
        r.ai_mode_used = True
    db.commit()
    db.refresh(a)
    return answer_out(a)


def submit_response(db: Session, user: User, response_id: int) -> SubmitOut:
    r = _own_open_response(db, user, response_id)
    questions = r.version.questions
    answers = {a.question_id: a for a in r.answers}
    visible = visible_question_ids(questions, {qid: a.value for qid, a in answers.items()})
    missing = [q for q in questions if q.required and q.id in visible and q.id not in answers]
    if missing:
        raise _err(422, "Missing required answers: " + ", ".join(f"Q{q.position}" for q in missing))
    for qid, a in answers.items():
        if qid not in visible:
            r.answers.remove(a)
    if any(a.source in AI_SOURCES for a in r.answers):
        r.ai_mode_used = True
    r.status = "submitted"
    r.submitted_at = datetime.now(UTC)
    db.commit()
    db.refresh(r)
    return SubmitOut(
        id=r.id,
        public_id=r.public_id,
        status=r.status,
        ai_mode_used=r.ai_mode_used,
        started_at=r.started_at,
        submitted_at=r.submitted_at,
        duration_seconds=int((_utc(r.submitted_at) - _utc(r.started_at)).total_seconds()),
        answers_count=len(r.answers),
    )
