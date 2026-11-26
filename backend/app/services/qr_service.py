"""QR Code Service with Cryptographically Signed Short-Lived Tokens"""

import qrcode
import io
import base64
import secrets
import hmac
import hashlib
import time
from datetime import datetime, timedelta
from typing import Tuple, Dict, Any

from app.config import settings


def generate_signed_qr_token(session_id: int) -> Tuple[str, str, datetime]:
    """
    Generate a signed, short-lived token for session attendance:
    Token payload: session_id + timestamp + random nonce, signed on the server with HMAC-SHA256.
    
    TTL: 30 seconds (valid for 30s, lecturer screen refreshes every 20s).
    
    Returns:
        (token_string, base64_qr_image, expires_at_datetime)
    """
    ts = int(time.time())
    nonce = secrets.token_hex(8)
    data = f"{session_id}:{ts}:{nonce}"
    signature = hmac.new(
        settings.SECRET_KEY.encode("utf-8"),
        data.encode("utf-8"),
        hashlib.sha256
    ).hexdigest()
    
    token = f"{data}:{signature}"
    expires_at = datetime.utcnow() + timedelta(seconds=settings.QR_TOKEN_TTL_SECONDS)
    qr_image = generate_qr_code(token)
    
    return token, qr_image, expires_at


def verify_signed_qr_token(token: str, max_age_seconds: int = 30) -> Dict[str, Any]:
    """
    Verify and unpack a cryptographically signed QR token.
    
    Checks:
    1. Structure (session_id:timestamp:nonce:signature)
    2. Server signature match via HMAC-SHA256
    3. Expiry: Current time vs generation timestamp <= max_age_seconds (default: 30)
    
    Raises:
        ValueError with explicit security reason if invalid or expired.
        
    Returns:
        Dict with session_id (int), timestamp (int), nonce (str)
    """
    if not token or not isinstance(token, str):
        raise ValueError("Empty or missing QR token.")
        
    parts = token.strip().split(":")
    if len(parts) != 4:
        raise ValueError("Invalid QR code format.")
        
    session_id_str, ts_str, nonce, signature = parts
    data = f"{session_id_str}:{ts_str}:{nonce}"
    
    expected_sig = hmac.new(
        settings.SECRET_KEY.encode("utf-8"),
        data.encode("utf-8"),
        hashlib.sha256
    ).hexdigest()
    
    if not hmac.compare_digest(signature, expected_sig):
        raise ValueError("Invalid QR code signature or tampered code.")
        
    try:
        ts = int(ts_str)
        session_id = int(session_id_str)
    except ValueError:
        raise ValueError("Malformed QR code payload.")
        
    now = int(time.time())
    age = now - ts
    
    # Allow 5s of backward clock skew, but reject past 30s TTL
    if age < -5:
        raise ValueError("QR code timestamp is in the future.")
        
    if age > max_age_seconds:
        raise ValueError("QR code has expired. Please scan the latest code on screen.")
        
    return {
        "session_id": session_id,
        "timestamp": ts,
        "nonce": nonce,
        "age_seconds": age
    }


def generate_qr_token() -> str:
    """Generate a unique random token for QR code (legacy fallback)"""
    return secrets.token_urlsafe(32)


def generate_qr_code(data: str) -> str:
    """
    Generate QR code image and return as base64 string
    
    Args:
        data: Data to encode in QR code
        
    Returns:
        Base64 encoded QR code image
    """
    qr = qrcode.QRCode(
        version=1,
        error_correction=qrcode.constants.ERROR_CORRECT_L,
        box_size=10,
        border=4,
    )
    qr.add_data(data)
    qr.make(fit=True)
    
    img = qr.make_image(fill_color="black", back_color="white")
    
    # Convert to base64
    buffer = io.BytesIO()
    img.save(buffer, format="PNG")
    img_str = base64.b64encode(buffer.getvalue()).decode()
    
    return f"data:image/png;base64,{img_str}"


def get_qr_expiry_time() -> datetime:
    """Get QR code expiration time"""
    return datetime.utcnow() + timedelta(minutes=settings.QR_CODE_EXPIRY_MINUTES)


def is_qr_expired(expires_at: datetime) -> bool:
    """Check if QR code has expired"""
    if not expires_at:
        return True
    return datetime.utcnow() > expires_at
