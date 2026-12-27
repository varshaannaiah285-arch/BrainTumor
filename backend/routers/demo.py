from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from backend.config import (
    DEMO_ENV_EMAIL,
    ENABLE_DEMO_MODE,
)
from backend.database import get_db
from backend.demo_seed import seed_demo_dataset
from backend.models import MriScan, Patient, User
from backend.security import get_current_user, log_audit

router = APIRouter(prefix="/api/demo", tags=["demo"])


@router.get("/samples")
def list_demo_samples(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List ready-to-use synthetic demo MRI scans for one-click inspection in Tumour Detection."""
    if not current_user.is_demo and not ENABLE_DEMO_MODE:
        return []
    rows = (
        db.query(MriScan, Patient)
        .join(Patient, MriScan.patient_id == Patient.id)
        .filter(MriScan.is_demo.is_(True), MriScan.candidate_region_count > 0)
        .order_by(Patient.patient_code.asc(), MriScan.scan_date.desc())
        .limit(8)
        .all()
    )
    return [
        {
            "scan_id": s.id,
            "patient_id": p.id,
            "patient_code": p.patient_code,
            "patient_name": p.full_name,
            "scan_date": s.scan_date.isoformat(),
            "modality": s.modality,
            "filename": s.original_filename,
            "volume_cm3": s.volume_cm3,
            "length_mm": s.length_mm,
            "width_mm": s.width_mm,
            "height_mm": s.height_mm,
            "candidate_region_count": s.candidate_region_count,
        }
        for s, p in rows
    ]


@router.post("/reset")
def reset_demo_data(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Reset ONLY synthetic demo records. Production data is strictly untouched."""
    if not ENABLE_DEMO_MODE:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Demo mode is disabled in this environment.",
        )
    if not current_user.is_demo and current_user.role != "admin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only demo or administrator accounts can reset demo data.",
        )
    result = seed_demo_dataset(db, force_reset=True)
    log_audit(db, current_user, "DEMO_RESET", "demo", DEMO_ENV_EMAIL, str(result))
    return {"message": "Demo environment reset to default synthetic dataset.", "summary": result}
