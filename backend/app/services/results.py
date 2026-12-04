"""W05 results: KPIs, per-question aggregates, responses table and CSV export.

POC-sized data, so responses are loaded once and aggregated in Python. All "asked to"
bases come from the shared visibility service, so hidden (conditional) questions never
count. Without a version filter, the latest published version's questions are the frame
and every response is matched to them by question position.
"""

import csv
import io
from collections.abc import Iterable
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models import Question, Response, Survey, SurveyVersion
from app.services.visibility import visible_question_ids

AI_SOURCES = ("ai", "ai_confirmed")
MASK = "•"


@dataclass(frozen=True)
class Filters:
    version_id: int | None = None
    date_from: date | None = None
    date_to: date | None = None
    surveyor_id: int | None = None

    def as_dict(self) -> dict[str, Any]:
        return {
            "version_id": self.version_id,
            "from": self.date_from.isoformat() if self.date_from else None,
            "to": self.date_to.isoformat() if self.date_to else None,
            "surveyor_id": self.surveyor_id,
        }


class VersionMismatch(ValueError):
    pass


# --- small helpers -----------------------------------------------------------


def _utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt.replace(tzinfo=UTC) if dt.tzinfo is None else dt.astimezone(UTC)


def iso(dt: datetime | None) -> str | None:
    dt = _utc(dt)
    return dt.strftime("%Y-%m-%dT%H:%M:%SZ") if dt else None


def pct(part: float, whole: float) -> float:
    return round(part * 100 / whole, 1) if whole else 0.0


def mask_mobile(mobile: str | None) -> str | None:
    if mobile is None:
        return None
    if len(mobile) <= 5:
        return MASK * len(mobile)
    return mobile[:2] + MASK * (len(mobile) - 5) + mobile[-3:]


def duration_seconds(r: Response) -> int | None:
    if r.status != "submitted" or r.submitted_at is None or r.started_at is None:
        return None
    return int((_utc(r.submitted_at) - _utc(r.started_at)).total_seconds())


def activity_at(r: Response) -> datetime:
    return _utc(r.submitted_at or r.started_at)


def answer_values(r: Response) -> dict[int, dict | None]:
    return {a.question_id: a.value for a in r.answers}


def selected_ids(value: dict | None) -> list[str]:
    if not value:
        return []
    if value.get("option_ids") is not None:
        return list(value["option_ids"])
    return [value["option_id"]] if value.get("option_id") else []


def condition_text(condition: dict | None, parents: dict[int, tuple[int, list[dict]]]) -> str | None:
    """``parents``: question_id -> (position, options). E.g. "Q1 = Yes"."""
    if not condition:
        return None
    pos, options = parents.get(condition.get("question_id"), (None, []))
    label = next((o["label"] for o in options if o["id"] == condition.get("option_id")), None)
    label = label or condition.get("option_id")
    op = "includes" if condition.get("operator") == "includes" else "="
    return f"Q{pos} {op} {label}"


# --- loading -----------------------------------------------------------------


def check_version(db: Session, survey: Survey, version_id: int | None) -> None:
    if version_id is None:
        return
    v = db.get(SurveyVersion, version_id)
    if v is None or v.survey_id != survey.id:
        raise VersionMismatch(f"Version {version_id} does not belong to survey {survey.id}")


def load_responses(
    db: Session, survey: Survey, filters: Filters, *, status: str | None = None, dates: bool = True
) -> list[Response]:
    stmt = (
        select(Response)
        .join(SurveyVersion, Response.version_id == SurveyVersion.id)
        .where(SurveyVersion.survey_id == survey.id)
        .options(
            selectinload(Response.answers),
            selectinload(Response.surveyor),
            selectinload(Response.version).selectinload(SurveyVersion.questions),
        )
    )
    if filters.version_id is not None:
        stmt = stmt.where(Response.version_id == filters.version_id)
    if filters.surveyor_id is not None:
        stmt = stmt.where(Response.surveyor_id == filters.surveyor_id)
    if status is not None:
        stmt = stmt.where(Response.status == status)
    rows = list(db.scalars(stmt))
    if dates:
        rows = [r for r in rows if _in_dates(activity_at(r).date(), filters)]
    rows.sort(key=lambda r: (activity_at(r), r.id), reverse=True)
    return rows


def _in_dates(d: date, f: Filters) -> bool:
    return (f.date_from is None or d >= f.date_from) and (f.date_to is None or d <= f.date_to)


def frame_questions(db: Session, survey: Survey, version_id: int | None) -> list[Question]:
    """Questions that define the result cards (chosen version, else latest published)."""
    if version_id is not None:
        version = db.get(SurveyVersion, version_id)
    else:
        versions = list(
            db.scalars(
                select(SurveyVersion)
                .where(SurveyVersion.survey_id == survey.id)
                .order_by(SurveyVersion.version_number)
            )
        )
        published = [v for v in versions if v.status == "published"]
        version = (published or versions or [None])[-1]
    return sorted(version.questions, key=lambda q: q.position) if version else []


# --- KPIs ----------------------------------------------------------------------


def compute_kpis(responses: Iterable[Response]) -> dict[str, Any]:
    responses = list(responses)
    submitted = [r for r in responses if r.status == "submitted"]
    durations = [d for d in (duration_seconds(r) for r in submitted) if d is not None]
    answers = [a for r in submitted for a in r.answers]
    return {
        "total_responses": len(submitted),
        "completion_rate": pct(len(submitted), len(responses)),
        "avg_duration_seconds": round(sum(durations) / len(durations)) if durations else None,
        "ai_captured_pct": pct(sum(a.source in AI_SOURCES for a in answers), len(answers)),
        "surveyor_confirmations": sum(a.source == "ai_confirmed" for a in answers),
    }


def _deltas(current: dict, previous: dict) -> dict[str, Any]:
    out = {}
    for key, cur in current.items():
        a, b = cur or 0, previous[key] or 0
        out[key] = round(a - b, 1) if isinstance(a, float) or isinstance(b, float) else a - b
    return out


# --- per question --------------------------------------------------------------


MAX_TEXT_ANSWERS = 50  # open_text answers listed per question, newest first


def aggregate_questions(frame: list[Question], submitted: list[Response]) -> list[dict[str, Any]]:
    parents = {q.id: (q.position, q.options) for q in frame}
    stats = {q.position: {"asked": 0, "counts": {}, "texts": []} for q in frame}
    for r in sorted(submitted, key=lambda r: (activity_at(r), r.id), reverse=True):
        qs = r.version.questions
        values = answer_values(r)
        visible = visible_question_ids(qs, values)
        for q in qs:
            s = stats.get(q.position)
            if s is None or q.id not in visible:
                continue
            s["asked"] += 1
            text = (values.get(q.id) or {}).get("text")
            if q.type == "open_text" and text:
                s["texts"].append(text)
            for oid in set(selected_ids(values.get(q.id))):
                s["counts"][oid] = s["counts"].get(oid, 0) + 1
    out = []
    for q in frame:
        s = stats[q.position]
        options = [
            {
                "id": o["id"],
                "label": o["label"],
                "count": s["counts"].get(o["id"], 0),
                "pct": pct(s["counts"].get(o["id"], 0), s["asked"]),
            }
            for o in q.options
        ]
        correct = q.correct_option_id
        extra = {"text_answers": s["texts"][:MAX_TEXT_ANSWERS]} if q.type == "open_text" else {}
        out.append(
            {
                "question_id": q.id,
                "position": q.position,
                "text": q.text,
                "type": q.type,
                "section": q.section,
                "n_asked": s["asked"],
                "n_total": len(submitted),
                "condition": condition_text(q.condition, parents),
                "options": options,
                "correct_option_id": correct,
                "pct_correct": pct(s["counts"].get(correct, 0), s["asked"]) if correct else None,
                **extra,
            }
        )
    return out


def compute_results(
    db: Session, survey: Survey, filters: Filters, *, now: datetime | None = None
) -> dict[str, Any]:
    check_version(db, survey, filters.version_id)
    now = _utc(now) or datetime.now(UTC)
    responses = load_responses(db, survey, filters)
    submitted = [r for r in responses if r.status == "submitted"]

    # Week-over-week: last 7 days vs the 7 before (version/surveyor filters apply, dates don't).
    undated = load_responses(db, survey, filters, dates=False)
    week = timedelta(days=7)
    current = [r for r in undated if now - week <= activity_at(r) <= now]
    previous = [r for r in undated if now - 2 * week <= activity_at(r) < now - week]

    kpis = compute_kpis(responses)
    kpis["deltas"] = _deltas(compute_kpis(current), compute_kpis(previous))
    return {
        "survey_id": survey.id,
        "version_id": filters.version_id,
        "filters": filters.as_dict(),
        "kpis": kpis,
        "questions": aggregate_questions(frame_questions(db, survey, filters.version_id), submitted),
    }


# --- responses table -----------------------------------------------------------


def ai_pct(r: Response) -> float:
    return pct(sum(a.source in AI_SOURCES for a in r.answers), len(r.answers))


def list_responses(
    db: Session,
    survey: Survey,
    filters: Filters,
    *,
    status: str | None = None,
    page: int = 1,
    page_size: int = 25,
) -> dict[str, Any]:
    check_version(db, survey, filters.version_id)
    rows = load_responses(db, survey, filters, status=status)
    start = (page - 1) * page_size
    items = [
        {
            "id": r.id,
            "public_id": r.public_id,
            "respondent_name": r.respondent_name,
            "respondent_mobile": mask_mobile(r.respondent_mobile),
            "surveyor": {"id": r.surveyor.id, "name": r.surveyor.name},
            "version_id": r.version_id,
            "version_name": r.version.version_name,
            "status": r.status,
            "ai_pct": ai_pct(r),
            "duration_seconds": duration_seconds(r),
            "started_at": iso(r.started_at),
            "submitted_at": iso(r.submitted_at),
        }
        for r in rows[start : start + page_size]
    ]
    return {"items": items, "total": len(rows), "page": page, "page_size": page_size}


# --- CSV -------------------------------------------------------------------------

CSV_BASE_COLUMNS = [
    "public_id",
    "respondent_name",
    "respondent_mobile",
    "surveyor",
    "version",
    "status",
    "started_at",
    "submitted_at",
    "duration_seconds",
]


def _answer_label(q: Question, value: dict | None) -> str:
    if q.type == "open_text":
        return (value or {}).get("text") or ""
    labels = {o["id"]: o["label"] for o in q.options}
    return "; ".join(labels.get(oid, oid) for oid in selected_ids(value))


def export_csv(db: Session, survey: Survey, filters: Filters) -> str:
    """Submitted responses, one column per question position (option labels; '; ' for multi)."""
    check_version(db, survey, filters.version_id)
    rows = sorted(load_responses(db, survey, filters, status="submitted"), key=lambda r: r.id)
    positions = sorted(
        {q.position for q in frame_questions(db, survey, filters.version_id)}
        | {q.position for r in rows for q in r.version.questions}
    )
    buf = io.StringIO()
    writer = csv.writer(buf, lineterminator="\n")
    writer.writerow(CSV_BASE_COLUMNS + [f"Q{p}" for p in positions])
    for r in rows:
        values = answer_values(r)
        visible = visible_question_ids(r.version.questions, values)
        by_pos = {q.position: q for q in r.version.questions}
        cells = []
        for p in positions:
            q = by_pos.get(p)
            cells.append(_answer_label(q, values.get(q.id)) if q and q.id in visible else "")
        d = duration_seconds(r)
        writer.writerow(
            [
                r.public_id or "",
                r.respondent_name,
                r.respondent_mobile or "",
                r.surveyor.name,
                r.version.version_name or f"v{r.version.version_number}",
                r.status,
                iso(r.started_at) or "",
                iso(r.submitted_at) or "",
                "" if d is None else d,
            ]
            + cells
        )
    return buf.getvalue()
