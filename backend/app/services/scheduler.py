"""APScheduler Service for Daily Periodic Background Tasks"""

from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.interval import IntervalTrigger
from datetime import datetime
import logging

from app.database import SessionLocal
from app.services.notification_service import run_daily_checks

logger = logging.getLogger(__name__)

scheduler = BackgroundScheduler()


def execute_daily_job():
    """Job function executed on schedule"""
    logger.info("Executing scheduled daily attendance and library due-date checks...")
    db = SessionLocal()
    try:
        result = run_daily_checks(db)
        logger.info(f"Daily notification check completed: {result}")
    except Exception as e:
        logger.error(f"Error during daily notification check: {e}")
    finally:
        db.close()


def start_scheduler():
    """Start background scheduler if not already running"""
    if not scheduler.running:
        # Run daily job once every 24 hours
        scheduler.add_job(
            execute_daily_job,
            trigger=IntervalTrigger(hours=24),
            id="daily_attendance_and_library_check",
            name="Daily Attendance & Library Check",
            replace_existing=True,
            next_run_time=datetime.now() # Run first check on startup
        )
        scheduler.start()
        logger.info("Background scheduler started successfully.")


def shutdown_scheduler():
    """Shutdown background scheduler gracefully"""
    if scheduler.running:
        scheduler.shutdown(wait=False)
        logger.info("Background scheduler shut down.")
