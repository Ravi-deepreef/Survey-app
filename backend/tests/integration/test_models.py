import pytest
from sqlalchemy import inspect
from sqlalchemy.exc import IntegrityError

from app.models import Answer, Survey
from tests import factories as f

EXPECTED_TABLES = {
    "users",
    "survey_assignments",
    "access_requests",
    "settings",
    "surveys",
    "survey_versions",
    "questions",
    "responses",
    "answers",
    "analyses",
}


def test_all_tables_created(engine):
    assert EXPECTED_TABLES <= set(inspect(engine).get_table_names())


def test_survey_code_is_unique(db):
    f.make_survey(db, code="SRV-DUP1")
    db.add(Survey(code="SRV-DUP1", title="Other"))
    with pytest.raises(IntegrityError):
        db.commit()


def test_answer_unique_per_response_and_question(db):
    survey = f.make_survey(db)
    version = f.make_version(db, survey)
    q = f.make_question(db, version)
    surveyor = f.make_user(db)
    response = f.make_response(db, version, surveyor)
    f.make_answer(db, response, q, {"option_id": "a"})
    db.add(Answer(response_id=response.id, question_id=q.id, value={"option_id": "b"}))
    with pytest.raises(IntegrityError):
        db.commit()


def test_question_json_fields_roundtrip(db):
    version = f.make_version(db, f.make_survey(db))
    parent = f.make_question(db, version, position=1)
    child = f.make_question(
        db,
        version,
        position=2,
        type="multi_choice",
        options=[{"id": "x", "label": "X"}, {"id": "y", "label": "Y"}],
        condition={"question_id": parent.id, "operator": "equals", "option_id": "a"},
        section="Knowledge",
        correct_option_id="x",
    )
    db.expire_all()
    assert child.options[1] == {"id": "y", "label": "Y"}
    assert child.condition["question_id"] == parent.id
    assert child.section == "Knowledge"
    assert child.correct_option_id == "x"
    assert [q.position for q in version.questions] == [1, 2]


def test_defaults(db):
    user = f.make_user(db)
    survey = f.make_survey(db)
    version = f.make_version(db, survey)
    response = f.make_response(db, version, user)
    assert user.role == "surveyor"
    assert user.must_change_password is False
    assert user.created_at is not None
    assert survey.status == "draft"
    assert version.status == "draft"
    assert response.status == "in_progress"
    assert response.consent is False
    assert response.ai_mode_used is False
    assert response.started_at is not None


def test_invalid_enum_value_rejected(db):
    db.add(Survey(code="SRV-BAD1", title="t", status="archived"))
    with pytest.raises(IntegrityError):
        db.commit()


def test_assignment_links_user_and_survey(db):
    user = f.make_user(db)
    survey = f.make_survey(db)
    f.assign(db, user, survey)
    db.expire_all()
    assert [s.code for s in user.assigned_surveys] == [survey.code]
