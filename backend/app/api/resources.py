"""Resource (Library) API Routes"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List
from datetime import datetime, timedelta

from app.database import get_db
from app.schemas.resource import (
    ResourceCreate,
    ResourceUpdate,
    ResourceResponse,
    LoanCreate,
    LoanReturn,
    LoanResponse,
)
from app.models.resource import Resource, ResourceLoan
from app.models.user import User, UserRole
from app.api.deps import get_current_user, require_role

router = APIRouter(prefix="/resources", tags=["Resources"])


@router.get("/", response_model=List[ResourceResponse])
async def list_resources(
    skip: int = 0,
    limit: int = 100,
    search: str = None,
    available_only: bool = False,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    List all resources (books, tools, etc.)
    
    - **search**: Search by name, author, or ISBN
    - **available_only**: Show only available resources
    """
    query = db.query(Resource)
    
    if search:
        search_filter = f"%{search}%"
        query = query.filter(
            (Resource.name.ilike(search_filter)) |
            (Resource.author.ilike(search_filter)) |
            (Resource.isbn.ilike(search_filter))
        )
    
    if available_only:
        query = query.filter(Resource.available_qty > 0)
    
    resources = query.offset(skip).limit(limit).all()
    return resources


@router.post("/", response_model=ResourceResponse, status_code=status.HTTP_201_CREATED)
async def create_resource(
    resource_data: ResourceCreate,
    current_user: User = Depends(require_role(UserRole.SUPER_ADMIN, UserRole.LIBRARIAN)),
    db: Session = Depends(get_db)
):
    """Create new resource (Admin/Librarian only)"""
    new_resource = Resource(
        name=resource_data.name,
        type=resource_data.type,
        isbn=resource_data.isbn,
        author=resource_data.author,
        description=resource_data.description,
        location=resource_data.location,
        quantity=resource_data.quantity,
        available_qty=resource_data.quantity,
        image_url=resource_data.image_url,
    )
    
    db.add(new_resource)
    db.commit()
    db.refresh(new_resource)
    
    return new_resource


@router.post("/{resource_id}/issue", response_model=LoanResponse, status_code=status.HTTP_201_CREATED)
async def issue_resource(
    resource_id: int,
    loan_data: LoanCreate,
    current_user: User = Depends(require_role(UserRole.SUPER_ADMIN, UserRole.LIBRARIAN)),
    db: Session = Depends(get_db)
):
    """Issue resource to student (Librarian/Admin only)"""
    # Verify resource exists and is available
    resource = db.query(Resource).filter(Resource.id == resource_id).first()
    
    if not resource:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Resource not found"
        )
    
    if resource.available_qty <= 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Resource not available"
        )
    
    # Create loan
    new_loan = ResourceLoan(
        resource_id=resource_id,
        student_id=loan_data.student_id,
        due_date=loan_data.due_date
    )
    
    # Update resource availability
    resource.available_qty -= 1
    
    db.add(new_loan)
    db.commit()
    db.refresh(new_loan)
    
    return new_loan


@router.post("/loans/{loan_id}/return", response_model=LoanResponse)
async def return_resource(
    loan_id: int,
    return_data: LoanReturn,
    current_user: User = Depends(require_role(UserRole.SUPER_ADMIN, UserRole.LIBRARIAN)),
    db: Session = Depends(get_db)
):
    """Return borrowed resource (Librarian/Admin only)"""
    loan = db.query(ResourceLoan).filter(ResourceLoan.id == loan_id).first()
    
    if not loan:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Loan not found"
        )
    
    if loan.returned_at:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Resource already returned"
        )
    
    # Calculate fine if overdue (Rs. 5 per day)
    if loan.due_date and datetime.utcnow() > loan.due_date:
        days_overdue = (datetime.utcnow() - loan.due_date).days
        if days_overdue > 0:
            loan.fine_amount = days_overdue * 5.0
    
    # Mark as returned
    loan.returned_at = datetime.utcnow()
    loan.notes = return_data.notes
    
    # Update resource availability
    resource = db.query(Resource).filter(Resource.id == loan.resource_id).first()
    resource.available_qty = min(resource.quantity, resource.available_qty + 1)
    
    db.commit()
    db.refresh(loan)
    
    return loan


@router.post("/{resource_id}/borrow", response_model=LoanResponse, status_code=status.HTTP_201_CREATED)
async def borrow_resource_self(
    resource_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Allow an authenticated user (e.g. student/lecturer) to borrow an available book for 14 days."""
    resource = db.query(Resource).filter(Resource.id == resource_id).first()
    if not resource:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resource not found")
    if resource.available_qty <= 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No copies available")

    existing_active = db.query(ResourceLoan).filter(
        ResourceLoan.resource_id == resource_id,
        ResourceLoan.student_id == current_user.id,
        ResourceLoan.returned_at.is_(None),
    ).first()
    if existing_active:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="You already have an active loan for this item")

    new_loan = ResourceLoan(
        resource_id=resource_id,
        student_id=current_user.id,
        due_date=datetime.utcnow() + timedelta(days=14),
    )
    resource.available_qty -= 1
    db.add(new_loan)
    db.commit()
    db.refresh(new_loan)
    return new_loan


@router.get("/loans/all", response_model=List[LoanResponse])
async def list_all_loans(
    skip: int = 0,
    limit: int = 100,
    active_only: bool = False,
    current_user: User = Depends(require_role(UserRole.SUPER_ADMIN, UserRole.LIBRARIAN, UserRole.HOD)),
    db: Session = Depends(get_db)
):
    """List all resource loans (Librarian/Admin/HOD only)"""
    query = db.query(ResourceLoan)
    if active_only:
        query = query.filter(ResourceLoan.returned_at.is_(None))
    return query.order_by(ResourceLoan.issued_at.desc()).offset(skip).limit(limit).all()


@router.get("/loans/overdue", response_model=List[LoanResponse])
async def list_overdue_loans(
    skip: int = 0,
    limit: int = 100,
    current_user: User = Depends(require_role(UserRole.SUPER_ADMIN, UserRole.LIBRARIAN)),
    db: Session = Depends(get_db)
):
    """List all overdue loans (Librarian/Admin only)"""
    overdue_loans = db.query(ResourceLoan).filter(
        ResourceLoan.returned_at.is_(None),
        ResourceLoan.due_date < datetime.utcnow()
    ).offset(skip).limit(limit).all()
    
    return overdue_loans


@router.get("/loans/student/{student_id}", response_model=List[LoanResponse])
async def get_student_loans(
    student_id: int,
    skip: int = 0,
    limit: int = 100,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get loan history for a student
    
    Students can only view their own loans
    """
    # Authorization check
    if current_user.role == UserRole.STUDENT and current_user.id != student_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only view your own loans"
        )
    
    loans = db.query(ResourceLoan).filter(ResourceLoan.student_id == student_id).offset(skip).limit(limit).all()
    return loans
