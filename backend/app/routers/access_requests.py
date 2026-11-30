"""Access requests (X3): public POST from the login page, admin review in W07."""

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import require_role
from app.schemas.access_requests import (
    AccessRequestCreate,
    AccessRequestOut,
    AccessRequestStatus,
    AccessRequestUpdate,
)
from app.services import access_requests as svc

router = APIRouter(prefix="/access-requests", tags=["access-requests"])

_admin = [Depends(require_role("admin"))]


@router.post("", response_model=AccessRequestOut, status_code=status.HTTP_201_CREATED)
def create_access_request(body: AccessRequestCreate, db: Session = Depends(get_db)):
    """Public. Stored as pending; a repeat for an email with a pending request returns it."""
    return svc.create_request(db, body)


@router.get("", response_model=list[AccessRequestOut], dependencies=_admin)
def list_access_requests(
    status: AccessRequestStatus | None = None, db: Session = Depends(get_db)
):
    """Newest first, optionally filtered by status."""
    return svc.list_requests(db, status)


@router.patch("/{request_id}", response_model=AccessRequestOut, dependencies=_admin)
def update_access_request(
    request_id: int, body: AccessRequestUpdate, db: Session = Depends(get_db)
):
    """Approve or reject a pending request (409 if already processed)."""
    return svc.set_status(db, request_id, body.status)
