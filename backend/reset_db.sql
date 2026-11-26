-- Drop existing users table constraints if necessary
-- Note: it's better to just drop and recreate since it's a dev database
DROP TABLE IF EXISTS timetables CASCADE;
DROP TABLE IF EXISTS users CASCADE;
DROP TABLE IF EXISTS sections CASCADE;
DROP TABLE IF EXISTS batches CASCADE;

-- We will run python check_db.py to recreate the tables automatically after dropping them.
