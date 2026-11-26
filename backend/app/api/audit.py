"""Audit Logs API Routes (Admin only)"""

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from typing import Optional
from datetime import datetime

from app.database import get_db
from app.models.audit_log import AuditLog
from app.models.user import User, UserRole
from app.schemas.audit import AuditLogListResponse, AuditLogResponse
from app.api.deps import require_role

router = APIRouter(prefix="/audit-logs", tags=["Audit"])


@router.get("", response_model=AuditLogListResponse)
async def list_audit_logs(
    action: Optional[str] = Query(None, description="Filter by specific action"),
    user_email: Optional[str] = Query(None, description="Filter by user email"),
    target_type: Optional[str] = Query(None, description="Filter by target type (User, Attendance, etc.)"),
    search: Optional[str] = Query(None, description="Search across email, details, and IP address"),
    date_from: Optional[datetime] = Query(None, description="Start date"),
    date_to: Optional[datetime] = Query(None, description="End date"),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    current_user: User = Depends(require_role(UserRole.SUPER_ADMIN, UserRole.HOD)),
    db: Session = Depends(get_db)
):
    """
    List and filter system audit logs (Admin / HOD only).
    """
    query = db.query(AuditLog)

    if action:
        query = query.filter(AuditLog.action == action)
    if user_email:
        query = query.filter(AuditLog.user_email.ilike(f"%{user_email}%"))
    if target_type:
        query = query.filter(AuditLog.target_type == target_type)
    if date_from:
        query = query.filter(AuditLog.created_at >= date_from)
    if date_to:
        query = query.filter(AuditLog.created_at <= date_to)

    if search:
        search_filter = f"%{search}%"
        query = query.filter(
            (AuditLog.action.ilike(search_filter)) |
            (AuditLog.user_email.ilike(search_filter)) |
            (AuditLog.details.ilike(search_filter)) |
            (AuditLog.ip_address.ilike(search_filter)) |
            (AuditLog.target_id.ilike(search_filter))
        )

    total = query.count()
    logs = query.order_by(AuditLog.created_at.desc()).offset(skip).limit(limit).all()

    # Get distinct available actions for filter dropdown
    distinct_actions = [row[0] for row in db.query(AuditLog.action).distinct().all()]

    return AuditLogListResponse(
        total=total,
        logs=logs,
        available_actions=distinct_actions
    )
