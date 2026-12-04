from collections.abc import Mapping
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.db import get_db
from app.schemas.auth import TokenResponse, UserOut
from app.schemas.auth_extras import GoogleLoginRequest
from app.security import create_access_token
from app.services.auth_extras import (
    AuthExtrasError,
    GoogleTokenError,
    GoogleVerifier,
    google_admin_login,
)

router = APIRouter(prefix="/auth", tags=["auth"])


def _verify_with_google(token: str, client_id: str) -> Mapping[str, Any]:
    from google.auth.transport import requests as google_requests
    from google.oauth2 import id_token as google_id_token

    try:
        return google_id_token.verify_oauth2_token(token, google_requests.Request(), client_id)
    except ValueError as exc:  # google-auth raises ValueError for any invalid token
        raise GoogleTokenError(str(exc)) from exc


def get_google_verifier() -> GoogleVerifier:
    """FastAPI dependency. Tests override it so Google is never called."""
    return _verify_with_google


@router.post("/google", response_model=TokenResponse)
def google_login(
    body: GoogleLoginRequest,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    verifier: GoogleVerifier = Depends(get_google_verifier),
) -> TokenResponse:
    """Google SSO for existing admins. Same response shape as ``/auth/login``."""
    try:
        user = google_admin_login(db, body.id_token, settings.google_client_id, verifier)
    except AuthExtrasError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from None
    token = create_access_token(user, settings)
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))
