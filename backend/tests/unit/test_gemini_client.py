from types import SimpleNamespace

import pytest

from app.services.gemini import GeminiClient, GeminiError, get_gemini


class _Models:
    def __init__(self, text=None, exc=None):
        self.text, self.exc, self.calls = text, exc, []

    def generate_content(self, **kw):
        self.calls.append(kw)
        if self.exc:
            raise self.exc
        return SimpleNamespace(text=self.text)


def make(text=None, exc=None):
    models = _Models(text, exc)
    return GeminiClient(api_key="k", model="m", sdk_client=SimpleNamespace(models=models)), models


def test_missing_api_key_raises_on_call():
    client = GeminiClient(api_key="", model="m")
    with pytest.raises(GeminiError):
        client.analyze(prompt="p", schema={"type": "object"})


def test_analyze_returns_parsed_json_and_passes_model_and_schema():
    client, models = make(text='{"key_findings": ["a"]}')
    assert client.analyze(prompt="hello", schema={"type": "object"}) == {"key_findings": ["a"]}
    call = models.calls[0]
    assert call["model"] == "m"
    assert call["config"].response_mime_type == "application/json"
    assert "hello" in call["contents"]


def test_interpret_sends_audio_part_and_prompt():
    client, models = make(text='{"transcript": "yes"}')
    out = client.interpret(prompt="Q?", audio=b"\x00\x01", mime_type="audio/m4a", schema={"type": "object"})
    assert out == {"transcript": "yes"}
    contents = models.calls[0]["contents"]
    assert contents[-1] == "Q?" and len(contents) == 2


def test_invalid_json_or_sdk_error_become_gemini_error():
    client, _ = make(text="not json")
    with pytest.raises(GeminiError):
        client.analyze(prompt="p", schema={})
    client, _ = make(exc=RuntimeError("boom"))
    with pytest.raises(GeminiError):
        client.analyze(prompt="p", schema={})


def test_get_gemini_uses_settings(settings):
    s = settings.model_copy(update={"gemini_api_key": "abc", "gemini_model": "gemini-x"})
    client = get_gemini(s)
    assert isinstance(client, GeminiClient) and client.model == "gemini-x"


def test_real_sdk_client_uses_v1beta(monkeypatch):
    """JSON mode (response_mime_type/schema) is only available on v1beta; v1 returns 400."""
    import google.genai as genai

    seen = {}

    class _Client:
        def __init__(self, **kw):
            seen.update(kw)
            self.models = _Models(text="{}")

    monkeypatch.setattr(genai, "Client", _Client)
    GeminiClient(api_key="k", model="m").analyze(prompt="p", schema={})
    assert seen["api_key"] == "k"
    assert seen["http_options"].api_version == "v1beta"
