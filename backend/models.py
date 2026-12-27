from __future__ import annotations

from datetime import date, datetime, timezone
from typing import Optional

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String(200), nullable=False)
    role: Mapped[str] = mapped_column(String(50), default="clinician", nullable=False)  # clinician | radiologist | admin
    medical_designation: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    organization: Mapped[Optional[str]] = mapped_column(String(160), nullable=True)
    department: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    license_id: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, index=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    last_login_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    patients_created: Mapped[list["Patient"]] = relationship("Patient", back_populates="created_by")
    scans_uploaded: Mapped[list["MriScan"]] = relationship("MriScan", back_populates="uploaded_by")


class Patient(Base):
    __tablename__ = "patients"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    patient_code: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String(200), index=True, nullable=False)
    date_of_birth: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    sex: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    contact_info: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    primary_diagnosis: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    status: Mapped[str] = mapped_column(String(40), default="active", index=True, nullable=False)
    clinical_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, index=True, nullable=False)
    created_by_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    created_by: Mapped["User"] = relationship("User", back_populates="patients_created")
    scans: Mapped[list["MriScan"]] = relationship(
        "MriScan",
        back_populates="patient",
        cascade="all, delete-orphan",
        order_by="MriScan.scan_date.desc(), MriScan.created_at.desc()",
    )


class MriScan(Base):
    __tablename__ = "mri_scans"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    patient_id: Mapped[int] = mapped_column(ForeignKey("patients.id", ondelete="CASCADE"), index=True, nullable=False)
    uploaded_by_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False)

    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    file_format: Mapped[str] = mapped_column(String(24), nullable=False)
    modality: Mapped[str] = mapped_column(String(64), default="MRI (Unspecified)", nullable=False)
    scan_date: Mapped[date] = mapped_column(Date, index=True, nullable=False)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    raw_file_path: Mapped[str] = mapped_column(String(500), nullable=False)
    original_image_path: Mapped[str] = mapped_column(String(500), nullable=False)
    overlay_image_path: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    mask_image_path: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    contour_image_path: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    gradcam_image_path: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    slice_count: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    analyzed_slice_index: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    analysis_mode: Mapped[str] = mapped_column(String(64), nullable=False)
    mri_verification_status: Mapped[str] = mapped_column(String(40), nullable=False)
    mri_verification_confidence: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    predicted_class: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    prediction_confidence: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    class_probabilities: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)

    candidate_region_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    segmented_area_px: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    segmented_voxels: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    bbox_px: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    centroid_px: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    regions_json: Mapped[Optional[list]] = mapped_column(JSON, nullable=True)

    calibration_available: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    calibration_source: Mapped[str] = mapped_column(String(64), default="unavailable", nullable=False)
    spacing_x_mm: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    spacing_y_mm: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    spacing_z_mm: Mapped[Optional[float]] = mapped_column(Float, nullable=True)

    length_mm: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    width_mm: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    height_mm: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    area_mm2: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    volume_cm3: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    measurement_warning: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    dicom_metadata: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)

    review_status: Mapped[str] = mapped_column(String(40), default="pending_review", index=True, nullable=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, index=True, nullable=False)
    clinician_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    reviewed_by_name: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    reviewed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    patient: Mapped["Patient"] = relationship("Patient", back_populates="scans")
    uploaded_by: Mapped["User"] = relationship("User", back_populates="scans_uploaded")


class ScanComparison(Base):
    __tablename__ = "scan_comparisons"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    patient_id: Mapped[int] = mapped_column(ForeignKey("patients.id", ondelete="CASCADE"), index=True, nullable=False)
    baseline_scan_id: Mapped[int] = mapped_column(ForeignKey("mri_scans.id", ondelete="CASCADE"), nullable=False)
    current_scan_id: Mapped[int] = mapped_column(ForeignKey("mri_scans.id", ondelete="CASCADE"), nullable=False)
    created_by_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False)
    days_between: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    deltas_json: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    summary_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, index=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    patient: Mapped["Patient"] = relationship("Patient")
    baseline_scan: Mapped["MriScan"] = relationship("MriScan", foreign_keys=[baseline_scan_id])
    current_scan: Mapped["MriScan"] = relationship("MriScan", foreign_keys=[current_scan_id])
    created_by: Mapped["User"] = relationship("User")


class ClinicalReport(Base):
    __tablename__ = "clinical_reports"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    report_code: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    patient_id: Mapped[int] = mapped_column(ForeignKey("patients.id", ondelete="CASCADE"), index=True, nullable=False)
    scan_id: Mapped[int] = mapped_column(ForeignKey("mri_scans.id", ondelete="CASCADE"), index=True, nullable=False)
    comparison_id: Mapped[Optional[int]] = mapped_column(ForeignKey("scan_comparisons.id", ondelete="SET NULL"), nullable=True)
    generated_by_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False)
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    pdf_path: Mapped[str] = mapped_column(String(500), nullable=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, index=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    patient: Mapped["Patient"] = relationship("Patient")
    scan: Mapped["MriScan"] = relationship("MriScan")
    comparison: Mapped[Optional["ScanComparison"]] = relationship("ScanComparison")
    generated_by: Mapped["User"] = relationship("User")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    user_email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    action: Mapped[str] = mapped_column(String(120), index=True, nullable=False)
    resource_type: Mapped[str] = mapped_column(String(64), nullable=False)
    resource_id: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    details: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
