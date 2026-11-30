"""Change own password (X2) and Google SSO for admins (X8).

Raises ``AuthExtrasError`` (with an HTTP status + contract message); routers map it.
"""

from collections.abc import Callable, Mapping
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import User
from app.security import hash_password, verify_password

MIN_PASSWORD_LENGTH = 8

# (id_token, client_id) -> verified claims. Raises GoogleTokenError when invalid.
GoogleVerifier = Callable[[str, str], Mapping[str, Any]]


class AuthExtrasError(Exception):
    def __init__(self, status_code: int, detail: str):
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail


class GoogleTokenError(Exception):
    """The Google ID token is invalid (bad signature, audience, expiry, ...)."""


def change_password(db: Session, user: User, old_password: str, new_password: str) -> User:
    if not verify_password(old_password, user.password_hash):
        raise AuthExtrasError(422, "Old password is incorrect")
    if len(new_password) < MIN_PASSWORD_LENGTH:
        raise AuthExtrasError(
            422, f"New password must be at least {MIN_PASSWORD_LENGTH} characters"
        )
    if new_password == old_password:
        raise AuthExtrasError(422, "New password must be different from the old password")
    user.password_hash = hash_password(new_password)
    user.must_change_password = False
    db.commit()
    db.refresh(user)
    return user


def google_admin_login(
    db: Session, id_token: str, client_id: str, verifier: GoogleVerifier
) -> User:
    """Verify the Google ID token and return the matching admin (by email, case-insensitive)."""
    if not client_id:
        raise AuthExtrasError(503, "Google sign-in is not configured")
    try:
        claims = verifier(id_token, client_id)
    except GoogleTokenError:
        raise AuthExtrasError(401, "Invalid Google ID token") from None

    email = str(claims.get("email") or "").strip().lower()
    user = None
    if email and claims.get("email_verified") is True:
        user = db.scalar(
            select(User).where(func.lower(User.username) == email, User.role == "admin")
        )
    if user is None:
        raise AuthExtrasError(403, "This Google account is not an admin of this workspace")

    user.last_active_at = datetime.now(UTC)
    db.commit()
    return user
