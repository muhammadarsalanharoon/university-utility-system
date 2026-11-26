"""Session Model"""

from sqlalchemy import Column, Integer, String, ForeignKey, DateTime, Float, Enum as SQLEnum
from sqlalchemy.orm import relationship
from datetime import datetime
import enum

from app.database import Base


class SessionType(str, enum.Enum):
    """Session type enumeration"""
    LECTURE = "lecture"
    LAB = "lab"
    EXAM = "exam"
    TUTORIAL = "tutorial"


class Session(Base):
    """Lecture/Exam session model"""
    __tablename__ = "sessions"
    
    id = Column(Integer, primary_key=True, index=True)
    
    # Subject relationship
    subject_id = Column(Integer, ForeignKey("subjects.id"), nullable=False, index=True)
    subject = relationship("Subject", back_populates="sessions")
    
    # Batch & Section targeting
    batch_id = Column(Integer, ForeignKey("batches.id"), nullable=True, index=True)
    section_id = Column(Integer, ForeignKey("sections.id"), nullable=True, index=True)
    batch = relationship("Batch")
    section = relationship("Section")
    
    # Session details
    type = Column(SQLEnum(SessionType), nullable=False, default=SessionType.LECTURE)
    date = Column(DateTime, nullable=False, index=True)
    start_time = Column(DateTime, nullable=False, index=True)
    end_time = Column(DateTime, nullable=False)
    
    # Location
    room = Column(String(100), nullable=True)
    
    # QR Code for attendance
    qr_code = Column(String(500), nullable=True)  # Base64 encoded QR image
    qr_token = Column(String(255), unique=True, nullable=True)  # Unique token for QR
    qr_expires_at = Column(DateTime, nullable=True)
    
    # Geo-fence for attendance
    geo_lat = Column(Float, nullable=True)
    geo_lng = Column(Float, nullable=True)
    
    # Timestamps
    created_at = Column(DateTime, default=datetime.utcnow)
    
    # Relationships
    attendances = relationship("Attendance", back_populates="session")
    
    def __repr__(self):
        return f"<Session {self.type} - {self.date}>"
