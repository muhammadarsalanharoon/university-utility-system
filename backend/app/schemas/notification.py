"""Notification and System Settings Schemas"""

from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime

from app.models.notification import NotificationType


class NotificationResponse(BaseModel):
    """Schema for notification item"""
    id: int
    user_id: int
    title: str
    message: str
    type: NotificationType
    is_read: bool
    created_at: datetime
    read_at: Optional[datetime] = None
    event_key: Optional[str] = None

    class Config:
        from_attributes = True


class NotificationUnreadCountResponse(BaseModel):
    """Schema for unread notification count"""
    unread_count: int


class AttendanceThresholdUpdate(BaseModel):
    """Schema for updating system attendance threshold"""
    threshold: float = Field(..., ge=1.0, le=100.0, description="Attendance threshold percentage (1 to 100)")


class AttendanceThresholdResponse(BaseModel):
    """Schema for attendance threshold response"""
    threshold: float
    message: Optional[str] = None
