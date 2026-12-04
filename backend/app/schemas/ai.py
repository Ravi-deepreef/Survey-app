from pydantic import BaseModel, Field


class InterpretResponse(BaseModel):
    """Contract: ``POST /api/ai/interpret`` (docs/api-examples.json)."""

    transcript: str
    value: dict | None = Field(
        description='{"option_id": str} for single_choice, {"option_ids": [str]} for multi_choice, '
        "or null when unclear/invalid"
    )
    confidence: float = Field(ge=0, le=1)
    needs_clarification: bool
    reason: str
