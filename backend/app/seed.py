"""Demo seed data (PROJECT_CONTEXT §15). Idempotent: safe to run repeatedly.

Usage: ``python -m app.seed`` (from ``backend/``).
"""

from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.models import Question, Setting, Survey, SurveyVersion, User
from app.security import hash_password
from app.services.surveys import _copy_questions

SURVEYOR_PASSWORD = "survey123"
SURVEYORS = [
    {"username": "anita.sharma", "name": "Anita Sharma", "region": "Khordha"},
    {"username": "rahul.verma", "name": "Rahul Verma", "region": "Khordha"},
    {"username": "priya.nair", "name": "Priya Nair", "region": "Khordha"},
    # Hindi demo login (username and name in Devanagari).
    {"username": "सुनीता", "name": "सुनीता देवी", "region": "Khordha"},
]

SURVEY_CODE = "SRV-NAB1"
SURVEY_TITLE = "NABARD – Financial Knowledge (Section XIII)"
SURVEY_DESCRIPTION = "Financial awareness, financial knowledge and credit in kind."
INTRO_SCRIPT = (
    "Namaste. I am a surveyor from the NABARD field team. This short survey about "
    "financial awareness takes about 7 minutes. Your answers are confidential."
)
VERSION_NAME = "v1.0 – initial"

# v2 = v1 unchanged + one open-ended question at the end (answered in the respondent's words).
OPEN_VERSION_NAME = "v1.1 – open question"
OPEN_QUESTION = {
    "text": "What did you use your last loan for?",
    "type": "open_text",
    "section": "Your views",
}

_TRUE_FALSE_DK = [("true", "True"), ("false", "False"), ("dk", "Don't know")]
_YES_NO = [("yes", "Yes"), ("no", "No")]

# ``parent``: 1-based position of the parent question; ids resolve after insert.
QUESTIONS = [
    {
        "text": "Have you been exposed to any financial awareness sessions in the past 3 years?",
        "type": "single_choice",
        "options": _YES_NO,
        "section": "Financial awareness",
    },
    {
        "text": "Who organized these sessions? (multiple allowed)",
        "type": "multi_choice",
        "options": [
            ("ngo", "NGOs"),
            ("flc", "Financial literacy centres"),
            ("bank", "Banks / co-ops / MFIs"),
            ("govt", "Govt agencies"),
            ("school", "School / College"),
            ("other", "Any other"),
        ],
        "section": "Financial awareness",
        "parent": (1, "q1_yes"),
    },
    {
        "text": "An investment with high risk is likely to give a high return.",
        "type": "single_choice",
        "options": _TRUE_FALSE_DK,
        "section": "Knowledge",
        "correct": "q3_true",
    },
    {
        "text": "High inflation means that the cost of living is rising rapidly.",
        "type": "single_choice",
        "options": _TRUE_FALSE_DK,
        "section": "Knowledge",
        "correct": "q4_true",
    },
    {
        "text": "Was any loan taken in kind?",
        "type": "single_choice",
        "options": _YES_NO,
        "section": "Credit in kind",
    },
    {
        "text": "What was the nature of the loan? (multiple allowed)",
        "type": "multi_choice",
        "options": [
            ("fert", "Fertilizers"),
            ("seeds", "Seeds"),
            ("feed", "Livestock feed"),
            ("equip", "Farm equipment"),
            ("other", "Any other"),
        ],
        "section": "Credit in kind",
        "parent": (5, "q5_yes"),
    },
    {
        "text": "What was the amount of the loan?",
        "type": "single_choice",
        "options": [
            ("lt10k", "< ₹10k"),
            ("10k_50k", "₹10k–50k"),
            ("50k_1l", "₹50k–1L"),
            ("gt1l", "> ₹1L"),
        ],
        "section": "Credit in kind",
        "parent": (5, "q5_yes"),
    },
    {
        "text": "What is the mode of repayment?",
        "type": "single_choice",
        "options": [
            ("share", "Share in output"),
            ("cash", "Cash"),
            ("labour", "Labour"),
            ("other", "Any other"),
        ],
        "section": "Credit in kind",
        "parent": (5, "q5_yes"),
    },
]


def _get_or_create_user(db: Session, *, username: str, password: str, **fields) -> User:
    user = db.scalar(select(User).where(User.username == username))
    if user is None:
        user = User(username=username, password_hash=hash_password(password), **fields)
        db.add(user)
        db.flush()
    return user


def _seed_settings(db: Session, settings: Settings) -> None:
    defaults = {
        "workspace_name": settings.workspace_name,
        "workspace_region": settings.workspace_region,
        "confidence_threshold": "0.7",
        "gemini_model": settings.gemini_model,
    }
    for key, value in defaults.items():
        if db.get(Setting, key) is None:
            db.add(Setting(key=key, value=value))


def _seed_survey(db: Session, surveyors: list[User]) -> Survey:
    survey = db.scalar(select(Survey).where(Survey.code == SURVEY_CODE))
    if survey is None:
        survey = Survey(
            code=SURVEY_CODE,
            title=SURVEY_TITLE,
            description=SURVEY_DESCRIPTION,
            intro_script=INTRO_SCRIPT,
            status="active",
        )
        db.add(survey)
        db.flush()
        version = SurveyVersion(
            survey_id=survey.id,
            version_number=1,
            version_name=VERSION_NAME,
            status="published",
            published_at=datetime.now(UTC),
        )
        db.add(version)
        db.flush()
        created: list[Question] = []
        for pos, spec in enumerate(QUESTIONS, start=1):
            condition = None
            if "parent" in spec:
                parent_pos, option_id = spec["parent"]
                condition = {
                    "question_id": created[parent_pos - 1].id,
                    "operator": "equals",
                    "option_id": option_id,
                }
            q = Question(
                version_id=version.id,
                position=pos,
                text=spec["text"],
                type=spec["type"],
                required=True,
                options=[{"id": f"q{pos}_{oid}", "label": label} for oid, label in spec["options"]],
                condition=condition,
                section=spec["section"],
                correct_option_id=spec.get("correct"),
            )
            db.add(q)
            db.flush()
            created.append(q)
    for user in surveyors:
        if user not in survey.assigned_surveyors:
            survey.assigned_surveyors.append(user)
    return survey


def _ensure_open_question(db: Session, survey: Survey) -> None:
    """Publish v2 (latest published questions + the open question) if it isn't there yet.

    Skipped while the survey has a draft, so an admin's unpublished edits are never touched.
    """
    db.refresh(survey)  # read the versions as stored, not a cached list
    if any(v.status == "draft" for v in survey.versions):
        return
    latest = [v for v in survey.versions if v.status == "published"][-1]
    if any(q.text == OPEN_QUESTION["text"] for q in latest.questions):
        return
    version = SurveyVersion(
        survey_id=survey.id,
        version_number=max(v.version_number for v in survey.versions) + 1,
        version_name=OPEN_VERSION_NAME,
        status="published",
        published_at=datetime.now(UTC),
    )
    id_map = _copy_questions(latest.questions, version)
    version.questions.append(
        Question(position=len(latest.questions) + 1, required=True, options=[], **OPEN_QUESTION)
    )
    db.add(version)
    db.flush()
    for old in latest.questions:
        if old.condition:
            parent = id_map[old.condition["question_id"]]
            id_map[old.id].condition = {**old.condition, "question_id": parent.id}
    db.flush()
    db.refresh(survey)


def seed(db: Session, settings: Settings | None = None) -> None:
    settings = settings or get_settings()
    _get_or_create_user(
        db,
        username=settings.admin_username,
        name="Admin",
        role="admin",
        password=settings.admin_password,
    )
    surveyors = [
        _get_or_create_user(
            db,
            role="surveyor",
            password=SURVEYOR_PASSWORD,
            **s,
        )
        for s in SURVEYORS
    ]
    _seed_settings(db, settings)
    survey = _seed_survey(db, surveyors)
    db.flush()
    _ensure_open_question(db, survey)
    db.commit()


def main(argv: list[str] | None = None) -> None:
    """``python -m app.seed [--demo]``; ``--demo`` also adds ~50 demo responses (issue #38)."""
    import sys

    from app.db import SessionLocal, init_db

    demo = "--demo" in (sys.argv[1:] if argv is None else argv)
    init_db()
    with SessionLocal() as db:
        seed(db)
        print(f"Seeded admin, {len(SURVEYORS)} surveyors and survey {SURVEY_CODE} (v2 has Q9).")
        if demo:
            from app.demo_seed import seed_demo_responses

            print(f"Added {seed_demo_responses(db)} demo responses.")


if __name__ == "__main__":
    main()
