"""Resource Schemas"""

from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime

from app.models.resource import ResourceType


class ResourceCreate(BaseModel):
    """Schema for creating a resource"""
    name: str = Field(..., min_length=1, max_length=255)
    type: ResourceType
    isbn: Optional[str] = None
    author: Optional[str] = None
    description: Optional[str] = None
    location: Optional[str] = None
    quantity: int = Field(1, ge=1)
    image_url: Optional[str] = None


class ResourceUpdate(BaseModel):
    """Schema for updating a resource"""
    name: Optional[str] = Field(None, min_length=1, max_length=255)
    description: Optional[str] = None
    location: Optional[str] = None
    quantity: Optional[int] = Field(None, ge=1)
    available_qty: Optional[int] = Field(None, ge=0)
    image_url: Optional[str] = None


class ResourceResponse(BaseModel):
    """Schema for resource response"""
    id: int
    name: str
    type: ResourceType
    isbn: Optional[str]
    author: Optional[str]
    description: Optional[str]
    location: Optional[str]
    quantity: int
    available_qty: int
    image_url: Optional[str]
    created_at: datetime
    
    class Config:
        from_attributes = True


class LoanCreate(BaseModel):
    """Schema for creating a loan"""
    resource_id: int
    student_id: int
    due_date: datetime


class LoanReturn(BaseModel):
    """Schema for returning a loan"""
    notes: Optional[str] = None


class LoanResponse(BaseModel):
    """Schema for loan response"""
    id: int
    resource_id: int
    student_id: int
    resource_name: Optional[str] = None
    resource_author: Optional[str] = None
    student_name: Optional[str] = None
    student_roll: Optional[str] = None
    issued_at: datetime
    due_date: datetime
    returned_at: Optional[datetime]
    fine_amount: float
    fine_paid: float
    notes: Optional[str]
    created_at: datetime
    
    class Config:
        from_attributes = True
