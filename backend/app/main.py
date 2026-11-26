"""FastAPI Main Application"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.database import Base, engine
from app.api import auth, users, attendance, equipment, resources, academic, audit, notifications, system_settings, reports
from app.services.scheduler import start_scheduler, shutdown_scheduler

# Create database tables and seed default super-admin if needed
def init_db():
    try:
        from app.db_migration import run_security_migrations
        run_security_migrations()
    except Exception as e:
        print(f"Migration notice: {e}")
        Base.metadata.create_all(bind=engine)
    try:
        from app.database import SessionLocal
        from app.models.user import User, UserRole
        from app.core.security import get_password_hash
        db = SessionLocal()
        admin_email = "admin@uoswabi.edu.pk"
        existing = db.query(User).filter(User.email == admin_email).first()
        if not existing:
            admin = User(
                email=admin_email,
                name="System Admin",
                password_hash=get_password_hash("admin123"),
                role=UserRole.SUPER_ADMIN
            )
            db.add(admin)
            db.commit()
            print(f"Default admin initialized: {admin_email} / admin123")
        db.close()
    except Exception as err:
        print(f"init_db notice: {err}")

init_db()

# Initialize FastAPI app
app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="University Utility System - Smart Campus Platform",
    docs_url="/docs",
    redoc_url="/redoc"
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins_list,
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:[0-9]+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(auth.router, prefix="/api/v1")
app.include_router(users.router, prefix="/api/v1")
app.include_router(attendance.router, prefix="/api/v1")
app.include_router(equipment.router, prefix="/api/v1")
app.include_router(resources.router, prefix="/api/v1")
app.include_router(academic.router, prefix="/api/v1")
app.include_router(audit.router, prefix="/api/v1")
app.include_router(notifications.router, prefix="/api/v1")
app.include_router(system_settings.router, prefix="/api/v1")
app.include_router(reports.router, prefix="/api/v1")


@app.on_event("startup")
async def on_startup():
    """Start background scheduler on app startup"""
    try:
        start_scheduler()
    except Exception as e:
        print(f"Notice: Failed to start background scheduler: {e}")


@app.on_event("shutdown")
async def on_shutdown():
    """Shut down background scheduler gracefully"""
    try:
        shutdown_scheduler()
    except Exception as e:
        print(f"Notice during scheduler shutdown: {e}")


@app.get("/")
async def root():
    """Root endpoint"""
    return {
        "message": "Welcome to University Utility System API",
        "version": settings.APP_VERSION,
        "docs": "/docs"
    }


@app.get("/health")
async def health_check():
    """Health check endpoint"""
    return {"status": "healthy"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=settings.DEBUG)
