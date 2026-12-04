"""POST /api/auth/change-password (X2-API, issue #23)."""

from app.models import User
from app.security import verify_password
from tests.conftest import auth_headers
from tests.factories import DEFAULT_PASSWORD

URL = "/api/auth/change-password"


def _user(factories, db, **fields):
    return factories.make_user(db, username="priya.nair", name="Priya Nair", **fields)


def test_changes_password_and_clears_flag(client, db, factories, settings):
    user = _user(factories, db, must_change_password=True)
    res = client.post(
        URL,
        json={"old_password": DEFAULT_PASSWORD, "new_password": "priya-new-2026"},
        headers=auth_headers(user, settings),
    )
    assert res.status_code == 200
    body = res.json()
    assert body["id"] == user.id
    assert body["name"] == "Priya Nair"
    assert body["username"] == "priya.nair"
    assert body["role"] == "surveyor"
    assert body["must_change_password"] is False
    db.expire_all()
    fresh = db.get(User, user.id)
    assert fresh.must_change_password is False
    assert verify_password("priya-new-2026", fresh.password_hash)
    assert not verify_password(DEFAULT_PASSWORD, fresh.password_hash)


def test_new_password_works_for_login(client, db, factories, settings):
    user = _user(factories, db)
    client.post(
        URL,
        json={"old_password": DEFAULT_PASSWORD, "new_password": "priya-new-2026"},
        headers=auth_headers(user, settings),
    )
    ok = client.post(
        "/api/auth/login", json={"username": "priya.nair", "password": "priya-new-2026"}
    )
    assert ok.status_code == 200
    assert ok.json()["user"]["must_change_password"] is False
    old = client.post(
        "/api/auth/login", json={"username": "priya.nair", "password": DEFAULT_PASSWORD}
    )
    assert old.status_code == 401


def test_admin_can_change_password(client, admin_user, admin_headers):
    res = client.post(
        URL,
        json={"old_password": DEFAULT_PASSWORD, "new_password": "admin-new-2026"},
        headers=admin_headers,
    )
    assert res.status_code == 200
    assert res.json()["role"] == "admin"


def test_wrong_old_password_rejected_and_flag_kept(client, db, factories, settings):
    user = _user(factories, db, must_change_password=True)
    res = client.post(
        URL,
        json={"old_password": "not-it-at-all", "new_password": "priya-new-2026"},
        headers=auth_headers(user, settings),
    )
    assert res.status_code == 422
    assert res.json()["detail"] == "Old password is incorrect"
    db.expire_all()
    fresh = db.get(User, user.id)
    assert fresh.must_change_password is True
    assert verify_password(DEFAULT_PASSWORD, fresh.password_hash)


def test_short_new_password_rejected(client, db, factories, settings):
    user = _user(factories, db)
    res = client.post(
        URL,
        json={"old_password": DEFAULT_PASSWORD, "new_password": "short"},
        headers=auth_headers(user, settings),
    )
    assert res.status_code == 422
    assert res.json()["detail"] == "New password must be at least 8 characters"


def test_new_password_must_differ_from_old(client, db, factories, settings):
    user = _user(factories, db)
    res = client.post(
        URL,
        json={"old_password": DEFAULT_PASSWORD, "new_password": DEFAULT_PASSWORD},
        headers=auth_headers(user, settings),
    )
    assert res.status_code == 422
    assert res.json()["detail"] == "New password must be different from the old password"


def test_requires_auth(client):
    res = client.post(URL, json={"old_password": "a", "new_password": "bbbbbbbbbb"})
    assert res.status_code == 401
    assert res.json()["detail"] == "Not authenticated"


def test_missing_fields_422(client, surveyor_headers):
    res = client.post(URL, json={"old_password": DEFAULT_PASSWORD}, headers=surveyor_headers)
    assert res.status_code == 422
