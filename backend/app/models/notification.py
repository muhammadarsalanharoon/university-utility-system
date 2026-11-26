"""Notification Model"""

from sqlalchemy import Column, Integer, String, ForeignKey, DateTime, Text, Boolean, Enum as SQLEnum
from sqlalchemy.orm import relationship
from datetime import datetime
import enum

from app.database import Base


class NotificationType(str, enum.Enum):
    """Notification type enumeration"""
    ATTENDANCE_ALERT = "attendance_alert"
    BOOKING_APPROVED = "booking_approved"
    BOOKING_REJECTED = "booking_rejected"
    RESOURCE_AVAILABLE = "resource_available"
    RETURN_REMINDER = "return_reminder"
    FINE_NOTICE = "fine_notice"
    GENERAL = "general"
    BOOK_OVERDUE = "book_overdue"
    TIMETABLE_UPLOADED = "timetable_uploaded"


class Notification(Base):
    """System notification model"""
    __tablename__ = "notifications"
    
    id = Column(Integer, primary_key=True, index=True)
    
    # User relationship
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    user = relationship("User", back_populates="notifications")
    
    # Notification details
    title = Column(String(255), nullable=False)
    message = Column(Text, nullable=False)
    type = Column(SQLEnum(NotificationType), nullable=False, default=NotificationType.GENERAL, index=True)
    
    # Idempotency and de-duplication key
    event_key = Column(String(255), index=True, nullable=True)
    
    # Status
    is_read = Column(Boolean, default=False, index=True)
    
    # Timestamps
    created_at = Column(DateTime, default=datetime.utcnow, index=True)
    read_at = Column(DateTime, nullable=True)
    
    def __repr__(self):
        return f"<Notification {self.type} - User:{self.user_id}>"
