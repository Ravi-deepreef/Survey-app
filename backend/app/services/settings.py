"""Workspace settings (X5): DB ``settings`` rows override the env defaults."""

import math

from sqlalchemy.orm import Session

from app.config import Settings
from app.models import Setting
from app.schemas.settings import MobileConfigOut, SettingsOut, SettingsUpdate
from app.services.ai_interpret import get_threshold

MAX_ATTEMPTS = 2  # PROJECT_CONTEXT §8: AI mode asks at most twice, then the surveyor confirms
MAX_TEXT_LENGTH = 120
TEXT_FIELDS = ("workspace_name", "workspace_region", "gemini_model")


class SettingsValidationError(ValueError):
    """Bad input for ``PUT /settings``; the message is the 422 ``detail``."""


def _text(db: Session, key: str, default: str) -> str:
    row = db.get(Setting, key)
    if row is None or row.value is None or not row.value.strip():
        return default
    return row.value


def read_settings(db: Session, env: Settings) -> SettingsOut:
    return SettingsOut(
        workspace_name=_text(db, "workspace_name", env.workspace_name),
        workspace_region=_text(db, "workspace_region", env.workspace_region),
        confidence_threshold=get_threshold(db),
        gemini_model=_text(db, "gemini_model", env.gemini_model),
    )


def _validated(body: SettingsUpdate) -> dict[str, str]:
    """Return the fields that were sent, as DB strings. Raises ``SettingsValidationError``."""
    changes: dict[str, str] = {}
    for field in TEXT_FIELDS:
        if field not in body.model_fields_set:
            continue
        value = (getattr(body, field) or "").strip()
        if not value:
            raise SettingsValidationError(f"{field} must not be empty")
        if len(value) > MAX_TEXT_LENGTH:
            raise SettingsValidationError(
                f"{field} must be at most {MAX_TEXT_LENGTH} characters"
            )
        changes[field] = value
    if "confidence_threshold" in body.model_fields_set:
        t = body.confidence_threshold
        if t is None or math.isnan(t) or not 0 <= t <= 1:
            raise SettingsValidationError("confidence_threshold must be between 0 and 1")
        changes["confidence_threshold"] = repr(float(t))
    return changes


def update_settings(db: Session, env: Settings, body: SettingsUpdate) -> SettingsOut:
    """Validate everything first, then write: an invalid request changes nothing."""
    for key, value in _validated(body).items():
        row = db.get(Setting, key)
        if row is None:
            db.add(Setting(key=key, value=value))
        else:
            row.value = value
    db.commit()
    return read_settings(db, env)


def mobile_config(db: Session) -> MobileConfigOut:
    return MobileConfigOut(confidence_threshold=get_threshold(db), max_attempts=MAX_ATTEMPTS)
