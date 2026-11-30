"""X5 workspace settings: ``GET/PUT /api/settings`` (admin only).

Admin password change lives in ``/auth/change-password``, not here.
"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.db import get_db
from app.deps import get_current_user
from app.models import User
from app.schemas.settings import SettingsOut, SettingsUpdate
from app.services import settings as svc

router = APIRouter(prefix="/settings", tags=["settings"])


def require_admin(user: User = Depends(get_current_user)) -> User:
    if user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin role required")
    return user


@router.get("", response_model=SettingsOut)
def read(
    _user: User = Depends(require_admin),
    db: Session = Depends(get_db),
    env: Settings = Depends(get_settings),
) -> SettingsOut:
    """Workspace name/region, Gemini model, confidence threshold (DB overrides env)."""
    return svc.read_settings(db, env)


@router.put("", response_model=SettingsOut)
def update(
    body: SettingsUpdate,
    _user: User = Depends(require_admin),
    db: Session = Depends(get_db),
    env: Settings = Depends(get_settings),
) -> SettingsOut:
    """Partial update; 422 with a string ``detail`` on invalid values (nothing saved)."""
    try:
        return svc.update_settings(db, env, body)
    except svc.SettingsValidationError as exc:
        raise HTTPException(
            status_code=422, detail=str(exc)
        ) from None
