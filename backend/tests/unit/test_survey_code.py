import re

from app.services.surveys import generate_survey_code, normalize_code

CODE_RE = re.compile(r"^SRV-[A-Z0-9]{4}$")


def test_generated_code_format():
    for _ in range(50):
        assert CODE_RE.match(generate_survey_code(lambda _c: False))


def test_generated_code_skips_taken_codes():
    seen: list[str] = []

    def taken(code: str) -> bool:
        seen.append(code)
        return len(seen) < 3  # first two candidates are taken

    code = generate_survey_code(taken)
    assert len(seen) == 3
    assert code == seen[-1]


def test_normalize_code_uppercases_and_strips():
    assert normalize_code("  srv-ab12 ") == "SRV-AB12"
