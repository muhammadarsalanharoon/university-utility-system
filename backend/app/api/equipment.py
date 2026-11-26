"""Equipment API Routes"""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List
from datetime import datetime

from app.database import get_db
from app.schemas.equipment import (
    EquipmentCreate,
    EquipmentUpdate,
    EquipmentResponse,
    BookingCreate,
    BookingUpdate,
    BookingResponse,
)
from app.models.equipment import Equipment, EquipmentBooking, BookingStatus
from app.models.user import User, UserRole
from app.models.notification import NotificationType
from app.api.deps import get_current_user, require_role
from app.services.notification_service import create_notification

router = APIRouter(prefix="/equipment", tags=["Equipment"])


@router.get("/", response_model=List[EquipmentResponse])
async def list_equipment(
    skip: int = 0,
    limit: int = 100,
    category: str = None,
    available_only: bool = False,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    List all equipment
    
    - **category**: Filter by category
    - **available_only**: Show only available equipment
    """
    query = db.query(Equipment)
    
    if category:
        query = query.filter(Equipment.category == category)
    
    if available_only:
        query = query.filter(Equipment.available_qty > 0)
    
    equipment_list = query.offset(skip).limit(limit).all()
    return equipment_list


@router.post("/", response_model=EquipmentResponse, status_code=status.HTTP_201_CREATED)
async def create_equipment(
    equipment_data: EquipmentCreate,
    current_user: User = Depends(require_role(UserRole.SUPER_ADMIN, UserRole.LAB_TECHNICIAN)),
    db: Session = Depends(get_db)
):
    """Create new equipment (Admin/Technician only)"""
    new_equipment = Equipment(
        name=equipment_data.name,
        description=equipment_data.description,
        category=equipment_data.category,
        quantity=equipment_data.quantity,
        available_qty=equipment_data.quantity,
        condition=equipment_data.condition,
        image_url=equipment_data.image_url,
    )
    
    db.add(new_equipment)
    db.commit()
    db.refresh(new_equipment)
    
    return new_equipment


@router.get("/{equipment_id}", response_model=EquipmentResponse)
async def get_equipment(
    equipment_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Get equipment details"""
    equipment = db.query(Equipment).filter(Equipment.id == equipment_id).first()
    
    if not equipment:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Equipment not found"
        )
    
    return equipment


@router.post("/{equipment_id}/book", response_model=BookingResponse, status_code=status.HTTP_201_CREATED)
async def create_booking(
    equipment_id: int,
    booking_data: BookingCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Create equipment booking request
    
    Checks for time slot conflicts
    """
    # Verify equipment exists
    equipment = db.query(Equipment).filter(Equipment.id == equipment_id).first()
    
    if not equipment:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Equipment not found"
        )
    
    # Check for overlapping bookings
    overlapping = db.query(EquipmentBooking).filter(
        EquipmentBooking.equipment_id == equipment_id,
        EquipmentBooking.status.in_([BookingStatus.PENDING, BookingStatus.APPROVED]),
        EquipmentBooking.start_time < booking_data.end_time,
        EquipmentBooking.end_time > booking_data.start_time
    ).first()
    
    if overlapping:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Time slot already booked"
        )
    
    # Create booking
    new_booking = EquipmentBooking(
        equipment_id=equipment_id,
        user_id=current_user.id,
        start_time=booking_data.start_time,
        end_time=booking_data.end_time,
        purpose=booking_data.purpose,
        status=BookingStatus.PENDING
    )
    
    db.add(new_booking)
    db.commit()
    db.refresh(new_booking)
    
    return new_booking


@router.get("/bookings/", response_model=List[BookingResponse])
async def list_bookings(
    skip: int = 0,
    limit: int = 100,
    status_filter: BookingStatus = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    List bookings
    
    Students see their own bookings
    Admins/Technicians see all bookings
    """
    query = db.query(EquipmentBooking)
    
    # Filter by user role
    if current_user.role == UserRole.STUDENT:
        query = query.filter(EquipmentBooking.user_id == current_user.id)
    
    if status_filter:
        query = query.filter(EquipmentBooking.status == status_filter)
    
    bookings = query.order_by(EquipmentBooking.created_at.desc()).offset(skip).limit(limit).all()
    return bookings


@router.patch("/bookings/{booking_id}/approve", response_model=BookingResponse)
async def approve_booking(
    booking_id: int,
    update_data: BookingUpdate,
    current_user: User = Depends(require_role(UserRole.SUPER_ADMIN, UserRole.LAB_TECHNICIAN, UserRole.HOD)),
    db: Session = Depends(get_db)
):
    """Approve or reject booking (Admin/Technician/HOD only)"""
    booking = db.query(EquipmentBooking).filter(EquipmentBooking.id == booking_id).first()
    
    if not booking:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Booking not found"
        )
    
    booking.status = update_data.status
    booking.approved_by = current_user.id
    booking.approved_at = datetime.utcnow()
    
    if update_data.status == BookingStatus.REJECTED:
        booking.rejection_reason = update_data.rejection_reason
    
    # Update equipment availability
    equipment = db.query(Equipment).filter(Equipment.id == booking.equipment_id).first()
    
    if update_data.status == BookingStatus.APPROVED:
        if equipment.available_qty <= 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No units currently available for this equipment"
            )
        equipment.available_qty -= 1
        create_notification(
            db=db,
            user_id=booking.user_id,
            title="Equipment Booking Approved",
            message=f"Your booking for '{equipment.name}' ({booking.start_time.strftime('%Y-%m-%d %H:%M')}) has been approved.",
            type=NotificationType.BOOKING_APPROVED,
            event_key=f"booking_approved_{booking.id}"
        )
    elif update_data.status == BookingStatus.REJECTED:
        create_notification(
            db=db,
            user_id=booking.user_id,
            title="Equipment Booking Rejected",
            message=f"Your booking for '{equipment.name}' was rejected. Reason: {update_data.rejection_reason or 'No reason provided'}",
            type=NotificationType.BOOKING_REJECTED,
            event_key=f"booking_rejected_{booking.id}"
        )
    
    db.commit()
    db.refresh(booking)
    
    return booking


@router.post("/bookings/{booking_id}/return", status_code=status.HTTP_200_OK)
async def return_equipment(
    booking_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Mark equipment as returned"""
    from app.models.equipment import UsageLog
    
    booking = db.query(EquipmentBooking).filter(EquipmentBooking.id == booking_id).first()
    
    if not booking:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Booking not found"
        )
    
    # Update booking status
    booking.status = BookingStatus.COMPLETED
    
    # Create usage log
    usage_log = UsageLog(
        booking_id=booking_id,
        returned_at=datetime.utcnow()
    )
    
    db.add(usage_log)
    
    # Update equipment availability
    equipment = db.query(Equipment).filter(Equipment.id == booking.equipment_id).first()
    equipment.available_qty = min(equipment.quantity, equipment.available_qty + 1)
    
    db.commit()
    
    return {"message": "Equipment returned successfully"}
