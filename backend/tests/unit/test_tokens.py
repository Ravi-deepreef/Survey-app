from datetime import UTC, datetime, timedelta
from types import SimpleNamespace

import jwt
import pytest

from app.security import (
    ACCESS_TOKEN_TTL,
    REMEMBER_TOKEN_TTL,
    TokenError,
    create_access_token,
    decode_access_token,
)

USER = SimpleNamespace(id=7, role="surveyor")


def _exp(token, settings):
    payload = jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
    return datetime.fromtimestamp(payload["exp"], UTC)


def test_ttls_match_spec():
    assert ACCESS_TOKEN_TTL == timedelta(hours=8)
    assert REMEMBER_TOKEN_TTL == timedelta(days=7)


@pytest.mark.parametrize("remember, ttl", [(False, timedelta(hours=8)), (True, timedelta(days=7))])
def test_expiry_follows_remember_flag(settings, remember, ttl):
    now = datetime.now(UTC).replace(microsecond=0)
    token = create_access_token(USER, settings, remember=remember, now=now)
    assert _exp(token, settings) == now + ttl


def test_decode_roundtrip(settings):
    payload = decode_access_token(create_access_token(USER, settings), settings)
    assert payload["sub"] == "7"
    assert payload["role"] == "surveyor"


def test_decode_rejects_wrong_secret(settings):
    token = create_access_token(USER, settings)
    other = settings.model_copy(update={"jwt_secret": "another-secret-that-is-at-least-32-bytes"})
    with pytest.raises(TokenError):
        decode_access_token(token, other)


def test_decode_rejects_expired(settings):
    old = datetime.now(UTC) - timedelta(days=30)
    token = create_access_token(USER, settings, now=old)
    with pytest.raises(TokenError):
        decode_access_token(token, settings)


def test_decode_rejects_garbage(settings):
    with pytest.raises(TokenError):
        decode_access_token("not.a.jwt", settings)
