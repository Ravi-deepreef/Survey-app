from sqlalchemy import func, select

from app.models import Question, Setting, Survey, SurveyVersion, User
from app.security import verify_password
from app.seed import SURVEYORS, seed


def _count(db, model):
    return db.scalar(select(func.count()).select_from(model))


def test_seed_creates_admin_and_surveyors(seeded_db, settings):
    admin = seeded_db.scalar(select(User).where(User.role == "admin"))
    assert admin.username == "admin@survey.app"
    assert verify_password(settings.admin_password, admin.password_hash)
    surveyors = seeded_db.scalars(select(User).where(User.role == "surveyor")).all()
    assert {u.username for u in surveyors} == {
        "anita.sharma",
        "rahul.verma",
        "priya.nair",
        "सुनीता",
    }
    sunita = next(u for u in surveyors if u.username == "सुनीता")
    assert sunita.name == "सुनीता देवी"
    assert verify_password("survey123", sunita.password_hash)
    anita = next(u for u in surveyors if u.username == "anita.sharma")
    assert anita.name == "Anita Sharma"
    assert anita.region == "Khordha"
    assert verify_password("survey123", anita.password_hash)


def test_seed_creates_active_published_survey(seeded_db):
    survey = seeded_db.scalar(select(Survey).where(Survey.code == "SRV-NAB1"))
    assert survey.title == "NABARD – Financial Knowledge (Section XIII)"
    assert survey.status == "active"
    assert survey.intro_script.startswith("Namaste. I am a surveyor")
    [version] = survey.versions
    assert version.version_number == 1
    assert version.version_name == "v1.0 – initial"
    assert version.status == "published"
    assert version.published_at is not None


def test_seed_questions_sections_conditions(seeded_db):
    version = seeded_db.scalar(select(SurveyVersion))
    qs = version.questions
    assert [q.position for q in qs] == list(range(1, 9))
    q = {i + 1: qq for i, qq in enumerate(qs)}
    assert [o["id"] for o in q[1].options] == ["q1_yes", "q1_no"]
    assert q[2].type == "multi_choice" and len(q[2].options) == 6
    assert q[2].condition == {
        "question_id": q[1].id,
        "operator": "equals",
        "option_id": "q1_yes",
    }
    for n in (6, 7, 8):
        assert q[n].condition == {
            "question_id": q[5].id,
            "operator": "equals",
            "option_id": "q5_yes",
        }
    for n in (1, 3, 4, 5):
        assert q[n].condition is None
    assert q[3].correct_option_id == "q3_true"
    assert q[4].correct_option_id == "q4_true"
    assert {q[1].section, q[2].section} == {"Financial awareness"}
    assert {q[3].section, q[4].section} == {"Knowledge"}
    assert {q[n].section for n in (5, 6, 7, 8)} == {"Credit in kind"}
    assert q[6].type == "multi_choice"
    assert [o["label"] for o in q[7].options][0] == "< ₹10k"


def test_seed_assigns_survey_to_all_surveyors(seeded_db):
    survey = seeded_db.scalar(select(Survey).where(Survey.code == "SRV-NAB1"))
    assert {u.username for u in survey.assigned_surveyors} == {s["username"] for s in SURVEYORS}


def test_reseeding_an_existing_database_adds_a_new_demo_surveyor(seeded_db, settings):
    # The demo server keeps its database across redeploys: re-running the seed must add a
    # surveyor that is missing and assign SRV-NAB1, without touching anything else.
    sunita = seeded_db.scalar(select(User).where(User.username == "सुनीता"))
    survey = seeded_db.scalar(select(Survey).where(Survey.code == "SRV-NAB1"))
    survey.assigned_surveyors.remove(sunita)
    seeded_db.delete(sunita)
    seeded_db.commit()
    surveys_before = _count(seeded_db, Survey)

    seed(seeded_db, settings)

    sunita = seeded_db.scalar(select(User).where(User.username == "सुनीता"))
    assert sunita is not None and sunita.role == "surveyor"
    assert sunita in survey.assigned_surveyors
    assert _count(seeded_db, Survey) == surveys_before


def test_seed_writes_workspace_settings(seeded_db, settings):
    rows = {s.key: s.value for s in seeded_db.scalars(select(Setting))}
    assert rows["workspace_name"] == settings.workspace_name
    assert rows["confidence_threshold"] == "0.7"
    assert rows["gemini_model"] == settings.gemini_model


def test_seed_is_idempotent(seeded_db, settings):
    before = {m: _count(seeded_db, m) for m in (User, Survey, SurveyVersion, Question, Setting)}
    seed(seeded_db, settings)
    seed(seeded_db, settings)
    after = {m: _count(seeded_db, m) for m in before}
    assert before == after
    assert before[Question] == 8
