# University Utility System - Setup Guide

## Installation Steps

### 1. Backend Setup

```bash
cd backend

# Create and activate virtual environment
python -m venv venv

# Windows
venv\Scripts\activate

# Linux/Mac
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Setup environment
copy .env.example .env
# Edit .env file with your database credentials

# Create database (PostgreSQL must be installed)
createdb university_system

# Run migrations
alembic upgrade head

# Start server
uvicorn app.main:app --reload
```

### 2. Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Start development server
npm run dev
```

### 3. Docker Setup (Alternative)

```bash
# From project root
docker-compose up -d

# View logs
docker-compose logs -f

# Stop services
docker-compose down
```

## Database Setup

### PostgreSQL Installation (Windows)

1. Download PostgreSQL from https://www.postgresql.org/download/
2. Install and set password for postgres user
3. Create database:
```sql
CREATE DATABASE university_system;
CREATE USER admin WITH PASSWORD 'password';
GRANT ALL PRIVILEGES ON DATABASE university_system TO admin;
```

### Redis Installation (Windows)

1. Download Redis from https://github.com/microsoftarchive/redis/releases
2. Install and start Redis service
3. Verify: `redis-cli ping` (should return PONG)

## Creating First Admin User

```bash
# Using Python shell
python

>>> from app.database import SessionLocal
>>> from app.models.user import User, UserRole
>>> from app.core.security import get_password_hash
>>> 
>>> db = SessionLocal()
>>> admin = User(
...     email="admin@uoswabi.edu.pk",
...     name="System Admin",
...     password_hash=get_password_hash("admin123"),
...     role=UserRole.SUPER_ADMIN
... )
>>> db.add(admin)
>>> db.commit()
>>> exit()
```

## Troubleshooting

### Face Recognition Installation Issues

If face_recognition fails to install:

```bash
# Install CMake first
pip install cmake

# Install dlib
pip install dlib

# Then install face_recognition
pip install face-recognition
```

### Database Connection Error

- Verify PostgreSQL is running
- Check DATABASE_URL in .env file
- Ensure database exists

### Frontend API Connection Error

- Verify backend is running on port 8000
- Check VITE_API_URL in frontend/.env
- Check CORS settings in backend

## Next Steps

1. Access frontend: http://localhost:3000
2. Register a new account
3. Login and explore features
4. Check API docs: http://localhost:8000/docs

## Development Workflow

1. Make changes to code
2. Backend auto-reloads (FastAPI --reload)
3. Frontend auto-reloads (Vite HMR)
4. Test changes in browser
5. Commit to Git

## Production Deployment

See README.md for deployment instructions to:
- Render
- Railway
- AWS EC2
- Digital Ocean
5432