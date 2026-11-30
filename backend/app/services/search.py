"""X4 command-palette search: surveys (title/code) and surveyors (name/username)."""

from typing import Any

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.models import Survey, User

LIMIT = 5


def search(db: Session, q: str | None, limit: int = LIMIT) -> dict[str, list[Any]]:
    term = (q or "").strip()
    if not term:
        return {"surveys": [], "surveyors": []}
    surveys = db.scalars(
        select(Survey)
        .where(
            or_(
                Survey.title.icontains(term, autoescape=True),
                Survey.code.icontains(term, autoescape=True),
            )
        )
        .order_by(Survey.id)
        .limit(limit)
    )
    surveyors = db.scalars(
        select(User)
        .where(
            User.role == "surveyor",
            or_(
                User.name.icontains(term, autoescape=True),
                User.username.icontains(term, autoescape=True),
            ),
        )
        .order_by(User.id)
        .limit(limit)
    )
    return {"surveys": list(surveys), "surveyors": list(surveyors)}
