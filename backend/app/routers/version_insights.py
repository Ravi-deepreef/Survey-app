"""X6: builder insights for a draft version (admin)."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import require_role
from app.schemas.version_insights import VersionDiffOut
from app.services import version_insights as svc

router = APIRouter(
    prefix="/versions", tags=["versions"], dependencies=[Depends(require_role("admin"))]
)


@router.get("/{version_id}/diff", response_model=VersionDiffOut)
def version_diff(version_id: int, db: Session = Depends(get_db)):
    """Draft vs the survey's latest published version, matched by position (W04), plus
    "Asked to ~x%" hints from that version's submitted responses (W03).
    404 unknown version, 409 if not a draft. No published version: everything is added."""
    return svc.version_diff(db, version_id)
