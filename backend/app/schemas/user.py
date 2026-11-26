"""User Schemas"""

from pydantic import BaseModel, EmailStr, Field
from typing import Optional
from datetime import datetime

from app.models.user import UserRole


class UserBase(BaseModel):
    """Base user schema"""
    email: EmailStr
    name: str = Field(..., min_length=1, max_length=255)
    role: UserRole = UserRole.STUDENT


class UserCreate(UserBase):
    """Schema for creating a new user"""
    password: str = Field(..., min_length=8)
    student_id: Optional[str] = None
    department_id: Optional[int] = None
    department: Optional[str] = None
    phone: Optional[str] = None
    cnic: Optional[str] = None
    father_name: Optional[str] = None
    batch_id: Optional[int] = None
    section_id: Optional[int] = None
    internal_id: Optional[str] = None
    passcode: Optional[str] = None


class UserUpdate(BaseModel):
    """Schema for updating user information"""
    name: Optional[str] = Field(None, min_length=1, max_length=255)
    phone: Optional[str] = None
    department_id: Optional[int] = None
    department: Optional[str] = None
    photo_url: Optional[str] = None
    cnic: Optional[str] = None
    father_name: Optional[str] = None
    batch_id: Optional[int] = None
    section_id: Optional[int] = None
    internal_id: Optional[str] = None
    passcode: Optional[str] = None


class UserLogin(BaseModel):
    """Schema for user login (accepts email, student_id/roll number, or internal_id)"""
    email: str = Field(..., description="Email, Student Roll No, or Internal ID")
    password: str = Field(..., description="Password or 6-digit passcode")


class UserResponse(UserBase):
    """Schema for user response"""
    id: int
    student_id: Optional[str] = None
    department_id: Optional[int] = None
    phone: Optional[str] = None
    photo_url: Optional[str] = None
    cnic: Optional[str] = None
    father_name: Optional[str] = None
    department_name: Optional[str] = None
    batch_id: Optional[int] = None
    section_id: Optional[int] = None
    internal_id: Optional[str] = None
    passcode: Optional[str] = None  # None by default for security; only set on fresh generation
    has_passcode: bool = False
    must_change_password: bool = False
    created_at: datetime
    
    class Config:
        from_attributes = True


class StudentCredentialResponse(BaseModel):
    """Schema for student credential card generation and reset (includes plain passcode once)"""
    id: int
    name: str
    email: str
    student_id: Optional[str] = None
    internal_id: Optional[str] = None
    batch_id: Optional[int] = None
    section_id: Optional[int] = None
    photo_url: Optional[str] = None
    passcode: Optional[str] = None  # Plaintext passcode returned ONCE at generation/reset
    has_passcode: bool = True
    must_change_password: bool = True

    class Config:
        from_attributes = True


class UserWithToken(UserResponse):
    """User response with authentication tokens"""
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
