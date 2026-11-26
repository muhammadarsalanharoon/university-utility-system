"""Pytest tests for Attendance Reports and HOD Summary Exports:
- Role permissions: Student sees own record only, Lecturer sees assigned subjects only, Admin/HOD sees all.
- Export streaming: Excel (.xlsx) and PDF (.pdf) generation and response headers.
- HOD Summary report: Multi-department aggregation and RBAC restrictions.
"""

import io
import pytest
import openpyxl
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
from datetime import datetime, timedelta

from app.main import app
from app.database import SessionLocal
from app.models.user import User, UserRole
from app.models.academic import Department, Batch, Section
from app.models.subject import Subject
from app.models.enrollment import Enrollment
from app.models.session import Session as LectureSession
from app.models.attendance import Attendance, AttendanceStatus, AttendanceMethod
from app.models.equipment import Equipment, EquipmentBooking, BookingStatus
from app.models.resource import Resource, ResourceLoan, ResourceType
from app.core.security import get_password_hash, create_access_token


@pytest.fixture
def db():
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture
def test_setup(db: Session):
    """Seed test fixtures for reports testing"""
    # 1. Admin
    admin = db.query(User).filter(User.email == "rep_admin@uoswabi.edu.pk").first()
    if not admin:
        admin = User(
            email="rep_admin@uoswabi.edu.pk",
            name="Report Admin",
            password_hash=get_password_hash("Admin123!"),
            role=UserRole.SUPER_ADMIN
        )
        db.add(admin)
        db.commit()
        db.refresh(admin)

    # 2. Lecturers
    lecturer1 = db.query(User).filter(User.email == "rep_lec1@uoswabi.edu.pk").first()
    if not lecturer1:
        lecturer1 = User(
            email="rep_lec1@uoswabi.edu.pk",
            name="Report Lecturer 1",
            password_hash=get_password_hash("Lec123!"),
            role=UserRole.LECTURER
        )
        db.add(lecturer1)
        db.commit()
        db.refresh(lecturer1)

    lecturer2 = db.query(User).filter(User.email == "rep_lec2@uoswabi.edu.pk").first()
    if not lecturer2:
        lecturer2 = User(
            email="rep_lec2@uoswabi.edu.pk",
            name="Report Lecturer 2",
            password_hash=get_password_hash("Lec123!"),
            role=UserRole.LECTURER
        )
        db.add(lecturer2)
        db.commit()
        db.refresh(lecturer2)

    # 3. Department, Batch, Section
    dept = db.query(Department).filter(Department.code == "CS-REP").first()
    if not dept:
        dept = Department(name="Report CS Dept", code="CS-REP")
        db.add(dept)
        db.commit()
        db.refresh(dept)

    batch = db.query(Batch).filter(Batch.name == "Batch-REP-2024").first()
    if not batch:
        batch = Batch(name="Batch-REP-2024", description="Report Testing Batch")
        db.add(batch)
        db.commit()
        db.refresh(batch)

    section = db.query(Section).filter(Section.name == "Sec-REP-A").first()
    if not section:
        section = Section(name="Sec-REP-A", batch_id=batch.id)
        db.add(section)
        db.commit()
        db.refresh(section)

    # 4. Students
    stu1 = db.query(User).filter(User.email == "rep_stu1@uoswabi.edu.pk").first()
    if not stu1:
        stu1 = User(
            email="rep_stu1@uoswabi.edu.pk",
            name="Alice Student",
            password_hash=get_password_hash("Stu123!"),
            role=UserRole.STUDENT,
            student_id="REP-001",
            batch_id=batch.id,
            section_id=section.id
        )
        db.add(stu1)
        db.commit()
        db.refresh(stu1)

    stu2 = db.query(User).filter(User.email == "rep_stu2@uoswabi.edu.pk").first()
    if not stu2:
        stu2 = User(
            email="rep_stu2@uoswabi.edu.pk",
            name="Bob Student",
            password_hash=get_password_hash("Stu123!"),
            role=UserRole.STUDENT,
            student_id="REP-002",
            batch_id=batch.id,
            section_id=section.id
        )
        db.add(stu2)
        db.commit()
        db.refresh(stu2)

    # 5. Subjects
    sub1 = db.query(Subject).filter(Subject.code == "CS-REP-101").first()
    if not sub1:
        sub1 = Subject(
            name="Introduction to Programming",
            code="CS-REP-101",
            semester=1,
            department_id=dept.id,
            lecturer_id=lecturer1.id
        )
        db.add(sub1)
        db.commit()
        db.refresh(sub1)

    sub2 = db.query(Subject).filter(Subject.code == "CS-REP-201").first()
    if not sub2:
        sub2 = Subject(
            name="Data Structures",
            code="CS-REP-201",
            semester=2,
            department_id=dept.id,
            lecturer_id=lecturer2.id
        )
        db.add(sub2)
        db.commit()
        db.refresh(sub2)

    # 6. Enrollments
    for stu in [stu1, stu2]:
        for sub in [sub1, sub2]:
            enr = db.query(Enrollment).filter(Enrollment.student_id == stu.id, Enrollment.subject_id == sub.id).first()
            if not enr:
                enr = Enrollment(student_id=stu.id, subject_id=sub.id, academic_year="2025-2026")
                db.add(enr)
    db.commit()

    # 7. Lecture Sessions & Attendance Records
    today = datetime.utcnow().date()
    sess1 = db.query(LectureSession).filter(LectureSession.subject_id == sub1.id, LectureSession.room == "Rep Room 101").first()
    if not sess1:
        sess1 = LectureSession(
            subject_id=sub1.id,
            batch_id=batch.id,
            section_id=section.id,
            date=datetime(today.year, today.month, today.day, 9, 0),
            start_time=datetime(today.year, today.month, today.day, 9, 0),
            end_time=datetime(today.year, today.month, today.day, 10, 0),
            room="Rep Room 101"
        )
        db.add(sess1)
        db.commit()
        db.refresh(sess1)

    sess2 = db.query(LectureSession).filter(LectureSession.subject_id == sub1.id, LectureSession.room == "Rep Room 102").first()
    if not sess2:
        sess2 = LectureSession(
            subject_id=sub1.id,
            batch_id=batch.id,
            section_id=section.id,
            date=datetime(today.year, today.month, today.day, 10, 30),
            start_time=datetime(today.year, today.month, today.day, 10, 30),
            end_time=datetime(today.year, today.month, today.day, 11, 30),
            room="Rep Room 102"
        )
        db.add(sess2)
        db.commit()
        db.refresh(sess2)

    # Student 1: Present in both sessions (100%)
    for sess in [sess1, sess2]:
        att = db.query(Attendance).filter(Attendance.session_id == sess.id, Attendance.student_id == stu1.id).first()
        if not att:
            att = Attendance(
                session_id=sess.id,
                student_id=stu1.id,
                status=AttendanceStatus.PRESENT,
                method=AttendanceMethod.QR_CODE
            )
            db.add(att)

    # Student 2: Present in sess1, Absent in sess2 (50% -> <75% low attendance flag)
    att_s2_1 = db.query(Attendance).filter(Attendance.session_id == sess1.id, Attendance.student_id == stu2.id).first()
    if not att_s2_1:
        att_s2_1 = Attendance(
            session_id=sess1.id,
            student_id=stu2.id,
            status=AttendanceStatus.PRESENT,
            method=AttendanceMethod.QR_CODE
        )
        db.add(att_s2_1)

    att_s2_2 = db.query(Attendance).filter(Attendance.session_id == sess2.id, Attendance.student_id == stu2.id).first()
    if not att_s2_2:
        att_s2_2 = Attendance(
            session_id=sess2.id,
            student_id=stu2.id,
            status=AttendanceStatus.ABSENT,
            method=AttendanceMethod.MANUAL
        )
        db.add(att_s2_2)

    # 8. Equipment & Bookings for HOD report
    eq = db.query(Equipment).filter(Equipment.name == "Report Oscilloscope").first()
    if not eq:
        eq = Equipment(
            name="Report Oscilloscope",
            category="Electronics",
            quantity=5,
            available_qty=4
        )
        db.add(eq)
        db.commit()
        db.refresh(eq)

    bk = db.query(EquipmentBooking).filter(EquipmentBooking.equipment_id == eq.id).first()
    if not bk:
        bk = EquipmentBooking(
            equipment_id=eq.id,
            user_id=stu1.id,
            start_time=datetime.utcnow() - timedelta(days=1),
            end_time=datetime.utcnow() + timedelta(hours=2),
            purpose="Circuits Lab Work",
            status=BookingStatus.APPROVED
        )
        db.add(bk)

    # 9. Resource & Overdue Loan for HOD report
    book = db.query(Resource).filter(Resource.name == "Report Algorithms Guide").first()
    if not book:
        book = Resource(
            name="Report Algorithms Guide",
            author="Cormen et al.",
            type=ResourceType.BOOK,
            isbn="978-0262033848",
            quantity=3,
            available_qty=2
        )
        db.add(book)
        db.commit()
        db.refresh(book)

    loan = db.query(ResourceLoan).filter(ResourceLoan.resource_id == book.id).first()
    if not loan:
        loan = ResourceLoan(
            resource_id=book.id,
            student_id=stu2.id,
            issued_at=datetime.utcnow() - timedelta(days=10),
            due_date=datetime.utcnow() - timedelta(days=3),
            returned_at=None
        )
        db.add(loan)

    db.commit()

    yield {
        "admin": admin,
        "lec1": lecturer1,
        "lec2": lecturer2,
        "stu1": stu1,
        "stu2": stu2,
        "batch": batch,
        "section": section,
        "sub1": sub1,
        "sub2": sub2,
        "sess1": sess1,
        "sess2": sess2,
    }

    # Teardown / cleanup test data so isolated tests stay completely pure
    try:
        db.query(Attendance).filter(Attendance.session_id.in_([sess1.id, sess2.id])).delete(synchronize_session=False)
        db.query(LectureSession).filter(LectureSession.id.in_([sess1.id, sess2.id])).delete(synchronize_session=False)
        db.query(Enrollment).filter(Enrollment.subject_id.in_([sub1.id, sub2.id])).delete(synchronize_session=False)
        db.query(ResourceLoan).filter(ResourceLoan.resource_id == book.id).delete(synchronize_session=False)
        db.query(EquipmentBooking).filter(EquipmentBooking.equipment_id == eq.id).delete(synchronize_session=False)
        db.query(Equipment).filter(Equipment.id == eq.id).delete(synchronize_session=False)
        db.query(Resource).filter(Resource.id == book.id).delete(synchronize_session=False)
        db.query(Subject).filter(Subject.id.in_([sub1.id, sub2.id])).delete(synchronize_session=False)
        db.query(User).filter(User.id.in_([stu1.id, stu2.id, lecturer1.id, lecturer2.id, admin.id])).delete(synchronize_session=False)
        db.query(Section).filter(Section.id == section.id).delete(synchronize_session=False)
        db.query(Batch).filter(Batch.id == batch.id).delete(synchronize_session=False)
        db.query(Department).filter(Department.id == dept.id).delete(synchronize_session=False)
        db.commit()
    except Exception:
        db.rollback()


def make_auth_headers(user: User) -> dict:
    token = create_access_token({"sub": str(user.id), "email": user.email, "role": user.role.value})
    return {"Authorization": f"Bearer {token}"}


# =============================================================================
# Attendance Report Tests
# =============================================================================

def test_attendance_report_json_admin(client: TestClient, test_setup: dict):
    """Admin can query attendance report with filters and see all students"""
    headers = make_auth_headers(test_setup["admin"])
    sub1_id = test_setup["sub1"].id
    res = client.get(f"/api/v1/reports/attendance?subject_id={sub1_id}", headers=headers)
    assert res.status_code == 200
    data = res.json()

    assert "summary" in data
    assert "students" in data
    assert data["summary"]["total_sessions"] >= 2
    assert len(data["students"]) >= 2

    # Check student 1 (100%) and student 2 (50% -> is_low=True)
    stu_map = {s["student_id"]: s for s in data["students"]}
    assert "REP-001" in stu_map
    assert "REP-002" in stu_map
    assert stu_map["REP-001"]["percentage"] == 100.0
    assert not stu_map["REP-001"]["is_low"]
    assert stu_map["REP-002"]["percentage"] == 50.0
    assert stu_map["REP-002"]["is_low"] is True


def test_attendance_report_student_sees_own_record_only(client: TestClient, test_setup: dict):
    """Student must see only their own attendance record, regardless of filters"""
    stu1_headers = make_auth_headers(test_setup["stu1"])
    sub1_id = test_setup["sub1"].id

    res = client.get(f"/api/v1/reports/attendance?subject_id={sub1_id}", headers=stu1_headers)
    assert res.status_code == 200
    data = res.json()

    assert len(data["students"]) == 1
    assert data["students"][0]["student_id"] == "REP-001"
    assert data["students"][0]["percentage"] == 100.0


def test_attendance_report_lecturer_own_subject_vs_forbidden(client: TestClient, test_setup: dict):
    """Lecturer can view report for their own subject, but gets 403 on another lecturer's subject"""
    lec1_headers = make_auth_headers(test_setup["lec1"])
    sub1_id = test_setup["sub1"].id
    sub2_id = test_setup["sub2"].id  # taught by lec2

    # Own subject -> OK
    res_own = client.get(f"/api/v1/reports/attendance?subject_id={sub1_id}", headers=lec1_headers)
    assert res_own.status_code == 200

    # Other lecturer's subject -> 403 Forbidden
    res_other = client.get(f"/api/v1/reports/attendance?subject_id={sub2_id}", headers=lec1_headers)
    assert res_other.status_code == 403
    assert "authorized" in res_other.json()["detail"].lower()


def test_attendance_export_excel(client: TestClient, test_setup: dict):
    """Excel export endpoint returns valid .xlsx content with correct headers"""
    headers = make_auth_headers(test_setup["admin"])
    sub1_id = test_setup["sub1"].id

    res = client.get(f"/api/v1/reports/attendance/export/excel?subject_id={sub1_id}", headers=headers)
    assert res.status_code == 200
    assert res.headers["content-type"] == "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    assert "attachment; filename=" in res.headers["content-disposition"]
    assert "attendance_report_" in res.headers["content-disposition"]
    assert res.headers["content-disposition"].endswith(".xlsx\"")

    # Verify openpyxl can parse the output stream
    wb = openpyxl.load_workbook(io.BytesIO(res.content))
    assert "Attendance Report" in wb.sheetnames
    ws = wb["Attendance Report"]
    # Check university header title
    assert "UNIVERSITY OF SWABI" in str(ws.cell(row=1, column=1).value)
    # Check presence of student names in the sheet
    cell_values = [str(cell.value) for row in ws.iter_rows() for cell in row if cell.value is not None]
    assert any("Alice Student" in v for v in cell_values)
    assert any("Bob Student" in v for v in cell_values)


def test_attendance_export_pdf(client: TestClient, test_setup: dict):
    """PDF export endpoint returns valid %PDF- header and streaming response"""
    headers = make_auth_headers(test_setup["admin"])
    sub1_id = test_setup["sub1"].id

    res = client.get(f"/api/v1/reports/attendance/export/pdf?subject_id={sub1_id}", headers=headers)
    assert res.status_code == 200
    assert res.headers["content-type"] == "application/pdf"
    assert "attachment; filename=" in res.headers["content-disposition"]
    assert res.headers["content-disposition"].endswith(".pdf\"")

    # PDF binary signature check
    assert res.content.startswith(b"%PDF-")
    assert len(res.content) > 1000


# =============================================================================
# HOD Summary Report Tests
# =============================================================================

def test_hod_summary_json_admin(client: TestClient, test_setup: dict):
    """Admin can retrieve full HOD executive summary JSON"""
    headers = make_auth_headers(test_setup["admin"])
    res = client.get("/api/v1/reports/hod-summary", headers=headers)
    assert res.status_code == 200
    data = res.json()

    assert "attendance_breakdown" in data
    assert "equipment_stats" in data
    assert "library_stats" in data
    assert "filters" in data

    # Verify equipment stats
    eq_stats = data["equipment_stats"]
    assert eq_stats["total_units"] >= 5
    assert eq_stats["approved_bookings"] >= 1

    # Verify library stats & overdue loans
    lib_stats = data["library_stats"]
    assert lib_stats["overdue_count"] >= 1
    assert any(loan["student_name"] == "Bob Student" for loan in lib_stats["overdue_loans"])


def test_hod_summary_rbac_restrictions(client: TestClient, test_setup: dict):
    """Students and Lecturers must be forbidden from accessing HOD summary reports"""
    stu_headers = make_auth_headers(test_setup["stu1"])
    lec_headers = make_auth_headers(test_setup["lec1"])

    res_stu = client.get("/api/v1/reports/hod-summary", headers=stu_headers)
    assert res_stu.status_code == 403

    res_lec = client.get("/api/v1/reports/hod-summary", headers=lec_headers)
    assert res_lec.status_code == 403


def test_hod_summary_export_excel(client: TestClient, test_setup: dict):
    """HOD summary Excel export returns multi-tab workbook"""
    headers = make_auth_headers(test_setup["admin"])
    res = client.get("/api/v1/reports/hod-summary/export/excel", headers=headers)
    assert res.status_code == 200
    assert res.headers["content-type"] == "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"

    wb = openpyxl.load_workbook(io.BytesIO(res.content))
    # Must have the 3 analytical tabs
    assert "Course Attendance" in wb.sheetnames
    assert "Equipment Utilization" in wb.sheetnames
    assert "Library & Overdue Loans" in wb.sheetnames


def test_hod_summary_export_pdf(client: TestClient, test_setup: dict):
    """HOD summary PDF export returns valid PDF stream"""
    headers = make_auth_headers(test_setup["admin"])
    res = client.get("/api/v1/reports/hod-summary/export/pdf", headers=headers)
    assert res.status_code == 200
    assert res.headers["content-type"] == "application/pdf"
    assert res.content.startswith(b"%PDF-")
    assert len(res.content) > 1500
