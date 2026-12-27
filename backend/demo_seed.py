from __future__ import annotations

import logging
import shutil
import uuid
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Optional

import nibabel as nib
import numpy as np
from sqlalchemy.orm import Session

from backend.config import (
    DEMO_ENV_EMAIL,
    DEMO_ENV_NAME,
    DEMO_ENV_ORG,
    DEMO_ENV_PASSWORD,
    ENABLE_DEMO_MODE,
    STORAGE_DIR,
)
from backend.ml.analyzer import run_full_analysis
from backend.models import ClinicalReport, MriScan, Patient, ScanComparison, User
from backend.pdf_report import generate_clinical_pdf
from backend.security import hash_password

logger = logging.getLogger(__name__)


def _write_synthetic_brain_nifti(
    out_path: Path,
    lesion_radii_mm: Optional[tuple[float, float, float]] = None,
    lesion_center: tuple[float, float, float] = (41.0, 28.0, 16.0),
    seed: int = 1,
) -> Path:
    """Create a realistic synthetic 3D brain MRI phantom in NIfTI format (1.0 x 1.0 x 1.0 mm spacing).

    When lesion_radii_mm is provided, embeds a smooth hyperintense ellipsoid phantom
    so the real segmentation pipeline extracts consistent, verifiable voxel geometry.
    """
    out_path.parent.mkdir(parents=True, exist_ok=True)
    # 128x128x32 at 1x1x1 mm = realistic axial brain slice scale
    nx, ny, nz = 128, 128, 32
    yy, xx, zz = np.ogrid[:ny, :nx, :nz]
    rng = np.random.default_rng(seed)

    brain = ((xx - 64.0) / 46.0) ** 2 + ((yy - 64.0) / 53.0) ** 2 + ((zz - 16.0) / 14.0) ** 2 <= 1.0
    wm = ((xx - 64.0) / 34.0) ** 2 + ((yy - 64.0) / 40.0) ** 2 + ((zz - 16.0) / 10.5) ** 2 <= 1.0
    # Dark symmetric ventricles
    v_left = ((xx - 56.0) / 6.0) ** 2 + ((yy - 60.0) / 14.0) ** 2 + ((zz - 16.0) / 3.5) ** 2 <= 1.0
    v_right = ((xx - 72.0) / 6.0) ** 2 + ((yy - 60.0) / 14.0) ** 2 + ((zz - 16.0) / 3.5) ** 2 <= 1.0

    vol = np.zeros((ny, nx, nz), dtype=np.float32)
    vol[brain] = 86.0 + rng.normal(0, 5.0, size=int(brain.sum())).astype(np.float32)
    vol[wm] = 104.0 + rng.normal(0, 4.5, size=int(wm.sum())).astype(np.float32)
    vol[v_left | v_right] = 26.0

    if lesion_radii_mm is not None:
        rx, ry, rz = lesion_radii_mm
        cx, cy, cz = lesion_center
        ellip = ((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2 + ((zz - cz) / rz) ** 2
        core = ellip <= 1.0
        vol[core] = 236.0 + rng.normal(0, 5.0, size=int(core.sum())).astype(np.float32)

    vol = np.clip(vol, 0.0, 255.0)
    affine = np.diag([1.0, 1.0, 1.0, 1.0])
    img = nib.Nifti1Image(vol, affine)
    nib.save(img, str(out_path))
    return out_path


def ensure_demo_user(db: Session) -> Optional[User]:
    if not ENABLE_DEMO_MODE:
        return None
    user = db.query(User).filter(User.email == DEMO_ENV_EMAIL).first()
    if user:
        return user
    user = User(
        email=DEMO_ENV_EMAIL,
        full_name=DEMO_ENV_NAME,
        role="radiologist",
        medical_designation="Radiologist / Medical Professional (DEMO)",
        organization=DEMO_ENV_ORG,
        department="Neuro-Radiology (DEMO)",
        license_id="NS-DEMO-LIC",
        password_hash=hash_password(DEMO_ENV_PASSWORD),
        is_active=True,
        is_demo=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


# Exactly 12 synthetic demo patients
DEMO_PATIENTS_SPEC = [
    ("NS-DEMO-001", "Aarav Sharma", date(1981, 4, 14), "Male", "follow_up", "Synthetic demo case — hyperintense right frontal phantom"),
    ("NS-DEMO-002", "Ananya Rao", date(1988, 9, 2), "Female", "active", "Synthetic demo case — left parietal phantom"),
    ("NS-DEMO-003", "Rohan Mehta", date(1974, 2, 19), "Male", "under_review", "Synthetic demo case — FLAIR screening phantom"),
    ("NS-DEMO-004", "Diya Nair", date(1985, 6, 27), "Female", "active", "Synthetic demo case — temporal phantom"),
    ("NS-DEMO-005", "Kabir Verma", date(1977, 11, 8), "Male", "follow_up", "Synthetic demo case — occipital phantom"),
    ("NS-DEMO-006", "Meera Kulkarni", date(1990, 1, 23), "Female", "active", "Synthetic demo case — screening follow-up"),
    ("NS-DEMO-007", "Vikram Desai", date(1969, 7, 11), "Male", "under_review", "Synthetic demo case — frontal baseline"),
    ("NS-DEMO-008", "Ishita Banerjee", date(1993, 3, 30), "Female", "discharged", "Synthetic demo case — normal phantom baseline"),
    ("NS-DEMO-009", "Siddharth Joshi", date(1972, 12, 5), "Male", "follow_up", "Synthetic demo case — longitudinal review"),
    ("NS-DEMO-010", "Neha Iyer", date(1984, 8, 17), "Female", "active", "Synthetic demo case — contrast T1 phantom"),
    ("NS-DEMO-011", "Arjun Malhotra", date(1979, 5, 22), "Male", "active", "Synthetic demo case — multi-visit review"),
    ("NS-DEMO-012", "Tara Sengupta", date(1991, 10, 9), "Female", "discharged", "Synthetic demo case — screening clearance"),
]

# Exactly 28 synthetic demo scans: 20 WITH segmented lesion phantom + 8 WITHOUT (normal screening)
DEMO_SCANS_SPEC = [
    # Aarav Sharma (NS-DEMO-001) — 2 scans tuned so real voxel math yields ~2.8 cm³ & ~3.2 cm³
    ("NS-DEMO-001", date(2026, 10, 12), "T1-weighted MRI", (9.6, 7.8, 7.0), (82.0, 48.0, 16.0), "reviewed"),
    ("NS-DEMO-001", date(2026, 12, 12), "T1-weighted MRI", (10.5, 8.2, 7.3), (82.0, 48.0, 16.0), "reviewed"),
    # Ananya Rao (NS-DEMO-002) — 3 scans
    ("NS-DEMO-002", date(2026, 9, 14), "T2-weighted MRI", (8.2, 7.0, 6.2), (46.0, 50.0, 16.0), "reviewed"),
    ("NS-DEMO-002", date(2026, 11, 10), "T2-weighted MRI", (8.8, 7.4, 6.5), (46.0, 50.0, 16.0), "reviewed"),
    ("NS-DEMO-002", date(2026, 12, 15), "T2-weighted MRI", (9.1, 7.6, 6.8), (46.0, 50.0, 16.0), "reviewed"),
    # Rohan Mehta (NS-DEMO-003) — 2 scans (awaiting review)
    ("NS-DEMO-003", date(2026, 10, 20), "FLAIR MRI", None, (64.0, 64.0, 16.0), "reviewed"),
    ("NS-DEMO-003", date(2026, 12, 18), "FLAIR MRI", (7.8, 6.6, 5.8), (78.0, 74.0, 16.0), "pending_review"),
    # Diya Nair (NS-DEMO-004) — 3 scans
    ("NS-DEMO-004", date(2026, 8, 19), "T1-weighted MRI", (7.4, 6.2, 5.6), (48.0, 72.0, 15.0), "reviewed"),
    ("NS-DEMO-004", date(2026, 10, 25), "T1-weighted MRI", (7.8, 6.5, 5.8), (48.0, 72.0, 15.0), "reviewed"),
    ("NS-DEMO-004", date(2026, 12, 20), "T1-weighted MRI", (8.1, 6.8, 6.0), (48.0, 72.0, 15.0), "reviewed"),
    # Kabir Verma (NS-DEMO-005) — 3 scans
    ("NS-DEMO-005", date(2026, 9, 2), "T2-weighted MRI", (9.2, 7.2, 6.4), (84.0, 70.0, 16.0), "reviewed"),
    ("NS-DEMO-005", date(2026, 11, 1), "T2-weighted MRI", (8.8, 6.9, 6.1), (84.0, 70.0, 16.0), "reviewed"),
    ("NS-DEMO-005", date(2026, 12, 22), "T2-weighted MRI", (8.4, 6.6, 5.8), (84.0, 70.0, 16.0), "reviewed"),
    # Additional 7 demo patients (total 28 scans, 20 with lesion phantom & 8 screening normal)
    ("NS-DEMO-006", date(2026, 10, 5), "FLAIR MRI", (6.8, 5.8, 5.2), (80.0, 46.0, 15.0), "reviewed"),
    ("NS-DEMO-006", date(2026, 12, 6), "FLAIR MRI", (7.1, 6.0, 5.4), (80.0, 46.0, 15.0), "pending_review"),
    ("NS-DEMO-007", date(2026, 11, 12), "T1-weighted MRI", (7.5, 6.4, 5.7), (48.0, 44.0, 16.0), "reviewed"),
    ("NS-DEMO-007", date(2026, 12, 19), "T1-weighted MRI", None, (64.0, 64.0, 16.0), "pending_review"),
    ("NS-DEMO-008", date(2026, 11, 18), "T2-weighted MRI", None, (64.0, 64.0, 16.0), "reviewed"),
    ("NS-DEMO-008", date(2026, 12, 10), "T2-weighted MRI", None, (64.0, 64.0, 16.0), "reviewed"),
    ("NS-DEMO-009", date(2026, 9, 28), "T1-weighted Contrast (T1c)", (8.0, 6.8, 6.0), (82.0, 58.0, 16.0), "reviewed"),
    ("NS-DEMO-009", date(2026, 12, 11), "T1-weighted Contrast (T1c)", (8.3, 7.0, 6.2), (82.0, 58.0, 16.0), "flagged"),
    ("NS-DEMO-010", date(2026, 10, 14), "T1-weighted MRI", (6.9, 5.9, 5.2), (46.0, 66.0, 15.0), "reviewed"),
    ("NS-DEMO-010", date(2026, 12, 14), "T1-weighted MRI", (7.2, 6.2, 5.4), (46.0, 66.0, 15.0), "reviewed"),
    ("NS-DEMO-011", date(2026, 10, 29), "FLAIR MRI", (7.6, 6.5, 5.8), (80.0, 56.0, 16.0), "reviewed"),
    ("NS-DEMO-011", date(2026, 12, 21), "FLAIR MRI", None, (64.0, 64.0, 16.0), "pending_review"),
    ("NS-DEMO-012", date(2026, 11, 25), "T2-weighted MRI", None, (64.0, 64.0, 16.0), "reviewed"),
    ("NS-DEMO-012", date(2026, 12, 16), "T2-weighted MRI", None, (64.0, 64.0, 16.0), "reviewed"),
    ("NS-DEMO-012", date(2026, 12, 23), "T1-weighted MRI", None, (64.0, 64.0, 16.0), "pending_review"),
]

# Verify counts statically: 20 lesions + 8 normals = 28 scans
# Exactly 9 saved comparisons
DEMO_COMPARISONS_CODES = [
    ("NS-DEMO-001", 0, 1, "Synthetic phantom demo comparison: baseline vs follow-up scan."),
    ("NS-DEMO-002", 0, 2, "Synthetic phantom demo comparison across 3 months."),
    ("NS-DEMO-002", 1, 2, "Synthetic phantom demo interval check."),
    ("NS-DEMO-004", 0, 2, "Synthetic phantom demo comparison: baseline vs latest."),
    ("NS-DEMO-005", 0, 2, "Synthetic phantom demo longitudinal comparison."),
    ("NS-DEMO-005", 1, 2, "Synthetic phantom demo follow-up comparison."),
    ("NS-DEMO-006", 0, 1, "Synthetic phantom demo comparison."),
    ("NS-DEMO-009", 0, 1, "Synthetic phantom demo comparison (flagged for review)."),
    ("NS-DEMO-010", 0, 1, "Synthetic phantom demo comparison."),
]


def seed_demo_dataset(db: Session, force_reset: bool = False) -> dict:
    """Seed isolated synthetic demo data (12 patients, 28 scans, 20 segmented, 9 comparisons, 15 PDF reports)."""
    if not ENABLE_DEMO_MODE:
        return {"enabled": False}

    demo_user = ensure_demo_user(db)
    if demo_user is None:
        return {"enabled": False}

    if force_reset:
        # Delete ONLY demo records and demo storage folder (NEVER touches production!)
        db.query(ClinicalReport).filter(ClinicalReport.is_demo.is_(True)).delete()
        db.query(ScanComparison).filter(ScanComparison.is_demo.is_(True)).delete()
        db.query(MriScan).filter(MriScan.is_demo.is_(True)).delete()
        db.query(Patient).filter(Patient.is_demo.is_(True)).delete()
        db.commit()
        demo_dir = (STORAGE_DIR / "demo").resolve()
        if demo_dir.exists():
            shutil.rmtree(demo_dir, ignore_errors=True)

    existing_patients = db.query(Patient).filter(Patient.is_demo.is_(True)).count()
    if existing_patients >= 12 and not force_reset:
        return {"seeded": False, "patients": existing_patients}

    logger.info("Seeding isolated synthetic NeuroScan AI DEMO dataset...")

    patient_map: dict[str, Patient] = {}
    for code, name, dob, sex, status_val, notes in DEMO_PATIENTS_SPEC:
        p = db.query(Patient).filter(Patient.patient_code == code).first()
        if not p:
            p = Patient(
                patient_code=code,
                full_name=name,
                date_of_birth=dob,
                sex=sex,
                contact_info="SYNTHETIC DEMO RECORD",
                primary_diagnosis=notes,
                status=status_val,
                clinical_notes="DEMO DATA — Synthetic patient record created solely for hackathon demonstration. Not a real patient.",
                created_by_id=demo_user.id,
                is_demo=True,
            )
            db.add(p)
            db.flush()
        patient_map[code] = p
    db.commit()

    scans_by_code: dict[str, list[MriScan]] = {code: [] for code, *_ in DEMO_PATIENTS_SPEC}
    all_demo_scans: list[MriScan] = []

    for idx, (code, sdate, modality, radii, center, review_status) in enumerate(DEMO_SCANS_SPEC, start=1):
        patient = patient_map[code]
        folder_rel = f"demo/{code}/scan_{idx:02d}"
        raw_rel = f"{folder_rel}/phantom_{code}_{sdate.isoformat()}.nii.gz"
        raw_abs = STORAGE_DIR / raw_rel
        _write_synthetic_brain_nifti(raw_abs, lesion_radii_mm=radii, lesion_center=center, seed=100 + idx)

        out = run_full_analysis(
            raw_file_path=raw_abs,
            original_filename=raw_abs.name,
            scan_folder_rel=folder_rel,
        )
        seg = out.seg
        scan = MriScan(
            patient_id=patient.id,
            uploaded_by_id=demo_user.id,
            original_filename=raw_abs.name,
            file_format=out.file_format,
            modality=modality,
            scan_date=sdate,
            notes="DEMO RESULT – SYNTHETIC 3D PHANTOM MRI. NOT A CLINICAL DIAGNOSIS.",
            raw_file_path=raw_rel,
            original_image_path=out.original_rel_path,
            overlay_image_path=out.overlay_rel_path,
            mask_image_path=out.mask_rel_path,
            contour_image_path=out.contour_rel_path,
            gradcam_image_path=out.gradcam_rel_path,
            slice_count=out.slice_count,
            analyzed_slice_index=out.analyzed_slice_index,
            analysis_mode="prototype_heuristic",
            mri_verification_status=out.mri_verification_status,
            mri_verification_confidence=out.mri_verification_confidence,
            predicted_class=None,
            prediction_confidence=None,
            class_probabilities=None,
            candidate_region_count=seg.candidate_region_count,
            segmented_area_px=seg.segmented_area_px,
            segmented_voxels=seg.segmented_voxels,
            bbox_px=seg.bbox_px,
            centroid_px=seg.centroid_px,
            regions_json=seg.regions,
            calibration_available=seg.calibration_available,
            calibration_source=seg.calibration_source,
            spacing_x_mm=seg.spacing_x_mm,
            spacing_y_mm=seg.spacing_y_mm,
            spacing_z_mm=seg.spacing_z_mm,
            length_mm=seg.length_mm,
            width_mm=seg.width_mm,
            height_mm=seg.height_mm,
            area_mm2=seg.area_mm2,
            volume_cm3=seg.volume_cm3,
            measurement_warning=(
                "DEMO DATA — Synthetic 3D NIfTI phantom with 1×1×1 mm spacing. "
                "Measurements are computed directly from the phantom mask voxels."
            ),
            dicom_metadata=out.dicom_metadata,
            review_status=review_status,
            clinician_notes=(
                "Synthetic demonstration scan reviewed by Dr. Demo User. Not for clinical use."
                if review_status == "reviewed"
                else None
            ),
            reviewed_by_name=demo_user.full_name if review_status == "reviewed" else None,
            reviewed_at=datetime.now(timezone.utc) if review_status == "reviewed" else None,
            is_demo=True,
        )
        db.add(scan)
        db.flush()
        scans_by_code[code].append(scan)
        all_demo_scans.append(scan)
    db.commit()

    # Seed 9 saved comparisons
    created_comparisons: list[ScanComparison] = []
    for code, i_base, i_curr, note in DEMO_COMPARISONS_CODES:
        slist = scans_by_code[code]
        base_s = slist[i_base]
        curr_s = slist[i_curr]
        days = (curr_s.scan_date - base_s.scan_date).days

        def _d(a, b):
            if a is None or b is None:
                return None
            diff = round(float(b) - float(a), 3)
            pct = round((diff / float(a)) * 100.0, 2) if a != 0 else None
            return {"absolute": diff, "percent": pct}

        comp = ScanComparison(
            patient_id=base_s.patient_id,
            baseline_scan_id=base_s.id,
            current_scan_id=curr_s.id,
            created_by_id=demo_user.id,
            days_between=days,
            deltas_json={
                "area_px": _d(base_s.segmented_area_px, curr_s.segmented_area_px),
                "area_mm2": _d(base_s.area_mm2, curr_s.area_mm2),
                "length_mm": _d(base_s.length_mm, curr_s.length_mm),
                "width_mm": _d(base_s.width_mm, curr_s.width_mm),
                "height_mm": _d(base_s.height_mm, curr_s.height_mm),
                "volume_cm3": _d(base_s.volume_cm3, curr_s.volume_cm3),
            },
            summary_notes=note,
            is_demo=True,
        )
        db.add(comp)
        db.flush()
        created_comparisons.append(comp)
    db.commit()

    # Seed 15 real downloadable PDF reports
    comp_by_curr_scan = {c.current_scan_id: c for c in created_comparisons}
    report_targets = [s for s in all_demo_scans if s.candidate_region_count > 0][:15]
    for r_idx, scan in enumerate(report_targets, start=1):
        patient = db.query(Patient).filter(Patient.id == scan.patient_id).first()
        r_code = f"NS-RPT-DEMO-{r_idx:03d}"
        pdf_rel = f"demo/reports/{r_code}.pdf"
        comp = comp_by_curr_scan.get(scan.id)
        generate_clinical_pdf(
            output_rel_path=pdf_rel,
            report_code=r_code,
            patient=patient,
            scan=scan,
            reviewer=demo_user,
            comparison=comp,
        )
        db.add(
            ClinicalReport(
                report_code=r_code,
                patient_id=patient.id,
                scan_id=scan.id,
                comparison_id=comp.id if comp else None,
                generated_by_id=demo_user.id,
                title=f"Demo MRI Analysis Report — {patient.full_name} ({scan.scan_date})",
                pdf_path=pdf_rel,
                is_demo=True,
            )
        )
    db.commit()

    logger.info(
        "Demo dataset ready: 12 patients, %d scans, %d segmented, %d comparisons, %d PDF reports.",
        len(all_demo_scans),
        sum(1 for s in all_demo_scans if s.candidate_region_count > 0),
        len(created_comparisons),
        len(report_targets),
    )
    return {
        "seeded": True,
        "patients": len(patient_map),
        "scans": len(all_demo_scans),
        "segmented": sum(1 for s in all_demo_scans if s.candidate_region_count > 0),
        "comparisons": len(created_comparisons),
        "reports": len(report_targets),
    }
