"""Shared dataset for results / quality-flag / analysis tests.

Survey SRV-RES1, published v1.0:
  Q1 single (Yes/No), Q2 multi shown only when Q1 = Yes, Q3 single with correct "True".

Responses (NOW = 2026-11-30 12:00Z):
  r1 Anita  submitted NOW-1d  300s  Q1 yes(ai)   Q2 ngo+bank(ai_confirmed) Q3 true(manual)
  r2 Anita  submitted NOW-2d   60s  Q1 yes(man)  Q2 bank(ai)               Q3 false(ai)
  r3 Rahul  submitted NOW-10d 100s  Q1 no(ai)    Q2 ngo(manual, HIDDEN)    Q3 true(ai_confirmed)
  r4 Rahul  in_progress started NOW-3h  Q1 yes(manual)
r1 and r3 share the mobile 9876543210.
"""

from datetime import UTC, datetime, timedelta

from tests import factories as f

NOW = datetime(2026, 11, 30, 12, 0, tzinfo=UTC)

Q1_OPTS = [{"id": "q1_yes", "label": "Yes"}, {"id": "q1_no", "label": "No"}]
Q2_OPTS = [{"id": "q2_ngo", "label": "NGOs"}, {"id": "q2_bank", "label": "Banks"}]
Q3_OPTS = [{"id": "q3_true", "label": "True"}, {"id": "q3_false", "label": "False"}]


def make_questions(db, version):
    q1 = f.make_question(
        db, version, position=1, text="Attended a session?", options=Q1_OPTS, section="Awareness"
    )
    q2 = f.make_question(
        db,
        version,
        position=2,
        text="Who organized it?",
        type="multi_choice",
        options=Q2_OPTS,
        condition={"question_id": q1.id, "operator": "equals", "option_id": "q1_yes"},
        section="Awareness",
    )
    q3 = f.make_question(
        db,
        version,
        position=3,
        text="High return means high risk?",
        options=Q3_OPTS,
        correct_option_id="q3_true",
        section="Knowledge",
    )
    return [q1, q2, q3]


def add_response(
    db,
    version,
    surveyor,
    answers,
    *,
    submitted_days_ago=None,
    duration=300,
    started_at=None,
    mobile="9000000000",
    name="Respondent",
    public_id=None,
):
    """``answers``: list of (question, value, source)."""
    if submitted_days_ago is not None:
        submitted_at = NOW - timedelta(days=submitted_days_ago)
        started_at = submitted_at - timedelta(seconds=duration)
        status = "submitted"
    else:
        submitted_at, status = None, "in_progress"
        started_at = started_at or NOW
    r = f.make_response(
        db,
        version,
        surveyor,
        respondent_name=name,
        respondent_mobile=mobile,
        status=status,
        started_at=started_at,
        submitted_at=submitted_at,
        public_id=public_id,
    )
    for q, value, source in answers:
        f.make_answer(db, r, q, value, source=source)
    return r


def build_dataset(db):
    survey = f.make_survey(db, status="active", code="SRV-RES1", title="Results test")
    v = f.make_version(db, survey, status="published", version_name="v1.0")
    q1, q2, q3 = make_questions(db, v)
    anita = f.make_user(db, username="anita.res", name="Anita Sharma")
    rahul = f.make_user(db, username="rahul.res", name="Rahul Verma")
    yes, no = {"option_id": "q1_yes"}, {"option_id": "q1_no"}
    r1 = add_response(
        db, v, anita,
        [
            (q1, yes, "ai"),
            (q2, {"option_ids": ["q2_ngo", "q2_bank"]}, "ai_confirmed"),
            (q3, {"option_id": "q3_true"}, "manual"),
        ],
        submitted_days_ago=1, duration=300, mobile="9876543210", name="Ramesh Kumar",
        public_id="R-0001",
    )  # fmt: skip
    r2 = add_response(
        db, v, anita,
        [
            (q1, yes, "manual"),
            (q2, {"option_ids": ["q2_bank"]}, "ai"),
            (q3, {"option_id": "q3_false"}, "ai"),
        ],
        submitted_days_ago=2, duration=60, mobile="9123456789", name="Lakshmi", public_id="R-0002",
    )  # fmt: skip
    r3 = add_response(
        db, v, rahul,
        [
            (q1, no, "ai"),
            (q2, {"option_ids": ["q2_ngo"]}, "manual"),
            (q3, {"option_id": "q3_true"}, "ai_confirmed"),
        ],
        submitted_days_ago=10, duration=100, mobile="9876543210", name="Sita", public_id="R-0003",
    )  # fmt: skip
    r4 = add_response(
        db, v, rahul, [(q1, yes, "manual")], started_at=NOW - timedelta(hours=3),
        mobile="9555555555", name="Pending", public_id="R-0004",
    )  # fmt: skip
    return {
        "survey": survey,
        "version": v,
        "questions": [q1, q2, q3],
        "anita": anita,
        "rahul": rahul,
        "responses": [r1, r2, r3, r4],
    }
