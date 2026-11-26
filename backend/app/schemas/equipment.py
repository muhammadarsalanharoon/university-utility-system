"""Equipment Schemas"""

from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime

from app.models.equipment import EquipmentCondition, BookingStatus


class EquipmentCreate(BaseModel):
    """Schema for creating equipment"""
    name: str = Field(..., min_length=1, max_length=255)
    description: Optional[str] = None
    category: Optional[str] = None
    quantity: int = Field(1, ge=1)
    condition: EquipmentCondition = EquipmentCondition.GOOD
    image_url: Optional[str] = None


class EquipmentUpdate(BaseModel):
    """Schema for updating equipment"""
    name: Optional[str] = Field(None, min_length=1, max_length=255)
    description: Optional[str] = None
    category: Optional[str] = None
    quantity: Optional[int] = Field(None, ge=1)
    available_qty: Optional[int] = Field(None, ge=0)
    condition: Optional[EquipmentCondition] = None
    image_url: Optional[str] = None


class EquipmentResponse(BaseModel):
    """Schema for equipment response"""
    id: int
    name: str
    description: Optional[str]
    category: Optional[str]
    quantity: int
    available_qty: int
    condition: EquipmentCondition
    qr_code: Optional[str]
    image_url: Optional[str]
    created_at: datetime
    
    class Config:
        from_attributes = True


class BookingCreate(BaseModel):
    """Schema for creating equipment booking"""
    equipment_id: int
    start_time: datetime
    end_time: datetime
    purpose: Optional[str] = None


class BookingUpdate(BaseModel):
    """Schema for updating booking status"""
    status: BookingStatus
    rejection_reason: Optional[str] = None


class BookingResponse(BaseModel):
    """Schema for booking response"""
    id: int
    equipment_id: int
    user_id: int
    equipment_name: Optional[str] = None
    user_name: Optional[str] = None
    student_roll: Optional[str] = None
    start_time: datetime
    end_time: datetime
    status: BookingStatus
    approved_by: Optional[int]
    approved_at: Optional[datetime]
    rejection_reason: Optional[str]
    purpose: Optional[str]
    created_at: datetime
    
    class Config:
        from_attributes = True
