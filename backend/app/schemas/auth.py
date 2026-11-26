"""Authentication Schemas"""

from pydantic import BaseModel
from typing import Optional


class Token(BaseModel):
    """Token response schema"""
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    must_change_password: bool = False


class TokenData(BaseModel):
    """Token payload data"""
    user_id: Optional[int] = None
    email: Optional[str] = None
    role: Optional[str] = None


class RefreshTokenRequest(BaseModel):
    """Refresh token request schema"""
    refresh_token: str


class ChangePasswordRequest(BaseModel):
    old_password: str
    new_password: str


class InitialPasswordSetupRequest(BaseModel):
    new_password: str


class LogoutRequest(BaseModel):
    refresh_token: Optional[str] = None
