YES_NO = [{"id": "yes", "label": "Yes"}, {"id": "no", "label": "No"}]
MULTI = [{"id": "a", "label": "A"}, {"id": "b", "label": "B"}, {"id": "c", "label": "C"}]


def _q(qid, text="Q?", type="single_choice", options=None, condition=None, **extra):
    return {
        "id": qid,
        "text": text,
        "type": type,
        "required": True,
        "options": YES_NO if options is None else options,
        "condition": condition,
        **extra,
    }


def _draft(client, admin_headers):
    body = client.post("/api/surveys", json={"title": "S"}, headers=admin_headers).json()
    return body["id"], body["versions"][0]["id"]


def _put(client, headers, vid, questions):
    return client.put(f"/api/versions/{vid}/questions", json={"questions": questions}, headers=headers)


def test_versions_require_admin(client, surveyor_headers):
    assert client.get("/api/versions/1", headers=surveyor_headers).status_code == 403


def test_get_version_with_questions(client, db, admin_headers, factories):
    _s, version, qs = factories.make_published_survey(db, n_questions=2)
    res = client.get(f"/api/versions/{version.id}", headers=admin_headers)
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "published"
    assert [q["id"] for q in body["questions"]] == [q.id for q in qs]
    q = body["questions"][0]
    assert set(q) == {
        "id", "position", "text", "type", "required", "options", "condition",
        "help_text", "section", "correct_option_id",
    }
    assert client.get("/api/versions/999", headers=admin_headers).status_code == 404


def test_put_questions_maps_temp_ids_and_conditions(client, admin_headers):
    _sid, vid = _draft(client, admin_headers)
    res = _put(
        client,
        admin_headers,
        vid,
        [
            _q(-1, "Attended?", section="Awareness"),
            _q(-2, "Who?", "multi_choice", MULTI,
               {"question_id": -1, "operator": "equals", "option_id": "yes"}),
            _q(-3, "Quiz", correct_option_id="no",
               condition={"question_id": -2, "operator": "includes", "option_id": "b"}),
        ],
    )
    assert res.status_code == 200, res.text
    qs = res.json()["questions"]
    ids = [q["id"] for q in qs]
    assert all(i > 0 for i in ids)
    assert [q["position"] for q in qs] == [1, 2, 3]
    assert qs[1]["condition"] == {"question_id": ids[0], "operator": "equals", "option_id": "yes"}
    assert qs[2]["condition"]["question_id"] == ids[1]
    assert qs[2]["correct_option_id"] == "no"
    assert qs[0]["section"] == "Awareness"

    # Replace again: keep q1 (same id), drop q2/q3, add a new one.
    res2 = _put(client, admin_headers, vid, [_q(ids[0], "Attended (edited)?"), _q(-1, "New")])
    assert res2.status_code == 200
    qs2 = res2.json()["questions"]
    assert qs2[0]["id"] == ids[0]
    assert qs2[0]["text"] == "Attended (edited)?"
    assert len(qs2) == 2
    assert qs2[1]["id"] not in ids[1:] or qs2[1]["id"] > 0


def test_put_on_published_version_is_409(client, db, admin_headers, factories):
    _s, version, qs = factories.make_published_survey(db)
    res = _put(client, admin_headers, version.id, [_q(qs[0].id)])
    assert res.status_code == 409


def test_condition_on_later_question_is_422(client, admin_headers):
    _sid, vid = _draft(client, admin_headers)
    res = _put(
        client,
        admin_headers,
        vid,
        [_q(-1, condition={"question_id": -2, "operator": "equals", "option_id": "yes"}), _q(-2)],
    )
    assert res.status_code == 422


def test_condition_on_self_or_unknown_option_is_422(client, admin_headers):
    _sid, vid = _draft(client, admin_headers)
    self_ref = _put(client, admin_headers, vid,
                    [_q(-1, condition={"question_id": -1, "operator": "equals", "option_id": "yes"})])
    assert self_ref.status_code == 422
    bad_opt = _put(client, admin_headers, vid,
                   [_q(-1), _q(-2, condition={"question_id": -1, "operator": "equals", "option_id": "x"})])
    assert bad_opt.status_code == 422


def test_operator_must_match_parent_type(client, admin_headers):
    _sid, vid = _draft(client, admin_headers)
    res = _put(client, admin_headers, vid,
               [_q(-1), _q(-2, condition={"question_id": -1, "operator": "includes", "option_id": "yes"})])
    assert res.status_code == 422


def test_invalid_question_payloads_are_422(client, db, admin_headers, factories):
    _sid, vid = _draft(client, admin_headers)
    assert _put(client, admin_headers, vid, [_q(-1, type="text")]).status_code == 422
    assert _put(client, admin_headers, vid, [_q(-1, options=[])]).status_code == 422
    dup_opts = [{"id": "a", "label": "A"}, {"id": "a", "label": "B"}]
    assert _put(client, admin_headers, vid, [_q(-1, options=dup_opts)]).status_code == 422
    assert _put(client, admin_headers, vid, [_q(-1, correct_option_id="zzz")]).status_code == 422
    # positive id that is not in this version
    _s, _v, other_qs = factories.make_published_survey(db)
    assert _put(client, admin_headers, vid, [_q(other_qs[0].id)]).status_code == 422


def test_publish_requires_name(client, admin_headers):
    _sid, vid = _draft(client, admin_headers)
    _put(client, admin_headers, vid, [_q(-1)])
    assert client.post(f"/api/versions/{vid}/publish", json={}, headers=admin_headers).status_code == 422
    blank = client.post(f"/api/versions/{vid}/publish", json={"version_name": "  "}, headers=admin_headers)
    assert blank.status_code == 422


def test_publish_requires_questions(client, admin_headers):
    _sid, vid = _draft(client, admin_headers)
    res = client.post(f"/api/versions/{vid}/publish", json={"version_name": "v1"}, headers=admin_headers)
    assert res.status_code == 422


def test_publish_makes_version_immutable(client, admin_headers):
    _sid, vid = _draft(client, admin_headers)
    _put(client, admin_headers, vid, [_q(-1)])
    res = client.post(f"/api/versions/{vid}/publish", json={"version_name": "v1.0"}, headers=admin_headers)
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "published"
    assert body["version_name"] == "v1.0"
    assert body["published_at"].endswith("Z")
    assert len(body["questions"]) == 1
    again = client.post(f"/api/versions/{vid}/publish", json={"version_name": "x"}, headers=admin_headers)
    assert again.status_code == 409
    assert _put(client, admin_headers, vid, [_q(-1)]).status_code == 409


def test_clone_copies_questions_and_remaps_conditions(client, admin_headers):
    sid, vid = _draft(client, admin_headers)
    q = _put(client, admin_headers, vid, [
        _q(-1, help_text="Read aloud"),
        _q(-2, condition={"question_id": -1, "operator": "equals", "option_id": "yes"}),
    ]).json()["questions"]
    client.post(f"/api/versions/{vid}/publish", json={"version_name": "v1"}, headers=admin_headers)

    res = client.post(f"/api/surveys/{sid}/versions", headers=admin_headers)
    assert res.status_code == 201
    body = res.json()
    assert body["version_number"] == 2
    assert body["status"] == "draft"
    new = body["questions"]
    assert len(new) == 2
    assert {n["id"] for n in new}.isdisjoint({o["id"] for o in q})
    assert new[0]["help_text"] == "Read aloud"
    assert new[1]["condition"]["question_id"] == new[0]["id"]
    assert new[1]["text"] == q[1]["text"]

    # one draft per survey
    assert client.post(f"/api/surveys/{sid}/versions", headers=admin_headers).status_code == 409


def test_clone_without_published_version_is_409(client, admin_headers):
    sid, _vid = _draft(client, admin_headers)
    assert client.post(f"/api/surveys/{sid}/versions", headers=admin_headers).status_code == 409
