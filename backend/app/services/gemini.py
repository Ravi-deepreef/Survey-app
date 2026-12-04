"""Thin, injectable Gemini transport. Prompts and validation live in the feature services
(ai_interpret.py, ai_analysis.py); this module only sends them and parses JSON.

Routers depend on ``get_gemini``; tests override it with the ``fake_gemini`` fixture:
    app.dependency_overrides[get_gemini] = lambda: fake_gemini
Both the real client and FakeGemini expose ``interpret(**kw)`` and ``analyze(**kw)``.
"""

import json
from typing import Any

from fastapi import Depends

from app.config import Settings, get_settings


class GeminiError(RuntimeError):
    """Any Gemini failure (missing key, SDK/network error, non-JSON reply). Map to HTTP 502."""


class GeminiClient:
    def __init__(self, api_key: str, model: str, sdk_client: Any | None = None):
        self.api_key, self.model, self._sdk = api_key, model, sdk_client

    def _client(self):
        if self._sdk is None:
            if not self.api_key:
                raise GeminiError("GEMINI_API_KEY is not configured")
            from google import genai
            from google.genai import types

            # JSON mode (response_mime_type + response_schema) is only served on v1beta;
            # on v1 Gemini answers 400 "JSON mode is not enabled for api version v1".
            self._sdk = genai.Client(
                api_key=self.api_key, http_options=types.HttpOptions(api_version="v1beta")
            )
        return self._sdk

    def _generate(self, contents: list, schema: dict) -> dict:
        from google.genai import types

        try:
            resp = self._client().models.generate_content(
                model=self.model,
                contents=contents,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json", response_schema=schema, temperature=0
                ),
            )
            return json.loads(resp.text)
        except GeminiError:
            raise
        except Exception as exc:  # SDK, network, JSON decode
            raise GeminiError(f"Gemini request failed: {exc}") from exc

    def interpret(self, *, prompt: str, audio: bytes, mime_type: str, schema: dict) -> dict:
        """Audio + instructions -> structured JSON (transcription + answer mapping)."""
        from google.genai import types

        return self._generate([types.Part.from_bytes(data=audio, mime_type=mime_type), prompt], schema)

    def analyze(self, *, prompt: str, schema: dict) -> dict:
        """Text-only prompt -> structured JSON."""
        return self._generate([prompt], schema)


def get_gemini(settings: Settings = Depends(get_settings)) -> GeminiClient:
    return GeminiClient(api_key=settings.gemini_api_key, model=settings.gemini_model)
