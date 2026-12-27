from __future__ import annotations

import logging

from sqlalchemy.orm import Session

from backend.config import (
    DEMO_DOCTOR_EMAIL,
    DEMO_DOCTOR_NAME,
    DEMO_DOCTOR_PASSWORD,
    SEED_DEMO_ACCOUNT,
)
from backend.models import User
from backend.security import hash_password

logger = logging.getLogger(__name__)


def seed_initial_user(db: Session) -> None:
    """Create a single bootstrap clinician account if the users table is empty.

    NOTE: No patient records or MRI detections are ever fabricated or seeded.
    """
    if not SEED_DEMO_ACCOUNT:
        return
    if db.query(User).count() > 0:
        return

    doctor = User(
        email=DEMO_DOCTOR_EMAIL,
        full_name=DEMO_DOCTOR_NAME,
        role="admin",
        department="Neuro-Radiology",
        license_id="DEV-LOCAL-001",
        password_hash=hash_password(DEMO_DOCTOR_PASSWORD),
        is_active=True,
    )
    db.add(doctor)
    db.commit()
    logger.info(
        "Bootstrap clinician account created (%s). Change password in production.",
        DEMO_DOCTOR_EMAIL,
    )
