from __future__ import annotations

from datetime import date, datetime
from typing import Any, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field


# ---------- Auth ----------

class RegisterRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=255, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    full_name: str = Field(..., min_length=2, max_length=200)
    password: str = Field(..., min_length=8, max_length=128)
    medical_designation: Optional[str] = Field(default=None, max_length=120)
    organization: Optional[str] = Field(default=None, max_length=160)
    department: Optional[str] = Field(default=None, max_length=120)
    license_id: Optional[str] = Field(default=None, max_length=100)
    invite_code: Optional[str] = Field(default=None, max_length=128)


class ProfileUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=200)
    medical_designation: Optional[str] = Field(default=None, max_length=120)
    organization: Optional[str] = Field(default=None, max_length=160)
    department: Optional[str] = Field(default=None, max_length=120)
    license_id: Optional[str] = Field(default=None, max_length=100)


class PasswordChangeRequest(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=128)
    new_password: str = Field(..., min_length=8, max_length=128)


class ForgotPasswordRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=255, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class SaveComparisonRequest(BaseModel):
    baseline_scan_id: int
    current_scan_id: int
    summary_notes: Optional[str] = Field(default=None, max_length=3000)


class SavedComparisonOut(BaseModel):
    id: int
    patient_id: int
    patient_name: Optional[str] = None
    patient_code: Optional[str] = None
    baseline_scan_id: int
    baseline_date: Optional[date] = None
    current_scan_id: int
    current_date: Optional[date] = None
    days_between: int
    deltas_json: Optional[dict[str, Any]] = None
    summary_notes: Optional[str] = None
    created_by_name: Optional[str] = None
    created_at: datetime


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=255, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str = Field(..., min_length=1, max_length=128)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    full_name: str
    role: str
    medical_designation: Optional[str] = None
    organization: Optional[str] = None
    department: Optional[str] = None
    license_id: Optional[str] = None
    is_active: bool
    is_demo: bool = False
    created_at: datetime
    last_login_at: Optional[datetime] = None


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in_minutes: int
    user: UserOut


# ---------- Patients ----------

class PatientBase(BaseModel):
    patient_code: Optional[str] = Field(default=None, max_length=64)
    full_name: str = Field(..., min_length=2, max_length=200)
    date_of_birth: Optional[date] = None
    sex: Optional[str] = Field(default=None, max_length=32)
    contact_info: Optional[str] = Field(default=None, max_length=200)
    primary_diagnosis: Optional[str] = Field(default=None, max_length=200)
    status: str = Field(default="active", pattern="^(active|under_review|follow_up|discharged)$")
    clinical_notes: Optional[str] = Field(default=None, max_length=5000)


class PatientCreate(PatientBase):
    pass


class PatientUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=200)
    date_of_birth: Optional[date] = None
    sex: Optional[str] = Field(default=None, max_length=32)
    contact_info: Optional[str] = Field(default=None, max_length=200)
    primary_diagnosis: Optional[str] = Field(default=None, max_length=200)
    status: Optional[str] = Field(default=None, pattern="^(active|under_review|follow_up|discharged)$")
    clinical_notes: Optional[str] = Field(default=None, max_length=5000)


class PatientOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    patient_code: str
    full_name: str
    date_of_birth: Optional[date] = None
    sex: Optional[str] = None
    contact_info: Optional[str] = None
    primary_diagnosis: Optional[str] = None
    status: str
    clinical_notes: Optional[str] = None
    created_by_id: int
    created_at: datetime
    updated_at: datetime
    is_demo: bool = False
    scan_count: int = 0
    latest_scan_date: Optional[date] = None


# ---------- Scans ----------

class ScanReviewUpdate(BaseModel):
    review_status: str = Field(..., pattern="^(pending_review|reviewed|flagged)$")
    clinician_notes: Optional[str] = Field(default=None, max_length=5000)


class ScanSummaryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    patient_id: int
    patient_name: Optional[str] = None
    patient_code: Optional[str] = None
    original_filename: str
    file_format: str
    modality: str
    scan_date: date
    analysis_mode: str
    mri_verification_status: str
    mri_verification_confidence: Optional[float] = None
    predicted_class: Optional[str] = None
    prediction_confidence: Optional[float] = None
    candidate_region_count: int
    segmented_area_px: int
    segmented_voxels: Optional[int] = None
    calibration_available: bool
    calibration_source: str
    length_mm: Optional[float] = None
    width_mm: Optional[float] = None
    height_mm: Optional[float] = None
    area_mm2: Optional[float] = None
    volume_cm3: Optional[float] = None
    review_status: str
    is_demo: bool = False
    created_at: datetime


class ScanDetailOut(ScanSummaryOut):
    notes: Optional[str] = None
    slice_count: int
    analyzed_slice_index: int
    class_probabilities: Optional[dict[str, float]] = None
    bbox_px: Optional[dict[str, Any]] = None
    centroid_px: Optional[dict[str, Any]] = None
    regions_json: Optional[list[dict[str, Any]]] = None
    spacing_x_mm: Optional[float] = None
    spacing_y_mm: Optional[float] = None
    spacing_z_mm: Optional[float] = None
    measurement_warning: Optional[str] = None
    dicom_metadata: Optional[dict[str, Any]] = None
    clinician_notes: Optional[str] = None
    reviewed_by_name: Optional[str] = None
    reviewed_at: Optional[datetime] = None
    has_gradcam: bool = False
    has_overlay: bool = False
    has_mask: bool = False
    has_contour: bool = False
    uploaded_by_name: Optional[str] = None


class ScanCompareOut(BaseModel):
    patient: PatientOut
    baseline_scan: ScanDetailOut
    current_scan: ScanDetailOut
    days_between: int
    comparison_notes: list[str]
    deltas: dict[str, Any]
    timeline: list[ScanSummaryOut]


# ---------- Dashboard / System ----------

class DashboardStatsOut(BaseModel):
    total_patients: int
    total_scans: int
    pending_reviews: int
    flagged_scans: int
    calibrated_scans: int
    prototype_scans: int
    model_backed_scans: int
    average_volume_cm3: Optional[float] = None
    recent_patients: list[PatientOut]
    recent_scans: list[ScanSummaryOut]
    activity_series: list[dict[str, Any]] = Field(default_factory=list)
    volume_series: list[dict[str, Any]] = Field(default_factory=list)
    saved_comparisons_count: int = 0
    segmentation_analyses_count: int = 0
    reports_generated_count: int = 0
    is_demo_mode: bool = False
    model_status: dict[str, Any]


class ClinicalReportOut(BaseModel):
    id: int
    report_code: str
    patient_id: int
    patient_name: Optional[str] = None
    patient_code: Optional[str] = None
    scan_id: int
    scan_date: Optional[date] = None
    modality: Optional[str] = None
    comparison_id: Optional[int] = None
    title: str
    generated_by_name: Optional[str] = None
    is_demo: bool = False
    created_at: datetime


class AuditLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_email: Optional[str] = None
    action: str
    resource_type: str
    resource_id: Optional[str] = None
    details: Optional[str] = None
    created_at: datetime
