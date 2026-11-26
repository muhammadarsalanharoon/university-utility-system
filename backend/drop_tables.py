from app.database import engine
from sqlalchemy import text

print("Dropping all tables...")
with engine.connect() as conn:
    conn.execute(text("DROP SCHEMA public CASCADE;"))
    conn.execute(text("CREATE SCHEMA public;"))
    conn.commit()

print("All tables dropped via schema reset. The FastAPI app reload should recreate them.")
