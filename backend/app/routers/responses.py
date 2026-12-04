"""Responses: start, read (owner or admin), upsert/delete answers, submit (B4)."""

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_user, require_role
from app.models import User
from app.schemas.responses import AnswerOut, AnswerUpsert, ResponseCreate, ResponseOut, SubmitOut
from app.services import responses as svc

router = APIRouter(prefix="/responses", tags=["responses"])
surveyor = require_role("surveyor")


@router.post("", response_model=ResponseOut, status_code=status.HTTP_201_CREATED)
def create_response(body: ResponseCreate, user: User = Depends(surveyor), db: Session = Depends(get_db)):
    """Start a response. ``consent`` must be true; mobile must match ``^[6-9]\d{9}$``."""
    return svc.response_out(svc.create_response(db, user, body))


@router.get("/{response_id}", response_model=ResponseOut)
def get_response(response_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Its surveyor (resume) or any admin."""
    return svc.response_out(svc.get_response(db, user, response_id))


@router.put("/{response_id}/answers/{question_id}", response_model=AnswerOut)
def upsert_answer(
    response_id: int,
    question_id: int,
    body: AnswerUpsert,
    user: User = Depends(surveyor),
    db: Session = Depends(get_db),
):
    """Upsert one answer; ``value: null`` deletes it. 409 once submitted."""
    return svc.upsert_answer(db, user, response_id, question_id, body)


@router.post("/{response_id}/submit", response_model=SubmitOut)
def submit(response_id: int, user: User = Depends(surveyor), db: Session = Depends(get_db)):
    """Require every required VISIBLE question; delete answers to hidden ones; lock."""
    return svc.submit_response(db, user, response_id)
