"""X3-API: request access (W01) + admin review (W07 Requests tab)."""

from datetime import UTC, datetime

import pytest
from sqlalchemy import func, select

from app.models import AccessRequest

PAYLOAD = {
    "name": "Sunita Das",
    "email": "sunita.das@example.org",
    "note": "Field coordinator for the Puri block.",
}


def _make(db, **fields):
    fields.setdefault("name", "Someone")
    fields.setdefault("email", "someone@example.org")
    req = AccessRequest(**fields)
    db.add(req)
    db.commit()
    return req


# --- POST (public) ----------------------------------------------------------


def test_create_access_request_is_public_and_pending(client, db):
    res = client.post("/api/access-requests", json=PAYLOAD)
    assert res.status_code == 201
    body = res.json()
    assert body["name"] == "Sunita Das"
    assert body["email"] == "sunita.das@example.org"
    assert body["note"] == PAYLOAD["note"]
    assert body["status"] == "pending"
    assert body["created_at"].endswith("Z")
    stored = db.get(AccessRequest, body["id"])
    assert stored.status == "pending"


def test_create_normalizes_email_and_note_optional(client):
    res = client.post(
        "/api/access-requests", json={"name": " Mohan ", "email": " Mohan@Example.ORG "}
    )
    assert res.status_code == 201
    assert res.json()["email"] == "mohan@example.org"
    assert res.json()["name"] == "Mohan"
    assert res.json()["note"] is None


@pytest.mark.parametrize(
    "body",
    [
        {"email": "a@b.org"},
        {"name": "A"},
        {"name": "", "email": "a@b.org"},
        {"name": "A", "email": "not-an-email"},
        {"name": "A", "email": "a@b"},
        {"name": "A", "email": "a b@c.org"},
    ],
)
def test_create_validation(client, db, body):
    assert client.post("/api/access-requests", json=body).status_code == 422
    assert db.scalar(select(func.count(AccessRequest.id))) == 0


def test_duplicate_pending_email_returns_existing(client, db):
    first = client.post("/api/access-requests", json=PAYLOAD).json()
    again = client.post(
        "/api/access-requests", json={**PAYLOAD, "email": "SUNITA.DAS@example.org"}
    )
    assert again.status_code == 201
    assert again.json()["id"] == first["id"]
    assert db.scalar(select(func.count(AccessRequest.id))) == 1


def test_new_request_allowed_after_previous_was_processed(client, db):
    _make(db, email="sunita.das@example.org", status="rejected")
    res = client.post("/api/access-requests", json=PAYLOAD)
    assert res.status_code == 201
    assert db.scalar(select(func.count(AccessRequest.id))) == 2


# --- GET (admin) ------------------------------------------------------------


def test_list_is_admin_only(client, surveyor_headers):
    assert client.get("/api/access-requests").status_code == 401
    assert client.get("/api/access-requests", headers=surveyor_headers).status_code == 403


def test_list_newest_first_with_status_filter(client, db, admin_headers):
    old = _make(db, email="a@x.org", created_at=datetime(2026, 11, 28, tzinfo=UTC), status="rejected")
    new = _make(db, email="b@x.org", created_at=datetime(2026, 11, 30, tzinfo=UTC))

    res = client.get("/api/access-requests", headers=admin_headers)
    assert res.status_code == 200
    assert [r["id"] for r in res.json()] == [new.id, old.id]

    res = client.get("/api/access-requests?status=pending", headers=admin_headers)
    assert [r["id"] for r in res.json()] == [new.id]

    res = client.get("/api/access-requests?status=bogus", headers=admin_headers)
    assert res.status_code == 422


# --- PATCH (admin) ----------------------------------------------------------


def test_patch_is_admin_only(client, db, surveyor_headers):
    req = _make(db)
    url = f"/api/access-requests/{req.id}"
    assert client.patch(url, json={"status": "approved"}).status_code == 401
    assert client.patch(url, json={"status": "approved"}, headers=surveyor_headers).status_code == 403


@pytest.mark.parametrize("new_status", ["approved", "rejected"])
def test_patch_sets_status(client, db, admin_headers, new_status):
    req = _make(db)
    res = client.patch(
        f"/api/access-requests/{req.id}", headers=admin_headers, json={"status": new_status}
    )
    assert res.status_code == 200
    assert res.json()["status"] == new_status
    assert res.json()["id"] == req.id
    db.expire_all()
    assert db.get(AccessRequest, req.id).status == new_status


def test_patch_errors(client, db, admin_headers):
    req = _make(db)
    url = f"/api/access-requests/{req.id}"
    assert client.patch(url, headers=admin_headers, json={"status": "pending"}).status_code == 422
    assert client.patch(url, headers=admin_headers, json={}).status_code == 422

    res = client.patch("/api/access-requests/999", headers=admin_headers, json={"status": "approved"})
    assert res.status_code == 404
    assert res.json()["detail"] == "Access request not found"

    assert client.patch(url, headers=admin_headers, json={"status": "approved"}).status_code == 200
    res = client.patch(url, headers=admin_headers, json={"status": "rejected"})
    assert res.status_code == 409
    assert res.json()["detail"] == "Access request already processed"
