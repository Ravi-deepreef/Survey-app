from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_user
from app.models import User
from app.schemas.auth import UserOut
from app.schemas.auth_extras import ChangePasswordRequest
from app.services.auth_extras import AuthExtrasError, change_password

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/change-password", response_model=UserOut)
def change_own_password(
    body: ChangePasswordRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> User:
    """Change your own password (any role). Clears ``must_change_password``."""
    try:
        return change_password(db, user, body.old_password, body.new_password)
    except AuthExtrasError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from None
