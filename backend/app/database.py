"""Database connection and session management"""

import logging
from sqlalchemy import create_engine, text
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker, Session
from typing import Generator

from app.config import settings

logger = logging.getLogger(__name__)

db_url = settings.DATABASE_URL
connect_args = {}

if db_url.startswith("postgresql"):
    try:
        # Fast pre-flight check to verify PostgreSQL is running and accepting connections
        check_engine = create_engine(db_url, connect_args={"connect_timeout": 1})
        with check_engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        check_engine.dispose()
    except Exception as e:
        logger.warning(f"PostgreSQL connection to {db_url} failed: {e}. Falling back to SQLite.")
        db_url = "sqlite:///./university_system.db"
        connect_args = {"check_same_thread": False}
elif db_url.startswith("sqlite"):
    connect_args = {"check_same_thread": False}

# Create SQLAlchemy engine
engine = create_engine(
    db_url,
    connect_args=connect_args,
    pool_pre_ping=True if not db_url.startswith("sqlite") else False,
    echo=settings.DEBUG
)

# Create SessionLocal class
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# Base class for models
Base = declarative_base()


def get_db() -> Generator[Session, None, None]:
    """
    Dependency function to get database session.
    Yields a database session and ensures it's closed after use.
    """
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
