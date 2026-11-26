"""Report generation and export service for University Utility System"""

import io
from datetime import datetime, timedelta
from typing import Optional, Dict, Any, List

from sqlalchemy.orm import Session
from sqlalchemy import func, case
from fastapi import HTTPException, status

import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

from reportlab.lib.pagesizes import letter, landscape
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, KeepTogether
)
from reportlab.pdfgen import canvas

from app.models.user import User, UserRole
from app.models.academic import Department, Batch, Section
from app.models.subject import Subject
from app.models.enrollment import Enrollment
from app.models.session import Session as LectureSession
from app.models.attendance import Attendance, AttendanceStatus
from app.models.equipment import Equipment, EquipmentBooking, BookingStatus
from app.models.resource import Resource, ResourceLoan, ResourceType


class NumberedCanvas(canvas.Canvas):
    """Two-pass canvas to dynamically compute and draw total page numbers"""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._saved_page_states = []

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        num_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self.draw_page_decorations(num_pages)
            super().showPage()
        super().save()

    def draw_page_decorations(self, page_count):
        self.saveState()
        self.setFont("Helvetica", 8)
        self.setFillColor(colors.HexColor("#64748b"))

        # Footer divider line
        self.setStrokeColor(colors.HexColor("#e2e8f0"))
        self.setLineWidth(0.5)
        self.line(36, 32, self._pagesize[0] - 36, 32)

        # Footer text
        left_text = "University of Swabi - Utility System | Official Campus Academic Report"
        right_text = f"Page {self._pageNumber} of {page_count}"
        self.drawString(36, 20, left_text)
        self.drawRightString(self._pagesize[0] - 36, 20, right_text)
        self.restoreState()


def parse_date(date_str: Optional[str]) -> Optional[datetime]:
    """Safely parse date strings (YYYY-MM-DD)"""
    if not date_str:
        return None
    try:
        return datetime.strptime(date_str.strip(), "%Y-%m-%d")
    except ValueError:
        try:
            return datetime.fromisoformat(date_str.replace("Z", "+00:00"))
        except Exception:
            return None


def get_attendance_report_data(
    db: Session,
    current_user: User,
    subject_id: Optional[int] = None,
    batch_id: Optional[int] = None,
    section_id: Optional[int] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None
) -> Dict[str, Any]:
    """
    Generate attendance report by subject, section, and date range.
    Enforces role permissions:
      - Student: sees own record only
      - Lecturer: sees assigned subjects only
      - HOD / Super Admin: sees all
    """
    # 1. Role Permission checks
    taught_subject_ids = []
    if current_user.role == UserRole.LECTURER:
        taught_subjects = db.query(Subject.id).filter(Subject.lecturer_id == current_user.id).all()
        taught_subject_ids = [s[0] for s in taught_subjects]
        if subject_id:
            if subject_id not in taught_subject_ids:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="You are only authorized to view reports for subjects you teach."
                )
        else:
            if not taught_subject_ids:
                # Lecturer has no subjects assigned
                return {
                    "summary": {"total_students": 0, "avg_attendance": 0.0, "low_attendance_count": 0, "total_sessions": 0},
                    "filters": {"subject_name": "None Assigned", "batch_name": "All", "section_name": "All", "start_date": start_date or "All Time", "end_date": end_date or "All Time"},
                    "students": []
                }

    # 2. Filter sessions
    sessions_query = db.query(LectureSession)
    if subject_id:
        sessions_query = sessions_query.filter(LectureSession.subject_id == subject_id)
    elif current_user.role == UserRole.LECTURER:
        sessions_query = sessions_query.filter(LectureSession.subject_id.in_(taught_subject_ids))

    if batch_id:
        sessions_query = sessions_query.filter(LectureSession.batch_id == batch_id)
    if section_id:
        sessions_query = sessions_query.filter(LectureSession.section_id == section_id)

    start_dt = parse_date(start_date)
    end_dt = parse_date(end_date)
    if start_dt:
        sessions_query = sessions_query.filter(LectureSession.date >= start_dt)
    if end_dt:
        # Include full end date
        sessions_query = sessions_query.filter(LectureSession.date < end_dt + timedelta(days=1))

    sessions = sessions_query.order_by(LectureSession.date.asc()).all()
    session_ids = [s.id for s in sessions]
    total_sessions = len(session_ids)

    # 3. Filter students
    students_query = db.query(User).filter(User.role == UserRole.STUDENT)

    if current_user.role == UserRole.STUDENT:
        # Force student to view only their own record
        students_query = students_query.filter(User.id == current_user.id)
    else:
        if section_id:
            students_query = students_query.filter(User.section_id == section_id)
        if batch_id:
            students_query = students_query.filter(User.batch_id == batch_id)
        if subject_id:
            # Only students enrolled in this subject
            enrolled_ids = db.query(Enrollment.student_id).filter(Enrollment.subject_id == subject_id).all()
            if enrolled_ids:
                students_query = students_query.filter(User.id.in_([e[0] for e in enrolled_ids]))

    students = students_query.order_by(User.student_id.asc(), User.name.asc()).all()

    # 4. Single-Query Bulk Aggregation for Attendance Stats
    stats_map: Dict[int, Any] = {}
    if total_sessions > 0 and students:
        student_ids = [s.id for s in students]
        bulk_stats = (
            db.query(
                Attendance.student_id,
                func.sum(case((Attendance.status == AttendanceStatus.PRESENT, 1), else_=0)).label("present_count"),
                func.sum(case((Attendance.status == AttendanceStatus.LATE, 1), else_=0)).label("late_count"),
                func.sum(case((Attendance.status == AttendanceStatus.ABSENT, 1), else_=0)).label("absent_count"),
            )
            .filter(Attendance.session_id.in_(session_ids))
            .filter(Attendance.student_id.in_(student_ids))
            .group_by(Attendance.student_id)
            .all()
        )
        for row in bulk_stats:
            stats_map[row.student_id] = (
                int(row.present_count or 0),
                int(row.late_count or 0),
                int(row.absent_count or 0)
            )

    # 5. Build Student Rows
    # Lookup section and batch names
    batches_map = {b.id: b.name for b in db.query(Batch).all()}
    sections_map = {s.id: s.name for s in db.query(Section).all()}

    student_rows = []
    low_attendance_count = 0
    total_pct_sum = 0.0

    for stu in students:
        p, l, a_rec = stats_map.get(stu.id, (0, 0, 0))
        # Absent is unrecorded sessions or explicit absent records
        absent_count = max(a_rec, total_sessions - (p + l)) if total_sessions > 0 else 0
        pct = round(((p + l) / total_sessions * 100), 1) if total_sessions > 0 else 0.0
        is_low = pct < 75.0 if total_sessions > 0 else False

        if is_low:
            low_attendance_count += 1
        total_pct_sum += pct

        sec_name = sections_map.get(stu.section_id, "N/A")
        batch_name = batches_map.get(stu.batch_id, "N/A")

        student_rows.append({
            "id": stu.id,
            "student_id": stu.student_id or f"U-{stu.id}",
            "name": stu.name,
            "email": stu.email,
            "batch": batch_name,
            "section": sec_name,
            "present": p,
            "late": l,
            "absent": absent_count,
            "total_sessions": total_sessions,
            "percentage": pct,
            "is_low": is_low
        })

    avg_attendance = round(total_pct_sum / len(student_rows), 1) if student_rows else 0.0

    # Resolved filter labels for report headers
    subject_obj = db.query(Subject).filter(Subject.id == subject_id).first() if subject_id else None
    batch_obj = db.query(Batch).filter(Batch.id == batch_id).first() if batch_id else None
    section_obj = db.query(Section).filter(Section.id == section_id).first() if section_id else None

    return {
        "summary": {
            "total_students": len(student_rows),
            "total_sessions": total_sessions,
            "avg_attendance": avg_attendance,
            "low_attendance_count": low_attendance_count,
            "threshold_percentage": 75.0
        },
        "filters": {
            "subject_name": f"{subject_obj.code} - {subject_obj.name}" if subject_obj else "All Subjects",
            "batch_name": batch_obj.name if batch_obj else "All Batches",
            "section_name": section_obj.name if section_obj else "All Sections",
            "start_date": start_date or "Beginning",
            "end_date": end_date or "Current Date"
        },
        "students": student_rows
    }


def generate_attendance_excel(report_data: Dict[str, Any]) -> io.BytesIO:
    """Generate Excel workbook (.xlsx) with formatted styling and <75% highlights"""
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Attendance Report"
    ws.views.sheetView[0].showGridLines = True

    # Palette
    brand_dark = "1E293B"       # Slate 800
    brand_indigo = "4F46E5"     # Indigo 600
    brand_subtle = "F1F5F9"     # Slate 100
    danger_fill = "FEE2E2"      # Rose 100
    danger_text = "991B1B"      # Rose 800
    border_color = "CBD5E1"     # Slate 300

    thin_border = Border(
        left=Side(style='thin', color=border_color),
        right=Side(style='thin', color=border_color),
        top=Side(style='thin', color=border_color),
        bottom=Side(style='thin', color=border_color)
    )

    # 1. Main Title
    ws.merge_cells("A1:I1")
    title_cell = ws["A1"]
    title_cell.value = "UNIVERSITY OF SWABI - ATTENDANCE & ELIGIBILITY REPORT"
    title_cell.font = Font(name="Calibri", size=15, bold=True, color="FFFFFF")
    title_cell.fill = PatternFill(start_color=brand_dark, end_color=brand_dark, fill_type="solid")
    title_cell.alignment = Alignment(horizontal="center", vertical="center")
    ws.row_dimensions[1].height = 36

    # 2. Metadata / Filters Info Box
    filters = report_data["filters"]
    summary = report_data["summary"]

    meta_rows = [
        ("Subject:", filters["subject_name"], "Total Sessions:", summary["total_sessions"]),
        ("Batch / Section:", f"{filters['batch_name']} | {filters['section_name']}", "Total Students:", summary["total_students"]),
        ("Date Range:", f"{filters['start_date']}  to  {filters['end_date']}", "Class Average %:", f"{summary['avg_attendance']}%"),
        ("Generated:", datetime.utcnow().strftime("%Y-%m-%d %H:%M UTC"), "Under 75% Alert:", f"{summary['low_attendance_count']} students")
    ]

    for idx, (label1, val1, label2, val2) in enumerate(meta_rows, start=3):
        ws.row_dimensions[idx].height = 20
        # Left block
        ws[f"A{idx}"].value = label1
        ws[f"A{idx}"].font = Font(name="Calibri", size=10, bold=True, color="475569")
        ws.merge_cells(f"B{idx}:D{idx}")
        ws[f"B{idx}"].value = val1
        ws[f"B{idx}"].font = Font(name="Calibri", size=10, color="0F172A")

        # Right block
        ws[f"F{idx}"].value = label2
        ws[f"F{idx}"].font = Font(name="Calibri", size=10, bold=True, color="475569")
        ws.merge_cells(f"G{idx}:H{idx}")
        ws[f"G{idx}"].value = val2
        ws[f"G{idx}"].font = Font(
            name="Calibri", size=10, bold=True,
            color=danger_text if "Alert" in label2 and summary["low_attendance_count"] > 0 else "0F172A"
        )

    # 3. Table Column Headers
    headers = [
        ("#", 5),
        ("Student ID", 16),
        ("Student Name", 26),
        ("Section", 12),
        ("Present", 10),
        ("Late", 10),
        ("Absent", 10),
        ("Total Held", 12),
        ("Attendance Rate", 16),
        ("Eligibility Status", 22)
    ]

    table_start_row = 8
    ws.row_dimensions[table_start_row].height = 26

    for col_idx, (h_text, width) in enumerate(headers, start=1):
        cell = ws.cell(row=table_start_row, column=col_idx, value=h_text)
        cell.font = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
        cell.fill = PatternFill(start_color=brand_indigo, end_color=brand_indigo, fill_type="solid")
        cell.alignment = Alignment(horizontal="center", vertical="center")
        cell.border = thin_border
        col_letter = get_column_letter(col_idx)
        ws.column_dimensions[col_letter].width = width

    # 4. Data Rows
    current_row = table_start_row + 1
    for idx, student in enumerate(report_data["students"], start=1):
        is_low = student["is_low"]
        ws.row_dimensions[current_row].height = 20

        row_fill = PatternFill(start_color=danger_fill, end_color=danger_fill, fill_type="solid") if is_low else (
            PatternFill(start_color=brand_subtle, end_color=brand_subtle, fill_type="solid") if idx % 2 == 0 else PatternFill(fill_type=None)
        )

        status_text = "LOW (<75%)" if is_low else "ELIGIBLE"
        status_color = danger_text if is_low else "15803D"

        values = [
            (idx, "center", False, "0F172A"),
            (student["student_id"], "center", True, "0F172A"),
            (student["name"], "left", False, "0F172A"),
            (student["section"], "center", False, "475569"),
            (student["present"], "center", False, "0F172A"),
            (student["late"], "center", False, "0F172A"),
            (student["absent"], "center", False, danger_text if student["absent"] > 0 else "0F172A"),
            (student["total_sessions"], "center", False, "0F172A"),
            (f"{student['percentage']}%", "center", True, danger_text if is_low else "15803D"),
            (status_text, "center", True, status_color)
        ]

        for col_idx, (val, align, is_bold, text_color) in enumerate(values, start=1):
            cell = ws.cell(row=current_row, column=col_idx, value=val)
            cell.font = Font(name="Calibri", size=10, bold=is_bold, color=text_color)
            cell.alignment = Alignment(horizontal=align, vertical="center")
            cell.fill = row_fill
            cell.border = thin_border

        current_row += 1

    buffer = io.BytesIO()
    wb.save(buffer)
    buffer.seek(0)
    return buffer


def generate_attendance_pdf(report_data: Dict[str, Any]) -> io.BytesIO:
    """Generate professional landscape PDF report with ReportLab"""
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=landscape(letter),
        leftMargin=36,
        rightMargin=36,
        topMargin=36,
        bottomMargin=46
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        'RepTitle',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=16,
        leading=20,
        textColor=colors.HexColor("#0f172a")
    )
    subtitle_style = ParagraphStyle(
        'RepSubtitle',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=9,
        leading=12,
        textColor=colors.HexColor("#64748b")
    )
    meta_key_style = ParagraphStyle(
        'RepMetaKey',
        parent=styles['Normal'],
        fontName='Helvetica-Bold',
        fontSize=9,
        leading=12,
        textColor=colors.HexColor("#334155")
    )
    meta_val_style = ParagraphStyle(
        'RepMetaVal',
        parent=styles['Normal'],
        fontName='Helvetica',
        fontSize=9,
        leading=12,
        textColor=colors.HexColor("#0f172a")
    )

    story = []

    # 1. Header
    story.append(Paragraph("UNIVERSITY OF SWABI - UTILITY SYSTEM", title_style))
    story.append(Paragraph("Official Course Attendance & Academic Eligibility Report", subtitle_style))
    story.append(Spacer(1, 12))

    # 2. Metadata / Summary Grid Table
    filters = report_data["filters"]
    summary = report_data["summary"]

    meta_table_data = [
        [
            Paragraph("Course / Subject:", meta_key_style), Paragraph(filters["subject_name"], meta_val_style),
            Paragraph("Total Sessions:", meta_key_style), Paragraph(str(summary["total_sessions"]), meta_val_style)
        ],
        [
            Paragraph("Batch & Section:", meta_key_style), Paragraph(f"{filters['batch_name']} | {filters['section_name']}", meta_val_style),
            Paragraph("Enrolled Students:", meta_key_style), Paragraph(str(summary["total_students"]), meta_val_style)
        ],
        [
            Paragraph("Date Range:", meta_key_style), Paragraph(f"{filters['start_date']}  to  {filters['end_date']}", meta_val_style),
            Paragraph("Class Average %:", meta_key_style), Paragraph(f"{summary['avg_attendance']}%", meta_val_style)
        ],
        [
            Paragraph("Generated At:", meta_key_style), Paragraph(datetime.utcnow().strftime("%Y-%m-%d %H:%M UTC"), meta_val_style),
            Paragraph("Low Attendance (<75%):", meta_key_style), Paragraph(f"<b>{summary['low_attendance_count']} students</b>", meta_val_style)
        ]
    ]

    meta_table = Table(meta_table_data, colWidths=[100, 260, 130, 230])
    meta_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), colors.HexColor("#f8fafc")),
        ('BOX', (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ('INNERGRID', (0, 0), (-1, -1), 0.5, colors.HexColor("#f1f5f9")),
        ('TOPPADDING', (0, 0), (-1, -1), 4),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 4),
    ]))
    story.append(meta_table)
    story.append(Spacer(1, 14))

    # 3. Student Attendance Table
    th_style = ParagraphStyle('TH', fontName='Helvetica-Bold', fontSize=8, leading=10, textColor=colors.white, alignment=1)
    td_style = ParagraphStyle('TD', fontName='Helvetica', fontSize=8, leading=10, textColor=colors.HexColor("#0f172a"))
    td_center = ParagraphStyle('TDC', fontName='Helvetica', fontSize=8, leading=10, textColor=colors.HexColor("#0f172a"), alignment=1)
    td_bold = ParagraphStyle('TDB', fontName='Helvetica-Bold', fontSize=8, leading=10, textColor=colors.HexColor("#0f172a"), alignment=1)
    td_danger = ParagraphStyle('TDD', fontName='Helvetica-Bold', fontSize=8, leading=10, textColor=colors.HexColor("#991b1b"), alignment=1)
    td_success = ParagraphStyle('TDS', fontName='Helvetica-Bold', fontSize=8, leading=10, textColor=colors.HexColor("#166534"), alignment=1)

    table_data = [[
        Paragraph("#", th_style),
        Paragraph("Roll No / ID", th_style),
        Paragraph("Student Name", th_style),
        Paragraph("Section", th_style),
        Paragraph("Present", th_style),
        Paragraph("Late", th_style),
        Paragraph("Absent", th_style),
        Paragraph("Total", th_style),
        Paragraph("Rate %", th_style),
        Paragraph("Status", th_style),
    ]]

    t_styles = [
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor("#1e293b")),
        ('BOX', (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ('INNERGRID', (0, 0), (-1, -1), 0.5, colors.HexColor("#e2e8f0")),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ('TOPPADDING', (0, 0), (-1, -1), 3),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 3),
    ]

    for idx, s in enumerate(report_data["students"], start=1):
        is_low = s["is_low"]
        rate_style = td_danger if is_low else td_success
        status_p = Paragraph("LOW (<75%)", td_danger) if is_low else Paragraph("ELIGIBLE", td_success)

        table_data.append([
            Paragraph(str(idx), td_center),
            Paragraph(s["student_id"], td_bold),
            Paragraph(s["name"], td_style),
            Paragraph(s["section"], td_center),
            Paragraph(str(s["present"]), td_center),
            Paragraph(str(s["late"]), td_center),
            Paragraph(str(s["absent"]), td_center),
            Paragraph(str(s["total_sessions"]), td_center),
            Paragraph(f"{s['percentage']}%", rate_style),
            status_p,
        ])

        if is_low:
            t_styles.append(('BACKGROUND', (0, idx), (-1, idx), colors.HexColor("#fee2e2")))
        elif idx % 2 == 0:
            t_styles.append(('BACKGROUND', (0, idx), (-1, idx), colors.HexColor("#f8fafc")))

    col_widths = [24, 75, 175, 55, 45, 40, 45, 45, 55, 75]
    main_table = Table(table_data, colWidths=col_widths, repeatRows=1)
    main_table.setStyle(TableStyle(t_styles))

    story.append(main_table)

    doc.build(story, canvasmaker=NumberedCanvas)
    buffer.seek(0)
    return buffer


def get_hod_summary_data(
    db: Session,
    current_user: User,
    batch_id: Optional[int] = None,
    section_id: Optional[int] = None,
    subject_id: Optional[int] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None
) -> Dict[str, Any]:
    """
    Generate complete HOD Executive Summary:
      1. Attendance Breakdown by batch/section/subject
      2. Equipment Utilization & Top Booked Items
      3. Most-Borrowed Library Books
      4. Overdue Loans & Outstanding Fines
    Restricted to Super Admin & HOD.
    """
    if current_user.role not in [UserRole.SUPER_ADMIN, UserRole.HOD]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied. HOD summary reports are reserved for administrators and department heads."
        )

    # Date parsing
    start_dt = parse_date(start_date)
    end_dt = parse_date(end_date)

    # -------------------------------------------------------------------------
    # 1. Attendance by Batch / Section / Subject
    # -------------------------------------------------------------------------
    sess_q = db.query(LectureSession)
    if subject_id:
        sess_q = sess_q.filter(LectureSession.subject_id == subject_id)
    if batch_id:
        sess_q = sess_q.filter(LectureSession.batch_id == batch_id)
    if section_id:
        sess_q = sess_q.filter(LectureSession.section_id == section_id)
    if start_dt:
        sess_q = sess_q.filter(LectureSession.date >= start_dt)
    if end_dt:
        sess_q = sess_q.filter(LectureSession.date < end_dt + timedelta(days=1))

    sessions = sess_q.all()

    # Group sessions by (batch_id, section_id, subject_id)
    groups: Dict[tuple, List[int]] = {}
    for s in sessions:
        key = (s.batch_id, s.section_id, s.subject_id)
        groups.setdefault(key, []).append(s.id)

    batches_map = {b.id: b.name for b in db.query(Batch).all()}
    sections_map = {sec.id: sec.name for sec in db.query(Section).all()}
    subjects_map = {sub.id: sub for sub in db.query(Subject).all()}
    lecturers_map = {u.id: u.name for u in db.query(User).filter(User.role == UserRole.LECTURER).all()}

    attendance_breakdown = []
    total_low_students_all = 0

    for (b_id, sec_id, sub_id), group_sess_ids in groups.items():
        total_sess_count = len(group_sess_ids)
        sub_obj = subjects_map.get(sub_id)
        sub_name = f"{sub_obj.code} - {sub_obj.name}" if sub_obj else "Unknown"
        lecturer_name = lecturers_map.get(sub_obj.lecturer_id, "Unassigned") if sub_obj else "Unassigned"

        # Students enrolled in this section or subject
        stu_q = db.query(User.id).filter(User.role == UserRole.STUDENT)
        if sec_id:
            stu_q = stu_q.filter(User.section_id == sec_id)
        elif b_id:
            stu_q = stu_q.filter(User.batch_id == b_id)
        student_ids = [r[0] for r in stu_q.all()]
        enrolled_count = len(student_ids)

        # Bulk attendance count for this group
        if total_sess_count > 0 and student_ids:
            stats = (
                db.query(
                    Attendance.student_id,
                    func.sum(case((Attendance.status.in_([AttendanceStatus.PRESENT, AttendanceStatus.LATE]), 1), else_=0)).label("attended")
                )
                .filter(Attendance.session_id.in_(group_sess_ids))
                .filter(Attendance.student_id.in_(student_ids))
                .group_by(Attendance.student_id)
                .all()
            )
            attended_map = {row.student_id: int(row.attended or 0) for row in stats}

            low_count = 0
            pct_sum = 0.0
            for sid in student_ids:
                attended = attended_map.get(sid, 0)
                pct = (attended / total_sess_count * 100)
                if pct < 75.0:
                    low_count += 1
                pct_sum += pct

            avg_pct = round(pct_sum / enrolled_count, 1) if enrolled_count > 0 else 0.0
            total_low_students_all += low_count
        else:
            avg_pct = 0.0
            low_count = 0

        attendance_breakdown.append({
            "batch": batches_map.get(b_id, "All"),
            "section": sections_map.get(sec_id, "All"),
            "subject": sub_name,
            "lecturer": lecturer_name,
            "sessions_count": total_sess_count,
            "enrolled_students": enrolled_count,
            "avg_attendance_pct": avg_pct,
            "low_attendance_students": low_count
        })

    # -------------------------------------------------------------------------
    # 2. Equipment Utilization
    # -------------------------------------------------------------------------
    equipment_items = db.query(Equipment).all()
    total_equipment_types = len(equipment_items)
    total_equipment_units = sum(e.quantity for e in equipment_items)
    total_available_units = sum(e.available_qty for e in equipment_items)

    bookings_query = db.query(EquipmentBooking)
    if start_dt:
        bookings_query = bookings_query.filter(EquipmentBooking.start_time >= start_dt)
    if end_dt:
        bookings_query = bookings_query.filter(EquipmentBooking.start_time < end_dt + timedelta(days=1))

    all_bookings = bookings_query.all()
    total_bookings = len(all_bookings)
    approved_bookings = sum(1 for b in all_bookings if b.status == BookingStatus.APPROVED)
    rejected_bookings = sum(1 for b in all_bookings if b.status == BookingStatus.REJECTED)
    pending_bookings = sum(1 for b in all_bookings if b.status == BookingStatus.PENDING)

    # Top Booked Equipment
    eq_booking_counts = (
        db.query(
            EquipmentBooking.equipment_id,
            func.count(EquipmentBooking.id).label("booking_count"),
            func.sum(case((EquipmentBooking.status == BookingStatus.APPROVED, 1), else_=0)).label("approved_count")
        )
        .group_by(EquipmentBooking.equipment_id)
        .order_by(func.count(EquipmentBooking.id).desc())
        .limit(10)
        .all()
    )

    eq_map = {e.id: e for e in equipment_items}
    top_equipment = []
    for row in eq_booking_counts:
        eq = eq_map.get(row.equipment_id)
        if eq:
            top_equipment.append({
                "id": eq.id,
                "name": eq.name,
                "category": eq.category or "General",
                "condition": eq.condition.value if hasattr(eq.condition, 'value') else str(eq.condition),
                "total_bookings": int(row.booking_count or 0),
                "approved_bookings": int(row.approved_count or 0),
                "available_qty": eq.available_qty,
                "total_qty": eq.quantity
            })

    # -------------------------------------------------------------------------
    # 3. Most-Borrowed Books
    # -------------------------------------------------------------------------
    top_books_query = (
        db.query(
            Resource.id,
            Resource.name,
            Resource.author,
            Resource.isbn,
            Resource.quantity,
            Resource.available_qty,
            func.count(ResourceLoan.id).label("loan_count")
        )
        .join(ResourceLoan, ResourceLoan.resource_id == Resource.id, isouter=True)
        .filter(Resource.type == ResourceType.BOOK)
        .group_by(Resource.id)
        .order_by(func.count(ResourceLoan.id).desc())
        .limit(10)
        .all()
    )

    most_borrowed_books = []
    for b in top_books_query:
        most_borrowed_books.append({
            "id": b.id,
            "title": b.name,
            "author": b.author or "N/A",
            "isbn": b.isbn or "N/A",
            "times_borrowed": int(b.loan_count or 0),
            "available_copies": b.available_qty,
            "total_copies": b.quantity
        })

    # -------------------------------------------------------------------------
    # 4. Overdue Loans & Outstanding Fines
    # -------------------------------------------------------------------------
    now = datetime.utcnow()
    overdue_loans_query = (
        db.query(ResourceLoan)
        .filter(
            ResourceLoan.returned_at.is_(None),
            ResourceLoan.due_date < now
        )
        .order_by(ResourceLoan.due_date.asc())
        .all()
    )

    overdue_loans = []
    total_fines = 0.0

    for loan in overdue_loans_query:
        student = db.query(User).filter(User.id == loan.student_id).first()
        resource = db.query(Resource).filter(Resource.id == loan.resource_id).first()
        days_late = (now - loan.due_date).days if loan.due_date else 0
        fine = float(days_late * 5.0)
        total_fines += fine

        overdue_loans.append({
            "loan_id": loan.id,
            "student_name": student.name if student else "Unknown",
            "student_roll_no": student.student_id if student else f"U-{loan.student_id}",
            "book_title": resource.name if resource else "Unknown",
            "isbn": resource.isbn if resource else "N/A",
            "due_date": loan.due_date.strftime("%Y-%m-%d") if loan.due_date else "N/A",
            "days_overdue": days_late,
            "fine_amount": fine
        })

    return {
        "generated_at": now.strftime("%Y-%m-%d %H:%M UTC"),
        "filters": {
            "batch": batches_map.get(batch_id, "All Batches"),
            "section": sections_map.get(section_id, "All Sections"),
            "subject": subjects_map[subject_id].name if subject_id and subject_id in subjects_map else "All Subjects",
            "start_date": start_date or "Beginning",
            "end_date": end_date or "Current Date"
        },
        "attendance_breakdown": attendance_breakdown,
        "equipment_stats": {
            "total_types": total_equipment_types,
            "total_units": total_equipment_units,
            "available_units": total_available_units,
            "total_bookings": total_bookings,
            "approved_bookings": approved_bookings,
            "rejected_bookings": rejected_bookings,
            "pending_bookings": pending_bookings,
            "top_equipment": top_equipment
        },
        "library_stats": {
            "most_borrowed_books": most_borrowed_books,
            "overdue_count": len(overdue_loans),
            "total_fines_accrued": total_fines,
            "overdue_loans": overdue_loans
        }
    }


def generate_hod_summary_excel(hod_data: Dict[str, Any]) -> io.BytesIO:
    """Generate multi-tab HOD Executive Summary Excel report"""
    wb = openpyxl.Workbook()

    # Tab 1: Attendance Summary
    ws1 = wb.active
    ws1.title = "Course Attendance"
    ws1.views.sheetView[0].showGridLines = True

    # Styling constants
    header_fill = PatternFill(start_color="1E293B", end_color="1E293B", fill_type="solid")
    indigo_fill = PatternFill(start_color="4F46E5", end_color="4F46E5", fill_type="solid")
    subtle_fill = PatternFill(start_color="F8FAFC", end_color="F8FAFC", fill_type="solid")
    danger_fill = PatternFill(start_color="FEE2E2", end_color="FEE2E2", fill_type="solid")
    border = Border(
        left=Side(style='thin', color="CBD5E1"),
        right=Side(style='thin', color="CBD5E1"),
        top=Side(style='thin', color="CBD5E1"),
        bottom=Side(style='thin', color="CBD5E1")
    )

    # Sheet 1: Header
    ws1.merge_cells("A1:H1")
    ws1["A1"].value = "HOD EXECUTIVE SUMMARY - COURSE ATTENDANCE BREAKDOWN"
    ws1["A1"].font = Font(name="Calibri", size=14, bold=True, color="FFFFFF")
    ws1["A1"].fill = header_fill
    ws1["A1"].alignment = Alignment(horizontal="center", vertical="center")
    ws1.row_dimensions[1].height = 32

    att_headers = [
        ("Batch", 18), ("Section", 12), ("Course / Subject", 30),
        ("Lecturer", 22), ("Sessions", 10), ("Enrolled", 10),
        ("Average %", 14), ("Under 75% Students", 20)
    ]

    for col_idx, (h_name, width) in enumerate(att_headers, start=1):
        cell = ws1.cell(row=3, column=col_idx, value=h_name)
        cell.font = Font(name="Calibri", size=10, bold=True, color="FFFFFF")
        cell.fill = indigo_fill
        cell.alignment = Alignment(horizontal="center", vertical="center")
        cell.border = border
        ws1.column_dimensions[get_column_letter(col_idx)].width = width
    ws1.row_dimensions[3].height = 24

    r_idx = 4
    for row in hod_data["attendance_breakdown"]:
        is_low = row["avg_attendance_pct"] < 75.0
        ws1.row_dimensions[r_idx].height = 18

        values = [
            row["batch"], row["section"], row["subject"], row["lecturer"],
            row["sessions_count"], row["enrolled_students"],
            f"{row['avg_attendance_pct']}%", row["low_attendance_students"]
        ]
        for c_idx, val in enumerate(values, start=1):
            cell = ws1.cell(row=r_idx, column=c_idx, value=val)
            cell.font = Font(name="Calibri", size=10, bold=(c_idx >= 7), color="991B1B" if is_low and c_idx >= 7 else "0F172A")
            cell.alignment = Alignment(horizontal="left" if c_idx in [1, 3, 4] else "center", vertical="center")
            cell.border = border
            if is_low and c_idx >= 7:
                cell.fill = danger_fill
            elif r_idx % 2 == 0:
                cell.fill = subtle_fill
        r_idx += 1

    # Tab 2: Equipment Utilization
    ws2 = wb.create_sheet(title="Equipment Utilization")
    ws2.views.sheetView[0].showGridLines = True

    ws2.merge_cells("A1:G1")
    ws2["A1"].value = "HOD EXECUTIVE SUMMARY - LAB EQUIPMENT UTILIZATION"
    ws2["A1"].font = Font(name="Calibri", size=14, bold=True, color="FFFFFF")
    ws2["A1"].fill = header_fill
    ws2["A1"].alignment = Alignment(horizontal="center", vertical="center")
    ws2.row_dimensions[1].height = 32

    # KPI summary cards in sheet 2
    eq_kpis = [
        ("Total Equipment Types:", hod_data["equipment_stats"]["total_types"]),
        ("Total Available Units:", f"{hod_data['equipment_stats']['available_units']} / {hod_data['equipment_stats']['total_units']}"),
        ("Total Reservations:", hod_data["equipment_stats"]["total_bookings"]),
        ("Approved Reservations:", hod_data["equipment_stats"]["approved_bookings"])
    ]
    for idx, (label, val) in enumerate(eq_kpis, start=1):
        c = ws2.cell(row=3, column=idx * 2 - 1, value=label)
        c.font = Font(name="Calibri", size=10, bold=True, color="475569")
        v = ws2.cell(row=3, column=idx * 2, value=val)
        v.font = Font(name="Calibri", size=10, bold=True, color="4F46E5")

    eq_headers = [
        ("Equipment Name", 30), ("Category", 18), ("Condition", 14),
        ("Total Bookings", 16), ("Approved", 12), ("Available / Total", 16)
    ]
    for col_idx, (h_name, width) in enumerate(eq_headers, start=1):
        cell = ws2.cell(row=5, column=col_idx, value=h_name)
        cell.font = Font(name="Calibri", size=10, bold=True, color="FFFFFF")
        cell.fill = indigo_fill
        cell.alignment = Alignment(horizontal="center", vertical="center")
        cell.border = border
        ws2.column_dimensions[get_column_letter(col_idx)].width = width
    ws2.row_dimensions[5].height = 24

    r_idx = 6
    for item in hod_data["equipment_stats"]["top_equipment"]:
        ws2.row_dimensions[r_idx].height = 18
        vals = [
            item["name"], item["category"], item["condition"],
            item["total_bookings"], item["approved_bookings"],
            f"{item['available_qty']} / {item['total_qty']}"
        ]
        for c_idx, val in enumerate(vals, start=1):
            cell = ws2.cell(row=r_idx, column=c_idx, value=val)
            cell.font = Font(name="Calibri", size=10)
            cell.alignment = Alignment(horizontal="left" if c_idx == 1 else "center", vertical="center")
            cell.border = border
            if r_idx % 2 == 0:
                cell.fill = subtle_fill
        r_idx += 1

    # Tab 3: Library & Overdue Loans
    ws3 = wb.create_sheet(title="Library & Overdue Loans")
    ws3.views.sheetView[0].showGridLines = True

    ws3.merge_cells("A1:F1")
    ws3["A1"].value = "HOD EXECUTIVE SUMMARY - MOST BORROWED BOOKS"
    ws3["A1"].font = Font(name="Calibri", size=13, bold=True, color="FFFFFF")
    ws3["A1"].fill = header_fill
    ws3["A1"].alignment = Alignment(horizontal="center", vertical="center")
    ws3.row_dimensions[1].height = 28

    lib_headers = [
        ("Book Title", 32), ("Author", 22), ("ISBN", 18),
        ("Times Borrowed", 16), ("Available Copies", 16), ("Total Copies", 14)
    ]
    for col_idx, (h_name, width) in enumerate(lib_headers, start=1):
        cell = ws3.cell(row=3, column=col_idx, value=h_name)
        cell.font = Font(name="Calibri", size=10, bold=True, color="FFFFFF")
        cell.fill = indigo_fill
        cell.alignment = Alignment(horizontal="center", vertical="center")
        cell.border = border
        ws3.column_dimensions[get_column_letter(col_idx)].width = width
    ws3.row_dimensions[3].height = 22

    r_idx = 4
    for b in hod_data["library_stats"]["most_borrowed_books"]:
        ws3.row_dimensions[r_idx].height = 18
        vals = [b["title"], b["author"], b["isbn"], b["times_borrowed"], b["available_copies"], b["total_copies"]]
        for c_idx, val in enumerate(vals, start=1):
            cell = ws3.cell(row=r_idx, column=c_idx, value=val)
            cell.font = Font(name="Calibri", size=10)
            cell.alignment = Alignment(horizontal="left" if c_idx <= 2 else "center", vertical="center")
            cell.border = border
            if r_idx % 2 == 0:
                cell.fill = subtle_fill
        r_idx += 1

    # Overdue Loans Table
    r_idx += 2
    ws3.merge_cells(f"A{r_idx}:G{r_idx}")
    ws3[f"A{r_idx}"].value = f"ACTIVE OVERDUE LOANS ({hod_data['library_stats']['overdue_count']} Books Overdue | Total Fines: Rs. {hod_data['library_stats']['total_fines_accrued']})"
    ws3[f"A{r_idx}"].font = Font(name="Calibri", size=12, bold=True, color="FFFFFF")
    ws3[f"A{r_idx}"].fill = PatternFill(start_color="991B1B", end_color="991B1B", fill_type="solid")
    ws3[f"A{r_idx}"].alignment = Alignment(horizontal="center", vertical="center")
    ws3.row_dimensions[r_idx].height = 26

    r_idx += 1
    overdue_headers = [
        ("Student Name", 24), ("Roll No", 16), ("Book Title", 30),
        ("ISBN", 16), ("Due Date", 14), ("Days Late", 12), ("Fine (Rs.)", 12)
    ]
    for col_idx, (h_name, width) in enumerate(overdue_headers, start=1):
        cell = ws3.cell(row=r_idx, column=col_idx, value=h_name)
        cell.font = Font(name="Calibri", size=10, bold=True, color="FFFFFF")
        cell.fill = PatternFill(start_color="B91C1C", end_color="B91C1C", fill_type="solid")
        cell.alignment = Alignment(horizontal="center", vertical="center")
        cell.border = border
    ws3.row_dimensions[r_idx].height = 22

    r_idx += 1
    for od in hod_data["library_stats"]["overdue_loans"]:
        ws3.row_dimensions[r_idx].height = 18
        vals = [
            od["student_name"], od["student_roll_no"], od["book_title"],
            od["isbn"], od["due_date"], od["days_overdue"], f"Rs. {od['fine_amount']}"
        ]
        for c_idx, val in enumerate(vals, start=1):
            cell = ws3.cell(row=r_idx, column=c_idx, value=val)
            cell.font = Font(name="Calibri", size=10, color="991B1B" if c_idx >= 6 else "0F172A", bold=(c_idx == 7))
            cell.alignment = Alignment(horizontal="left" if c_idx in [1, 3] else "center", vertical="center")
            cell.border = border
            cell.fill = danger_fill if r_idx % 2 == 0 else PatternFill(fill_type=None)
        r_idx += 1

    buffer = io.BytesIO()
    wb.save(buffer)
    buffer.seek(0)
    return buffer


def generate_hod_summary_pdf(hod_data: Dict[str, Any]) -> io.BytesIO:
    """Generate HOD Executive Operations PDF report"""
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=landscape(letter),
        leftMargin=36,
        rightMargin=36,
        topMargin=36,
        bottomMargin=46
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle('HODTitle', parent=styles['Normal'], fontName='Helvetica-Bold', fontSize=15, leading=19, textColor=colors.HexColor("#0f172a"))
    sec_title_style = ParagraphStyle('HODSec', parent=styles['Normal'], fontName='Helvetica-Bold', fontSize=11, leading=14, textColor=colors.HexColor("#1e293b"))
    subtitle_style = ParagraphStyle('HODSub', parent=styles['Normal'], fontName='Helvetica', fontSize=8, leading=11, textColor=colors.HexColor("#64748b"))

    th = ParagraphStyle('TH', fontName='Helvetica-Bold', fontSize=7.5, leading=9, textColor=colors.white, alignment=1)
    td = ParagraphStyle('TD', fontName='Helvetica', fontSize=7.5, leading=9, textColor=colors.HexColor("#0f172a"))
    td_c = ParagraphStyle('TDC', fontName='Helvetica', fontSize=7.5, leading=9, textColor=colors.HexColor("#0f172a"), alignment=1)
    td_danger = ParagraphStyle('TDD', fontName='Helvetica-Bold', fontSize=7.5, leading=9, textColor=colors.HexColor("#991b1b"), alignment=1)

    story = []

    # Title & Metadata
    story.append(Paragraph("UNIVERSITY OF SWABI - HOD EXECUTIVE SUMMARY REPORT", title_style))
    story.append(Paragraph(f"Campus Operations, Attendance, Equipment & Library Analytics | Generated: {hod_data['generated_at']}", subtitle_style))
    story.append(Spacer(1, 10))

    # 1. Course Attendance Breakdown
    story.append(Paragraph("1. Course Attendance Performance by Batch & Section", sec_title_style))
    story.append(Spacer(1, 4))

    att_table_data = [[
        Paragraph("Batch", th), Paragraph("Section", th), Paragraph("Subject", th),
        Paragraph("Lecturer", th), Paragraph("Sessions", th), Paragraph("Enrolled", th),
        Paragraph("Avg %", th), Paragraph("Under 75%", th)
    ]]

    t_styles = [
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor("#1e293b")),
        ('BOX', (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ('INNERGRID', (0, 0), (-1, -1), 0.5, colors.HexColor("#e2e8f0")),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ('TOPPADDING', (0, 0), (-1, -1), 2.5),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 2.5),
    ]

    for idx, row in enumerate(hod_data["attendance_breakdown"], start=1):
        is_low = row["avg_attendance_pct"] < 75.0
        pct_p = Paragraph(f"{row['avg_attendance_pct']}%", td_danger if is_low else td_c)

        att_table_data.append([
            Paragraph(row["batch"], td),
            Paragraph(row["section"], td_c),
            Paragraph(row["subject"], td),
            Paragraph(row["lecturer"], td),
            Paragraph(str(row["sessions_count"]), td_c),
            Paragraph(str(row["enrolled_students"]), td_c),
            pct_p,
            Paragraph(str(row["low_attendance_students"]), td_danger if row["low_attendance_students"] > 0 else td_c)
        ])
        if is_low:
            t_styles.append(('BACKGROUND', (0, idx), (-1, idx), colors.HexColor("#fee2e2")))
        elif idx % 2 == 0:
            t_styles.append(('BACKGROUND', (0, idx), (-1, idx), colors.HexColor("#f8fafc")))

    att_table = Table(att_table_data, colWidths=[100, 55, 180, 140, 50, 50, 60, 85], repeatRows=1)
    att_table.setStyle(TableStyle(t_styles))
    story.append(att_table)
    story.append(Spacer(1, 14))

    # 2. Equipment Utilization & Top Booked Items
    story.append(Paragraph("2. Lab Equipment Utilization & Reservations", sec_title_style))
    story.append(Spacer(1, 4))

    eq_stats = hod_data["equipment_stats"]
    eq_summary_p = f"Total Equipment Items: <b>{eq_stats['total_types']}</b> ({eq_stats['available_units']}/{eq_stats['total_units']} units available) | Total Bookings: <b>{eq_stats['total_bookings']}</b> (Approved: {eq_stats['approved_bookings']} | Pending: {eq_stats['pending_bookings']} | Rejected: {eq_stats['rejected_bookings']})"
    story.append(Paragraph(eq_summary_p, subtitle_style))
    story.append(Spacer(1, 4))

    eq_table_data = [[
        Paragraph("Equipment Name", th), Paragraph("Category", th), Paragraph("Condition", th),
        Paragraph("Total Bookings", th), Paragraph("Approved", th), Paragraph("Available / Total", th)
    ]]
    eq_styles = [
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor("#4f46e5")),
        ('BOX', (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ('INNERGRID', (0, 0), (-1, -1), 0.5, colors.HexColor("#e2e8f0")),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ('TOPPADDING', (0, 0), (-1, -1), 2.5),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 2.5),
    ]

    for idx, item in enumerate(eq_stats["top_equipment"], start=1):
        eq_table_data.append([
            Paragraph(item["name"], td),
            Paragraph(item["category"], td_c),
            Paragraph(item["condition"].upper(), td_c),
            Paragraph(str(item["total_bookings"]), td_c),
            Paragraph(str(item["approved_bookings"]), td_c),
            Paragraph(f"{item['available_qty']} / {item['total_qty']}", td_c)
        ])
        if idx % 2 == 0:
            eq_styles.append(('BACKGROUND', (0, idx), (-1, idx), colors.HexColor("#f8fafc")))

    eq_table = Table(eq_table_data, colWidths=[240, 110, 80, 85, 85, 120])
    eq_table.setStyle(TableStyle(eq_styles))
    story.append(eq_table)
    story.append(Spacer(1, 14))

    # 3. Library & Overdue Loans
    story.append(Paragraph(f"3. Library Overdue Loans ({hod_data['library_stats']['overdue_count']} Books Overdue | Total Fines: Rs. {hod_data['library_stats']['total_fines_accrued']})", sec_title_style))
    story.append(Spacer(1, 4))

    od_table_data = [[
        Paragraph("Student Name", th), Paragraph("Roll No", th), Paragraph("Book Title", th),
        Paragraph("ISBN", th), Paragraph("Due Date", th), Paragraph("Days Overdue", th), Paragraph("Fine (Rs.)", th)
    ]]
    od_styles = [
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor("#b91c1c")),
        ('BOX', (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
        ('INNERGRID', (0, 0), (-1, -1), 0.5, colors.HexColor("#e2e8f0")),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ('TOPPADDING', (0, 0), (-1, -1), 2.5),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 2.5),
    ]

    for idx, od in enumerate(hod_data["library_stats"]["overdue_loans"], start=1):
        od_table_data.append([
            Paragraph(od["student_name"], td),
            Paragraph(od["student_roll_no"], td_c),
            Paragraph(od["book_title"], td),
            Paragraph(od["isbn"], td_c),
            Paragraph(od["due_date"], td_c),
            Paragraph(str(od["days_overdue"]), td_danger),
            Paragraph(f"Rs. {od['fine_amount']}", td_danger),
        ])
        od_styles.append(('BACKGROUND', (0, idx), (-1, idx), colors.HexColor("#fee2e2") if idx % 2 == 0 else colors.HexColor("#fff1f2")))

    if len(od_table_data) == 1:
        od_table_data.append([Paragraph("No active overdue loans. All borrowed books are returned on schedule.", td)] + [Paragraph("", td)] * 6)

    od_table = Table(od_table_data, colWidths=[140, 85, 200, 95, 75, 65, 60])
    od_table.setStyle(TableStyle(od_styles))
    story.append(od_table)

    doc.build(story, canvasmaker=NumberedCanvas)
    buffer.seek(0)
    return buffer
