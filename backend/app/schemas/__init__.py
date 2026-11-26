"""Pydantic Schemas"""

from app.schemas.user import UserCreate, UserUpdate, UserResponse, UserLogin
from app.schemas.auth import Token, TokenData
from app.schemas.attendance import (
    SessionCreate,
    SessionResponse,
    AttendanceMarkQR,
    AttendanceMarkFace,
    AttendanceResponse,
)
from app.schemas.equipment import (
    EquipmentCreate,
    EquipmentResponse,
    BookingCreate,
    BookingResponse,
)
from app.schemas.resource import (
    ResourceCreate,
    ResourceResponse,
    LoanCreate,
    LoanResponse,
)
from app.schemas.academic import (
    BatchCreate,
    BatchResponse,
    SectionCreate,
    SectionResponse,
    TimetableCreate,
    TimetableResponse,
)

__all__ = [
    "UserCreate",
    "UserUpdate",
    "UserResponse",
    "UserLogin",
    "Token",
    "TokenData",
    "SessionCreate",
    "SessionResponse",
    "AttendanceMarkQR",
    "AttendanceMarkFace",
    "AttendanceResponse",
    "EquipmentCreate",
    "EquipmentResponse",
    "BookingCreate",
    "BookingResponse",
    "ResourceCreate",
    "ResourceResponse",
    "LoanCreate",
    "LoanResponse",
    "BatchCreate",
    "BatchResponse",
    "SectionCreate",
    "SectionResponse",
    "TimetableCreate",
    "TimetableResponse",
]
