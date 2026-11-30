"""X4 ⌘K search response (docs/api-examples.json "GET /api/search")."""

from pydantic import BaseModel, ConfigDict

from app.schemas.surveys import SurveyStatus


class SearchSurvey(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    title: str
    status: SurveyStatus


class SearchSurveyor(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    username: str


class SearchOut(BaseModel):
    surveys: list[SearchSurvey]
    surveyors: list[SearchSurveyor]
