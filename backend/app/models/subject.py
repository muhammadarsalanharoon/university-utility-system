"""Subject Model"""

from sqlalchemy import Column, Integer, String, ForeignKey
from sqlalchemy.orm import relationship

from app.database import Base


class Subject(Base):
    """Subject/Course model"""
    __tablename__ = "subjects"
    
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), nullable=False)
    code = Column(String(20), unique=True, nullable=False, index=True)
    semester = Column(Integer, nullable=False)
    
    # Department relationship
    department_id = Column(Integer, ForeignKey("departments.id"), nullable=False)
    department = relationship("Department", back_populates="subjects")
    
    # Lecturer relationship
    lecturer_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    lecturer = relationship("User", back_populates="taught_subjects")
    
    # Relationships
    enrollments = relationship("Enrollment", back_populates="subject")
    sessions = relationship("Session", back_populates="subject")
    
    def __repr__(self):
        return f"<Subject {self.code} - {self.name}>"
