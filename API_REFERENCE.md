# API Endpoints Reference

## Base URL
```
http://localhost:8000/api/v1
```

## Authentication

### Register
```http
POST /auth/register
Content-Type: application/json

{
  "name": "John Doe",
  "email": "john@uoswabi.edu.pk",
  "password": "password123",
  "student_id": "CS2021001",
  "role": "student"
}
```

### Login
```http
POST /auth/login
Content-Type: application/json

{
  "email": "john@uoswabi.edu.pk",
  "password": "password123"
}

Response:
{
  "access_token": "eyJ0eXAiOiJKV1QiLCJhbGc...",
  "refresh_token": "eyJ0eXAiOiJKV1QiLCJhbGc...",
  "token_type": "bearer"
}
```

## Attendance

### Create Session (Lecturer)
```http
POST /attendance/sessions
Authorization: Bearer {access_token}
Content-Type: application/json

{
  "subject_id": 1,
  "type": "lecture",
  "date": "2025-02-18T10:00:00",
  "start_time": "2025-02-18T10:00:00",
  "end_time": "2025-02-18T11:00:00",
  "room": "Room 301",
  "geo_lat": 24.8607,
  "geo_lng": 67.0011
}
```

### Mark Attendance (QR)
```http
POST /attendance/mark-qr
Authorization: Bearer {access_token}
Content-Type: application/json

{
  "qr_token": "abc123xyz...",
  "student_lat": 24.8607,
  "student_lng": 67.0011
}
```

### Mark Attendance (Face)
```http
POST /attendance/mark-face?session_id=1
Authorization: Bearer {access_token}
Content-Type: multipart/form-data

face_image: [binary file]
```

### Get Attendance Summary
```http
GET /attendance/student/{student_id}/summary?subject_id=1
Authorization: Bearer {access_token}

Response:
{
  "total_sessions": 20,
  "attended": 17,
  "absent": 2,
  "late": 1,
  "percentage": 85.0
}
```

## Equipment

### List Equipment
```http
GET /equipment/?category=electronics&available_only=true
Authorization: Bearer {access_token}
```

### Create Booking
```http
POST /equipment/1/book
Authorization: Bearer {access_token}
Content-Type: application/json

{
  "start_time": "2025-02-20T14:00:00",
  "end_time": "2025-02-20T16:00:00",
  "purpose": "Final year project work"
}
```

### Approve Booking (Admin)
```http
PATCH /equipment/bookings/1/approve
Authorization: Bearer {access_token}
Content-Type: application/json

{
  "status": "approved"
}
```

## Resources (Library)

### Search Books
```http
GET /resources/?search=clean+code&available_only=true
Authorization: Bearer {access_token}
```

### Issue Book (Librarian)
```http
POST /resources/1/issue
Authorization: Bearer {access_token}
Content-Type: application/json

{
  "student_id": 5,
  "due_date": "2025-03-18T00:00:00"
}
```

### Return Book
```http
POST /resources/loans/1/return
Authorization: Bearer {access_token}
Content-Type: application/json

{
  "notes": "Book in good condition"
}
```

### Get Overdue Loans
```http
GET /resources/loans/overdue
Authorization: Bearer {access_token}
```

## User Management

### Get Current User
```http
GET /users/me
Authorization: Bearer {access_token}
```

### Update Profile
```http
PUT /users/me
Authorization: Bearer {access_token}
Content-Type: application/json

{
  "name": "John Updated",
  "phone": "+92-300-1234567"
}
```

## Error Responses

### 401 Unauthorized
```json
{
  "detail": "Could not validate credentials"
}
```

### 403 Forbidden
```json
{
  "detail": "Insufficient permissions. Required: manage_equipment"
}
```

### 404 Not Found
```json
{
  "detail": "Resource not found"
}
```

### 400 Bad Request
```json
{
  "detail": "QR code has expired"
}
```

## Rate Limiting

- Login attempts: 5 per minute per IP
- API calls: 100 per minute per user

## Pagination

For list endpoints:
```http
GET /equipment/?skip=0&limit=20
```

- `skip`: Number of records to skip (default: 0)
- `limit`: Maximum records to return (default: 100, max: 100)
