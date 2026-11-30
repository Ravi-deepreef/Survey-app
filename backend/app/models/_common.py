from datetime import UTC, datetime

from sqlalchemy import CheckConstraint


def utcnow() -> datetime:
    return datetime.now(UTC)


def enum_check(column: str, values: tuple[str, ...], name: str) -> CheckConstraint:
    """String column restricted to ``values`` (portable across SQLite/Postgres)."""
    allowed = ", ".join(f"'{v}'" for v in values)
    return CheckConstraint(f"{column} IN ({allowed})", name=name)
