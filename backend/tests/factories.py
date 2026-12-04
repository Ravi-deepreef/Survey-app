"""Tiny test factories. Each helper adds, commits and returns the row.

Usage: ``from tests import factories as f; s = f.make_survey(db)``.
"""

import itertools
from datetime import UTC, datetime
from typing import Any

from sqlalchemy.orm import Session

from app.models import Answer, Question, Response, Survey, SurveyVersion, User
from app.security import hash_password

_seq = itertools.count(1)

DEFAULT_PASSWORD = "password123"
_HASH_CACHE: dict[str, str] = {}


def _hash(password: str) -> str:
    # bcrypt is slow on purpose; hash each distinct test password once.
    if password not in _HASH_CACHE:
        _HASH_CACHE[password] = hash_password(password)
    return _HASH_CACHE[password]


def _save(db: Session, obj):
    db.add(obj)
    db.commit()
    return obj


def make_user(
    db: Session,
    *,
    username: str | None = None,
    password: str = DEFAULT_PASSWORD,
    role: str = "surveyor",
    name: str | None = None,
    **fields: Any,
) -> User:
    n = next(_seq)
    return _save(
        db,
        User(
            username=username or f"user{n}",
            name=name or f"User {n}",
            role=role,
            password_hash=_hash(password),
            **fields,
        ),
    )


def make_survey(db: Session, *, code: str | None = None, **fields: Any) -> Survey:
    n = next(_seq)
    fields.setdefault("title", f"Survey {n}")
    return _save(db, Survey(code=code or f"SRV-T{n:03d}", **fields))


def make_version(
    db: Session,
    survey: Survey,
    *,
    version_number: int | None = None,
    status: str = "draft",
    **fields: Any,
) -> SurveyVersion:
    if version_number is None:
        version_number = len(survey.versions) + 1
    if status == "published":
        fields.setdefault("published_at", datetime.now(UTC))
        fields.setdefault("version_name", f"v{version_number}.0")
    return _save(
        db,
        SurveyVersion(
            survey_id=survey.id, version_number=version_number, status=status, **fields
        ),
    )


def make_question(
    db: Session,
    version: SurveyVersion,
    *,
    position: int | None = None,
    text: str | None = None,
    type: str = "single_choice",
    options: list[dict] | None = None,
    **fields: Any,
) -> Question:
    if position is None:
        position = len(version.questions) + 1
    q = _save(
        db,
        Question(
            version_id=version.id,
            position=position,
            text=text or f"Question {position}?",
            type=type,
            options=[{"id": "a", "label": "A"}, {"id": "b", "label": "B"}] if options is None else options,
            **fields,
        ),
    )
    db.refresh(version)
    return q


def make_response(
    db: Session,
    version: SurveyVersion,
    surveyor: User,
    *,
    respondent_name: str = "Respondent",
    respondent_mobile: str = "9876543210",
    **fields: Any,
) -> Response:
    return _save(
        db,
        Response(
            version_id=version.id,
            surveyor_id=surveyor.id,
            respondent_name=respondent_name,
            respondent_mobile=respondent_mobile,
            **fields,
        ),
    )


def make_answer(
    db: Session, response: Response, question: Question, value: dict | None, **fields: Any
) -> Answer:
    return _save(
        db, Answer(response_id=response.id, question_id=question.id, value=value, **fields)
    )


def assign(db: Session, surveyor: User, survey: Survey) -> None:
    surveyor.assigned_surveys.append(survey)
    db.commit()


def make_published_survey(
    db: Session, *, n_questions: int = 2, status: str = "active", **survey_fields: Any
) -> tuple[Survey, SurveyVersion, list[Question]]:
    """Active survey with one published version holding ``n_questions`` questions."""
    survey = make_survey(db, status=status, **survey_fields)
    version = make_version(db, survey, status="published")
    questions = [make_question(db, version, position=i) for i in range(1, n_questions + 1)]
    return survey, version, questions
