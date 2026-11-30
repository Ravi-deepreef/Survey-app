import pytest

from app.models import Analysis
from app.services.gemini import GeminiError, get_gemini
from tests.helpers_results import build_dataset

GOOD = {
    "key_findings": ["66.7% attended a session."],
    "patterns": ["Attendees answer Q3 correctly more often."],
    "quality_flags": [{"title": "Fast", "detail": "2 fast.", "severity": "info"}],
}


@pytest.fixture
def data(db):
    return build_dataset(db)


@pytest.fixture
def gemini(client, fake_gemini):
    from app.main import app

    app.dependency_overrides[get_gemini] = lambda: fake_gemini
    return fake_gemini


def _url(data):
    return f"/api/surveys/{data['survey'].id}/analysis"


def test_auth(client, data, surveyor_headers, gemini):
    assert client.post(_url(data)).status_code == 401
    assert client.get(_url(data)).status_code == 401
    assert client.post(_url(data), headers=surveyor_headers).status_code == 403
    assert client.get(_url(data), headers=surveyor_headers).status_code == 403


def test_unknown_survey(client, admin_headers, gemini):
    r = client.post("/api/surveys/999/analysis", headers=admin_headers)
    assert r.status_code == 404 and r.json()["detail"] == "Survey not found"


def test_get_before_generate_404(client, data, admin_headers):
    r = client.get(_url(data), headers=admin_headers)
    assert r.status_code == 404 and r.json()["detail"] == "No analysis yet"


def test_generate_then_get_latest(client, data, admin_headers, gemini):
    gemini.analysis_results.append({**GOOD, "key_findings": ["first"]})
    gemini.analysis_results.append(GOOD)
    first = client.post(_url(data), json={"version_id": None}, headers=admin_headers)
    assert first.status_code == 201
    second = client.post(_url(data), headers=admin_headers)  # body optional
    assert second.status_code == 201
    body = second.json()
    assert set(body) == {
        "id", "survey_id", "version_id", "key_findings", "patterns", "quality_flags",
        "content_md", "created_by", "generated_at",
    }  # fmt: skip
    latest = client.get(_url(data), headers=admin_headers)
    assert latest.status_code == 200
    assert latest.json()["id"] == body["id"] != first.json()["id"]
    assert latest.json()["key_findings"] == GOOD["key_findings"]


def test_get_filtered_by_version(client, data, admin_headers, gemini):
    vid = data["version"].id
    client.post(_url(data), json={"version_id": vid}, headers=admin_headers)
    client.post(_url(data), json={"version_id": None}, headers=admin_headers)
    r = client.get(_url(data), params={"version_id": vid}, headers=admin_headers)
    assert r.json()["version_id"] == vid


def test_gemini_failure_502_nothing_stored(client, data, admin_headers, db):
    from app.main import app

    class Boom:
        def analyze(self, **_):
            raise GeminiError("down")

    app.dependency_overrides[get_gemini] = lambda: Boom()
    r = client.post(_url(data), headers=admin_headers)
    assert r.status_code == 502
    assert r.json()["detail"] == "AI service unavailable, try again"
    assert db.query(Analysis).count() == 0


def test_no_submitted_responses_422(client, admin_headers, factories, db, gemini):
    survey, _v, _qs = factories.make_published_survey(db)
    r = client.post(f"/api/surveys/{survey.id}/analysis", headers=admin_headers)
    assert r.status_code == 422
    assert r.json()["detail"] == "No submitted responses to analyse"
