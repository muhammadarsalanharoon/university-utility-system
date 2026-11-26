"""Pytest tests for Library Book Issue and Return Lifecycle:
- Book inventory creation
- Loan issue by Librarian to Student
- Inventory availability decrement and stock depletion check
- Student active loan retrieval
- Book return by Librarian with stock increment
- Prevention of double-return
- Overdue fine assessment
"""

import pytest
from datetime import datetime, timedelta
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.main import app
from app.database import SessionLocal
from app.models.user import User, UserRole
from app.models.resource import Resource, ResourceType, ResourceLoan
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
def library_setup(db: Session):
    # Student
    stu_email = "lib_student@uoswabi.edu.pk"
    student = db.query(User).filter(User.email == stu_email).first()
    if not student:
        student = User(
            email=stu_email,
            name="Library Student",
            password_hash=get_password_hash("StudentPass123"),
            role=UserRole.STUDENT,
            student_id="LIB-STU-001"
        )
        db.add(student)
        db.commit()
        db.refresh(student)

    # Librarian
    lib_email = "lib_officer@uoswabi.edu.pk"
    librarian = db.query(User).filter(User.email == lib_email).first()
    if not librarian:
        librarian = User(
            email=lib_email,
            name="Head Librarian",
            password_hash=get_password_hash("LibrarianPass123"),
            role=UserRole.LIBRARIAN
        )
        db.add(librarian)
        db.commit()
        db.refresh(librarian)

    # Book with 1 copy
    isbn = "9789999888877"
    book = db.query(Resource).filter(Resource.isbn == isbn).first()
    if not book:
        book = Resource(
            name="Distributed Systems: Principles and Paradigms",
            type=ResourceType.BOOK,
            author="Andrew S. Tanenbaum",
            isbn=isbn,
            quantity=1,
            available_qty=1,
            location="Shelf CS-10"
        )
        db.add(book)
        db.commit()
        db.refresh(book)

    stu_token = create_access_token({"sub": str(student.id), "email": student.email, "role": student.role.value})
    lib_token = create_access_token({"sub": str(librarian.id), "email": librarian.email, "role": librarian.role.value})

    return {
        "student": student,
        "librarian": librarian,
        "book": book,
        "stu_headers": {"Authorization": f"Bearer {stu_token}"},
        "lib_headers": {"Authorization": f"Bearer {lib_token}"}
    }


def test_library_book_issue_and_return_workflow(client: TestClient, db: Session, library_setup):
    lib_headers = library_setup["lib_headers"]
    stu_headers = library_setup["stu_headers"]
    book = library_setup["book"]
    student = library_setup["student"]

    # 1. Librarian issues the only available copy to student
    due_date = datetime.utcnow() + timedelta(days=14)
    issue_resp = client.post(
        f"/api/v1/resources/{book.id}/issue",
        headers=lib_headers,
        json={
            "resource_id": book.id,
            "student_id": student.id,
            "due_date": due_date.isoformat()
        }
    )
    assert issue_resp.status_code == 201
    loan_data = issue_resp.json()
    loan_id = loan_data["id"]
    assert loan_data["student_id"] == student.id

    # 2. Verify book available quantity is now 0
    db.refresh(book)
    assert book.available_qty == 0

    # 3. Attempting to issue again when stock is 0 must fail with 400
    failed_issue = client.post(
        f"/api/v1/resources/{book.id}/issue",
        headers=lib_headers,
        json={
            "resource_id": book.id,
            "student_id": student.id,
            "due_date": due_date.isoformat()
        }
    )
    assert failed_issue.status_code == 400
    assert "not available" in failed_issue.json().get("detail", "").lower()

    # 4. Student views their active loans
    stu_loans_resp = client.get(
        f"/api/v1/resources/loans/student/{student.id}",
        headers=stu_headers
    )
    assert stu_loans_resp.status_code == 200
    loans_list = stu_loans_resp.json()
    assert any(l["id"] == loan_id for l in loans_list)

    # 5. Librarian marks the book as returned
    return_resp = client.post(
        f"/api/v1/resources/loans/{loan_id}/return",
        headers=lib_headers,
        json={"notes": "Returned in excellent condition"}
    )
    assert return_resp.status_code == 200
    returned_data = return_resp.json()
    assert returned_data["returned_at"] is not None

    # 6. Verify book available quantity incremented back to 1
    db.refresh(book)
    assert book.available_qty == 1

    # 7. Attempting to return the same loan again fails
    double_return = client.post(
        f"/api/v1/resources/loans/{loan_id}/return",
        headers=lib_headers,
        json={"notes": "Duplicate return attempt"}
    )
    assert double_return.status_code == 400
    assert "already returned" in double_return.json().get("detail", "").lower()


def test_library_overdue_fine_calculation(client: TestClient, db: Session, library_setup):
    """Verify that returning an overdue loan calculates late fines (Rs 5/day)"""
    lib_headers = library_setup["lib_headers"]
    student = library_setup["student"]

    # Create book
    isbn = "9781848000698"
    overdue_book = db.query(Resource).filter(Resource.isbn == isbn).first()
    if not overdue_book:
        overdue_book = Resource(
            name="Algorithm Design Manual",
            type=ResourceType.BOOK,
            author="Steven Skiena",
            isbn=isbn,
            quantity=2,
            available_qty=1
        )
        db.add(overdue_book)
        db.commit()
        db.refresh(overdue_book)

    # Create an artificially overdue loan (due 4 days ago)
    past_due_date = datetime.utcnow() - timedelta(days=4)
    past_loan = ResourceLoan(
        resource_id=overdue_book.id,
        student_id=student.id,
        issued_at=datetime.utcnow() - timedelta(days=18),
        due_date=past_due_date
    )
    db.add(past_loan)
    db.commit()
    db.refresh(past_loan)

    # Return book
    return_resp = client.post(
        f"/api/v1/resources/loans/{past_loan.id}/return",
        headers=lib_headers,
        json={"notes": "Returned 4 days late"}
    )
    assert return_resp.status_code == 200
    returned_data = return_resp.json()
    assert returned_data["fine_amount"] >= 20.0  # 4 days * Rs 5 = Rs 20
