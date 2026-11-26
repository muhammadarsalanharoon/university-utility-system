"""Database migration script for security hardening and schema upgrades"""

from sqlalchemy import inspect, text
from sqlalchemy.orm import Session
from app.database import engine, SessionLocal, Base
from app.core.security import get_password_hash


def run_security_migrations():
    """
    Safely apply schema additions and data migrations:
    1. Ensure all tables are created.
    2. Add new columns to 'users' if missing.
    3. Hash any existing plaintext passcodes with bcrypt and clear plain values.
    """
    # 1. Create tables that don't exist yet (e.g. refresh_tokens, audit_logs)
    Base.metadata.create_all(bind=engine)

    # 2. Check columns in 'users' table
    inspector = inspect(engine)
    if "users" in inspector.get_table_names():
        columns = [col["name"] for col in inspector.get_columns("users")]

        with engine.connect() as conn:
            if "passcode_hash" not in columns:
                print("Adding 'passcode_hash' column to users table...")
                conn.execute(text("ALTER TABLE users ADD COLUMN passcode_hash VARCHAR(255)"))
                conn.commit()

            if "must_change_password" not in columns:
                print("Adding 'must_change_password' column to users table...")
                conn.execute(text("ALTER TABLE users ADD COLUMN must_change_password BOOLEAN DEFAULT 0"))
                conn.commit()

            if "failed_login_attempts" not in columns:
                print("Adding 'failed_login_attempts' column to users table...")
                conn.execute(text("ALTER TABLE users ADD COLUMN failed_login_attempts INTEGER DEFAULT 0"))
                conn.commit()

            if "locked_until" not in columns:
                print("Adding 'locked_until' column to users table...")
                conn.execute(text("ALTER TABLE users ADD COLUMN locked_until DATETIME"))
                conn.commit()

    # 3. Check columns in 'sessions' table
    if "sessions" in inspector.get_table_names():
        columns = [col["name"] for col in inspector.get_columns("sessions")]
        with engine.connect() as conn:
            if "batch_id" not in columns:
                print("Adding 'batch_id' column to sessions table...")
                conn.execute(text("ALTER TABLE sessions ADD COLUMN batch_id INTEGER REFERENCES batches(id)"))
                conn.commit()
            if "section_id" not in columns:
                print("Adding 'section_id' column to sessions table...")
                conn.execute(text("ALTER TABLE sessions ADD COLUMN section_id INTEGER REFERENCES sections(id)"))
                conn.commit()

    # 4. Check columns in 'attendances' table
    if "attendances" in inspector.get_table_names():
        columns = [col["name"] for col in inspector.get_columns("attendances")]
        with engine.connect() as conn:
            if "gps_accuracy" not in columns:
                print("Adding 'gps_accuracy' column to attendances table...")
                conn.execute(text("ALTER TABLE attendances ADD COLUMN gps_accuracy FLOAT"))
                conn.commit()
            if "distance" not in columns:
                print("Adding 'distance' column to attendances table...")
                conn.execute(text("ALTER TABLE attendances ADD COLUMN distance FLOAT"))
                conn.commit()
            if "ip_address" not in columns:
                print("Adding 'ip_address' column to attendances table...")
                conn.execute(text("ALTER TABLE attendances ADD COLUMN ip_address VARCHAR(45)"))
                conn.commit()
            if "device_id" not in columns:
                print("Adding 'device_id' column to attendances table...")
                conn.execute(text("ALTER TABLE attendances ADD COLUMN device_id VARCHAR(100)"))
                conn.commit()
            if "review_reason" not in columns:
                print("Adding 'review_reason' column to attendances table...")
                conn.execute(text("ALTER TABLE attendances ADD COLUMN review_reason VARCHAR(255)"))
                conn.commit()
            if "reviewed_by" not in columns:
                print("Adding 'reviewed_by' column to attendances table...")
                conn.execute(text("ALTER TABLE attendances ADD COLUMN reviewed_by INTEGER REFERENCES users(id)"))
                conn.commit()
            if "reviewed_at" not in columns:
                print("Adding 'reviewed_at' column to attendances table...")
                conn.execute(text("ALTER TABLE attendances ADD COLUMN reviewed_at DATETIME"))
                conn.commit()
            if "manual_reason" not in columns:
                print("Adding 'manual_reason' column to attendances table...")
                conn.execute(text("ALTER TABLE attendances ADD COLUMN manual_reason VARCHAR(255)"))
                conn.commit()

    # 5. Check columns in 'notifications' table
    if "notifications" in inspector.get_table_names():
        columns = [col["name"] for col in inspector.get_columns("notifications")]
        with engine.connect() as conn:
            if "event_key" not in columns:
                print("Adding 'event_key' column to notifications table...")
                conn.execute(text("ALTER TABLE notifications ADD COLUMN event_key VARCHAR(255)"))
                conn.commit()

    # 6. Check columns in 'equipment_bookings' table
    if "equipment_bookings" in inspector.get_table_names():
        columns = [col["name"] for col in inspector.get_columns("equipment_bookings")]
        with engine.connect() as conn:
            if "status" not in columns:
                print("Adding 'status' column to equipment_bookings table...")
                conn.execute(text("ALTER TABLE equipment_bookings ADD COLUMN status VARCHAR(20) DEFAULT 'pending'"))
                conn.commit()
            if "start_time" not in columns:
                print("Adding 'start_time' column to equipment_bookings table...")
                conn.execute(text("ALTER TABLE equipment_bookings ADD COLUMN start_time DATETIME"))
                conn.commit()
            if "end_time" not in columns:
                print("Adding 'end_time' column to equipment_bookings table...")
                conn.execute(text("ALTER TABLE equipment_bookings ADD COLUMN end_time DATETIME"))
                conn.commit()

    # 7. Ensure default system settings exist
    db_init: Session = SessionLocal()
    try:
        from app.models.system_setting import SystemSetting
        thresh_setting = db_init.query(SystemSetting).filter(SystemSetting.key == "attendance_threshold").first()
        if not thresh_setting:
            print("Initializing default attendance threshold (75%)...")
            thresh_setting = SystemSetting(
                key="attendance_threshold",
                value="75",
                description="Minimum required attendance percentage for alert trigger"
            )
            db_init.add(thresh_setting)
            db_init.commit()
    except Exception as e:
        print(f"Notice during system settings initialization: {e}")
        db_init.rollback()
    finally:
        db_init.close()

    # 7. Data migration: Hash any existing plaintext passcodes
    db: Session = SessionLocal()
    try:
        from app.models.user import User
        # Find users with plaintext passcodes that haven't been hashed yet
        unhashed_users = db.query(User).filter(
            User.passcode != None,  # noqa: E711
            User.passcode != "",
            (User.passcode_hash == None) | (User.passcode_hash == "")  # noqa: E711
        ).all()

        if unhashed_users:
            print(f"Migrating and hashing passcodes for {len(unhashed_users)} users...")
            for u in unhashed_users:
                # If passcode is already a bcrypt hash (starts with $2b$ or $2a$), copy it
                if str(u.passcode).startswith(("$2b$", "$2a$")):
                    u.passcode_hash = str(u.passcode)
                else:
                    u.passcode_hash = get_password_hash(str(u.passcode))
                # Clear plain passcode for security
                u.passcode = None

            db.commit()
            print("Passcode hashing migration complete!")
    except Exception as e:
        print(f"Error during passcode migration: {e}")
        db.rollback()
    finally:
        db.close()


if __name__ == "__main__":
    run_security_migrations()
