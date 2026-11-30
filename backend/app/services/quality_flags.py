"""W06 data-quality signals, computed deterministically and handed to Gemini with the aggregates.

- fast_interviews: submitted interviews shorter than 2 minutes, total and per surveyor
- confirmations: answers a surveyor had to confirm (source ai_confirmed), per question
- duplicate_mobiles: mobile numbers used by more than one response
"""

from collections import Counter
from collections.abc import Iterable
from typing import Any

from app.models import Response
from app.services.results import duration_seconds

FAST_SECONDS = 120


def fast_interviews(responses: list[Response], threshold: int = FAST_SECONDS) -> dict[str, Any]:
    fast = [r for r in responses if (d := duration_seconds(r)) is not None and d < threshold]
    per: dict[int, dict[str, Any]] = {}
    for r in fast:
        row = per.setdefault(
            r.surveyor_id, {"surveyor_id": r.surveyor_id, "name": r.surveyor.name, "count": 0}
        )
        row["count"] += 1
    by_surveyor = sorted(per.values(), key=lambda s: (-s["count"], s["name"]))
    return {"threshold_seconds": threshold, "count": len(fast), "by_surveyor": by_surveyor}


def confirmations(responses: list[Response]) -> dict[str, Any]:
    counts: Counter[int] = Counter()
    texts: dict[int, str] = {}
    for r in responses:
        questions = {q.id: q for q in r.version.questions}
        for a in r.answers:
            q = questions.get(a.question_id)
            if a.source == "ai_confirmed" and q is not None:
                counts[q.position] += 1
                texts.setdefault(q.position, q.text)
    by_question = [
        {"position": pos, "text": texts[pos], "count": n}
        for pos, n in sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))
    ]
    return {"total": sum(counts.values()), "by_question": by_question}


def duplicate_mobiles(responses: list[Response]) -> dict[str, int]:
    counts = Counter(r.respondent_mobile for r in responses if r.respondent_mobile)
    dups = {m: n for m, n in counts.items() if n > 1}
    return {"count": len(dups), "responses": sum(dups.values())}


def compute_flags(responses: Iterable[Response]) -> dict[str, Any]:
    """``responses`` should be the submitted responses in scope."""
    rows = list(responses)
    return {
        "fast_interviews": fast_interviews(rows),
        "confirmations": confirmations(rows),
        "duplicate_mobiles": duplicate_mobiles(rows),
    }
