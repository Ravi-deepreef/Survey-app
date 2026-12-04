"""Password hashing (bcrypt, used directly; no passlib) and JWT access tokens."""

from datetime import UTC, datetime, timedelta
from typing import Any, Protocol

import bcrypt
import jwt

from app.config import Settings

# Cost factor. Tests lower it (see tests/conftest.py) to keep the suite fast.
BCRYPT_ROUNDS = 12

ACCESS_TOKEN_TTL = timedelta(hours=8)
REMEMBER_TOKEN_TTL = timedelta(days=7)


def hash_password(password: str) -> str:
    salt = bcrypt.gensalt(rounds=BCRYPT_ROUNDS)
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except ValueError:
        return False


class TokenError(Exception):
    """The token is missing, malformed, expired or signed with another secret."""


class _HasIdAndRole(Protocol):
    id: int
    role: str


def create_access_token(
    user: _HasIdAndRole,
    settings: Settings,
    *,
    remember: bool = False,
    now: datetime | None = None,
) -> str:
    """JWT with ``sub`` (user id), ``role``, ``iat`` and ``exp`` (8 h, or 7 days if remember)."""
    issued = (now or datetime.now(UTC)).replace(microsecond=0)
    ttl = REMEMBER_TOKEN_TTL if remember else ACCESS_TOKEN_TTL
    payload = {"sub": str(user.id), "role": user.role, "iat": issued, "exp": issued + ttl}
    return jwt.encode(payload, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str, settings: Settings) -> dict[str, Any]:
    try:
        return jwt.decode(
            token,
            settings.jwt_secret,
            algorithms=[settings.jwt_algorithm],
            options={"require": ["sub", "exp"]},
        )
    except jwt.PyJWTError as exc:
        raise TokenError(str(exc)) from exc
