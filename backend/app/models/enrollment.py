"""Enrollment Model"""

from sqlalchemy import Column, Integer, String, ForeignKey, UniqueConstraint
from sqlalchemy.orm import relationship

from app.database import Base


class Enrollment(Base):
    """Student-Subject enrollment model"""
    __tablename__ = "enrollments"
    __table_args__ = (
        UniqueConstraint('student_id', 'subject_id', name='unique_student_subject'),
    )
    
    id = Column(Integer, primary_key=True, index=True)
    
    # Student relationship
    student_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    student = relationship("User", back_populates="enrollments")
    
    # Subject relationship
    subject_id = Column(Integer, ForeignKey("subjects.id"), nullable=False)
    subject = relationship("Subject", back_populates="enrollments")
    
    # Academic year
    academic_year = Column(String(20), nullable=False)  # e.g., "2025-2026"
    
    def __repr__(self):
        return f"<Enrollment Student:{self.student_id} Subject:{self.subject_id}>"
