from __future__ import annotations

import io
import os
import tempfile
from pathlib import Path

import nibabel as nib
import numpy as np
import pytest
from PIL import Image

# Configure isolated temporary database & storage BEFORE importing backend.main
_TMPDIR = tempfile.TemporaryDirectory()
os.environ["DATA_DIR"] = _TMPDIR.name
os.environ["STORAGE_DIR"] = str(Path(_TMPDIR.name) / "storage")
os.environ["DATABASE_URL"] = f"sqlite:///{(Path(_TMPDIR.name) / 'test.db').as_posix()}"
os.environ["SECRET_KEY"] = "test-secret-key-for-automated-tests-only-1234567890"
os.environ["SEED_DEMO_ACCOUNT"] = "true"
os.environ["REGISTRATION_MODE"] = "open"

from fastapi.testclient import TestClient  # noqa: E402
from backend.main import app  # noqa: E402


def _make_synthetic_mri_png(bright_radius: int = 18) -> bytes:
    """Create a realistic synthetic grayscale brain slice PNG for pipeline testing."""
    h, w = 256, 256
    yy, xx = np.ogrid[:h, :w]
    brain = ((xx - 128) / 82.0) ** 2 + ((yy - 128) / 96.0) ** 2 <= 1.0
    arr = np.zeros((h, w), dtype=np.uint8)
    arr[brain] = 95
    # Add mild texture + simulated hyperintense spot inside brain
    rng = np.random.default_rng(42)
    arr[brain] = np.clip(arr[brain].astype(int) + rng.integers(-8, 8, size=brain.sum()), 0, 255).astype(np.uint8)
    if bright_radius > 0:
        spot = (xx - 150) ** 2 + (yy - 110) ** 2 <= bright_radius ** 2
        arr[spot] = 235
    buf = io.BytesIO()
    Image.fromarray(arr, mode="L").save(buf, format="PNG")
    return buf.getvalue()


def _make_synthetic_nifti_bytes() -> bytes:
    """Create a 3D NIfTI volume with 1.0x1.0x2.0 mm voxel spacing."""
    vol = np.zeros((64, 64, 16), dtype=np.float32)
    yy, xx, zz = np.ogrid[:64, :64, :16]
    brain = ((xx - 32) / 22.0) ** 2 + ((yy - 32) / 24.0) ** 2 + ((zz - 8) / 6.5) ** 2 <= 1.0
    vol[brain] = 100.0
    lesion = ((xx - 38) / 5.0) ** 2 + ((yy - 28) / 5.0) ** 2 + ((zz - 8) / 2.5) ** 2 <= 1.0
    vol[lesion] = 240.0
    affine = np.diag([1.0, 1.0, 2.0, 1.0])
    img = nib.Nifti1Image(vol, affine)
    out = Path(_TMPDIR.name) / "sample_brain.nii.gz"
    nib.save(img, str(out))
    return out.read_bytes()


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def test_full_clinical_workflow(client: TestClient):
    # 1. Health endpoint works publicly
    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"
    assert health.json()["database"] == "connected"

    # 2. Protected routes reject unauthenticated access
    assert client.get("/api/patients").status_code == 401
    assert client.get("/api/dashboard/stats").status_code == 401

    # 3. Wrong password fails
    bad = client.post("/api/auth/login", json={"email": "doctor@neurovision.org", "password": "wrong"})
    assert bad.status_code == 401

    # 4. Login with bootstrap clinician succeeds
    login = client.post(
        "/api/auth/login",
        json={"email": "doctor@neurovision.org", "password": "NeuroVision!2026"},
    )
    assert login.status_code == 200
    token = login.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 5. Dashboard starts honestly empty (0 patients, 0 scans)
    stats0 = client.get("/api/dashboard/stats", headers=headers).json()
    assert stats0["total_patients"] == 0
    assert stats0["total_scans"] == 0

    # 6. Create & search patient
    p_res = client.post(
        "/api/patients",
        headers=headers,
        json={
            "full_name": "Test Patient Alpha",
            "sex": "Female",
            "status": "under_review",
            "primary_diagnosis": "Pending MRI review",
        },
    )
    assert p_res.status_code == 201
    patient_id = p_res.json()["id"]

    search = client.get("/api/patients?q=Alpha&status=under_review", headers=headers)
    assert search.status_code == 200
    assert len(search.json()) == 1

    # 7. Upload PNG scan (uncalibrated -> must NOT fabricate mm/cm3!)
    s1 = client.post(
        "/api/scans/analyze",
        headers=headers,
        data={
            "patient_id": str(patient_id),
            "scan_date": "2026-10-01",
            "modality": "T1-weighted Contrast (T1c)",
        },
        files={"file": ("baseline.png", _make_synthetic_mri_png(14), "image/png")},
    )
    assert s1.status_code == 201, s1.text
    scan1 = s1.json()
    assert scan1["analysis_mode"] == "prototype_heuristic"
    assert scan1["calibration_available"] is False
    assert scan1["volume_cm3"] is None
    assert scan1["length_mm"] is None
    assert scan1["candidate_region_count"] >= 1
    assert scan1["measurement_warning"] is not None

    # 8. Upload follow-up PNG (larger spot)
    s2 = client.post(
        "/api/scans/analyze",
        headers=headers,
        data={
            "patient_id": str(patient_id),
            "scan_date": "2026-12-01",
            "modality": "T1-weighted Contrast (T1c)",
        },
        files={"file": ("followup.png", _make_synthetic_mri_png(22), "image/png")},
    )
    assert s2.status_code == 201, s2.text
    scan2 = s2.json()
    assert scan2["segmented_area_px"] > scan1["segmented_area_px"]

    # 9. Image asset endpoint enforces authentication
    assert client.get(f"/api/scans/{scan1['id']}/asset/overlay").status_code == 401
    asset = client.get(f"/api/scans/{scan1['id']}/asset/overlay", headers=headers)
    assert asset.status_code == 200
    assert asset.headers["content-type"] == "image/png"

    # 10. Longitudinal comparison computes real pixel delta
    cmp_res = client.get(
        f"/api/scans/compare?baseline_id={scan1['id']}&current_id={scan2['id']}",
        headers=headers,
    )
    assert cmp_res.status_code == 200
    cmp_data = cmp_res.json()
    assert cmp_data["days_between"] == 61
    assert cmp_data["deltas"]["area_px"]["absolute"] > 0

    # 11. Upload calibrated 3D NIfTI volume -> computes real mm & cm3!
    s3 = client.post(
        "/api/scans/analyze",
        headers=headers,
        data={
            "patient_id": str(patient_id),
            "scan_date": "2026-12-15",
            "modality": "FLAIR",
        },
        files={"file": ("brain_3d.nii.gz", _make_synthetic_nifti_bytes(), "application/gzip")},
    )
    assert s3.status_code == 201, s3.text
    scan3 = s3.json()
    assert scan3["file_format"] == "nifti"
    assert scan3["calibration_available"] is True
    assert scan3["calibration_source"] == "nifti"
    assert scan3["volume_cm3"] is not None and scan3["volume_cm3"] > 0
    assert scan3["height_mm"] is not None and scan3["height_mm"] > 0

    # 12. Clinician review update
    rev = client.patch(
        f"/api/scans/{scan3['id']}/review",
        headers=headers,
        json={"review_status": "reviewed", "clinician_notes": "Confirmed region visually."},
    )
    assert rev.status_code == 200
    assert rev.json()["review_status"] == "reviewed"

    # 13. Audit logs recorded activity
    logs = client.get("/api/system/audit-logs", headers=headers)
    assert logs.status_code == 200
    actions = {entry["action"] for entry in logs.json()}
    assert {"LOGIN_SUCCESS", "PATIENT_CREATE", "SCAN_ANALYZE", "SCAN_COMPARE", "SCAN_REVIEW_UPDATE"}.issubset(actions)

    # 14. 3D geometry endpoint returns real voxel coordinates for NIfTI volume
    geo = client.get(f"/api/scans/{scan3['id']}/geometry3d", headers=headers)
    assert geo.status_code == 200
    assert geo.json()["is_3d_volume"] is True
    assert len(geo.json()["tumour_points"]) > 0

    # 15. Save comparison & list saved comparisons
    saved_cmp = client.post(
        "/api/scans/compare/save",
        headers=headers,
        json={
            "baseline_scan_id": scan1["id"],
            "current_scan_id": scan2["id"],
            "summary_notes": "Follow-up area increased in pixel measurement.",
        },
    )
    assert saved_cmp.status_code == 201
    cmp_list = client.get("/api/scans/comparisons/list", headers=headers)
    assert cmp_list.status_code == 200
    assert len(cmp_list.json()) == 1

    # 16. Profile update & forgot password
    prof = client.put(
        "/api/auth/me",
        headers=headers,
        json={"medical_designation": "Senior Neuro-Radiologist", "organization": "NeuroScan Lab"},
    )
    assert prof.status_code == 200
    assert prof.json()["medical_designation"] == "Senior Neuro-Radiologist"
    fp = client.post("/api/auth/forgot-password", json={"email": "doctor@neurovision.org"})
    assert fp.status_code == 200
