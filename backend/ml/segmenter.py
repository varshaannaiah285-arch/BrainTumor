from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Optional

import cv2
import numpy as np
from PIL import Image
from scipy import ndimage

from backend.ml.mri_io import LoadedMRI


@dataclass
class SegmentationResult:
    original_image: Image.Image
    overlay_image: Image.Image
    contour_image: Image.Image
    mask_image: Image.Image
    candidate_region_count: int
    segmented_area_px: int
    segmented_voxels: Optional[int]
    bbox_px: Optional[dict[str, int]]
    centroid_px: Optional[dict[str, float]]
    regions: list[dict[str, Any]]
    calibration_available: bool
    calibration_source: str
    spacing_x_mm: Optional[float]
    spacing_y_mm: Optional[float]
    spacing_z_mm: Optional[float]
    length_mm: Optional[float]
    width_mm: Optional[float]
    height_mm: Optional[float]
    area_mm2: Optional[float]
    volume_cm3: Optional[float]
    measurement_warning: Optional[str]


# Distinct high-contrast color palette (RGB) for segmented candidate regions
REGION_COLORS = [
    (255, 72, 66),   # Primary lesion candidate: coral red
    (255, 193, 7),   # Secondary candidate: amber
    (0, 210, 211),   # Tertiary candidate: cyan
    (168, 85, 247),  # Additional: violet
]


def _extract_brain_mask(gray_u8: np.ndarray) -> np.ndarray:
    """Create a brain foreground mask excluding black background and thin skull rim."""
    if gray_u8.max() < 15 or gray_u8.std() < 4:
        return np.zeros_like(gray_u8, dtype=np.uint8)

    blurred = cv2.GaussianBlur(gray_u8, (5, 5), 0)
    _, thresh = cv2.threshold(blurred, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)

    # Keep the largest connected foreground component
    num_labels, labels, stats, _ = cv2.connectedComponentsWithStats(thresh, connectivity=8)
    if num_labels <= 1:
        return np.zeros_like(gray_u8, dtype=np.uint8)
    largest_label = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
    brain = (labels == largest_label).astype(np.uint8) * 255

    # Fill internal holes (e.g., dark ventricles)
    filled = ndimage.binary_fill_holes(brain > 0).astype(np.uint8) * 255

    # Morphological cleanup + gentle erosion to reduce bright skull/meningeal rim false positives
    k_close = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
    filled = cv2.morphologyEx(filled, cv2.MORPH_CLOSE, k_close)
    h, w = gray_u8.shape
    erode_px = max(3, int(min(h, w) * 0.025))
    k_erode = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (erode_px * 2 + 1, erode_px * 2 + 1))
    interior = cv2.erode(filled, k_erode, iterations=1)

    # Fallback if erosion removed everything (tiny image)
    if cv2.countNonZero(interior) < 50:
        return filled
    return interior


def _segment_slice_mask(gray_u8: np.ndarray) -> tuple[np.ndarray, np.ndarray, list[dict[str, Any]]]:
    """Segment hyperintense candidate anomaly regions inside the brain mask.

    Uses real image statistics (median + MAD z-score inside the brain ROI),
    morphological refinement, and connected-component filtering.
    Returns (combined_mask, brain_mask, regions_list).
    """
    h, w = gray_u8.shape
    brain_mask = _extract_brain_mask(gray_u8)
    brain_pixels = gray_u8[brain_mask > 0].astype(np.float32)

    if brain_pixels.size < 100 or float(brain_pixels.std()) < 8.0:
        return np.zeros((h, w), dtype=np.uint8), brain_mask, []

    # Smooth slightly to suppress speckle noise
    smooth = cv2.GaussianBlur(gray_u8, (5, 5), 0).astype(np.float32)

    # Robust intensity statistics inside brain ROI
    median = float(np.median(brain_pixels))
    mad = float(np.median(np.abs(brain_pixels - median)))
    robust_std = max(mad * 1.4826, float(brain_pixels.std()) * 0.7, 1.0)
    p92 = float(np.percentile(brain_pixels, 92))

    # Threshold requires BOTH statistically elevated brightness and high percentile
    z_thresh = median + 1.85 * robust_std
    adaptive_thresh = min(245.0, max(z_thresh, p92))

    candidate = ((smooth >= adaptive_thresh) & (brain_mask > 0)).astype(np.uint8) * 255

    # Morphological cleanup
    k_open = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
    k_close = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
    candidate = cv2.morphologyEx(candidate, cv2.MORPH_OPEN, k_open, iterations=1)
    candidate = cv2.morphologyEx(candidate, cv2.MORPH_CLOSE, k_close, iterations=2)
    candidate = ndimage.binary_fill_holes(candidate > 0).astype(np.uint8) * 255

    # Connected component filtering
    brain_area = int(cv2.countNonZero(brain_mask))
    min_area = max(35, int(brain_area * 0.004))   # reject tiny bright dots
    max_area = int(brain_area * 0.45)              # reject whole-brain over-segmentation

    num_labels, labels, stats, centroids = cv2.connectedComponentsWithStats(candidate, connectivity=8)
    raw_regions: list[tuple[int, dict[str, Any], np.ndarray]] = []

    for label_id in range(1, num_labels):
        area = int(stats[label_id, cv2.CC_STAT_AREA])
        if area < min_area or area > max_area:
            continue
        comp_mask = (labels == label_id).astype(np.uint8)
        x = int(stats[label_id, cv2.CC_STAT_LEFT])
        y = int(stats[label_id, cv2.CC_STAT_TOP])
        bw = int(stats[label_id, cv2.CC_STAT_WIDTH])
        bh = int(stats[label_id, cv2.CC_STAT_HEIGHT])
        cx, cy = float(centroids[label_id][0]), float(centroids[label_id][1])
        mean_intensity = float(gray_u8[comp_mask > 0].mean())
        relative_z = (mean_intensity - median) / robust_std

        # Require meaningful contrast above surrounding tissue
        if relative_z < 1.35:
            continue

        raw_regions.append(
            (
                area,
                {
                    "area_px": area,
                    "brain_area_pct": round((area / max(brain_area, 1)) * 100.0, 2),
                    "bbox_px": {"x": x, "y": y, "width": bw, "height": bh},
                    "centroid_px": {"x": round(cx, 1), "y": round(cy, 1)},
                    "mean_intensity": round(mean_intensity, 1),
                    "contrast_z_score": round(relative_z, 2),
                },
                comp_mask,
            )
        )

    # Keep top 4 largest valid candidate regions
    raw_regions.sort(key=lambda item: item[0], reverse=True)
    raw_regions = raw_regions[:4]

    final_mask = np.zeros((h, w), dtype=np.uint8)
    regions: list[dict[str, Any]] = []
    for idx, (_, meta, comp_mask) in enumerate(raw_regions, start=1):
        final_mask[comp_mask > 0] = idx
        color = REGION_COLORS[(idx - 1) % len(REGION_COLORS)]
        meta["region_id"] = f"R{idx}"
        meta["color_hex"] = "#{:02x}{:02x}{:02x}".format(*color)
        meta["location_quadrant"] = _describe_location(
            meta["centroid_px"]["x"], meta["centroid_px"]["y"], w, h
        )
        regions.append(meta)

    return final_mask, brain_mask, regions


def _describe_location(cx: float, cy: float, w: int, h: int) -> str:
    horiz = "Image-Left" if cx < w * 0.45 else ("Image-Right" if cx > w * 0.55 else "Midline")
    vert = "Superior/Anterior" if cy < h * 0.45 else ("Inferior/Posterior" if cy > h * 0.55 else "Central")
    return f"{vert} · {horiz}"


def _render_visual_layers(
    gray_u8: np.ndarray,
    labeled_mask: np.ndarray,
    regions: list[dict[str, Any]],
) -> tuple[Image.Image, Image.Image, Image.Image, Image.Image]:
    rgb_base = cv2.cvtColor(gray_u8, cv2.COLOR_GRAY2RGB)
    overlay = rgb_base.astype(np.float32).copy()
    contour_img = rgb_base.copy()
    mask_canvas = np.zeros_like(rgb_base)

    for idx, region in enumerate(regions, start=1):
        color = np.array(REGION_COLORS[(idx - 1) % len(REGION_COLORS)], dtype=np.float32)
        color_u8 = tuple(int(c) for c in REGION_COLORS[(idx - 1) % len(REGION_COLORS)])
        comp = (labeled_mask == idx).astype(np.uint8)

        # Translucent filled overlay
        overlay[comp > 0] = overlay[comp > 0] * 0.48 + color * 0.52
        mask_canvas[comp > 0] = color_u8

        # Crisp boundary contours
        contours, _ = cv2.findContours(comp, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        cv2.drawContours(overlay, contours, -1, color_u8, 2)
        cv2.drawContours(contour_img, contours, -1, color_u8, 2)

        # Bounding box, crosshair & label on contour view
        bbox = region["bbox_px"]
        x, y, bw, bh = bbox["x"], bbox["y"], bbox["width"], bbox["height"]
        cv2.rectangle(contour_img, (x, y), (x + bw, y + bh), color_u8, 1)
        cx, cy = int(round(region["centroid_px"]["x"])), int(round(region["centroid_px"]["y"]))
        cv2.drawMarker(contour_img, (cx, cy), (255, 255, 255), cv2.MARKER_CROSS, 10, 1)

        label_text = region["region_id"]
        text_y = max(14, y - 6)
        cv2.putText(
            contour_img,
            label_text,
            (x, text_y),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.48,
            color_u8,
            1,
            cv2.LINE_AA,
        )

    overlay_u8 = np.clip(overlay, 0, 255).astype(np.uint8)
    return (
        Image.fromarray(rgb_base),
        Image.fromarray(overlay_u8),
        Image.fromarray(contour_img),
        Image.fromarray(mask_canvas),
    )


def analyze_and_segment(
    mri: LoadedMRI,
    manual_spacing_x_mm: Optional[float] = None,
    manual_spacing_y_mm: Optional[float] = None,
    manual_spacing_z_mm: Optional[float] = None,
) -> SegmentationResult:
    """Run segmentation and calibrated/uncalibrated geometry estimation on a loaded MRI."""
    gray_u8 = np.clip(mri.slice_2d * 255.0, 0, 255).astype(np.uint8)
    labeled_mask, _, regions = _segment_slice_mask(gray_u8)
    orig_img, overlay_img, contour_img, mask_img = _render_visual_layers(gray_u8, labeled_mask, regions)

    # Resolve spatial calibration (metadata first, optional manual override clearly labeled)
    spacing_x = mri.spacing_x_mm
    spacing_y = mri.spacing_y_mm
    spacing_z = mri.spacing_z_mm
    cal_source = mri.calibration_source

    if manual_spacing_x_mm and manual_spacing_y_mm and manual_spacing_x_mm > 0 and manual_spacing_y_mm > 0:
        spacing_x = float(manual_spacing_x_mm)
        spacing_y = float(manual_spacing_y_mm)
        if manual_spacing_z_mm and manual_spacing_z_mm > 0:
            spacing_z = float(manual_spacing_z_mm)
        cal_source = "manual"

    cal_available = bool(spacing_x and spacing_y and spacing_x > 0 and spacing_y > 0)

    total_area_px = int((labeled_mask > 0).sum())
    primary_bbox = regions[0]["bbox_px"] if regions else None
    primary_centroid = regions[0]["centroid_px"] if regions else None

    length_mm: Optional[float] = None
    width_mm: Optional[float] = None
    height_mm: Optional[float] = None
    area_mm2: Optional[float] = None
    volume_cm3: Optional[float] = None
    segmented_voxels: Optional[int] = None
    warnings: list[str] = []

    if cal_available and spacing_x and spacing_y:
        area_mm2 = round(total_area_px * spacing_x * spacing_y, 2)
        if primary_bbox:
            dim_x = primary_bbox["width"] * spacing_x
            dim_y = primary_bbox["height"] * spacing_y
            length_mm = round(max(dim_x, dim_y), 2)
            width_mm = round(min(dim_x, dim_y), 2)

        # Annotate individual regions with mm estimates
        for r in regions:
            bb = r["bbox_px"]
            r["length_mm"] = round(max(bb["width"] * spacing_x, bb["height"] * spacing_y), 2)
            r["width_mm"] = round(min(bb["width"] * spacing_x, bb["height"] * spacing_y), 2)
            r["area_mm2"] = round(r["area_px"] * spacing_x * spacing_y, 2)

        # 3D voxel volume if NIfTI / multi-frame volume is available
        if mri.volume_3d is not None and spacing_z and spacing_z > 0:
            total_voxels = 0
            active_slices = 0
            depth = mri.volume_3d.shape[2]
            # Sample all slices for true 3D voxel count
            for z in range(depth):
                sl = np.clip(mri.volume_3d[:, :, z] * 255.0, 0, 255).astype(np.uint8)
                sl_mask, _, _ = _segment_slice_mask(sl)
                vox = int((sl_mask > 0).sum())
                if vox > 0:
                    total_voxels += vox
                    active_slices += 1
            segmented_voxels = total_voxels
            height_mm = round(active_slices * spacing_z, 2) if active_slices > 0 else 0.0
            volume_cm3 = round((total_voxels * spacing_x * spacing_y * spacing_z) / 1000.0, 3)
            if cal_source == "manual":
                warnings.append(
                    "Measurements use manually entered voxel spacing; confirm calibration against the scanner DICOM header."
                )
        elif spacing_z and spacing_z > 0:
            # Single 2D slice with slice thickness metadata
            segmented_voxels = total_area_px
            height_mm = round(spacing_z, 2)
            volume_cm3 = round((total_area_px * spacing_x * spacing_y * spacing_z) / 1000.0, 3)
            warnings.append(
                "Single-slice 2D scan: volume reflects only this slice's area multiplied by slice thickness, not a full 3D tumour volume."
            )
        else:
            warnings.append(
                "Slice thickness (Z-spacing) is unavailable, so 3D height and volume cannot be reliably calculated. Only 2D area, length, and width are reported."
            )
    else:
        warnings.append(
            "Spatial calibration metadata (pixel spacing / slice thickness) is unavailable for this image. Only uncalibrated pixel measurements are shown — upload DICOM (.dcm) or NIfTI (.nii/.nii.gz) scans, or provide verified manual spacing for mm/cm³ estimates."
        )

    if len(regions) == 0:
        warnings.append(
            "No salient hyperintense candidate regions exceeded the adaptive intensity threshold on the analysed slice. This does NOT rule out a tumour — clinical review is required."
        )

    return SegmentationResult(
        original_image=orig_img,
        overlay_image=overlay_img,
        contour_image=contour_img,
        mask_image=mask_img,
        candidate_region_count=len(regions),
        segmented_area_px=total_area_px,
        segmented_voxels=segmented_voxels,
        bbox_px=primary_bbox,
        centroid_px=primary_centroid,
        regions=regions,
        calibration_available=cal_available,
        calibration_source=cal_source,
        spacing_x_mm=round(spacing_x, 4) if spacing_x else None,
        spacing_y_mm=round(spacing_y, 4) if spacing_y else None,
        spacing_z_mm=round(spacing_z, 4) if spacing_z else None,
        length_mm=length_mm,
        width_mm=width_mm,
        height_mm=height_mm,
        area_mm2=area_mm2,
        volume_cm3=volume_cm3,
        measurement_warning=" ".join(warnings) if warnings else None,
    )
