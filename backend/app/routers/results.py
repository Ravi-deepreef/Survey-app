"""W05 results dashboard: KPIs + per-question aggregates, responses table, CSV export."""

from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response as HttpResponse
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import require_role
from app.models import Survey
from app.services import results as svc

router = APIRouter(
    prefix="/surveys", tags=["results"], dependencies=[Depends(require_role("admin"))]
)


def get_survey(survey_id: int, db: Session = Depends(get_db)) -> Survey:
    survey = db.get(Survey, survey_id)
    if survey is None:
        raise HTTPException(status_code=404, detail="Survey not found")
    return survey


def get_filters(
    version_id: int | None = None,
    date_from: date | None = Query(None, alias="from"),
    date_to: date | None = Query(None, alias="to"),
    surveyor_id: int | None = None,
) -> svc.Filters:
    return svc.Filters(version_id, date_from, date_to, surveyor_id)


def _guard(fn, *args, **kwargs):
    try:
        return fn(*args, **kwargs)
    except svc.VersionMismatch as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from None


@router.get("/{survey_id}/results")
def get_results(
    survey: Survey = Depends(get_survey),
    filters: svc.Filters = Depends(get_filters),
    db: Session = Depends(get_db),
) -> dict:
    """KPIs (+ week-over-week deltas) and per-question aggregates over submitted responses."""
    return _guard(svc.compute_results, db, survey, filters)


@router.get("/{survey_id}/responses")
def get_responses(
    survey: Survey = Depends(get_survey),
    filters: svc.Filters = Depends(get_filters),
    status: Literal["in_progress", "submitted"] | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=200),
    db: Session = Depends(get_db),
) -> dict:
    """Paged responses table, newest first, with masked mobile numbers."""
    return _guard(
        svc.list_responses, db, survey, filters, status=status, page=page, page_size=page_size
    )


@router.get("/{survey_id}/export.csv")
def export_csv(
    survey: Survey = Depends(get_survey),
    filters: svc.Filters = Depends(get_filters),
    db: Session = Depends(get_db),
) -> HttpResponse:
    """CSV of submitted responses (full mobile numbers, option labels)."""
    body = _guard(svc.export_csv, db, survey, filters)
    return HttpResponse(
        content=body,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{survey.code}-responses.csv"'},
    )
