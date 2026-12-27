from __future__ import annotations

import secrets
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session, joinedload

from backend.database import get_db
from backend.models import ClinicalReport, MriScan, Patient, ScanComparison, User
from backend.pdf_report import generate_clinical_pdf
from backend.schemas import ClinicalReportOut
from backend.security import get_current_user, log_audit, resolve_storage_path

router = APIRouter(prefix="/api/reports", tags=["reports"])


class GenerateReportRequest(BaseModel):
    scan_id: int
    comparison_id: Optional[int] = None
    title: Optional[str] = None


def _to_out(r: ClinicalReport) -> ClinicalReportOut:
    return ClinicalReportOut(
        id=r.id,
        report_code=r.report_code,
        patient_id=r.patient_id,
        patient_name=r.patient.full_name if r.patient else None,
        patient_code=r.patient.patient_code if r.patient else None,
        scan_id=r.scan_id,
        scan_date=r.scan.scan_date if r.scan else None,
        modality=r.scan.modality if r.scan else None,
        comparison_id=r.comparison_id,
        title=r.title,
        generated_by_name=r.generated_by.full_name if r.generated_by else None,
        is_demo=r.is_demo,
        created_at=r.created_at,
    )


@router.get("", response_model=list[ClinicalReportOut])
def list_reports(
    patient_id: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = (
        db.query(ClinicalReport)
        .options(
            joinedload(ClinicalReport.patient),
            joinedload(ClinicalReport.scan),
            joinedload(ClinicalReport.generated_by),
        )
        .filter(ClinicalReport.is_demo.is_(current_user.is_demo))
    )
    if patient_id is not None:
        q = q.filter(ClinicalReport.patient_id == patient_id)
    rows = q.order_by(ClinicalReport.created_at.desc()).limit(100).all()
    return [_to_out(r) for r in rows]


@router.post("/generate", response_model=ClinicalReportOut, status_code=status.HTTP_201_CREATED)
def generate_report(
    payload: GenerateReportRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    scan = db.query(MriScan).filter(MriScan.id == payload.scan_id).first()
    if not scan or scan.is_demo != current_user.is_demo:
        raise HTTPException(status_code=404, detail="Scan not found.")
    patient = db.query(Patient).filter(Patient.id == scan.patient_id).first()
    comparison = None
    if payload.comparison_id:
        comparison = (
            db.query(ScanComparison)
            .filter(ScanComparison.id == payload.comparison_id, ScanComparison.patient_id == patient.id)
            .first()
        )

    prefix = "NS-RPT-DEMO" if current_user.is_demo else "NS-RPT"
    r_code = f"{prefix}-{secrets.randbelow(90000) + 10000}"
    folder = "demo/reports" if current_user.is_demo else "reports"
    pdf_rel = f"{folder}/{r_code}.pdf"

    generate_clinical_pdf(
        output_rel_path=pdf_rel,
        report_code=r_code,
        patient=patient,
        scan=scan,
        reviewer=current_user,
        comparison=comparison,
    )

    title = (payload.title or "").strip() or (
        f"{'Demo ' if current_user.is_demo else ''}MRI Analysis Report — {patient.full_name} ({scan.scan_date})"
    )
    report = ClinicalReport(
        report_code=r_code,
        patient_id=patient.id,
        scan_id=scan.id,
        comparison_id=comparison.id if comparison else None,
        generated_by_id=current_user.id,
        title=title,
        pdf_path=pdf_rel,
        is_demo=current_user.is_demo,
    )
    db.add(report)
    db.commit()
    db.refresh(report)
    log_audit(db, current_user, "REPORT_GENERATE", "report", str(report.id), f"code={r_code}")
    loaded = (
        db.query(ClinicalReport)
        .options(
            joinedload(ClinicalReport.patient),
            joinedload(ClinicalReport.scan),
            joinedload(ClinicalReport.generated_by),
        )
        .filter(ClinicalReport.id == report.id)
        .first()
    )
    return _to_out(loaded)


@router.get("/{report_id}/pdf")
def download_report_pdf(
    report_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    report = db.query(ClinicalReport).filter(ClinicalReport.id == report_id).first()
    if not report or report.is_demo != current_user.is_demo:
        raise HTTPException(status_code=404, detail="Report not found.")
    abs_path = resolve_storage_path(report.pdf_path)
    if not abs_path.is_file():
        raise HTTPException(status_code=404, detail="PDF file not found on storage.")
    log_audit(db, current_user, "REPORT_DOWNLOAD", "report", str(report.id), report.report_code)
    return FileResponse(
        path=str(abs_path),
        media_type="application/pdf",
        filename=f"{report.report_code}.pdf",
    )
