import pytest

from app.models import Analysis
from app.services import ai_analysis as svc
from app.services.gemini import GeminiError
from tests.helpers_results import build_dataset

GOOD = {
    "key_findings": ["66.7% attended a session."],
    "patterns": ["Attendees answer Q3 correctly more often."],
    "quality_flags": [
        {"title": "Very fast interviews", "detail": "2 under 2 minutes.", "severity": "warning"}
    ],
}


class Boom:
    def analyze(self, **_):
        raise GeminiError("down")


def test_prompt_contains_aggregates_and_flags(db, fake_gemini, admin_user):
    data = build_dataset(db)
    fake_gemini.analysis_results.append(GOOD)
    svc.generate_analysis(db, data["survey"], None, admin_user, fake_gemini)
    name, kwargs = fake_gemini.calls[0]
    assert name == "analyze"
    assert "Who organized it?" in kwargs["prompt"]
    assert "fast_interviews" in kwargs["prompt"]
    assert kwargs["schema"] == svc.ANALYSIS_SCHEMA


def test_generate_stores_content(db, fake_gemini, admin_user):
    data = build_dataset(db)
    fake_gemini.analysis_results.append(GOOD)
    a = svc.generate_analysis(db, data["survey"], data["version"].id, admin_user, fake_gemini)
    stored = db.get(Analysis, a.id)
    assert stored.version_id == data["version"].id and stored.created_by == admin_user.id
    out = svc.serialize(stored, admin_user)
    assert out["key_findings"] == GOOD["key_findings"]
    assert out["patterns"] == GOOD["patterns"]
    assert out["quality_flags"] == GOOD["quality_flags"]
    assert out["content_md"].startswith("## Key findings\n- 66.7% attended a session.")
    assert "- **Very fast interviews**: 2 under 2 minutes." in out["content_md"]
    assert out["created_by"] == {"id": admin_user.id, "name": admin_user.name}
    assert out["generated_at"].endswith("Z")


def test_normalizes_object_patterns_and_bad_severity(db, fake_gemini, admin_user):
    data = build_dataset(db)
    fake_gemini.analysis_results.append(
        {
            "key_findings": ["x"],
            "patterns": [{"title": "T", "detail": "D"}],
            "quality_flags": [{"title": "F", "detail": "G", "severity": "loud"}],
        }
    )
    out = svc.serialize(svc.generate_analysis(db, data["survey"], None, admin_user, fake_gemini))
    assert out["patterns"] == ["T: D"]
    assert out["quality_flags"][0]["severity"] == "warning"


def test_gemini_failure_stores_nothing(db, admin_user):
    data = build_dataset(db)
    with pytest.raises(GeminiError):
        svc.generate_analysis(db, data["survey"], None, admin_user, Boom())
    assert db.query(Analysis).count() == 0


def test_malformed_reply_is_gemini_error(db, fake_gemini, admin_user):
    data = build_dataset(db)
    fake_gemini.analysis_results.append({"key_findings": "not a list"})
    with pytest.raises(GeminiError):
        svc.generate_analysis(db, data["survey"], None, admin_user, fake_gemini)
    assert db.query(Analysis).count() == 0


def test_no_submitted_responses(db, fake_gemini, admin_user, factories):
    survey, _v, _qs = factories.make_published_survey(db)
    with pytest.raises(svc.NoResponses):
        svc.generate_analysis(db, survey, None, admin_user, fake_gemini)
    assert fake_gemini.calls == []
