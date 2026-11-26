"""User Model"""

from sqlalchemy import Column, Integer, String, ForeignKey, DateTime, Text, Boolean, Enum as SQLEnum
from sqlalchemy.orm import relationship
from datetime import datetime
import enum

from app.database import Base


class UserRole(str, enum.Enum):
    """User role enumeration"""
    SUPER_ADMIN = "super_admin"
    HOD = "hod"
    LECTURER = "lecturer"
    STUDENT = "student"
    LAB_TECHNICIAN = "lab_technician"
    LIBRARIAN = "librarian"


class User(Base):
    """User model for all system users"""
    __tablename__ = "users"
    
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), nullable=False)
    email = Column(String(255), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    role = Column(SQLEnum(UserRole), nullable=False, default=UserRole.STUDENT)
    
    # Student-specific fields
    student_id = Column(String(50), unique=True, nullable=True, index=True)
    
    # Department relationship
    department_id = Column(Integer, ForeignKey("departments.id"), nullable=True, index=True)
    department_name = Column(String(255), nullable=True)  # For free-text entry during registration
    department_rel = relationship("Department", back_populates="users", foreign_keys=[department_id])
    
    # Face recognition
    photo_url = Column(String(500), nullable=True)
    face_encoding = Column(Text, nullable=True)  # Stored as JSON string
    
    # Credentials & Security
    internal_id = Column(String(100), unique=True, nullable=True, index=True)
    passcode = Column(String(255), nullable=True)  # Deprecated legacy column
    passcode_hash = Column(String(255), nullable=True)  # Bcrypt hash of passcode
    must_change_password = Column(Boolean, default=False, nullable=False)
    failed_login_attempts = Column(Integer, default=0, nullable=False)
    locked_until = Column(DateTime, nullable=True)
    
    # Identity & Academic Info
    father_name = Column(String(255), nullable=True)
    cnic = Column(String(20), unique=True, nullable=True, index=True)
    batch_id = Column(Integer, ForeignKey("batches.id"), nullable=True, index=True)
    section_id = Column(Integer, ForeignKey("sections.id"), nullable=True, index=True)
    
    batch = relationship("Batch", back_populates="users")
    section = relationship("Section", back_populates="users")
    
    # Contact
    phone = Column(String(20), nullable=True)
    
    # Timestamps
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Relationships
    attendances = relationship("Attendance", back_populates="student", foreign_keys="Attendance.student_id")
    equipment_bookings = relationship("EquipmentBooking", back_populates="user", foreign_keys="EquipmentBooking.user_id")
    resource_loans = relationship("ResourceLoan", back_populates="student")
    notifications = relationship("Notification", back_populates="user", cascade="all, delete-orphan")
    taught_subjects = relationship("Subject", back_populates="lecturer")
    enrollments = relationship("Enrollment", back_populates="student", cascade="all, delete-orphan")
    
    @property
    def has_passcode(self) -> bool:
        return bool(self.passcode_hash or self.passcode)

    def __repr__(self):
        return f"<User {self.email} ({self.role})>"
