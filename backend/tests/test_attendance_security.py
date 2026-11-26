"""Pytest tests for Hardened QR Attendance Security:
1. Valid QR scan within geofence and signed token
2. Expired QR token rejection (>30s)
3. Duplicate scan rejection (one per session per student)
4. Batch/Section enrollment restriction rejection
5. Outside classroom boundary rejection
6. Telemetry capture (GPS accuracy, distance, IP, device ID)
7. Anti-proxy: poor GPS accuracy flags 'needs_review'
8. Anti-proxy: device collision flags 'needs_review'
9. Lecturer review workflow and manual marking with audit logging
"""

import pytest
import time
import hmac
import hashlib
from datetime import datetime, timedelta
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.main import app
from app.database import SessionLocal
from app.config import settings
from app.models.user import User, UserRole
from app.models.department import Department
from app.models.subject import Subject
from app.models.academic import Batch, Section
from app.models.session import Session as LectureSession, SessionType
from app.models.attendance import Attendance, AttendanceStatus, AttendanceMethod
from app.models.audit_log import AuditLog
from app.core.security import get_password_hash, create_access_token
from app.services.qr_service import generate_signed_qr_token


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
def attendance_setup(db: Session):
    """Setup department, subjects, batches, sections, lecturer, and students"""
    # 1. Department
    dept = db.query(Department).filter(Department.code == "CS_TEST").first()
    if not dept:
        dept = Department(name="Test Computer Science", code="CS_TEST")
        db.add(dept)
        db.commit()
        db.refresh(dept)

    # 2. Batches & Sections
    batch_1 = db.query(Batch).filter(Batch.name == "Batch 2026").first()
    if not batch_1:
        batch_1 = Batch(name="Batch 2026")
        db.add(batch_1)
        db.commit()
        db.refresh(batch_1)

    batch_other = db.query(Batch).filter(Batch.name == "Batch 2025").first()
    if not batch_other:
        batch_other = Batch(name="Batch 2025")
        db.add(batch_other)
        db.commit()
        db.refresh(batch_other)

    section_a = db.query(Section).filter(Section.name == "Sec-A", Section.batch_id == batch_1.id).first()
    if not section_a:
        section_a = Section(name="Sec-A", batch_id=batch_1.id)
        db.add(section_a)
        db.commit()
        db.refresh(section_a)

    section_b = db.query(Section).filter(Section.name == "Sec-B", Section.batch_id == batch_1.id).first()
    if not section_b:
        section_b = Section(name="Sec-B", batch_id=batch_1.id)
        db.add(section_b)
        db.commit()
        db.refresh(section_b)

    # 3. Lecturer
    lecturer = db.query(User).filter(User.email == "lecturer_qr_test@uoswabi.edu.pk").first()
    if not lecturer:
        lecturer = User(
            email="lecturer_qr_test@uoswabi.edu.pk",
            name="Dr. Attendance Tester",
            password_hash=get_password_hash("LecturerPass123"),
            role=UserRole.LECTURER,
            department_id=dept.id
        )
        db.add(lecturer)
        db.commit()
        db.refresh(lecturer)

    # 4. Subject
    subject = db.query(Subject).filter(Subject.code == "CS-QR-101").first()
    if not subject:
        subject = Subject(
            name="Computer Security & Attendance",
            code="CS-QR-101",
            semester=5,
            department_id=dept.id,
            lecturer_id=lecturer.id
        )
        db.add(subject)
        db.commit()
        db.refresh(subject)

    # 5. Students
    # Student 1: Enrolled in Batch 2026, Section A
    student1 = db.query(User).filter(User.email == "student1_qr@uoswabi.edu.pk").first()
    if not student1:
        student1 = User(
            email="student1_qr@uoswabi.edu.pk",
            name="Student Alpha",
            password_hash=get_password_hash("StudentPass123"),
            role=UserRole.STUDENT,
            student_id="STU-001",
            batch_id=batch_1.id,
            section_id=section_a.id
        )
        db.add(student1)
        db.commit()
        db.refresh(student1)

    # Student 2: Enrolled in Batch 2026, Section A
    student2 = db.query(User).filter(User.email == "student2_qr@uoswabi.edu.pk").first()
    if not student2:
        student2 = User(
            email="student2_qr@uoswabi.edu.pk",
            name="Student Beta",
            password_hash=get_password_hash("StudentPass123"),
            role=UserRole.STUDENT,
            student_id="STU-002",
            batch_id=batch_1.id,
            section_id=section_a.id
        )
        db.add(student2)
        db.commit()
        db.refresh(student2)

    # Student Other: Enrolled in Batch 2025 (wrong batch)
    student_other = db.query(User).filter(User.email == "student_other_qr@uoswabi.edu.pk").first()
    if not student_other:
        student_other = User(
            email="student_other_qr@uoswabi.edu.pk",
            name="Student Gamma Other",
            password_hash=get_password_hash("StudentPass123"),
            role=UserRole.STUDENT,
            student_id="STU-OTHER-003",
            batch_id=batch_other.id,
            section_id=None
        )
        db.add(student_other)
        db.commit()
        db.refresh(student_other)

    # 6. Session with Room Geofence (e.g. Swabi Campus coordinates 34.1245, 72.4688)
    room_lat = 34.124500
    room_lng = 72.468800
    now = datetime.utcnow()
    
    session = LectureSession(
        subject_id=subject.id,
        batch_id=batch_1.id,
        section_id=section_a.id,
        type=SessionType.LECTURE,
        date=now,
        start_time=now - timedelta(minutes=10),
        end_time=now + timedelta(minutes=50),
        room="CS Lab 204",
        geo_lat=room_lat,
        geo_lng=room_lng,
    )
    db.add(session)
    db.commit()
    db.refresh(session)

    # Generate initial signed QR token for session
    qr_token, qr_code_img, qr_exp = generate_signed_qr_token(session.id)
    session.qr_token = qr_token
    session.qr_code = qr_code_img
    session.qr_expires_at = qr_exp
    db.commit()

    yield {
        "dept": dept,
        "batch_1": batch_1,
        "section_a": section_a,
        "lecturer": lecturer,
        "subject": subject,
        "student1": student1,
        "student2": student2,
        "student_other": student_other,
        "session": session,
        "room_lat": room_lat,
        "room_lng": room_lng,
        "valid_qr_token": qr_token
    }

    # Teardown
    db.query(Attendance).filter(Attendance.session_id == session.id).delete()
    db.delete(session)
    db.commit()


def test_valid_qr_scan(client: TestClient, attendance_setup, db: Session):
    """Test 1: Valid scan by enrolled student within geofence and valid signed QR token"""
    student = attendance_setup["student1"]
    session = attendance_setup["session"]
    token = attendance_setup["valid_qr_token"]
    room_lat = attendance_setup["room_lat"]
    room_lng = attendance_setup["room_lng"]

    auth_token = create_access_token(data={"sub": str(student.id)})

    payload = {
        "qr_token": token,
        "student_lat": room_lat + 0.00005,  # ~5.5 meters away
        "student_lng": room_lng + 0.00005,
        "gps_accuracy": 12.5,               # Good GPS accuracy (<50m)
        "device_id": "phone_device_stu1"
    }

    resp = client.post(
        "/api/v1/attendance/mark-qr",
        json=payload,
        headers={"Authorization": f"Bearer {auth_token}"}
    )

    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert data["session_id"] == session.id
    assert data["student_id"] == student.id
    assert data["status"] == "present"
    assert data["method"] == "qr_code"
    assert data["device_id"] == "phone_device_stu1"
    assert data["gps_accuracy"] == 12.5
    assert data["distance"] is not None and data["distance"] < 50.0

    # Verify database persistence
    att = db.query(Attendance).filter(
        Attendance.session_id == session.id,
        Attendance.student_id == student.id
    ).first()
    assert att is not None
    assert att.status == AttendanceStatus.PRESENT
    assert att.device_id == "phone_device_stu1"


def test_expired_qr_token(client: TestClient, attendance_setup):
    """Test 2: QR token expired (>30s) must be rejected with clear error message"""
    student = attendance_setup["student1"]
    session = attendance_setup["session"]
    room_lat = attendance_setup["room_lat"]
    room_lng = attendance_setup["room_lng"]

    # Generate a signed token timestamped 45 seconds in the past
    ts = int(time.time()) - 45
    nonce = "abc123nonce"
    data = f"{session.id}:{ts}:{nonce}"
    sig = hmac.new(settings.SECRET_KEY.encode("utf-8"), data.encode("utf-8"), hashlib.sha256).hexdigest()
    expired_token = f"{data}:{sig}"

    auth_token = create_access_token(data={"sub": str(student.id)})

    payload = {
        "qr_token": expired_token,
        "student_lat": room_lat,
        "student_lng": room_lng,
        "gps_accuracy": 10.0,
        "device_id": "phone_device_stu1"
    }

    resp = client.post(
        "/api/v1/attendance/mark-qr",
        json=payload,
        headers={"Authorization": f"Bearer {auth_token}"}
    )

    assert resp.status_code == 400
    assert "expired" in resp.json()["detail"].lower()


def test_duplicate_attendance_scan(client: TestClient, attendance_setup):
    """Test 3: Duplicate scan in the same session must be rejected with 'Attendance already marked'"""
    student = attendance_setup["student1"]
    token = attendance_setup["valid_qr_token"]
    room_lat = attendance_setup["room_lat"]
    room_lng = attendance_setup["room_lng"]

    auth_token = create_access_token(data={"sub": str(student.id)})

    payload = {
        "qr_token": token,
        "student_lat": room_lat,
        "student_lng": room_lng,
        "gps_accuracy": 15.0,
        "device_id": "phone_device_stu1"
    }

    # First scan succeeds
    resp1 = client.post(
        "/api/v1/attendance/mark-qr",
        json=payload,
        headers={"Authorization": f"Bearer {auth_token}"}
    )
    assert resp1.status_code == 200

    # Second scan must be rejected
    resp2 = client.post(
        "/api/v1/attendance/mark-qr",
        json=payload,
        headers={"Authorization": f"Bearer {auth_token}"}
    )
    assert resp2.status_code == 400
    assert "already marked" in resp2.json()["detail"].lower()


def test_not_enrolled_or_wrong_batch(client: TestClient, attendance_setup):
    """Test 4: Student from a different batch must be rejected"""
    student_other = attendance_setup["student_other"]
    token = attendance_setup["valid_qr_token"]
    room_lat = attendance_setup["room_lat"]
    room_lng = attendance_setup["room_lng"]

    auth_token = create_access_token(data={"sub": str(student_other.id)})

    payload = {
        "qr_token": token,
        "student_lat": room_lat,
        "student_lng": room_lng,
        "gps_accuracy": 10.0,
        "device_id": "phone_other"
    }

    resp = client.post(
        "/api/v1/attendance/mark-qr",
        json=payload,
        headers={"Authorization": f"Bearer {auth_token}"}
    )

    assert resp.status_code == 403
    assert "not enrolled" in resp.json()["detail"].lower()


def test_outside_classroom_boundary(client: TestClient, attendance_setup):
    """Test 5: Student outside the classroom boundary (>500m) must be rejected"""
    student = attendance_setup["student2"]
    token = attendance_setup["valid_qr_token"]
    room_lat = attendance_setup["room_lat"]
    room_lng = attendance_setup["room_lng"]

    auth_token = create_access_token(data={"sub": str(student.id)})

    # Coordinates approx 5km away
    payload = {
        "qr_token": token,
        "student_lat": room_lat + 0.05,
        "student_lng": room_lng + 0.05,
        "gps_accuracy": 10.0,
        "device_id": "phone_far_away"
    }

    resp = client.post(
        "/api/v1/attendance/mark-qr",
        json=payload,
        headers={"Authorization": f"Bearer {auth_token}"}
    )

    assert resp.status_code == 400
    assert "outside the classroom boundary" in resp.json()["detail"].lower()


def test_poor_gps_accuracy_flags_needs_review(client: TestClient, attendance_setup, db: Session):
    """Test 6: GPS accuracy > 50m must flag scan as 'needs_review'"""
    student = attendance_setup["student2"]
    session = attendance_setup["session"]
    token = attendance_setup["valid_qr_token"]
    room_lat = attendance_setup["room_lat"]
    room_lng = attendance_setup["room_lng"]

    auth_token = create_access_token(data={"sub": str(student.id)})

    payload = {
        "qr_token": token,
        "student_lat": room_lat,
        "student_lng": room_lng,
        "gps_accuracy": 120.0,  # Poor accuracy (±120m)
        "device_id": "phone_poor_gps"
    }

    resp = client.post(
        "/api/v1/attendance/mark-qr",
        json=payload,
        headers={"Authorization": f"Bearer {auth_token}"}
    )

    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "needs_review"
    assert "accuracy" in data["review_reason"].lower()


def test_device_collision_proxy_detection(client: TestClient, attendance_setup, db: Session):
    """Test 7: Two students scanning with the same device ID in the same session flags second scan as 'needs_review'"""
    student1 = attendance_setup["student1"]
    student2 = attendance_setup["student2"]
    token = attendance_setup["valid_qr_token"]
    room_lat = attendance_setup["room_lat"]
    room_lng = attendance_setup["room_lng"]

    shared_device_id = "shared_buddy_phone_999"

    # Student 1 marks attendance on this device
    auth_token_1 = create_access_token(data={"sub": str(student1.id)})
    resp1 = client.post(
        "/api/v1/attendance/mark-qr",
        json={
            "qr_token": token,
            "student_lat": room_lat,
            "student_lng": room_lng,
            "gps_accuracy": 15.0,
            "device_id": shared_device_id
        },
        headers={"Authorization": f"Bearer {auth_token_1}"}
    )
    assert resp1.status_code == 200
    assert resp1.json()["status"] == "present"

    # Student 2 marks attendance on the SAME device in the same session
    auth_token_2 = create_access_token(data={"sub": str(student2.id)})
    resp2 = client.post(
        "/api/v1/attendance/mark-qr",
        json={
            "qr_token": token,
            "student_lat": room_lat,
            "student_lng": room_lng,
            "gps_accuracy": 15.0,
            "device_id": shared_device_id
        },
        headers={"Authorization": f"Bearer {auth_token_2}"}
    )
    assert resp2.status_code == 200
    data2 = resp2.json()
    assert data2["status"] == "needs_review"
    assert "device collision" in data2["review_reason"].lower()


def test_lecturer_review_and_manual_marking(client: TestClient, attendance_setup, db: Session):
    """Test 8: Lecturer reviews flagged attendance and manually marks attendance with required reason"""
    lecturer = attendance_setup["lecturer"]
    student2 = attendance_setup["student2"]
    session = attendance_setup["session"]
    room_lat = attendance_setup["room_lat"]
    room_lng = attendance_setup["room_lng"]
    token = attendance_setup["valid_qr_token"]

    lecturer_token = create_access_token(data={"sub": str(lecturer.id)})
    student_token = create_access_token(data={"sub": str(student2.id)})

    # 1. Student 2 submits scan flagged for review
    client.post(
        "/api/v1/attendance/mark-qr",
        json={
            "qr_token": token,
            "student_lat": room_lat,
            "student_lng": room_lng,
            "gps_accuracy": 95.0,
            "device_id": "flagged_device"
        },
        headers={"Authorization": f"Bearer {student_token}"}
    )

    # 2. Lecturer fetches needs-review scans
    review_resp = client.get(
        f"/api/v1/attendance/sessions/{session.id}/needs-review",
        headers={"Authorization": f"Bearer {lecturer_token}"}
    )
    assert review_resp.status_code == 200
    flagged_list = review_resp.json()
    assert len(flagged_list) >= 1
    flagged_record_id = flagged_list[0]["id"]

    # 3. Lecturer approves the flagged scan
    approve_resp = client.post(
        f"/api/v1/attendance/records/{flagged_record_id}/review",
        json={"action": "approve", "reason": "Student confirmed presence verbally"},
        headers={"Authorization": f"Bearer {lecturer_token}"}
    )
    assert approve_resp.status_code == 200
    assert approve_resp.json()["status"] == "present"

    # 4. Lecturer manually marks a student with mandatory reason
    manual_resp = client.post(
        f"/api/v1/attendance/sessions/{session.id}/manual-mark",
        json={
            "student_id": student2.id,
            "status": "late",
            "reason": "Excused bus delay certificate presented"
        },
        headers={"Authorization": f"Bearer {lecturer_token}"}
    )
    assert manual_resp.status_code == 200
    assert manual_resp.json()["status"] == "late"
    assert manual_resp.json()["manual_reason"] == "Excused bus delay certificate presented"

    # 5. Check audit log has manual mark event
    audit_entry = db.query(AuditLog).filter(
        AuditLog.action == "ATTENDANCE_MANUAL_MARK",
        AuditLog.target_id == str(flagged_record_id)
    ).first()
    assert audit_entry is not None
    assert "bus delay" in audit_entry.details
