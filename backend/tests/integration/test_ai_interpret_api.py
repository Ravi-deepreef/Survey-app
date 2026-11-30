"""B5: POST /api/ai/interpret."""

import pytest

from app.services import ai_interpret
from app.services.gemini import GeminiError, get_gemini

URL = "/api/ai/interpret"
OPTS = [{"id": "q1_yes", "label": "Yes"}, {"id": "q1_no", "label": "No"}]


@pytest.fixture
def question(db, factories):
    s = factories.make_survey(db)
    v = factories.make_version(db, s, status="published")
    return factories.make_question(db, v, text="Attended a session?", options=OPTS)


@pytest.fixture
def gemini(client, fake_gemini):
    client.app.dependency_overrides[get_gemini] = lambda: fake_gemini
    return fake_gemini


def _post(client, headers, question_id, audio=b"RIFFfakewav", mime="audio/wav"):
    files = {"audio": ("a.wav", audio, mime)} if audio is not None else None
    return client.post(
        URL, headers=headers, data={"question_id": str(question_id)}, files=files
    )


def test_happy_path(client, gemini, surveyor_headers, question):
    gemini.interpret_results.append(
        {
            "transcript": "yes, some NGO people came once",
            "value": {"option_id": "q1_yes"},
            "confidence": 0.94,
            "needs_clarification": False,
            "reason": "Respondent clearly said yes",
        }
    )
    r = _post(client, surveyor_headers, question.id)
    assert r.status_code == 200, r.text
    assert r.json() == {
        "transcript": "yes, some NGO people came once",
        "value": {"option_id": "q1_yes"},
        "confidence": 0.94,
        "needs_clarification": False,
        "reason": "Respondent clearly said yes",
    }
    ((name, kw),) = gemini.calls
    assert name == "interpret"
    assert kw["audio"] == b"RIFFfakewav"
    assert kw["mime_type"] == "audio/wav"
    assert "q1_yes" in kw["prompt"]
    assert kw["schema"] == ai_interpret.response_schema(question)


def test_multi_choice_response_shape(
    client, gemini, surveyor_headers, db, factories, question
):
    q = factories.make_question(
        db,
        question.version,
        type="multi_choice",
        options=[
            {"id": "q2_ngo", "label": "NGOs"},
            {"id": "q2_bank", "label": "Banks"},
        ],
    )
    gemini.interpret_results.append(
        {
            "transcript": "the NGO and the bank people",
            "value": {"option_ids": ["q2_ngo", "q2_bank"]},
            "confidence": 0.88,
            "needs_clarification": False,
            "reason": "two named",
        }
    )
    body = _post(client, surveyor_headers, q.id).json()
    assert body["value"] == {"option_ids": ["q2_ngo", "q2_bank"]}


def test_invalid_value_from_gemini_is_nulled(
    client, gemini, surveyor_headers, question
):
    gemini.interpret_results.append(
        {
            "transcript": "x",
            "value": {"option_id": "made_up"},
            "confidence": 0.99,
            "needs_clarification": False,
            "reason": "r",
        }
    )
    body = _post(client, surveyor_headers, question.id).json()
    assert body["value"] is None
    assert body["confidence"] == 0.0
    assert body["needs_clarification"] is True


def test_requires_auth(client, gemini, question):
    assert _post(client, {}, question.id).status_code == 401


def test_admin_forbidden(client, gemini, admin_headers, question):
    r = _post(client, admin_headers, question.id)
    assert r.status_code == 403
    assert r.json() == {"detail": "Surveyor role required"}


def test_unknown_question_404(client, gemini, surveyor_headers):
    r = _post(client, surveyor_headers, 99999)
    assert r.status_code == 404
    assert r.json() == {"detail": "Question not found"}
    assert gemini.calls == []


def test_too_large_413(client, gemini, surveyor_headers, question):
    big = b"0" * (ai_interpret.MAX_AUDIO_BYTES + 1)
    r = _post(client, surveyor_headers, question.id, audio=big)
    assert r.status_code == 413
    assert r.json() == {"detail": "Audio file too large"}
    assert gemini.calls == []


def test_empty_audio_422(client, gemini, surveyor_headers, question):
    r = _post(client, surveyor_headers, question.id, audio=b"")
    assert r.status_code == 422
    assert r.json() == {"detail": "audio file is required"}


def test_missing_audio_422(client, gemini, surveyor_headers, question):
    r = _post(client, surveyor_headers, question.id, audio=None)
    assert r.status_code == 422
    assert r.json() == {"detail": "audio file is required"}


def test_gemini_error_502(client, fake_gemini, surveyor_headers, question):
    def boom(**_kw):
        raise GeminiError("down")

    fake_gemini.interpret = boom
    client.app.dependency_overrides[get_gemini] = lambda: fake_gemini
    r = _post(client, surveyor_headers, question.id)
    assert r.status_code == 502
    assert r.json() == {"detail": "AI service unavailable, answer manually"}


def test_audio_never_written_to_disk(
    client, gemini, surveyor_headers, question, monkeypatch
):
    import builtins

    real_open = builtins.open

    def guarded(file, mode="r", *a, **kw):
        if any(m in mode for m in "wax"):
            raise AssertionError(f"wrote to disk: {file}")
        return real_open(file, mode, *a, **kw)

    monkeypatch.setattr(builtins, "open", guarded)
    assert _post(client, surveyor_headers, question.id).status_code == 200
