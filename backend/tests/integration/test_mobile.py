from datetime import UTC, datetime, timedelta

from tests.conftest import auth_headers


def test_mobile_requires_surveyor(client, admin_headers):
    assert client.get("/api/mobile/surveys").status_code == 401
    assert client.get("/api/mobile/surveys", headers=admin_headers).status_code == 403


def test_mobile_list_only_assigned_active_published(client, db, factories, surveyor_user, surveyor_headers):
    survey, version, _qs = factories.make_published_survey(db, n_questions=3, code="SRV-AAA1")
    factories.assign(db, surveyor_user, survey)
    # newer published version wins
    v2 = factories.make_version(db, survey, version_number=2, status="published")
    for i in range(1, 5):
        factories.make_question(db, v2, position=i)
    factories.make_version(db, survey, version_number=3)  # draft ignored

    closed, _v, _q = factories.make_published_survey(db, status="closed")
    factories.assign(db, surveyor_user, closed)
    draft_only = factories.make_survey(db, status="active")
    factories.make_version(db, draft_only)
    factories.assign(db, surveyor_user, draft_only)
    factories.make_published_survey(db)  # not assigned

    res = client.get("/api/mobile/surveys", headers=surveyor_headers)
    assert res.status_code == 200
    assert res.json() == [
        {
            "id": survey.id,
            "code": "SRV-AAA1",
            "title": survey.title,
            "version_id": v2.id,
            "version_name": v2.version_name,
            "question_count": 4,
        }
    ]


def test_by_code_returns_latest_published_with_questions(client, db, factories, surveyor_user, surveyor_headers):
    survey, version, qs = factories.make_published_survey(
        db, n_questions=2, code="SRV-BC12", intro_script="Namaste"
    )
    factories.assign(db, surveyor_user, survey)
    res = client.get("/api/mobile/surveys/by-code/srv-bc12", headers=surveyor_headers)
    assert res.status_code == 200
    body = res.json()
    assert body["survey"] == {
        "id": survey.id,
        "code": "SRV-BC12",
        "title": survey.title,
        "description": None,
        "intro_script": "Namaste",
    }
    assert body["version"]["id"] == version.id
    assert body["version"]["version_name"] == version.version_name
    assert body["version"]["published_at"].endswith("Z")
    assert [q["id"] for q in body["questions"]] == [q.id for q in qs]
    assert body["questions"][0]["options"]


def test_by_code_unassigned_or_inactive_is_404(client, db, factories, surveyor_user, surveyor_headers):
    factories.make_published_survey(db, code="SRV-NOPE")
    assert client.get("/api/mobile/surveys/by-code/SRV-NOPE", headers=surveyor_headers).status_code == 404
    closed, _v, _q = factories.make_published_survey(db, code="SRV-CLSD", status="closed")
    factories.assign(db, surveyor_user, closed)
    assert client.get("/api/mobile/surveys/by-code/SRV-CLSD", headers=surveyor_headers).status_code == 404
    assert client.get("/api/mobile/surveys/by-code/SRV-XXXX", headers=surveyor_headers).status_code == 404


def test_stats_today_counts_own_submitted_today(client, db, factories, surveyor_user, surveyor_headers, settings):
    _s, version, _q = factories.make_published_survey(db)
    other = factories.make_user(db)
    now = datetime.now(UTC)
    factories.make_response(db, version, surveyor_user, status="submitted", submitted_at=now)
    factories.make_response(db, version, surveyor_user, status="submitted", submitted_at=now)
    factories.make_response(db, version, surveyor_user)  # in progress
    factories.make_response(
        db, version, surveyor_user, status="submitted", submitted_at=now - timedelta(days=2)
    )
    factories.make_response(db, version, other, status="submitted", submitted_at=now)

    res = client.get("/api/mobile/stats/today", headers=surveyor_headers)
    assert res.status_code == 200
    assert res.json() == {"responses_today": 2}
    assert client.get("/api/mobile/stats/today", headers=auth_headers(other, settings)).json() == {
        "responses_today": 1
    }
