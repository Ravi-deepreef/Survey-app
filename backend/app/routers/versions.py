"""Admin version endpoints: read, replace questions (draft only), publish (B3)."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import require_role
from app.schemas.surveys import PublishRequest, QuestionsReplace, VersionOut
from app.services import surveys as svc

router = APIRouter(prefix="/versions", tags=["versions"], dependencies=[Depends(require_role("admin"))])


@router.get("/{version_id}", response_model=VersionOut)
def get_version(version_id: int, db: Session = Depends(get_db)):
    return svc.version_out(svc.get_version_or_404(db, version_id))


@router.put("/{version_id}/questions", response_model=VersionOut)
def replace_questions(version_id: int, body: QuestionsReplace, db: Session = Depends(get_db)):
    """Replace the full ordered list. New questions use negative temp ids that conditions may
    reference; a condition must point at an EARLIER question. Published versions: 409."""
    version = svc.get_version_or_404(db, version_id)
    return svc.version_out(svc.replace_questions(db, version, body.questions))


@router.post("/{version_id}/publish", response_model=VersionOut)
def publish(version_id: int, body: PublishRequest, db: Session = Depends(get_db)):
    version = svc.get_version_or_404(db, version_id)
    return svc.version_out(svc.publish_version(db, version, body.version_name))
