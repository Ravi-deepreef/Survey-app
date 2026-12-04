from datetime import datetime
from typing import Any

from sqlalchemy import JSON, DateTime, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.models._common import utcnow


class VersionTranslation(Base):
    """Cached machine translation of one published version's survey content.

    ``payload`` maps stable keys to translated text: ``title``, ``intro``, ``q<id>.text``,
    ``q<id>.opt.<option_id>``. Published versions are immutable, so a row is kept forever.
    """

    __tablename__ = "version_translations"
    __table_args__ = (UniqueConstraint("version_id", "lang", name="uq_version_translation_lang"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    version_id: Mapped[int] = mapped_column(
        ForeignKey("survey_versions.id", ondelete="CASCADE"), index=True
    )
    lang: Mapped[str] = mapped_column(String(8))
    payload: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
