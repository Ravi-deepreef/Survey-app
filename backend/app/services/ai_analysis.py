"""W06 AI analysis: results aggregates + quality flags -> Gemini -> saved ``Analysis``.

Gemini only sees aggregates (no names or mobile numbers). The reply is validated and
normalised before anything is stored; a failed or malformed reply raises ``GeminiError``
and nothing is saved.
"""

import json
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session, object_session

from app.models import Analysis, Survey, User
from app.services import results
from app.services.gemini import GeminiError
from app.services.quality_flags import compute_flags

SEVERITIES = ("info", "warning", "critical")

ANALYSIS_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "key_findings": {"type": "array", "items": {"type": "string"}},
        "patterns": {"type": "array", "items": {"type": "string"}},
        "quality_flags": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "title": {"type": "string"},
                    "detail": {"type": "string"},
                    "severity": {"type": "string", "enum": list(SEVERITIES)},
                },
                "required": ["title", "detail", "severity"],
            },
        },
    },
    "required": ["key_findings", "patterns", "quality_flags"],
}

PROMPT = """You are a survey analyst. Analyse the survey results below and reply in JSON only.

Survey: {title}
Scope: {scope}

KPIs:
{kpis}

Per-question results (pct is % of respondents who were asked the question; multi_choice
pct values can add up to more than 100; condition says when the question is shown):
{questions}

Data-quality signals computed by the system:
{flags}

Return:
- key_findings: 3-5 short sentences with the most important numbers.
- patterns: 1-4 short sentences about notable relationships or trends.
- quality_flags: one entry per real data-quality concern from the signals above, each with
  title, detail (one sentence with numbers) and severity (info | warning | critical).
Only use the numbers given. Do not invent data."""


class NoResponses(ValueError):
    """No submitted responses in scope; nothing to analyse."""


def build_prompt(survey: Survey, res: dict[str, Any], flags: dict[str, Any]) -> str:
    questions = [
        {
            "q": f"Q{q['position']}",
            "text": q["text"],
            "type": q["type"],
            "condition": q["condition"],
            "n_asked": q["n_asked"],
            "n_total": q["n_total"],
            "options": {o["label"]: o["pct"] for o in q["options"]},
            "pct_correct": q["pct_correct"],
        }
        for q in res["questions"]
    ]
    scope = f"version {res['version_id']}" if res["version_id"] else "all versions"
    return PROMPT.format(
        title=survey.title,
        scope=scope,
        kpis=json.dumps(res["kpis"], ensure_ascii=False),
        questions=json.dumps(questions, ensure_ascii=False, indent=1),
        flags=json.dumps(flags, ensure_ascii=False, indent=1),
    )


def _strings(items: Any) -> list[str]:
    if not isinstance(items, list):
        raise GeminiError("Malformed analysis reply")
    out = []
    for item in items:
        if isinstance(item, dict):
            title, detail = item.get("title", ""), item.get("detail", "")
            item = f"{title}: {detail}" if title and detail else title or detail
        out.append(str(item))
    return out


def normalize(reply: Any) -> dict[str, Any]:
    if not isinstance(reply, dict) or not isinstance(reply.get("quality_flags", []), list):
        raise GeminiError("Malformed analysis reply")
    flags = []
    for f in reply.get("quality_flags", []):
        if not isinstance(f, dict):
            raise GeminiError("Malformed analysis reply")
        severity = f.get("severity")
        flags.append(
            {
                "title": str(f.get("title", "")),
                "detail": str(f.get("detail", "")),
                "severity": severity if severity in SEVERITIES else "warning",
            }
        )
    return {
        "key_findings": _strings(reply.get("key_findings")),
        "patterns": _strings(reply.get("patterns", [])),
        "quality_flags": flags,
    }


def to_markdown(content: dict[str, Any]) -> str:
    parts = ["## Key findings", *[f"- {s}" for s in content["key_findings"]], ""]
    parts += ["## Patterns", *[f"- {s}" for s in content["patterns"]], ""]
    parts += ["## Data-quality flags"]
    parts += [f"- **{f['title']}**: {f['detail']}" for f in content["quality_flags"]]
    return "\n".join(parts)


def generate_analysis(
    db: Session, survey: Survey, version_id: int | None, user: User, gemini: Any
) -> Analysis:
    """Raises ``results.VersionMismatch``, ``NoResponses`` or ``GeminiError``."""
    filters = results.Filters(version_id=version_id)
    res = results.compute_results(db, survey, filters)
    if res["kpis"]["total_responses"] == 0:
        raise NoResponses("No submitted responses to analyse")
    submitted = results.load_responses(db, survey, filters, status="submitted")
    flags = compute_flags(submitted)
    reply = gemini.analyze(prompt=build_prompt(survey, res, flags), schema=ANALYSIS_SCHEMA)
    content = normalize(reply)
    content["content_md"] = to_markdown(content)
    analysis = Analysis(
        survey_id=survey.id,
        version_id=version_id,
        content=content,
        created_by=user.id,
        created_at=datetime.now(UTC),
    )
    db.add(analysis)
    db.commit()
    db.refresh(analysis)
    return analysis


def latest_analysis(db: Session, survey: Survey, version_id: int | None = None) -> Analysis | None:
    stmt = select(Analysis).where(Analysis.survey_id == survey.id)
    if version_id is not None:
        stmt = stmt.where(Analysis.version_id == version_id)
    return db.scalar(stmt.order_by(Analysis.created_at.desc(), Analysis.id.desc()).limit(1))


def serialize(analysis: Analysis, creator: User | None = None) -> dict[str, Any]:
    c = analysis.content or {}
    if creator is None and analysis.created_by is not None:
        creator = object_session(analysis).get(User, analysis.created_by)
    content = {
        "key_findings": c.get("key_findings", []),
        "patterns": c.get("patterns", []),
        "quality_flags": c.get("quality_flags", []),
    }
    return {
        "id": analysis.id,
        "survey_id": analysis.survey_id,
        "version_id": analysis.version_id,
        **content,
        "content_md": c.get("content_md") or to_markdown(content),
        "created_by": {"id": creator.id, "name": creator.name} if creator else None,
        "generated_at": results.iso(analysis.created_at),
    }
