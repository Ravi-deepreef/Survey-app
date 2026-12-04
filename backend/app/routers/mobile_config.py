"""X5 ``GET /api/mobile/config``: AI-mode settings the mobile app needs."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import require_role
from app.models import User
from app.schemas.settings import MobileConfigOut
from app.services import settings as svc

router = APIRouter(prefix="/mobile", tags=["mobile"])


@router.get("/config", response_model=MobileConfigOut)
def config(
    _user: User = Depends(require_role("surveyor", "admin")),
    db: Session = Depends(get_db),
) -> MobileConfigOut:
    """Confidence threshold (from settings) and max AI attempts per question."""
    return svc.mobile_config(db)
