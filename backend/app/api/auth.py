"""Authentication API Routes"""

from datetime import datetime, timedelta
from fastapi import APIRouter, Depends, HTTPException, status, Request
from sqlalchemy.orm import Session

from app.database import get_db
from app.config import settings
from app.schemas.user import UserCreate, UserLogin, UserWithToken
from app.schemas.auth import (
    Token,
    RefreshTokenRequest,
    ChangePasswordRequest,
    InitialPasswordSetupRequest,
    LogoutRequest,
)
from app.models.user import User
from app.models.token import RefreshToken
from app.core.security import (
    verify_password,
    get_password_hash,
    create_access_token,
    create_refresh_token,
    decode_token,
    verify_passcode,
)
from app.core.rate_limiter import login_rate_limiter
from app.services.audit import log_audit_event
from app.api.deps import get_current_user

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _store_refresh_token(db: Session, token_str: str, user_id: int) -> RefreshToken:
    """Helper to persist a newly issued refresh token in DB"""
    expires_at = datetime.utcnow() + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
    rt = RefreshToken(
        token=token_str,
        user_id=user_id,
        expires_at=expires_at,
        revoked=False,
    )
    db.add(rt)
    db.commit()
    return rt


@router.post("/register", response_model=UserWithToken, status_code=status.HTTP_201_CREATED)
async def register(user_data: UserCreate, request: Request, db: Session = Depends(get_db)):
    """
    Register a new user account
    
    - **email**: User's email address (must be unique)
    - **password**: Password (minimum 8 characters)
    - **name**: Full name
    - **role**: User role (default: student)
    """
    client_ip = request.client.host if request.client else "unknown"

    # Check if user already exists
    existing_user = db.query(User).filter(User.email == user_data.email).first()
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered"
        )
    
    # Check student_id uniqueness if provided
    if user_data.student_id:
        existing_student = db.query(User).filter(User.student_id == user_data.student_id).first()
        if existing_student:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Student ID already registered"
            )
    
    # Create new user
    hashed_password = get_password_hash(user_data.password)
    
    def clean(val):
        if val is None:
            return None
        stripped = val.strip()
        return None if stripped == "" else stripped

    new_user = User(
        email=user_data.email,
        name=user_data.name,
        password_hash=hashed_password,
        role=user_data.role,
        student_id=clean(user_data.student_id),
        department_id=user_data.department_id,
        department_name=clean(user_data.department),
        phone=clean(user_data.phone),
        cnic=clean(user_data.cnic),
        father_name=clean(user_data.father_name),
        batch_id=user_data.batch_id,
        section_id=user_data.section_id,
        must_change_password=False,
    )
    
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    
    # Generate tokens
    access_token = create_access_token(data={"sub": str(new_user.id), "email": new_user.email, "role": new_user.role.value})
    refresh_token = create_refresh_token(data={"sub": str(new_user.id)})
    _store_refresh_token(db, refresh_token, new_user.id)

    # Log audit event
    log_audit_event(
        db=db,
        action="USER_CREATE",
        user_id=new_user.id,
        user_email=new_user.email,
        target_type="User",
        target_id=str(new_user.id),
        ip_address=client_ip,
        details=f"User self-registered: {new_user.name} ({new_user.role.value})"
    )
    
    return UserWithToken(
        id=new_user.id,
        name=new_user.name,
        email=new_user.email,
        role=new_user.role,
        student_id=new_user.student_id,
        department_id=new_user.department_id,
        phone=new_user.phone,
        photo_url=new_user.photo_url,
        cnic=new_user.cnic,
        father_name=new_user.father_name,
        department_name=new_user.department_name,
        batch_id=new_user.batch_id,
        section_id=new_user.section_id,
        created_at=new_user.created_at,
        access_token=access_token,
        refresh_token=refresh_token
    )


@router.post("/login", response_model=Token)
async def login(credentials: UserLogin, request: Request, db: Session = Depends(get_db)):
    """
    Login with Email, Student Roll No, or Internal ID, and Password or Passcode.
    - Rate limited per IP address.
    - Locks account for 15 minutes after 5 consecutive failed attempts.
    - Returns generic error message on any credential mismatch.
    - Rotates and registers refresh tokens securely.
    """
    client_ip = request.client.host if request.client else "unknown"

    # 1. IP Rate Limiting check
    login_rate_limiter.check(request)

    identifier = credentials.email.strip()
    plain_secret = credentials.password

    # 2. Find user by email, student_id, or internal_id
    user = db.query(User).filter(
        (User.email == identifier) |
        (User.student_id == identifier) |
        (User.internal_id == identifier)
    ).first()

    GENERIC_AUTH_ERROR = "Invalid credentials."

    if not user:
        log_audit_event(
            db=db,
            action="LOGIN_FAILED",
            user_email=identifier,
            ip_address=client_ip,
            details=f"Failed login attempt: Identifier '{identifier}' not found."
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=GENERIC_AUTH_ERROR,
            headers={"WWW-Authenticate": "Bearer"},
        )

    # 3. Check Account Lockout
    now = datetime.utcnow()
    if user.locked_until and user.locked_until > now:
        remaining_secs = int((user.locked_until - now).total_seconds())
        remaining_mins = max(1, (remaining_secs + 59) // 60)
        log_audit_event(
            db=db,
            action="ACCOUNT_LOCKED",
            user_id=user.id,
            user_email=user.email,
            ip_address=client_ip,
            details=f"Attempted login to locked account. Lock expires in {remaining_mins} minutes."
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Account is temporarily locked due to 5 failed attempts. Please try again in {remaining_mins} minutes.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # 4. Check Password or Passcode Match
    is_valid_password = verify_password(plain_secret, user.password_hash) if user.password_hash else False
    is_valid_passcode = False

    # Check passcode if user is student and passcode_hash exists
    if not is_valid_password and user.passcode_hash:
        is_valid_passcode = verify_passcode(plain_secret, user.passcode_hash)
    elif not is_valid_password and user.passcode:
        # Backward compatibility for any unmigrated plaintext passcodes
        is_valid_passcode = (plain_secret == user.passcode)

    if not is_valid_password and not is_valid_passcode:
        # Failed attempt: increment failed attempts counter
        user.failed_login_attempts = (user.failed_login_attempts or 0) + 1
        
        if user.failed_login_attempts >= 5:
            user.locked_until = now + timedelta(minutes=15)
            db.commit()
            log_audit_event(
                db=db,
                action="ACCOUNT_LOCKED",
                user_id=user.id,
                user_email=user.email,
                ip_address=client_ip,
                details="Account locked for 15 minutes after 5 consecutive failed attempts."
            )
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Account has been locked for 15 minutes due to 5 failed attempts.",
                headers={"WWW-Authenticate": "Bearer"},
            )

        db.commit()
        log_audit_event(
            db=db,
            action="LOGIN_FAILED",
            user_id=user.id,
            user_email=user.email,
            ip_address=client_ip,
            details=f"Failed attempt {user.failed_login_attempts}/5."
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=GENERIC_AUTH_ERROR,
            headers={"WWW-Authenticate": "Bearer"},
        )

    # 5. Successful login: Reset lockout counters
    user.failed_login_attempts = 0
    user.locked_until = None

    # If logged in via passcode, enforce password setup
    must_change = bool(user.must_change_password or is_valid_passcode)
    if is_valid_passcode:
        user.must_change_password = True

    db.commit()

    # Generate tokens
    access_token = create_access_token(data={
        "sub": str(user.id),
        "email": user.email,
        "role": user.role.value,
        "must_change_password": must_change
    })
    refresh_token = create_refresh_token(data={"sub": str(user.id)})
    _store_refresh_token(db, refresh_token, user.id)

    log_audit_event(
        db=db,
        action="LOGIN_SUCCESS",
        user_id=user.id,
        user_email=user.email,
        ip_address=client_ip,
        details=f"User logged in successfully ({'passcode' if is_valid_passcode else 'password'})."
    )

    return Token(
        access_token=access_token,
        refresh_token=refresh_token,
        must_change_password=must_change
    )


@router.post("/refresh", response_model=Token)
async def refresh_token(request: RefreshTokenRequest, req: Request, db: Session = Depends(get_db)):
    """
    Rotate and refresh access token:
    - Validates refresh token signature.
    - Verifies token exists in DB and is not revoked.
    - If a revoked token is presented, invalidates ALL tokens for that user (replay attack detection).
    - Rotates the refresh token: revokes old one and issues a new one.
    """
    client_ip = req.client.host if req.client else "unknown"
    payload = decode_token(request.refresh_token)
    
    if payload is None or payload.get("type") != "refresh":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid refresh token",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    user_id_str = payload.get("sub")
    if not user_id_str:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid refresh token payload",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user_id = int(user_id_str)

    # Check database for this refresh token
    stored_rt = db.query(RefreshToken).filter(RefreshToken.token == request.refresh_token).first()

    if not stored_rt:
        # Token not found in active tokens table
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token not recognized or already consumed.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if stored_rt.revoked:
        # Replay attack detection: Revoke all remaining active tokens for this user!
        db.query(RefreshToken).filter(
            RefreshToken.user_id == user_id,
            RefreshToken.revoked == False
        ).update({"revoked": True})
        db.commit()

        log_audit_event(
            db=db,
            action="TOKEN_REUSE_DETECTED",
            user_id=user_id,
            ip_address=client_ip,
            details="Revoked refresh token was presented. All active sessions invalidated for safety."
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Security violation: Refresh token has been revoked. Please sign in again.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if stored_rt.expires_at < datetime.utcnow():
        stored_rt.revoked = True
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token has expired. Please sign in again.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # ROTATE: Revoke the old token
    stored_rt.revoked = True

    # Issue brand new access and refresh tokens
    new_access_token = create_access_token(data={
        "sub": str(user.id),
        "email": user.email,
        "role": user.role.value,
        "must_change_password": user.must_change_password
    })
    new_refresh_token = create_refresh_token(data={"sub": str(user.id)})
    _store_refresh_token(db, new_refresh_token, user.id)

    db.commit()

    log_audit_event(
        db=db,
        action="TOKEN_REFRESH",
        user_id=user.id,
        user_email=user.email,
        ip_address=client_ip,
        details="Refresh token rotated successfully."
    )

    return Token(
        access_token=new_access_token,
        refresh_token=new_refresh_token,
        must_change_password=user.must_change_password
    )


@router.post("/logout")
async def logout(
    request: LogoutRequest,
    req: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Logout user and invalidate their refresh tokens
    """
    client_ip = req.client.host if req.client else "unknown"

    if request.refresh_token:
        # Revoke specific refresh token
        db.query(RefreshToken).filter(RefreshToken.token == request.refresh_token).update({"revoked": True})
    else:
        # Revoke all active refresh tokens for this user
        db.query(RefreshToken).filter(
            RefreshToken.user_id == current_user.id,
            RefreshToken.revoked == False
        ).update({"revoked": True})

    db.commit()

    log_audit_event(
        db=db,
        action="LOGOUT",
        user_id=current_user.id,
        user_email=current_user.email,
        ip_address=client_ip,
        details="User logged out; active refresh tokens invalidated."
    )

    return {"message": "Logged out successfully"}


@router.post("/set-initial-password")
async def set_initial_password(
    request: InitialPasswordSetupRequest,
    req: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    First-login password setup:
    Students who log in with their printed 6-digit passcode must set their permanent password.
    This retires the 6-digit passcode so it can never be used again.
    """
    client_ip = req.client.host if req.client else "unknown"

    if len(request.new_password) < 8:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password must be at least 8 characters long."
        )

    current_user.password_hash = get_password_hash(request.new_password)
    current_user.must_change_password = False
    # Retire the temporary passcode
    current_user.passcode_hash = None
    current_user.passcode = None

    db.commit()

    log_audit_event(
        db=db,
        action="PASSWORD_SETUP",
        user_id=current_user.id,
        user_email=current_user.email,
        ip_address=client_ip,
        details="Student set personal password on first login. Printed passcode retired."
    )

    return {"message": "Password set successfully. You can now use your new password."}


@router.post("/change-password")
async def change_password(
    request: ChangePasswordRequest,
    req: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Change password for authenticated user
    """
    client_ip = req.client.host if req.client else "unknown"

    if not verify_password(request.old_password, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Incorrect old password"
        )

    if len(request.new_password) < 8:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password must be at least 8 characters long."
        )

    current_user.password_hash = get_password_hash(request.new_password)
    current_user.must_change_password = False
    db.commit()

    log_audit_event(
        db=db,
        action="PASSWORD_CHANGE",
        user_id=current_user.id,
        user_email=current_user.email,
        ip_address=client_ip,
        details="User changed password."
    )

    return {"message": "Password changed successfully"}
