# NeuroVision AI — Full-Stack Clinical Decision-Support Platform

This upgrades the original NeuroVision AI Streamlit prototype into a complete, modern full-stack web application (**FastAPI + SQLAlchemy + React + Vite + Tailwind CSS + Recharts**) while preserving all original repository files (`app.py`, `model.py`, `gradcam.py`, `train.py`, etc.).

## Key Capabilities

1. **Secure Login & Authentication**
   - Work email & password authentication with **bcrypt** password hashing (cost 12) and signed **JWT** bearer tokens.
   - All patient, scan, dashboard, audit-log, and MRI image asset routes require a valid JWT.
   - Configurable registration policy (`REGISTRATION_MODE`: `open`, `invite`, `closed`) and full audit logging of logins and data access.

2. **AI-Based Tumour Detection & Segmentation**
   - Supports `.png`, `.jpg`, `.jpeg`, `.bmp`, `.tif`, `.tiff`, **DICOM (`.dcm`)**, and **NIfTI (`.nii`, `.nii.gz`)**.
   - Automatically loads the repository's trained PyTorch ResNet18 checkpoints (`best_mri_verification.pth`, `best_brain_tumor_cnn.pth`) + **Grad-CAM** when placed in the project root.
   - When trained `.pth` weights are absent, the platform runs in clearly labeled **Prototype Heuristic Mode** using adaptive brain-mask intensity & morphological segmentation (OpenCV/SciPy) — **never fabricating ML labels or confidence scores**.
   - Interactive side-by-side viewer with colour overlay, boundary contours, segmentation mask, Grad-CAM (when model-backed), opacity slider, and zoom controls.

3. **Tumour Size & Volume Analysis**
   - Reads real spatial calibration metadata from DICOM (`PixelSpacing`, `SliceThickness`) and NIfTI (`header.get_zooms()`).
   - Computes calibrated length (mm), width (mm), height (mm), area (mm²), and voxel-based volume (cm³) for 3D volumes (or clearly warns on 2D single-slice scans).
   - Explicitly flags **Uncalibrated (px only)** when uploading PNG/JPG without metadata rather than displaying unreliable mm/cm³ numbers. Optional verified manual spacing override is clearly labeled.

4. **Previous MRI Comparison**
   - Select any patient and compare baseline vs current MRI scans side by side across overlay, contour, original, or mask layers.
   - Displays interval days, absolute and percentage deltas for region count, area, dimensions, and volume, plus Recharts timeline graphs.

5. **Patient History Management**
   - Full CRUD patient directory with search (name, ID, diagnosis) and status filtering (`active`, `under_review`, `follow_up`, `discharged`).
   - Patient detail view with longitudinal scan history, progression chart, and clinician review sign-off.

6. **Web-Based Cloud Deployment**
   - Multi-stage `Dockerfile` builds the React frontend and serves it together with FastAPI on port `8000`.
   - `docker-compose.yml` provisions **PostgreSQL 16** + persistent scan storage.
   - `render.yaml` provides one-click Render cloud deployment blueprint.

## Running Locally

### Backend + Built Frontend (Single Server)
```powershell
# Build frontend
cd frontend
npm install
npm run build
cd ..

# Run FastAPI (serves API + React UI at http://localhost:8000)
.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

### Development Mode (Hot Reload)
- Backend: `.venv\Scripts\python.exe -m uvicorn backend.main:app --reload --port 8000`
- Frontend: `cd frontend && npm run dev` (runs on `http://localhost:5173`, proxies `/api` to `:8000`)

### Bootstrap Development Login
When starting with an empty database and `SEED_DEMO_ACCOUNT=true`:
- **Email:** `doctor@neurovision.org`
- **Password:** `NeuroVision!2026` *(override via `DEMO_DOCTOR_PASSWORD` and disable `SEED_DEMO_ACCOUNT=false` in production)*

> No patient records or MRI detections are ever pre-seeded or fabricated.

## Cloud Deployment (Deploy-Ready)

This repository ships with multi-stage Docker + single-container SPA serving, dynamic `$PORT` binding, PostgreSQL support, optional S3-compatible storage, and blueprints for Render and Railway:

- **Render (`render.yaml`):** Connect this GitHub repo → **New → Blueprint** → Render auto-provisions the Docker web service (`neuroscan-ai`), PostgreSQL database (`neuroscan-db`), persistent `/app/data` disk, and auto-generated `SECRET_KEY`.
- **Railway (`railway.json`):** Connect this GitHub repo → Railway detects `Dockerfile` automatically and health-checks `/api/health`. Add a PostgreSQL service (`DATABASE_URL`) and persistent volume at `/app/data` (or configure `STORAGE_BACKEND=s3`).
- **Docker Compose (`docker-compose.yml`):** Run `docker compose up --build` locally or on any VPS.

## Medical Disclaimer

NeuroVision AI is a clinical decision-support prototype and is **not** a substitute for qualified radiologists or medical diagnosis. All AI-generated predictions, segmentations, and measurements require clinical verification.
