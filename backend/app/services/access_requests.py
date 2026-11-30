"""Access requests (X3): public create, admin list and approve/reject."""

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import AccessRequest
from app.schemas.access_requests import AccessRequestCreate


def create_request(db: Session, data: AccessRequestCreate) -> AccessRequest:
    """Store as pending. Simple flood guard: a repeat for an email that already has a pending
    request returns that request instead of adding another row."""
    existing = db.scalar(
        select(AccessRequest)
        .where(AccessRequest.email == data.email, AccessRequest.status == "pending")
        .order_by(AccessRequest.id)
    )
    if existing is not None:
        return existing
    req = AccessRequest(name=data.name, email=data.email, note=data.note, status="pending")
    db.add(req)
    db.commit()
    db.refresh(req)
    return req


def list_requests(db: Session, status: str | None = None) -> list[AccessRequest]:
    stmt = select(AccessRequest).order_by(AccessRequest.created_at.desc(), AccessRequest.id.desc())
    if status is not None:
        stmt = stmt.where(AccessRequest.status == status)
    return list(db.scalars(stmt))


def set_status(db: Session, request_id: int, new_status: str) -> AccessRequest:
    req = db.get(AccessRequest, request_id)
    if req is None:
        raise HTTPException(status_code=404, detail="Access request not found")
    if req.status != "pending":
        raise HTTPException(status_code=409, detail="Access request already processed")
    req.status = new_status
    db.commit()
    db.refresh(req)
    return req
