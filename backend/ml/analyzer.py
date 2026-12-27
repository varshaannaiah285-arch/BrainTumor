from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Any, Optional

from backend.config import STORAGE_DIR
from backend.ml.loader import classify_and_gradcam, verify_mri_pil
from backend.ml.mri_io import load_mri_file
from backend.ml.segmenter import SegmentationResult, analyze_and_segment


@dataclass
class AnalysisOutput:
    file_format: str
    slice_count: int
    analyzed_slice_index: int
    original_rel_path: str
    overlay_rel_path: str
    contour_rel_path: str
    mask_rel_path: str
    gradcam_rel_path: Optional[str]
    analysis_mode: str  # model_backed | prototype_heuristic
    mri_verification_status: str  # verified_mri | rejected_non_mri | unavailable
    mri_verification_confidence: Optional[float]
    predicted_class: Optional[str]
    prediction_confidence: Optional[float]
    class_probabilities: Optional[dict[str, float]]
    dicom_metadata: dict[str, Any]
    seg: SegmentationResult


def run_full_analysis(
    raw_file_path: Path,
    original_filename: str,
    scan_folder_rel: str,
    slice_index: Optional[int] = None,
    manual_spacing_x_mm: Optional[float] = None,
    manual_spacing_y_mm: Optional[float] = None,
    manual_spacing_z_mm: Optional[float] = None,
) -> AnalysisOutput:
    """Execute complete MRI loading, optional ML classification/Grad-CAM, and segmentation."""
    mri = load_mri_file(raw_file_path, original_filename, slice_index=slice_index)
    seg = analyze_and_segment(
        mri,
        manual_spacing_x_mm=manual_spacing_x_mm,
        manual_spacing_y_mm=manual_spacing_y_mm,
        manual_spacing_z_mm=manual_spacing_z_mm,
    )

    folder_abs = STORAGE_DIR / scan_folder_rel
    folder_abs.mkdir(parents=True, exist_ok=True)

    orig_rel = f"{scan_folder_rel}/original.png"
    overlay_rel = f"{scan_folder_rel}/overlay.png"
    contour_rel = f"{scan_folder_rel}/contour.png"
    mask_rel = f"{scan_folder_rel}/mask.png"

    seg.original_image.save(STORAGE_DIR / orig_rel, format="PNG")
    seg.overlay_image.save(STORAGE_DIR / overlay_rel, format="PNG")
    seg.contour_image.save(STORAGE_DIR / contour_rel, format="PNG")
    seg.mask_image.save(STORAGE_DIR / mask_rel, format="PNG")

    # Optional pretrained PyTorch MRI verification
    ver_status, ver_conf = verify_mri_pil(seg.original_image)

    # Optional pretrained PyTorch 4-class tumour classifier + Grad-CAM
    predicted_class: Optional[str] = None
    prediction_confidence: Optional[float] = None
    class_probabilities: Optional[dict[str, float]] = None
    gradcam_rel: Optional[str] = None
    analysis_mode = "prototype_heuristic"

    if ver_status != "rejected_non_mri":
        ml_result = classify_and_gradcam(seg.original_image)
        if ml_result is not None:
            predicted_class, prediction_confidence, class_probabilities, gradcam_img = ml_result
            gradcam_rel = f"{scan_folder_rel}/gradcam.png"
            gradcam_img.save(STORAGE_DIR / gradcam_rel, format="PNG")
            analysis_mode = "model_backed"

    return AnalysisOutput(
        file_format=mri.file_format,
        slice_count=mri.slice_count,
        analyzed_slice_index=mri.analyzed_slice_index,
        original_rel_path=orig_rel,
        overlay_rel_path=overlay_rel,
        contour_rel_path=contour_rel,
        mask_rel_path=mask_rel,
        gradcam_rel_path=gradcam_rel,
        analysis_mode=analysis_mode,
        mri_verification_status=ver_status,
        mri_verification_confidence=ver_conf,
        predicted_class=predicted_class,
        prediction_confidence=prediction_confidence,
        class_probabilities=class_probabilities,
        dicom_metadata=mri.metadata,
        seg=seg,
    )
