"""AI interpret: one Gemini call transcribes the spoken answer and maps it to an option.

Open-ended (``open_text``) questions have no options: the transcript itself is the answer,
``value = {"text": transcript}``.

``build_prompt`` + ``response_schema`` go to ``GeminiClient.interpret``; ``validate_result``
never trusts the model: unknown option ids or the wrong number of ids become
``value=None, confidence=0, needs_clarification=True``. See PROJECT_CONTEXT §8.
"""

import math
from typing import Any

from sqlalchemy.orm import Session

from app.models import Question, Setting

MAX_AUDIO_BYTES = 10 * 1024 * 1024
DEFAULT_CONFIDENCE_THRESHOLD = 0.7


def _option_ids(question: Question) -> list[str]:
    return [str(o["id"]) for o in question.options or []]


HINDI_INSTRUCTIONS = """Language: the respondent speaks Hindi (they may mix in English words).
- Write "transcript" in the language actually spoken: Hindi in Devanagari script, English
  words in English. Do not translate the transcript.
- Hindi answers: "हाँ", "हां", "जी हाँ", "जी", "हाँ जी", "बिल्कुल" mean Yes; "नहीं", "ना",
  "नहीं जी" mean No; "पता नहीं", "मालूम नहीं", "नहीं पता" mean Don't know; "सही" means True,
  "गलत" means False.
- Options are listed with their English label and, where available, the Hindi label shown
  to the respondent. Match the spoken Hindi to either label by meaning.
- reason stays in English.
"""


def _option_line(o: dict, hindi_labels: dict[str, str] | None) -> str:
    label = o["label"]
    hindi = (hindi_labels or {}).get(str(o["id"]))
    if hindi and hindi != label:
        label = f"{label} / {hindi}"
    return f'- id "{o["id"]}": {label}'


HINDI_OPEN_INSTRUCTIONS = """Language: the respondent speaks Hindi (they may mix in English words).
- Write "transcript" in the language actually spoken: Hindi in Devanagari script, English
  words in English. Do not translate the transcript.
- reason stays in English.
"""


def _open_prompt(question: Question, hindi: bool) -> str:
    language_block = f"\n{HINDI_OPEN_INSTRUCTIONS}" if hindi else ""
    return f"""You are helping a field surveyor in rural India record a spoken survey answer.

Question type: open_text (an open-ended question, answered in the respondent's own words)
Question: {question.text}
{language_block}
Instructions:
1. Transcribe the respondent's speech in the audio (English, possibly Indian-accented or mixed
   with Hindi/Odia words) into "transcript", word for word. Do not summarise or translate.
2. Set value to {{"text": "<the same transcript>"}}.
3. If the audio is silent, unclear or off-topic, set value to null and needs_clarification
   to true.
4. confidence is a number from 0 to 1 for how sure you are of the transcript.
5. reason: one short sentence.
"""


def build_prompt(
    question: Question, language: str = "en", hindi_labels: dict[str, str] | None = None
) -> str:
    """``language="hi"`` adds Hindi instructions + synonyms; ``hindi_labels`` (option id ->
    cached Hindi label) is shown next to the English label. Mapping still returns option ids."""
    if question.type == "open_text":
        return _open_prompt(question, language == "hi")
    multi = question.type == "multi_choice"
    hindi = language == "hi"
    options = "\n".join(
        _option_line(o, hindi_labels if hindi else None) for o in question.options or []
    )
    language_block = f"\n{HINDI_INSTRUCTIONS}" if hindi else ""
    value_rule = (
        'This is a multi_choice question: set value to {"option_ids": [...]} with EVERY option '
        'the respondent named (e.g. "NGOs and the bank" -> both ids), at least one id.'
        if multi
        else 'This is a single_choice question: set value to {"option_id": "<id>"} with exactly '
        "one id."
    )
    return f"""You are helping a field surveyor in rural India record a spoken survey answer.

Question type: {question.type}
Question: {question.text}
Options (id: label):
{options}
{language_block}
Instructions:
1. Transcribe the respondent's speech in the audio (English, possibly Indian-accented or mixed
   with Hindi/Odia words) into "transcript".
2. Map the answer to the options above. {value_rule}
3. Understand synonyms and casual speech: "yeah", "yes", "sure", "correct", "right", "haan",
   "ha ji" mean Yes; "no", "nope", "nahi", "not really" mean No; "true"/"that is right" mean
   True, "false"/"wrong" mean False; "don't know", "not sure", "no idea", "pata nahi" mean
   Don't know. Match option labels by meaning, not exact words.
4. Use ONLY the option ids listed above. NEVER invent option ids.
5. If the answer is unclear, off-topic, silent or matches no option, set value to null and
   needs_clarification to true.
6. confidence is a number from 0 to 1 for how sure you are of the mapping.
7. reason: one short sentence explaining the mapping.
"""


def response_schema(question: Question) -> dict[str, Any]:
    ids = _option_ids(question)
    if question.type == "open_text":
        value_props = {"text": {"type": "string"}}
    elif question.type == "multi_choice":
        value_props = {
            "option_ids": {"type": "array", "items": {"type": "string", "enum": ids}}
        }
    else:
        value_props = {"option_id": {"type": "string", "enum": ids}}
    return {
        "type": "object",
        "properties": {
            "transcript": {"type": "string"},
            "value": {"type": "object", "nullable": True, "properties": value_props},
            "confidence": {"type": "number"},
            "needs_clarification": {"type": "boolean"},
            "reason": {"type": "string"},
        },
        "required": [
            "transcript",
            "value",
            "confidence",
            "needs_clarification",
            "reason",
        ],
    }


def get_threshold(db: Session) -> float:
    row = db.get(Setting, "confidence_threshold")
    try:
        value = float(row.value) if row is not None and row.value is not None else None
    except (TypeError, ValueError):
        value = None
    if value is None or math.isnan(value) or not 0 <= value <= 1:
        return DEFAULT_CONFIDENCE_THRESHOLD
    return value


def _clamp(raw: Any) -> float:
    try:
        value = float(raw)
    except (TypeError, ValueError):
        return 0.0
    if math.isnan(value):
        return 0.0
    return min(1.0, max(0.0, value))


def _normalise_value(question: Question, raw_value: Any) -> dict | None:
    """Return a valid value dict, or None if it doesn't fit the question."""
    if not isinstance(raw_value, dict):
        return None
    ids = raw_value.get("option_ids")
    if ids is None and raw_value.get("option_id") is not None:
        ids = [raw_value["option_id"]]
    if not isinstance(ids, list) or not all(isinstance(i, str) for i in ids):
        return None
    ids = list(dict.fromkeys(ids))  # dedupe, keep order
    if not ids or not set(ids) <= set(_option_ids(question)):
        return None
    if question.type == "multi_choice":
        return {"option_ids": ids}
    return {"option_id": ids[0]} if len(ids) == 1 else None


def validate_result(question: Question, raw: dict, *, db: Session) -> dict[str, Any]:
    raw = raw if isinstance(raw, dict) else {}
    if question.type == "open_text":
        # The transcript is the answer; whatever the model put in value is ignored.
        transcript = str(raw.get("transcript") or "").strip()
        raw = {**raw, "transcript": transcript, "value": None}
        value = {"text": transcript} if transcript else None
    else:
        value = _normalise_value(question, raw.get("value"))
    confidence = _clamp(raw.get("confidence"))
    needs_clarification = bool(raw.get("needs_clarification", False))
    if value is None:
        needs_clarification = True
        if raw.get("value") is not None:  # model returned something invalid
            confidence = 0.0
    return {
        "transcript": str(raw.get("transcript") or ""),
        "value": value,
        "confidence": confidence,
        "needs_clarification": needs_clarification,
        "reason": str(raw.get("reason") or ""),
        "accepted": value is not None and confidence >= get_threshold(db),
    }
