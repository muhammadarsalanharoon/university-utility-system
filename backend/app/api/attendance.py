"""Attendance API Routes with Hardened Anti-Cheat QR and Telemetry"""

from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File, Request
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from typing import List, Optional
from datetime import datetime

from app.database import get_db
from app.schemas.attendance import (
    SessionCreate,
    SessionResponse,
    SessionQRResponse,
    AttendanceMarkQR,
    AttendanceMarkFace,
    AttendanceResponse,
    AttendanceSummary,
    AttendanceUpdate,
    AttendanceReviewAction,
    AttendanceManualMark,
)
from app.models.session import Session as LectureSession
from app.models.subject import Subject
from app.models.attendance import Attendance, AttendanceStatus, AttendanceMethod
from app.models.user import User, UserRole
from app.models.enrollment import Enrollment
from app.api.deps import get_current_user, require_role
from app.services import (
    generate_qr_code,
    generate_qr_token,
    get_qr_expiry_time,
    is_qr_expired,
    generate_signed_qr_token,
    verify_signed_qr_token,
    find_matching_user,
    calculate_distance,
    is_within_geofence,
)
from app.services.audit import log_audit_event
from app.config import settings

router = APIRouter(prefix="/attendance", tags=["Attendance"])


@router.post("/sessions", response_model=SessionResponse, status_code=status.HTTP_201_CREATED)
async def create_session(
    session_data: SessionCreate,
    current_user: User = Depends(require_role(UserRole.LECTURER, UserRole.SUPER_ADMIN, UserRole.HOD)),
    db: Session = Depends(get_db)
):
    """
    Create a new lecture/exam session (Lecturer/Admin/HOD)
    
    Generates cryptographically signed short-lived QR token for attendance
    """
    # Create session entity first
    new_session = LectureSession(
        subject_id=session_data.subject_id,
        batch_id=session_data.batch_id,
        section_id=session_data.section_id,
        type=session_data.type,
        date=session_data.date,
        start_time=session_data.start_time,
        end_time=session_data.end_time,
        room=session_data.room,
        geo_lat=session_data.geo_lat,
        geo_lng=session_data.geo_lng,
    )
    db.add(new_session)
    db.commit()
    db.refresh(new_session)

    # Generate cryptographically signed QR token with session.id
    qr_token, qr_code_image, qr_expires_at = generate_signed_qr_token(new_session.id)
    new_session.qr_token = qr_token
    new_session.qr_code = qr_code_image
    new_session.qr_expires_at = qr_expires_at
    db.commit()
    db.refresh(new_session)
    
    return new_session


@router.get("/sessions", response_model=List[SessionResponse])
async def list_sessions(
    skip: int = 0,
    limit: int = 100,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    List sessions (Lecturer sees their own, Student sees their enrolled/matching batch)
    """
    query = db.query(LectureSession)
    
    if current_user.role == UserRole.LECTURER:
        query = query.join(Subject, LectureSession.subject_id == Subject.id).filter(Subject.lecturer_id == current_user.id)
    elif current_user.role == UserRole.STUDENT:
        # Filter by subjects student is enrolled in or sessions matching student's batch/section
        query = query.join(Subject, LectureSession.subject_id == Subject.id).outerjoin(
            Enrollment, Enrollment.subject_id == Subject.id
        ).filter(
            (Enrollment.student_id == current_user.id) |
            (LectureSession.batch_id == current_user.batch_id)
        )
    # Admin/HOD see all by default
    
    return query.order_by(LectureSession.date.desc(), LectureSession.start_time.desc()).offset(skip).limit(limit).all()


@router.get("/sessions/{session_id}", response_model=SessionResponse)
async def get_session(
    session_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Get session details"""
    session = db.query(LectureSession).filter(LectureSession.id == session_id).first()
    
    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Session not found"
        )
    
    return session


@router.get("/sessions/{session_id}/qr", response_model=SessionQRResponse)
async def get_session_qr(
    session_id: int,
    current_user: User = Depends(require_role(UserRole.LECTURER, UserRole.HOD, UserRole.SUPER_ADMIN)),
    db: Session = Depends(get_db)
):
    """
    Generate or refresh a signed, short-lived QR token for the lecturer's screen.
    Valid for 30s. Lecturer's screen refreshes it automatically every 20s.
    """
    session = db.query(LectureSession).filter(LectureSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found")
        
    token, qr_image, expires_at = generate_signed_qr_token(session.id)
    session.qr_token = token
    session.qr_expires_at = expires_at
    session.qr_code = qr_image
    db.commit()
    
    return SessionQRResponse(
        session_id=session.id,
        qr_token=token,
        qr_code=qr_image,
        expires_at=expires_at,
        validity_seconds=settings.QR_TOKEN_TTL_SECONDS,
        refresh_interval_seconds=settings.QR_REFRESH_INTERVAL_SECONDS
    )


@router.post("/mark-qr", response_model=AttendanceResponse)
async def mark_attendance_qr(
    attendance_data: AttendanceMarkQR,
    req: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Mark attendance via cryptographically signed QR code scan.
    
    Anti-cheat protections:
    1. QR holds a signed token (session id + timestamp + random nonce) verified by HMAC-SHA256, valid for 30 seconds.
    2. Only the authenticated student's session (current_user.id) is marked. Browser student ID is ignored.
    3. One attendance per student per session (database unique constraint). Rejects non-enrolled / mismatched batch & section.
    4. Geofence verification within configured radius.
    5. Stores GPS accuracy, distance, IP, and device ID.
    6. Flags scan as 'needs_review' if GPS accuracy is poor (>50m) or if the same device ID was used for another student in this session.
    """
    # 1. Verify signed QR token
    try:
        token_payload = verify_signed_qr_token(
            attendance_data.qr_token,
            max_age_seconds=settings.QR_TOKEN_TTL_SECONDS
        )
    except ValueError as e:
        err_msg = str(e)
        if "expired" in err_msg.lower():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="QR code has expired. Please scan the latest code on screen."
            )
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid QR code: {err_msg}"
        )
        
    session_id = token_payload["session_id"]
    
    # 2. Find session
    session = db.query(LectureSession).filter(LectureSession.id == session_id).first()
    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Session not found"
        )
        
    # 3. Check if session has ended (Requirement 6: "ended session")
    if session.end_time and datetime.utcnow() > session.end_time:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This session has already ended."
        )
        
    # 4. Check enrollment / batch & section (Requirement 3: "Reject students who aren't in that session's batch and section")
    if session.batch_id is not None and current_user.batch_id != session.batch_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not enrolled in this session's batch or section."
        )
    if session.section_id is not None and current_user.section_id != session.section_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not enrolled in this session's batch or section."
        )
    if session.batch_id is None and session.section_id is None:
        # Check subject enrollment if session doesn't specify a batch/section filter
        enrollment = db.query(Enrollment).filter(
            Enrollment.student_id == current_user.id,
            Enrollment.subject_id == session.subject_id
        ).first()
        if not enrollment and current_user.role == UserRole.STUDENT:
            # Check if there are any enrollments defined for this subject
            any_enrollments = db.query(Enrollment).filter(Enrollment.subject_id == session.subject_id).count()
            if any_enrollments > 0:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="You are not enrolled in this session's batch or section."
                )
        
    # 5. Check if attendance already marked (Requirement 3 & 6: "already marked")
    existing_attendance = db.query(Attendance).filter(
        Attendance.session_id == session.id,
        Attendance.student_id == current_user.id
    ).first()
    if existing_attendance:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Attendance already marked for this session."
        )
        
    # 6. Geofence validation (Requirement 4 & 6: "outside the room")
    distance = None
    if session.geo_lat is not None and session.geo_lng is not None:
        if attendance_data.student_lat is None or attendance_data.student_lng is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="GPS location coordinates required for attendance verification."
            )
        distance = calculate_distance(
            attendance_data.student_lat,
            attendance_data.student_lng,
            session.geo_lat,
            session.geo_lng
        )
        if distance > settings.GEO_FENCE_RADIUS_METERS:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="You are outside the classroom boundary."
            )
            
    # 7. Telemetry & anti-cheat risk analysis (Requirement 4)
    client_ip = req.client.host if req.client else "unknown"
    review_reasons = []
    
    # Check GPS accuracy
    if attendance_data.gps_accuracy is not None and attendance_data.gps_accuracy > settings.POOR_GPS_ACCURACY_THRESHOLD_METERS:
        review_reasons.append(
            f"Poor GPS accuracy (±{round(attendance_data.gps_accuracy, 1)}m exceeds {settings.POOR_GPS_ACCURACY_THRESHOLD_METERS}m limit)"
        )
        
    # Check Device ID collision in same session (Multiple students using 1 physical device)
    if attendance_data.device_id:
        collision = db.query(Attendance).filter(
            Attendance.session_id == session.id,
            Attendance.device_id == attendance_data.device_id,
            Attendance.student_id != current_user.id
        ).first()
        if collision:
            review_reasons.append(
                f"Device collision: Device ID already used by student #{collision.student_id} in this session"
            )
            
    if review_reasons:
        final_status = AttendanceStatus.NEEDS_REVIEW
        review_reason_text = "; ".join(review_reasons)
    else:
        final_status = AttendanceStatus.PRESENT
        review_reason_text = None
        
    # 8. Insert record
    attendance = Attendance(
        session_id=session.id,
        student_id=current_user.id,
        status=final_status,
        method=AttendanceMethod.QR_CODE,
        gps_accuracy=attendance_data.gps_accuracy,
        distance=round(distance, 2) if distance is not None else None,
        ip_address=client_ip,
        device_id=attendance_data.device_id,
        review_reason=review_reason_text
    )
    
    db.add(attendance)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Attendance already marked for this session."
        )
    db.refresh(attendance)
    
    # 9. Audit logging
    if final_status == AttendanceStatus.NEEDS_REVIEW:
        log_audit_event(
            db=db,
            action="ATTENDANCE_FLAGGED_FOR_REVIEW",
            user_id=current_user.id,
            user_email=current_user.email,
            target_type="Attendance",
            target_id=str(attendance.id),
            ip_address=client_ip,
            details=f"Attendance flagged for review in session #{session.id}: {review_reason_text}"
        )
    else:
        log_audit_event(
            db=db,
            action="ATTENDANCE_QR_MARKED",
            user_id=current_user.id,
            user_email=current_user.email,
            target_type="Attendance",
            target_id=str(attendance.id),
            ip_address=client_ip,
            details=f"QR attendance recorded for session #{session.id}"
        )
        
    res = AttendanceResponse.model_validate(attendance)
    res.student_name = current_user.name
    res.student_roll_no = current_user.student_id
    return res


@router.get("/sessions/{session_id}/needs-review", response_model=List[AttendanceResponse])
async def get_needs_review_scans(
    session_id: int,
    skip: int = 0,
    limit: int = 100,
    current_user: User = Depends(require_role(UserRole.LECTURER, UserRole.HOD, UserRole.SUPER_ADMIN)),
    db: Session = Depends(get_db)
):
    """List all scans in a session flagged as 'needs_review' (Lecturer/HOD/Admin only)"""
    flagged = db.query(Attendance).filter(
        Attendance.session_id == session_id,
        Attendance.status == AttendanceStatus.NEEDS_REVIEW
    ).offset(skip).limit(limit).all()
    
    results = []
    for att in flagged:
        student = db.query(User).filter(User.id == att.student_id).first()
        res = AttendanceResponse.model_validate(att)
        res.student_name = student.name if student else None
        res.student_roll_no = student.student_id if student else None
        results.append(res)
    return results


@router.post("/records/{attendance_id}/review", response_model=AttendanceResponse)
async def review_attendance_record(
    attendance_id: int,
    review_data: AttendanceReviewAction,
    req: Request,
    current_user: User = Depends(require_role(UserRole.LECTURER, UserRole.HOD, UserRole.SUPER_ADMIN)),
    db: Session = Depends(get_db)
):
    """
    Approve or reject a scan that was flagged for review.
    - 'approve' marks as PRESENT
    - 'reject' marks as ABSENT
    Logs action in audit log.
    """
    record = db.query(Attendance).filter(Attendance.id == attendance_id).first()
    if not record:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Attendance record not found")
        
    old_status = record.status.value
    if review_data.action == "approve":
        record.status = AttendanceStatus.PRESENT
    elif review_data.action == "reject":
        record.status = AttendanceStatus.ABSENT
    else:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Action must be 'approve' or 'reject'")
        
    record.reviewed_by = current_user.id
    record.reviewed_at = datetime.utcnow()
    db.commit()
    db.refresh(record)
    
    client_ip = req.client.host if req.client else "unknown"
    log_audit_event(
        db=db,
        action="ATTENDANCE_REVIEW_DECISION",
        user_id=current_user.id,
        user_email=current_user.email,
        target_type="Attendance",
        target_id=str(record.id),
        ip_address=client_ip,
        details=f"Lecturer {review_data.action}ed attendance record #{record.id} for student #{record.student_id} (status: {old_status} -> {record.status.value}). Note: {review_data.reason or 'None'}"
    )
    
    student = db.query(User).filter(User.id == record.student_id).first()
    res = AttendanceResponse.model_validate(record)
    res.student_name = student.name if student else None
    res.student_roll_no = student.student_id if student else None
    return res


@router.post("/sessions/{session_id}/manual-mark", response_model=AttendanceResponse)
async def manual_mark_attendance(
    session_id: int,
    data: AttendanceManualMark,
    req: Request,
    current_user: User = Depends(require_role(UserRole.LECTURER, UserRole.HOD, UserRole.SUPER_ADMIN)),
    db: Session = Depends(get_db)
):
    """
    Manually mark attendance for a student with a mandatory reason.
    Logs action in audit log.
    """
    session = db.query(LectureSession).filter(LectureSession.id == session_id).first()
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found")
        
    student = db.query(User).filter(User.id == data.student_id, User.role == UserRole.STUDENT).first()
    if not student:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Student not found")
        
    record = db.query(Attendance).filter(
        Attendance.session_id == session_id,
        Attendance.student_id == student.id
    ).first()
    
    client_ip = req.client.host if req.client else "unknown"
    
    if record:
        old_status = record.status.value
        record.status = data.status
        record.method = AttendanceMethod.MANUAL
        record.manual_reason = data.reason
        record.reviewed_by = current_user.id
        record.reviewed_at = datetime.utcnow()
        db.commit()
        db.refresh(record)
        action_desc = f"Updated manual attendance for student {student.name} (#{student.id}) from '{old_status}' to '{data.status.value}'. Reason: {data.reason}"
    else:
        record = Attendance(
            session_id=session_id,
            student_id=student.id,
            status=data.status,
            method=AttendanceMethod.MANUAL,
            manual_reason=data.reason,
            reviewed_by=current_user.id,
            reviewed_at=datetime.utcnow()
        )
        db.add(record)
        db.commit()
        db.refresh(record)
        action_desc = f"Created manual attendance for student {student.name} (#{student.id}) as '{data.status.value}'. Reason: {data.reason}"
        
    log_audit_event(
        db=db,
        action="ATTENDANCE_MANUAL_MARK",
        user_id=current_user.id,
        user_email=current_user.email,
        target_type="Attendance",
        target_id=str(record.id),
        ip_address=client_ip,
        details=action_desc
    )
    
    res = AttendanceResponse.model_validate(record)
    res.student_name = student.name
    res.student_roll_no = student.student_id
    return res


@router.post("/mark-face", response_model=AttendanceResponse)
async def mark_attendance_face(
    session_id: int,
    face_image: UploadFile = File(...),
    db: Session = Depends(get_db)
):
    """
    Mark attendance via face recognition
    
    Uploads face image and matches against enrolled students
    """
    # Find session
    session = db.query(LectureSession).filter(LectureSession.id == session_id).first()
    
    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Session not found"
        )
    
    # Read image bytes
    image_bytes = await face_image.read()
    
    # Get all enrolled students with face encodings
    enrolled_students = db.query(User.id, User.face_encoding).filter(
        User.face_encoding.isnot(None)
    ).all()
    
    # Find matching user
    matched_user_id = find_matching_user(image_bytes, enrolled_students)
    
    if not matched_user_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Face not recognized. Please enroll your face first."
        )
    
    # Check if already marked
    existing_attendance = db.query(Attendance).filter(
        Attendance.session_id == session_id,
        Attendance.student_id == matched_user_id
    ).first()
    
    if existing_attendance:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Attendance already marked"
        )
    
    # Mark attendance
    attendance = Attendance(
        session_id=session_id,
        student_id=matched_user_id,
        status=AttendanceStatus.PRESENT,
        method=AttendanceMethod.FACE_RECOGNITION
    )
    
    db.add(attendance)
    db.commit()
    db.refresh(attendance)
    
    return attendance


@router.get("/sessions/{session_id}/attendances", response_model=List[AttendanceResponse])
async def get_session_attendances(
    session_id: int,
    skip: int = 0,
    limit: int = 100,
    current_user: User = Depends(require_role(UserRole.LECTURER, UserRole.HOD, UserRole.SUPER_ADMIN)),
    db: Session = Depends(get_db)
):
    """Get all attendance records for a session (Lecturer/HOD/Admin only)"""
    attendances = db.query(Attendance).filter(Attendance.session_id == session_id).offset(skip).limit(limit).all()
    results = []
    for att in attendances:
        student = db.query(User).filter(User.id == att.student_id).first()
        res = AttendanceResponse.model_validate(att)
        res.student_name = student.name if student else None
        res.student_roll_no = student.student_id if student else None
        results.append(res)
    return results


@router.get("/student/{student_id}/summary", response_model=AttendanceSummary)
async def get_student_attendance_summary(
    student_id: int,
    subject_id: int = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Get attendance summary for a student
    
    Students can only view their own summary
    Lecturers/Admins can view any student's summary
    """
    # Authorization check
    if current_user.role == UserRole.STUDENT and current_user.id != student_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only view your own attendance"
        )
    
    # Build query
    query = db.query(Attendance).filter(Attendance.student_id == student_id)
    
    if subject_id:
        query = query.join(LectureSession).filter(LectureSession.subject_id == subject_id)
    
    attendances = query.all()
    
    total_sessions = len(attendances)
    attended = sum(1 for a in attendances if a.status == AttendanceStatus.PRESENT)
    late = sum(1 for a in attendances if a.status == AttendanceStatus.LATE)
    absent = total_sessions - attended - late
    
    percentage = (attended / total_sessions * 100) if total_sessions > 0 else 0
    
    return AttendanceSummary(
        total_sessions=total_sessions,
        attended=attended,
        absent=absent,
        late=late,
        percentage=round(percentage, 2)
    )

@router.get("/reports/summary", response_model=List[dict])
async def get_all_students_attendance_summary(
    subject_id: int = None,
    current_user: User = Depends(require_role(UserRole.SUPER_ADMIN, UserRole.HOD, UserRole.LECTURER)),
    db: Session = Depends(get_db)
):
    """
    Get attendance summary for all students (Admin/HOD/Lecturer only)
    Used for the Attendance Reports page. Returns format expected by frontend.
    """
    # Get all students
    students = db.query(User).filter(User.role == UserRole.STUDENT).all()
    
    # Get total sessions (optionally filtered by subject)
    sessions_query = db.query(LectureSession)
    if subject_id:
        sessions_query = sessions_query.filter(LectureSession.subject_id == subject_id)
    total_sessions = sessions_query.count()
    
    if total_sessions == 0:
        # Return empty stats if no sessions exist
        return [{
            "name": s.name,
            "id": s.student_id or f"ID-{s.id}",
            "present": 0,
            "total": 0,
            "pct": 0.0
        } for s in students]

    # Calculate for each student
    reports = []
    
    # Base query for attendances (only PRESENT status)
    attendances_query = db.query(Attendance).filter(Attendance.status == AttendanceStatus.PRESENT)
    if subject_id:
        attendances_query = attendances_query.join(LectureSession).filter(LectureSession.subject_id == subject_id)

    # Note: Optimization could be done with a GROUP BY query, but doing it in python for simplicity
    for student in students:
        # Count only PRESENT records
        present_count = attendances_query.filter(Attendance.student_id == student.id).count()
        
        pct = (present_count / total_sessions * 100) if total_sessions > 0 else 0
        
        reports.append({
            "name": student.name,
            "id": student.student_id or f"ID-{student.id}",
            "present": present_count,
            "total": total_sessions,
            "pct": round(pct, 1) # Frontend expects 1 decimal place
        })
        
    return reports


@router.post("/enroll-face", status_code=status.HTTP_200_OK)
async def enroll_face(
    face_image: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """
    Enroll student's face for recognition
    
    Uploads face image and stores encoding
    """
    from app.services import encode_face
    
    # Read image bytes
    image_bytes = await face_image.read()
    
    # Encode face
    encoding = encode_face(image_bytes)
    
    if not encoding:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No face detected in image. Please upload a clear face photo."
        )
    
    # Update user's face encoding
    current_user.face_encoding = encoding
    db.commit()
    
    return {"message": "Face enrolled successfully"}


@router.put("/records/{attendance_id}", response_model=AttendanceResponse)
async def update_attendance_record(
    attendance_id: int,
    attendance_data: AttendanceUpdate,
    req: Request,
    current_user: User = Depends(require_role(UserRole.SUPER_ADMIN, UserRole.HOD, UserRole.LECTURER)),
    db: Session = Depends(get_db)
):
    """Update a student's attendance record (Admin, HOD, Lecturer only) with audit logging"""
    record = db.query(Attendance).filter(Attendance.id == attendance_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Attendance record not found")

    old_status = record.status.value
    record.status = attendance_data.status
    db.commit()
    db.refresh(record)

    client_ip = req.client.host if req.client else "unknown"
    log_audit_event(
        db=db,
        action="ATTENDANCE_EDIT",
        user_id=current_user.id,
        user_email=current_user.email,
        target_type="Attendance",
        target_id=str(record.id),
        ip_address=client_ip,
        details=f"Edited attendance record #{record.id} for student #{record.student_id} from '{old_status}' to '{record.status.value}'"
    )

    return record

