"""``POST /api/ai/interpret``: audio + question -> transcript + mapped option (surveyor only).

Optional form field ``language`` (``en`` default | ``hi``): Hindi adds Hindi instructions and
shows cached Hindi option labels next to the English ones. Response shape is unchanged.

The audio is read into memory, sent to Gemini and dropped; it is never stored.
"""

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_user
from app.models import Question, User
from app.schemas.ai import InterpretResponse
from app.services import ai_interpret, translation
from app.services.gemini import GeminiClient, GeminiError, get_gemini

router = APIRouter(prefix="/ai", tags=["ai"])


def require_surveyor(user: User = Depends(get_current_user)) -> User:
    if user.role != "surveyor":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Surveyor role required"
        )
    return user


@router.post("/interpret", response_model=InterpretResponse)
async def interpret(
    question_id: int = Form(...),
    language: str = Form("en"),
    audio: UploadFile | None = File(None),
    _user: User = Depends(require_surveyor),
    db: Session = Depends(get_db),
    gemini: GeminiClient = Depends(get_gemini),
) -> InterpretResponse:
    question = db.get(Question, question_id)
    if question is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Question not found"
        )
    if audio is None:
        raise HTTPException(422, detail="audio file is required")
    data = await audio.read(ai_interpret.MAX_AUDIO_BYTES + 1)
    await audio.close()
    if len(data) > ai_interpret.MAX_AUDIO_BYTES:
        raise HTTPException(413, detail="Audio file too large")
    if not data:
        raise HTTPException(422, detail="audio file is required")

    lang = translation.normalize_lang(language)
    hindi_labels = None
    if lang == "hi":  # cached labels only; interpret never triggers a translation
        cached = translation.cached_translation(db, question.version_id, lang) or {}
        prefix = f"q{question.id}.opt."
        hindi_labels = {k[len(prefix):]: v for k, v in cached.items() if k.startswith(prefix)}
    try:
        raw = gemini.interpret(
            prompt=ai_interpret.build_prompt(question, lang, hindi_labels),
            audio=data,
            mime_type=audio.content_type or "audio/mp4",
            schema=ai_interpret.response_schema(question),
        )
    except GeminiError:
        raise HTTPException(
            status.HTTP_502_BAD_GATEWAY,
            detail="AI service unavailable, answer manually",
        ) from None
    finally:
        del data
    result = ai_interpret.validate_result(question, raw, db=db)
    result.pop("accepted")  # contract: the client applies the threshold
    return InterpretResponse(**result)
