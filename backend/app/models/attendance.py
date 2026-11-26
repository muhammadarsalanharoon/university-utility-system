"""Attendance Model"""

from sqlalchemy import Column, Integer, String, Float, ForeignKey, DateTime, Enum as SQLEnum, UniqueConstraint
from sqlalchemy.orm import relationship
from datetime import datetime
import enum

from app.database import Base


class AttendanceStatus(str, enum.Enum):
    """Attendance status enumeration"""
    PRESENT = "present"
    ABSENT = "absent"
    LATE = "late"
    NEEDS_REVIEW = "needs_review"


class AttendanceMethod(str, enum.Enum):
    """Attendance marking method"""
    QR_CODE = "qr_code"
    FACE_RECOGNITION = "face_recognition"
    MANUAL = "manual"


class Attendance(Base):
    """Attendance record model"""
    __tablename__ = "attendances"
    __table_args__ = (
        UniqueConstraint('session_id', 'student_id', name='unique_session_student'),
    )
    
    id = Column(Integer, primary_key=True, index=True)
    
    # Session relationship
    session_id = Column(Integer, ForeignKey("sessions.id"), nullable=False, index=True)
    session = relationship("Session", back_populates="attendances")
    
    # Student relationship
    student_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    student = relationship("User", back_populates="attendances", foreign_keys=[student_id])
    
    # Attendance details
    status = Column(SQLEnum(AttendanceStatus), nullable=False, default=AttendanceStatus.PRESENT, index=True)
    method = Column(SQLEnum(AttendanceMethod), nullable=False)
    
    # Telemetry and anti-cheat validation
    gps_accuracy = Column(Float, nullable=True)  # Accuracy in meters
    distance = Column(Float, nullable=True)      # Distance in meters from classroom
    ip_address = Column(String(45), nullable=True)
    device_id = Column(String(100), nullable=True, index=True)
    
    # Review workflow
    review_reason = Column(String(255), nullable=True)
    reviewed_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    reviewed_at = Column(DateTime, nullable=True)
    reviewer = relationship("User", foreign_keys=[reviewed_by])
    
    # Manual marking reason
    manual_reason = Column(String(255), nullable=True)
    
    # Timestamp
    marked_at = Column(DateTime, default=datetime.utcnow, index=True)
    
    def __repr__(self):
        return f"<Attendance Session:{self.session_id} Student:{self.student_id} - {self.status}>"
