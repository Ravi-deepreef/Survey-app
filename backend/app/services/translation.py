"""Survey content translation for the mobile app (English -> Hindi).

Content is authored in English. For another language, ONE Gemini ``analyze()`` call translates
every string of a published version at once; the validated result is cached forever in
``VersionTranslation`` (published versions are immutable). Failures raise ``TranslationError``
and are never cached, so the next request retries.

Keys (stable ids): ``title``, ``intro``, ``q<question_id>.text``, ``q<question_id>.opt.<option_id>``.
Answers keep using option ids, so results/CSV stay in English.
"""

import json
from typing import Any

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import SurveyVersion, VersionTranslation
from app.models._common import utcnow
from app.services.gemini import GeminiError

DEFAULT_LANG = "en"
SUPPORTED_LANGS = ("en", "hi")
LANG_NAMES = {"hi": "Hindi"}


class TranslationError(RuntimeError):
    """Gemini failed or returned an unusable payload. Callers fall back to English."""


def normalize_lang(lang: str | None) -> str:
    """``en``/``hi``; anything missing or unknown is ``en``."""
    value = (lang or "").strip().lower()
    return value if value in SUPPORTED_LANGS else DEFAULT_LANG


def source_strings(version: SurveyVersion) -> dict[str, str]:
    """English strings to translate, keyed by stable ids (empty strings skipped)."""
    survey = version.survey
    out: dict[str, str] = {}
    if survey.title and survey.title.strip():
        out["title"] = survey.title
    if survey.intro_script and survey.intro_script.strip():
        out["intro"] = survey.intro_script
    for q in version.questions:
        if q.text and q.text.strip():
            out[f"q{q.id}.text"] = q.text
        for o in q.options or []:
            label = str(o.get("label") or "")
            if label.strip():
                out[f"q{q.id}.opt.{o['id']}"] = label
    return out


def build_prompt(source: dict[str, str], lang: str) -> str:
    language = LANG_NAMES[lang]
    items = json.dumps(
        [{"key": k, "text": v} for k, v in source.items()], ensure_ascii=False, indent=1
    )
    return f"""Translate the survey content below from English into {language}.

It will be read aloud by a field surveyor to respondents in rural India and shown on screen.

Rules:
1. Use natural, simple, everyday {language} as spoken in rural India, not formal or literary
   language. Short, clear sentences a villager understands.
2. Write {language} in Devanagari script.
3. Keep brand names, survey codes, numbers and amounts exactly as written (e.g. "₹10k" stays
   "₹10k"; NGO, SHG, UPI, bank names stay as they are or are written as commonly spoken).
4. Translate "Don't know" as "पता नहीं". Yes = "हाँ", No = "नहीं".
5. Keep the meaning of each answer option distinct; do not merge or drop options.
6. Return EVERY key below exactly once, with the same key and a non-empty translated text.
   Do not add keys.

Content (JSON list of key + English text):
{items}
"""


def response_schema(source: dict[str, str]) -> dict[str, Any]:
    return {
        "type": "object",
        "properties": {
            "translations": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "key": {"type": "string", "enum": list(source)},
                        "text": {"type": "string"},
                    },
                    "required": ["key", "text"],
                },
            }
        },
        "required": ["translations"],
    }


def validate_payload(source: dict[str, str], raw: Any) -> dict[str, str]:
    """Return ``{key: text}`` for exactly the source keys, or raise ``TranslationError``."""
    items = raw.get("translations") if isinstance(raw, dict) else None
    if not isinstance(items, list):
        raise TranslationError("Translation reply had no 'translations' list")
    got: dict[str, str] = {}
    for item in items:
        if not isinstance(item, dict):
            continue
        key, text = item.get("key"), item.get("text")
        if key in source and isinstance(text, str) and text.strip() and key not in got:
            got[key] = text.strip()
    missing = [k for k in source if k not in got]
    if missing:
        raise TranslationError(f"Translation incomplete: {len(missing)} missing, e.g. {missing[0]}")
    return got


def _row(db: Session, version_id: int, lang: str) -> VersionTranslation | None:
    return db.scalar(
        select(VersionTranslation).where(
            VersionTranslation.version_id == version_id, VersionTranslation.lang == lang
        )
    )


def cached_translation(db: Session, version_id: int, lang: str) -> dict[str, str] | None:
    """Cached payload or None. Never calls Gemini."""
    row = _row(db, version_id, lang)
    return dict(row.payload) if row is not None else None


def _translate(version: SurveyVersion, lang: str, gemini: Any) -> dict[str, str]:
    source = source_strings(version)
    if not source:
        return {}
    try:
        raw = gemini.analyze(prompt=build_prompt(source, lang), schema=response_schema(source))
    except GeminiError as exc:
        raise TranslationError(str(exc)) from exc
    return validate_payload(source, raw)


def get_translated_version(
    db: Session, version: SurveyVersion, lang: str, gemini: Any
) -> dict[str, str] | None:
    """Translated strings for ``version`` in ``lang`` (None for English).

    Cache hit: no Gemini call. Miss: one ``analyze()`` call, validated, then stored.
    Raises ``TranslationError`` on failure (nothing is cached).
    """
    lang = normalize_lang(lang)
    if lang == DEFAULT_LANG:
        return None
    cached = cached_translation(db, version.id, lang)
    if cached is not None:
        return cached
    payload = _translate(version, lang, gemini)
    db.add(VersionTranslation(version_id=version.id, lang=lang, payload=payload))
    try:
        db.commit()
    except IntegrityError:  # a concurrent request cached it first
        db.rollback()
        return cached_translation(db, version.id, lang) or payload
    return payload


def refresh_translation(
    db: Session, version: SurveyVersion, lang: str, gemini: Any
) -> VersionTranslation:
    """Re-translate and replace the cached row (admin pre-warm). Raises ``TranslationError``."""
    payload = _translate(version, lang, gemini)
    row = _row(db, version.id, lang)
    if row is None:
        row = VersionTranslation(version_id=version.id, lang=lang, payload=payload)
        db.add(row)
    else:
        row.payload = payload
        row.created_at = utcnow()
    db.commit()
    db.refresh(row)
    return row


def localize(text: str | None, payload: dict[str, str] | None, key: str) -> str | None:
    """Translated text for ``key`` if present, else the English original."""
    if payload and text and key in payload:
        return payload[key]
    return text
