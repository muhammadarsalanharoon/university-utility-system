"""Resource Models (Library & Project Resources)"""

from sqlalchemy import Column, Integer, String, ForeignKey, DateTime, Text, Float, Enum as SQLEnum
from sqlalchemy.orm import relationship
from datetime import datetime
import enum

from app.database import Base


class ResourceType(str, enum.Enum):
    """Resource type enumeration"""
    BOOK = "book"
    PROJECT_TOOL = "project_tool"
    COMPONENT = "component"
    OTHER = "other"


class Resource(Base):
    """Library and project resource model"""
    __tablename__ = "resources"
    
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), nullable=False)
    type = Column(SQLEnum(ResourceType), nullable=False)
    
    # Book-specific fields
    isbn = Column(String(20), nullable=True, unique=True)
    author = Column(String(255), nullable=True)
    
    # General fields
    description = Column(Text, nullable=True)
    location = Column(String(255), nullable=True)
    
    # Quantity tracking
    quantity = Column(Integer, nullable=False, default=1)
    available_qty = Column(Integer, nullable=False, default=1)
    
    # Image
    image_url = Column(String(500), nullable=True)
    
    # Timestamps
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Relationships
    loans = relationship("ResourceLoan", back_populates="resource")
    
    def __repr__(self):
        return f"<Resource {self.name} ({self.type}) - {self.available_qty}/{self.quantity} available>"


class ResourceLoan(Base):
    """Resource loan/borrow record model"""
    __tablename__ = "resource_loans"
    
    id = Column(Integer, primary_key=True, index=True)
    
    # Resource relationship
    resource_id = Column(Integer, ForeignKey("resources.id"), nullable=False, index=True)
    resource = relationship("Resource", back_populates="loans")
    
    # Student relationship
    student_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    student = relationship("User", back_populates="resource_loans")
    
    # Loan details
    issued_at = Column(DateTime, default=datetime.utcnow, index=True)
    due_date = Column(DateTime, nullable=False, index=True)
    returned_at = Column(DateTime, nullable=True, index=True)
    
    # Fine calculation
    fine_amount = Column(Float, default=0.0)
    fine_paid = Column(Float, default=0.0)
    
    # Notes
    notes = Column(Text, nullable=True)
    
    # Timestamps
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    @property
    def is_overdue(self) -> bool:
        """Check if loan is overdue"""
        if self.returned_at:
            return False
        return datetime.utcnow() > self.due_date

    @property
    def resource_name(self):
        return self.resource.name if self.resource else None

    @property
    def resource_author(self):
        return self.resource.author if self.resource else None

    @property
    def student_name(self):
        return self.student.name if self.student else None

    @property
    def student_roll(self):
        return self.student.student_id if self.student else None

    def __repr__(self):
        return f"<ResourceLoan Resource:{self.resource_id} Student:{self.student_id}>"
