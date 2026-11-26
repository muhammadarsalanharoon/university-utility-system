"""User Management API Routes"""

from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File, Request
from sqlalchemy.orm import Session
from datetime import datetime
import time
import pandas as pd
import io
from typing import List, Optional

from app.database import get_db
from app.schemas.user import UserResponse, UserUpdate, StudentCredentialResponse
from app.models.user import User, UserRole
from app.api.deps import get_current_user, require_role
from app.core.security import (
    get_password_hash,
    generate_secure_passcode,
    generate_internal_id,
    hash_passcode,
)
from app.core.upload_validator import (
    validate_file_upload,
    EXCEL_ALLOWED_EXTENSIONS,
    EXCEL_ALLOWED_MIME_TYPES,
)
from app.services.audit import log_audit_event

router = APIRouter(prefix="/users", tags=["Users"])


@router.get("/me", response_model=UserResponse)
async def get_current_user_info(current_user: User = Depends(get_current_user)):
    """Get current authenticated user's information"""
    # Plain passcode is never returned
    current_user.passcode = None
    return current_user


@router.put("/me", response_model=UserResponse)
async def update_current_user(
    user_update: UserUpdate,
    req: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Update current user's information"""
    client_ip = req.client.host if req.client else "unknown"

    if user_update.name is not None:
        current_user.name = user_update.name
    if user_update.phone is not None:
        current_user.phone = user_update.phone
    if user_update.department_id is not None:
        current_user.department_id = user_update.department_id
    if user_update.photo_url is not None:
        current_user.photo_url = user_update.photo_url
    
    db.commit()
    db.refresh(current_user)

    log_audit_event(
        db=db,
        action="USER_UPDATE",
        user_id=current_user.id,
        user_email=current_user.email,
        target_type="User",
        target_id=str(current_user.id),
        ip_address=client_ip,
        details="User updated profile information"
    )
    
    current_user.passcode = None
    return current_user


@router.get("/", response_model=List[UserResponse])
async def list_users(
    skip: int = 0,
    limit: int = 100,
    role: Optional[UserRole] = None,
    batch_id: Optional[int] = None,
    section_id: Optional[int] = None,
    current_user: User = Depends(require_role(UserRole.SUPER_ADMIN, UserRole.HOD, UserRole.LECTURER)),
    db: Session = Depends(get_db)
):
    """
    List users with optional filtering. Plain passcodes are never exposed.
    """
    query = db.query(User)
    
    if role:
        query = query.filter(User.role == role)
    if batch_id:
        query = query.filter(User.batch_id == batch_id)
    if section_id:
        query = query.filter(User.section_id == section_id)
    
    users = query.offset(skip).limit(limit).all()
    # Mask plaintext passcodes for security
    for u in users:
        u.passcode = None
    return users


@router.get("/{user_id}", response_model=UserResponse)
async def get_user(
    user_id: int,
    current_user: User = Depends(require_role(UserRole.SUPER_ADMIN, UserRole.HOD, UserRole.LECTURER)),
    db: Session = Depends(get_db)
):
    """Get user by ID (Admin/HOD/Lecturer only)"""
    user = db.query(User).filter(User.id == user_id).first()
    
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )
    
    user.passcode = None
    return user


@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_user(
    user_id: int,
    req: Request,
    current_user: User = Depends(require_role(UserRole.SUPER_ADMIN)),
    db: Session = Depends(get_db)
):
    """Delete a user account (Super Admin only)"""
    client_ip = req.client.host if req.client else "unknown"
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
        
    deleted_email = user.email
    db.delete(user)
    db.commit()

    log_audit_event(
        db=db,
        action="USER_DELETE",
        user_id=current_user.id,
        user_email=current_user.email,
        target_type="User",
        target_id=str(user_id),
        ip_address=client_ip,
        details=f"Admin deleted user account: {deleted_email} (ID: {user_id})"
    )
    return None


@router.post("/generate-credentials", response_model=List[StudentCredentialResponse])
async def generate_student_credentials(
    batch_id: Optional[int] = None,
    section_id: Optional[int] = None,
    req: Request = None,
    current_user: User = Depends(require_role(UserRole.SUPER_ADMIN, UserRole.HOD)),
    db: Session = Depends(get_db)
):
    """
    Generate passcodes and internal IDs using secrets module.
    Stores only the bcrypt hash of the passcode.
    Returns the plain passcode ONCE in this response so ID cards and CSV/Excel can be printed/exported.
    """
    client_ip = req.client.host if req and req.client else "unknown"
    query = db.query(User).filter(User.role == UserRole.STUDENT)
    
    if batch_id:
        query = query.filter(User.batch_id == batch_id)
    if section_id:
        query = query.filter(User.section_id == section_id)
        
    students = query.all()
    timestamp = int(time.time() * 1000)
    response_list = []
    updated_count = 0

    for student in students:
        plain_passcode = None
        needs_update = False

        # 1. Internal ID generation using secrets
        if not student.internal_id:
            roll_prefix = student.student_id or str(student.id)
            student.internal_id = generate_internal_id(roll_prefix, timestamp)
            needs_update = True

        # 2. Passcode generation using secrets & bcrypt hashing
        if not student.passcode_hash:
            plain_passcode = generate_secure_passcode(6)
            student.passcode_hash = hash_passcode(plain_passcode)
            student.passcode = None  # Never store plaintext
            student.must_change_password = True
            needs_update = True
            updated_count += 1

        response_list.append(StudentCredentialResponse(
            id=student.id,
            name=student.name,
            email=student.email,
            student_id=student.student_id,
            internal_id=student.internal_id,
            batch_id=student.batch_id,
            section_id=student.section_id,
            photo_url=student.photo_url,
            passcode=plain_passcode,  # Provided only once if generated
            has_passcode=bool(student.passcode_hash or plain_passcode),
            must_change_password=student.must_change_password,
        ))

    if updated_count > 0:
        db.commit()
        log_audit_event(
            db=db,
            action="PASSCODE_GENERATE",
            user_id=current_user.id,
            user_email=current_user.email,
            target_type="Batch",
            target_id=str(batch_id or section_id or "all"),
            ip_address=client_ip,
            details=f"Generated secure passcodes for {updated_count} students."
        )

    return response_list


@router.post("/{user_id}/reset-passcode", response_model=StudentCredentialResponse)
async def reset_student_passcode(
    user_id: int,
    req: Request,
    current_user: User = Depends(require_role(UserRole.SUPER_ADMIN, UserRole.HOD)),
    db: Session = Depends(get_db)
):
    """
    Reset a student's passcode for ID card reprint.
    Generates a new secure 6-digit passcode using secrets module.
    Stores only the bcrypt hash in DB, and returns plaintext passcode ONCE in this response.
    """
    client_ip = req.client.host if req.client else "unknown"
    student = db.query(User).filter(User.id == user_id, User.role == UserRole.STUDENT).first()
    if not student:
        raise HTTPException(status_code=404, detail="Student not found")

    timestamp = int(time.time() * 1000)
    if not student.internal_id:
        roll_prefix = student.student_id or str(student.id)
        student.internal_id = generate_internal_id(roll_prefix, timestamp)

    # Generate new secure passcode
    plain_passcode = generate_secure_passcode(6)
    student.passcode_hash = hash_passcode(plain_passcode)
    student.passcode = None  # Never store plaintext
    student.must_change_password = True
    student.failed_login_attempts = 0
    student.locked_until = None

    db.commit()
    db.refresh(student)

    log_audit_event(
        db=db,
        action="PASSCODE_RESET",
        user_id=current_user.id,
        user_email=current_user.email,
        target_type="User",
        target_id=str(student.id),
        ip_address=client_ip,
        details=f"Admin reset passcode for student {student.name} ({student.student_id or student.email})"
    )

    return StudentCredentialResponse(
        id=student.id,
        name=student.name,
        email=student.email,
        student_id=student.student_id,
        internal_id=student.internal_id,
        batch_id=student.batch_id,
        section_id=student.section_id,
        photo_url=student.photo_url,
        passcode=plain_passcode,  # Returned once for reprint
        has_passcode=True,
        must_change_password=True,
    )


@router.post("/bulk-import", status_code=status.HTTP_201_CREATED)
async def bulk_import_students(
    file: UploadFile = File(...),
    req: Request = None,
    current_user: User = Depends(require_role(UserRole.SUPER_ADMIN, UserRole.HOD)),
    db: Session = Depends(get_db)
):
    """
    Bulk import students from an XLSX or CSV file.
    Validates file extension, MIME type, and size limit (max 10MB).
    Expected columns: name, email, student_id, password, department, batch_id, section_id
    """
    client_ip = req.client.host if req and req.client else "unknown"

    # Validate file type and size
    await validate_file_upload(
        file=file,
        allowed_extensions=EXCEL_ALLOWED_EXTENSIONS,
        allowed_mime_types=EXCEL_ALLOWED_MIME_TYPES,
        max_size_bytes=10 * 1024 * 1024
    )

    try:
        contents = await file.read()
        if file.filename.endswith('.csv'):
            df = pd.read_csv(io.BytesIO(contents))
        else:
            df = pd.read_excel(io.BytesIO(contents))
            
        # Clean column names
        df.columns = [c.strip().lower() for c in df.columns]
        
        required_cols = {'name', 'email', 'password'}
        if not required_cols.issubset(set(df.columns)):
            raise HTTPException(status_code=400, detail=f"Missing required columns: {required_cols - set(df.columns)}")
            
        imported_count = 0
        errors = []
        
        for index, row in df.iterrows():
            try:
                email = str(row['email']).strip()
                # Check if user exists
                existing = db.query(User).filter(User.email == email).first()
                if existing:
                    errors.append(f"Row {index+2}: User with email {email} already exists")
                    continue
                    
                new_user = User(
                    email=email,
                    name=str(row['name']).strip(),
                    password_hash=get_password_hash(str(row['password'])),
                    role=UserRole.STUDENT,
                    student_id=str(row.get('student_id', '')).strip() if 'student_id' in df.columns else None,
                    department_name=str(row.get('department', '')).strip() if 'department' in df.columns else None,
                    batch_id=int(row['batch_id']) if 'batch_id' in df.columns and pd.notnull(row['batch_id']) else None,
                    section_id=int(row['section_id']) if 'section_id' in df.columns and pd.notnull(row['section_id']) else None,
                    must_change_password=False,
                )
                db.add(new_user)
                imported_count += 1
            except Exception as e:
                errors.append(f"Row {index+2}: {str(e)}")
                
        db.commit()

        log_audit_event(
            db=db,
            action="USER_BULK_IMPORT",
            user_id=current_user.id,
            user_email=current_user.email,
            target_type="User",
            ip_address=client_ip,
            details=f"Bulk imported {imported_count} students from file '{file.filename}'."
        )

        return {
            "message": f"Successfully imported {imported_count} students",
            "imported": imported_count,
            "errors": errors
        }
        
    except HTTPException:
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to process file: {str(e)}")

