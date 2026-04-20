#!/usr/bin/env python3
"""
Lock attendance sessions weekly. Intended to be run as a cron job every Friday at 23:59.
This will set is_locked=1 and locked_at=NOW() for sessions up to the given date.
"""
import os
import sys
from datetime import date, datetime
import pymysql

DB_HOST = os.getenv("DB_HOST", "localhost")
DB_PORT = int(os.getenv("DB_PORT", "3306"))
DB_USER = os.getenv("DB_USER", "root")
DB_PASSWORD = ""  # adjust if needed
DB_NAME = os.getenv("DB_NAME", "attendance_db")

def get_db_connection():
    conn_kwargs = dict(
        user=DB_USER,
        database=DB_NAME,
        charset='utf8mb4',
        cursorclass=pymysql.cursors.DictCursor
    )
    xampp_socket_path = '/Applications/XAMPP/xamppfiles/var/mysql/mysql.sock'
    if os.path.exists(xampp_socket_path):
        conn_kwargs["unix_socket"] = xampp_socket_path
    else:
        conn_kwargs["host"] = DB_HOST
        conn_kwargs["port"] = DB_PORT
    if DB_PASSWORD and DB_PASSWORD.strip():
        conn_kwargs["password"] = DB_PASSWORD
    return pymysql.connect(**conn_kwargs)

def main():
    # Lock sessions up to today (use logic to lock weekly; cron runs on Friday 23:59)
    today = date.today()
    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        cursor.execute("UPDATE tbl_attendance_sessions SET is_locked=1, locked_at=NOW() WHERE session_date <= %s AND is_locked = 0", (today,))
        affected = cursor.rowcount
        conn.commit()
        print(f"Locked {affected} attendance sessions up to {today}")
    except Exception as e:
        print("Error locking sessions:", e)
    finally:
        cursor.close()
        conn.close()

if __name__ == '__main__':
    main()


