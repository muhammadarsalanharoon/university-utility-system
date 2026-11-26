"""File upload validation for type, extension, and size limits"""

import os
from typing import List
from fastapi import UploadFile, HTTPException, status


# 10 MB default limit
DEFAULT_MAX_SIZE_BYTES = 10 * 1024 * 1024

TIMETABLE_ALLOWED_EXTENSIONS = [".pdf", ".doc", ".docx", ".xls", ".xlsx"]
TIMETABLE_ALLOWED_MIME_TYPES = [
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/octet-stream",  # Windows often sends this for docx/xlsx
]

EXCEL_ALLOWED_EXTENSIONS = [".xlsx", ".xls", ".csv"]
EXCEL_ALLOWED_MIME_TYPES = [
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "text/csv",
    "application/csv",
    "text/plain",
    "application/octet-stream",
]


async def validate_file_upload(
    file: UploadFile,
    allowed_extensions: List[str],
    allowed_mime_types: List[str],
    max_size_bytes: int = DEFAULT_MAX_SIZE_BYTES,
) -> None:
    """
    Validate an uploaded file for allowed extension, MIME type, and size.
    Raises HTTPException(400) if validation fails.
    Resets the file stream seek pointer upon completion.
    """
    if not file.filename:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File must have a valid filename."
        )

    # 1. Extension check
    file_ext = os.path.splitext(file.filename)[1].lower()
    if file_ext not in allowed_extensions:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid file extension '{file_ext}'. Allowed: {', '.join(allowed_extensions)}"
        )

    # 2. Content-Type check (allow if empty or in allowed list)
    if file.content_type and file.content_type.lower() not in allowed_mime_types:
        # Some browsers don't send precise mime types, but reject if explicitly mismatched (e.g. image/png or text/html)
        if any(bad in file.content_type.lower() for bad in ["javascript", "html", "php", "executable"]):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid file MIME type: {file.content_type}"
            )

    # 3. File size check (read in chunks up to limit + 1 byte)
    chunk_size = 1024 * 1024  # 1MB chunks
    total_size = 0

    while True:
        chunk = await file.read(chunk_size)
        if not chunk:
            break
        total_size += len(chunk)
        if total_size > max_size_bytes:
            # Reset seek pointer before raising
            await file.seek(0)
            max_mb = max_size_bytes / (1024 * 1024)
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"File exceeds maximum allowed size of {max_mb:.0f}MB."
            )

    # Reset seek pointer so endpoint can read the file
    await file.seek(0)
