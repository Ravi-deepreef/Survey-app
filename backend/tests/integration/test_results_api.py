import csv
import io

import pytest

from tests.helpers_results import build_dataset


@pytest.fixture
def data(db):
    return build_dataset(db)


def test_results_requires_admin(client, data, surveyor_headers):
    sid = data["survey"].id
    for path in ("results", "responses", "export.csv"):
        assert client.get(f"/api/surveys/{sid}/{path}").status_code == 401
        r = client.get(f"/api/surveys/{sid}/{path}", headers=surveyor_headers)
        assert r.status_code == 403


def test_unknown_survey_404(client, admin_headers):
    for path in ("results", "responses", "export.csv"):
        r = client.get(f"/api/surveys/999/{path}", headers=admin_headers)
        assert r.status_code == 404 and r.json()["detail"] == "Survey not found"


def test_results_shape(client, data, admin_headers):
    r = client.get(f"/api/surveys/{data['survey'].id}/results", headers=admin_headers)
    assert r.status_code == 200
    body = r.json()
    assert set(body) == {"survey_id", "version_id", "filters", "kpis", "questions"}
    assert body["filters"] == {"version_id": None, "from": None, "to": None, "surveyor_id": None}
    assert set(body["kpis"]) == {
        "total_responses", "completion_rate", "avg_duration_seconds", "ai_captured_pct",
        "surveyor_confirmations", "deltas",
    }  # fmt: skip
    assert body["kpis"]["total_responses"] == 3
    q = body["questions"][1]
    assert set(q) == {
        "question_id", "position", "text", "type", "section", "n_asked", "n_total", "condition",
        "options", "correct_option_id", "pct_correct",
    }  # fmt: skip
    assert q["n_asked"] == 2


def test_results_filters_via_query(client, data, admin_headers):
    sid = data["survey"].id
    params = {
        "surveyor_id": data["rahul"].id,
        "from": "2026-11-01",
        "to": "2026-11-30",
        "version_id": data["version"].id,
    }
    body = client.get(f"/api/surveys/{sid}/results", params=params, headers=admin_headers).json()
    assert body["kpis"]["total_responses"] == 1
    assert body["filters"]["from"] == "2026-11-01"
    assert body["version_id"] == data["version"].id


def test_results_foreign_version_422(client, data, admin_headers, factories, db):
    _other, ov, _ = factories.make_published_survey(db)
    sid = data["survey"].id
    r = client.get(
        f"/api/surveys/{sid}/results", params={"version_id": ov.id}, headers=admin_headers
    )
    assert r.status_code == 422
    assert r.json()["detail"] == f"Version {ov.id} does not belong to survey {sid}"


def test_responses_endpoint(client, data, admin_headers):
    r = client.get(
        f"/api/surveys/{data['survey'].id}/responses",
        params={"status": "submitted", "page_size": 2, "page": 2},
        headers=admin_headers,
    )
    body = r.json()
    assert body["total"] == 3 and body["page"] == 2 and len(body["items"]) == 1
    assert body["items"][0]["respondent_mobile"].count("•") == 5


def test_export_csv(client, data, admin_headers):
    r = client.get(f"/api/surveys/{data['survey'].id}/export.csv", headers=admin_headers)
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("text/csv")
    assert r.headers["content-disposition"] == 'attachment; filename="SRV-RES1-responses.csv"'
    rows = list(csv.reader(io.StringIO(r.text)))
    assert rows[0][-3:] == ["Q1", "Q2", "Q3"] and len(rows) == 4


def test_results_on_seed_data(client, seeded_db, admin_headers):
    from sqlalchemy import select

    from app.models import Survey

    survey = seeded_db.scalar(select(Survey).where(Survey.code == "SRV-NAB1"))
    body = client.get(f"/api/surveys/{survey.id}/results", headers=admin_headers).json()
    assert body["questions"], "seeded survey has questions"
    for q in body["questions"]:
        assert q["n_asked"] <= q["n_total"] == body["kpis"]["total_responses"]
        if q["type"] == "single_choice":
            assert sum(o["count"] for o in q["options"]) <= q["n_asked"]
