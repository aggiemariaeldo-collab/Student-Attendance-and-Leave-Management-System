#!/usr/bin/env python3
"""
Seed script: insert sample attendance sessions and records.
Usage: python3 backend/scripts/seed_attendance.py
"""
import os
import random
from datetime import date, datetime, time

import pymysql

DB_HOST = os.getenv("DB_HOST", "localhost")
DB_PORT = int(os.getenv("DB_PORT", 3306))
DB_USER = os.getenv("DB_USER", "root")
DB_PASSWORD = os.getenv("DB_PASSWORD", "")
DB_NAME = os.getenv("DB_NAME", "attendance_db")


def get_conn():
    return pymysql.connect(
        host=DB_HOST,
        port=DB_PORT,
        user=DB_USER,
        password=DB_PASSWORD,
        database=DB_NAME,
        charset="utf8mb4",
        cursorclass=pymysql.cursors.DictCursor,
        autocommit=False,
    )


def choose_one(cursor, sql, params=()):
    cursor.execute(sql, params)
    return cursor.fetchone()


def choose_many(cursor, sql, params=(), limit=20):
    cursor.execute(sql, params)
    return cursor.fetchall()


def main():
    print("Seeding sample attendance...")
    conn = get_conn()
    cursor = conn.cursor()

    # pick a course, faculty, batch and class that exist
    course = choose_one(cursor, "SELECT course_id FROM tbl_courses LIMIT 1")
    faculty = choose_one(cursor, "SELECT faculty_id FROM tbl_faculty LIMIT 1")
    batch = choose_one(cursor, "SELECT batch_id FROM tbl_batches LIMIT 1")
    clazz = choose_one(cursor, "SELECT class_id FROM tbl_classes LIMIT 1")

    if not (course and faculty and batch):
        print("Required base data (courses/faculty/batches) not found. Aborting.")
        return

    course_id = course.get("course_id")
    faculty_id = faculty.get("faculty_id")
    batch_id = batch.get("batch_id")
    class_id = clazz.get("class_id") if clazz else None

    # choose up to 30 students from batch
    students = choose_many(cursor, "SELECT student_id FROM tbl_students WHERE batch_id=%s AND status='active' LIMIT 30", (batch_id,))
    if not students:
        print("No students found for batch_id", batch_id)
        return

    # create a session for today at 09:00 - 09:45
    today = date.today().isoformat()
    start_time = "09:00:00"
    end_time = "09:45:00"
    session_type = "lecture"
    status = "scheduled"

    try:
        cursor.execute(
            "INSERT INTO tbl_attendance_sessions (timetable_id, allocation_id, course_id, faculty_id, batch_id, class_id, session_date, session_start_time, session_end_time, session_type, status, created_at) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,NOW())",
            (0, None, course_id, faculty_id, batch_id, class_id, today, start_time, end_time, session_type, status),
        )
        session_id = cursor.lastrowid
        print("Created session_id =", session_id)

        # Insert attendance records with ~80% present rate
        present_rate = 0.8
        present_count = 0
        for s in students:
            sid = s.get("student_id")
            # random decide status
            r = random.random()
            if r < present_rate:
                st = "P"
                present_count += 1
            elif r < present_rate + 0.05:
                st = "L"
            else:
                st = "A"
            cursor.execute(
                "INSERT INTO tbl_attendance_records (session_id, student_id, attendance_status, marked_by, marked_at, created_at) VALUES (%s,%s,%s,%s,NOW(),NOW())",
                (session_id, sid, st, faculty_id),
            )

        # update session present count and mark completed
        try:
            cursor.execute("UPDATE tbl_attendance_sessions SET total_students_present=%s, status='completed', attendance_marked_at=NOW() WHERE session_id=%s", (present_count, session_id))
        except Exception:
            pass

        conn.commit()
        print("Inserted", len(students), "attendance records; present:", present_count)
    except Exception as e:
        conn.rollback()
        print("Error during seeding:", e)
    finally:
        cursor.close()
        conn.close()


if __name__ == "__main__":
    main()


