"""Academic API Routes (Batches, Sections, Timetables)"""

from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File, Form
from sqlalchemy.orm import Session
from typing import List, Optional
import os
import shutil
import uuid
from datetime import datetime

from app.database import get_db
from app.schemas.academic import (
    DepartmentCreate, DepartmentResponse,
    BatchCreate, BatchResponse,
    SectionCreate, SectionResponse,
    TimetableResponse,
    SubjectCreate, SubjectResponse
)
from app.models.academic import Department, Batch, Section, Timetable
from app.models.subject import Subject
from app.models.user import User, UserRole
from app.models.notification import NotificationType
from app.api.deps import get_current_user, require_role
from app.config import settings
from app.core.upload_validator import (
    validate_file_upload,
    TIMETABLE_ALLOWED_EXTENSIONS,
    TIMETABLE_ALLOWED_MIME_TYPES,
)
from app.services.audit import log_audit_event
from app.services.notification_service import create_notification

router = APIRouter(prefix="/academic", tags=["Academic"])

# Ensure upload directory exists
UPLOAD_DIR = "uploads/timetables"
os.makedirs(UPLOAD_DIR, exist_ok=True)


# === Departments ===

@router.post("/departments", response_model=DepartmentResponse, status_code=status.HTTP_201_CREATED)
async def create_department(
    dept_data: DepartmentCreate,
    current_user: User = Depends(require_role(UserRole.SUPER_ADMIN)),
    db: Session = Depends(get_db)
):
    """Create a new department (Super Admin only)"""
    existing = db.query(Department).filter(Department.name == dept_data.name).first()
    if existing:
        raise HTTPException(status_code=400, detail="Department already exists")
    
    db_dept = Department(**dept_data.model_dump())
    db.add(db_dept)
    db.commit()
    db.refresh(db_dept)
    return db_dept


@router.get("/departments", response_model=List[DepartmentResponse])
async def get_departments(
    skip: int = 0, limit: int = 100,
    db: Session = Depends(get_db)
):
    """Get all departments"""
    return db.query(Department).offset(skip).limit(limit).all()


@router.delete("/departments/{dept_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_department(
    dept_id: int,
    current_user: User = Depends(require_role(UserRole.SUPER_ADMIN)),
    db: Session = Depends(get_db)
):
    """Delete a department (Super Admin only)"""
    dept = db.query(Department).filter(Department.id == dept_id).first()
    if not dept:
        raise HTTPException(status_code=404, detail="Department not found")
    
    db.delete(dept)
    db.commit()
    return None


# === Batches ===

@router.post("/batches", response_model=BatchResponse, status_code=status.HTTP_201_CREATED)
async def create_batch(
    batch_data: BatchCreate,
    current_user: User = Depends(require_role(UserRole.SUPER_ADMIN)),
    db: Session = Depends(get_db)
):
    """Create a new batch (Super Admin only)"""
    existing = db.query(Batch).filter(Batch.name == batch_data.name).first()
    if existing:
        raise HTTPException(status_code=400, detail="Batch name already exists")
        
    db_batch = Batch(**batch_data.model_dump())
    db.add(db_batch)
    db.commit()
    db.refresh(db_batch)
    return db_batch


@router.delete("/batches/{batch_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_batch(
    batch_id: int,
    current_user: User = Depends(require_role(UserRole.SUPER_ADMIN)),
    db: Session = Depends(get_db)
):
    """Delete a batch (Super Admin only)"""
    batch = db.query(Batch).filter(Batch.id == batch_id).first()
    if not batch:
        raise HTTPException(status_code=404, detail="Batch not found")
    
    db.delete(batch)
    db.commit()
    return None


@router.get("/batches", response_model=List[BatchResponse])
async def get_batches(
    skip: int = 0, limit: int = 100,
    db: Session = Depends(get_db)
):
    """Get all batches"""
    return db.query(Batch).offset(skip).limit(limit).all()


# === Sections ===

@router.post("/sections", response_model=SectionResponse, status_code=status.HTTP_201_CREATED)
async def create_section(
    section_data: SectionCreate,
    current_user: User = Depends(require_role(UserRole.SUPER_ADMIN)),
    db: Session = Depends(get_db)
):
    """Create a new section within a batch (Super Admin only)"""
    batch = db.query(Batch).filter(Batch.id == section_data.batch_id).first()
    if not batch:
        raise HTTPException(status_code=404, detail="Batch not found")
        
    db_section = Section(**section_data.model_dump())
    db.add(db_section)
    db.commit()
    db.refresh(db_section)
    return db_section


@router.get("/sections", response_model=List[SectionResponse])
async def get_sections(
    batch_id: int = None,
    skip: int = 0, limit: int = 100,
    db: Session = Depends(get_db)
):
    """Get sections, optionally filtered by batch"""
    query = db.query(Section)
    if batch_id:
        query = query.filter(Section.batch_id == batch_id)
    return query.offset(skip).limit(limit).all()


@router.delete("/sections/{section_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_section(
    section_id: int,
    current_user: User = Depends(require_role(UserRole.SUPER_ADMIN)),
    db: Session = Depends(get_db)
):
    """Delete a section (Super Admin only)"""
    section = db.query(Section).filter(Section.id == section_id).first()
    if not section:
        raise HTTPException(status_code=404, detail="Section not found")
    
    db.delete(section)
    db.commit()
    return None


# === Timetables ===

@router.post("/timetables", response_model=TimetableResponse, status_code=status.HTTP_201_CREATED)
async def upload_timetable(
    section_id: int = Form(...),
    title: str = Form(...),
    file: UploadFile = File(...),
    current_user: User = Depends(require_role(UserRole.SUPER_ADMIN, UserRole.HOD)),
    db: Session = Depends(get_db)
):
    """Upload a timetable document (PDF, DOCX, XLSX) for a section with type and size validation"""
    # Verify section
    section = db.query(Section).filter(Section.id == section_id).first()
    if not section:
        raise HTTPException(status_code=404, detail="Section not found")

    # Validate file type and size (max 10MB)
    await validate_file_upload(
        file=file,
        allowed_extensions=TIMETABLE_ALLOWED_EXTENSIONS,
        allowed_mime_types=TIMETABLE_ALLOWED_MIME_TYPES,
        max_size_bytes=10 * 1024 * 1024
    )
        
    # Process file
    file_ext = os.path.splitext(file.filename)[1].lower()
        
    # Generate unique filename
    unique_filename = f"{uuid.uuid4()}{file_ext}"
    file_path = os.path.join(UPLOAD_DIR, unique_filename)
    
    # Save file
    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
        
    # Create DB record
    db_timetable = Timetable(
        title=title,
        file_path=file_path.replace("\\", "/"),  # Normalize for URLs
        section_id=section_id
    )
    
    db.add(db_timetable)
    db.commit()
    db.refresh(db_timetable)

    log_audit_event(
        db=db,
        action="TIMETABLE_UPLOAD",
        user_id=current_user.id,
        user_email=current_user.email,
        target_type="Timetable",
        target_id=str(db_timetable.id),
        details=f"Uploaded timetable '{title}' ({file.filename}) for section {section.name} (ID: {section_id})"
    )

    # Notify students in this section
    students = db.query(User).filter(User.section_id == section_id, User.role == UserRole.STUDENT).all()
    for stu in students:
        create_notification(
            db=db,
            user_id=stu.id,
            title=f"New Timetable: {title}",
            message=f"A new timetable '{title}' has been uploaded for your section ({section.name}).",
            type=NotificationType.TIMETABLE_UPLOADED,
            event_key=f"timetable_{db_timetable.id}_{stu.id}"
        )
    
    return db_timetable


@router.get("/my-timetable", response_model=List[TimetableResponse])
async def get_my_timetable(
    skip: int = 0,
    limit: int = 100,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Get timetable(s) assigned to the current student's section"""
    if not current_user.section_id:
        return []
        
    timetables = db.query(Timetable).filter(Timetable.section_id == current_user.section_id).offset(skip).limit(limit).all()
    return timetables


# === Subjects ===

@router.post("/subjects", response_model=SubjectResponse, status_code=status.HTTP_201_CREATED)
async def create_subject(
    subject_data: SubjectCreate,
    current_user: User = Depends(require_role(UserRole.SUPER_ADMIN, UserRole.HOD)),
    db: Session = Depends(get_db)
):
    """Create a new subject (Admin/HOD only)"""
    existing = db.query(Subject).filter(Subject.code == subject_data.code).first()
    if existing:
        raise HTTPException(status_code=400, detail="Subject code already exists")
    
    db_subject = Subject(**subject_data.model_dump())
    db.add(db_subject)
    db.commit()
    db.refresh(db_subject)
    return db_subject


@router.get("/subjects", response_model=List[SubjectResponse])
async def get_subjects(
    department_id: Optional[int] = None,
    skip: int = 0, limit: int = 100,
    db: Session = Depends(get_db)
):
    """Get all subjects, optionally filtered by department"""
    query = db.query(Subject)
    if department_id:
        query = query.filter(Subject.department_id == department_id)
    return query.offset(skip).limit(limit).all()


@router.delete("/subjects/{subject_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_subject(
    subject_id: int,
    current_user: User = Depends(require_role(UserRole.SUPER_ADMIN, UserRole.HOD)),
    db: Session = Depends(get_db)
):
    """Delete a subject (Admin/HOD only)"""
    subject = db.query(Subject).filter(Subject.id == subject_id).first()
    if not subject:
        raise HTTPException(status_code=404, detail="Subject not found")
    
    db.delete(subject)
    db.commit()
    return None
