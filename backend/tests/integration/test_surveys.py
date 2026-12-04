import re

from tests.conftest import auth_headers


def _create(client, headers, **body):
    body.setdefault("title", "Kisan Credit Card Awareness")
    return client.post("/api/surveys", json=body, headers=headers)


def test_surveys_require_admin(client, surveyor_headers):
    assert client.get("/api/surveys").status_code == 401
    assert client.get("/api/surveys", headers=surveyor_headers).status_code == 403


def test_create_survey_generates_code_and_draft_v1(client, admin_headers):
    res = _create(client, admin_headers, description="Pilot", intro_script="Namaste")
    assert res.status_code == 201
    body = res.json()
    assert re.match(r"^SRV-[A-Z0-9]{4}$", body["code"])
    assert body["status"] == "draft"
    assert body["description"] == "Pilot"
    assert body["intro_script"] == "Namaste"
    assert body["assigned_surveyor_ids"] == []
    assert body["created_at"].endswith("Z")
    [v] = body["versions"]
    assert v["version_number"] == 1
    assert v["status"] == "draft"
    assert v["version_name"] is None
    assert v["question_count"] == 0
    assert v["response_count"] == 0
    assert v["survey_id"] == body["id"]


def test_create_with_custom_code_uppercases_and_rejects_duplicates(client, admin_headers):
    res = _create(client, admin_headers, code="srv-kcc1")
    assert res.status_code == 201
    assert res.json()["code"] == "SRV-KCC1"
    dup = _create(client, admin_headers, code="SRV-KCC1")
    assert dup.status_code == 409
    assert dup.json()["detail"] == "Survey code already exists"


def test_create_requires_title(client, admin_headers):
    assert client.post("/api/surveys", json={}, headers=admin_headers).status_code == 422


def test_list_surveys_shape_and_status_filter(client, db, admin_headers, factories, surveyor_user):
    survey, version, _qs = factories.make_published_survey(db, code="SRV-NAB1")
    factories.make_version(db, survey, version_number=2)  # draft v2
    factories.make_response(db, version, surveyor_user)
    _create(client, admin_headers, title="Other")

    res = client.get("/api/surveys", headers=admin_headers)
    assert res.status_code == 200
    items = {s["code"]: s for s in res.json()}
    item = items["SRV-NAB1"]
    assert item["status"] == "active"
    assert item["latest_version"]["id"] == version.id
    assert item["latest_version"]["status"] == "published"
    assert item["has_draft"] is True
    assert item["response_count"] == 1
    assert len(items) == 2

    active = client.get("/api/surveys?status=active", headers=admin_headers).json()
    assert [s["code"] for s in active] == ["SRV-NAB1"]


def test_get_survey_detail_and_404(client, db, admin_headers, factories, surveyor_user):
    survey, version, _qs = factories.make_published_survey(db, n_questions=3)
    factories.assign(db, surveyor_user, survey)
    res = client.get(f"/api/surveys/{survey.id}", headers=admin_headers)
    assert res.status_code == 200
    body = res.json()
    assert body["assigned_surveyor_ids"] == [surveyor_user.id]
    assert body["versions"][0]["question_count"] == 3
    assert body["versions"][0]["published_at"].endswith("Z")

    missing = client.get("/api/surveys/999", headers=admin_headers)
    assert missing.status_code == 404
    assert missing.json()["detail"] == "Survey not found"


def test_patch_survey_meta_and_code(client, db, admin_headers, factories):
    factories.make_survey(db, code="SRV-TAKN")
    sid = _create(client, admin_headers).json()["id"]
    res = client.patch(
        f"/api/surveys/{sid}", json={"title": "New", "code": "srv-new1"}, headers=admin_headers
    )
    assert res.status_code == 200
    assert res.json()["title"] == "New"
    assert res.json()["code"] == "SRV-NEW1"
    conflict = client.patch(f"/api/surveys/{sid}", json={"code": "SRV-TAKN"}, headers=admin_headers)
    assert conflict.status_code == 409


def test_activate_requires_published_version(client, db, admin_headers, factories):
    sid = _create(client, admin_headers).json()["id"]
    res = client.patch(f"/api/surveys/{sid}", json={"status": "active"}, headers=admin_headers)
    assert res.status_code == 422
    assert res.json()["detail"] == "Cannot activate a survey without a published version"

    survey, _v, _qs = factories.make_published_survey(db, status="draft")
    ok = client.patch(f"/api/surveys/{survey.id}", json={"status": "active"}, headers=admin_headers)
    assert ok.status_code == 200
    assert ok.json()["status"] == "active"
    closed = client.patch(
        f"/api/surveys/{survey.id}", json={"status": "closed"}, headers=admin_headers
    )
    assert closed.json()["status"] == "closed"


def test_patch_invalid_status_is_422(client, admin_headers):
    sid = _create(client, admin_headers).json()["id"]
    res = client.patch(f"/api/surveys/{sid}", json={"status": "bogus"}, headers=admin_headers)
    assert res.status_code == 422


def test_other_admin_headers_helper_works(client, db, factories, settings):
    admin = factories.make_user(db, role="admin")
    assert client.get("/api/surveys", headers=auth_headers(admin, settings)).status_code == 200
