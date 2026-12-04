"""Surveyor (mobile app) endpoints: assigned surveys, load by code, today's count (B4)."""

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import require_role
from app.models import User
from app.schemas.responses import MobileSurveyDetail, MobileSurveyItem, TodayStats
from app.services import responses as svc
from app.services.gemini import GeminiClient, get_gemini

router = APIRouter(prefix="/mobile", tags=["mobile"])
surveyor = require_role("surveyor")


@router.get("/surveys", response_model=list[MobileSurveyItem])
def list_surveys(
    lang: str | None = Query(None, description="en (default) | hi"),
    user: User = Depends(surveyor),
    db: Session = Depends(get_db),
    gemini: GeminiClient = Depends(get_gemini),
):
    """Active surveys assigned to me that have a published version (latest published).
    ``?lang=hi``: titles in Hindi (cached per version; failures stay English)."""
    return svc.mobile_surveys(user, db, lang, gemini)


@router.get("/surveys/by-code/{code}", response_model=MobileSurveyDetail)
def survey_by_code(
    code: str,
    lang: str | None = Query(None, description="en (default) | hi"),
    user: User = Depends(surveyor),
    db: Session = Depends(get_db),
    gemini: GeminiClient = Depends(get_gemini),
):
    """Latest published version + questions (case-insensitive code; 404 unless assigned + active).
    ``?lang=hi``: Hindi text (one cached Gemini translation per version); unknown lang -> en."""
    return svc.mobile_survey_by_code(user, code, db, lang, gemini)


@router.get("/stats/today", response_model=TodayStats)
def stats_today(user: User = Depends(surveyor), db: Session = Depends(get_db)):
    """Responses I submitted today (UTC)."""
    return TodayStats(responses_today=svc.responses_today(db, user))
