"""Core Security - JWT and Password Hashing"""

from datetime import datetime, timedelta
from typing import Optional
import secrets
from jose import JWTError, jwt
from passlib.context import CryptContext

from app.config import settings

# Password hashing context
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a password against its hash"""
    return pwd_context.verify(plain_password, hashed_password)


def get_password_hash(password: str) -> str:
    """Hash a password"""
    return pwd_context.hash(password)


def generate_secure_passcode(length: int = 6) -> str:
    """Generate a cryptographically secure numeric passcode using secrets module."""
    digits = "0123456789"
    return "".join(secrets.choice(digits) for _ in range(length))


def generate_internal_id(prefix: str, timestamp: int) -> str:
    """Generate a unique internal identifier using secrets module."""
    rand_suffix = secrets.randbelow(9000) + 1000  # 1000 to 9999
    return f"{prefix}_{timestamp}_{rand_suffix}"


def hash_passcode(passcode: str) -> str:
    """Hash a passcode using bcrypt."""
    return get_password_hash(passcode)


def verify_passcode(plain_passcode: str, hashed_passcode: str) -> bool:
    """Verify a passcode against its bcrypt hash."""
    if not plain_passcode or not hashed_passcode:
        return False
    return verify_password(plain_passcode, hashed_passcode)


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    """
    Create a JWT access token
    
    Args:
        data: Dictionary containing claims to encode
        expires_delta: Optional expiration time delta
        
    Returns:
        Encoded JWT token string
    """
    to_encode = data.copy()
    
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)
    
    return encoded_jwt


def create_refresh_token(data: dict) -> str:
    """
    Create a JWT refresh token
    
    Args:
        data: Dictionary containing claims to encode
        
    Returns:
        Encoded JWT refresh token string
    """
    to_encode = data.copy()
    expire = datetime.utcnow() + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
    to_encode.update({
        "exp": expire,
        "type": "refresh",
        "jti": secrets.token_hex(16)
    })
    
    encoded_jwt = jwt.encode(to_encode, settings.SECRET_KEY, algorithm=settings.ALGORITHM)
    return encoded_jwt


def decode_token(token: str) -> Optional[dict]:
    try:
        print(f"Decoding token: {token[:50]}...")  # print first 50 chars
        print(f"Using SECRET_KEY: {settings.SECRET_KEY[:10]}...")  # print first 10 chars
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        print(f"Decode successful: {payload}")
        return payload
    except JWTError as e:
        print(f"JWTError: {e}")  # ← THIS will tell us exactly why it's failing
        return None