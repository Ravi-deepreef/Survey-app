"""English/Hindi: mobile by-code + list with ?lang, interpret language, admin pre-warm."""

import pytest

from app.services import translation as tr
from app.services.gemini import GeminiError, get_gemini

OPTS = [{"id": "yes", "label": "Yes"}, {"id": "no", "label": "No"}]


@pytest.fixture
def gemini(client, fake_gemini):
    client.app.dependency_overrides[get_gemini] = lambda: fake_gemini
    return fake_gemini


@pytest.fixture
def assigned(db, factories, surveyor_user):
    s = factories.make_survey(db, code="SRV-HIN1", title="Savings survey", intro_script="Hello",
                              status="active")
    v = factories.make_version(db, s, status="published")
    q1 = factories.make_question(db, v, text="Do you save?", options=OPTS)
    q2 = factories.make_question(db, v, text="Use a bank?", options=OPTS,
                                 condition={"question_id": q1.id, "operator": "equals", "option_id": "yes"})
    db.refresh(v)
    factories.assign(db, surveyor_user, s)
    return s, v, q1, q2


def _queue_hindi(fake, version):
    fake.analysis_results.append(
        {"translations": [{"key": k, "text": f"हि:{k}"} for k in tr.source_strings(version)]}
    )


def _by_code(client, headers, lang=None):
    url = "/api/mobile/surveys/by-code/SRV-HIN1" + (f"?lang={lang}" if lang else "")
    return client.get(url, headers=headers)


def test_by_code_hindi_then_cached(client, gemini, surveyor_headers, assigned):
    s, v, q1, q2 = assigned
    _queue_hindi(gemini, v)
    r = _by_code(client, surveyor_headers, "hi")
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["lang"] == "hi"
    assert body["translation_error"] is None
    assert body["survey"]["title"] == "हि:title"
    assert body["survey"]["intro_script"] == "हि:intro"
    assert body["survey"]["code"] == "SRV-HIN1"
    assert [q["id"] for q in body["questions"]] == [q1.id, q2.id]
    assert body["questions"][0]["text"] == f"हि:q{q1.id}.text"
    assert body["questions"][1]["options"] == [
        {"id": "yes", "label": f"हि:q{q2.id}.opt.yes"},
        {"id": "no", "label": f"हि:q{q2.id}.opt.no"},
    ]
    assert body["questions"][1]["condition"] == {"question_id": q1.id, "operator": "equals", "option_id": "yes"}
    assert len(gemini.calls) == 1

    again = _by_code(client, surveyor_headers, "hi")
    assert again.json() == body
    assert len(gemini.calls) == 1  # served from cache


def test_by_code_english_default_and_unknown(client, gemini, surveyor_headers, assigned):
    s, *_ = assigned
    for lang in (None, "en", "fr"):
        body = _by_code(client, surveyor_headers, lang).json()
        assert body["lang"] == "en"
        assert body["translation_error"] is None
        assert body["survey"]["title"] == "Savings survey"
        assert body["questions"][0]["text"] == "Do you save?"
    assert gemini.calls == []


def test_by_code_quota_error_falls_back_to_english(client, gemini, surveyor_headers, assigned):
    def boom(**kw):
        gemini.calls.append(("analyze", kw))
        raise GeminiError("429 RESOURCE_EXHAUSTED quota")

    gemini.analyze = boom
    r = _by_code(client, surveyor_headers, "hi")
    assert r.status_code == 200
    body = r.json()
    assert body["lang"] == "en"
    assert "quota" in body["translation_error"]
    assert body["survey"]["title"] == "Savings survey"
    _by_code(client, surveyor_headers, "hi")
    assert len(gemini.calls) == 2  # failure was not cached


def test_list_titles_in_hindi(client, gemini, surveyor_headers, assigned):
    _s, v, *_ = assigned
    _queue_hindi(gemini, v)
    items = client.get("/api/mobile/surveys?lang=hi", headers=surveyor_headers).json()
    assert [i["title"] for i in items] == ["हि:title"]
    # by-code reuses the same cache
    assert _by_code(client, surveyor_headers, "hi").json()["lang"] == "hi"
    assert len(gemini.calls) == 1
    assert client.get("/api/mobile/surveys", headers=surveyor_headers).json()[0]["title"] == "Savings survey"


def test_list_hindi_failure_keeps_english(client, gemini, surveyor_headers, assigned):
    gemini.analysis_results.append({"translations": []})  # invalid payload
    items = client.get("/api/mobile/surveys?lang=hi", headers=surveyor_headers)
    assert items.status_code == 200
    assert items.json()[0]["title"] == "Savings survey"


# --- interpret --------------------------------------------------------------


def _interpret(client, headers, qid, language=None):
    data = {"question_id": str(qid)}
    if language is not None:
        data["language"] = language
    return client.post("/api/ai/interpret", headers=headers, data=data,
                       files={"audio": ("a.m4a", b"fake", "audio/mp4")})


def test_interpret_hindi_prompt_with_cached_labels(client, gemini, surveyor_headers, assigned):
    _s, v, q1, _q2 = assigned
    _queue_hindi(gemini, v)
    _by_code(client, surveyor_headers, "hi")  # warms the cache
    gemini.interpret_results.append(
        {"transcript": "हाँ जी", "value": {"option_id": "yes"}, "confidence": 0.9,
         "needs_clarification": False, "reason": "Said yes"}
    )
    r = _interpret(client, surveyor_headers, q1.id, "hi")
    assert r.status_code == 200, r.text
    assert r.json()["value"] == {"option_id": "yes"}
    assert r.json()["transcript"] == "हाँ जी"
    name, kw = gemini.calls[-1]
    assert name == "interpret"
    assert "Devanagari" in kw["prompt"] and "पता नहीं" in kw["prompt"]
    assert f'- id "yes": Yes / हि:q{q1.id}.opt.yes' in kw["prompt"]


def test_interpret_hindi_without_cache_does_not_translate(client, gemini, surveyor_headers, assigned):
    _s, _v, q1, _q2 = assigned
    r = _interpret(client, surveyor_headers, q1.id, "hi")
    assert r.status_code == 200
    assert [c[0] for c in gemini.calls] == ["interpret"]
    assert "Devanagari" in gemini.calls[0][1]["prompt"]


def test_interpret_default_english(client, gemini, surveyor_headers, assigned):
    _s, _v, q1, _q2 = assigned
    for lang in (None, "en", "xx"):
        _interpret(client, surveyor_headers, q1.id, lang)
    for _name, kw in gemini.calls:
        assert "Devanagari" not in kw["prompt"]


# --- admin pre-warm -----------------------------------------------------------


def test_admin_prewarm_and_refresh(client, gemini, admin_headers, surveyor_headers, assigned):
    _s, v, *_ = assigned
    _queue_hindi(gemini, v)
    r = client.post(f"/api/versions/{v.id}/translations/hi", headers=admin_headers)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["version_id"] == v.id and body["lang"] == "hi"
    assert body["translations"]["title"] == "हि:title"
    assert body["created_at"].endswith("Z")
    # mobile now hits the cache
    assert _by_code(client, surveyor_headers, "hi").json()["survey"]["title"] == "हि:title"
    assert len(gemini.calls) == 1
    # refresh replaces
    gemini.analysis_results.append(
        {"translations": [{"key": k, "text": "नया"} for k in tr.source_strings(v)]}
    )
    r2 = client.post(f"/api/versions/{v.id}/translations/hi", headers=admin_headers)
    assert r2.json()["translations"]["title"] == "नया"
    assert _by_code(client, surveyor_headers, "hi").json()["survey"]["title"] == "नया"


def test_admin_prewarm_errors(client, gemini, db, factories, admin_headers, surveyor_headers, assigned):
    _s, v, *_ = assigned
    assert client.post(f"/api/versions/{v.id}/translations/hi", headers=surveyor_headers).status_code == 403
    assert client.post(f"/api/versions/{v.id}/translations/fr", headers=admin_headers).status_code == 422
    assert client.post(f"/api/versions/{v.id}/translations/en", headers=admin_headers).status_code == 422
    assert client.post("/api/versions/999999/translations/hi", headers=admin_headers).status_code == 404
    draft = factories.make_version(db, _s, version_number=2)
    assert client.post(f"/api/versions/{draft.id}/translations/hi", headers=admin_headers).status_code == 409

    def boom(**kw):
        raise GeminiError("quota")

    gemini.analyze = boom
    assert client.post(f"/api/versions/{v.id}/translations/hi", headers=admin_headers).status_code == 502
    assert gemini.calls == []
