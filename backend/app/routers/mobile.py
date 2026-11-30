"""Surveyor (mobile app) endpoints: assigned surveys, load by code, today's count (B4)."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import require_role
from app.models import User
from app.schemas.responses import MobileSurveyDetail, MobileSurveyItem, TodayStats
from app.services import responses as svc

router = APIRouter(prefix="/mobile", tags=["mobile"])
surveyor = require_role("surveyor")


@router.get("/surveys", response_model=list[MobileSurveyItem])
def list_surveys(user: User = Depends(surveyor)):
    """Active surveys assigned to me that have a published version (latest published)."""
    return svc.mobile_surveys(user)


@router.get("/surveys/by-code/{code}", response_model=MobileSurveyDetail)
def survey_by_code(code: str, user: User = Depends(surveyor)):
    """Latest published version + questions (case-insensitive code; 404 unless assigned + active)."""
    return svc.mobile_survey_by_code(user, code)


@router.get("/stats/today", response_model=TodayStats)
def stats_today(user: User = Depends(surveyor), db: Session = Depends(get_db)):
    """Responses I submitted today (UTC)."""
    return TodayStats(responses_today=svc.responses_today(db, user))
