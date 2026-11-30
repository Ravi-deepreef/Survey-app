"""Shared pytest fixtures.

Every test gets its own temp SQLite file. The app's ``get_db`` dependency is
overridden to use it, so nothing ever touches ``survey.db``. Gemini is never
called for real: inject ``fake_gemini`` instead.
"""

import os
import tempfile

# Must run before any ``app`` import so module-level settings/engine pick it up.
_SESSION_TMP = tempfile.mkdtemp(prefix="survey-tests-")
os.environ["DATABASE_URL"] = f"sqlite:///{_SESSION_TMP}/bootstrap.db"
os.environ["JWT_SECRET"] = "test-secret-that-is-at-least-32-bytes-long"
os.environ["GEMINI_API_KEY"] = ""
os.environ["CORS_ORIGINS"] = "http://localhost:5173"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402

from app import security as _security  # noqa: E402
from app.config import Settings, get_settings  # noqa: E402
from app.db import get_db, init_db, make_engine  # noqa: E402
from app.main import app  # noqa: E402

_security.BCRYPT_ROUNDS = 4  # fast hashes in tests


@pytest.fixture
def settings():
    """Test settings. Override fields with ``settings.model_copy(update=...)``."""
    return Settings(_env_file=None)


@pytest.fixture
def engine(tmp_path):
    eng = make_engine(f"sqlite:///{tmp_path / 'test.db'}")
    init_db(eng)
    yield eng
    eng.dispose()


@pytest.fixture
def session_factory(engine):
    return sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


@pytest.fixture
def db(session_factory):
    session = session_factory()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture
def client(session_factory, settings):
    def _get_db():
        session = session_factory()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = _get_db
    app.dependency_overrides[get_settings] = lambda: settings
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


@pytest.fixture
def seeded_db(db, settings):
    """``db`` populated by ``app.seed.seed`` (admin, 3 surveyors, SRV-NAB1)."""
    from app.seed import seed

    seed(db, settings)
    return db


@pytest.fixture
def factories():
    """The ``tests.factories`` module (make_user, make_survey, make_question, ...)."""
    from tests import factories as f

    return f


class FakeGemini:
    """Stand-in for the Gemini service. Queue results, inspect ``calls``.

    Later code injects it with ``app.dependency_overrides[get_gemini] = lambda: fake``.
    """

    def __init__(self):
        self.calls: list[tuple[str, dict]] = []
        self.interpret_results: list[dict] = []
        self.analysis_results: list[dict] = []

    def interpret(self, **kwargs):
        self.calls.append(("interpret", kwargs))
        if self.interpret_results:
            return self.interpret_results.pop(0)
        return {
            "transcript": "",
            "value": None,
            "confidence": 0.0,
            "needs_clarification": True,
            "reason": "fake: no result queued",
        }

    def analyze(self, **kwargs):
        self.calls.append(("analyze", kwargs))
        if self.analysis_results:
            return self.analysis_results.pop(0)
        return {"key_findings": [], "patterns": [], "quality_flags": []}


@pytest.fixture
def fake_gemini():
    return FakeGemini()


# --- auth helpers -----------------------------------------------------------


def _get_or_make_user(db, username, role, **fields):
    from sqlalchemy import select

    from app.models import User
    from tests import factories as f

    user = db.scalar(select(User).where(User.username == username))
    return user or f.make_user(db, username=username, role=role, **fields)


@pytest.fixture
def admin_user(db, settings):
    """The admin (reuses the seeded one when ``seeded_db`` is also used)."""
    return _get_or_make_user(db, settings.admin_username, "admin", name="Admin")


@pytest.fixture
def surveyor_user(db):
    """A surveyor (reuses seeded ``anita.sharma`` when ``seeded_db`` is also used)."""
    return _get_or_make_user(db, "anita.sharma", "surveyor", name="Anita Sharma", region="Khordha")


def auth_headers(user, settings) -> dict[str, str]:
    """Bearer header for ``user``. Use for extra users: ``auth_headers(u, settings)``."""
    from app.security import create_access_token

    return {"Authorization": f"Bearer {create_access_token(user, settings)}"}


@pytest.fixture
def admin_headers(admin_user, settings):
    return auth_headers(admin_user, settings)


@pytest.fixture
def surveyor_headers(surveyor_user, settings):
    return auth_headers(surveyor_user, settings)
