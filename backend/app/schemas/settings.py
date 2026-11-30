"""Schemas for ``/settings`` and ``/mobile/config`` (docs/api-examples.json)."""

from pydantic import BaseModel, ConfigDict


class SettingsOut(BaseModel):
    """Contract: ``GET/PUT /api/settings``."""

    workspace_name: str
    workspace_region: str
    confidence_threshold: float
    gemini_model: str


class SettingsUpdate(BaseModel):
    """``PUT /api/settings``: fields left out are unchanged; unknown fields are ignored.

    Range/emptiness checks live in ``app.services.settings`` so the 422 ``detail``
    is a plain string, as in the contract.
    """

    model_config = ConfigDict(extra="ignore")

    workspace_name: str | None = None
    workspace_region: str | None = None
    confidence_threshold: float | None = None
    gemini_model: str | None = None


class MobileConfigOut(BaseModel):
    """Contract: ``GET /api/mobile/config``."""

    confidence_threshold: float
    max_attempts: int
