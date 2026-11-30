from typing import Literal

from pydantic import BaseModel


class AnalysisRequest(BaseModel):
    version_id: int | None = None


class QualityFlag(BaseModel):
    title: str
    detail: str
    severity: Literal["info", "warning", "critical"]


class CreatorOut(BaseModel):
    id: int
    name: str


class AnalysisOut(BaseModel):
    id: int
    survey_id: int
    version_id: int | None
    key_findings: list[str]
    patterns: list[str]
    quality_flags: list[QualityFlag]
    content_md: str
    created_by: CreatorOut | None
    generated_at: str
