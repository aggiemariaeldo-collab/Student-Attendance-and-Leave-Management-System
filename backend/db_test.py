import pymysql
import os
from dotenv import load_dotenv

load_dotenv()

host = os.getenv("DB_HOST", "localhost")
user = os.getenv("DB_USER", "root")
password = os.getenv("DB_PASSWORD", "")
db_name = os.getenv("DB_NAME", "attendance_db")

print(f"Attempting to connect to {host} as {user}...")

try:
    connection = pymysql.connect(
        host=host,
        user=user,
        password=password
    )
    print("Successfully connected to MySQL server!")
    
    try:
        with connection.cursor() as cursor:
            cursor.execute(f"CREATE DATABASE IF NOT EXISTS {db_name}")
            print(f"Database '{db_name}' checked/created.")
    finally:
        connection.close()
        
except Exception as e:
    print(f"Connection failed: {e}")
