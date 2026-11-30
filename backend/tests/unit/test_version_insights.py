"""X6: pure diff + asked-% logic."""

from types import SimpleNamespace as NS

from app.services.version_insights import asked_hints, diff_questions

AB = [{"id": "a", "label": "A"}, {"id": "b", "label": "B"}]


def q(id, position, text="Q?", options=None, **kw):
    base = dict(
        id=id,
        position=position,
        text=text,
        type="single_choice",
        required=True,
        options=options if options is not None else list(AB),
        condition=None,
        section=None,
        correct_option_id=None,
        help_text=None,
    )
    base.update(kw)
    return NS(**base)


def test_no_base_means_everything_added():
    changes = diff_questions(None, [q(1, 1, "One"), q(2, 2, "Two")])
    assert [(c["position"], c["change"]) for c in changes] == [(1, "added"), (2, "added")]
    assert changes[0]["added_options"] == AB


def test_identical_versions_have_no_changes():
    assert diff_questions([q(1, 1), q(2, 2)], [q(11, 1), q(12, 2)]) == []


def test_added_and_removed_by_position():
    changes = diff_questions([q(1, 1), q(2, 2, "Gone")], [q(11, 1)])
    assert changes == [
        {
            "position": 2,
            "change": "removed",
            "question_id": None,
            "question_text": "Gone",
            "fields": [],
            "added_options": [],
            "removed_options": [],
        }
    ]
    changes = diff_questions([q(1, 1)], [q(11, 1), q(12, 2, "New")])
    assert changes[0]["change"] == "added" and changes[0]["question_id"] == 12


def test_only_new_options_is_options_added():
    draft = [q(11, 1, options=AB + [{"id": "c", "label": "C"}])]
    (c,) = diff_questions([q(1, 1)], draft)
    assert c["change"] == "options_added"
    assert c["added_options"] == [{"id": "c", "label": "C"}]
    assert c["fields"] == []


def test_field_edits_are_listed():
    base = [q(1, 1, "Old"), q(2, 2)]
    draft = [
        q(11, 1, "New", type="multi_choice", required=False, section="S", correct_option_id="a"),
        q(12, 2, options=[{"id": "a", "label": "A!"}]),
    ]
    c1, c2 = diff_questions(base, draft)
    assert c1["change"] == "edited"
    assert c1["fields"] == ["text", "type", "required", "section", "correct_option_id"]
    assert c1["question_text"] == "New"
    assert c2["change"] == "edited"
    assert c2["fields"] == ["options"]
    assert c2["removed_options"] == [{"id": "b", "label": "B"}]


def test_condition_compared_by_parent_position_not_id():
    base = [q(1, 1), q(2, 2, condition={"question_id": 1, "operator": "equals", "option_id": "a"})]
    same = [q(11, 1), q(12, 2, condition={"question_id": 11, "operator": "equals", "option_id": "a"})]
    assert diff_questions(base, same) == []
    other = [q(11, 1), q(12, 2, condition={"question_id": 11, "operator": "equals", "option_id": "b"})]
    (c,) = diff_questions(base, other)
    assert c["fields"] == ["condition"]


def _resp(answers):
    return NS(answers=[NS(question_id=k, value=v) for k, v in answers.items()])


def test_asked_hints_respect_visibility_and_match_by_position():
    base = [
        q(1, 1),
        q(2, 2, condition={"question_id": 1, "operator": "equals", "option_id": "a"}),
        q(3, 3),
    ]
    draft = [q(11, 1), q(12, 2), q(14, 4)]
    responses = [
        _resp({1: {"option_id": "a"}, 2: {"option_id": "b"}, 3: {"option_id": "a"}}),
        _resp({1: {"option_id": "b"}, 3: {"option_id": "a"}}),
        _resp({1: {"option_id": "b"}, 3: {"option_id": "b"}}),
    ]
    assert asked_hints(base, draft, responses) == [
        {"position": 1, "question_id": 11, "asked_pct": 100.0, "n_asked": 3, "n_total": 3},
        {"position": 2, "question_id": 12, "asked_pct": 33.3, "n_asked": 1, "n_total": 3},
    ]


def test_asked_hints_empty_without_responses_or_base():
    assert asked_hints([q(1, 1)], [q(11, 1)], []) == []
    assert asked_hints(None, [q(11, 1)], []) == []
