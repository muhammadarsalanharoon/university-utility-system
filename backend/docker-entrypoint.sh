#!/bin/sh
set -e

echo "Starting University Utility System Backend..."

# If PostgreSQL is configured, wait for it to become ready
if echo "$DATABASE_URL" | grep -q "postgres"; then
    echo "Waiting for PostgreSQL database to be ready..."
    python -c '
import os, time, sys
from urllib.parse import urlparse
import psycopg2

db_url = os.environ.get("DATABASE_URL", "")
result = urlparse(db_url)
username = result.username
password = result.password
database = result.path[1:]
hostname = result.hostname
port = result.port or 5432

retries = 30
while retries > 0:
    try:
        conn = psycopg2.connect(
            dbname=database,
            user=username,
            password=password,
            host=hostname,
            port=port
        )
        conn.close()
        print("PostgreSQL is ready!")
        sys.exit(0)
    except Exception:
        retries -= 1
        time.sleep(1)
print("Timeout waiting for PostgreSQL database.")
sys.exit(1)
'
fi

# Run database migrations
echo "Running database migrations with Alembic..."
alembic upgrade head

# Seed database with initial demo data (idempotent)
echo "Checking and seeding initial demo data..."
python -m app.seed

echo "Starting application server..."
exec "$@"
