"""X5: GET/PUT /api/settings (admin only). Contract: docs/api-examples.json."""

import pytest

from app.models import Setting
from app.services.ai_interpret import get_threshold

URL = "/api/settings"


def test_requires_auth(client):
    assert client.get(URL).status_code == 401
    assert client.put(URL, json={}).status_code == 401


def test_admin_only(client, surveyor_headers):
    r = client.get(URL, headers=surveyor_headers)
    assert r.status_code == 403 and r.json() == {"detail": "Admin role required"}
    r = client.put(URL, json={"confidence_threshold": 0.5}, headers=surveyor_headers)
    assert r.status_code == 403 and r.json() == {"detail": "Admin role required"}


def test_get_defaults_from_env_when_no_rows(client, admin_headers, settings):
    r = client.get(URL, headers=admin_headers)
    assert r.status_code == 200
    assert r.json() == {
        "workspace_name": settings.workspace_name,
        "workspace_region": settings.workspace_region,
        "confidence_threshold": 0.7,
        "gemini_model": settings.gemini_model,
    }


def test_get_seeded_matches_contract(client, seeded_db, admin_headers):
    r = client.get(URL, headers=admin_headers)
    assert r.json() == {
        "workspace_name": "NABARD Field Pilot",
        "workspace_region": "Odisha",
        "confidence_threshold": 0.7,
        "gemini_model": "gemini-3.5-flash-lite",
    }


def test_db_rows_override_env(client, db, admin_headers):
    db.add_all(
        [
            Setting(key="workspace_name", value="Pilot B"),
            Setting(key="workspace_region", value="Bihar"),
            Setting(key="gemini_model", value="gemini-2.5-pro"),
            Setting(key="confidence_threshold", value="0.55"),
        ]
    )
    db.commit()
    assert client.get(URL, headers=admin_headers).json() == {
        "workspace_name": "Pilot B",
        "workspace_region": "Bihar",
        "confidence_threshold": 0.55,
        "gemini_model": "gemini-2.5-pro",
    }


def test_bad_threshold_row_falls_back_to_default(client, db, admin_headers):
    db.add(Setting(key="confidence_threshold", value="oops"))
    db.commit()
    assert client.get(URL, headers=admin_headers).json()["confidence_threshold"] == 0.7


def test_put_partial_update(client, seeded_db, admin_headers, session_factory):
    r = client.put(URL, json={"confidence_threshold": 0.75}, headers=admin_headers)
    assert r.status_code == 200
    assert r.json() == {
        "workspace_name": "NABARD Field Pilot",
        "workspace_region": "Odisha",
        "confidence_threshold": 0.75,
        "gemini_model": "gemini-3.5-flash-lite",
    }
    # Persisted, and the AI interpret threshold reads the new value.
    with session_factory() as s:
        assert get_threshold(s) == 0.75
    assert client.get(URL, headers=admin_headers).json()["confidence_threshold"] == 0.75


def test_put_all_fields_trims_strings(client, admin_headers):
    body = {
        "workspace_name": "  Pilot B ",
        "workspace_region": "Bihar",
        "gemini_model": "gemini-2.5-pro",
        "confidence_threshold": 0,
    }
    r = client.put(URL, json=body, headers=admin_headers)
    assert r.status_code == 200
    assert r.json() == {
        "workspace_name": "Pilot B",
        "workspace_region": "Bihar",
        "confidence_threshold": 0.0,
        "gemini_model": "gemini-2.5-pro",
    }


def test_put_threshold_bounds_inclusive(client, admin_headers):
    for v in (0, 1, 0.5):
        r = client.put(URL, json={"confidence_threshold": v}, headers=admin_headers)
        assert r.status_code == 200 and r.json()["confidence_threshold"] == v


@pytest.mark.parametrize("value", [-0.01, 1.01, 5])
def test_put_threshold_out_of_range_422(client, admin_headers, value):
    r = client.put(URL, json={"confidence_threshold": value}, headers=admin_headers)
    assert r.status_code == 422
    assert r.json() == {"detail": "confidence_threshold must be between 0 and 1"}


def test_put_threshold_not_a_number_422(client, admin_headers):
    r = client.put(URL, json={"confidence_threshold": "high"}, headers=admin_headers)
    assert r.status_code == 422


@pytest.mark.parametrize("field", ["workspace_name", "workspace_region", "gemini_model"])
@pytest.mark.parametrize("value", ["", "   ", None])
def test_put_empty_strings_422(client, admin_headers, field, value):
    r = client.put(URL, json={field: value}, headers=admin_headers)
    assert r.status_code == 422
    assert r.json() == {"detail": f"{field} must not be empty"}


def test_put_too_long_422(client, admin_headers):
    r = client.put(URL, json={"workspace_name": "x" * 121}, headers=admin_headers)
    assert r.status_code == 422
    assert r.json() == {"detail": "workspace_name must be at most 120 characters"}


def test_put_invalid_leaves_nothing_changed(client, seeded_db, admin_headers):
    r = client.put(
        URL,
        json={"workspace_name": "New", "confidence_threshold": 2},
        headers=admin_headers,
    )
    assert r.status_code == 422
    assert client.get(URL, headers=admin_headers).json()["workspace_name"] == "NABARD Field Pilot"


def test_put_ignores_unknown_fields(client, admin_headers):
    r = client.put(URL, json={"admin_password": "x"}, headers=admin_headers)
    assert r.status_code == 200
    assert "admin_password" not in r.json()
