"""Pytest tests for In-App Notifications and Low-Attendance Alerts:
1. Notification CRUD endpoints (list, unread count, mark one read, mark all read)
2. Low attendance alerts for student and lecturer
3. De-duplication: never create duplicate notification for same event
4. Equipment booking approved/rejected notifications
5. Library book due in 2 days and overdue notifications (student and librarian)
6. Timetable upload notification for section students
7. Admin attendance threshold configuration & audit logging
"""

import pytest
from datetime import datetime, timedelta
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session
import io

from app.main import app
from app.database import SessionLocal
from app.models.user import User, UserRole
from app.models.department import Department
from app.models.subject import Subject
from app.models.session import Session as LectureSession, SessionType
from app.models.attendance import Attendance, AttendanceStatus, AttendanceMethod
from app.models.academic import Batch, Section, Timetable
from app.models.equipment import Equipment, EquipmentBooking, BookingStatus
from app.models.resource import Resource, ResourceLoan, ResourceType
from app.models.notification import Notification, NotificationType
from app.models.audit_log import AuditLog
from app.core.security import get_password_hash, create_access_token
from app.services.notification_service import (
    create_notification,
    check_low_attendance_alerts,
    check_library_due_dates,
    get_attendance_threshold,
    set_attendance_threshold,
    run_daily_checks,
)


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
def notif_test_setup(db: Session):
    """Setup test users: admin, lecturer, librarian, student"""
    dept = db.query(Department).filter(Department.code == "NOTIF_DEPT").first()
    if not dept:
        dept = Department(name="Notification Testing Dept", code="NOTIF_DEPT")
        db.add(dept)
        db.commit()
        db.refresh(dept)

    # 1. Admin
    admin = db.query(User).filter(User.email == "admin_notif@uoswabi.edu.pk").first()
    if not admin:
        admin = User(
            email="admin_notif@uoswabi.edu.pk",
            name="Admin Notif",
            password_hash=get_password_hash("AdminPass123"),
            role=UserRole.SUPER_ADMIN,
            department_id=dept.id
        )
        db.add(admin)

    # 2. Lecturer
    lecturer = db.query(User).filter(User.email == "lecturer_notif@uoswabi.edu.pk").first()
    if not lecturer:
        lecturer = User(
            email="lecturer_notif@uoswabi.edu.pk",
            name="Lecturer Notif",
            password_hash=get_password_hash("LecPass123"),
            role=UserRole.LECTURER,
            department_id=dept.id
        )
        db.add(lecturer)

    # 3. Librarian
    librarian = db.query(User).filter(User.email == "librarian_notif@uoswabi.edu.pk").first()
    if not librarian:
        librarian = User(
            email="librarian_notif@uoswabi.edu.pk",
            name="Librarian Notif",
            password_hash=get_password_hash("LibPass123"),
            role=UserRole.LIBRARIAN,
            department_id=dept.id
        )
        db.add(librarian)

    # 4. Batch & Section
    batch = db.query(Batch).filter(Batch.name == "Notif Batch 1").first()
    if not batch:
        batch = Batch(name="Notif Batch 1")
        db.add(batch)
        db.commit()
        db.refresh(batch)

    section = db.query(Section).filter(Section.name == "Notif Sec A", Section.batch_id == batch.id).first()
    if not section:
        section = Section(name="Notif Sec A", batch_id=batch.id)
        db.add(section)
        db.commit()
        db.refresh(section)

    # 5. Student
    student = db.query(User).filter(User.email == "student_notif@uoswabi.edu.pk").first()
    if not student:
        student = User(
            email="student_notif@uoswabi.edu.pk",
            name="Student Notif",
            password_hash=get_password_hash("StudentPass123"),
            role=UserRole.STUDENT,
            student_id="STU-NOTIF-01",
            batch_id=batch.id,
            section_id=section.id,
            department_id=dept.id
        )
        db.add(student)

    # 6. Subject
    subject = db.query(Subject).filter(Subject.code == "SUBJ-NOTIF-101").first()
    if not subject:
        subject = Subject(
            name="Distributed Systems",
            code="SUBJ-NOTIF-101",
            semester=6,
            department_id=dept.id,
            lecturer_id=lecturer.id
        )
        db.add(subject)

    db.commit()
    db.refresh(admin)
    db.refresh(lecturer)
    db.refresh(librarian)
    db.refresh(student)
    db.refresh(subject)

    yield {
        "admin": admin,
        "lecturer": lecturer,
        "librarian": librarian,
        "student": student,
        "subject": subject,
        "batch": batch,
        "section": section,
    }

    # Clean up notifications for test users
    db.query(Notification).filter(
        Notification.user_id.in_([admin.id, lecturer.id, librarian.id, student.id])
    ).delete(synchronize_session=False)
    db.commit()


def test_notification_endpoints(client: TestClient, notif_test_setup, db: Session):
    """Test 1: List, unread-count, mark one read, mark all read"""
    student = notif_test_setup["student"]
    token = create_access_token(data={"sub": str(student.id)})

    # Seed 3 notifications
    n1 = create_notification(db, student.id, "Welcome", "Welcome to portal", NotificationType.GENERAL)
    n2 = create_notification(db, student.id, "Alert 1", "Check your timetable", NotificationType.GENERAL)
    n3 = create_notification(db, student.id, "Alert 2", "Book issued", NotificationType.GENERAL)

    headers = {"Authorization": f"Bearer {token}"}

    # 1. Check unread count
    resp = client.get("/api/v1/notifications/unread-count", headers=headers)
    assert resp.status_code == 200
    assert resp.json()["unread_count"] >= 3

    # 2. List notifications
    list_resp = client.get("/api/v1/notifications", headers=headers)
    assert list_resp.status_code == 200
    items = list_resp.json()
    assert len(items) >= 3

    # 3. Mark single notification as read
    read_resp = client.patch(f"/api/v1/notifications/{n1.id}/read", headers=headers)
    assert read_resp.status_code == 200
    assert read_resp.json()["is_read"] is True

    # Check unread count decreased
    resp2 = client.get("/api/v1/notifications/unread-count", headers=headers)
    assert resp2.json()["unread_count"] == resp.json()["unread_count"] - 1

    # 4. Mark all as read
    mark_all_resp = client.patch("/api/v1/notifications/mark-all-read", headers=headers)
    assert mark_all_resp.status_code == 200

    resp3 = client.get("/api/v1/notifications/unread-count", headers=headers)
    assert resp3.json()["unread_count"] == 0


def test_low_attendance_alerts_and_deduplication(client: TestClient, notif_test_setup, db: Session):
    """Test 2: Low attendance triggers alerts for student & lecturer, and never duplicates for same event"""
    student = notif_test_setup["student"]
    lecturer = notif_test_setup["lecturer"]
    subject = notif_test_setup["subject"]
    batch = notif_test_setup["batch"]
    section = notif_test_setup["section"]

    set_attendance_threshold(db, 75.0)

    # Create 4 past sessions for this subject
    past_date = datetime.utcnow() - timedelta(days=2)
    sessions = []
    for i in range(4):
        sess = LectureSession(
            subject_id=subject.id,
            batch_id=batch.id,
            section_id=section.id,
            type=SessionType.LECTURE,
            date=past_date + timedelta(hours=i),
            start_time=past_date + timedelta(hours=i),
            end_time=past_date + timedelta(hours=i, minutes=90),
            room="Room 101"
        )
        db.add(sess)
        sessions.append(sess)
    db.commit()

    # Student attended only 1 of 4 sessions = 25% (below 75% threshold)
    att = Attendance(
        session_id=sessions[0].id,
        student_id=student.id,
        status=AttendanceStatus.PRESENT,
        method=AttendanceMethod.QR_CODE
    )
    db.add(att)
    db.commit()

    # Clear prior notifications for clean count
    db.query(Notification).filter(Notification.user_id.in_([student.id, lecturer.id])).delete(synchronize_session=False)
    db.commit()

    # Run check
    alerts_count = check_low_attendance_alerts(db)
    assert alerts_count == 2  # 1 for student, 1 for lecturer

    # Verify student notification
    stu_notif = db.query(Notification).filter(
        Notification.user_id == student.id,
        Notification.type == NotificationType.ATTENDANCE_ALERT
    ).first()
    assert stu_notif is not None
    assert "25.0%" in stu_notif.message
    assert subject.name in stu_notif.title

    # Verify lecturer notification
    lec_notif = db.query(Notification).filter(
        Notification.user_id == lecturer.id,
        Notification.type == NotificationType.ATTENDANCE_ALERT
    ).first()
    assert lec_notif is not None
    assert student.name in lec_notif.message

    # Re-run check on the same day: DE-DUPLICATION TEST
    second_run_alerts = check_low_attendance_alerts(db)
    assert second_run_alerts == 0, "Daily attendance check should not duplicate alerts for the same event on the same day"

    # Cleanup sessions
    for s in sessions:
        db.query(Attendance).filter(Attendance.session_id == s.id).delete()
        db.delete(s)
    db.commit()


def test_equipment_booking_notifications(client: TestClient, notif_test_setup, db: Session):
    """Test 3: Equipment booking approved or rejected creates notification for student"""
    admin = notif_test_setup["admin"]
    student = notif_test_setup["student"]

    admin_token = create_access_token(data={"sub": str(admin.id)})
    headers = {"Authorization": f"Bearer {admin_token}"}

    # Create equipment
    eq = Equipment(name="Oscilloscope Model X", category="Electronics", quantity=5, available_qty=5)
    db.add(eq)
    db.commit()
    db.refresh(eq)

    # Create booking for student
    now = datetime.utcnow()
    booking = EquipmentBooking(
        equipment_id=eq.id,
        user_id=student.id,
        start_time=now + timedelta(days=1),
        end_time=now + timedelta(days=1, hours=2),
        purpose="Robotics Lab Project",
        status=BookingStatus.PENDING
    )
    db.add(booking)
    db.commit()
    db.refresh(booking)

    # Approve booking
    approve_resp = client.patch(
        f"/api/v1/equipment/bookings/{booking.id}/approve",
        json={"status": "approved"},
        headers=headers
    )
    assert approve_resp.status_code == 200

    # Verify student received notification
    notif = db.query(Notification).filter(
        Notification.user_id == student.id,
        Notification.type == NotificationType.BOOKING_APPROVED
    ).first()
    assert notif is not None
    assert "Oscilloscope Model X" in notif.message

    # Clean up
    db.delete(booking)
    db.delete(eq)
    db.commit()


def test_library_book_due_soon_and_overdue_alerts(client: TestClient, notif_test_setup, db: Session):
    """Test 4: Books due in 2 days or overdue alert student and librarian with deduplication"""
    student = notif_test_setup["student"]
    librarian = notif_test_setup["librarian"]

    # Create book
    book1 = Resource(name="Introduction to Algorithms", type=ResourceType.BOOK, quantity=3, available_qty=2)
    book2 = Resource(name="Computer Networks 5th Ed", type=ResourceType.BOOK, quantity=2, available_qty=1)
    db.add_all([book1, book2])
    db.commit()

    now = datetime.utcnow()

    # Loan 1: Due in 2 days
    loan_due_soon = ResourceLoan(
        resource_id=book1.id,
        student_id=student.id,
        issued_at=now - timedelta(days=12),
        due_date=now + timedelta(days=2),
        returned_at=None
    )

    # Loan 2: Overdue (due 3 days ago)
    loan_overdue = ResourceLoan(
        resource_id=book2.id,
        student_id=student.id,
        issued_at=now - timedelta(days=17),
        due_date=now - timedelta(days=3),
        returned_at=None
    )

    db.add_all([loan_due_soon, loan_overdue])
    db.commit()

    # Clear prior notifications
    db.query(Notification).filter(Notification.user_id.in_([student.id, librarian.id])).delete(synchronize_session=False)
    db.commit()

    alerts_created = check_library_due_dates(db)
    assert alerts_created >= 4  # 2 for student (due soon + overdue), 2 for librarian

    # Verify student received overdue notification
    overdue_notif = db.query(Notification).filter(
        Notification.user_id == student.id,
        Notification.type == NotificationType.FINE_NOTICE
    ).first()
    assert overdue_notif is not None
    assert "Computer Networks" in overdue_notif.message

    # De-duplication check: re-running should not create duplicate alerts
    second_run = check_library_due_dates(db)
    assert second_run == 0

    # Cleanup
    db.delete(loan_due_soon)
    db.delete(loan_overdue)
    db.delete(book1)
    db.delete(book2)
    db.commit()


def test_timetable_upload_notification(client: TestClient, notif_test_setup, db: Session):
    """Test 5: Uploading timetable sends notification to all students in section"""
    admin = notif_test_setup["admin"]
    student = notif_test_setup["student"]
    section = notif_test_setup["section"]

    admin_token = create_access_token(data={"sub": str(admin.id)})
    headers = {"Authorization": f"Bearer {admin_token}"}

    # Upload timetable
    file_content = b"%PDF-1.4 Mock Timetable content for testing notifications"
    resp = client.post(
        "/api/v1/academic/timetables",
        data={"section_id": section.id, "title": "Spring 2026 Official Schedule"},
        files={"file": ("timetable_spring.pdf", io.BytesIO(file_content), "application/pdf")},
        headers=headers
    )
    assert resp.status_code == 201

    # Verify student in this section got notification
    notif = db.query(Notification).filter(
        Notification.user_id == student.id,
        Notification.type == NotificationType.TIMETABLE_UPLOADED
    ).first()
    assert notif is not None
    assert "Spring 2026 Official Schedule" in notif.message


def test_admin_attendance_threshold_setting(client: TestClient, notif_test_setup, db: Session):
    """Test 6: Admin updates attendance threshold from settings, verified via audit log and getter"""
    admin = notif_test_setup["admin"]
    student = notif_test_setup["student"]

    admin_token = create_access_token(data={"sub": str(admin.id)})
    student_token = create_access_token(data={"sub": str(student.id)})

    # Student cannot change threshold
    forbidden_resp = client.put(
        "/api/v1/system-settings/attendance-threshold",
        json={"threshold": 80.0},
        headers={"Authorization": f"Bearer {student_token}"}
    )
    assert forbidden_resp.status_code == 403

    # Admin changes threshold to 80%
    admin_resp = client.put(
        "/api/v1/system-settings/attendance-threshold",
        json={"threshold": 80.0},
        headers={"Authorization": f"Bearer {admin_token}"}
    )
    assert admin_resp.status_code == 200
    assert admin_resp.json()["threshold"] == 80.0

    # Verify getter returns 80.0
    assert get_attendance_threshold(db) == 80.0

    # Verify audit log recorded setting change
    audit_log = db.query(AuditLog).filter(
        AuditLog.action == "SYSTEM_SETTING_UPDATED",
        AuditLog.user_id == admin.id
    ).first()
    assert audit_log is not None
    assert "80.0%" in audit_log.details

    # Reset back to 75%
    set_attendance_threshold(db, 75.0)
