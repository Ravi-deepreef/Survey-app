"""Shared FastAPI dependencies: the current user and role checks.

Usage in a router::

    router = APIRouter(prefix="/surveys", dependencies=[Depends(require_role("admin"))])

    @router.get("/me-stuff")
    def handler(user: User = Depends(get_current_user)): ...
"""

from collections.abc import Callable
from datetime import UTC, datetime

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.db import get_db
from app.models import USER_ROLES, User
from app.security import TokenError, decode_access_token

bearer_scheme = HTTPBearer(auto_error=False)


def _unauthorized(detail: str = "Not authenticated") -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail=detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> User:
    """Resolve the Bearer token to a ``User`` (401 otherwise) and bump ``last_active_at``.

    The role is always read from the database, never trusted from the token.
    """
    if credentials is None:
        raise _unauthorized()
    try:
        payload = decode_access_token(credentials.credentials, settings)
        user_id = int(payload["sub"])
    except (TokenError, ValueError):
        raise _unauthorized("Invalid or expired token") from None
    user = db.get(User, user_id)
    if user is None:
        raise _unauthorized("Invalid or expired token")
    user.last_active_at = datetime.now(UTC)
    db.commit()
    return user


def require_role(*roles: str) -> Callable[..., User]:
    """Dependency factory: 401 if not logged in, 403 if the user's role isn't in ``roles``."""
    unknown = set(roles) - set(USER_ROLES)
    if not roles or unknown:
        raise ValueError(f"require_role needs roles from {USER_ROLES}, got {roles}")

    detail = f"{roles[0].capitalize()} role required" if len(roles) == 1 else "Forbidden"

    def _check(user: User = Depends(get_current_user)) -> User:
        if user.role not in roles:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=detail)
        return user

    return _check
