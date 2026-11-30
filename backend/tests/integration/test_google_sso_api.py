"""POST /api/auth/google (X8-API, issue #35). Google is never called: the verifier is faked."""

import jwt
import pytest

from app.main import app
from app.routers.auth_google import get_google_verifier
from app.services.auth_extras import GoogleTokenError

URL = "/api/auth/google"
CLIENT_ID = "test-client.apps.googleusercontent.com"


class FakeVerifier:
    def __init__(self, claims=None, error=False):
        self.claims = claims or {}
        self.error = error
        self.calls = []

    def __call__(self, token, client_id):
        self.calls.append((token, client_id))
        if self.error:
            raise GoogleTokenError("bad token")
        return self.claims


@pytest.fixture
def google_settings(settings):
    settings.google_client_id = CLIENT_ID
    return settings


@pytest.fixture
def use_verifier(client):
    def _install(verifier):
        app.dependency_overrides[get_google_verifier] = lambda: verifier
        return verifier

    return _install


def test_admin_email_gets_token(client, google_settings, admin_user, use_verifier):
    fake = use_verifier(FakeVerifier({"email": admin_user.username, "email_verified": True}))
    res = client.post(URL, json={"id_token": "tok-123"})
    assert res.status_code == 200
    body = res.json()
    assert body["token_type"] == "bearer"
    assert body["user"]["id"] == admin_user.id
    assert body["user"]["role"] == "admin"
    assert body["user"]["must_change_password"] is False
    payload = jwt.decode(body["access_token"], google_settings.jwt_secret, algorithms=["HS256"])
    assert payload["sub"] == str(admin_user.id)
    assert payload["role"] == "admin"
    assert fake.calls == [("tok-123", CLIENT_ID)]


def test_token_works_on_me(client, google_settings, admin_user, use_verifier):
    use_verifier(FakeVerifier({"email": admin_user.username, "email_verified": True}))
    token = client.post(URL, json={"id_token": "t"}).json()["access_token"]
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["username"] == admin_user.username


def test_email_match_is_case_insensitive(client, google_settings, admin_user, use_verifier):
    use_verifier(FakeVerifier({"email": admin_user.username.upper(), "email_verified": True}))
    res = client.post(URL, json={"id_token": "t"})
    assert res.status_code == 200
    assert res.json()["user"]["id"] == admin_user.id


def test_unknown_email_403(client, google_settings, admin_user, use_verifier):
    use_verifier(FakeVerifier({"email": "stranger@gmail.com", "email_verified": True}))
    res = client.post(URL, json={"id_token": "t"})
    assert res.status_code == 403
    assert res.json()["detail"] == "This Google account is not an admin of this workspace"


def test_surveyor_email_403(client, db, factories, google_settings, use_verifier):
    factories.make_user(db, username="field.worker@gmail.com", role="surveyor")
    use_verifier(FakeVerifier({"email": "field.worker@gmail.com", "email_verified": True}))
    assert client.post(URL, json={"id_token": "t"}).status_code == 403


def test_unverified_email_403(client, google_settings, admin_user, use_verifier):
    use_verifier(FakeVerifier({"email": admin_user.username, "email_verified": False}))
    assert client.post(URL, json={"id_token": "t"}).status_code == 403


def test_invalid_token_401(client, google_settings, admin_user, use_verifier):
    use_verifier(FakeVerifier(error=True))
    res = client.post(URL, json={"id_token": "garbage"})
    assert res.status_code == 401
    assert res.json()["detail"] == "Invalid Google ID token"


def test_not_configured_503(client, settings, admin_user, use_verifier):
    assert settings.google_client_id == ""
    fake = use_verifier(FakeVerifier({"email": admin_user.username, "email_verified": True}))
    res = client.post(URL, json={"id_token": "t"})
    assert res.status_code == 503
    assert res.json()["detail"] == "Google sign-in is not configured"
    assert fake.calls == []


def test_missing_token_422(client, google_settings):
    assert client.post(URL, json={}).status_code == 422


def test_default_verifier_maps_google_errors(monkeypatch):
    """The real verifier wraps google-auth ValueError as GoogleTokenError."""
    from google.oauth2 import id_token as google_id_token

    def boom(token, request, client_id):
        raise ValueError("Wrong audience")

    monkeypatch.setattr(google_id_token, "verify_oauth2_token", boom)
    with pytest.raises(GoogleTokenError):
        get_google_verifier()("t", CLIENT_ID)


def test_default_verifier_returns_claims(monkeypatch):
    from google.oauth2 import id_token as google_id_token

    seen = {}

    def ok(token, request, client_id):
        seen["args"] = (token, client_id)
        return {"email": "a@b.c", "email_verified": True}

    monkeypatch.setattr(google_id_token, "verify_oauth2_token", ok)
    assert get_google_verifier()("tok", CLIENT_ID) == {"email": "a@b.c", "email_verified": True}
    assert seen["args"] == ("tok", CLIENT_ID)
