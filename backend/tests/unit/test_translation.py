"""Survey content translation (English -> Hindi), cached per (version, lang)."""

import pytest
from sqlalchemy import select

from app.models import VersionTranslation
from app.services import translation as tr
from app.services.gemini import GeminiError

OPTS = [{"id": "yes", "label": "Yes"}, {"id": "dk", "label": "Don't know"}]


@pytest.fixture
def content(db, factories):
    s = factories.make_survey(db, title="Financial awareness", intro_script="Hello, I am a surveyor.")
    v = factories.make_version(db, s, status="published")
    q1 = factories.make_question(db, v, text="Attended a session?", options=OPTS)
    q2 = factories.make_question(db, v, text="Income above ₹10k?", options=OPTS)
    db.refresh(v)
    return s, v, q1, q2


def _hindi_for(keys: list[str]) -> dict:
    return {"translations": [{"key": k, "text": f"हिंदी {k}"} for k in keys]}


def test_source_strings_keyed_by_stable_ids(content):
    s, v, q1, q2 = content
    src = tr.source_strings(v)
    assert src == {
        "title": "Financial awareness",
        "intro": "Hello, I am a surveyor.",
        f"q{q1.id}.text": "Attended a session?",
        f"q{q1.id}.opt.yes": "Yes",
        f"q{q1.id}.opt.dk": "Don't know",
        f"q{q2.id}.text": "Income above ₹10k?",
        f"q{q2.id}.opt.yes": "Yes",
        f"q{q2.id}.opt.dk": "Don't know",
    }


def test_source_strings_skip_empty_intro(db, factories):
    s = factories.make_survey(db, title="T", intro_script=None)
    v = factories.make_version(db, s, status="published")
    assert tr.source_strings(v) == {"title": "T"}


def test_prompt_and_schema(content):
    _s, v, q1, _q2 = content
    src = tr.source_strings(v)
    prompt = tr.build_prompt(src, "hi")
    assert "Hindi" in prompt and "Devanagari" in prompt and "rural India" in prompt
    assert "पता नहीं" in prompt
    assert "₹10k" in prompt
    assert f"q{q1.id}.opt.yes" in prompt
    schema = tr.response_schema(src)
    key_schema = schema["properties"]["translations"]["items"]["properties"]["key"]
    assert sorted(key_schema["enum"]) == sorted(src)


def test_validate_payload_ok_and_failures():
    src = {"title": "T", "q1.text": "Q?"}
    ok = {"translations": [{"key": "title", "text": " शीर्षक "}, {"key": "q1.text", "text": "प्रश्न?"},
                           {"key": "bogus", "text": "x"}]}
    assert tr.validate_payload(src, ok) == {"title": "शीर्षक", "q1.text": "प्रश्न?"}
    with pytest.raises(tr.TranslationError):  # missing key
        tr.validate_payload(src, {"translations": [{"key": "title", "text": "x"}]})
    with pytest.raises(tr.TranslationError):  # empty text
        tr.validate_payload(src, {"translations": [{"key": "title", "text": ""}, {"key": "q1.text", "text": "x"}]})
    with pytest.raises(tr.TranslationError):  # not a list
        tr.validate_payload(src, {"translations": "nope"})
    with pytest.raises(tr.TranslationError):
        tr.validate_payload(src, None)


def test_english_needs_no_translation(db, content, fake_gemini):
    _s, v, *_ = content
    assert tr.get_translated_version(db, v, "en", fake_gemini) is None
    assert fake_gemini.calls == []


def test_translates_once_then_cache_hit(db, content, fake_gemini):
    _s, v, *_ = content
    keys = list(tr.source_strings(v))
    fake_gemini.analysis_results.append(_hindi_for(keys))
    first = tr.get_translated_version(db, v, "hi", fake_gemini)
    assert first == {k: f"हिंदी {k}" for k in keys}
    assert len(fake_gemini.calls) == 1
    assert fake_gemini.calls[0][0] == "analyze"
    second = tr.get_translated_version(db, v, "hi", fake_gemini)
    assert second == first
    assert len(fake_gemini.calls) == 1  # cache hit
    row = db.scalar(select(VersionTranslation))
    assert row.version_id == v.id and row.lang == "hi" and row.payload == first


def test_gemini_failure_raises_and_is_not_cached(db, content, fake_gemini):
    _s, v, *_ = content

    def boom(**kw):
        fake_gemini.calls.append(("analyze", kw))
        raise GeminiError("quota exceeded")

    fake_gemini.analyze = boom
    with pytest.raises(tr.TranslationError, match="quota"):
        tr.get_translated_version(db, v, "hi", fake_gemini)
    assert db.scalar(select(VersionTranslation)) is None


def test_invalid_payload_is_not_cached(db, content, fake_gemini):
    _s, v, *_ = content
    fake_gemini.analysis_results.append({"translations": [{"key": "title", "text": "x"}]})
    with pytest.raises(tr.TranslationError):
        tr.get_translated_version(db, v, "hi", fake_gemini)
    assert db.scalar(select(VersionTranslation)) is None


def test_cached_translation_lookup_never_calls_gemini(db, content, fake_gemini):
    _s, v, *_ = content
    assert tr.cached_translation(db, v.id, "hi") is None
    keys = list(tr.source_strings(v))
    fake_gemini.analysis_results.append(_hindi_for(keys))
    tr.get_translated_version(db, v, "hi", fake_gemini)
    assert tr.cached_translation(db, v.id, "hi")["title"] == "हिंदी title"


def test_refresh_replaces_cache(db, content, fake_gemini):
    _s, v, *_ = content
    keys = list(tr.source_strings(v))
    fake_gemini.analysis_results.append(_hindi_for(keys))
    tr.get_translated_version(db, v, "hi", fake_gemini)
    fake_gemini.analysis_results.append({"translations": [{"key": k, "text": "नया"} for k in keys]})
    row = tr.refresh_translation(db, v, "hi", fake_gemini)
    assert row.payload["title"] == "नया"
    assert len(db.scalars(select(VersionTranslation)).all()) == 1


def test_normalize_lang():
    assert tr.normalize_lang("hi") == "hi"
    assert tr.normalize_lang(" HI ") == "hi"
    assert tr.normalize_lang("fr") == "en"
    assert tr.normalize_lang(None) == "en"
