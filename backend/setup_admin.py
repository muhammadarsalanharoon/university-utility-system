from app.database import SessionLocal, engine, Base
import app.models # Import models to register them with Base.metadata
from app.models.user import User, UserRole
from app.core.security import get_password_hash
from sqlalchemy import text
import sys

def setup_admin():
    try:
        # 1. Create tables if they don't exist
        print("Creating tables...")
        Base.metadata.create_all(bind=engine)
        
        # 2. Verify connection
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        print("Database connection successful.")
        
        db = SessionLocal()
        
        # 2. Check if admin already exists
        admin_email = "admin@uoswabi.edu.pk"
        existing_admin = db.query(User).filter(User.email == admin_email).first()
        
        if existing_admin:
            print(f"Admin user already exists: {admin_email}")
            return

        # 3. Create admin
        admin = User(
            email=admin_email,
            name="System Admin",
            password_hash=get_password_hash("admin123"),
            role=UserRole.SUPER_ADMIN
        )
        db.add(admin)
        db.commit()
        print(f"Admin user created successfully: {admin_email}")
        
    except Exception as e:
        print(f"Error during setup: {e}")
        sys.exit(1)

if __name__ == "__main__":
    setup_admin()
