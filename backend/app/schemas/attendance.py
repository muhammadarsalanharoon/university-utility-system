"""Attendance Schemas"""

from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime

from app.models.session import SessionType
from app.models.attendance import AttendanceStatus, AttendanceMethod


class SessionCreate(BaseModel):
    """Schema for creating a session"""
    subject_id: int
    batch_id: Optional[int] = None
    section_id: Optional[int] = None
    type: SessionType = SessionType.LECTURE
    date: datetime
    start_time: datetime
    end_time: datetime
    room: Optional[str] = None
    geo_lat: Optional[float] = None
    geo_lng: Optional[float] = None


class SessionResponse(BaseModel):
    """Schema for session response"""
    id: int
    subject_id: int
    batch_id: Optional[int] = None
    section_id: Optional[int] = None
    type: SessionType
    date: datetime
    start_time: datetime
    end_time: datetime
    room: Optional[str]
    qr_code: Optional[str]
    qr_token: Optional[str]
    qr_expires_at: Optional[datetime]
    geo_lat: Optional[float]
    geo_lng: Optional[float]
    created_at: datetime
    
    class Config:
        from_attributes = True


class SessionQRResponse(BaseModel):
    """Schema for active signed session QR code payload"""
    session_id: int
    qr_token: str
    qr_code: str
    expires_at: datetime
    validity_seconds: int = 30
    refresh_interval_seconds: int = 20


class AttendanceMarkQR(BaseModel):
    """Schema for marking attendance via QR code"""
    qr_token: str
    student_lat: Optional[float] = None
    student_lng: Optional[float] = None
    gps_accuracy: Optional[float] = None  # Accuracy radius in meters from GPS API
    device_id: Optional[str] = None       # Unique random persistent browser/device ID


class AttendanceMarkFace(BaseModel):
    """Schema for marking attendance via face recognition"""
    session_id: int
    # Face image will be uploaded as multipart file


class AttendanceResponse(BaseModel):
    """Schema for attendance response"""
    id: int
    session_id: int
    student_id: int
    status: AttendanceStatus
    method: AttendanceMethod
    gps_accuracy: Optional[float] = None
    distance: Optional[float] = None
    ip_address: Optional[str] = None
    device_id: Optional[str] = None
    review_reason: Optional[str] = None
    reviewed_by: Optional[int] = None
    reviewed_at: Optional[datetime] = None
    manual_reason: Optional[str] = None
    student_name: Optional[str] = None
    student_roll_no: Optional[str] = None
    marked_at: datetime
    
    class Config:
        from_attributes = True


class AttendanceReviewAction(BaseModel):
    """Schema for lecturer approve/reject action on flagged attendance"""
    action: str = Field(..., pattern="^(approve|reject)$")
    reason: Optional[str] = None


class AttendanceManualMark(BaseModel):
    """Schema for manual attendance entry with mandatory justification"""
    student_id: int
    status: AttendanceStatus = AttendanceStatus.PRESENT
    reason: str = Field(..., min_length=3, description="Required justification reason")


class AttendanceUpdate(BaseModel):
    status: AttendanceStatus


class AttendanceSummary(BaseModel):
    """Schema for attendance summary"""
    total_sessions: int
    attended: int
    absent: int
    late: int
    percentage: float
