"""Audit service for recording critical security and administrative actions"""

from datetime import datetime
from typing import Optional
from sqlalchemy.orm import Session
from app.models.audit_log import AuditLog


def log_audit_event(
    db: Session,
    action: str,
    user_id: Optional[int] = None,
    user_email: Optional[str] = None,
    target_type: Optional[str] = None,
    target_id: Optional[str] = None,
    ip_address: Optional[str] = None,
    details: Optional[str] = None,
) -> Optional[AuditLog]:
    """
    Create and persist an audit log entry.
    Catches exceptions so audit failure never breaks the main flow.
    """
    try:
        entry = AuditLog(
            user_id=user_id,
            user_email=user_email,
            action=action,
            target_type=target_type,
            target_id=str(target_id) if target_id is not None else None,
            ip_address=ip_address,
            details=details,
            created_at=datetime.utcnow(),
        )
        db.add(entry)
        db.commit()
        db.refresh(entry)
        return entry
    except Exception as e:
        print(f"Error logging audit event {action}: {e}")
        try:
            db.rollback()
        except Exception:
            pass
        return None
