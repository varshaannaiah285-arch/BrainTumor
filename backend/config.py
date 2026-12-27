from __future__ import annotations

import os
import secrets
from pathlib import Path

from dotenv import load_dotenv

PROJECT_DIR = Path(__file__).resolve().parent.parent
load_dotenv(PROJECT_DIR / ".env")

DATA_DIR = Path(os.getenv("DATA_DIR", str(PROJECT_DIR / "data"))).resolve()
STORAGE_DIR = Path(os.getenv("STORAGE_DIR", str(DATA_DIR / "storage"))).resolve()
DATA_DIR.mkdir(parents=True, exist_ok=True)
STORAGE_DIR.mkdir(parents=True, exist_ok=True)

# Database URL (SQLite locally, PostgreSQL in cloud via env)
DATABASE_URL = os.getenv(
    "DATABASE_URL",
    f"sqlite:///{(DATA_DIR / 'neurovision.db').as_posix()}",
)
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql://", 1)


def _load_or_create_secret_key() -> str:
    env_key = os.getenv("SECRET_KEY", "").strip()
    if env_key:
        return env_key
    key_file = DATA_DIR / ".secret_key"
    if key_file.exists():
        stored = key_file.read_text(encoding="utf-8").strip()
        if len(stored) >= 32:
            return stored
    generated = secrets.token_urlsafe(48)
    key_file.write_text(generated, encoding="utf-8")
    return generated


SECRET_KEY = _load_or_create_secret_key()
JWT_ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "480"))

ENVIRONMENT = os.getenv("ENVIRONMENT", "development").lower()
REGISTRATION_MODE = os.getenv("REGISTRATION_MODE", "open").lower()  # "open" | "invite" | "closed"
REGISTRATION_INVITE_CODE = os.getenv("REGISTRATION_INVITE_CODE", "").strip()

SEED_DEMO_ACCOUNT = os.getenv("SEED_DEMO_ACCOUNT", "true").lower() in ("1", "true", "yes")
DEMO_DOCTOR_EMAIL = os.getenv("DEMO_DOCTOR_EMAIL", "doctor@neurovision.org").strip().lower()
DEMO_DOCTOR_PASSWORD = os.getenv("DEMO_DOCTOR_PASSWORD", "NeuroVision!2026")
DEMO_DOCTOR_NAME = os.getenv("DEMO_DOCTOR_NAME", "Dr. A. Sharma")

# Dedicated isolated hackathon/evaluation DEMO environment (disable in strict production)
ENABLE_DEMO_MODE = os.getenv("ENABLE_DEMO_MODE", "true").lower() in ("1", "true", "yes")
DEMO_ENV_EMAIL = os.getenv("DEMO_ENV_EMAIL", "demo@neuroscan.ai").strip().lower()
DEMO_ENV_PASSWORD = os.getenv("DEMO_ENV_PASSWORD", "NeuroScan@2026")
DEMO_ENV_NAME = os.getenv("DEMO_ENV_NAME", "Dr. Demo User")
DEMO_ENV_ORG = os.getenv("DEMO_ENV_ORG", "NeuroScan AI Medical Centre")

# CORS
CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:8000,http://127.0.0.1:8000",
    ).split(",")
    if origin.strip()
]

# Upload limits and allowed extensions
MAX_UPLOAD_SIZE_MB = int(os.getenv("MAX_UPLOAD_SIZE_MB", "100"))
MAX_UPLOAD_BYTES = MAX_UPLOAD_SIZE_MB * 1024 * 1024
ALLOWED_EXTENSIONS = {".png", ".jpg", ".jpeg", ".bmp", ".tif", ".tiff", ".dcm", ".nii", ".nii.gz"}

# Pretrained NeuroVision model checkpoint paths (in repository root)
VERIFICATION_MODEL_PATH = Path(
    os.getenv("VERIFICATION_MODEL_PATH", str(PROJECT_DIR / "best_mri_verification.pth"))
).resolve()
CLASSIFIER_MODEL_PATH = Path(
    os.getenv("CLASSIFIER_MODEL_PATH", str(PROJECT_DIR / "best_brain_tumor_cnn.pth"))
).resolve()

CLASSIFIER_CLASSES = ["glioma", "meningioma", "no_tumor", "pituitary"]

# Built frontend directory for single-container cloud deployment
FRONTEND_DIST_DIR = PROJECT_DIR / "frontend" / "dist"
