#!/usr/bin/env python3
"""
Script to seed faculty course allocation and batch coordinator allocation data
"""

import sys
import os
from datetime import date, datetime

# Add parent directory to path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

try:
    from dotenv import load_dotenv
    load_dotenv()
except Exception:
    pass

import pymysql

# Database Configuration
DB_HOST = os.getenv("DB_HOST", "localhost")
DB_PORT = int(os.getenv("DB_PORT", "3306"))
DB_USER = os.getenv("DB_USER", "root")
DB_PASSWORD = ""
DB_NAME = os.getenv("DB_NAME", "attendance_db")

def get_db_connection():
    """Get database connection"""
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

def get_or_create_academic_year(cursor, conn, year_name, start_date, end_date):
    """Get existing academic year or create a new one"""
    cursor.execute("SELECT academic_year_id FROM tbl_academic_years WHERE year_name = %s", (year_name,))
    ay = cursor.fetchone()
    if ay:
        return ay['academic_year_id']
    
    cursor.execute("""
        INSERT INTO tbl_academic_years (year_name, start_date, end_date, status)
        VALUES (%s, %s, %s, %s)
    """, (year_name, start_date, end_date, "active"))
    conn.commit()
    return cursor.lastrowid

def get_or_create_class(cursor, conn, batch_id, class_name):
    """Get existing class or create a new one"""
    cursor.execute("SELECT class_id FROM tbl_classes WHERE batch_id = %s AND class_name = %s", (batch_id, class_name))
    cls = cursor.fetchone()
    if cls:
        return cls['class_id']
    
    cursor.execute("""
        INSERT INTO tbl_classes (class_name, batch_id, status)
        VALUES (%s, %s, %s)
    """, (class_name, batch_id, "active"))
    conn.commit()
    return cursor.lastrowid

def get_or_create_course(cursor, conn, program_id, semester_id, dept_id, batch_id, course_code, course_title):
    """Get existing course or create a new one"""
    # Check if course exists for this batch
    cursor.execute("SELECT course_id FROM tbl_courses WHERE course_code = %s AND batch_id = %s", (course_code, batch_id))
    course = cursor.fetchone()
    if course:
        return course['course_id']
    
    # Try to create, but handle duplicate course_code constraint
    try:
        cursor.execute("""
            INSERT INTO tbl_courses (program_id, semester_id, department_id, batch_id, course_code, course_title, 
                                    course_type, theory_hours, practical_hours, status)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
        """, (program_id, semester_id, dept_id, batch_id, course_code, course_title, "Theory", 3, 0, "active"))
        conn.commit()
        return cursor.lastrowid
    except pymysql.IntegrityError:
        # Course with same code exists for different batch, fetch it
        cursor.execute("SELECT course_id FROM tbl_courses WHERE course_code = %s LIMIT 1", (course_code,))
        existing = cursor.fetchone()
        if existing:
            return existing['course_id']
        raise

def main():
    print("=" * 70)
    print("Faculty Course Allocation & Batch Coordinator Allocation Seeding Script")
    print("=" * 70)
    
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        
        # Get existing data
        print("\n1. Fetching existing data...")
        
        # Get faculty
        cursor.execute("SELECT faculty_id, first_name, last_name, employee_id, department_id FROM tbl_faculty WHERE status = 'active'")
        faculty_list = cursor.fetchall()
        if not faculty_list:
            print("   ✗ No faculty found. Please add faculty first.")
            cursor.close()
            conn.close()
            return
        print(f"   ✓ Found {len(faculty_list)} faculty members")
        
        # Get departments
        cursor.execute("SELECT department_id, department_name FROM tbl_departments WHERE status = 'active'")
        departments = {d['department_id']: d for d in cursor.fetchall()}
        print(f"   ✓ Found {len(departments)} departments")
        
        # Get programs
        cursor.execute("SELECT program_id, program_name, department_id FROM tbl_programs WHERE status = 'active'")
        programs = cursor.fetchall()
        print(f"   ✓ Found {len(programs)} programs")
        
        # Get batches
        cursor.execute("SELECT batch_id, batch_name, program_id, department_id FROM tbl_batches WHERE status = 'active'")
        batches = cursor.fetchall()
        if not batches:
            print("   ✗ No batches found. Please add batches first.")
            cursor.close()
            conn.close()
            return
        print(f"   ✓ Found {len(batches)} batches")
        
        # Get or create academic year
        print("\n2. Setting up academic year...")
        academic_year_id = get_or_create_academic_year(cursor, conn, "2024-2025", "2024-06-01", "2025-05-31")
        print(f"   ✓ Academic Year ID: {academic_year_id}")
        
        # Get or create semesters
        print("\n3. Setting up semesters...")
        cursor.execute("SELECT semester_id, semester_number FROM tbl_semesters ORDER BY semester_number")
        semesters = {s['semester_number']: s['semester_id'] for s in cursor.fetchall()}
        if not semesters:
            # Create semesters if they don't exist
            for sem_num in range(1, 7):
                cursor.execute("""
                    INSERT INTO tbl_semesters (semester_number, semester_name, start_date, end_date)
                    VALUES (%s, %s, %s, %s)
                """, (sem_num, f"Semester {sem_num}", "2024-06-01", "2025-05-31"))
                conn.commit()
                semesters[sem_num] = cursor.lastrowid
        print(f"   ✓ Semesters ready")
        
        # Create classes for batches
        print("\n4. Setting up classes...")
        batch_class_map = {}
        for batch in batches:
            class_name = f"Class A - {batch['batch_name']}"
            class_id = get_or_create_class(cursor, conn, batch['batch_id'], class_name)
            batch_class_map[batch['batch_id']] = class_id
        print(f"   ✓ Classes ready")
        
        # Get existing courses
        print("\n5. Fetching existing courses...")
        cursor.execute("SELECT course_id, course_code, course_title, batch_id, semester_id FROM tbl_courses WHERE status = 'active'")
        existing_courses = cursor.fetchall()
        
        if not existing_courses:
            print("   ⚠ No courses found. Please create courses first or the script will skip course allocations.")
            courses_for_allocation = []
        else:
            print(f"   ✓ Found {len(existing_courses)} existing courses")
            # Group courses by batch
            courses_for_allocation = []
            for course in existing_courses:
                courses_for_allocation.append({
                    'course_id': course['course_id'],
                    'course_code': course['course_code'],
                    'batch_id': course['batch_id'],
                    'semester_id': course.get('semester_id')
                })
        print(f"   ✓ Prepared {len(courses_for_allocation)} courses for allocation")
        
        # Faculty Course Allocations
        print("\n6. Creating faculty course allocations...")
        
        # Map faculty to departments
        faculty_by_dept = {}
        for fac in faculty_list:
            dept_id = fac['department_id']
            if dept_id not in faculty_by_dept:
                faculty_by_dept[dept_id] = []
            faculty_by_dept[dept_id].append(fac)
        
        allocation_count = 0
        for course_info in courses_for_allocation:
            # Find batch for this course
            batch_id = course_info['batch_id']
            cursor.execute("SELECT department_id FROM tbl_batches WHERE batch_id = %s", (batch_id,))
            batch_dept = cursor.fetchone()
            if not batch_dept:
                continue
            
            dept_id = batch_dept['department_id']
            
            # Assign faculty from same department
            if dept_id in faculty_by_dept and faculty_by_dept[dept_id]:
                faculty = faculty_by_dept[dept_id][allocation_count % len(faculty_by_dept[dept_id])]
                
                # Check if allocation already exists
                cursor.execute("""
                    SELECT allocation_id FROM tbl_faculty_course_allocation 
                    WHERE faculty_id = %s AND course_id = %s AND batch_id = %s
                """, (faculty['faculty_id'], course_info['course_id'], batch_id))
                
                if not cursor.fetchone():
                    cursor.execute("""
                        INSERT INTO tbl_faculty_course_allocation 
                        (faculty_id, course_id, batch_id, allocation_date, role, status)
                        VALUES (%s, %s, %s, CURDATE(), %s, %s)
                    """, (faculty['faculty_id'], course_info['course_id'], batch_id, 'primary', 'active'))
                    conn.commit()
                    allocation_count += 1
                    print(f"   ✓ Allocated {faculty['first_name']} {faculty['last_name']} to {course_info['course_code']}")
        
        print(f"   ✓ Created {allocation_count} faculty course allocations")
        
        # Batch Coordinator Allocations
        print("\n7. Creating batch coordinator allocations...")
        
        coordinator_count = 0
        for batch in batches:
            batch_id = batch['batch_id']
            program_id = batch['program_id']
            dept_id = batch['department_id']
            class_id = batch_class_map.get(batch_id)
            
            # Find a faculty member from the same department to be coordinator
            if dept_id in faculty_by_dept and faculty_by_dept[dept_id]:
                # Use first faculty member as coordinator (or rotate)
                coordinator = faculty_by_dept[dept_id][coordinator_count % len(faculty_by_dept[dept_id])]
                
                # Check if coordinator allocation already exists
                cursor.execute("""
                    SELECT coordinator_allocation_id FROM tbl_batch_coordinator_allocation 
                    WHERE faculty_id = %s AND batch_id = %s AND academic_year_id = %s
                """, (coordinator['faculty_id'], batch_id, academic_year_id))
                
                if not cursor.fetchone():
                    cursor.execute("""
                        INSERT INTO tbl_batch_coordinator_allocation 
                        (faculty_id, batch_id, class_id, academic_year_id, program_id, status)
                        VALUES (%s, %s, %s, %s, %s, %s)
                    """, (coordinator['faculty_id'], batch_id, class_id, academic_year_id, program_id, 'active'))
                    conn.commit()
                    coordinator_count += 1
                    print(f"   ✓ Assigned {coordinator['first_name']} {coordinator['last_name']} as coordinator for {batch['batch_name']}")
        
        print(f"   ✓ Created {coordinator_count} batch coordinator allocations")
        
        # Summary
        print("\n" + "=" * 70)
        print("SUMMARY")
        print("=" * 70)
        print(f"✓ Faculty Course Allocations: {allocation_count}")
        print(f"✓ Batch Coordinator Allocations: {coordinator_count}")
        print("=" * 70)
        
        cursor.close()
        conn.close()
        
    except Exception as e:
        print(f"\n✗ Error: {str(e)}")
        import traceback
        traceback.print_exc()
        sys.exit(1)

if __name__ == '__main__':
    main()

