"""Pytest tests for Equipment Booking and Approval Lifecycle:
- Equipment inventory creation
- Student reservation request
- Booking conflict overlap check
- Admin / Lab Tech approval and rejection
- In-app notification creation upon review
"""

import pytest
from datetime import datetime, timedelta
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.main import app
from app.database import SessionLocal
from app.models.user import User, UserRole
from app.models.equipment import Equipment, EquipmentBooking, BookingStatus
from app.models.notification import Notification, NotificationType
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
    # Student
    stu_email = "equip_student@uoswabi.edu.pk"
    student = db.query(User).filter(User.email == stu_email).first()
    if not student:
        student = User(
            email=stu_email,
            name="Equipment Test Student",
            password_hash=get_password_hash("StudentPass123"),
            role=UserRole.STUDENT,
            student_id="EQ-STU-001"
        )
        db.add(student)
        db.commit()
        db.refresh(student)

    # Lab Tech
    tech_email = "equip_tech@uoswabi.edu.pk"
    tech = db.query(User).filter(User.email == tech_email).first()
    if not tech:
        tech = User(
            email=tech_email,
            name="Equipment Lab Tech",
            password_hash=get_password_hash("TechPass123"),
            role=UserRole.LAB_TECHNICIAN
        )
        db.add(tech)
        db.commit()
        db.refresh(tech)

    # Equipment
    eq_name = "Spectrum Analyzer 3GHz"
    equipment = db.query(Equipment).filter(Equipment.name == eq_name).first()
    if not equipment:
        equipment = Equipment(
            name=eq_name,
            category="RF Electronics",
            quantity=2,
            available_qty=2
        )
        db.add(equipment)
        db.commit()
        db.refresh(equipment)

    # Clean up any leftover bookings for this equipment and restore stock
    db.query(EquipmentBooking).filter(EquipmentBooking.equipment_id == equipment.id).delete()
    equipment.available_qty = equipment.quantity
    db.commit()
    db.refresh(equipment)

    stu_token = create_access_token({"sub": str(student.id), "email": student.email, "role": student.role.value})
    tech_token = create_access_token({"sub": str(tech.id), "email": tech.email, "role": tech.role.value})

    return {
        "student": student,
        "tech": tech,
        "equipment": equipment,
        "stu_headers": {"Authorization": f"Bearer {stu_token}"},
        "tech_headers": {"Authorization": f"Bearer {tech_token}"}
    }


def test_equipment_booking_and_approval_workflow(client: TestClient, db: Session, test_setup):
    stu_headers = test_setup["stu_headers"]
    tech_headers = test_setup["tech_headers"]
    equipment = test_setup["equipment"]
    student = test_setup["student"]

    # 1. Student creates booking for tomorrow
    start_time = datetime.utcnow() + timedelta(days=1, hours=2)
    end_time = start_time + timedelta(hours=2)

    booking_payload = {
        "equipment_id": equipment.id,
        "start_time": start_time.isoformat(),
        "end_time": end_time.isoformat(),
        "purpose": "Final year capstone RF frequency measurement"
    }

    create_resp = client.post(
        f"/api/v1/equipment/{equipment.id}/book",
        headers=stu_headers,
        json=booking_payload
    )
    assert create_resp.status_code == 201
    booking_data = create_resp.json()
    booking_id = booking_data["id"]
    assert booking_data["status"] == BookingStatus.PENDING.value

    # 2. Conflicting overlap booking is rejected
    conflict_payload = {
        "equipment_id": equipment.id,
        "start_time": (start_time + timedelta(minutes=30)).isoformat(),
        "end_time": (end_time + timedelta(minutes=30)).isoformat(),
        "purpose": "Overlapping booking test"
    }
    conflict_resp = client.post(
        f"/api/v1/equipment/{equipment.id}/book",
        headers=stu_headers,
        json=conflict_payload
    )
    assert conflict_resp.status_code == 400
    assert "already booked" in conflict_resp.json().get("detail", "").lower()

    # 3. Lab Technician approves the booking
    approve_resp = client.patch(
        f"/api/v1/equipment/bookings/{booking_id}/approve",
        headers=tech_headers,
        json={"status": "approved"}
    )
    assert approve_resp.status_code == 200
    approved_data = approve_resp.json()
    assert approved_data["status"] == BookingStatus.APPROVED.value
    assert approved_data["approved_by"] == test_setup["tech"].id

    # 4. Verify student received approval notification
    notif = db.query(Notification).filter(
        Notification.user_id == student.id,
        Notification.event_key == f"booking_approved_{booking_id}"
    ).first()
    assert notif is not None
    assert "approved" in notif.title.lower() or "approved" in notif.message.lower()


def test_equipment_booking_rejection_workflow(client: TestClient, db: Session, test_setup):
    stu_headers = test_setup["stu_headers"]
    tech_headers = test_setup["tech_headers"]
    equipment = test_setup["equipment"]
    student = test_setup["student"]

    # Create new booking
    start_time = datetime.utcnow() + timedelta(days=5)
    end_time = start_time + timedelta(hours=1)

    create_resp = client.post(
        f"/api/v1/equipment/{equipment.id}/book",
        headers=stu_headers,
        json={
            "equipment_id": equipment.id,
            "start_time": start_time.isoformat(),
            "end_time": end_time.isoformat(),
            "purpose": "Sensor diagnostics"
        }
    )
    assert create_resp.status_code == 201
    booking_id = create_resp.json()["id"]

    # Technician rejects booking
    reject_resp = client.patch(
        f"/api/v1/equipment/bookings/{booking_id}/approve",
        headers=tech_headers,
        json={
            "status": "rejected",
            "rejection_reason": "Lab scheduled for electrical maintenance during requested slot"
        }
    )
    assert reject_resp.status_code == 200
    assert reject_resp.json()["status"] == BookingStatus.REJECTED.value

    # Verify student receives rejection notification
    notif = db.query(Notification).filter(
        Notification.user_id == student.id,
        Notification.event_key == f"booking_rejected_{booking_id}"
    ).first()
    assert notif is not None
    assert "rejected" in notif.title.lower() or "rejected" in notif.message.lower()


def test_equipment_list_and_bookings_pagination(client: TestClient, test_setup):
    """Verify pagination parameters on equipment list and bookings"""
    stu_headers = test_setup["stu_headers"]

    # List equipment with pagination
    resp = client.get("/api/v1/equipment/?skip=0&limit=5", headers=stu_headers)
    assert resp.status_code == 200
    assert isinstance(resp.json(), list)
    assert len(resp.json()) <= 5

    # List bookings with pagination
    b_resp = client.get("/api/v1/equipment/bookings/?skip=0&limit=5", headers=stu_headers)
    assert b_resp.status_code == 200
    assert isinstance(b_resp.json(), list)
