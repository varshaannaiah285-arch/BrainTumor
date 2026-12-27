from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from backend.config import (
    ACCESS_TOKEN_EXPIRE_MINUTES,
    ENABLE_DEMO_MODE,
    REGISTRATION_INVITE_CODE,
    REGISTRATION_MODE,
)
from backend.database import get_db
from backend.models import User
from backend.schemas import (
    ForgotPasswordRequest,
    LoginRequest,
    PasswordChangeRequest,
    ProfileUpdateRequest,
    RegisterRequest,
    TokenResponse,
    UserOut,
)
from backend.security import (
    create_access_token,
    get_current_user,
    hash_password,
    log_audit,
    verify_password,
)

router = APIRouter(prefix="/api/auth", tags=["authentication"])


@router.get("/config")
def auth_config():
    return {
        "registration_mode": REGISTRATION_MODE,
        "invite_required": REGISTRATION_MODE == "invite",
        "demo_mode_enabled": ENABLE_DEMO_MODE,
    }


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    if REGISTRATION_MODE == "closed":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="New account registration is disabled. Contact your administrator.",
        )
    if REGISTRATION_MODE == "invite":
        if not REGISTRATION_INVITE_CODE or payload.invite_code != REGISTRATION_INVITE_CODE:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="A valid medical staff invite code is required to register.",
            )

    email = payload.email.strip().lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    is_first = db.query(User).count() == 0
    user = User(
        email=email,
        full_name=payload.full_name.strip(),
        role="admin" if is_first else "clinician",
        medical_designation=(payload.medical_designation or "").strip() or None,
        organization=(payload.organization or "").strip() or None,
        department=(payload.department or "").strip() or None,
        license_id=(payload.license_id or "").strip() or None,
        password_hash=hash_password(payload.password),
        is_active=True,
        last_login_at=datetime.now(timezone.utc),
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    log_audit(db, user, "USER_REGISTER", "user", str(user.id), f"Role={user.role}")
    token = create_access_token(user.id, user.email, user.role)
    return TokenResponse(
        access_token=token,
        expires_in_minutes=ACCESS_TOKEN_EXPIRE_MINUTES,
        user=UserOut.model_validate(user),
    )


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == email).first()
    if not user or not verify_password(payload.password, user.password_hash):
        log_audit(db, None, "LOGIN_FAILED", "auth", None, f"email={email}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This clinician account has been deactivated.",
        )

    user.last_login_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(user)

    log_audit(db, user, "LOGIN_SUCCESS", "user", str(user.id), None)
    token = create_access_token(user.id, user.email, user.role)
    return TokenResponse(
        access_token=token,
        expires_in_minutes=ACCESS_TOKEN_EXPIRE_MINUTES,
        user=UserOut.model_validate(user),
    )


@router.get("/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)):
    return UserOut.model_validate(current_user)


@router.put("/me", response_model=UserOut)
def update_me(
    payload: ProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    data = payload.model_dump(exclude_unset=True)
    for k, v in data.items():
        if isinstance(v, str):
            v = v.strip() or None if k != "full_name" else v.strip()
        setattr(current_user, k, v)
    db.commit()
    db.refresh(current_user)
    log_audit(db, current_user, "PROFILE_UPDATE", "user", str(current_user.id), f"fields={list(data.keys())}")
    return UserOut.model_validate(current_user)


@router.post("/change-password")
def change_password(
    payload: PasswordChangeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect.")
    current_user.password_hash = hash_password(payload.new_password)
    db.commit()
    log_audit(db, current_user, "PASSWORD_CHANGE", "user", str(current_user.id), None)
    return {"message": "Password updated successfully."}


@router.post("/forgot-password")
def forgot_password(payload: ForgotPasswordRequest, db: Session = Depends(get_db)):
    log_audit(db, None, "PASSWORD_RESET_REQUEST", "auth", None, f"email={payload.email.strip().lower()}")
    return {
        "message": (
            "If an authorised account exists for that email, contact your system administrator "
            "to complete password reset (SMTP email delivery is not configured in this deployment)."
        )
    }


@router.post("/logout")
def logout(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    log_audit(db, current_user, "LOGOUT", "user", str(current_user.id), None)
    return {"message": "Signed out successfully. Please clear your client session token."}
