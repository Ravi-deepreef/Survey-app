from datetime import datetime
from typing import Any

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base
from app.models._common import enum_check, utcnow
from app.models.user import User, survey_assignments

SURVEY_STATUSES = ("draft", "active", "closed")
VERSION_STATUSES = ("draft", "published")
QUESTION_TYPES = ("single_choice", "multi_choice", "open_text")
CHOICE_TYPES = ("single_choice", "multi_choice")
CONDITION_OPERATORS = ("equals", "includes")


class Survey(Base):
    __tablename__ = "surveys"
    __table_args__ = (enum_check("status", SURVEY_STATUSES, "ck_surveys_status"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    code: Mapped[str] = mapped_column(String(32), unique=True, index=True)
    title: Mapped[str] = mapped_column(String(255))
    description: Mapped[str | None] = mapped_column(Text, default=None)
    intro_script: Mapped[str | None] = mapped_column(Text, default=None)
    status: Mapped[str] = mapped_column(String(16), default="draft")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    versions: Mapped[list["SurveyVersion"]] = relationship(
        back_populates="survey",
        cascade="all, delete-orphan",
        order_by="SurveyVersion.version_number",
    )
    assigned_surveyors: Mapped[list[User]] = relationship(
        secondary=survey_assignments, back_populates="assigned_surveys", order_by="User.id"
    )


class SurveyVersion(Base):
    __tablename__ = "survey_versions"
    __table_args__ = (
        UniqueConstraint("survey_id", "version_number", name="uq_version_number"),
        enum_check("status", VERSION_STATUSES, "ck_survey_versions_status"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    survey_id: Mapped[int] = mapped_column(ForeignKey("surveys.id", ondelete="CASCADE"), index=True)
    version_number: Mapped[int] = mapped_column(Integer, default=1)
    version_name: Mapped[str | None] = mapped_column(String(255), default=None)
    status: Mapped[str] = mapped_column(String(16), default="draft")
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=None)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    survey: Mapped[Survey] = relationship(back_populates="versions")
    questions: Mapped[list["Question"]] = relationship(
        back_populates="version",
        cascade="all, delete-orphan",
        order_by="Question.position",
    )


class Question(Base):
    """A survey question: single/multi choice, or ``open_text`` (free-text answer, no options).

    ``options`` is ``[{id, label}]`` (``[]`` for open_text); ``condition`` is
    ``{question_id, operator: equals|includes, option_id}`` or ``None``.
    """

    __tablename__ = "questions"
    __table_args__ = (enum_check("type", QUESTION_TYPES, "ck_questions_type"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    version_id: Mapped[int] = mapped_column(
        ForeignKey("survey_versions.id", ondelete="CASCADE"), index=True
    )
    position: Mapped[int] = mapped_column(Integer)
    text: Mapped[str] = mapped_column(Text)
    type: Mapped[str] = mapped_column(String(32), default="single_choice")
    required: Mapped[bool] = mapped_column(Boolean, default=True)
    options: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    condition: Mapped[dict[str, Any] | None] = mapped_column(JSON, default=None)
    help_text: Mapped[str | None] = mapped_column(Text, default=None)
    section: Mapped[str | None] = mapped_column(String(255), default=None)
    correct_option_id: Mapped[str | None] = mapped_column(String(64), default=None)

    version: Mapped[SurveyVersion] = relationship(back_populates="questions")
