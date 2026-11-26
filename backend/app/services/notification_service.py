"""Notification & Scheduled Daily Alert Service"""

from datetime import datetime, timedelta
from typing import Optional, Dict, Any, List
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.models.notification import Notification, NotificationType
from app.models.user import User, UserRole
from app.models.subject import Subject
from app.models.session import Session as LectureSession
from app.models.attendance import Attendance, AttendanceStatus
from app.models.enrollment import Enrollment
from app.models.resource import Resource, ResourceLoan, ResourceType
from app.models.system_setting import SystemSetting


def get_attendance_threshold(db: Session) -> float:
    """Retrieve system attendance threshold percentage (default 75.0)"""
    setting = db.query(SystemSetting).filter(SystemSetting.key == "attendance_threshold").first()
    if setting:
        try:
            return float(setting.value)
        except (ValueError, TypeError):
            pass
    return 75.0


def set_attendance_threshold(db: Session, threshold: float) -> float:
    """Update system attendance threshold percentage"""
    setting = db.query(SystemSetting).filter(SystemSetting.key == "attendance_threshold").first()
    if not setting:
        setting = SystemSetting(
            key="attendance_threshold",
            value=str(threshold),
            description="Minimum required attendance percentage for alert trigger"
        )
        db.add(setting)
    else:
        setting.value = str(threshold)
    db.commit()
    db.refresh(setting)
    return float(setting.value)


def create_notification(
    db: Session,
    user_id: int,
    title: str,
    message: str,
    type: NotificationType = NotificationType.GENERAL,
    event_key: Optional[str] = None
) -> Optional[Notification]:
    """
    Create a notification if one with the same event_key does not already exist.
    Guarantees: 'Never create the same notification twice for the same event.'
    """
    if event_key:
        existing = db.query(Notification).filter(
            Notification.user_id == user_id,
            Notification.event_key == event_key
        ).first()
        if existing:
            return None  # Deduplicated

    notif = Notification(
        user_id=user_id,
        title=title,
        message=message,
        type=type,
        event_key=event_key,
        is_read=False,
        created_at=datetime.utcnow()
    )
    db.add(notif)
    db.commit()
    db.refresh(notif)
    return notif


def check_low_attendance_alerts(db: Session) -> int:
    """
    Scan all students across all subjects:
    If a student's attendance in a subject drops below threshold,
    notify the student and the course lecturer.
    Idempotent: Uses event_key tied to current date so it never duplicates today.
    """
    threshold = get_attendance_threshold(db)
    now = datetime.utcnow()
    today_str = now.strftime("%Y-%m-%d")
    alerts_created = 0

    students = db.query(User).filter(User.role == UserRole.STUDENT).all()
    subjects = db.query(Subject).all()

    for subj in subjects:
        # Find past sessions for this subject
        sessions = db.query(LectureSession).filter(
            LectureSession.subject_id == subj.id,
            LectureSession.date <= now
        ).all()
        total_sessions = len(sessions)
        if total_sessions == 0:
            continue

        session_ids = [s.id for s in sessions]

        for stu in students:
            # Check if student is enrolled in this subject or session batch/section
            is_enrolled = db.query(Enrollment).filter(
                Enrollment.student_id == stu.id,
                Enrollment.subject_id == subj.id
            ).first() is not None

            batch_matches = any(
                s.batch_id == stu.batch_id for s in sessions if s.batch_id is not None
            )

            if not is_enrolled and not batch_matches:
                continue

            # Count attended sessions (PRESENT)
            attended_count = db.query(Attendance).filter(
                Attendance.student_id == stu.id,
                Attendance.session_id.in_(session_ids),
                Attendance.status == AttendanceStatus.PRESENT
            ).count()

            percentage = (attended_count / total_sessions) * 100.0

            if percentage < threshold:
                # 1. Notify Student
                stu_key = f"low_att_stu_{stu.id}_{subj.id}_{today_str}"
                n1 = create_notification(
                    db=db,
                    user_id=stu.id,
                    title=f"Low Attendance Alert: {subj.name}",
                    message=f"Your attendance in {subj.name} ({subj.code}) is {percentage:.1f}%, which is below the required {threshold:.0f}% threshold ({attended_count}/{total_sessions} attended).",
                    type=NotificationType.ATTENDANCE_ALERT,
                    event_key=stu_key
                )
                if n1:
                    alerts_created += 1

                # 2. Notify Lecturer (if subject has assigned lecturer)
                if subj.lecturer_id:
                    lec_key = f"low_att_lec_{subj.lecturer_id}_{stu.id}_{subj.id}_{today_str}"
                    n2 = create_notification(
                        db=db,
                        user_id=subj.lecturer_id,
                        title=f"Low Attendance Warning: {stu.name}",
                        message=f"Student {stu.name} ({stu.student_id or stu.email}) attendance is {percentage:.1f}%, falling below {threshold:.0f}% in {subj.name}.",
                        type=NotificationType.ATTENDANCE_ALERT,
                        event_key=lec_key
                    )
                    if n2:
                        alerts_created += 1

    return alerts_created


def check_library_due_dates(db: Session) -> int:
    """
    Check library books:
    - Due in 2 days: alert student and librarian.
    - Overdue: alert student and librarian.
    Idempotent: Uses event_key tied to loan id and target date.
    """
    now = datetime.utcnow()
    today_str = now.strftime("%Y-%m-%d")
    alerts_created = 0

    librarians = db.query(User).filter(User.role == UserRole.LIBRARIAN).all()

    # Find all active (unreturned) loans
    active_loans = db.query(ResourceLoan).join(Resource).filter(
        ResourceLoan.returned_at == None,
        Resource.type == ResourceType.BOOK
    ).all()

    for loan in active_loans:
        book = loan.resource
        student = loan.student
        due_date_str = loan.due_date.strftime("%Y-%m-%d")

        # Case 1: Overdue
        if now > loan.due_date:
            days_overdue = (now.date() - loan.due_date.date()).days
            # Notify student
            stu_key = f"book_overdue_stu_{loan.id}_{today_str}"
            n_stu = create_notification(
                db=db,
                user_id=student.id,
                title=f"OVERDUE: '{book.name}'",
                message=f"Your borrowed book '{book.name}' was due on {due_date_str} ({days_overdue} day(s) overdue). Please return it immediately to avoid fines.",
                type=NotificationType.FINE_NOTICE,
                event_key=stu_key
            )
            if n_stu:
                alerts_created += 1

            # Notify librarians
            for lib in librarians:
                lib_key = f"book_overdue_lib_{lib.id}_{loan.id}_{today_str}"
                n_lib = create_notification(
                    db=db,
                    user_id=lib.id,
                    title=f"Overdue Book: '{book.name}'",
                    message=f"Book '{book.name}' borrowed by {student.name} ({student.student_id or student.email}) is {days_overdue} day(s) overdue (due {due_date_str}).",
                    type=NotificationType.FINE_NOTICE,
                    event_key=lib_key
                )
                if n_lib:
                    alerts_created += 1

        # Case 2: Due in 2 days (between 0 and 2 days remaining)
        else:
            time_left = loan.due_date - now
            if timedelta(days=0) <= time_left <= timedelta(days=2, hours=12):
                # Notify student
                stu_key = f"book_due_soon_stu_{loan.id}_{due_date_str}"
                n_stu = create_notification(
                    db=db,
                    user_id=student.id,
                    title=f"Book Due in 2 Days: '{book.name}'",
                    message=f"Reminder: '{book.name}' is due in 2 days on {due_date_str}. Please return or renew it on time.",
                    type=NotificationType.RETURN_REMINDER,
                    event_key=stu_key
                )
                if n_stu:
                    alerts_created += 1

                # Notify librarians
                for lib in librarians:
                    lib_key = f"book_due_soon_lib_{lib.id}_{loan.id}_{due_date_str}"
                    n_lib = create_notification(
                        db=db,
                        user_id=lib.id,
                        title=f"Upcoming Book Return: '{book.name}'",
                        message=f"Book '{book.name}' borrowed by {student.name} is due on {due_date_str}.",
                        type=NotificationType.RETURN_REMINDER,
                        event_key=lib_key
                    )
                    if n_lib:
                        alerts_created += 1

    return alerts_created


def run_daily_checks(db: Session) -> Dict[str, Any]:
    """Run full daily batch check for attendance warnings and library book due dates"""
    att_alerts = check_low_attendance_alerts(db)
    book_alerts = check_library_due_dates(db)
    return {
        "status": "success",
        "attendance_alerts_created": att_alerts,
        "book_alerts_created": book_alerts,
        "timestamp": datetime.utcnow().isoformat()
    }
