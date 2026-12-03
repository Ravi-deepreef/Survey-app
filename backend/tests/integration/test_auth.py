from datetime import UTC, datetime, timedelta

import jwt
import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.config import get_settings
from app.db import get_db
from app.deps import get_current_user, require_role
from app.models import User
from app.security import create_access_token


def _login(client, username="anita.sharma", password="survey123", remember=False):
    return client.post(
        "/api/auth/login",
        json={"username": username, "password": password, "remember": remember},
    )


def test_login_returns_token_and_user(client, seeded_db):
    res = _login(client)
    assert res.status_code == 200
    body = res.json()
    assert body["token_type"] == "bearer"
    assert body["access_token"]
    user = body["user"]
    assert user["username"] == "anita.sharma"
    assert user["name"] == "Anita Sharma"
    assert user["role"] == "surveyor"
    assert user["must_change_password"] is False
    assert isinstance(user["id"], int)


def test_admin_can_login_with_email(client, seeded_db, settings):
    res = _login(client, settings.admin_username, settings.admin_password)
    assert res.status_code == 200
    assert res.json()["user"]["role"] == "admin"


def test_wrong_password_returns_401(client, seeded_db):
    res = _login(client, password="wrong")
    assert res.status_code == 401
    assert res.json()["detail"] == "Invalid username or password"


def test_unknown_user_returns_401(client, seeded_db):
    assert _login(client, username="nobody").status_code == 401


def test_hindi_username_can_login(client, seeded_db):
    res = _login(client, username="सुनीता")
    assert res.status_code == 200
    assert res.json()["user"]["name"] == "सुनीता देवी"


def test_hindi_username_login_accepts_any_unicode_form(client, db, factories):
    # "क़" can arrive as one code point (U+0958) or as क + nukta. Usernames are stored in NFC
    # (क + nukta, since U+0958 never recomposes), so login must normalise what was typed.
    factories.make_user(db, username="क़ारी", password="secret12")  # क़ारी, NFC
    res = _login(client, username=" क़ारी ", password="secret12")  # single code point
    assert res.status_code == 200


def test_login_validates_body(client):
    assert client.post("/api/auth/login", json={"username": "x"}).status_code == 422


def test_remember_defaults_to_false(client, seeded_db, settings):
    res = client.post("/api/auth/login", json={"username": "anita.sharma", "password": "survey123"})
    token = res.json()["access_token"]
    payload = jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])
    assert payload["exp"] - payload["iat"] == 8 * 3600


@pytest.mark.parametrize("remember, ttl", [(False, timedelta(hours=8)), (True, timedelta(days=7))])
def test_expiry_follows_remember_flag(client, seeded_db, settings, remember, ttl):
    before = datetime.now(UTC).replace(microsecond=0)
    token = _login(client, remember=remember).json()["access_token"]
    exp = datetime.fromtimestamp(
        jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])["exp"], UTC
    )
    assert before + ttl <= exp <= datetime.now(UTC) + ttl


def test_login_updates_last_active_at(client, seeded_db):
    _login(client)
    seeded_db.expire_all()
    user = seeded_db.scalar(select(User).where(User.username == "anita.sharma"))
    assert user.last_active_at is not None


def test_me_returns_current_user(client, surveyor_headers, surveyor_user):
    res = client.get("/api/auth/me", headers=surveyor_headers)
    assert res.status_code == 200
    assert res.json()["id"] == surveyor_user.id
    assert res.json()["role"] == "surveyor"


def test_me_with_login_token(client, seeded_db):
    token = _login(client).json()["access_token"]
    res = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert res.json()["username"] == "anita.sharma"


def test_me_without_token_returns_401(client):
    res = client.get("/api/auth/me")
    assert res.status_code == 401
    assert res.headers["www-authenticate"] == "Bearer"


def test_me_with_bad_token_returns_401(client):
    res = client.get("/api/auth/me", headers={"Authorization": "Bearer garbage"})
    assert res.status_code == 401


def test_token_for_deleted_user_returns_401(client, db, surveyor_user, surveyor_headers):
    db.delete(surveyor_user)
    db.commit()
    assert client.get("/api/auth/me", headers=surveyor_headers).status_code == 401


def test_authenticated_request_updates_last_active_at(
    client, db, surveyor_user, surveyor_headers
):
    assert surveyor_user.last_active_at is None
    client.get("/api/auth/me", headers=surveyor_headers)
    db.expire_all()
    assert db.get(User, surveyor_user.id).last_active_at is not None


# --- require_role, exercised on a throwaway app ------------------------------


@pytest.fixture
def role_client(session_factory, settings):
    mini = FastAPI()

    @mini.get("/admin-only", dependencies=[Depends(require_role("admin"))])
    def admin_only():
        return {"ok": True}

    @mini.get("/surveyor-only")
    def surveyor_only(user: User = Depends(require_role("surveyor"))):
        return {"id": user.id}

    @mini.get("/any")
    def any_user(user: User = Depends(get_current_user)):
        return {"role": user.role}

    def _get_db():
        s = session_factory()
        try:
            yield s
        finally:
            s.close()

    mini.dependency_overrides[get_db] = _get_db
    mini.dependency_overrides[get_settings] = lambda: settings
    return TestClient(mini)


def test_surveyor_on_admin_route_returns_403(role_client, surveyor_headers):
    res = role_client.get("/admin-only", headers=surveyor_headers)
    assert res.status_code == 403
    assert res.json()["detail"] == "Admin role required"


def test_role_detail_messages_match_contract():
    from fastapi import HTTPException

    from app.deps import require_role
    from app.models import User

    def detail(roles, user_role):
        try:
            require_role(*roles)(User(role=user_role))
        except HTTPException as exc:
            return exc.detail

    assert detail(("admin",), "surveyor") == "Admin role required"
    assert detail(("surveyor",), "admin") == "Surveyor role required"


def test_admin_on_admin_route_returns_200(role_client, admin_headers):
    assert role_client.get("/admin-only", headers=admin_headers).status_code == 200


def test_admin_on_surveyor_route_returns_403(role_client, admin_headers):
    assert role_client.get("/surveyor-only", headers=admin_headers).status_code == 403


def test_surveyor_route_returns_user(role_client, surveyor_headers, surveyor_user):
    res = role_client.get("/surveyor-only", headers=surveyor_headers)
    assert res.json() == {"id": surveyor_user.id}


def test_any_authenticated_user(role_client, admin_headers):
    assert role_client.get("/any", headers=admin_headers).json() == {"role": "admin"}


def test_role_check_requires_auth_first(role_client):
    assert role_client.get("/admin-only").status_code == 401


def test_role_comes_from_db_not_token(role_client, db, surveyor_user, settings):
    """A token minted while the user was admin must not keep admin rights."""
    surveyor_user.role = "admin"
    token = create_access_token(surveyor_user, settings)
    surveyor_user.role = "surveyor"
    db.commit()
    res = role_client.get("/admin-only", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 403


def test_require_role_rejects_unknown_role():
    with pytest.raises(ValueError):
        require_role("superuser")


def test_auth_routes_in_openapi(client):
    paths = client.get("/openapi.json").json()["paths"]
    assert "/api/auth/login" in paths
    assert "/api/auth/me" in paths
