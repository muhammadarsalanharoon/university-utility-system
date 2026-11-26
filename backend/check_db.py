import psycopg2
import sys

passwords = ["1122", "password", "password123", "admin", "admin123", "postgres", "root"]
users = ["university_system", "postgres", "admin"]
db_name = "university_system"

def check_connections():
    for user in users:
        for password in passwords:
            try:
                conn = psycopg2.connect(
                    dbname=db_name,
                    user=user,
                    password=password,
                    host="localhost"
                )
                print(f"SUCCESS: Found credentials! User: {user}, Password: {password}")
                conn.close()
                return user, password
            except psycopg2.OperationalError as e:
                if "database \"university_system\" does not exist" in str(e):
                    print(f"SUCCESS (Partial): User {user} and Password {password} work, but database {db_name} is missing.")
                    return user, password
                continue
    print("FAILED: Could not find working credentials.")
    return None, None

if __name__ == "__main__":
    check_connections()
