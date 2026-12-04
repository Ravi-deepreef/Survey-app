"""SQLAlchemy engine, session factory and the ``get_db`` dependency."""

from collections.abc import Iterator

import re

from sqlalchemy import Engine, create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import get_settings


class Base(DeclarativeBase):
    pass


def make_engine(url: str) -> Engine:
    kwargs = {}
    if url.startswith("sqlite"):
        kwargs["connect_args"] = {"check_same_thread": False}
    engine = create_engine(url, **kwargs)
    if url.startswith("sqlite"):

        @event.listens_for(engine, "connect")
        def _fk_on(dbapi_conn, _record):  # enforce FOREIGN KEYs in SQLite
            cur = dbapi_conn.cursor()
            cur.execute("PRAGMA foreign_keys=ON")
            cur.close()

    return engine


engine = make_engine(get_settings().database_url)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def init_db(bind: Engine | None = None) -> None:
    """Create all tables (idempotent). Imports models so they register on Base."""
    import app.models  # noqa: F401

    bind = bind or engine
    Base.metadata.create_all(bind=bind)
    if bind.dialect.name == "sqlite":
        _upgrade_question_types(bind)


_TYPE_CHECK = re.compile(r"CONSTRAINT ck_questions_type CHECK \(type IN \([^)]*\)\)")


def _upgrade_question_types(bind: Engine) -> None:
    """Let databases created before ``open_text`` existed accept every current question type.

    ``create_all`` never changes an existing table, and SQLite cannot alter a CHECK constraint,
    so the stored table definition is rewritten in place (the documented way to change a CHECK
    in SQLite; no row data changes). No-op when the constraint is already current.
    """
    from app.models._common import enum_check
    from app.models.survey import QUESTION_TYPES

    allowed = enum_check("type", QUESTION_TYPES, "ck_questions_type").sqltext.text
    wanted = f"CONSTRAINT ck_questions_type CHECK ({allowed})"
    with bind.begin() as conn:
        sql = conn.exec_driver_sql(
            "SELECT sql FROM sqlite_master WHERE type='table' AND name='questions'"
        ).scalar()
        match = _TYPE_CHECK.search(sql or "")
        if match is None or match.group(0) == wanted:
            return
        new_sql = sql[: match.start()] + wanted + sql[match.end() :]
        version = conn.exec_driver_sql("PRAGMA schema_version").scalar()
        conn.exec_driver_sql("PRAGMA writable_schema=ON")
        conn.exec_driver_sql(
            "UPDATE sqlite_master SET sql=? WHERE type='table' AND name='questions'", (new_sql,)
        )
        conn.exec_driver_sql(f"PRAGMA schema_version={int(version) + 1}")
        conn.exec_driver_sql("PRAGMA writable_schema=OFF")
    bind.dispose()  # drop pooled connections that cached the old schema


def get_db() -> Iterator[Session]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
