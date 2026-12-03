"""Admin version endpoints: read, replace questions (draft only), publish (B3)."""

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import require_role
from app.schemas.surveys import (
    PublishRequest,
    QuestionsReplace,
    VersionOut,
    VersionTranslationOut,
)
from app.services import surveys as svc
from app.services import translation
from app.services.gemini import GeminiClient, get_gemini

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


@router.post("/{version_id}/translations/{lang}", response_model=VersionTranslationOut)
def refresh_translation(
    version_id: int,
    lang: Literal["hi"],
    db: Session = Depends(get_db),
    gemini: GeminiClient = Depends(get_gemini),
):
    """Pre-warm / refresh the cached translation used by the mobile app (published only).
    One Gemini call; replaces any cached row. Gemini failure: 502 (old cache kept)."""
    version = svc.get_version_or_404(db, version_id)
    if version.status != "published":
        raise HTTPException(409, detail="Only published versions can be translated")
    try:
        return translation.refresh_translation(db, version, lang, gemini)
    except translation.TranslationError as exc:
        raise HTTPException(502, detail=f"Translation failed: {exc}") from None
