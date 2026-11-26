"""Role-Based Access Control (RBAC)"""

from typing import List
from fastapi import HTTPException, status

from app.models.user import UserRole


class Permission:
    """Permission definitions for different user roles"""
    
    # Admin permissions
    MANAGE_USERS = "manage_users"
    MANAGE_DEPARTMENTS = "manage_departments"
    MANAGE_EQUIPMENT = "manage_equipment"
    MANAGE_RESOURCES = "manage_resources"
    VIEW_ALL_REPORTS = "view_all_reports"
    
    # Lecturer permissions
    CREATE_SESSIONS = "create_sessions"
    MANAGE_ATTENDANCE = "manage_attendance"
    VIEW_SUBJECT_REPORTS = "view_subject_reports"
    
    # Student permissions
    MARK_ATTENDANCE = "mark_attendance"
    BOOK_EQUIPMENT = "book_equipment"
    BORROW_RESOURCES = "borrow_resources"
    
    # Technician permissions
    APPROVE_BOOKINGS = "approve_bookings"
    LOG_EQUIPMENT_USAGE = "log_equipment_usage"
    
    # Librarian permissions
    ISSUE_RESOURCES = "issue_resources"
    MANAGE_FINES = "manage_fines"


# Role-Permission mapping
ROLE_PERMISSIONS = {
    UserRole.SUPER_ADMIN: [
        Permission.MANAGE_USERS,
        Permission.MANAGE_DEPARTMENTS,
        Permission.MANAGE_EQUIPMENT,
        Permission.MANAGE_RESOURCES,
        Permission.VIEW_ALL_REPORTS,
        Permission.CREATE_SESSIONS,
        Permission.MANAGE_ATTENDANCE,
        Permission.VIEW_SUBJECT_REPORTS,
        Permission.APPROVE_BOOKINGS,
        Permission.LOG_EQUIPMENT_USAGE,
        Permission.ISSUE_RESOURCES,
        Permission.MANAGE_FINES,
    ],
    UserRole.HOD: [
        Permission.VIEW_ALL_REPORTS,
        Permission.APPROVE_BOOKINGS,
        Permission.MANAGE_EQUIPMENT,
    ],
    UserRole.LECTURER: [
        Permission.CREATE_SESSIONS,
        Permission.MANAGE_ATTENDANCE,
        Permission.VIEW_SUBJECT_REPORTS,
    ],
    UserRole.STUDENT: [
        Permission.MARK_ATTENDANCE,
        Permission.BOOK_EQUIPMENT,
        Permission.BORROW_RESOURCES,
    ],
    UserRole.LAB_TECHNICIAN: [
        Permission.APPROVE_BOOKINGS,
        Permission.LOG_EQUIPMENT_USAGE,
        Permission.MANAGE_EQUIPMENT,
    ],
    UserRole.LIBRARIAN: [
        Permission.ISSUE_RESOURCES,
        Permission.MANAGE_FINES,
        Permission.MANAGE_RESOURCES,
    ],
}


def has_permission(user_role: UserRole, permission: str) -> bool:
    """
    Check if a user role has a specific permission
    
    Args:
        user_role: User's role
        permission: Permission to check
        
    Returns:
        True if user has permission, False otherwise
    """
    return permission in ROLE_PERMISSIONS.get(user_role, [])


def require_permission(user_role: UserRole, permission: str):
    """
    Raise exception if user doesn't have required permission
    
    Args:
        user_role: User's role
        permission: Required permission
        
    Raises:
        HTTPException: 403 Forbidden if user lacks permission
    """
    if not has_permission(user_role, permission):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Insufficient permissions. Required: {permission}"
        )


def require_roles(user_role: UserRole, allowed_roles: List[UserRole]):
    """
    Raise exception if user's role is not in allowed roles
    
    Args:
        user_role: User's role
        allowed_roles: List of allowed roles
        
    Raises:
        HTTPException: 403 Forbidden if user role not allowed
    """
    if user_role not in allowed_roles:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Access denied. Allowed roles: {[r.value for r in allowed_roles]}"
        )
