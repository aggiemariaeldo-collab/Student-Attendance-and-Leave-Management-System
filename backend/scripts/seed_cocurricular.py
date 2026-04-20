#!/usr/bin/env python3
"""
Seed script to create sample co-curricular leave records for testing.
Usage:
  python3 backend/scripts/seed_cocurricular.py [student_id]
If student_id is not provided, the script will pick the first student in tbl_students.
"""
import os
import sys
from datetime import datetime, timedelta
import pymysql

# DB config (match backend/app.py defaults)
DB_HOST = os.getenv("DB_HOST", "localhost")
DB_PORT = int(os.getenv("DB_PORT", "3306"))
DB_USER = os.getenv("DB_USER", "root")
DB_PASSWORD = ""  # default in XAMPP setup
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

def ensure_uploads_folder():
    uploads = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'uploads', 'certificates')
    os.makedirs(uploads, exist_ok=True)
    return os.path.abspath(uploads)

def create_sample_certificate(folder):
    filename = f"sample_certificate_{datetime.now().strftime('%Y%m%d%H%M%S')}.txt"
    path = os.path.join(folder, filename)
    with open(path, 'w') as f:
        f.write("Sample certificate file for testing.\nGenerated: %s\n" % datetime.now().isoformat())
    return filename

def main():
    student_id_arg = None
    if len(sys.argv) > 1:
        student_id_arg = sys.argv[1]
    uploads_folder = ensure_uploads_folder()
    cert_filename = create_sample_certificate(uploads_folder)

    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        if student_id_arg:
            try:
                student_id = int(student_id_arg)
            except ValueError:
                print("Invalid student_id argument")
                return
            # verify student exists
            cursor.execute("SELECT student_id FROM tbl_students WHERE student_id = %s LIMIT 1", (student_id,))
            s = cursor.fetchone()
            if not s:
                print("Student id not found:", student_id)
                return
        else:
            cursor.execute("SELECT student_id FROM tbl_students LIMIT 1")
            r = cursor.fetchone()
            if not r:
                print("No students found in tbl_students. Please create a student first.")
                return
            student_id = r['student_id']

        start = datetime.today().date() + timedelta(days=1)
        end = start + timedelta(days=1)
        days = (end - start).days + 1
        cursor.execute("""
            INSERT INTO tbl_cocurricular_leave
                (student_id, event_name, start_date, end_date, days, reason, certificate_path, status)
            VALUES (%s,%s,%s,%s,%s,%s,%s,'pending')
        """, (student_id, "Test Event", start, end, days, "Testing seed entry", cert_filename))
        conn.commit()
        new_id = cursor.lastrowid
        print("Inserted sample co-curricular leave id:", new_id)
        print("Certificate file placed at:", os.path.join(uploads_folder, cert_filename))
    finally:
        cursor.close()
        conn.close()

if __name__ == "__main__":
    main()


