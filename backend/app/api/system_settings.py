"""System Settings API Routes"""

from fastapi import APIRouter, Depends, HTTPException, status, Request
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User, UserRole
from app.api.deps import require_role
from app.schemas.notification import AttendanceThresholdUpdate, AttendanceThresholdResponse
from app.services.notification_service import (
    get_attendance_threshold,
    set_attendance_threshold,
    run_daily_checks
)
from app.services.audit import log_audit_event

router = APIRouter(prefix="/system-settings", tags=["System Settings"])


@router.get("/attendance-threshold", response_model=AttendanceThresholdResponse)
async def get_threshold(
    db: Session = Depends(get_db)
):
    """Get the current system-wide attendance alert threshold"""
    threshold = get_attendance_threshold(db)
    return AttendanceThresholdResponse(threshold=threshold)


@router.put("/attendance-threshold", response_model=AttendanceThresholdResponse)
async def update_threshold(
    payload: AttendanceThresholdUpdate,
    req: Request,
    current_user: User = Depends(require_role(UserRole.SUPER_ADMIN, UserRole.HOD)),
    db: Session = Depends(get_db)
):
    """Update system attendance alert threshold (Super Admin/HOD only)"""
    old_threshold = get_attendance_threshold(db)
    new_threshold = set_attendance_threshold(db, payload.threshold)

    client_ip = req.client.host if req.client else "unknown"
    log_audit_event(
        db=db,
        action="SYSTEM_SETTING_UPDATED",
        user_id=current_user.id,
        user_email=current_user.email,
        target_type="SystemSetting",
        target_id="attendance_threshold",
        ip_address=client_ip,
        details=f"Updated attendance threshold from {old_threshold}% to {new_threshold}%"
    )

    return AttendanceThresholdResponse(
        threshold=new_threshold,
        message=f"Attendance threshold updated to {new_threshold}% successfully."
    )


@router.post("/run-daily-check")
async def trigger_daily_check(
    current_user: User = Depends(require_role(UserRole.SUPER_ADMIN, UserRole.HOD)),
    db: Session = Depends(get_db)
):
    """Manually run daily attendance and library due-date checks (Admin only)"""
    summary = run_daily_checks(db)
    return summary
