import csv
import io
from datetime import timedelta

import pytest

from app.services import results as svc
from tests import factories as f
from tests.helpers_results import (
    NOW,
    Q1_OPTS,
    add_response,
    build_dataset,
    make_questions,
)


@pytest.fixture
def data(db):
    return build_dataset(db)


def _q(res, pos):
    return next(q for q in res["questions"] if q["position"] == pos)


def _opt(q, oid):
    return next(o for o in q["options"] if o["id"] == oid)


def test_mask_mobile():
    assert svc.mask_mobile("9876543210") == "98•••••210"
    assert svc.mask_mobile(None) is None
    assert svc.mask_mobile("123") == "•••"


def test_counts_and_pct(db, data):
    res = svc.compute_results(db, data["survey"], svc.Filters(), now=NOW)
    q1 = _q(res, 1)
    assert (q1["n_total"], q1["n_asked"]) == (3, 3)
    assert _opt(q1, "q1_yes") == {"id": "q1_yes", "label": "Yes", "count": 2, "pct": 66.7}
    assert _opt(q1, "q1_no")["pct"] == 33.3
    assert q1["condition"] is None and q1["section"] == "Awareness"


def test_asked_base_excludes_hidden_and_multi_pct(db, data):
    q2 = _q(svc.compute_results(db, data["survey"], svc.Filters(), now=NOW), 2)
    assert (q2["n_total"], q2["n_asked"]) == (3, 2)
    assert q2["condition"] == "Q1 = Yes"
    assert _opt(q2, "q2_ngo")["count"] == 1  # r3's hidden ngo answer ignored
    assert _opt(q2, "q2_ngo")["pct"] == 50.0
    assert _opt(q2, "q2_bank")["pct"] == 100.0


def test_pct_correct(db, data):
    res = svc.compute_results(db, data["survey"], svc.Filters(), now=NOW)
    assert _q(res, 3)["pct_correct"] == 66.7
    assert _q(res, 3)["correct_option_id"] == "q3_true"
    assert _q(res, 1)["pct_correct"] is None


def test_kpis(db, data):
    k = svc.compute_results(db, data["survey"], svc.Filters(), now=NOW)["kpis"]
    assert k["total_responses"] == 3
    assert k["completion_rate"] == 75.0
    assert k["avg_duration_seconds"] == 153
    assert k["ai_captured_pct"] == 66.7
    assert k["surveyor_confirmations"] == 2


def test_kpi_deltas_last_7_days_vs_previous(db, data):
    d = svc.compute_results(db, data["survey"], svc.Filters(), now=NOW)["kpis"]["deltas"]
    assert d == {
        "total_responses": 1,
        "completion_rate": -33.3,
        "avg_duration_seconds": 80,
        "ai_captured_pct": 0.0,
        "surveyor_confirmations": 0,
    }


def test_filters_surveyor_and_dates(db, data):
    res = svc.compute_results(
        db, data["survey"], svc.Filters(surveyor_id=data["rahul"].id), now=NOW
    )
    assert res["kpis"]["total_responses"] == 1
    assert res["kpis"]["completion_rate"] == 50.0
    res = svc.compute_results(
        db, data["survey"], svc.Filters(date_from=(NOW - timedelta(days=5)).date()), now=NOW
    )
    assert res["kpis"]["total_responses"] == 2
    res = svc.compute_results(
        db, data["survey"], svc.Filters(date_to=(NOW - timedelta(days=5)).date()), now=NOW
    )
    assert res["kpis"]["total_responses"] == 1
    assert res["filters"]["to"] == "2026-11-25"


def test_empty_survey_is_zeroes(db):
    survey, _v, _qs = f.make_published_survey(db)
    res = svc.compute_results(db, survey, svc.Filters(), now=NOW)
    assert res["kpis"]["total_responses"] == 0
    assert res["kpis"]["avg_duration_seconds"] is None
    assert res["questions"][0]["n_asked"] == 0
    assert res["questions"][0]["options"][0]["pct"] == 0.0


def test_all_versions_match_by_position(db, data):
    v2 = f.make_version(
        db, data["survey"], version_number=2, status="published", version_name="v2.0"
    )
    nq1, _nq2, _nq3 = make_questions(db, v2)
    add_response(db, v2, data["anita"], [(nq1, {"option_id": "q1_no"}, "ai")], submitted_days_ago=1)
    res = svc.compute_results(db, data["survey"], svc.Filters(), now=NOW)
    q1 = _q(res, 1)
    assert q1["question_id"] == nq1.id  # latest published version's questions
    assert q1["n_asked"] == 4 and _opt(q1, "q1_no")["count"] == 2
    only_v2 = svc.compute_results(db, data["survey"], svc.Filters(version_id=v2.id), now=NOW)
    assert only_v2["kpis"]["total_responses"] == 1
    assert only_v2["version_id"] == v2.id


def test_list_responses_paged_masked(db, data):
    page = svc.list_responses(db, data["survey"], svc.Filters(), page=1, page_size=2)
    assert page["total"] == 4 and page["page"] == 1 and page["page_size"] == 2
    first = page["items"][0]
    assert first["public_id"] == "R-0004"  # newest activity first
    assert first["status"] == "in_progress" and first["submitted_at"] is None
    assert first["duration_seconds"] is None
    second = page["items"][1]
    assert second["respondent_mobile"] == "98•••••210"
    assert second["surveyor"] == {"id": data["anita"].id, "name": "Anita Sharma"}
    assert second["version_name"] == "v1.0"
    assert second["ai_pct"] == 66.7 and second["duration_seconds"] == 300
    assert second["submitted_at"] == "2026-11-29T12:00:00Z"
    only = svc.list_responses(db, data["survey"], svc.Filters(), status="in_progress")
    assert only["total"] == 1


def test_csv_header_and_rows(db, data):
    text = svc.export_csv(db, data["survey"], svc.Filters())
    rows = list(csv.reader(io.StringIO(text)))
    assert rows[0] == [
        "public_id", "respondent_name", "respondent_mobile", "surveyor", "version", "status",
        "started_at", "submitted_at", "duration_seconds", "Q1", "Q2", "Q3",
    ]  # fmt: skip
    assert len(rows) == 4  # submitted only
    by_id = {r[0]: r for r in rows[1:]}
    assert by_id["R-0001"] == [
        "R-0001", "Ramesh Kumar", "9876543210", "Anita Sharma", "v1.0", "submitted",
        "2026-11-29T11:55:00Z", "2026-11-29T12:00:00Z", "300", "Yes", "NGOs; Banks", "True",
    ]  # fmt: skip
    assert by_id["R-0003"][9:] == ["No", "", "True"]  # hidden Q2 left empty


def test_condition_text():
    includes = {"question_id": 7, "operator": "includes", "option_id": "x"}
    assert svc.condition_text(includes, {7: (2, [{"id": "x", "label": "NGOs"}])}) == (
        "Q2 includes NGOs"
    )
    equals = {"question_id": 7, "operator": "equals", "option_id": "q1_yes"}
    assert svc.condition_text(equals, {7: (1, Q1_OPTS)}) == "Q1 = Yes"
    assert svc.condition_text(None, {}) is None
