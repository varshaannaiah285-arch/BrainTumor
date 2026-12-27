from __future__ import annotations

import secrets
import shutil
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from backend.config import STORAGE_DIR
from backend.database import get_db
from backend.models import Patient, User
from backend.routers.dashboard import _patient_to_out, _scan_to_summary
from backend.schemas import PatientCreate, PatientOut, PatientUpdate, ScanSummaryOut
from backend.security import get_current_user, log_audit

router = APIRouter(prefix="/api/patients", tags=["patients"])


def _generate_patient_code(db: Session) -> str:
    for _ in range(10):
        code = f"NV-{secrets.randbelow(900000) + 100000}"
        if not db.query(Patient).filter(Patient.patient_code == code).first():
            return code
    return f"NV-{secrets.token_hex(4).upper()}"


@router.get("", response_model=list[PatientOut])
def list_patients(
    q: Optional[str] = Query(default=None, max_length=120),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = (
        db.query(Patient)
        .options(joinedload(Patient.scans))
        .filter(Patient.is_demo.is_(bool(current_user.is_demo)))
    )
    if q and q.strip():
        pattern = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Patient.full_name.ilike(pattern),
                Patient.patient_code.ilike(pattern),
                Patient.primary_diagnosis.ilike(pattern),
            )
        )
    if status_filter and status_filter != "all":
        query = query.filter(Patient.status == status_filter)
    rows = query.order_by(Patient.updated_at.desc()).all()
    return [_patient_to_out(p) for p in rows]


@router.post("", response_model=PatientOut, status_code=status.HTTP_201_CREATED)
def create_patient(
    payload: PatientCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    code = (payload.patient_code or "").strip().upper() or _generate_patient_code(db)
    if db.query(Patient).filter(Patient.patient_code == code).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Patient ID '{code}' is already registered.",
        )

    patient = Patient(
        patient_code=code,
        full_name=payload.full_name.strip(),
        date_of_birth=payload.date_of_birth,
        sex=(payload.sex or "").strip() or None,
        contact_info=(payload.contact_info or "").strip() or None,
        primary_diagnosis=(payload.primary_diagnosis or "").strip() or None,
        status=payload.status,
        clinical_notes=(payload.clinical_notes or "").strip() or None,
        is_demo=bool(current_user.is_demo),
        created_by_id=current_user.id,
    )
    db.add(patient)
    db.commit()
    db.refresh(patient)

    log_audit(db, current_user, "PATIENT_CREATE", "patient", str(patient.id), f"code={patient.patient_code}")
    return _patient_to_out(patient)


@router.get("/{patient_id}", response_model=PatientOut)
def get_patient(
    patient_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    patient = (
        db.query(Patient)
        .options(joinedload(Patient.scans))
        .filter(Patient.id == patient_id)
        .first()
    )
    if not patient or patient.is_demo != bool(current_user.is_demo):
        raise HTTPException(status_code=404, detail="Patient record not found.")
    log_audit(db, current_user, "PATIENT_VIEW", "patient", str(patient.id), None)
    return _patient_to_out(patient)


@router.put("/{patient_id}", response_model=PatientOut)
def update_patient(
    patient_id: int,
    payload: PatientUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    patient = (
        db.query(Patient)
        .options(joinedload(Patient.scans))
        .filter(Patient.id == patient_id)
        .first()
    )
    if not patient or patient.is_demo != bool(current_user.is_demo):
        raise HTTPException(status_code=404, detail="Patient record not found.")

    update_data = payload.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        if isinstance(value, str):
            value = value.strip() or None if field not in ("full_name", "status") else value.strip()
        setattr(patient, field, value)

    db.commit()
    db.refresh(patient)
    log_audit(db, current_user, "PATIENT_UPDATE", "patient", str(patient.id), f"fields={list(update_data.keys())}")
    return _patient_to_out(patient)


@router.delete("/{patient_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_patient(
    patient_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    patient = (
        db.query(Patient)
        .options(joinedload(Patient.scans))
        .filter(Patient.id == patient_id)
        .first()
    )
    if not patient or patient.is_demo != bool(current_user.is_demo):
        raise HTTPException(status_code=404, detail="Patient record not found.")

    # Clean up stored scan files on disk
    for scan in patient.scans:
        scan_dir = (STORAGE_DIR / f"patient_{patient.id}" / f"scan_{scan.id}").resolve()
        if scan_dir.exists():
            try:
                scan_dir.relative_to(STORAGE_DIR)
                shutil.rmtree(scan_dir, ignore_errors=True)
            except ValueError:
                pass
    patient_dir = (STORAGE_DIR / f"patient_{patient.id}").resolve()
    if patient_dir.exists():
        try:
            patient_dir.relative_to(STORAGE_DIR)
            shutil.rmtree(patient_dir, ignore_errors=True)
        except ValueError:
            pass

    code = patient.patient_code
    db.delete(patient)
    db.commit()
    log_audit(db, current_user, "PATIENT_DELETE", "patient", str(patient_id), f"code={code}")


@router.get("/{patient_id}/scans", response_model=list[ScanSummaryOut])
def get_patient_scans(
    patient_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    patient = (
        db.query(Patient)
        .options(joinedload(Patient.scans))
        .filter(Patient.id == patient_id)
        .first()
    )
    if not patient or patient.is_demo != bool(current_user.is_demo):
        raise HTTPException(status_code=404, detail="Patient record not found.")
    return [_scan_to_summary(s) for s in patient.scans]
