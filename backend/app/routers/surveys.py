"""Admin survey endpoints: list/create/detail/update + new draft version (B3)."""

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import require_role
from app.schemas.surveys import SurveyCreate, SurveyListItem, SurveyOut, SurveyStatus, SurveyUpdate, VersionOut
from app.services import surveys as svc

router = APIRouter(prefix="/surveys", tags=["surveys"], dependencies=[Depends(require_role("admin"))])


@router.get("", response_model=list[SurveyListItem])
def list_surveys(status: SurveyStatus | None = None, db: Session = Depends(get_db)):
    return svc.list_surveys(db, status)


@router.post("", response_model=SurveyOut, status_code=status.HTTP_201_CREATED)
def create_survey(body: SurveyCreate, db: Session = Depends(get_db)):
    return svc.survey_out(db, svc.create_survey(db, body))


@router.get("/{survey_id}", response_model=SurveyOut)
def get_survey(survey_id: int, db: Session = Depends(get_db)):
    return svc.survey_out(db, svc.get_survey_or_404(db, survey_id))


@router.patch("/{survey_id}", response_model=SurveyOut)
def update_survey(survey_id: int, body: SurveyUpdate, db: Session = Depends(get_db)):
    survey = svc.update_survey(db, svc.get_survey_or_404(db, survey_id), body)
    return svc.survey_out(db, survey)


@router.post("/{survey_id}/versions", response_model=VersionOut, status_code=status.HTTP_201_CREATED)
def new_version(survey_id: int, db: Session = Depends(get_db)):
    """New draft cloned from the latest published version (one draft per survey)."""
    return svc.version_out(svc.clone_version(db, svc.get_survey_or_404(db, survey_id)))
