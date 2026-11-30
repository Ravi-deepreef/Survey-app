from datetime import datetime

from sqlalchemy import DateTime, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db import Base
from app.models._common import enum_check, utcnow

ACCESS_REQUEST_STATUSES = ("pending", "approved", "rejected")


class AccessRequest(Base):
    """W01 "Request access" form."""

    __tablename__ = "access_requests"
    __table_args__ = (
        enum_check("status", ACCESS_REQUEST_STATUSES, "ck_access_requests_status"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(255))
    email: Mapped[str] = mapped_column(String(255))
    note: Mapped[str | None] = mapped_column(Text, default=None)
    status: Mapped[str] = mapped_column(String(16), default="pending")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Setting(Base):
    """Workspace key/value settings (workspace_name, confidence_threshold, ...)."""

    __tablename__ = "settings"

    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    value: Mapped[str | None] = mapped_column(Text, default=None)
