"""Academic Models for Batches, Sections, and Timetables"""

from sqlalchemy import Column, Integer, String, ForeignKey, DateTime
from sqlalchemy.orm import relationship
from datetime import datetime

from app.database import Base
from app.models.department import Department  # noqa: F401 – imported so it's part of metadata


class Batch(Base):
    """Batch model (e.g., Batch 10)"""
    __tablename__ = "batches"
    
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), unique=True, index=True, nullable=False)
    description = Column(String(255), nullable=True)
    
    # Relationships
    sections = relationship("Section", back_populates="batch", cascade="all, delete-orphan")
    users = relationship("User", back_populates="batch")
    
    def __repr__(self):
        return f"<Batch {self.name}>"


class Section(Base):
    """Section model (e.g., Section A) within a Batch"""
    __tablename__ = "sections"
    
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(50), nullable=False)
    batch_id = Column(Integer, ForeignKey("batches.id"), nullable=False)
    
    # Relationships
    batch = relationship("Batch", back_populates="sections")
    timetables = relationship("Timetable", back_populates="section", cascade="all, delete-orphan")
    users = relationship("User", back_populates="section")
    
    def __repr__(self):
        return f"<Section {self.name} of Batch {self.batch_id}>"


class Timetable(Base):
    """Timetable model for uploading PDFs, DOCs, Excels per section"""
    __tablename__ = "timetables"
    
    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(255), nullable=False)
    file_path = Column(String(500), nullable=False)  # Path to stored file
    section_id = Column(Integer, ForeignKey("sections.id"), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    
    # Relationships
    section = relationship("Section", back_populates="timetables")
    
    def __repr__(self):
        return f"<Timetable {self.title}>"
