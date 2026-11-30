"""X6 builder insights: draft-vs-published diff (W04) and "Asked to ~x%" hints (W03).

Both compare questions BY POSITION. The base is the survey's latest published version.
Conditions reference question ids, which differ between versions, so they are compared
via the parent question's position.
"""

from collections.abc import Iterable, Sequence
from typing import Any

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models import Response, SurveyVersion
from app.services.results import answer_values, pct
from app.services.surveys import get_version_or_404, latest_published
from app.services.visibility import visible_question_ids

# Order here is the order of ``fields`` in an edited change.
COMPARED_FIELDS = ("text", "type", "required", "condition", "section", "correct_option_id")


def _by_position(questions: Iterable[Any] | None) -> dict[int, Any]:
    return {q.position: q for q in (questions or [])}


def _condition_key(q: Any, id_to_pos: dict[int, int]) -> tuple | None:
    c = q.condition
    if not c:
        return None
    return (id_to_pos.get(c.get("question_id")), c.get("operator"), c.get("option_id"))


def _change(position, change, q, *, question_id=None, fields=(), added=(), removed=()):
    return {
        "position": position,
        "change": change,
        "question_id": question_id,
        "question_text": q.text,
        "fields": list(fields),
        "added_options": list(added),
        "removed_options": list(removed),
    }


def diff_questions(base: Sequence[Any] | None, draft: Sequence[Any]) -> list[dict[str, Any]]:
    """Changes from ``base`` (None = nothing published) to ``draft``, sorted by position.

    change: added | removed | edited | options_added (only new options, nothing else).
    """
    old, new = _by_position(base), _by_position(draft)
    old_pos = {q.id: q.position for q in old.values()}
    new_pos = {q.id: q.position for q in new.values()}
    out = []
    for pos in sorted(old.keys() | new.keys()):
        b, d = old.get(pos), new.get(pos)
        if b is None:
            out.append(_change(pos, "added", d, question_id=d.id, added=d.options or []))
            continue
        if d is None:
            out.append(_change(pos, "removed", b))
            continue
        fields = [
            f
            for f in COMPARED_FIELDS
            if (
                _condition_key(b, old_pos) != _condition_key(d, new_pos)
                if f == "condition"
                else getattr(b, f) != getattr(d, f)
            )
        ]
        b_opts = {o["id"]: o for o in b.options or []}
        d_opts = {o["id"]: o for o in d.options or []}
        added = [o for oid, o in d_opts.items() if oid not in b_opts]
        removed = [o for oid, o in b_opts.items() if oid not in d_opts]
        relabelled = any(d_opts[k]["label"] != b_opts[k]["label"] for k in b_opts.keys() & d_opts.keys())
        if removed or relabelled:
            fields.append("options")
        if fields:
            change = "edited"
        elif added:
            change = "options_added"
        else:
            continue
        out.append(
            _change(pos, change, d, question_id=d.id, fields=fields, added=added, removed=removed)
        )
    return out


def summarize(changes: list[dict[str, Any]]) -> dict[str, int]:
    count = lambda kind: sum(1 for c in changes if c["change"] == kind)  # noqa: E731
    return {
        "added": count("added"),
        "edited": count("edited"),
        "removed": count("removed"),
        # Option deltas on questions that exist in both versions (W04 "+2 options").
        "options_added": sum(len(c["added_options"]) for c in changes if c["change"] != "added"),
        "options_removed": sum(len(c["removed_options"]) for c in changes),
    }


def asked_hints(
    base: Sequence[Any] | None, draft: Sequence[Any], responses: Sequence[Any]
) -> list[dict[str, Any]]:
    """"Asked to ~x%" per draft question whose position exists in ``base``.

    ``responses`` are the base version's SUBMITTED responses; a question counts as asked
    when it was visible (conditions applied). Empty when there are no responses.
    """
    if not base or not responses:
        return []
    old = _by_position(base)
    asked = {pos: 0 for pos in old}
    for r in responses:
        visible = visible_question_ids(base, answer_values(r))
        for pos, q in old.items():
            if q.id in visible:
                asked[pos] += 1
    n_total = len(responses)
    return [
        {
            "position": d.position,
            "question_id": d.id,
            "asked_pct": pct(asked[d.position], n_total),
            "n_asked": asked[d.position],
            "n_total": n_total,
        }
        for d in sorted(draft, key=lambda q: q.position)
        if d.position in old
    ]


def version_diff(db: Session, version_id: int) -> dict[str, Any]:
    draft = get_version_or_404(db, version_id)
    if draft.status != "draft":
        raise HTTPException(status_code=409, detail="Version is not a draft")
    base: SurveyVersion | None = latest_published(draft.survey)
    base_questions = list(base.questions) if base else None
    responses = []
    if base is not None:
        responses = list(
            db.scalars(
                select(Response)
                .where(Response.version_id == base.id, Response.status == "submitted")
                .options(selectinload(Response.answers))
            )
        )
    changes = diff_questions(base_questions, list(draft.questions))
    return {
        "draft_version_id": draft.id,
        "base_version": {"id": base.id, "version_name": base.version_name} if base else None,
        "summary": summarize(changes),
        "changes": changes,
        "hints": asked_hints(base_questions, list(draft.questions), responses),
    }
