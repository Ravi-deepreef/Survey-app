"""X6: GET /api/versions/{id}/diff."""

ABCD = [
    {"id": "a", "label": "A"},
    {"id": "b", "label": "B"},
    {"id": "c", "label": "C"},
    {"id": "d", "label": "D"},
]


def _url(vid):
    return f"/api/versions/{vid}/diff"


def test_requires_admin(client, db, surveyor_headers, factories):
    v = factories.make_version(db, factories.make_survey(db))
    assert client.get(_url(v.id)).status_code == 401
    assert client.get(_url(v.id), headers=surveyor_headers).status_code == 403


def test_unknown_version_404(client, admin_headers):
    r = client.get(_url(999), headers=admin_headers)
    assert r.status_code == 404
    assert r.json() == {"detail": "Version not found"}


def test_published_version_409(client, db, admin_headers, factories):
    _, v, _ = factories.make_published_survey(db)
    r = client.get(_url(v.id), headers=admin_headers)
    assert r.status_code == 409
    assert r.json() == {"detail": "Version is not a draft"}


def test_no_published_baseline_all_added(client, db, admin_headers, factories):
    v = factories.make_version(db, factories.make_survey(db))
    factories.make_question(db, v, text="First?")
    r = client.get(_url(v.id), headers=admin_headers)
    assert r.status_code == 200
    body = r.json()
    assert body["draft_version_id"] == v.id
    assert body["base_version"] is None
    assert body["summary"] == {
        "added": 1, "edited": 0, "removed": 0, "options_added": 0, "options_removed": 0
    }
    assert [c["change"] for c in body["changes"]] == ["added"]
    assert body["hints"] == []


def test_diff_against_latest_published_with_hints(client, db, admin_headers, factories):
    s, v1, _ = factories.make_published_survey(db)
    v2 = factories.make_version(db, s, version_number=2, status="published", version_name="v2.0 – later")
    p1 = factories.make_question(db, v2, position=1, text="Question 1?")
    factories.make_question(db, v2, position=2, text="Question 2?")
    factories.make_question(db, v2, position=3, text="Dropped?")
    draft = factories.make_version(db, s, version_number=3)
    d1 = factories.make_question(db, draft, position=1, text="Question 1 reworded?")
    d2 = factories.make_question(db, draft, position=2, text="Question 2?", options=ABCD)
    factories.make_question(db, draft, position=4, text="Brand new?")

    surveyor = factories.make_user(db)
    # Base (v2): 2 submitted + 1 in progress. Only submitted ones count.
    for status in ("submitted", "submitted", "in_progress"):
        r = factories.make_response(db, v2, surveyor, status=status)
        factories.make_answer(db, r, p1, {"option_id": "a"})
    # Older published version responses never count.
    factories.make_response(db, v1, surveyor, status="submitted")

    r = client.get(_url(draft.id), headers=admin_headers)
    assert r.status_code == 200
    body = r.json()
    assert body["draft_version_id"] == draft.id
    assert body["base_version"] == {"id": v2.id, "version_name": "v2.0 – later"}
    assert body["summary"] == {
        "added": 1, "edited": 1, "removed": 1, "options_added": 2, "options_removed": 0
    }
    assert [(c["position"], c["change"]) for c in body["changes"]] == [
        (1, "edited"), (2, "options_added"), (3, "removed"), (4, "added"),
    ]
    edited = body["changes"][0]
    assert edited["fields"] == ["text"]
    assert edited["question_id"] == d1.id
    assert edited["question_text"] == "Question 1 reworded?"
    assert body["changes"][1]["added_options"] == ABCD[2:]
    assert body["changes"][2]["question_text"] == "Dropped?"
    assert body["changes"][2]["question_id"] is None
    assert body["hints"] == [
        {"position": 1, "question_id": d1.id, "asked_pct": 100.0, "n_asked": 2, "n_total": 2},
        {"position": 2, "question_id": d2.id, "asked_pct": 100.0, "n_asked": 2, "n_total": 2},
    ]
