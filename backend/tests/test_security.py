"""Pytest security tests for University Utility System:
- Account lockout after 5 failed attempts
- Generic error messages
- Refresh token rotation and invalidation on logout
- Passcode bcrypt hashing and secrets generation
- Initial password setup
"""

import pytest
from datetime import datetime
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.main import app
from app.database import SessionLocal, get_db
from app.models.user import User, UserRole
from app.models.token import RefreshToken
from app.core.security import get_password_hash, hash_passcode, verify_passcode
from app.core.rate_limiter import login_rate_limiter


@pytest.fixture(autouse=True)
def reset_rate_limit():
    """Reset rate limiter before every test"""
    login_rate_limiter.reset()
    yield
    login_rate_limiter.reset()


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
def test_student(db: Session):
    """Create a temporary student user for security tests"""
    from app.models.audit_log import AuditLog
    from app.models.notification import Notification

    email = "security_student@uoswabi.edu.pk"
    user = db.query(User).filter(User.email == email).first()
    if user:
        db.query(Notification).filter(Notification.user_id == user.id).delete()
        db.query(AuditLog).filter(AuditLog.user_id == user.id).update({"user_id": None})
        db.query(RefreshToken).filter(RefreshToken.user_id == user.id).delete()
        db.delete(user)
        db.commit()

    student = User(
        email=email,
        name="Security Test Student",
        password_hash=get_password_hash("StudentSecret123"),
        passcode_hash=hash_passcode("654321"),
        role=UserRole.STUDENT,
        student_id="SEC-001",
        internal_id="SEC_INTERNAL_001",
        failed_login_attempts=0,
        locked_until=None,
        must_change_password=True,
    )
    db.add(student)
    db.commit()
    db.refresh(student)

    yield student

    # Cleanup
    db.query(Notification).filter(Notification.user_id == student.id).delete()
    db.query(AuditLog).filter(AuditLog.user_id == student.id).update({"user_id": None})
    db.query(RefreshToken).filter(RefreshToken.user_id == student.id).delete()
    db.delete(student)
    db.commit()


def test_generic_error_message_on_invalid_credentials(client: TestClient, db: Session):
    """Verify that wrong ID and wrong password return the exact same generic error message"""
    # Ensure admin user is not locked from manual testing
    admin = db.query(User).filter(User.email == "admin@uoswabi.edu.pk").first()
    if admin:
        admin.failed_login_attempts = 0
        admin.locked_until = None
        db.commit()

    # 1. Non-existent user
    res_nonexistent = client.post("/api/v1/auth/login", json={
        "email": "does_not_exist@uoswabi.edu.pk",
        "password": "wrong_password"
    })
    assert res_nonexistent.status_code == 401
    assert res_nonexistent.json()["detail"] == "Invalid credentials."

    # 2. Existing user with wrong password
    res_wrong_pw = client.post("/api/v1/auth/login", json={
        "email": "admin@uoswabi.edu.pk",
        "password": "definitely_wrong_password"
    })
    assert res_wrong_pw.status_code == 401
    assert res_wrong_pw.json()["detail"] == "Invalid credentials."


def test_account_lockout_after_five_failed_attempts(client: TestClient, db: Session, test_student: User):
    """Verify account is locked for 15 minutes after 5 failed login attempts"""
    email = test_student.email

    # Attempt 1 to 4: Should return 401 Invalid credentials
    for i in range(4):
        res = client.post("/api/v1/auth/login", json={"email": email, "password": f"wrong_{i}"})
        assert res.status_code == 401
        assert res.json()["detail"] == "Invalid credentials."

    # Attempt 5: 5th failure triggers lockout
    res_5 = client.post("/api/v1/auth/login", json={"email": email, "password": "wrong_5"})
    assert res_5.status_code == 401
    assert "locked for 15 minutes" in res_5.json()["detail"]

    # Verify user state in DB
    db.refresh(test_student)
    assert test_student.failed_login_attempts >= 5
    assert test_student.locked_until is not None
    assert test_student.locked_until > datetime.utcnow()

    # Attempt 6: Even with correct password, login is blocked due to active lock
    res_6 = client.post("/api/v1/auth/login", json={"email": email, "password": "StudentSecret123"})
    assert res_6.status_code == 401
    assert "locked" in res_6.json()["detail"].lower()


def test_login_via_passcode_and_internal_id(client: TestClient, test_student: User):
    """Verify student can log in using their internal ID and 6-digit passcode"""
    res = client.post("/api/v1/auth/login", json={
        "email": test_student.internal_id,
        "password": "654321"
    })
    assert res.status_code == 200
    data = res.json()
    assert "access_token" in data
    assert "refresh_token" in data
    assert data["must_change_password"] is True


def test_refresh_token_rotation(client: TestClient, test_student: User, db: Session):
    """Verify refresh token rotation: each token is consumed and can only be used once"""
    # 1. Login to get initial tokens
    login_res = client.post("/api/v1/auth/login", json={
        "email": test_student.email,
        "password": "StudentSecret123"
    })
    assert login_res.status_code == 200
    token1 = login_res.json()["refresh_token"]

    # 2. Refresh using token1 -> generates token2
    refresh_res = client.post("/api/v1/auth/refresh", json={"refresh_token": token1})
    assert refresh_res.status_code == 200
    token2 = refresh_res.json()["refresh_token"]
    assert token2 != token1

    # 3. New token2 works and rotates to token3
    refresh_res_2 = client.post("/api/v1/auth/refresh", json={"refresh_token": token2})
    assert refresh_res_2.status_code == 200
    token3 = refresh_res_2.json()["refresh_token"]
    assert token3 != token2
    assert token3 != token1

    # 4. Trying to reuse already-consumed old token1 MUST FAIL (401)
    reused_res = client.post("/api/v1/auth/refresh", json={"refresh_token": token1})
    assert reused_res.status_code == 401


def test_logout_invalidates_refresh_token(client: TestClient, test_student: User):
    """Verify logout revokes the refresh token so it cannot be used again"""
    # Login
    login_res = client.post("/api/v1/auth/login", json={
        "email": test_student.email,
        "password": "StudentSecret123"
    })
    assert login_res.status_code == 200
    access_token = login_res.json()["access_token"]
    refresh_token = login_res.json()["refresh_token"]

    # Logout
    logout_res = client.post(
        "/api/v1/auth/logout",
        headers={"Authorization": f"Bearer {access_token}"},
        json={"refresh_token": refresh_token}
    )
    assert logout_res.status_code == 200

    # Refresh with revoked token must fail
    refresh_after_logout = client.post("/api/v1/auth/refresh", json={"refresh_token": refresh_token})
    assert refresh_after_logout.status_code == 401


def test_passcode_never_stored_as_plaintext(db: Session, test_student: User):
    """Verify passcode is stored only as a bcrypt hash, not plaintext"""
    db.refresh(test_student)
    assert test_student.passcode is None
    assert test_student.passcode_hash is not None
    assert test_student.passcode_hash.startswith(("$2b$", "$2a$"))
    assert verify_passcode("654321", test_student.passcode_hash)
