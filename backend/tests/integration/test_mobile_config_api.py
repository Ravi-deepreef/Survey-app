"""X5: GET /api/mobile/config (surveyor or admin). Contract: docs/api-examples.json."""

from app.models import Setting

URL = "/api/mobile/config"


def test_requires_auth(client):
    r = client.get(URL)
    assert r.status_code == 401 and r.json() == {"detail": "Not authenticated"}


def test_default_contract(client, surveyor_headers):
    r = client.get(URL, headers=surveyor_headers)
    assert r.status_code == 200
    assert r.json() == {"confidence_threshold": 0.7, "max_attempts": 2}


def test_admin_allowed(client, admin_headers):
    assert client.get(URL, headers=admin_headers).status_code == 200


def test_reflects_setting(client, db, surveyor_headers):
    db.add(Setting(key="confidence_threshold", value="0.8"))
    db.commit()
    assert client.get(URL, headers=surveyor_headers).json()["confidence_threshold"] == 0.8


def test_reflects_put_settings(client, admin_headers, surveyor_headers):
    client.put("/api/settings", json={"confidence_threshold": 0.65}, headers=admin_headers)
    assert client.get(URL, headers=surveyor_headers).json() == {
        "confidence_threshold": 0.65,
        "max_attempts": 2,
    }
