from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, Table
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base
from app.models._common import enum_check, utcnow

if TYPE_CHECKING:
    from app.models.survey import Survey

USER_ROLES = ("admin", "surveyor")

# Mock W07: which surveys each surveyor may fill.
survey_assignments = Table(
    "survey_assignments",
    Base.metadata,
    Column("surveyor_id", ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
    Column("survey_id", ForeignKey("surveys.id", ondelete="CASCADE"), primary_key=True),
)


class User(Base):
    __tablename__ = "users"
    __table_args__ = (enum_check("role", USER_ROLES, "ck_users_role"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    username: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(255))
    region: Mapped[str | None] = mapped_column(String(255), default=None)
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(16), default="surveyor")
    must_change_password: Mapped[bool] = mapped_column(Boolean, default=False)
    last_active_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=None)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    assigned_surveys: Mapped[list["Survey"]] = relationship(
        secondary=survey_assignments, back_populates="assigned_surveyors", order_by="Survey.id"
    )
