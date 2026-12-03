"""B5: prompt, response schema and validation for AI interpret."""

import pytest

from app.models import Setting
from app.services import ai_interpret as ai

SINGLE_OPTS = [{"id": "q1_yes", "label": "Yes"}, {"id": "q1_no", "label": "No"}]
MULTI_OPTS = [
    {"id": "q2_ngo", "label": "NGOs"},
    {"id": "q2_bank", "label": "Banks / co-ops / MFIs"},
    {"id": "q2_govt", "label": "Government agencies"},
]


@pytest.fixture
def single_q(db, factories):
    s = factories.make_survey(db)
    v = factories.make_version(db, s)
    return factories.make_question(
        db,
        v,
        text="Have you attended a financial awareness session?",
        options=SINGLE_OPTS,
    )


@pytest.fixture
def multi_q(db, factories):
    s = factories.make_survey(db)
    v = factories.make_version(db, s)
    return factories.make_question(
        db,
        v,
        text="Who organized the sessions?",
        type="multi_choice",
        options=MULTI_OPTS,
    )


def _raw(value, confidence=0.9, **kw):
    return {
        "transcript": kw.get("transcript", "yes"),
        "value": value,
        "confidence": confidence,
        "needs_clarification": kw.get("needs_clarification", False),
        "reason": kw.get("reason", "clear"),
    }


# --- prompt -----------------------------------------------------------------


def test_prompt_contains_question_text_type_and_every_option(multi_q):
    prompt = ai.build_prompt(multi_q)
    assert multi_q.text in prompt
    assert "multi_choice" in prompt
    for opt in MULTI_OPTS:
        assert opt["id"] in prompt
        assert opt["label"] in prompt


def test_prompt_instructs_synonyms_no_invented_ids_and_clarification(single_q):
    prompt = ai.build_prompt(single_q).lower()
    assert "transcribe" in prompt
    assert "haan" in prompt
    assert "never invent" in prompt
    assert "needs_clarification" in prompt
    assert "option_id" in prompt


# --- schema -----------------------------------------------------------------


def test_schema_single_choice_shape(single_q):
    schema = ai.response_schema(single_q)
    props = schema["properties"]
    assert set(props) == {
        "transcript",
        "value",
        "confidence",
        "needs_clarification",
        "reason",
    }
    assert props["transcript"]["type"] == "string"
    assert props["confidence"]["type"] == "number"
    assert props["needs_clarification"]["type"] == "boolean"
    assert props["value"]["nullable"] is True
    assert props["value"]["properties"]["option_id"]["enum"] == ["q1_yes", "q1_no"]
    assert set(schema["required"]) >= {
        "transcript",
        "value",
        "confidence",
        "needs_clarification",
    }


def test_schema_multi_choice_uses_option_ids_array(multi_q):
    value = ai.response_schema(multi_q)["properties"]["value"]
    ids = value["properties"]["option_ids"]
    assert ids["type"] == "array"
    assert ids["items"]["enum"] == ["q2_ngo", "q2_bank", "q2_govt"]


# --- validation -------------------------------------------------------------


def test_valid_single(db, single_q):
    out = ai.validate_result(single_q, _raw({"option_id": "q1_yes"}, 0.94), db=db)
    assert out["value"] == {"option_id": "q1_yes"}
    assert out["confidence"] == 0.94
    assert out["needs_clarification"] is False
    assert out["accepted"] is True
    assert out["transcript"] == "yes"


def test_valid_multi_dedupes(db, multi_q):
    raw = _raw({"option_ids": ["q2_ngo", "q2_bank", "q2_ngo"]}, 0.88)
    out = ai.validate_result(multi_q, raw, db=db)
    assert out["value"] == {"option_ids": ["q2_ngo", "q2_bank"]}
    assert out["accepted"] is True


def test_unknown_option_id_gives_null_and_zero_confidence(db, single_q):
    out = ai.validate_result(single_q, _raw({"option_id": "q1_maybe"}, 0.99), db=db)
    assert out["value"] is None
    assert out["confidence"] == 0.0
    assert out["needs_clarification"] is True
    assert out["accepted"] is False


def test_single_with_two_ids_is_invalid(db, single_q):
    out = ai.validate_result(
        single_q, _raw({"option_ids": ["q1_yes", "q1_no"]}, 0.9), db=db
    )
    assert out["value"] is None
    assert out["needs_clarification"] is True


def test_single_given_one_item_list_is_normalised(db, single_q):
    out = ai.validate_result(single_q, _raw({"option_ids": ["q1_no"]}, 0.9), db=db)
    assert out["value"] == {"option_id": "q1_no"}


def test_multi_empty_is_invalid(db, multi_q):
    out = ai.validate_result(multi_q, _raw({"option_ids": []}, 0.9), db=db)
    assert out["value"] is None
    assert out["confidence"] == 0.0
    assert out["needs_clarification"] is True


def test_multi_with_unknown_id_is_invalid(db, multi_q):
    out = ai.validate_result(
        multi_q, _raw({"option_ids": ["q2_ngo", "q2_xyz"]}, 0.9), db=db
    )
    assert out["value"] is None


def test_null_value_stays_null(db, single_q):
    out = ai.validate_result(
        single_q, _raw(None, 0.31, needs_clarification=True), db=db
    )
    assert out["value"] is None
    assert out["confidence"] == 0.31
    assert out["needs_clarification"] is True
    assert out["accepted"] is False


@pytest.mark.parametrize(
    ("given", "expected"), [(1.7, 1.0), (-0.2, 0.0), ("abc", 0.0), (None, 0.0)]
)
def test_confidence_is_clamped(db, single_q, given, expected):
    out = ai.validate_result(single_q, _raw({"option_id": "q1_yes"}, given), db=db)
    assert out["confidence"] == expected


def test_below_default_threshold_not_accepted(db, single_q):
    out = ai.validate_result(single_q, _raw({"option_id": "q1_yes"}, 0.65), db=db)
    assert out["value"] == {"option_id": "q1_yes"}
    assert out["accepted"] is False


def test_threshold_from_settings_row(db, single_q):
    db.add(Setting(key="confidence_threshold", value="0.6"))
    db.commit()
    assert ai.get_threshold(db) == 0.6
    out = ai.validate_result(single_q, _raw({"option_id": "q1_yes"}, 0.65), db=db)
    assert out["accepted"] is True


def test_threshold_default_and_bad_value(db):
    assert ai.get_threshold(db) == 0.7
    db.add(Setting(key="confidence_threshold", value="nope"))
    db.commit()
    assert ai.get_threshold(db) == 0.7


# --- language (English / Hindi) ----------------------------------------------


def test_english_prompt_has_no_hindi_instructions(single_q):
    p = ai.build_prompt(single_q)
    assert p == ai.build_prompt(single_q, language="en")
    assert "Devanagari" not in p
    assert "हाँ" not in p and "पता नहीं" not in p


def test_hindi_prompt_instructions_and_synonyms(single_q):
    p = ai.build_prompt(single_q, language="hi")
    assert "speaks Hindi" in p
    assert "Devanagari" in p
    for word in ("हाँ", "हां", "जी हाँ", "नहीं", "ना", "पता नहीं", "मालूम नहीं", "सही", "गलत"):
        assert word in p
    assert '- id "q1_yes": Yes' in p  # English label still listed when no translation


def test_hindi_prompt_shows_both_labels(single_q):
    p = ai.build_prompt(single_q, language="hi", hindi_labels={"q1_yes": "हाँ", "q1_no": "नहीं"})
    assert '- id "q1_yes": Yes / हाँ' in p
    assert '- id "q1_no": No / नहीं' in p


def test_hindi_prompt_partial_labels_fall_back_to_english(single_q):
    p = ai.build_prompt(single_q, language="hi", hindi_labels={"q1_yes": "हाँ"})
    assert '- id "q1_no": No\n' in p
