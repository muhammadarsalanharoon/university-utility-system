"""Pytest role permission tests for University Utility System:
Validates RBAC rules - ensuring students cannot call admin/technician/librarian endpoints,
and lecturers cannot modify system-wide administrative settings.
"""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.main import app
from app.database import SessionLocal
from app.models.user import User, UserRole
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
def student_auth_headers(db: Session):
    email = "perm_student@uoswabi.edu.pk"
    user = db.query(User).filter(User.email == email).first()
    if not user:
        user = User(
            email=email,
            name="Permission Student",
            password_hash=get_password_hash("Password123!"),
            role=UserRole.STUDENT,
            student_id="PERM-STU-001"
        )
        db.add(user)
        db.commit()
        db.refresh(user)

    token = create_access_token({"sub": str(user.id), "email": user.email, "role": user.role.value})
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def lecturer_auth_headers(db: Session):
    email = "perm_lecturer@uoswabi.edu.pk"
    user = db.query(User).filter(User.email == email).first()
    if not user:
        user = User(
            email=email,
            name="Permission Lecturer",
            password_hash=get_password_hash("Password123!"),
            role=UserRole.LECTURER
        )
        db.add(user)
        db.commit()
        db.refresh(user)

    token = create_access_token({"sub": str(user.id), "email": user.email, "role": user.role.value})
    return {"Authorization": f"Bearer {token}"}


def test_student_cannot_list_all_users(client: TestClient, student_auth_headers):
    """Students must receive 403 Forbidden when trying to list user accounts"""
    response = client.get("/api/v1/users/", headers=student_auth_headers)
    assert response.status_code == 403
    assert "access denied" in response.json().get("detail", "").lower() or "forbidden" in response.text.lower()


def test_student_cannot_delete_users(client: TestClient, student_auth_headers):
    """Students cannot delete any users"""
    response = client.delete("/api/v1/users/9999", headers=student_auth_headers)
    assert response.status_code == 403


def test_student_cannot_generate_bulk_credentials(client: TestClient, student_auth_headers):
    """Students cannot trigger bulk credential generation"""
    response = client.post("/api/v1/users/generate-credentials", headers=student_auth_headers)
    assert response.status_code == 403


def test_student_cannot_access_audit_logs(client: TestClient, student_auth_headers):
    """Students cannot view security audit logs"""
    response = client.get("/api/v1/audit-logs", headers=student_auth_headers)
    assert response.status_code == 403


def test_student_cannot_change_attendance_threshold(client: TestClient, student_auth_headers):
    """Students cannot alter the system attendance threshold"""
    response = client.put(
        "/api/v1/system-settings/attendance-threshold",
        headers=student_auth_headers,
        json={"threshold": 50.0}
    )
    assert response.status_code == 403


def test_student_cannot_create_academic_departments(client: TestClient, student_auth_headers):
    """Students cannot create academic departments"""
    response = client.post(
        "/api/v1/academic/departments",
        headers=student_auth_headers,
        json={"name": "Forbidden Dept", "code": "FD"}
    )
    assert response.status_code == 403


def test_student_cannot_create_equipment(client: TestClient, student_auth_headers):
    """Students cannot add new equipment into inventory"""
    response = client.post(
        "/api/v1/equipment/",
        headers=student_auth_headers,
        json={"name": "Hacked Laser", "quantity": 1}
    )
    assert response.status_code == 403


def test_student_cannot_approve_equipment_bookings(client: TestClient, student_auth_headers):
    """Students cannot approve their own or other equipment bookings"""
    response = client.patch(
        "/api/v1/equipment/bookings/1/approve",
        headers=student_auth_headers,
        json={"status": "approved"}
    )
    assert response.status_code == 403


def test_student_cannot_issue_library_books(client: TestClient, student_auth_headers):
    """Students cannot directly issue library books"""
    response = client.post(
        "/api/v1/resources/1/issue",
        headers=student_auth_headers,
        json={"student_id": 1, "due_date": "2026-12-31T00:00:00"}
    )
    assert response.status_code == 403


def test_student_cannot_view_other_student_loans(client: TestClient, student_auth_headers):
    """Students cannot view loan records of other students"""
    # Try viewing student_id 99999
    response = client.get("/api/v1/resources/loans/student/99999", headers=student_auth_headers)
    assert response.status_code == 403
    assert "only view your own" in response.json().get("detail", "").lower()


def test_lecturer_cannot_alter_system_settings(client: TestClient, lecturer_auth_headers):
    """Lecturers cannot modify system-wide administrative settings"""
    response = client.put(
        "/api/v1/system-settings/attendance-threshold",
        headers=lecturer_auth_headers,
        json={"threshold": 95.0}
    )
    assert response.status_code == 403
