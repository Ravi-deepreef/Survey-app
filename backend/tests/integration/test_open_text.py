"""Open-ended questions (``open_text``): the answer is free text, typed or spoken."""

from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select, text

from app.db import init_db, make_engine
from app.models import Answer, Question
from app.services import ai_interpret
from app.services.gemini import get_gemini

YES_NO = [{"id": "yes", "label": "Yes"}, {"id": "no", "label": "No"}]


@pytest.fixture
def open_setup(db, factories, surveyor_user):
    survey, version, _ = factories.make_published_survey(db, n_questions=0)
    q1 = factories.make_question(db, version, position=1, options=YES_NO)
    q2 = factories.make_question(
        db, version, position=2, type="open_text", options=[], text="What did you use it for?"
    )
    factories.assign(db, surveyor_user, survey)
    return survey, version, q1, q2


def _start(client, headers, version_id):
    body = {
        "version_id": version_id,
        "respondent_name": "Ramesh Kumar",
        "respondent_mobile": "9876543210",
        "consent": True,
    }
    return client.post("/api/responses", json=body, headers=headers).json()["id"]


def _answer(client, headers, rid, qid, value, **extra):
    return client.put(
        f"/api/responses/{rid}/answers/{qid}", json={"value": value, **extra}, headers=headers
    )


# --- database -------------------------------------------------------------------


def test_old_database_is_upgraded_to_accept_open_text(tmp_path):
    # Databases created before open_text have a CHECK that only allows the two choice types.
    url = f"sqlite:///{tmp_path / 'old.db'}"
    fresh = make_engine(f"sqlite:///{tmp_path / 'fresh.db'}")
    init_db(fresh)
    with fresh.connect() as c:
        ddl = c.execute(text("SELECT sql FROM sqlite_master WHERE name='questions'")).scalar()
    fresh.dispose()
    assert "'open_text'" in ddl
    old_ddl = ddl.replace(", 'open_text'", "")
    old = make_engine(url)
    with old.begin() as c:
        c.exec_driver_sql("CREATE TABLE survey_versions (id INTEGER PRIMARY KEY)")
        c.exec_driver_sql(old_ddl)
        c.exec_driver_sql("INSERT INTO survey_versions (id) VALUES (1)")
        c.exec_driver_sql(
            "INSERT INTO questions (version_id, position, text, type, required, options) "
            "VALUES (1, 1, 'Old?', 'single_choice', 1, '[]')"
        )
    with pytest.raises(Exception):
        with old.begin() as c:
            c.exec_driver_sql(
                "INSERT INTO questions (version_id, position, text, type, required, options) "
                "VALUES (1, 2, 'New?', 'open_text', 1, '[]')"
            )

    init_db(old)
    init_db(old)  # idempotent

    with old.begin() as c:
        c.exec_driver_sql(
            "INSERT INTO questions (version_id, position, text, type, required, options) "
            "VALUES (1, 2, 'New?', 'open_text', 1, '[]')"
        )
        assert [r[0] for r in c.exec_driver_sql("SELECT text FROM questions ORDER BY id")] == [
            "Old?",
            "New?",
        ]
        assert c.exec_driver_sql("PRAGMA integrity_check").scalar() == "ok"
    with pytest.raises(Exception), old.begin() as c:
        c.exec_driver_sql(
            "INSERT INTO questions (version_id, position, text, type, required, options) "
            "VALUES (1, 3, 'Bad?', 'essay', 1, '[]')"
        )
    old.dispose()


# --- builder (questions API) ------------------------------------------------------


def _put(client, headers, vid, questions):
    return client.put(
        f"/api/versions/{vid}/questions", json={"questions": questions}, headers=headers
    )


def test_open_text_question_can_be_saved_without_options(client, db, factories, admin_headers):
    survey = factories.make_survey(db)
    v = factories.make_version(db, survey, status="draft")
    res = _put(
        client,
        admin_headers,
        v.id,
        [
            {"id": -1, "text": "Loan taken?", "type": "single_choice", "options": YES_NO},
            {
                "id": -2,
                "text": "What did you use your last loan for?",
                "type": "open_text",
                "options": [],
                "condition": {"question_id": -1, "operator": "equals", "option_id": "yes"},
            },
        ],
    )
    assert res.status_code == 200, res.text
    q = res.json()["questions"][1]
    assert q["type"] == "open_text"
    assert q["options"] == []
    assert q["correct_option_id"] is None
    assert q["condition"]["option_id"] == "yes"


@pytest.mark.parametrize(
    "question, detail",
    [
        ({"type": "single_choice", "options": []}, "at least one option"),
        ({"type": "open_text", "options": YES_NO}, "cannot have options"),
        ({"type": "open_text", "options": [], "correct_option_id": "yes"}, "is not an option"),
    ],
)
def test_options_rules_per_type(client, db, factories, admin_headers, question, detail):
    v = factories.make_version(db, factories.make_survey(db), status="draft")
    res = _put(client, admin_headers, v.id, [{"id": -1, "text": "Q?", **question}])
    assert res.status_code == 422
    assert detail in res.text


def test_open_text_cannot_be_a_condition_parent(client, db, factories, admin_headers):
    v = factories.make_version(db, factories.make_survey(db), status="draft")
    res = _put(
        client,
        admin_headers,
        v.id,
        [
            {"id": -1, "text": "Why?", "type": "open_text", "options": []},
            {
                "id": -2,
                "text": "Then?",
                "type": "single_choice",
                "options": YES_NO,
                "condition": {"question_id": -1, "operator": "equals", "option_id": "x"},
            },
        ],
    )
    assert res.status_code == 422
    assert "open-ended" in res.json()["detail"]


# --- answers ----------------------------------------------------------------------


def test_text_answer_is_saved_trimmed_and_submitted(client, open_setup, surveyor_headers):
    _, version, q1, q2 = open_setup
    rid = _start(client, surveyor_headers, version.id)
    assert _answer(client, surveyor_headers, rid, q1.id, {"option_id": "yes"}).status_code == 200
    res = _answer(
        client,
        surveyor_headers,
        rid,
        q2.id,
        {"text": "  I took it to buy seeds and fertilizer.  "},
        source="ai",
        transcript="I took it to buy seeds and fertilizer.",
        confidence=0.9,
    )
    assert res.status_code == 200, res.text
    assert res.json()["value"] == {"text": "I took it to buy seeds and fertilizer."}
    assert res.json()["transcript"] == "I took it to buy seeds and fertilizer."
    assert client.post(f"/api/responses/{rid}/submit", headers=surveyor_headers).status_code == 200


def test_hindi_text_answer(client, open_setup, surveyor_headers):
    _, version, _, q2 = open_setup
    rid = _start(client, surveyor_headers, version.id)
    res = _answer(client, surveyor_headers, rid, q2.id, {"text": "मैंने बीज और खाद खरीदने के लिए लिया था।"})
    assert res.json()["value"] == {"text": "मैंने बीज और खाद खरीदने के लिए लिया था।"}


@pytest.mark.parametrize(
    "value",
    [{"text": ""}, {"text": "   "}, {"text": 5}, {"option_id": "yes"}, {"text": "a", "x": 1}, {"text": "a" * 1001}],
)
def test_invalid_text_answers_are_422(client, open_setup, surveyor_headers, value):
    _, version, _, q2 = open_setup
    rid = _start(client, surveyor_headers, version.id)
    assert _answer(client, surveyor_headers, rid, q2.id, value).status_code == 422


def test_text_answer_rejected_on_choice_question(client, open_setup, surveyor_headers):
    _, version, q1, _ = open_setup
    rid = _start(client, surveyor_headers, version.id)
    assert _answer(client, surveyor_headers, rid, q1.id, {"text": "yes"}).status_code == 422


def test_required_open_question_blocks_submit(client, open_setup, surveyor_headers):
    _, version, q1, _ = open_setup
    rid = _start(client, surveyor_headers, version.id)
    _answer(client, surveyor_headers, rid, q1.id, {"option_id": "no"})
    assert client.post(f"/api/responses/{rid}/submit", headers=surveyor_headers).status_code == 422


# --- AI interpret -------------------------------------------------------------------


def _interpret(client, headers, qid, language="en"):
    return client.post(
        "/api/ai/interpret",
        headers=headers,
        data={"question_id": str(qid), "language": language},
        files={"audio": ("a.m4a", b"fakeaudio", "audio/mp4")},
    )


def test_interpret_open_text_returns_the_transcript_as_the_answer(
    client, fake_gemini, open_setup, surveyor_headers
):
    client.app.dependency_overrides[get_gemini] = lambda: fake_gemini
    q2 = open_setup[3]
    fake_gemini.interpret_results.append(
        {
            "transcript": "I took it to buy seeds and fertilizer.",
            "value": None,
            "confidence": 0.92,
            "needs_clarification": False,
            "reason": "Clear answer",
        }
    )
    res = _interpret(client, surveyor_headers, q2.id)
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["transcript"] == "I took it to buy seeds and fertilizer."
    assert body["value"] == {"text": "I took it to buy seeds and fertilizer."}
    assert body["needs_clarification"] is False
    ((_, kw),) = fake_gemini.calls
    assert kw["schema"] == ai_interpret.response_schema(q2)
    assert "option" not in str(kw["schema"]["properties"]["value"])
    assert "open-ended" in kw["prompt"]
    assert "What did you use it for?" in kw["prompt"]


def test_interpret_open_text_hindi_keeps_devanagari(client, fake_gemini, open_setup, surveyor_headers):
    client.app.dependency_overrides[get_gemini] = lambda: fake_gemini
    q2 = open_setup[3]
    fake_gemini.interpret_results.append(
        {
            "transcript": "मैंने बीज और खाद खरीदने के लिए लिया था।",
            "value": None,
            "confidence": 0.9,
            "needs_clarification": False,
            "reason": "",
        }
    )
    res = _interpret(client, surveyor_headers, q2.id, language="hi")
    assert res.json()["value"] == {"text": "मैंने बीज और खाद खरीदने के लिए लिया था।"}
    assert "Devanagari" in fake_gemini.calls[0][1]["prompt"]


def test_interpret_open_text_silence_needs_clarification(
    client, fake_gemini, open_setup, surveyor_headers
):
    client.app.dependency_overrides[get_gemini] = lambda: fake_gemini
    fake_gemini.interpret_results.append(
        {"transcript": "  ", "value": None, "confidence": 0.8, "needs_clarification": False, "reason": ""}
    )
    body = _interpret(client, surveyor_headers, open_setup[3].id).json()
    assert body["value"] is None
    assert body["needs_clarification"] is True


# --- results / CSV ------------------------------------------------------------------


def test_results_and_csv_show_text_answers(
    client, db, factories, open_setup, surveyor_user, admin_headers
):
    survey, version, q1, q2 = open_setup
    texts = ["Seeds and fertilizer", "To buy a buffalo"]
    start = datetime(2026, 12, 1, 10, 0, tzinfo=UTC)
    for i, t in enumerate(texts):
        at = start + timedelta(hours=i)
        r = factories.make_response(
            db, version, surveyor_user, status="submitted", started_at=at, submitted_at=at
        )
        factories.make_answer(db, r, q1, {"option_id": "yes"})
        factories.make_answer(db, r, q2, {"text": t})
    res = client.get(f"/api/surveys/{survey.id}/results", headers=admin_headers)
    assert res.status_code == 200, res.text
    q = next(x for x in res.json()["questions"] if x["question_id"] == q2.id)
    assert q["type"] == "open_text"
    assert q["options"] == []
    assert q["n_asked"] == 2
    assert q["pct_correct"] is None
    assert q["text_answers"] == list(reversed(texts))  # newest first
    choice = next(x for x in res.json()["questions"] if x["question_id"] == q1.id)
    assert "text_answers" not in choice

    csv = client.get(f"/api/surveys/{survey.id}/export.csv", headers=admin_headers).text
    assert "Seeds and fertilizer" in csv
    assert "To buy a buffalo" in csv


def test_stored_text_answer_roundtrip(db, open_setup, factories, surveyor_user):
    _, version, _, q2 = open_setup
    r = factories.make_response(db, version, surveyor_user)
    factories.make_answer(db, r, q2, {"text": "x"})
    db.expire_all()
    a = db.scalar(select(Answer).where(Answer.question_id == q2.id))
    assert a.value == {"text": "x"}
    assert db.get(Question, q2.id).options == []
