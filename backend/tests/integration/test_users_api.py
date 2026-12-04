"""X1-API: surveyor management (W07)."""

import unicodedata
from datetime import UTC, datetime

import pytest
from sqlalchemy import select

from app.models import User
from app.security import verify_password


# --- auth -------------------------------------------------------------------


@pytest.mark.parametrize(
    ("method", "url", "body"),
    [
        ("get", "/api/users", None),
        ("post", "/api/users", {"name": "X", "username": "x", "password": "secret12"}),
        ("put", "/api/users/1/assignments", {"survey_ids": []}),
        ("post", "/api/users/1/reset-password", None),
    ],
)
def test_users_routes_are_admin_only(client, surveyor_headers, method, url, body):
    kwargs = {"json": body} if body is not None else {}
    assert getattr(client, method)(url, **kwargs).status_code == 401
    assert getattr(client, method)(url, headers=surveyor_headers, **kwargs).status_code == 403


# --- list -------------------------------------------------------------------


def test_list_surveyors_with_counts_region_and_assignments(client, db, factories, admin_headers):
    s1, v1, _ = factories.make_published_survey(db)
    s2 = factories.make_survey(db)
    anita = factories.make_user(db, username="anita", name="Anita", region="Khordha")
    rahul = factories.make_user(db, username="rahul", name="Rahul", region="Cuttack")
    rahul.last_active_at = datetime(2026, 11, 30, 10, 42, 18, tzinfo=UTC)
    db.commit()
    factories.assign(db, anita, s2)
    factories.assign(db, anita, s1)
    for _ in range(3):
        factories.make_response(db, v1, anita)
    factories.make_response(db, v1, rahul)

    res = client.get("/api/users", headers=admin_headers)
    assert res.status_code == 200
    body = res.json()
    # Admins are not listed.
    assert [u["username"] for u in body] == ["anita", "rahul"]
    a, r = body
    assert a == {
        "id": anita.id,
        "name": "Anita",
        "username": "anita",
        "role": "surveyor",
        "must_change_password": False,
        "region": "Khordha",
        "response_count": 3,
        "last_active_at": None,
        "survey_ids": sorted([s1.id, s2.id]),
        "created_at": a["created_at"],
    }
    assert a["created_at"].endswith("Z")
    assert r["response_count"] == 1
    assert r["last_active_at"] == "2026-11-30T10:42:18Z"
    assert r["survey_ids"] == []


# --- create -----------------------------------------------------------------


def test_create_surveyor(client, db, factories, admin_headers):
    survey = factories.make_survey(db)
    res = client.post(
        "/api/users",
        headers=admin_headers,
        json={
            "name": "Priya Nair",
            "username": "priya.nair",
            "password": "Welcome@123",
            "region": "Puri",
            "survey_ids": [survey.id],
        },
    )
    assert res.status_code == 201
    body = res.json()
    assert body["username"] == "priya.nair"
    assert body["role"] == "surveyor"
    assert body["must_change_password"] is True  # default
    assert body["region"] == "Puri"
    assert body["response_count"] == 0
    assert body["last_active_at"] is None
    assert body["survey_ids"] == [survey.id]

    db.expire_all()
    user = db.get(User, body["id"])
    assert verify_password("Welcome@123", user.password_hash)
    assert [s.id for s in user.assigned_surveys] == [survey.id]


def test_create_lowercases_username_and_honours_must_change_false(client, admin_headers):
    res = client.post(
        "/api/users",
        headers=admin_headers,
        json={
            "name": "R",
            "username": "  Rahul.Verma ",
            "password": "secret12",
            "must_change_password": False,
        },
    )
    assert res.status_code == 201
    assert res.json()["username"] == "rahul.verma"
    assert res.json()["must_change_password"] is False
    assert res.json()["survey_ids"] == []


def test_create_accepts_hindi_username(client, db, admin_headers):
    res = client.post(
        "/api/users",
        headers=admin_headers,
        json={"name": "सुनीता देवी", "username": " सुनीता ", "password": "survey123"},
    )
    assert res.status_code == 201
    assert res.json()["username"] == "सुनीता"
    assert res.json()["name"] == "सुनीता देवी"


def test_create_stores_hindi_username_in_one_canonical_form(client, db, admin_headers):
    # "क़" can be typed as one code point (U+0958) or as क + nukta (U+0915 U+093C).
    # Both must be stored the same way (NFC), or the same name could exist twice / fail to log in.
    precomposed = "क़ारी"  # क़ारी, single code point
    decomposed = "क़ारी"  # क़ारी, क + nukta
    res = client.post(
        "/api/users",
        headers=admin_headers,
        json={"name": "Q", "username": precomposed, "password": "secret12"},
    )
    assert res.status_code == 201
    assert res.json()["username"] == unicodedata.normalize("NFC", precomposed)
    dup = client.post(
        "/api/users",
        headers=admin_headers,
        json={"name": "Q2", "username": decomposed, "password": "secret12"},
    )
    assert dup.status_code == 409


@pytest.mark.parametrize(
    "username",
    ["has space", "", "bad/char", "सुनीता देवी", "சுனிதா", "user😀"],
)
def test_create_rejects_invalid_username(client, admin_headers, username):
    res = client.post(
        "/api/users",
        headers=admin_headers,
        json={"name": "X", "username": username, "password": "secret12"},
    )
    assert res.status_code == 422


def test_create_requires_fields(client, admin_headers):
    assert client.post("/api/users", headers=admin_headers, json={"name": "X"}).status_code == 422


def test_create_duplicate_username_409(client, db, factories, admin_headers):
    factories.make_user(db, username="anita")
    res = client.post(
        "/api/users",
        headers=admin_headers,
        json={"name": "A", "username": "ANITA", "password": "secret12"},
    )
    assert res.status_code == 409
    assert res.json()["detail"] == "Username already exists"


def test_create_unknown_survey_404_and_nothing_created(client, db, admin_headers):
    res = client.post(
        "/api/users",
        headers=admin_headers,
        json={"name": "A", "username": "newbie", "password": "secret12", "survey_ids": [999]},
    )
    assert res.status_code == 404
    assert res.json()["detail"] == "Survey 999 not found"
    assert db.scalar(select(User).where(User.username == "newbie")) is None


# --- assignments ------------------------------------------------------------


def test_replace_assignments(client, db, factories, admin_headers):
    s1, s2, s3 = (factories.make_survey(db) for _ in range(3))
    user = factories.make_user(db)
    factories.assign(db, user, s1)
    factories.assign(db, user, s2)

    res = client.put(
        f"/api/users/{user.id}/assignments",
        headers=admin_headers,
        json={"survey_ids": [s3.id, s2.id, s3.id]},
    )
    assert res.status_code == 200
    assert res.json() == {"user_id": user.id, "survey_ids": sorted([s2.id, s3.id])}
    db.expire_all()
    assert [s.id for s in db.get(User, user.id).assigned_surveys] == sorted([s2.id, s3.id])

    res = client.put(
        f"/api/users/{user.id}/assignments", headers=admin_headers, json={"survey_ids": []}
    )
    assert res.json()["survey_ids"] == []


def test_replace_assignments_unknown_user_or_survey(client, db, factories, admin_headers, admin_user):
    s1 = factories.make_survey(db)
    user = factories.make_user(db)
    factories.assign(db, user, s1)

    res = client.put("/api/users/9999/assignments", headers=admin_headers, json={"survey_ids": []})
    assert res.status_code == 404
    assert res.json()["detail"] == "User not found"

    # Admins are not surveyors.
    res = client.put(
        f"/api/users/{admin_user.id}/assignments", headers=admin_headers, json={"survey_ids": []}
    )
    assert res.status_code == 404

    res = client.put(
        f"/api/users/{user.id}/assignments", headers=admin_headers, json={"survey_ids": [777]}
    )
    assert res.status_code == 404
    assert res.json()["detail"] == "Survey 777 not found"
    db.expire_all()
    assert [s.id for s in db.get(User, user.id).assigned_surveys] == [s1.id]


# --- reset password ---------------------------------------------------------


def test_reset_password(client, db, factories, admin_headers):
    user = factories.make_user(db, must_change_password=False)

    res = client.post(f"/api/users/{user.id}/reset-password", headers=admin_headers)
    assert res.status_code == 200
    body = res.json()
    assert body["user_id"] == user.id
    assert body["must_change_password"] is True
    temp = body["temporary_password"]
    assert 10 <= len(temp) <= 14
    assert " " not in temp

    db.expire_all()
    fresh = db.get(User, user.id)
    assert fresh.must_change_password is True
    assert verify_password(temp, fresh.password_hash)
    assert not verify_password("password123", fresh.password_hash)

    # The temporary password works for login.
    login = client.post("/api/auth/login", json={"username": user.username, "password": temp})
    assert login.status_code == 200

    other = client.post(f"/api/users/{user.id}/reset-password", headers=admin_headers).json()
    assert other["temporary_password"] != temp


def test_reset_password_unknown_user_404(client, admin_headers):
    res = client.post("/api/users/9999/reset-password", headers=admin_headers)
    assert res.status_code == 404
    assert res.json()["detail"] == "User not found"


def test_create_surveyor_password_minimum_matches_change_password(client, admin_headers):
    res = client.post(
        "/api/users",
        headers=admin_headers,
        json={"name": "Short Pass", "username": "short.pass", "password": "abc1234", "region": "Puri"},
    )
    assert res.status_code == 422
