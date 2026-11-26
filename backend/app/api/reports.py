"""Reports and Export API Endpoints"""

from datetime import datetime
from typing import Optional
from fastapi import APIRouter, Depends, Query, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User, UserRole
from app.api.deps import get_current_user, require_role
from app.services.report_service import (
    get_attendance_report_data,
    generate_attendance_excel,
    generate_attendance_pdf,
    get_hod_summary_data,
    generate_hod_summary_excel,
    generate_hod_summary_pdf,
)

router = APIRouter(prefix="/reports", tags=["Reports"])


# =============================================================================
# Attendance Report Endpoints
# =============================================================================

@router.get("/attendance")
async def get_attendance_report(
    subject_id: Optional[int] = Query(None, description="Filter by Subject ID"),
    batch_id: Optional[int] = Query(None, description="Filter by Batch ID"),
    section_id: Optional[int] = Query(None, description="Filter by Section ID"),
    start_date: Optional[str] = Query(None, description="Start date (YYYY-MM-DD)"),
    end_date: Optional[str] = Query(None, description="End date (YYYY-MM-DD)"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get attendance summary data for on-screen table.
    - Students see only their personal attendance records.
    - Lecturers see only their assigned subjects.
    - Super Admins and HODs see all records.
    """
    return get_attendance_report_data(
        db=db,
        current_user=current_user,
        subject_id=subject_id,
        batch_id=batch_id,
        section_id=section_id,
        start_date=start_date,
        end_date=end_date,
    )


@router.get("/attendance/export/excel")
async def export_attendance_excel(
    subject_id: Optional[int] = Query(None, description="Filter by Subject ID"),
    batch_id: Optional[int] = Query(None, description="Filter by Batch ID"),
    section_id: Optional[int] = Query(None, description="Filter by Section ID"),
    start_date: Optional[str] = Query(None, description="Start date (YYYY-MM-DD)"),
    end_date: Optional[str] = Query(None, description="End date (YYYY-MM-DD)"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Stream attendance report as an Excel spreadsheet (.xlsx).
    Uses the exact same filters and permissions as the on-screen report.
    """
    report_data = get_attendance_report_data(
        db=db,
        current_user=current_user,
        subject_id=subject_id,
        batch_id=batch_id,
        section_id=section_id,
        start_date=start_date,
        end_date=end_date,
    )
    excel_stream = generate_attendance_excel(report_data)
    timestamp = datetime.utcnow().strftime("%Y%m%d_%H%M%S")
    filename = f"attendance_report_{timestamp}.xlsx"

    return StreamingResponse(
        excel_stream,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Access-Control-Expose-Headers": "Content-Disposition",
        }
    )


@router.get("/attendance/export/pdf")
async def export_attendance_pdf(
    subject_id: Optional[int] = Query(None, description="Filter by Subject ID"),
    batch_id: Optional[int] = Query(None, description="Filter by Batch ID"),
    section_id: Optional[int] = Query(None, description="Filter by Section ID"),
    start_date: Optional[str] = Query(None, description="Start date (YYYY-MM-DD)"),
    end_date: Optional[str] = Query(None, description="End date (YYYY-MM-DD)"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Stream attendance report as a formatted PDF document.
    Uses the exact same filters and permissions as the on-screen report.
    """
    report_data = get_attendance_report_data(
        db=db,
        current_user=current_user,
        subject_id=subject_id,
        batch_id=batch_id,
        section_id=section_id,
        start_date=start_date,
        end_date=end_date,
    )
    pdf_stream = generate_attendance_pdf(report_data)
    timestamp = datetime.utcnow().strftime("%Y%m%d_%H%M%S")
    filename = f"attendance_report_{timestamp}.pdf"

    return StreamingResponse(
        pdf_stream,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Access-Control-Expose-Headers": "Content-Disposition",
        }
    )


# =============================================================================
# HOD Executive Summary Endpoints
# =============================================================================

@router.get("/hod-summary")
async def get_hod_summary(
    batch_id: Optional[int] = Query(None, description="Filter by Batch ID"),
    section_id: Optional[int] = Query(None, description="Filter by Section ID"),
    subject_id: Optional[int] = Query(None, description="Filter by Subject ID"),
    start_date: Optional[str] = Query(None, description="Start date (YYYY-MM-DD)"),
    end_date: Optional[str] = Query(None, description="End date (YYYY-MM-DD)"),
    current_user: User = Depends(require_role(UserRole.SUPER_ADMIN, UserRole.HOD)),
    db: Session = Depends(get_db)
):
    """
    Get multi-department HOD summary data (Attendance, Equipment, Library, Overdue Loans).
    Restricted to Super Admin and HOD roles.
    """
    return get_hod_summary_data(
        db=db,
        current_user=current_user,
        batch_id=batch_id,
        section_id=section_id,
        subject_id=subject_id,
        start_date=start_date,
        end_date=end_date,
    )


@router.get("/hod-summary/export/excel")
async def export_hod_summary_excel(
    batch_id: Optional[int] = Query(None, description="Filter by Batch ID"),
    section_id: Optional[int] = Query(None, description="Filter by Section ID"),
    subject_id: Optional[int] = Query(None, description="Filter by Subject ID"),
    start_date: Optional[str] = Query(None, description="Start date (YYYY-MM-DD)"),
    end_date: Optional[str] = Query(None, description="End date (YYYY-MM-DD)"),
    current_user: User = Depends(require_role(UserRole.SUPER_ADMIN, UserRole.HOD)),
    db: Session = Depends(get_db)
):
    """
    Stream HOD multi-tab executive summary as an Excel workbook (.xlsx).
    Restricted to Super Admin and HOD roles.
    """
    summary_data = get_hod_summary_data(
        db=db,
        current_user=current_user,
        batch_id=batch_id,
        section_id=section_id,
        subject_id=subject_id,
        start_date=start_date,
        end_date=end_date,
    )
    excel_stream = generate_hod_summary_excel(summary_data)
    timestamp = datetime.utcnow().strftime("%Y%m%d_%H%M%S")
    filename = f"hod_executive_summary_{timestamp}.xlsx"

    return StreamingResponse(
        excel_stream,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Access-Control-Expose-Headers": "Content-Disposition",
        }
    )


@router.get("/hod-summary/export/pdf")
async def export_hod_summary_pdf(
    batch_id: Optional[int] = Query(None, description="Filter by Batch ID"),
    section_id: Optional[int] = Query(None, description="Filter by Section ID"),
    subject_id: Optional[int] = Query(None, description="Filter by Subject ID"),
    start_date: Optional[str] = Query(None, description="Start date (YYYY-MM-DD)"),
    end_date: Optional[str] = Query(None, description="End date (YYYY-MM-DD)"),
    current_user: User = Depends(require_role(UserRole.SUPER_ADMIN, UserRole.HOD)),
    db: Session = Depends(get_db)
):
    """
    Stream HOD executive summary as a formatted landscape PDF.
    Restricted to Super Admin and HOD roles.
    """
    summary_data = get_hod_summary_data(
        db=db,
        current_user=current_user,
        batch_id=batch_id,
        section_id=section_id,
        subject_id=subject_id,
        start_date=start_date,
        end_date=end_date,
    )
    pdf_stream = generate_hod_summary_pdf(summary_data)
    timestamp = datetime.utcnow().strftime("%Y%m%d_%H%M%S")
    filename = f"hod_executive_summary_{timestamp}.pdf"

    return StreamingResponse(
        pdf_stream,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Access-Control-Expose-Headers": "Content-Disposition",
        }
    )
