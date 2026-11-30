from types import SimpleNamespace as Q

from app.services.visibility import condition_met, prune_hidden, visible_question_ids


def q(id, pos, cond=None):
    return Q(id=id, position=pos, condition=cond)


def eq(parent, opt):
    return {"question_id": parent, "operator": "equals", "option_id": opt}


def inc(parent, opt):
    return {"question_id": parent, "operator": "includes", "option_id": opt}


QS = [
    q(1, 1),
    q(2, 2, eq(1, "q1_yes")),
    q(3, 3, inc(2, "q2_ngo")),  # nested: only if Q2 visible AND includes NGO
    q(4, 4),
]


def test_no_condition_always_visible():
    assert visible_question_ids([q(1, 1)], {}) == {1}


def test_equals_hides_child_until_parent_matches():
    assert visible_question_ids(QS, {}) == {1, 4}
    assert visible_question_ids(QS, {1: {"option_id": "q1_no"}}) == {1, 4}
    assert visible_question_ids(QS, {1: {"option_id": "q1_yes"}}) == {1, 2, 4}


def test_includes_on_multi_choice():
    answers = {1: {"option_id": "q1_yes"}, 2: {"option_ids": ["q2_bank", "q2_ngo"]}}
    assert visible_question_ids(QS, answers) == {1, 2, 3, 4}
    answers[2] = {"option_ids": ["q2_bank"]}
    assert visible_question_ids(QS, answers) == {1, 2, 4}


def test_nested_child_hidden_when_parent_hidden_even_with_stale_answer():
    answers = {1: {"option_id": "q1_no"}, 2: {"option_ids": ["q2_ngo"]}}
    assert visible_question_ids(QS, answers) == {1, 4}


def test_order_independent_of_input_order():
    assert visible_question_ids(list(reversed(QS)), {1: {"option_id": "q1_yes"}}) == {1, 2, 4}


def test_condition_met_handles_missing_and_unknown():
    assert not condition_met(eq(1, "x"), None)
    assert not condition_met({"question_id": 1, "operator": "weird", "option_id": "x"}, {"option_id": "x"})
    assert condition_met(eq(1, "x"), {"option_id": "x"})
    assert condition_met(inc(1, "x"), {"option_ids": ["x"]})
    # equals also accepts a multi answer containing exactly that option? No — strict per type
    assert not condition_met(eq(1, "x"), {"option_ids": ["x"]})


def test_prune_hidden_drops_answers_of_hidden_questions():
    answers = {1: {"option_id": "q1_no"}, 2: {"option_ids": ["q2_ngo"]}, 4: {"option_id": "a"}}
    assert prune_hidden(QS, answers) == {1: {"option_id": "q1_no"}, 4: {"option_id": "a"}}
