"""X4: GET /api/search (command palette)."""

URL = "/api/search"


def test_requires_auth(client):
    assert client.get(URL, params={"q": "a"}).status_code == 401


def test_admin_only(client, surveyor_headers):
    assert client.get(URL, params={"q": "a"}, headers=surveyor_headers).status_code == 403


def test_empty_query_returns_empty_lists(client, db, admin_headers, factories):
    factories.make_survey(db, title="Anything")
    for params in ({}, {"q": ""}, {"q": "   "}):
        r = client.get(URL, params=params, headers=admin_headers)
        assert r.status_code == 200
        assert r.json() == {"surveys": [], "surveyors": []}


def test_matches_survey_title_and_code_case_insensitive(client, db, admin_headers, factories):
    s1 = factories.make_survey(db, title="Financial Knowledge", code="SRV-AAA1", status="active")
    s2 = factories.make_survey(db, title="Health", code="SRV-FIN2")
    factories.make_survey(db, title="Other", code="SRV-ZZZ9")
    r = client.get(URL, params={"q": "fin"}, headers=admin_headers)
    assert r.status_code == 200
    assert r.json()["surveys"] == [
        {"id": s1.id, "code": "SRV-AAA1", "title": "Financial Knowledge", "status": "active"},
        {"id": s2.id, "code": "SRV-FIN2", "title": "Health", "status": "draft"},
    ]


def test_matches_surveyor_name_and_username_only_surveyors(client, db, admin_headers, factories):
    a = factories.make_user(db, username="anita.sharma", name="Anita Sharma")
    b = factories.make_user(db, username="xyz", name="Banita Rao")
    factories.make_user(db, username="anita.admin", name="Anita Admin", role="admin")
    factories.make_user(db, username="rahul", name="Rahul")
    body = client.get(URL, params={"q": "ANITA"}, headers=admin_headers).json()
    assert body["surveyors"] == [
        {"id": a.id, "name": "Anita Sharma", "username": "anita.sharma"},
        {"id": b.id, "name": "Banita Rao", "username": "xyz"},
    ]
    assert body["surveys"] == []


def test_limits_to_five_each(client, db, admin_headers, factories):
    for i in range(7):
        factories.make_survey(db, title=f"Bulk {i}")
        factories.make_user(db, name=f"Bulk Person {i}")
    body = client.get(URL, params={"q": "bulk"}, headers=admin_headers).json()
    assert len(body["surveys"]) == 5
    assert len(body["surveyors"]) == 5


def test_like_wildcards_are_literal(client, db, admin_headers, factories):
    factories.make_survey(db, title="Plain title")
    pct = factories.make_survey(db, title="100% done")
    body = client.get(URL, params={"q": "%"}, headers=admin_headers).json()
    assert [s["id"] for s in body["surveys"]] == [pct.id]
