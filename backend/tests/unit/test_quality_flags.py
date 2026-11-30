import pytest

from app.services import results
from app.services.quality_flags import compute_flags
from tests.helpers_results import build_dataset


@pytest.fixture
def flags(db):
    data = build_dataset(db)
    submitted = results.load_responses(db, data["survey"], results.Filters(), status="submitted")
    return compute_flags(submitted), data


def test_fast_interviews_under_two_minutes(flags):
    out, data = flags
    fast = out["fast_interviews"]
    assert fast["threshold_seconds"] == 120
    assert fast["count"] == 2  # r2 (60s) and r3 (100s); r1 is 300s
    assert fast["by_surveyor"] == [
        {"surveyor_id": data["anita"].id, "name": "Anita Sharma", "count": 1},
        {"surveyor_id": data["rahul"].id, "name": "Rahul Verma", "count": 1},
    ]


def test_confirmations_per_question(flags):
    out, _ = flags
    conf = out["confirmations"]
    assert conf["total"] == 2
    assert [(q["position"], q["count"]) for q in conf["by_question"]] == [(2, 1), (3, 1)]
    assert conf["by_question"][0]["text"] == "Who organized it?"


def test_duplicate_mobiles(flags):
    out, _ = flags
    assert out["duplicate_mobiles"] == {"count": 1, "responses": 2}


def test_no_responses_no_flags():
    out = compute_flags([])
    assert out["fast_interviews"]["count"] == 0
    assert out["confirmations"] == {"total": 0, "by_question": []}
    assert out["duplicate_mobiles"] == {"count": 0, "responses": 0}
