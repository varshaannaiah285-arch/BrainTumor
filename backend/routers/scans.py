from __future__ import annotations

import shutil
import uuid
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any, Optional

from fastapi import (
    APIRouter,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    UploadFile,
    status,
)
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session, joinedload

from backend.config import ALLOWED_EXTENSIONS, MAX_UPLOAD_BYTES, STORAGE_DIR
from backend.database import get_db
from backend.ml.analyzer import run_full_analysis
from backend.models import MriScan, Patient, ScanComparison, User
from backend.routers.dashboard import _patient_to_out, _scan_to_summary
from backend.schemas import (
    SaveComparisonRequest,
    SavedComparisonOut,
    ScanCompareOut,
    ScanDetailOut,
    ScanReviewUpdate,
    ScanSummaryOut,
)
from backend.security import get_current_user, log_audit, resolve_storage_path
from backend.storage import upload_bytes_optional_s3

router = APIRouter(prefix="/api/scans", tags=["scans"])


def _safe_ext(filename: str) -> str:
    lower = (filename or "").lower()
    if lower.endswith(".nii.gz"):
        return ".nii.gz"
    return Path(lower).suffix


def _scan_to_detail(scan: MriScan) -> ScanDetailOut:
    base = _scan_to_summary(scan).model_dump()
    return ScanDetailOut(
        **base,
        notes=scan.notes,
        slice_count=scan.slice_count,
        analyzed_slice_index=scan.analyzed_slice_index,
        class_probabilities=scan.class_probabilities,
        bbox_px=scan.bbox_px,
        centroid_px=scan.centroid_px,
        regions_json=scan.regions_json,
        spacing_x_mm=scan.spacing_x_mm,
        spacing_y_mm=scan.spacing_y_mm,
        spacing_z_mm=scan.spacing_z_mm,
        measurement_warning=scan.measurement_warning,
        dicom_metadata=scan.dicom_metadata,
        clinician_notes=scan.clinician_notes,
        reviewed_by_name=scan.reviewed_by_name,
        reviewed_at=scan.reviewed_at,
        has_gradcam=bool(scan.gradcam_image_path),
        has_overlay=bool(scan.overlay_image_path),
        has_mask=bool(scan.mask_image_path),
        has_contour=bool(scan.contour_image_path),
        uploaded_by_name=scan.uploaded_by.full_name if scan.uploaded_by else None,
    )


@router.get("", response_model=list[ScanSummaryOut])
def list_scans(
    patient_id: Optional[int] = Query(default=None),
    review_status: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = (
        db.query(MriScan)
        .options(joinedload(MriScan.patient))
        .filter(MriScan.is_demo.is_(bool(current_user.is_demo)))
    )
    if patient_id is not None:
        query = query.filter(MriScan.patient_id == patient_id)
    if review_status and review_status != "all":
        query = query.filter(MriScan.review_status == review_status)
    rows = query.order_by(MriScan.scan_date.desc(), MriScan.created_at.desc()).all()
    return [_scan_to_summary(s) for s in rows]


@router.post("/analyze", response_model=ScanDetailOut, status_code=status.HTTP_201_CREATED)
async def upload_and_analyze(
    patient_id: int = Form(...),
    scan_date: date = Form(...),
    modality: str = Form("MRI (Unspecified)"),
    notes: Optional[str] = Form(default=None),
    slice_index: Optional[int] = Form(default=None),
    manual_spacing_x_mm: Optional[float] = Form(default=None),
    manual_spacing_y_mm: Optional[float] = Form(default=None),
    manual_spacing_z_mm: Optional[float] = Form(default=None),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    patient = db.query(Patient).filter(Patient.id == patient_id).first()
    if not patient or patient.is_demo != bool(current_user.is_demo):
        raise HTTPException(status_code=404, detail="Selected patient record not found.")

    original_name = Path(file.filename or "upload.png").name
    ext = _safe_ext(original_name)
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file format '{ext}'. Allowed: {', '.join(sorted(ALLOWED_EXTENSIONS))}",
        )

    # Validate manual spacing if partially provided
    if (manual_spacing_x_mm is not None) ^ (manual_spacing_y_mm is not None):
        raise HTTPException(
            status_code=400,
            detail="Provide both X and Y manual pixel spacing (mm), or leave both blank.",
        )
    for val in (manual_spacing_x_mm, manual_spacing_y_mm, manual_spacing_z_mm):
        if val is not None and (val <= 0 or val > 50):
            raise HTTPException(
                status_code=400,
                detail="Manual spacing values must be positive numbers between 0 and 50 mm.",
            )

    content = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(content) == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Uploaded file exceeds the maximum allowed size.")

    token_dir = uuid.uuid4().hex
    folder_rel = f"patient_{patient.id}/scan_{token_dir}"
    folder_abs = STORAGE_DIR / folder_rel
    folder_abs.mkdir(parents=True, exist_ok=True)
    raw_rel = f"{folder_rel}/raw{ext}"
    raw_abs = STORAGE_DIR / raw_rel
    raw_abs.write_bytes(content)
    upload_bytes_optional_s3(raw_rel, content, file.content_type or "application/octet-stream")

    try:
        output = run_full_analysis(
            raw_file_path=raw_abs,
            original_filename=original_name,
            scan_folder_rel=folder_rel,
            slice_index=slice_index,
            manual_spacing_x_mm=manual_spacing_x_mm,
            manual_spacing_y_mm=manual_spacing_y_mm,
            manual_spacing_z_mm=manual_spacing_z_mm,
        )
    except Exception as exc:
        shutil.rmtree(folder_abs, ignore_errors=True)
        raise HTTPException(
            status_code=400,
            detail=f"Failed to read or analyse MRI file: {exc}",
        ) from exc

    seg = output.seg
    scan = MriScan(
        patient_id=patient.id,
        uploaded_by_id=current_user.id,
        original_filename=original_name[:255],
        file_format=output.file_format,
        modality=(modality or "MRI (Unspecified)").strip()[:64],
        scan_date=scan_date,
        notes=(notes or "").strip() or None,
        raw_file_path=raw_rel,
        original_image_path=output.original_rel_path,
        overlay_image_path=output.overlay_rel_path,
        mask_image_path=output.mask_rel_path,
        contour_image_path=output.contour_rel_path,
        gradcam_image_path=output.gradcam_rel_path,
        slice_count=output.slice_count,
        analyzed_slice_index=output.analyzed_slice_index,
        analysis_mode=output.analysis_mode,
        mri_verification_status=output.mri_verification_status,
        mri_verification_confidence=output.mri_verification_confidence,
        predicted_class=output.predicted_class,
        prediction_confidence=output.prediction_confidence,
        class_probabilities=output.class_probabilities,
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
        measurement_warning=seg.measurement_warning,
        dicom_metadata=output.dicom_metadata,
        review_status="pending_review",
        is_demo=bool(current_user.is_demo),
    )
    patient.updated_at = datetime.now(timezone.utc)
    db.add(scan)
    db.commit()
    db.refresh(scan)

    log_audit(
        db,
        current_user,
        "SCAN_ANALYZE",
        "scan",
        str(scan.id),
        f"patient={patient.patient_code};mode={scan.analysis_mode};regions={scan.candidate_region_count}",
    )

    loaded = (
        db.query(MriScan)
        .options(joinedload(MriScan.patient), joinedload(MriScan.uploaded_by))
        .filter(MriScan.id == scan.id)
        .first()
    )
    return _scan_to_detail(loaded)


@router.get("/compare", response_model=ScanCompareOut)
def compare_scans(
    baseline_id: int = Query(...),
    current_id: int = Query(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if baseline_id == current_id:
        raise HTTPException(status_code=400, detail="Please select two distinct scans to compare.")

    baseline = (
        db.query(MriScan)
        .options(joinedload(MriScan.patient).joinedload(Patient.scans), joinedload(MriScan.uploaded_by))
        .filter(MriScan.id == baseline_id)
        .first()
    )
    current = (
        db.query(MriScan)
        .options(joinedload(MriScan.patient), joinedload(MriScan.uploaded_by))
        .filter(MriScan.id == current_id)
        .first()
    )
    if not baseline or not current:
        raise HTTPException(status_code=404, detail="One or both scans could not be found.")
    if baseline.is_demo != bool(current_user.is_demo) or current.is_demo != bool(current_user.is_demo):
        raise HTTPException(status_code=404, detail="One or both scans could not be found.")
    if baseline.patient_id != current.patient_id:
        raise HTTPException(
            status_code=400,
            detail="Scans must belong to the same patient for longitudinal comparison.",
        )

    days_between = (current.scan_date - baseline.scan_date).days

    def _delta(old_val: Optional[float], new_val: Optional[float]) -> dict[str, Any]:
        if old_val is None or new_val is None:
            return {"available": False, "absolute": None, "percent": None}
        diff = round(float(new_val) - float(old_val), 3)
        pct = round((diff / float(old_val)) * 100.0, 2) if old_val != 0 else None
        return {"available": True, "absolute": diff, "percent": pct}

    deltas = {
        "area_px": _delta(baseline.segmented_area_px, current.segmented_area_px),
        "area_mm2": _delta(baseline.area_mm2, current.area_mm2),
        "length_mm": _delta(baseline.length_mm, current.length_mm),
        "width_mm": _delta(baseline.width_mm, current.width_mm),
        "height_mm": _delta(baseline.height_mm, current.height_mm),
        "volume_cm3": _delta(baseline.volume_cm3, current.volume_cm3),
        "region_count": _delta(baseline.candidate_region_count, current.candidate_region_count),
    }

    notes: list[str] = []
    if not (baseline.calibration_available and current.calibration_available):
        notes.append(
            "One or both scans lack spatial calibration metadata; compare calibrated metrics cautiously and rely on visual review."
        )
    if baseline.analysis_mode != current.analysis_mode:
        notes.append(
            "The selected scans were processed under different analysis modes (Model-Backed vs Prototype Heuristic)."
        )
    if baseline.modality != current.modality:
        notes.append(
            f"Modalities differ ({baseline.modality} vs {current.modality}); intensity-based regions are not directly equivalent."
        )
    if days_between < 0:
        notes.append(
            "Note: The selected 'current' scan has an earlier date than the 'baseline' scan."
        )

    patient_scans_sorted = sorted(baseline.patient.scans, key=lambda s: (s.scan_date, s.created_at))
    log_audit(
        db,
        current_user,
        "SCAN_COMPARE",
        "patient",
        str(baseline.patient_id),
        f"baseline={baseline_id};current={current_id}",
    )

    return ScanCompareOut(
        patient=_patient_to_out(baseline.patient),
        baseline_scan=_scan_to_detail(baseline),
        current_scan=_scan_to_detail(current),
        days_between=days_between,
        comparison_notes=notes,
        deltas=deltas,
        timeline=[_scan_to_summary(s) for s in patient_scans_sorted],
    )


@router.get("/{scan_id}", response_model=ScanDetailOut)
def get_scan(
    scan_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    scan = (
        db.query(MriScan)
        .options(joinedload(MriScan.patient), joinedload(MriScan.uploaded_by))
        .filter(MriScan.id == scan_id)
        .first()
    )
    if not scan or scan.is_demo != bool(current_user.is_demo):
        raise HTTPException(status_code=404, detail="Scan not found.")
    log_audit(db, current_user, "SCAN_VIEW", "scan", str(scan.id), None)
    return _scan_to_detail(scan)


@router.patch("/{scan_id}/review", response_model=ScanDetailOut)
def update_scan_review(
    scan_id: int,
    payload: ScanReviewUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    scan = (
        db.query(MriScan)
        .options(joinedload(MriScan.patient), joinedload(MriScan.uploaded_by))
        .filter(MriScan.id == scan_id)
        .first()
    )
    if not scan or scan.is_demo != bool(current_user.is_demo):
        raise HTTPException(status_code=404, detail="Scan not found.")

    scan.review_status = payload.review_status
    if payload.clinician_notes is not None:
        scan.clinician_notes = payload.clinician_notes.strip() or None
    scan.reviewed_by_name = current_user.full_name
    scan.reviewed_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(scan)

    log_audit(
        db,
        current_user,
        "SCAN_REVIEW_UPDATE",
        "scan",
        str(scan.id),
        f"status={scan.review_status}",
    )
    return _scan_to_detail(scan)


@router.delete("/{scan_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_scan(
    scan_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    scan = db.query(MriScan).filter(MriScan.id == scan_id).first()
    if not scan or scan.is_demo != bool(current_user.is_demo):
        raise HTTPException(status_code=404, detail="Scan not found.")

    folder_abs = resolve_storage_path(str(Path(scan.raw_file_path).parent))
    if folder_abs.exists():
        shutil.rmtree(folder_abs, ignore_errors=True)

    db.delete(scan)
    db.commit()
    log_audit(db, current_user, "SCAN_DELETE", "scan", str(scan_id), None)


@router.get("/{scan_id}/asset/{kind}")
def get_scan_asset(
    scan_id: int,
    kind: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Serve scan visualizations strictly behind JWT authentication."""
    scan = db.query(MriScan).filter(MriScan.id == scan_id).first()
    if not scan or scan.is_demo != bool(current_user.is_demo):
        raise HTTPException(status_code=404, detail="Scan not found.")

    mapping = {
        "original": scan.original_image_path,
        "overlay": scan.overlay_image_path,
        "contour": scan.contour_image_path,
        "mask": scan.mask_image_path,
        "gradcam": scan.gradcam_image_path,
    }
    rel_path = mapping.get(kind)
    if not rel_path:
        raise HTTPException(status_code=404, detail=f"Asset '{kind}' is not available for this scan.")

    abs_path = resolve_storage_path(rel_path)
    if not abs_path.is_file():
        raise HTTPException(status_code=404, detail="Stored image asset not found.")

    return FileResponse(
        path=str(abs_path),
        media_type="image/png",
        headers={"Cache-Control": "private, max-age=300"},
    )


def _comparison_to_out(c: ScanComparison) -> SavedComparisonOut:
    return SavedComparisonOut(
        id=c.id,
        patient_id=c.patient_id,
        patient_name=c.patient.full_name if c.patient else None,
        patient_code=c.patient.patient_code if c.patient else None,
        baseline_scan_id=c.baseline_scan_id,
        baseline_date=c.baseline_scan.scan_date if c.baseline_scan else None,
        current_scan_id=c.current_scan_id,
        current_date=c.current_scan.scan_date if c.current_scan else None,
        days_between=c.days_between,
        deltas_json=c.deltas_json,
        summary_notes=c.summary_notes,
        created_by_name=c.created_by.full_name if c.created_by else None,
        created_at=c.created_at,
    )


@router.post("/compare/save", response_model=SavedComparisonOut, status_code=status.HTTP_201_CREATED)
def save_comparison(
    payload: SaveComparisonRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    baseline = db.query(MriScan).filter(MriScan.id == payload.baseline_scan_id).first()
    current = db.query(MriScan).filter(MriScan.id == payload.current_scan_id).first()
    if not baseline or not current:
        raise HTTPException(status_code=404, detail="One or both scans not found.")
    if baseline.patient_id != current.patient_id:
        raise HTTPException(status_code=400, detail="Scans must belong to the same patient.")

    days = (current.scan_date - baseline.scan_date).days

    def _d(a: Optional[float], b: Optional[float]):
        if a is None or b is None:
            return None
        diff = round(float(b) - float(a), 3)
        pct = round((diff / float(a)) * 100.0, 2) if a != 0 else None
        return {"absolute": diff, "percent": pct}

    deltas = {
        "area_px": _d(baseline.segmented_area_px, current.segmented_area_px),
        "area_mm2": _d(baseline.area_mm2, current.area_mm2),
        "length_mm": _d(baseline.length_mm, current.length_mm),
        "width_mm": _d(baseline.width_mm, current.width_mm),
        "height_mm": _d(baseline.height_mm, current.height_mm),
        "volume_cm3": _d(baseline.volume_cm3, current.volume_cm3),
    }
    record = ScanComparison(
        patient_id=baseline.patient_id,
        baseline_scan_id=baseline.id,
        current_scan_id=current.id,
        created_by_id=current_user.id,
        days_between=days,
        deltas_json=deltas,
        summary_notes=(payload.summary_notes or "").strip() or None,
        is_demo=bool(current_user.is_demo),
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    log_audit(db, current_user, "COMPARISON_SAVE", "comparison", str(record.id), f"patient_id={baseline.patient_id}")
    loaded = (
        db.query(ScanComparison)
        .options(
            joinedload(ScanComparison.patient),
            joinedload(ScanComparison.baseline_scan),
            joinedload(ScanComparison.current_scan),
            joinedload(ScanComparison.created_by),
        )
        .filter(ScanComparison.id == record.id)
        .first()
    )
    return _comparison_to_out(loaded)


@router.get("/comparisons/list", response_model=list[SavedComparisonOut])
def list_saved_comparisons(
    patient_id: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = (
        db.query(ScanComparison)
        .options(
            joinedload(ScanComparison.patient),
            joinedload(ScanComparison.baseline_scan),
            joinedload(ScanComparison.current_scan),
            joinedload(ScanComparison.created_by),
        )
        .filter(ScanComparison.is_demo.is_(bool(current_user.is_demo)))
    )
    if patient_id is not None:
        q = q.filter(ScanComparison.patient_id == patient_id)
    rows = q.order_by(ScanComparison.created_at.desc()).limit(100).all()
    return [_comparison_to_out(r) for r in rows]


@router.get("/{scan_id}/geometry3d")
def get_scan_geometry3d(
    scan_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return real 3D point coordinates extracted from the scan's actual segmentation mask/volume."""
    import numpy as np
    from PIL import Image
    from backend.ml.mri_io import load_mri_file
    from backend.ml.segmenter import _segment_slice_mask

    scan = db.query(MriScan).filter(MriScan.id == scan_id).first()
    if not scan or scan.is_demo != bool(current_user.is_demo):
        raise HTTPException(status_code=404, detail="Scan not found.")

    sx = float(scan.spacing_x_mm or 1.0)
    sy = float(scan.spacing_y_mm or 1.0)
    sz = float(scan.spacing_z_mm or 1.0)
    points: list[list[float]] = []
    brain_points: list[list[float]] = []
    is_3d_volume = False

    # Try full 3D extraction for NIfTI / multi-frame volumes
    if scan.file_format == "nifti" and scan.slice_count > 1:
        raw_abs = resolve_storage_path(scan.raw_file_path)
        if raw_abs.is_file():
            mri = load_mri_file(raw_abs, scan.original_filename)
            if mri.volume_3d is not None:
                is_3d_volume = True
                h, w, d = mri.volume_3d.shape
                step_z = max(1, d // 28)
                for z in range(0, d, step_z):
                    sl = np.clip(mri.volume_3d[:, :, z] * 255.0, 0, 255).astype(np.uint8)
                    mask, brain_mask, _ = _segment_slice_mask(sl)
                    ys, xs = np.where(mask > 0)
                    if ys.size > 0:
                        stride = max(1, ys.size // 120)
                        for y, x in zip(ys[::stride], xs[::stride]):
                            points.append([
                                round((float(x) - w / 2.0) * sx, 2),
                                round((float(z) - d / 2.0) * sz, 2),
                                round((float(y) - h / 2.0) * sy, 2),
                            ])
                    bys, bxs = np.where(brain_mask > 0)
                    if bys.size > 0:
                        bstride = max(1, bys.size // 45)
                        for y, x in zip(bys[::bstride], bxs[::bstride]):
                            brain_points.append([
                                round((float(x) - w / 2.0) * sx, 2),
                                round((float(z) - d / 2.0) * sz, 2),
                                round((float(y) - h / 2.0) * sy, 2),
                            ])

    # Fallback: sample from saved 2D mask (clearly marked 2D planar geometry)
    if not is_3d_volume and scan.mask_image_path:
        mask_abs = resolve_storage_path(scan.mask_image_path)
        orig_abs = resolve_storage_path(scan.original_image_path)
        if mask_abs.is_file():
            m_arr = np.array(Image.open(mask_abs).convert("L"))
            h, w = m_arr.shape
            ys, xs = np.where(m_arr > 10)
            if ys.size > 0:
                stride = max(1, ys.size // 1800)
                for y, x in zip(ys[::stride], xs[::stride]):
                    points.append([
                        round((float(x) - w / 2.0) * (sx if scan.calibration_available else 0.5), 2),
                        0.0,
                        round((float(y) - h / 2.0) * (sy if scan.calibration_available else 0.5), 2),
                    ])
        if orig_abs.is_file():
            o_arr = np.array(Image.open(orig_abs).convert("L"))
            h, w = o_arr.shape
            bys, bxs = np.where(o_arr > 28)
            if bys.size > 0:
                bstride = max(1, bys.size // 1200)
                for y, x in zip(bys[::bstride], bxs[::bstride]):
                    brain_points.append([
                        round((float(x) - w / 2.0) * (sx if scan.calibration_available else 0.5), 2),
                        0.0,
                        round((float(y) - h / 2.0) * (sy if scan.calibration_available else 0.5), 2),
                    ])

    return {
        "scan_id": scan.id,
        "is_3d_volume": is_3d_volume,
        "calibration_available": scan.calibration_available,
        "unit": "mm" if scan.calibration_available else "relative-px",
        "tumour_points": points[:4500],
        "brain_points": brain_points[:2500],
        "dimensions_mm": {
            "length": scan.length_mm,
            "width": scan.width_mm,
            "height": scan.height_mm,
            "volume_cm3": scan.volume_cm3,
        },
        "note": (
            "3D voxel cloud extracted from segmented NIfTI slices."
            if is_3d_volume
            else "Planar mask point cloud extracted from the analysed 2D slice (no 3D volume uploaded)."
        ),
    }


@router.get("/{scan_id}/slice/{slice_index}")
def get_scan_slice(
    scan_id: int,
    slice_index: int,
    overlay: bool = Query(default=True),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Render any slice from a stored 3D NIfTI MRI with optional live segmentation overlay."""
    import io
    import numpy as np
    from fastapi.responses import Response
    from backend.ml.mri_io import load_mri_file
    from backend.ml.segmenter import _render_visual_layers, _segment_slice_mask

    scan = db.query(MriScan).filter(MriScan.id == scan_id).first()
    if not scan or scan.is_demo != bool(current_user.is_demo):
        raise HTTPException(status_code=404, detail="Scan not found.")
    raw_abs = resolve_storage_path(scan.raw_file_path)
    if scan.file_format != "nifti" or not raw_abs.is_file():
        raise HTTPException(status_code=400, detail="Slice scrubbing is supported for 3D NIfTI scans.")

    mri = load_mri_file(raw_abs, scan.original_filename, slice_index=max(0, min(slice_index, scan.slice_count - 1)))
    gray_u8 = np.clip(mri.slice_2d * 255.0, 0, 255).astype(np.uint8)
    mask, _, regions = _segment_slice_mask(gray_u8)
    orig_img, overlay_img, _, _ = _render_visual_layers(gray_u8, mask, regions)
    target = overlay_img if overlay else orig_img
    buf = io.BytesIO()
    target.save(buf, format="PNG")
    return Response(content=buf.getvalue(), media_type="image/png")
