"""Conditional (dependent) question visibility. Shared by submit validation and results.

A question is visible when it has no condition, or its parent is visible AND the
parent's answer meets the condition:
  equals   -> single-choice answer {"option_id": X}
  includes -> multi-choice answer  {"option_ids": [..., X, ...]}
Conditions only point at EARLIER questions (enforced when saving a version), so a
single pass in position order is enough.
"""

from collections.abc import Iterable, Mapping
from typing import Any, Protocol


class _QuestionLike(Protocol):
    id: int
    position: int
    condition: dict | None


def condition_met(condition: Mapping[str, Any], parent_value: Mapping[str, Any] | None) -> bool:
    if not parent_value:
        return False
    op, option_id = condition.get("operator"), condition.get("option_id")
    if op == "equals":
        return parent_value.get("option_id") == option_id
    if op == "includes":
        return option_id in (parent_value.get("option_ids") or [])
    return False


def visible_question_ids(
    questions: Iterable[_QuestionLike], answers: Mapping[int, Mapping[str, Any] | None]
) -> set[int]:
    visible: set[int] = set()
    for q in sorted(questions, key=lambda q: q.position):
        cond = q.condition
        if not cond:
            visible.add(q.id)
        elif cond.get("question_id") in visible and condition_met(cond, answers.get(cond["question_id"])):
            visible.add(q.id)
    return visible


def prune_hidden(questions: Iterable[_QuestionLike], answers: Mapping[int, Any]) -> dict[int, Any]:
    """Return only the answers that belong to visible questions."""
    qs = list(questions)
    keep = visible_question_ids(qs, answers)
    return {qid: v for qid, v in answers.items() if qid in keep}
