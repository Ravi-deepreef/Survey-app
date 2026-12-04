"""Surveyor management (X1): list with stats, create, assignments, password reset."""

import secrets
import string

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.models import Response, Survey, User
from app.schemas.users import UserCreate, UserOut
from app.security import hash_password

# No look-alike characters (0/O, 1/l/I) so the admin can read it out to a surveyor.
_TEMP_ALPHABET = "".join(c for c in string.ascii_letters + string.digits if c not in "0O1lI")


def _pick(n: int) -> str:
    return "".join(secrets.choice(_TEMP_ALPHABET) for _ in range(n))


def generate_temporary_password() -> str:
    """Readable ``Tmp-XXXX-XXX`` (12 chars, 7 random from a 57-char alphabet)."""
    return f"Tmp-{_pick(4)}-{_pick(3)}"


def _user_out(user: User, response_count: int) -> UserOut:
    return UserOut(
        id=user.id,
        name=user.name,
        username=user.username,
        role=user.role,
        must_change_password=user.must_change_password,
        region=user.region,
        response_count=response_count,
        last_active_at=user.last_active_at,
        survey_ids=sorted(s.id for s in user.assigned_surveys),
        created_at=user.created_at,
    )


def get_surveyor_or_404(db: Session, user_id: int) -> User:
    user = db.get(User, user_id)
    if user is None or user.role != "surveyor":
        raise HTTPException(status_code=404, detail="User not found")
    return user


def _load_surveys(db: Session, survey_ids: list[int]) -> list[Survey]:
    wanted = sorted(set(survey_ids))
    found = {s.id: s for s in db.scalars(select(Survey).where(Survey.id.in_(wanted)))}
    for sid in wanted:
        if sid not in found:
            raise HTTPException(status_code=404, detail=f"Survey {sid} not found")
    return [found[sid] for sid in wanted]


def list_surveyors(db: Session) -> list[UserOut]:
    counts = dict(
        db.execute(
            select(Response.surveyor_id, func.count(Response.id)).group_by(Response.surveyor_id)
        ).all()
    )
    users = db.scalars(
        select(User)
        .where(User.role == "surveyor")
        .options(selectinload(User.assigned_surveys))
        .order_by(User.id)
    ).all()
    return [_user_out(u, counts.get(u.id, 0)) for u in users]


def create_surveyor(db: Session, data: UserCreate) -> UserOut:
    if db.scalar(select(User.id).where(User.username == data.username)) is not None:
        raise HTTPException(status_code=409, detail="Username already exists")
    surveys = _load_surveys(db, data.survey_ids)
    user = User(
        name=data.name,
        username=data.username,
        password_hash=hash_password(data.password),
        role="surveyor",
        region=data.region,
        must_change_password=data.must_change_password,
    )
    user.assigned_surveys = surveys
    db.add(user)
    try:
        db.commit()
    except IntegrityError:  # lost a race on the unique username
        db.rollback()
        raise HTTPException(status_code=409, detail="Username already exists") from None
    db.refresh(user)
    return _user_out(user, 0)


def replace_assignments(db: Session, user: User, survey_ids: list[int]) -> list[int]:
    user.assigned_surveys = _load_surveys(db, survey_ids)
    db.commit()
    db.refresh(user)
    return sorted(s.id for s in user.assigned_surveys)


def reset_password(db: Session, user: User) -> str:
    temp = generate_temporary_password()
    user.password_hash = hash_password(temp)
    user.must_change_password = True
    db.commit()
    return temp
