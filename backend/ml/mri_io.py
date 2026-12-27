from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Optional

import numpy as np
from PIL import Image


@dataclass
class LoadedMRI:
    """Normalized representation of an uploaded 2D or 3D MRI scan."""

    file_format: str  # png | jpg | bmp | tiff | dicom | nifti
    slice_2d: np.ndarray  # float32 normalized 0..1, shape (H, W)
    volume_3d: Optional[np.ndarray] = None  # float32 normalized 0..1, shape (H, W, D)
    slice_count: int = 1
    analyzed_slice_index: int = 0
    spacing_x_mm: Optional[float] = None
    spacing_y_mm: Optional[float] = None
    spacing_z_mm: Optional[float] = None
    calibration_source: str = "unavailable"  # dicom | nifti | unavailable
    metadata: dict[str, Any] = field(default_factory=dict)

    @property
    def calibration_available(self) -> bool:
        return bool(self.spacing_x_mm and self.spacing_y_mm and self.spacing_x_mm > 0 and self.spacing_y_mm > 0)


def _normalize_array(arr: np.ndarray) -> np.ndarray:
    arr = np.nan_to_num(arr.astype(np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    min_val = float(arr.min())
    max_val = float(arr.max())
    if max_val - min_val < 1e-8:
        return np.zeros_like(arr, dtype=np.float32)
    return (arr - min_val) / (max_val - min_val)


def _robust_normalize_volume(vol: np.ndarray) -> np.ndarray:
    vol = np.nan_to_num(vol.astype(np.float32), nan=0.0, posinf=0.0, neginf=0.0)
    positive = vol[vol > 0]
    if positive.size < 10:
        return _normalize_array(vol)
    lo = 0.0 if float(vol.min()) >= 0.0 else float(np.percentile(vol, 0.5))
    hi = float(np.percentile(positive, 99.8))
    if hi - lo < 1e-6:
        return _normalize_array(vol)
    clipped = np.clip((vol - lo) / (hi - lo), 0.0, 1.0)
    return clipped.astype(np.float32)


def _detect_format(filename: str) -> str:
    lower = filename.lower()
    if lower.endswith(".nii.gz") or lower.endswith(".nii"):
        return "nifti"
    if lower.endswith(".dcm"):
        return "dicom"
    if lower.endswith(".png"):
        return "png"
    if lower.endswith(".jpg") or lower.endswith(".jpeg"):
        return "jpg"
    if lower.endswith(".bmp"):
        return "bmp"
    if lower.endswith(".tif") or lower.endswith(".tiff"):
        return "tiff"
    raise ValueError(f"Unsupported MRI file format: {filename}")


def load_mri_file(path: Path, original_filename: str, slice_index: Optional[int] = None) -> LoadedMRI:
    fmt = _detect_format(original_filename)

    if fmt == "nifti":
        return _load_nifti(path, slice_index=slice_index)
    if fmt == "dicom":
        return _load_dicom(path)
    return _load_raster(path, fmt)


def _load_raster(path: Path, fmt: str) -> LoadedMRI:
    with Image.open(path) as img:
        gray = img.convert("L")
        arr = np.array(gray, dtype=np.float32)
        orig_w, orig_h = img.size
        mode = img.mode
    norm = _normalize_array(arr)
    return LoadedMRI(
        file_format=fmt,
        slice_2d=norm,
        volume_3d=None,
        slice_count=1,
        analyzed_slice_index=0,
        spacing_x_mm=None,
        spacing_y_mm=None,
        spacing_z_mm=None,
        calibration_source="unavailable",
        metadata={
            "image_width_px": orig_w,
            "image_height_px": orig_h,
            "color_mode": mode,
            "note": "Raster image formats (PNG/JPG/BMP/TIFF) do not contain calibrated MRI voxel spacing metadata.",
        },
    )


def _load_dicom(path: Path) -> LoadedMRI:
    import pydicom

    ds = pydicom.dcmread(str(path))
    pixel_array = ds.pixel_array.astype(np.float32)

    # Apply RescaleSlope/Intercept if present
    slope = float(getattr(ds, "RescaleSlope", 1.0))
    intercept = float(getattr(ds, "RescaleIntercept", 0.0))
    pixel_array = pixel_array * slope + intercept

    spacing_x: Optional[float] = None
    spacing_y: Optional[float] = None
    spacing_z: Optional[float] = None

    ps = getattr(ds, "PixelSpacing", None)
    if ps is not None and len(ps) >= 2:
        try:
            spacing_y = float(ps[0])
            spacing_x = float(ps[1])
        except (TypeError, ValueError):
            pass

    st = getattr(ds, "SpacingBetweenSlices", None) or getattr(ds, "SliceThickness", None)
    if st is not None:
        try:
            spacing_z = float(st)
        except (TypeError, ValueError):
            pass

    vol_3d: Optional[np.ndarray] = None
    if pixel_array.ndim == 3:
        # Multi-frame DICOM (frames, H, W) -> transpose to (H, W, D)
        vol_3d = _robust_normalize_volume(np.transpose(pixel_array, (1, 2, 0)))
        depth = vol_3d.shape[2]
        slice_idx = depth // 2
        slice_2d = vol_3d[:, :, slice_idx]
        slice_count = depth
    else:
        slice_2d = _robust_normalize_volume(pixel_array)
        slice_idx = 0
        slice_count = 1

    # Extract only non-identifying technical metadata (privacy hygiene)
    meta: dict[str, Any] = {
        "modality": str(getattr(ds, "Modality", "MR")),
        "rows": int(getattr(ds, "Rows", slice_2d.shape[0])),
        "columns": int(getattr(ds, "Columns", slice_2d.shape[1])),
        "series_description": str(getattr(ds, "SeriesDescription", "")) or None,
        "magnetic_field_strength": (
            float(ds.MagneticFieldStrength) if hasattr(ds, "MagneticFieldStrength") else None
        ),
        "slice_thickness_mm": float(ds.SliceThickness) if hasattr(ds, "SliceThickness") else None,
        "pixel_spacing_mm": [spacing_y, spacing_x] if (spacing_x and spacing_y) else None,
    }
    meta = {k: v for k, v in meta.items() if v is not None}

    cal_source = "dicom" if (spacing_x and spacing_y and spacing_x > 0 and spacing_y > 0) else "unavailable"

    return LoadedMRI(
        file_format="dicom",
        slice_2d=slice_2d,
        volume_3d=vol_3d,
        slice_count=slice_count,
        analyzed_slice_index=slice_idx,
        spacing_x_mm=spacing_x,
        spacing_y_mm=spacing_y,
        spacing_z_mm=spacing_z,
        calibration_source=cal_source,
        metadata=meta,
    )


def _load_nifti(path: Path, slice_index: Optional[int] = None) -> LoadedMRI:
    import nibabel as nib

    img = nib.load(str(path))
    img = nib.as_closest_canonical(img)
    data = np.asarray(img.get_fdata(dtype=np.float32))
    if data.ndim == 4:
        # Take first volume if 4D
        data = data[:, :, :, 0]
    if data.ndim < 2 or data.ndim > 3:
        raise ValueError(f"Unsupported NIfTI dimensions: {data.shape}")

    zooms = img.header.get_zooms()
    spacing_x = float(zooms[0]) if len(zooms) >= 1 and zooms[0] > 0 else None
    spacing_y = float(zooms[1]) if len(zooms) >= 2 and zooms[1] > 0 else None
    spacing_z = float(zooms[2]) if len(zooms) >= 3 and zooms[2] > 0 else None

    vol_norm = _robust_normalize_volume(data)

    if vol_norm.ndim == 2:
        slice_2d = vol_norm
        slice_count = 1
        idx = 0
        vol_3d = None
    else:
        depth = vol_norm.shape[2]
        slice_count = depth
        if slice_index is not None and 0 <= slice_index < depth:
            idx = slice_index
        else:
            # Select central slice with substantial brain signal
            energy = np.array([(vol_norm[:, :, z] > 0.1).sum() for z in range(depth)])
            idx = int(np.argmax(energy)) if energy.max() > 0 else depth // 2
        slice_2d = np.rot90(vol_norm[:, :, idx])
        vol_3d = vol_norm

    cal_source = "nifti" if (spacing_x and spacing_y and spacing_x > 0 and spacing_y > 0) else "unavailable"
    meta = {
        "shape": [int(x) for x in data.shape],
        "voxel_zooms_mm": [round(float(z), 4) for z in zooms[:3]],
        "orientation": "".join(nib.aff2axcodes(img.affine)),
    }

    return LoadedMRI(
        file_format="nifti",
        slice_2d=slice_2d,
        volume_3d=vol_3d,
        slice_count=slice_count,
        analyzed_slice_index=idx,
        spacing_x_mm=spacing_x,
        spacing_y_mm=spacing_y,
        spacing_z_mm=spacing_z,
        calibration_source=cal_source,
        metadata=meta,
    )
