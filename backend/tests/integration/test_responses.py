import pytest

from tests.conftest import auth_headers

YES_NO = [{"id": "yes", "label": "Yes"}, {"id": "no", "label": "No"}]
MULTI = [{"id": "a", "label": "A"}, {"id": "b", "label": "B"}, {"id": "c", "label": "C"}]


@pytest.fixture
def survey_setup(db, factories, surveyor_user):
    """Q1 yes/no; Q2 (multi) shown if Q1=yes; Q3 shown if Q2 includes b; Q4 always."""
    survey = factories.make_survey(db, status="active")
    version = factories.make_version(db, survey, status="published")
    q1 = factories.make_question(db, version, position=1, options=YES_NO)
    q2 = factories.make_question(
        db, version, position=2, type="multi_choice", options=MULTI,
        condition={"question_id": q1.id, "operator": "equals", "option_id": "yes"},
    )
    q3 = factories.make_question(
        db, version, position=3, options=YES_NO,
        condition={"question_id": q2.id, "operator": "includes", "option_id": "b"},
    )
    q4 = factories.make_question(db, version, position=4, options=YES_NO)
    factories.assign(db, surveyor_user, survey)
    return survey, version, [q1, q2, q3, q4]


def _start(client, headers, version_id, **body):
    payload = {
        "version_id": version_id,
        "respondent_name": "Ramesh Kumar",
        "respondent_mobile": "9876543210",
        "consent": True,
        **body,
    }
    return client.post("/api/responses", json=payload, headers=headers)


def _answer(client, headers, rid, qid, value, **extra):
    return client.put(
        f"/api/responses/{rid}/answers/{qid}", json={"value": value, **extra}, headers=headers
    )


def test_create_response(client, survey_setup, surveyor_headers, surveyor_user):
    survey, version, _qs = survey_setup
    res = _start(client, surveyor_headers, version.id)
    assert res.status_code == 201, res.text
    body = res.json()
    assert body["public_id"] == f"R-{body['id']:04d}"
    assert body["survey_id"] == survey.id
    assert body["version_id"] == version.id
    assert body["version_name"] == version.version_name
    assert body["surveyor"] == {"id": surveyor_user.id, "name": surveyor_user.name}
    assert body["status"] == "in_progress"
    assert body["consent"] is True
    assert body["ai_mode_used"] is False
    assert body["submitted_at"] is None
    assert body["started_at"].endswith("Z")
    assert body["answers"] == []


@pytest.mark.parametrize("mobile", ["5876543210", "987654321", "98765432100", "98765abcde"])
def test_create_rejects_bad_mobile(client, survey_setup, surveyor_headers, mobile):
    res = _start(client, surveyor_headers, survey_setup[1].id, respondent_mobile=mobile)
    assert res.status_code == 422


def test_create_requires_consent(client, survey_setup, surveyor_headers):
    res = _start(client, surveyor_headers, survey_setup[1].id, consent=False)
    assert res.status_code == 422
    assert res.json()["detail"] == "consent is required"


def test_create_version_checks(client, db, factories, survey_setup, surveyor_headers, admin_headers):
    survey = survey_setup[0]
    assert _start(client, surveyor_headers, 999).status_code == 404
    draft = factories.make_version(db, survey, version_number=2)
    assert _start(client, surveyor_headers, draft.id).status_code == 409
    _s, unassigned, _q = factories.make_published_survey(db)
    assert _start(client, surveyor_headers, unassigned.id).status_code == 403
    assert _start(client, admin_headers, survey_setup[1].id).status_code == 403


def test_get_response_owner_or_admin(client, db, factories, survey_setup, surveyor_headers, admin_headers, settings):
    rid = _start(client, surveyor_headers, survey_setup[1].id).json()["id"]
    assert client.get(f"/api/responses/{rid}", headers=surveyor_headers).status_code == 200
    assert client.get(f"/api/responses/{rid}", headers=admin_headers).status_code == 200
    other = factories.make_user(db)
    res = client.get(f"/api/responses/{rid}", headers=auth_headers(other, settings))
    assert res.status_code == 403
    assert client.get("/api/responses/999", headers=admin_headers).status_code == 404


def test_upsert_answer_and_ai_mode(client, survey_setup, surveyor_headers):
    _s, version, (q1, q2, _q3, _q4) = survey_setup
    rid = _start(client, surveyor_headers, version.id).json()["id"]
    res = _answer(client, surveyor_headers, rid, q1.id, {"option_id": "yes"})
    assert res.status_code == 200
    body = res.json()
    assert body["question_id"] == q1.id
    assert body["value"] == {"option_id": "yes"}
    assert body["source"] == "manual"
    assert body["attempts"] == 0
    assert body["updated_at"].endswith("Z")

    res = _answer(
        client, surveyor_headers, rid, q2.id, {"option_ids": ["a", "b"]},
        source="ai", transcript="a and b", confidence=0.9, attempts=1,
    )
    assert res.status_code == 200
    assert res.json()["confidence"] == 0.9

    # overwrite q1
    _answer(client, surveyor_headers, rid, q1.id, {"option_id": "no"}, source="ai_confirmed")
    full = client.get(f"/api/responses/{rid}", headers=surveyor_headers).json()
    assert full["ai_mode_used"] is True
    answers = {a["question_id"]: a for a in full["answers"]}
    assert answers[q1.id]["value"] == {"option_id": "no"}
    assert answers[q1.id]["source"] == "ai_confirmed"
    assert answers[q2.id]["transcript"] == "a and b"


def test_null_value_deletes_answer(client, survey_setup, surveyor_headers):
    _s, version, (q1, *_rest) = survey_setup
    rid = _start(client, surveyor_headers, version.id).json()["id"]
    _answer(client, surveyor_headers, rid, q1.id, {"option_id": "yes"})
    res = _answer(client, surveyor_headers, rid, q1.id, None)
    assert res.status_code == 200
    assert res.json()["value"] is None
    assert client.get(f"/api/responses/{rid}", headers=surveyor_headers).json()["answers"] == []


@pytest.mark.parametrize(
    "qidx,value",
    [
        (0, {"option_id": "maybe"}),
        (0, {"option_ids": ["yes"]}),
        (0, {"option_id": ["yes"]}),
        (1, {"option_ids": []}),
        (1, {"option_ids": ["a", "zzz"]}),
        (1, {"option_id": "a"}),
        (1, {"option_ids": ["a", "a"]}),
    ],
)
def test_invalid_answer_values_are_422(client, survey_setup, surveyor_headers, qidx, value):
    _s, version, qs = survey_setup
    rid = _start(client, surveyor_headers, version.id).json()["id"]
    assert _answer(client, surveyor_headers, rid, qs[qidx].id, value).status_code == 422


def test_answer_errors(client, db, factories, survey_setup, surveyor_headers, settings):
    _s, version, (q1, *_rest) = survey_setup
    rid = _start(client, surveyor_headers, version.id).json()["id"]
    _s2, _v2, foreign_qs = factories.make_published_survey(db)
    assert _answer(client, surveyor_headers, rid, foreign_qs[0].id, {"option_id": "a"}).status_code == 404
    assert _answer(client, surveyor_headers, 999, q1.id, {"option_id": "yes"}).status_code == 404
    other = factories.make_user(db)
    res = _answer(client, auth_headers(other, settings), rid, q1.id, {"option_id": "yes"})
    assert res.status_code == 403
    bad_source = _answer(client, surveyor_headers, rid, q1.id, {"option_id": "yes"}, source="x")
    assert bad_source.status_code == 422


def test_submit_rejects_missing_required_visible(client, survey_setup, surveyor_headers):
    _s, version, (q1, q2, _q3, q4) = survey_setup
    rid = _start(client, surveyor_headers, version.id).json()["id"]
    _answer(client, surveyor_headers, rid, q1.id, {"option_id": "yes"})
    _answer(client, surveyor_headers, rid, q4.id, {"option_id": "no"})
    res = client.post(f"/api/responses/{rid}/submit", headers=surveyor_headers)
    assert res.status_code == 422
    assert res.json()["detail"] == "Missing required answers: Q2"


def test_submit_ignores_and_deletes_hidden_answers(client, survey_setup, surveyor_headers):
    _s, version, (q1, q2, q3, q4) = survey_setup
    rid = _start(client, surveyor_headers, version.id).json()["id"]
    # answer the branch, then flip Q1 to "no" which hides Q2 and Q3 (nested)
    _answer(client, surveyor_headers, rid, q1.id, {"option_id": "yes"})
    _answer(client, surveyor_headers, rid, q2.id, {"option_ids": ["b"]}, source="ai", confidence=0.9, attempts=1)
    _answer(client, surveyor_headers, rid, q3.id, {"option_id": "yes"})
    _answer(client, surveyor_headers, rid, q1.id, {"option_id": "no"})
    _answer(client, surveyor_headers, rid, q4.id, {"option_id": "yes"})

    res = client.post(f"/api/responses/{rid}/submit", headers=surveyor_headers)
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["status"] == "submitted"
    assert body["public_id"] == f"R-{rid:04d}"
    assert body["answers_count"] == 2
    assert body["ai_mode_used"] is True
    assert body["submitted_at"].endswith("Z")
    assert isinstance(body["duration_seconds"], int)

    full = client.get(f"/api/responses/{rid}", headers=surveyor_headers).json()
    assert {a["question_id"] for a in full["answers"]} == {q1.id, q4.id}
    assert full["status"] == "submitted"


def test_nested_visibility_requires_grandchild(client, survey_setup, surveyor_headers):
    _s, version, (q1, q2, _q3, q4) = survey_setup
    rid = _start(client, surveyor_headers, version.id).json()["id"]
    _answer(client, surveyor_headers, rid, q1.id, {"option_id": "yes"})
    _answer(client, surveyor_headers, rid, q2.id, {"option_ids": ["a", "b"]})
    _answer(client, surveyor_headers, rid, q4.id, {"option_id": "yes"})
    res = client.post(f"/api/responses/{rid}/submit", headers=surveyor_headers)
    assert res.status_code == 422
    assert res.json()["detail"] == "Missing required answers: Q3"


def test_optional_questions_not_required(client, db, factories, surveyor_user, surveyor_headers):
    survey = factories.make_survey(db, status="active")
    version = factories.make_version(db, survey, status="published")
    factories.make_question(db, version, position=1, required=False)
    factories.assign(db, surveyor_user, survey)
    rid = _start(client, surveyor_headers, version.id).json()["id"]
    assert client.post(f"/api/responses/{rid}/submit", headers=surveyor_headers).status_code == 200


def test_submitted_response_is_locked(client, survey_setup, surveyor_headers):
    _s, version, (q1, _q2, _q3, q4) = survey_setup
    rid = _start(client, surveyor_headers, version.id).json()["id"]
    _answer(client, surveyor_headers, rid, q1.id, {"option_id": "no"})
    _answer(client, surveyor_headers, rid, q4.id, {"option_id": "no"})
    assert client.post(f"/api/responses/{rid}/submit", headers=surveyor_headers).status_code == 200
    assert _answer(client, surveyor_headers, rid, q1.id, {"option_id": "yes"}).status_code == 409
    assert _answer(client, surveyor_headers, rid, q1.id, None).status_code == 409
    assert client.post(f"/api/responses/{rid}/submit", headers=surveyor_headers).status_code == 409


def test_stats_today_after_submit(client, survey_setup, surveyor_headers):
    _s, version, (q1, _q2, _q3, q4) = survey_setup
    rid = _start(client, surveyor_headers, version.id).json()["id"]
    _answer(client, surveyor_headers, rid, q1.id, {"option_id": "no"})
    _answer(client, surveyor_headers, rid, q4.id, {"option_id": "no"})
    client.post(f"/api/responses/{rid}/submit", headers=surveyor_headers)
    assert client.get("/api/mobile/stats/today", headers=surveyor_headers).json() == {"responses_today": 1}
