"""Admin surveyor management (X1, W07)."""

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import require_role
from app.schemas.users import (
    AssignmentsOut,
    AssignmentsUpdate,
    PasswordResetOut,
    UserCreate,
    UserOut,
)
from app.services import users as svc

router = APIRouter(prefix="/users", tags=["users"], dependencies=[Depends(require_role("admin"))])


@router.get("", response_model=list[UserOut])
def list_users(db: Session = Depends(get_db)):
    """Surveyors with response counts, last active time, region and assigned survey ids."""
    return svc.list_surveyors(db)


@router.post("", response_model=UserOut, status_code=status.HTTP_201_CREATED)
def create_user(body: UserCreate, db: Session = Depends(get_db)):
    """Create a surveyor. Username is lowercased; duplicate 409; unknown survey 404."""
    return svc.create_surveyor(db, body)


@router.put("/{user_id}/assignments", response_model=AssignmentsOut)
def replace_assignments(user_id: int, body: AssignmentsUpdate, db: Session = Depends(get_db)):
    """Replace the surveyor's assigned surveys with exactly ``survey_ids``."""
    user = svc.get_surveyor_or_404(db, user_id)
    survey_ids = svc.replace_assignments(db, user, body.survey_ids)
    return AssignmentsOut(user_id=user.id, survey_ids=survey_ids)


@router.post("/{user_id}/reset-password", response_model=PasswordResetOut)
def reset_password(user_id: int, db: Session = Depends(get_db)):
    """Generate a temporary password (shown once) and set ``must_change_password``."""
    user = svc.get_surveyor_or_404(db, user_id)
    temp = svc.reset_password(db, user)
    return PasswordResetOut(user_id=user.id, temporary_password=temp, must_change_password=True)
