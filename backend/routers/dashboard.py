from __future__ import annotations

from collections import Counter
from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from backend.database import get_db
from backend.ml.loader import get_model_status
from backend.models import ClinicalReport, MriScan, Patient, ScanComparison, User
from backend.schemas import DashboardStatsOut, PatientOut, ScanSummaryOut
from backend.security import get_current_user

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


def _patient_to_out(patient: Patient) -> PatientOut:
    scans = patient.scans or []
    latest_date = max((s.scan_date for s in scans), default=None)
    return PatientOut(
        id=patient.id,
        patient_code=patient.patient_code,
        full_name=patient.full_name,
        date_of_birth=patient.date_of_birth,
        sex=patient.sex,
        contact_info=patient.contact_info,
        primary_diagnosis=patient.primary_diagnosis,
        status=patient.status,
        clinical_notes=patient.clinical_notes,
        created_by_id=patient.created_by_id,
        created_at=patient.created_at,
        updated_at=patient.updated_at,
        is_demo=patient.is_demo,
        scan_count=len(scans),
        latest_scan_date=latest_date,
    )


def _scan_to_summary(scan: MriScan) -> ScanSummaryOut:
    return ScanSummaryOut(
        id=scan.id,
        patient_id=scan.patient_id,
        patient_name=scan.patient.full_name if scan.patient else None,
        patient_code=scan.patient.patient_code if scan.patient else None,
        original_filename=scan.original_filename,
        file_format=scan.file_format,
        modality=scan.modality,
        scan_date=scan.scan_date,
        analysis_mode=scan.analysis_mode,
        mri_verification_status=scan.mri_verification_status,
        mri_verification_confidence=scan.mri_verification_confidence,
        predicted_class=scan.predicted_class,
        prediction_confidence=scan.prediction_confidence,
        candidate_region_count=scan.candidate_region_count,
        segmented_area_px=scan.segmented_area_px,
        segmented_voxels=scan.segmented_voxels,
        calibration_available=scan.calibration_available,
        calibration_source=scan.calibration_source,
        length_mm=scan.length_mm,
        width_mm=scan.width_mm,
        height_mm=scan.height_mm,
        area_mm2=scan.area_mm2,
        volume_cm3=scan.volume_cm3,
        review_status=scan.review_status,
        is_demo=scan.is_demo,
        created_at=scan.created_at,
    )


@router.get("/stats", response_model=DashboardStatsOut)
def dashboard_stats(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    demo_flag = bool(current_user.is_demo)
    total_patients = (
        db.query(func.count(Patient.id)).filter(Patient.is_demo.is_(demo_flag)).scalar() or 0
    )
    total_scans = (
        db.query(func.count(MriScan.id)).filter(MriScan.is_demo.is_(demo_flag)).scalar() or 0
    )
    pending_reviews = (
        db.query(func.count(MriScan.id))
        .filter(MriScan.is_demo.is_(demo_flag), MriScan.review_status == "pending_review")
        .scalar()
        or 0
    )
    flagged_scans = (
        db.query(func.count(MriScan.id))
        .filter(MriScan.is_demo.is_(demo_flag), MriScan.review_status == "flagged")
        .scalar()
        or 0
    )
    calibrated_scans = (
        db.query(func.count(MriScan.id))
        .filter(MriScan.is_demo.is_(demo_flag), MriScan.calibration_available.is_(True))
        .scalar()
        or 0
    )
    prototype_scans = (
        db.query(func.count(MriScan.id))
        .filter(MriScan.is_demo.is_(demo_flag), MriScan.analysis_mode == "prototype_heuristic")
        .scalar()
        or 0
    )
    model_backed_scans = (
        db.query(func.count(MriScan.id))
        .filter(MriScan.is_demo.is_(demo_flag), MriScan.analysis_mode == "model_backed")
        .scalar()
        or 0
    )
    segmentation_analyses_count = (
        db.query(func.count(MriScan.id))
        .filter(MriScan.is_demo.is_(demo_flag), MriScan.candidate_region_count > 0)
        .scalar()
        or 0
    )
    reports_generated_count = (
        db.query(func.count(ClinicalReport.id))
        .filter(ClinicalReport.is_demo.is_(demo_flag))
        .scalar()
        or 0
    )
    avg_vol = (
        db.query(func.avg(MriScan.volume_cm3))
        .filter(
            MriScan.is_demo.is_(demo_flag),
            MriScan.volume_cm3.isnot(None),
            MriScan.volume_cm3 > 0,
            MriScan.calibration_available.is_(True),
        )
        .scalar()
    )

    recent_patients_rows = (
        db.query(Patient)
        .options(joinedload(Patient.scans))
        .filter(Patient.is_demo.is_(demo_flag))
        .order_by(Patient.updated_at.desc())
        .limit(6)
        .all()
    )
    recent_scans_rows = (
        db.query(MriScan)
        .options(joinedload(MriScan.patient))
        .filter(MriScan.is_demo.is_(demo_flag))
        .order_by(MriScan.scan_date.desc(), MriScan.created_at.desc())
        .limit(8)
        .all()
    )

    all_scans = (
        db.query(MriScan)
        .options(joinedload(MriScan.patient))
        .filter(MriScan.is_demo.is_(demo_flag))
        .order_by(MriScan.scan_date.asc())
        .all()
    )
    by_date = Counter(s.scan_date.isoformat() for s in all_scans)
    activity_series = [{"date": d, "scans": c} for d, c in sorted(by_date.items())[-14:]]
    volume_series = [
        {
            "date": s.scan_date.isoformat(),
            "patient": s.patient.patient_code if s.patient else f"Scan #{s.id}",
            "volume_cm3": s.volume_cm3,
            "area_px": s.segmented_area_px,
        }
        for s in all_scans[-20:]
        if (s.volume_cm3 is not None and s.volume_cm3 > 0) or s.segmented_area_px > 0
    ]
    saved_comparisons_count = (
        db.query(func.count(ScanComparison.id))
        .filter(ScanComparison.is_demo.is_(demo_flag))
        .scalar()
        or 0
    )

    return DashboardStatsOut(
        total_patients=total_patients,
        total_scans=total_scans,
        pending_reviews=pending_reviews,
        flagged_scans=flagged_scans,
        calibrated_scans=calibrated_scans,
        prototype_scans=prototype_scans,
        model_backed_scans=model_backed_scans,
        average_volume_cm3=round(float(avg_vol), 3) if avg_vol is not None else None,
        recent_patients=[_patient_to_out(p) for p in recent_patients_rows],
        recent_scans=[_scan_to_summary(s) for s in recent_scans_rows],
        activity_series=activity_series,
        volume_series=volume_series,
        saved_comparisons_count=saved_comparisons_count,
        segmentation_analyses_count=segmentation_analyses_count,
        reports_generated_count=reports_generated_count,
        is_demo_mode=demo_flag,
        model_status=get_model_status(),
    )
