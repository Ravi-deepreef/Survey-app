"""X4: ⌘K command palette search (admin)."""

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import require_role
from app.schemas.search import SearchOut
from app.services import search as svc

router = APIRouter(prefix="/search", tags=["search"], dependencies=[Depends(require_role("admin"))])


@router.get("", response_model=SearchOut)
def search(q: str = Query("", max_length=200), db: Session = Depends(get_db)):
    """Surveys by title/code and surveyors by name/username (case-insensitive, max 5 each).
    Empty ``q`` returns empty lists."""
    return svc.search(db, q)
