"""Equipment Models"""

from sqlalchemy import Column, Integer, String, ForeignKey, DateTime, Text, Enum as SQLEnum
from sqlalchemy.orm import relationship
from datetime import datetime
import enum

from app.database import Base


class EquipmentCondition(str, enum.Enum):
    """Equipment condition enumeration"""
    EXCELLENT = "excellent"
    GOOD = "good"
    FAIR = "fair"
    NEEDS_REPAIR = "needs_repair"
    OUT_OF_SERVICE = "out_of_service"


class BookingStatus(str, enum.Enum):
    """Booking status enumeration"""
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"
    COMPLETED = "completed"
    CANCELLED = "cancelled"


class Equipment(Base):
    """Lab equipment model"""
    __tablename__ = "equipment"
    
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    category = Column(String(100), nullable=True)
    
    # Quantity tracking
    quantity = Column(Integer, nullable=False, default=1)
    available_qty = Column(Integer, nullable=False, default=1)
    
    # Condition
    condition = Column(SQLEnum(EquipmentCondition), nullable=False, default=EquipmentCondition.GOOD)
    
    # QR Code
    qr_code = Column(String(500), nullable=True)
    
    # Image
    image_url = Column(String(500), nullable=True)
    
    # Timestamps
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Relationships
    bookings = relationship("EquipmentBooking", back_populates="equipment")
    
    def __repr__(self):
        return f"<Equipment {self.name} - {self.available_qty}/{self.quantity} available>"


class EquipmentBooking(Base):
    """Equipment booking/reservation model"""
    __tablename__ = "equipment_bookings"
    
    id = Column(Integer, primary_key=True, index=True)
    
    # Equipment relationship
    equipment_id = Column(Integer, ForeignKey("equipment.id"), nullable=False, index=True)
    equipment = relationship("Equipment", back_populates="bookings")
    
    # User relationship
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    approved_by = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    
    user = relationship("User", back_populates="equipment_bookings", foreign_keys=[user_id])
    approver = relationship("User", foreign_keys=[approved_by])
    approved_at = Column(DateTime, nullable=True)
    rejection_reason = Column(Text, nullable=True)
    
    # Booking times & status
    start_time = Column(DateTime, nullable=False, default=datetime.utcnow, index=True)
    end_time = Column(DateTime, nullable=False, default=datetime.utcnow)
    status = Column(SQLEnum(BookingStatus), nullable=False, default=BookingStatus.PENDING, index=True)

    # Purpose
    purpose = Column(Text, nullable=True)
    
    # Timestamps
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Relationships
    usage_log = relationship("UsageLog", back_populates="booking", uselist=False)

    @property
    def equipment_name(self):
        return self.equipment.name if self.equipment else None

    @property
    def user_name(self):
        return self.user.name if self.user else None

    @property
    def student_roll(self):
        return self.user.student_id if self.user else None

    def __repr__(self):
        return f"<EquipmentBooking {self.equipment_id} - {self.status}>"


class UsageLog(Base):
    """Equipment usage log model"""
    __tablename__ = "usage_logs"
    
    id = Column(Integer, primary_key=True, index=True)
    
    # Booking relationship
    booking_id = Column(Integer, ForeignKey("equipment_bookings.id"), nullable=False)
    booking = relationship("EquipmentBooking", back_populates="usage_log")
    
    # Return details
    returned_at = Column(DateTime, nullable=True)
    condition_after = Column(SQLEnum(EquipmentCondition), nullable=True)
    notes = Column(Text, nullable=True)
    
    # Timestamps
    created_at = Column(DateTime, default=datetime.utcnow)
    
    def __repr__(self):
        return f"<UsageLog Booking:{self.booking_id}>"
