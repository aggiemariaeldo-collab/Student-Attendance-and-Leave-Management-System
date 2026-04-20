#!/usr/bin/env python3
"""
Seed sample courses and timetable entries for Monday-Friday across departments.
Usage:
  python3 backend/scripts/seed_sample_courses_timetable.py

This script is safe to run multiple times (it checks for existing course codes and timetable entries).
"""
import os
import sys
from datetime import date
import pymysql

DB_HOST = os.getenv("DB_HOST", "localhost")
DB_PORT = int(os.getenv("DB_PORT", "3306"))
DB_USER = os.getenv("DB_USER", "root")
DB_PASSWORD = ""  # adjust if necessary
DB_NAME = os.getenv("DB_NAME", "attendance_db")

def get_db_connection():
    conn_kwargs = dict(
        user=DB_USER,
        database=DB_NAME,
        charset='utf8mb4',
        cursorclass=pymysql.cursors.DictCursor
    )
    socket_path = '/Applications/XAMPP/xamppfiles/var/mysql/mysql.sock'
    if os.path.exists(socket_path):
        conn_kwargs['unix_socket'] = socket_path
    else:
        conn_kwargs['host'] = DB_HOST
        conn_kwargs['port'] = DB_PORT
    if DB_PASSWORD and DB_PASSWORD.strip():
        conn_kwargs['password'] = DB_PASSWORD
    return pymysql.connect(**conn_kwargs)

def ensure_department(cursor, name, code):
    cursor.execute("SELECT department_id FROM tbl_departments WHERE department_code = %s LIMIT 1", (code,))
    r = cursor.fetchone()
    if r:
        return r['department_id']
    cursor.execute("INSERT INTO tbl_departments (department_name, department_code, contact_email, contact_phone, status) VALUES (%s,%s,%s,%s,%s)", (name, code, f"{code.lower()}@example.com", "0000000000", "active"))
    return cursor.lastrowid

def ensure_program(cursor, dept_id, name, code):
    cursor.execute("SELECT program_id FROM tbl_programs WHERE program_code = %s LIMIT 1", (code,))
    r = cursor.fetchone()
    if r:
        return r['program_id']
    cursor.execute("INSERT INTO tbl_programs (department_id, program_name, program_code, degree_type, duration_years, total_semesters, status) VALUES (%s,%s,%s,%s,%s,%s,%s)", (dept_id, name, code, "UG", 3, 6, "active"))
    return cursor.lastrowid

def ensure_batch(cursor, prog_id, dept_id, batch_name, start_year):
    cursor.execute("SELECT batch_id FROM tbl_batches WHERE batch_name = %s LIMIT 1", (batch_name,))
    r = cursor.fetchone()
    if r:
        return r['batch_id']
    cursor.execute("INSERT INTO tbl_batches (batch_name, start_year, expected_end_year, total_students, current_semester, status, department_id, program_id) VALUES (%s,%s,%s,%s,%s,%s,%s,%s)", (batch_name, start_year, start_year+3, 0, 1, "active", dept_id, prog_id))
    return cursor.lastrowid

def ensure_course(cursor, prog_id, sem_id, dept_id, batch_id, code, title):
    # course_code unique per batch is ensured by our naming
    cursor.execute("SELECT course_id FROM tbl_courses WHERE course_code = %s AND batch_id = %s LIMIT 1", (code, batch_id))
    r = cursor.fetchone()
    if r:
        return r['course_id']
    cursor.execute("INSERT INTO tbl_courses (program_id, semester_id, department_id, batch_id, course_code, course_title, course_type, theory_hours, practical_hours, status) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)", (prog_id, sem_id, dept_id, batch_id, code, title, "Theory", 3, 0, "active"))
    return cursor.lastrowid

def find_faculty_for_dept(cursor, dept_id):
    cursor.execute("SELECT faculty_id FROM tbl_faculty WHERE department_id = %s AND status='active' LIMIT 1", (dept_id,))
    r = cursor.fetchone()
    return r['faculty_id'] if r else None

def ensure_allocation(cursor, faculty_id, course_id, batch_id):
    if not faculty_id:
        return None
    cursor.execute("SELECT allocation_id FROM tbl_faculty_course_allocation WHERE faculty_id=%s AND course_id=%s AND batch_id=%s LIMIT 1", (faculty_id, course_id, batch_id))
    r = cursor.fetchone()
    if r:
        return r['allocation_id']
    cursor.execute("INSERT INTO tbl_faculty_course_allocation (faculty_id, course_id, batch_id, allocation_date, role, status) VALUES (%s,%s,%s,CURDATE(),%s,%s)", (faculty_id, course_id, batch_id, 'primary', 'active'))
    return cursor.lastrowid

def ensure_timetable_entry(cursor, allocation_id, day, start_time, end_time, room, building, batch_id, class_id, course_id, period_name):
    # avoid duplicates by checking timetable_id
    cursor.execute("SELECT timetable_id FROM tbl_timetable WHERE allocation_id=%s AND day_of_week=%s AND start_time=%s AND batch_id=%s LIMIT 1", (allocation_id, day, start_time, batch_id))
    r = cursor.fetchone()
    if r:
        return r['timetable_id']
    cursor.execute("INSERT INTO tbl_timetable (allocation_id, day_of_week, start_time, end_time, room_number, building, session_type, status, batch_id, class_id, course_id, period_name) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)", (allocation_id, day, start_time, end_time, room, building, 'lecture', 'active', batch_id, class_id, course_id, period_name))
    return cursor.lastrowid

def main():
    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        # Departments to seed
        departments = [
            ("Computer Science", "CS"),
            ("Electrical Engineering", "EE"),
            ("Mechanical Engineering", "ME"),
            ("Business Administration", "BBA"),
            ("Commerce", "BCOM")
        ]

        # basic semesters (assume semester_id 1 exists; try to fetch first semester)
        cursor.execute("SELECT semester_id FROM tbl_semesters ORDER BY semester_number LIMIT 1")
        sem_row = cursor.fetchone()
        semester_id = sem_row['semester_id'] if sem_row else 1

        created = 0
        timetable_created = 0

        for dept_name, dept_code in departments:
            dept_id = ensure_department(cursor, dept_name, dept_code)
            prog_id = ensure_program(cursor, dept_id, f"{dept_name} Program", f"{dept_code}PROG")
            batch_id = ensure_batch(cursor, prog_id, dept_id, f"{dept_code} 2023-2026", 2023)
            # ensure a class
            cursor.execute("SELECT class_id FROM tbl_classes WHERE batch_id=%s LIMIT 1", (batch_id,))
            cls = cursor.fetchone()
            if cls:
                class_id = cls['class_id']
            else:
                cursor.execute("INSERT INTO tbl_classes (class_name, batch_id, status) VALUES (%s,%s,%s)", ("Class A", batch_id, "active"))
                class_id = cursor.lastrowid

            # Create 5 sample courses for this dept
            sample_courses = [
                (f"{dept_code}101", f"Intro to {dept_name}"),
                (f"{dept_code}102", f"{dept_name} Basics"),
                (f"{dept_code}201", f"{dept_name} Intermediate"),
                (f"{dept_code}202", f"{dept_name} Advanced"),
                (f"{dept_code}301", f"{dept_name} Expert")
            ]

            for code, title in sample_courses:
                course_id = ensure_course(cursor, prog_id, semester_id, dept_id, batch_id, f"{code}-{batch_id}", title)
                created += 1
                faculty_id = find_faculty_for_dept(cursor, dept_id)
                allocation_id = ensure_allocation(cursor, faculty_id, course_id, batch_id)

                # create timetable entries Mon-Fri with different times
                days = ['Monday','Tuesday','Wednesday','Thursday','Friday']
                time_slots = [
                    ("09:00:00","09:50:00"),
                    ("10:00:00","10:50:00"),
                    ("11:00:00","11:50:00"),
                    ("12:00:00","12:50:00"),
                    ("14:00:00","14:50:00")
                ]
                for i, day in enumerate(days):
                    start, end = time_slots[i % len(time_slots)]
                    period_name = f"P{i+1}"
                    tt_id = ensure_timetable_entry(cursor, allocation_id, day, start, end, "101", "Main", batch_id, class_id, course_id, period_name)
                    if tt_id:
                        timetable_created += 1

        conn.commit()
        print(f"Created {created} courses and {timetable_created} timetable entries.")
    except Exception as e:
        print("Error seeding sample data:", e)
    finally:
        cursor.close()
        conn.close()

if __name__ == '__main__':
    main()


