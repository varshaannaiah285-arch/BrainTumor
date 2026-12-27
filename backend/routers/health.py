from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from backend.database import get_db
from backend.ml.loader import get_model_status
from backend.models import AuditLog, User
from backend.schemas import AuditLogOut
from backend.security import get_current_user
from backend.storage import get_storage_info

router = APIRouter(prefix="/api", tags=["health"])


@router.get("/health")
def health_check(db: Session = Depends(get_db)):
    db_ok = True
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        db_ok = False
    return {
        "status": "ok" if db_ok else "degraded",
        "database": "connected" if db_ok else "error",
        "storage": get_storage_info(),
        "model_status": get_model_status(),
    }


@router.get("/system/model-status")
def model_status(_: User = Depends(get_current_user)):
    return get_model_status()


@router.get("/system/audit-logs", response_model=list[AuditLogOut])
def get_audit_logs(
    limit: int = 50,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    safe_limit = max(1, min(limit, 200))
    return db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(safe_limit).all()
