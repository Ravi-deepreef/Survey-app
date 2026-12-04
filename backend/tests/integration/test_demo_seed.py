from collections import Counter
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import func, select

from app.demo_seed import seed_demo_responses
from app.models import Answer, Response, SurveyVersion, User
from app.services.results import duration_seconds
from app.services.visibility import visible_question_ids

NOW = datetime(2026, 11, 30, 12, 0, tzinfo=UTC)


@pytest.fixture
def demo_db(seeded_db):
    seed_demo_responses(seeded_db, n=50, seed=42, now=NOW)
    return seeded_db


def _responses(db):
    return list(db.scalars(select(Response).order_by(Response.id)))


def _count(db, model):
    return db.scalar(select(func.count()).select_from(model))


def _by_pos(db):
    version = db.scalar(select(SurveyVersion))
    return {q.position: q for q in version.questions}


def test_creates_n_responses_mostly_submitted(demo_db):
    rows = _responses(demo_db)
    assert len(rows) == 50
    submitted = [r for r in rows if r.status == "submitted"]
    assert 40 <= len(submitted) < 50  # ~90% submitted, a few in progress
    assert all(r.public_id and r.public_id.startswith("R-") for r in submitted)
    assert all(r.consent for r in rows)


def test_is_idempotent(demo_db):
    before = (_count(demo_db, Response), _count(demo_db, Answer))
    seed_demo_responses(demo_db, n=50, seed=42, now=NOW)
    seed_demo_responses(demo_db, n=50, seed=7, now=NOW)
    assert (_count(demo_db, Response), _count(demo_db, Answer)) == before


def test_is_deterministic(seeded_db, session_factory):
    seed_demo_responses(seeded_db, n=50, seed=42, now=NOW)
    first = [(r.respondent_name, r.respondent_mobile, r.status) for r in _responses(seeded_db)]
    assert len(set(first)) > 30
    # Same seed on an equivalent call produces the same shape (names/mobiles/status).
    from app.demo_seed import _plan

    plan = _plan(50, 42, NOW)
    assert [(p["name"], p["mobile"], p["status"]) for p in plan] == first


def test_spread_over_surveyors_and_last_14_days(demo_db):
    rows = _responses(demo_db)
    names = {u.id: u.username for u in demo_db.scalars(select(User))}
    counts = Counter(names[r.surveyor_id] for r in rows)
    assert counts["anita.sharma"] > counts["rahul.verma"] > counts["priya.nair"] > 0
    for r in rows:
        started = r.started_at.replace(tzinfo=r.started_at.tzinfo or UTC)
        assert NOW - timedelta(days=14) <= started <= NOW


def test_answers_respect_visibility(demo_db):
    for r in _responses(demo_db):
        qs = r.version.questions
        values = {a.question_id: a.value for a in r.answers}
        visible = visible_question_ids(qs, values)
        assert set(values) <= visible, f"{r.respondent_name} answered a hidden question"
        if r.status == "submitted":
            required = {q.id for q in qs if q.required and q.id in visible}
            assert required <= set(values)


def test_answer_values_are_valid_options(demo_db):
    q = _by_pos(demo_db)
    by_id = {qq.id: qq for qq in q.values()}
    for a in demo_db.scalars(select(Answer)):
        question = by_id[a.question_id]
        ids = {o["id"] for o in question.options}
        if question.type == "multi_choice":
            assert a.value["option_ids"] and set(a.value["option_ids"]) <= ids
        else:
            assert a.value["option_id"] in ids


def test_distribution_sanity(demo_db):
    q = _by_pos(demo_db)
    submitted = [r for r in _responses(demo_db) if r.status == "submitted"]
    q1 = [a.value["option_id"] for r in submitted for a in r.answers if a.question_id == q[1].id]
    yes = q1.count("q1_yes") / len(q1)
    assert 0.5 <= yes <= 0.75
    q5 = [a.value["option_id"] for r in submitted for a in r.answers if a.question_id == q[5].id]
    assert 0.25 <= q5.count("q5_yes") / len(q5) <= 0.5
    q3 = Counter(a.value["option_id"] for r in submitted for a in r.answers if a.question_id == q[3].id)
    assert q3.most_common(1)[0][0] == "q3_true"


def test_sources_transcripts_confidence(demo_db):
    q = _by_pos(demo_db)
    answers = list(demo_db.scalars(select(Answer)))
    src = Counter(a.source for a in answers)
    total = len(answers)
    assert 0.65 <= src["ai"] / total <= 0.85
    assert 0.05 <= src["ai_confirmed"] / total <= 0.2
    assert src["manual"] > 0
    confirmed_q = Counter(a.question_id for a in answers if a.source == "ai_confirmed")
    knowledge = confirmed_q[q[3].id] + confirmed_q[q[4].id]
    assert knowledge > sum(confirmed_q.values()) / 2  # concentrated on Q3/Q4
    for a in answers:
        if a.source == "ai":
            assert a.transcript and 0.75 <= a.confidence <= 0.98
        elif a.source == "ai_confirmed":
            assert a.transcript and 0.35 <= a.confidence <= 0.65
        else:
            assert a.confidence is None
    for r in _responses(demo_db):
        assert r.ai_mode_used == any(a.source != "manual" for a in r.answers)


def test_quality_flags_present(demo_db):
    rows = _responses(demo_db)
    for r in rows:
        assert r.respondent_mobile and len(r.respondent_mobile) == 10
        assert r.respondent_mobile.isdigit() and r.respondent_mobile[0] in "6789"
    mobiles = Counter(r.respondent_mobile for r in rows)
    assert sum(1 for n in mobiles.values() if n > 1) == 2
    durations = [d for r in rows if (d := duration_seconds(r)) is not None]
    assert sum(d < 120 for d in durations) == 3
    normal = [d for d in durations if d >= 120]
    assert sum(240 <= d <= 540 for d in normal) / len(normal) >= 0.8


def test_results_endpoint_shows_demo_data(demo_db, client, admin_headers):
    res = client.get("/api/surveys/1/results", headers=admin_headers)
    assert res.status_code == 200, res.text
    kpis = res.json()["kpis"]
    assert kpis["total_responses"] >= 40
    assert kpis["ai_captured_pct"] > 70
    assert kpis["surveyor_confirmations"] > 0


def test_seed_main_demo_flag(monkeypatch, engine, session_factory):
    import app.db as app_db
    from app.seed import main

    monkeypatch.setattr(app_db, "SessionLocal", session_factory)
    monkeypatch.setattr(app_db, "init_db", lambda: None)
    main([])
    with session_factory() as s:
        assert _count(s, Response) == 0
    main(["--demo"])
    main(["--demo"])
    with session_factory() as s:
        assert _count(s, Response) == 50


def test_demo_responses_use_v1(demo_db):
    # Demo answers cover Q1-Q8, so they go into v1 (v2 adds the open question Q9).
    v1 = demo_db.scalar(select(SurveyVersion).where(SurveyVersion.version_number == 1))
    assert {r.version_id for r in _responses(demo_db)} == {v1.id}
