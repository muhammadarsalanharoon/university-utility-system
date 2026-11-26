# University Utility System - Smart Campus Platform
## The University of Swabi (UoS)

[![CI/CD Pipeline](https://github.com/uoswabi/university-utility-system/actions/workflows/ci.yml/badge.svg)](https://github.com/uoswabi/university-utility-system/actions/workflows/ci.yml)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.110.0-009688?logo=fastapi)](https://fastapi.tiangolo.com)
[![React 18](https://img.shields.io/badge/React-18.2.0-61DAFB?logo=react)](https://react.dev)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15-336791?logo=postgresql)](https://www.postgresql.org)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker)](https://www.docker.com)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

A modern, production-ready, full-stack smart campus web platform designed for universities to automate attendance with anti-cheat telemetry, lab equipment reservations, library circulation, academic timetables, and automated alerts.

---

## 🏛️ System Architecture

```mermaid
flowchart TD
    subgraph Client["Frontend Client (React 18 + Vite PWA)"]
        UI["Web Portal & PWA\n(Tailwind CSS, Framer Motion)"]
        SW["Service Worker & Precache\n(vite-plugin-pwa)"]
        Scanner["Full-Screen Camera Scanner\n(html5-qrcode & Geofencing)"]
        Calendar["FullCalendar & Recharts\n(Mobile List / Week Views)"]
    end

    subgraph Proxy["Reverse Proxy (Nginx)"]
        NGINX["Nginx Server (Port 3000)\nStatic Assets + API Reverse Proxy"]
    end

    subgraph Backend["Backend Application (FastAPI)"]
        API["FastAPI REST API (Port 8000)\nIndexed Filters & Pagination (skip/limit)"]
        Auth["JWT Auth & Token Rotation\n(Bcrypt / Secrets)"]
        QR_Engine["Signed QR Token Engine\n(HMAC Nonce, 30s TTL)"]
        Reports["Report Export Engine\n(openpyxl XLSX, ReportLab PDF)"]
        Scheduler["APScheduler Background Worker\n(Daily Due & Attendance Checks)"]
        Audit["Audit Logging Engine"]
    end

    subgraph Storage["Data & Cache Tier"]
        DB[(PostgreSQL / SQLite\nAlembic Migrated & Indexed)]
        Cache[(Redis Cache\n& Celery Broker)]
        Uploads["Persistent Volumes\n(/app/uploads)"]
    end

    Client -->|HTTP / SPA Routes| NGINX
    NGINX -->|Reverse Proxy /api/v1| API
    NGINX -->|Media Proxy /uploads| Uploads
    API --> Auth
    API --> QR_Engine
    API --> Reports
    API --> Audit
    API --> DB
    API --> Cache
    Scheduler -->|Automated Scans & Alerts| DB
    API --> Uploads
```

---

## 🌟 Key Capabilities & Features

### 1. Hardened Security & Authentication
- **Secrets-Based Passcodes**: Generated using Python's cryptographically secure `secrets` module.
- **Irreversible Passcode Hashing**: Stored strictly as salted `bcrypt` hashes. Passcodes are visible only once upon generation for ID card printing.
- **Account Lockout & Rate Limiting**: Automatic 15-minute account lockout after 5 consecutive failed attempts. Generic error responses prevent username harvesting.
- **Refresh Token Rotation**: Refresh tokens are rotated on every use and immediately invalidated on logout.
- **Comprehensive Audit Logs**: Every login, user creation/deletion, passcode reset, attendance review, and setting change is immutably logged with user email, timestamp, IP address, and metadata.

### 2. Anti-Cheat QR Attendance & Telemetry
- **Dynamic Signed QR Tokens**: Lecturer's screen renders cryptographically signed tokens containing session ID, timestamp, and a random cryptographic nonce with a 30-second lifespan (auto-refreshed every 20 seconds).
- **Session Identity Enforcement**: The server marks attendance solely for the authenticated student token; browser student ID spoofing is rejected.
- **Geofence & GPS Accuracy Validation**: Computes student distance from the classroom coordinates. Scans with poor accuracy (>50m) or outside classroom radius are flagged for review.
- **Device Collision Detection**: Detects multiple students scanning from the identical device ID or proxy IP during the same session and flags them as `needs_review`.
- **Lecturer Review & Manual Overrides**: Lecturers can approve/reject flagged scans with a mandatory reason recorded in the audit log.

### 3. In-App Notifications & Automated Alerts
- **Real-Time Top Bar Bell Icon**: Live unread badge count next to the theme toggle, automatically polled every 60 seconds.
- **Interactive Notification Center**: Dropdown menu displaying relative timestamps ("Just now", "5m ago"), type-specific colored icons, single-click mark-as-read, and "Mark all as read".
- **Daily Automated Scheduled Job**: APScheduler checks student attendance records daily. If attendance in any subject drops below the admin threshold (default: 75%), in-app notifications are dispatched to both student and lecturer.
- **Library Book Reminders**: Automatically notifies students and librarians when loans are due within 2 days or overdue.
- **Idempotent De-duplication**: Unique `event_key` hashing guarantees no duplicate alert is ever created for the same event on any day.
- **Admin Threshold Settings**: Super Admins and HODs can adjust the system attendance alert percentage (1-100%) dynamically from the Settings page and manually trigger daily checks on demand.

### 4. Lab Equipment & Library Circulation
- **Equipment Catalog**: Real-time availability tracking, specifications, condition tracking, and conflict-free reservation time slots.
- **Two-Step Approval**: Student requests bookings; Lab Technicians and Admins review and approve/reject with instant notification feedback.
- **Digital Library**: Searchable book catalog by title, author, and ISBN.
- **Circulation & Fines**: Issue and return tracking with automatic overdue fine calculation (Rs. 5/day).

---

## 👥 Role & Permissions Matrix

| Feature / Resource | Super Admin | HOD | Lecturer | Student | Lab Technician | Librarian |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **System Dashboard** | Full | Dept | Classes | Personal | Lab | Library |
| **User Management & Creation** | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Passcode Reset & ID Cards** | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Academic Departments & Batches** | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| **Timetable Document Upload** | ✅ | ✅ | ❌ | View Only | ❌ | ❌ |
| **Create Attendance Session** | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| **Present Signed Session QR** | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| **Scan QR Attendance** | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ |
| **Review & Approve Flagged Scans** | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| **Equipment Inventory Management** | ✅ | ❌ | ❌ | ❌ | ✅ | ❌ |
| **Approve / Reject Bookings** | ✅ | ✅ | ❌ | ❌ | ✅ | ❌ |
| **Book Equipment** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| **Library Catalog Management** | ✅ | ❌ | ❌ | ❌ | ❌ | ✅ |
| **Issue & Return Books** | ✅ | ❌ | ❌ | ❌ | ❌ | ✅ |
| **Borrow Books (Student View)** | ❌ | ❌ | ❌ | ✅ | ❌ | ❌ |
| **Security Audit Logs** | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| **Attendance Threshold Settings** | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |

---

## ⚡ Quick Start: One-Command Docker Deployment (Recommended)

One command spins up PostgreSQL, Redis, FastAPI Backend, and the React Nginx Frontend, runs all database migrations, and seeds initial demo data:

```bash
# 1. Clone the repository
git clone https://github.com/uoswabi/university-utility-system.git
cd university-utility-system

# 2. Configure environment variables (or use defaults)
cp .env.example .env

# 3. Start all containers with Docker Compose
docker compose up --build -d
```

### Access URLs
- **Web Application Portal**: [http://localhost:3000](http://localhost:3000)
- **FastAPI Interactive Swagger Docs**: [http://localhost:8000/docs](http://localhost:8000/docs)
- **FastAPI ReDoc Reference**: [http://localhost:8000/redoc](http://localhost:8000/redoc)

---

## 💻 Manual Local Development Setup

If you wish to run the backend and frontend locally outside Docker:

### 1. Prerequisites
- Python 3.11+ or 3.12
- Node.js 18+ or 20+
- SQLite (default) or local PostgreSQL instance

### 2. Backend Setup
```bash
cd backend

# Create and activate virtual environment
python -m venv venv
# On Windows:
.\venv\Scripts\activate
# On Linux/macOS:
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Copy environment variables
cp .env.example .env

# Apply database migrations
alembic upgrade head

# Seed initial demo data (1 admin, 2 lecturers, 20 students, equipment, books)
python -m app.seed

# Start FastAPI development server
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

### 3. Frontend Setup
```bash
cd frontend

# Install Node dependencies
npm install

# Start Vite development server
npm run dev
```
The frontend is accessible at [http://localhost:5173](http://localhost:5173) (or [http://localhost:3000](http://localhost:3000)).

---

## 🔑 Pre-Seeded Demo Credentials

All accounts are pre-seeded and ready to use immediately:

| Role | Email | Password | Student ID / Passcode |
| :--- | :--- | :--- | :--- |
| **Super Admin** | `admin@uoswabi.edu.pk` | `admin123` | N/A |
| **Lecturer 1** | `tariq.khan@uoswabi.edu.pk` | `lecturer123` | N/A |
| **Lecturer 2** | `bilal.ahmed@uoswabi.edu.pk` | `lecturer123` | N/A |
| **Lab Technician** | `labtech@uoswabi.edu.pk` | `tech123` | N/A |
| **Librarian** | `librarian@uoswabi.edu.pk` | `library123` | N/A |
| **Student 001** | `cs.2023.001@uoswabi.edu.pk` | `Student@123` | Roll No: `CS-2023-001` (Passcode: `100001`) |
| **Student 002** | `cs.2023.002@uoswabi.edu.pk` | `Student@123` | Roll No: `CS-2023-002` (Passcode: `100002`) |
| *Students 003–020* | `cs.2023.003@uoswabi.edu.pk` ... | `Student@123` | Roll No: `CS-2023-003` through `020` |

---

## 🧪 Automated Testing Suite

The project includes **45 automated pytest integration and unit tests** covering all security, attendance, reporting, and business workflows (100% pass rate).

### Run All Pytests
```bash
cd backend
pytest -v
```

### Test Breakdown (45 Tests)
- `tests/test_role_permissions.py` (10 tests): Verifies RBAC restrictions ensuring students cannot list users, delete users, access audit logs, modify academic departments, create equipment, approve equipment bookings, or alter attendance thresholds.
- `tests/test_equipment_lifecycle.py` (3 tests): Tests equipment inventory, reservation, overlapping booking rejection, approval/rejection workflows, and bookings pagination.
- `tests/test_library_lifecycle.py` (2 tests): Tests book issuance, stock decrement, stock depletion prevention, student borrowing history, returns, and late fine assessment.
- `tests/test_report_exports.py` (9 tests): Tests course attendance reports, HOD summary reports, student/lecturer visibility scoping, and streamed Excel (`.xlsx`) and PDF (`.pdf`) generation.
- `tests/test_notifications.py` (6 tests): Tests notification endpoints, low-attendance alerts, timetable notifications, and attendance threshold settings.
- `tests/test_attendance_security.py` (8 tests): Tests signed QR token verification, 30-second token expiration, geofence radius check, GPS accuracy validation, device proxy collision detection, and lecturer review.
- `tests/test_security.py` (7 tests): Tests account lockout after 5 failed attempts, generic error messages, passcode bcrypt hashing, and refresh token rotation on every use.

---

## ⚡ Database Optimization: Indexes & Pagination

All common filter keys and relationships are indexed in the schema and backed by Alembic migrations:
- **`student_id`**: Indexed on `attendances`, `resource_loans`, `enrollments`, and `users`.
- **`session_id`**: Indexed on `attendances` and `sessions`.
- **`date`**: Indexed on `sessions.date`, `attendances.marked_at`, `resource_loans.issued_at`, and `resource_loans.due_date`.
- **`status`**: Indexed on `attendances.status`, `equipment_bookings.status`, and `resource_loans.returned_at`.

Every list endpoint implements query-level pagination (`skip: int = 0, limit: int = 100`) to guarantee high-performance responses:
- `GET /api/v1/users/` (users list with role/batch filters)
- `GET /api/v1/equipment/` (equipment catalog)
- `GET /api/v1/equipment/bookings/` (equipment reservations)
- `GET /api/v1/resources/` (library book catalog)
- `GET /api/v1/resources/loans/overdue` (overdue book circulation)
- `GET /api/v1/resources/loans/student/{id}` (student borrowing records)
- `GET /api/v1/attendance/sessions` (session schedules)
- `GET /api/v1/attendance/sessions/{id}/attendances` (session attendance list)
- `GET /api/v1/attendance/sessions/{id}/needs-review` (flagged attendance queue)
- `GET /api/v1/audit-logs` (security audit logs)
- `GET /api/v1/notifications` (in-app notifications)
- `GET /api/v1/academic/departments`, `batches`, `sections`, `subjects`, `my-timetable`

---

## 📸 Screenshots & UI Walkthrough

| Interface | Description |
| :--- | :--- |
| **Executive Admin Dashboard** | High-level metrics: student count, active sessions, equipment reservations, attendance percentage line charts, and department donut breakdowns. |
| **Anti-Cheat QR Presenter** | Dynamic QR code screen with live 20-second countdown timer, room geofence indicators, and real-time scanned attendee counters. |
| **Student Attendance Scanner** | Mobile-first GPS-verified QR scanner with full-screen camera mode, animated sweep reticle, and instant verification feedback. |
| **Lecturer Review Portal** | Dedicated queue showing scans flagged for poor GPS accuracy or device proxy collisions with Approve / Reject actions and audit logging. |
| **Top Bar Bell Notifications** | Interactive notification dropdown displaying real-time alert badges, relative timestamps, type icons, and one-click mark-all-read. |
| **Attendance & System Settings** | Interactive threshold slider (1–100%) and "Run Daily Checks Now" trigger button for campus administrators. |
| **Equipment Booking Catalog** | Filterable catalog with condition indicators, reservation calendar, and status pills (Pending, Approved, Rejected). |
| **Library Management & Barcode Scan** | Complete catalog view, barcode scanner modal, issue/return forms with automatic fine calculation, and overdue tracking. |
| **Mobile Drawer & PWA Support** | Responsive off-canvas slide-out drawer on `< lg` viewports with backdrop blur, PWA install prompt, and 44px minimum tap targets. |

---

## 📄 License & Attribution

Developed for **The University of Swabi (UoS)** under the MIT License.
