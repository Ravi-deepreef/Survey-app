"""W06 AI analysis: generate (Gemini) and fetch the latest saved analysis."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import require_role
from app.models import Survey, User
from app.schemas.analysis import AnalysisOut, AnalysisRequest
from app.services import ai_analysis as svc
from app.services.gemini import GeminiError, get_gemini
from app.services.results import VersionMismatch

router = APIRouter(prefix="/surveys", tags=["analysis"])

admin_only = require_role("admin")


def get_survey(survey_id: int, db: Session = Depends(get_db)) -> Survey:
    survey = db.get(Survey, survey_id)
    if survey is None:
        raise HTTPException(status_code=404, detail="Survey not found")
    return survey


@router.post("/{survey_id}/analysis", status_code=status.HTTP_201_CREATED)
def generate(
    body: AnalysisRequest | None = None,
    user: User = Depends(admin_only),
    survey: Survey = Depends(get_survey),
    db: Session = Depends(get_db),
    gemini=Depends(get_gemini),
) -> AnalysisOut:
    """Aggregates + quality flags -> Gemini -> saved analysis. 502 (nothing saved) on AI failure."""
    version_id = body.version_id if body else None
    try:
        analysis = svc.generate_analysis(db, survey, version_id, user, gemini)
    except VersionMismatch as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from None
    except svc.NoResponses as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from None
    except GeminiError:
        db.rollback()
        raise HTTPException(status_code=502, detail="AI service unavailable, try again") from None
    return AnalysisOut(**svc.serialize(analysis, user))


@router.get("/{survey_id}/analysis", dependencies=[Depends(admin_only)])
def latest(
    version_id: int | None = None,
    survey: Survey = Depends(get_survey),
    db: Session = Depends(get_db),
) -> AnalysisOut:
    """Latest saved analysis for the survey (optionally for one version)."""
    analysis = svc.latest_analysis(db, survey, version_id)
    if analysis is None:
        raise HTTPException(status_code=404, detail="No analysis yet")
    return AnalysisOut(**svc.serialize(analysis))
