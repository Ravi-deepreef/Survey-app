"""Demo responses for SRV-NAB1 so the W05/W06 dashboards look like the mockups (issue #38).

Deterministic (``random.Random(seed)``) and idempotent: does nothing when the survey
already has ``n`` or more responses. Run via ``python -m app.seed --demo``.

Shape of the data:
- spread over the last 14 days, surveyors ~45/35/20% (anita / rahul / priya)
- ~90% submitted, the rest in progress (partially answered)
- durations mostly 4-9 min, plus 3 interviews under 2 minutes (fast-interview flag)
- 2 mobile numbers reused by a second respondent (duplicate-mobile flag)
- answers follow the mockup distributions and the visibility rules (Q2 only if
  Q1=Yes, Q6-Q8 only if Q5=Yes)
- sources ~75% ai / 12% ai_confirmed (mostly Q3/Q4) / rest manual
"""

import random
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Answer, Response, Survey, SurveyVersion, User
from app.seed import SURVEY_CODE

SURVEYOR_SHARE = [("anita.sharma", 45), ("rahul.verma", 35), ("priya.nair", 20)]

FIRST_NAMES = [
    "Sunita", "Ramesh", "Lakshmi", "Suresh", "Geeta", "Manoj", "Kamala", "Bikash",
    "Rina", "Prakash", "Sasmita", "Debasis", "Anjali", "Santosh", "Mamata", "Ajay",
    "Pooja", "Rajesh", "Sabita", "Pradeep", "Kavita", "Sanjay", "Jyoti", "Ashok",
    "Bharati", "Niranjan", "Swati", "Gopal", "Rekha", "Dilip", "Meena", "Hari",
]  # fmt: skip
LAST_NAMES = [
    "Mohanty", "Das", "Behera", "Sahoo", "Panda", "Nayak", "Pradhan", "Mishra",
    "Patnaik", "Swain", "Rout", "Jena", "Biswal", "Mahapatra", "Parida", "Samal",
]  # fmt: skip

# Weights per option key, from the W05 mockup / api-examples results example.
SINGLE_WEIGHTS: dict[int, list[tuple[str, float]]] = {
    1: [("yes", 64), ("no", 36)],
    3: [("true", 58), ("false", 17), ("dk", 25)],
    4: [("true", 71), ("false", 11), ("dk", 18)],
    5: [("yes", 37), ("no", 63)],
    7: [("lt10k", 41), ("10k_50k", 39), ("50k_1l", 14), ("gt1l", 6)],
    8: [("cash", 52), ("share", 34), ("labour", 10), ("other", 4)],
}
# Independent pick probability per option of a multi-choice question.
MULTI_PROBS: dict[int, list[tuple[str, float]]] = {
    2: [("ngo", 0.46), ("flc", 0.27), ("bank", 0.38), ("govt", 0.31), ("school", 0.09),
        ("other", 0.04)],
    6: [("fert", 0.62), ("seeds", 0.48), ("feed", 0.30), ("equip", 0.18), ("other", 0.06)],
}  # fmt: skip

TRANSCRIPTS: dict[str, list[str]] = {
    "q1_yes": ["Yes, I attended one last year.", "Haan, there was a camp in the village."],
    "q1_no": ["No, never attended any.", "No, nobody came to explain such things."],
    "q2_ngo": ["an NGO from Bhubaneswar"],
    "q2_flc": ["the literacy centre at the block office"],
    "q2_bank": ["the bank manager from the gramin bank"],
    "q2_govt": ["a government officer"],
    "q2_school": ["my daughter's school"],
    "q2_other": ["the self help group leader"],
    "q3_true": ["Yes, true, more risk can give more profit.", "That is true I think."],
    "q3_false": ["No, that is false.", "Not true, risky things lose money."],
    "q3_dk": ["I don't know about investments.", "Hmm, not sure, maybe?"],
    "q4_true": ["True, prices are going up every month.", "Yes, everything costs more now."],
    "q4_false": ["False, I don't think so.", "No, that is wrong."],
    "q4_dk": ["I don't know what inflation means.", "Not sure, I cannot say."],
    "q5_yes": ["Yes, I took it from the dealer.", "Haan, we took on credit last season."],
    "q5_no": ["No, never in kind.", "No, only cash loans."],
    "q6_fert": ["fertilizer"],
    "q6_seeds": ["seeds"],
    "q6_feed": ["cattle feed"],
    "q6_equip": ["a pump set"],
    "q6_other": ["some other goods"],
    "q7_lt10k": ["Around eight thousand.", "Less than ten thousand."],
    "q7_10k_50k": ["About twenty-five thousand.", "Maybe forty thousand rupees."],
    "q7_50k_1l": ["Around seventy thousand."],
    "q7_gt1l": ["More than one lakh."],
    "q8_cash": ["We pay back in cash after harvest.", "Cash, in instalments."],
    "q8_share": ["We give part of the crop.", "A share of the paddy."],
    "q8_labour": ["I work on his field to repay."],
    "q8_other": ["Some other arrangement."],
}


def _apportion(n: int, weights: list[tuple[str, float]]) -> list[str]:
    """Largest-remainder split of ``n`` slots by ``weights`` (unshuffled)."""
    total = sum(w for _, w in weights)
    raw = [(k, n * w / total) for k, w in weights]
    counts = {k: int(x) for k, x in raw}
    order = sorted(range(len(raw)), key=lambda i: (-(raw[i][1] % 1), i))
    for i in order[: n - sum(counts.values())]:
        counts[raw[i][0]] += 1
    return [k for k, _ in weights for _ in range(counts[k])]


def _quota(rng: random.Random, n: int, weights: list[tuple[str, float]]) -> list[str]:
    items = _apportion(n, weights)
    rng.shuffle(items)
    return items


def _multi(rng: random.Random, pos: int) -> list[str]:
    probs = MULTI_PROBS[pos]
    picked = [k for k, p in probs if rng.random() < p]
    if not picked:
        picked = rng.choices([k for k, _ in probs], weights=[p for _, p in probs])
    return [f"q{pos}_{k}" for k in picked]


def _multi_quota(rng: random.Random, n: int, pos: int) -> list[list[str]]:
    """``n`` multi-choice picks where each option is chosen by ~its share of respondents."""
    picks: list[list[str]] = [[] for _ in range(n)]
    for key, p in MULTI_PROBS[pos]:
        for i in rng.sample(range(n), round(n * p)):
            picks[i].append(f"q{pos}_{key}")
    # Nobody answers "nothing": move a pick from a multi-pick respondent (keeps totals exact).
    top = max(MULTI_PROBS[pos], key=lambda kp: kp[1])[0]
    for empty in [p for p in picks if not p]:
        donors = [p for p in picks if len(p) > 1]
        if donors:
            donor = rng.choice(donors)
            empty.append(donor.pop(rng.randrange(len(donor))))
        else:
            empty.append(f"q{pos}_{top}")
    order = {f"q{pos}_{k}": i for i, (k, _) in enumerate(MULTI_PROBS[pos])}
    return [sorted(p, key=order.__getitem__) for p in picks]


def _quota_pools(rng: random.Random, n: int) -> dict[int, Iterator]:
    """Answer pools for ``n`` submitted responses that hit the target shares exactly."""
    pools: dict[int, list] = {
        pos: [f"q{pos}_{k}" for k in _quota(rng, n, SINGLE_WEIGHTS[pos])] for pos in (1, 3, 4, 5)
    }
    n_q1_yes, n_q5_yes = pools[1].count("q1_yes"), pools[5].count("q5_yes")
    pools[2] = _multi_quota(rng, n_q1_yes, 2)
    pools[6] = _multi_quota(rng, n_q5_yes, 6)
    for pos in (7, 8):
        pools[pos] = [f"q{pos}_{k}" for k in _quota(rng, n_q5_yes, SINGLE_WEIGHTS[pos])]
    return {pos: iter(values) for pos, values in pools.items()}


def _answers(rng: random.Random, pools: dict[int, Iterator] | None) -> dict[int, list[str] | str]:
    """Option ids by position, only for questions visible under the visibility rules."""

    def pick(pos: int) -> list[str] | str:
        if pools is not None:
            return next(pools[pos])
        if pos in MULTI_PROBS:
            return _multi(rng, pos)
        keys, weights = zip(*SINGLE_WEIGHTS[pos], strict=True)
        return f"q{pos}_{rng.choices(keys, weights=weights)[0]}"

    out: dict[int, list[str] | str] = {1: pick(1)}
    if out[1] == "q1_yes":
        out[2] = pick(2)
    out[3], out[4], out[5] = pick(3), pick(4), pick(5)
    if out[5] == "q5_yes":
        out[6], out[7], out[8] = pick(6), pick(7), pick(8)
    return out


def _source(rng: random.Random, pos: int, ai_mode: bool) -> str:
    if not ai_mode:
        return "manual"
    # Knowledge questions (Q3/Q4) are where Gemini is least sure -> most confirmations.
    ai, confirmed = (0.66, 0.30) if pos in (3, 4) else (0.88, 0.04)
    x = rng.random()
    return "ai" if x < ai else "ai_confirmed" if x < ai + confirmed else "manual"


def _transcript(rng: random.Random, value: list[str] | str) -> str:
    if isinstance(value, str):
        return rng.choice(TRANSCRIPTS[value])
    parts = [rng.choice(TRANSCRIPTS[oid]) for oid in value]
    return parts[0].capitalize() if len(parts) == 1 else "Mostly " + " and ".join(parts) + "."


def _mobile(rng: random.Random) -> str:
    return rng.choice("6789") + "".join(rng.choice("0123456789") for _ in range(9))


def _plan(n: int, seed: int, now: datetime) -> list[dict[str, Any]]:
    """Pure, deterministic description of the demo responses (no DB access)."""
    rng = random.Random(seed)
    n_in_progress = max(1, round(n * 0.1)) if n >= 5 else 0
    n_submitted = n - n_in_progress
    statuses = ["submitted"] * n_submitted + ["in_progress"] * n_in_progress
    rng.shuffle(statuses)

    surveyors = _quota(rng, n, SURVEYOR_SHARE)
    pairs = [(first, last) for first in FIRST_NAMES for last in LAST_NAMES]
    names = [f"{first} {last}" for first, last in rng.sample(pairs, n)]
    mobiles: list[str] = []
    while len(mobiles) < n:
        m = _mobile(rng)
        if m not in mobiles:
            mobiles.append(m)

    submitted_idx = [i for i, s in enumerate(statuses) if s == "submitted"]
    pools = _quota_pools(rng, n_submitted)
    special = rng.sample(submitted_idx, min(7, len(submitted_idx)))
    fast = set(special[:3])
    for src, dst in zip(special[3:7:2], special[4:7:2], strict=False):
        mobiles[dst] = mobiles[src]  # 2 reused numbers -> duplicate-mobile flag
    manual_mode = set(rng.sample(range(n), max(0, round(n * 0.08))))

    plan = []
    for i in range(n):
        status = statuses[i]
        if status == "submitted":
            answers = _answers(rng, pools)
            if i in fast:
                duration = rng.randint(60, 110)
            elif rng.random() < 0.9:
                duration = rng.randint(240, 540)
            else:
                duration = rng.randint(541, 660)
        else:
            full = _answers(rng, None)
            keep = rng.randint(1, len(full) - 1)
            answers = {pos: full[pos] for pos in sorted(full)[:keep]}
            duration = rng.randint(60, 240)  # time spent so far
        latest_start = now - timedelta(seconds=duration + 600)
        earliest_start = now - timedelta(days=14) + timedelta(minutes=1)
        span = int((latest_start - earliest_start).total_seconds())
        started = earliest_start + timedelta(seconds=rng.randint(0, span))
        ai_mode = i not in manual_mode
        answer_rows = []
        for pos, value in answers.items():
            source = _source(rng, pos, ai_mode)
            row = {"position": pos, "value": value, "source": source}
            if source == "ai":
                row |= {"confidence": round(rng.uniform(0.75, 0.98), 2), "attempts": 1}
            elif source == "ai_confirmed":
                row |= {"confidence": round(rng.uniform(0.35, 0.65), 2), "attempts": 2}
            else:
                row |= {"confidence": None, "attempts": 0}
            row["transcript"] = _transcript(rng, value) if source != "manual" else None
            answer_rows.append(row)
        plan.append(
            {
                "name": names[i],
                "mobile": mobiles[i],
                "surveyor": surveyors[i],
                "status": status,
                "started_at": started,
                "submitted_at": started + timedelta(seconds=duration) if status == "submitted" else None,
                "ai_mode_used": any(a["source"] != "manual" for a in answer_rows),
                "answers": answer_rows,
            }
        )
    return plan


def seed_demo_responses(
    db: Session, n: int = 50, seed: int = 42, now: datetime | None = None
) -> int:
    """Insert ``n`` demo responses into SRV-NAB1's first published version (v1). Returns how many were added.

    Requires the base seed (``app.seed.seed``). Skips when the survey already has ``n``
    or more responses, so repeated runs are no-ops.
    """
    now = now or datetime.now(UTC)
    survey = db.scalar(select(Survey).where(Survey.code == SURVEY_CODE))
    if survey is None:
        raise RuntimeError(f"Survey {SURVEY_CODE} not found; run the base seed first.")
    existing = db.scalar(
        select(func.count())
        .select_from(Response)
        .join(SurveyVersion, Response.version_id == SurveyVersion.id)
        .where(SurveyVersion.survey_id == survey.id)
    )
    if existing >= n:
        return 0
    # v1: the demo answers cover Q1-Q8 (v2 adds the open question Q9).
    version = [v for v in survey.versions if v.status == "published"][0]
    questions = {q.position: q for q in version.questions}
    users = {u.username: u for u in db.scalars(select(User).where(User.role == "surveyor"))}

    for item in _plan(n, seed, now):
        r = Response(
            version_id=version.id,
            surveyor_id=users[item["surveyor"]].id,
            respondent_name=item["name"],
            respondent_mobile=item["mobile"],
            consent=True,
            status=item["status"],
            ai_mode_used=item["ai_mode_used"],
            started_at=item["started_at"],
            submitted_at=item["submitted_at"],
        )
        db.add(r)
        db.flush()
        if r.status == "submitted":
            r.public_id = f"R-{r.id:04d}"
        answered_at = item["submitted_at"] or item["started_at"]
        for a in item["answers"]:
            q = questions[a["position"]]
            value = a["value"]
            db.add(
                Answer(
                    response_id=r.id,
                    question_id=q.id,
                    value={"option_ids": value} if isinstance(value, list) else {"option_id": value},
                    source=a["source"],
                    transcript=a["transcript"],
                    confidence=a["confidence"],
                    attempts=a["attempts"],
                    updated_at=answered_at,
                )
            )
    db.commit()
    return n
