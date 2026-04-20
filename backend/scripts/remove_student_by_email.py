#!/usr/bin/env python3
"""Remove a student record and login by email so the email can be used again."""
import os
import pymysql

DB_NAME = os.getenv("DB_NAME", "attendance_db")
DB_USER = os.getenv("DB_USER", "root")
DB_HOST = os.getenv("DB_HOST", "localhost")
DB_PORT = int(os.getenv("DB_PORT", "3306"))
DB_PASSWORD = os.getenv("DB_PASSWORD", "")
EMAIL = "ananyaelizebetharun@gmail.com"

def main():
    conn_kwargs = dict(user=DB_USER, database=DB_NAME, charset="utf8mb4", cursorclass=pymysql.cursors.DictCursor)
    sock = "/Applications/XAMPP/xamppfiles/var/mysql/mysql.sock"
    if os.path.exists(sock):
        conn_kwargs["unix_socket"] = sock
    else:
        conn_kwargs["host"] = DB_HOST
        conn_kwargs["port"] = DB_PORT
    if DB_PASSWORD and str(DB_PASSWORD).strip():
        conn_kwargs["password"] = DB_PASSWORD
    conn = pymysql.connect(**conn_kwargs)
    cursor = conn.cursor()
    try:
        # Delete login first (user_name = email for students)
        cursor.execute("DELETE FROM tbl_login WHERE LOWER(TRIM(user_name)) = LOWER(%s)", (EMAIL.strip(),))
        logins = cursor.rowcount
        # Delete student
        cursor.execute("DELETE FROM tbl_students WHERE LOWER(TRIM(email)) = LOWER(%s)", (EMAIL.strip(),))
        students = cursor.rowcount
        conn.commit()
        print(f"Removed {logins} login(s) and {students} student(s) for {EMAIL}")
    finally:
        cursor.close()
        conn.close()

if __name__ == "__main__":
    main()
