#!/usr/bin/env python3
"""
Script to seed timetable data - 5 courses per day (Monday to Friday) for all programs
"""

import sys
import os
from datetime import time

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

def main():
    print("=" * 70)
    print("Timetable Seeding Script - 5 Courses per Day (Mon-Fri) for All Programs")
    print("=" * 70)
    
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        
        # Get all batches with their programs
        print("\n1. Fetching batches and programs...")
        cursor.execute("""
            SELECT b.batch_id, b.batch_name, b.program_id, b.department_id,
                   p.program_name, p.program_code
            FROM tbl_batches b
            JOIN tbl_programs p ON b.program_id = p.program_id
            WHERE b.status = 'active'
        """)
        batches = cursor.fetchall()
        if not batches:
            print("   ✗ No batches found. Please add batches first.")
            cursor.close()
            conn.close()
            return
        print(f"   ✓ Found {len(batches)} batches")
        
        # Get classes for batches
        print("\n2. Fetching classes...")
        cursor.execute("SELECT class_id, batch_id, class_name FROM tbl_classes WHERE status = 'active'")
        classes = cursor.fetchall()
        batch_class_map = {}
        for cls in classes:
            if cls['batch_id'] not in batch_class_map:
                batch_class_map[cls['batch_id']] = []
            batch_class_map[cls['batch_id']].append(cls)
        print(f"   ✓ Found classes for batches")
        
        # Get semesters
        cursor.execute("SELECT semester_id, semester_number FROM tbl_semesters ORDER BY semester_number LIMIT 1")
        semester = cursor.fetchone()
        if not semester:
            print("   ✗ No semesters found. Please add semesters first.")
            cursor.close()
            conn.close()
            return
        semester_id = semester['semester_id']
        
        # Get courses for each program/batch
        print("\n3. Fetching/creating courses...")
        cursor.execute("""
            SELECT c.course_id, c.course_code, c.course_title, c.batch_id, c.program_id
            FROM tbl_courses c
            WHERE c.status = 'active'
            ORDER BY c.batch_id, c.course_code
        """)
        all_courses = cursor.fetchall()
        
        # Group courses by batch
        courses_by_batch = {}
        for course in all_courses:
            batch_id = course['batch_id']
            if batch_id not in courses_by_batch:
                courses_by_batch[batch_id] = []
            courses_by_batch[batch_id].append(course)
        
        # Create courses for batches that don't have enough
        course_templates = [
            {"code": "CS101", "title": "Programming Fundamentals"},
            {"code": "CS102", "title": "Data Structures"},
            {"code": "CS201", "title": "Database Management Systems"},
            {"code": "CS202", "title": "Web Development"},
            {"code": "CS301", "title": "Software Engineering"},
            {"code": "CS302", "title": "Computer Networks"},
            {"code": "EE101", "title": "Basic Electronics"},
            {"code": "EE201", "title": "Digital Electronics"},
            {"code": "MATH101", "title": "Mathematics I"},
            {"code": "MATH201", "title": "Mathematics II"},
        ]
        
        courses_created = 0
        for batch in batches:
            batch_id = batch['batch_id']
            program_id = batch['program_id']
            dept_id = batch['department_id']
            
            batch_courses = courses_by_batch.get(batch_id, [])
            needed = 5 - len(batch_courses)
            
            if needed > 0:
                # Create courses for this batch
                for i in range(needed):
                    template = course_templates[(len(batch_courses) + i) % len(course_templates)]
                    course_code = f"{template['code']}-{batch_id}"
                    
                    try:
                        cursor.execute("""
                            INSERT INTO tbl_courses (program_id, semester_id, department_id, batch_id,
                                                   course_code, course_title, course_type, theory_hours,
                                                   practical_hours, status)
                            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                        """, (program_id, semester_id, dept_id, batch_id, course_code,
                              template['title'], "Theory", 3, 0, "active"))
                        conn.commit()
                        course_id = cursor.lastrowid
                        
                        if batch_id not in courses_by_batch:
                            courses_by_batch[batch_id] = []
                        courses_by_batch[batch_id].append({
                            'course_id': course_id,
                            'course_code': course_code,
                            'course_title': template['title'],
                            'batch_id': batch_id,
                            'program_id': program_id
                        })
                        courses_created += 1
                    except Exception as e:
                        # Course might already exist, skip
                        pass
        
        if courses_created > 0:
            print(f"   ✓ Created {courses_created} new courses")
        print(f"   ✓ Total courses available for batches")
        
        # Get faculty course allocations
        print("\n4. Fetching/creating faculty course allocations...")
        cursor.execute("""
            SELECT fca.allocation_id, fca.faculty_id, fca.course_id, fca.batch_id
            FROM tbl_faculty_course_allocation fca
            WHERE fca.status = 'active'
        """)
        allocations = cursor.fetchall()
        
        # Map allocations by (course_id, batch_id)
        allocation_map = {}
        for alloc in allocations:
            key = (alloc['course_id'], alloc['batch_id'])
            allocation_map[key] = alloc
        
        # Get faculty by department
        cursor.execute("SELECT faculty_id, department_id FROM tbl_faculty WHERE status = 'active'")
        faculty_list = cursor.fetchall()
        faculty_by_dept = {}
        for fac in faculty_list:
            dept_id = fac['department_id']
            if dept_id not in faculty_by_dept:
                faculty_by_dept[dept_id] = []
            faculty_by_dept[dept_id].append(fac)
        
        # Create allocations for courses that don't have them
        allocations_created = 0
        all_faculty = [f for fac_list in faculty_by_dept.values() for f in fac_list]
        
        for batch_id, batch_courses in courses_by_batch.items():
            batch_info = next((b for b in batches if b['batch_id'] == batch_id), None)
            if not batch_info:
                continue
            
            dept_id = batch_info['department_id']
            available_faculty = faculty_by_dept.get(dept_id, [])
            
            # If no faculty in same department, use any available faculty
            if not available_faculty:
                available_faculty = all_faculty
            
            if not available_faculty:
                continue
            
            for course in batch_courses:
                course_id = course['course_id']
                key = (course_id, batch_id)
                
                if key not in allocation_map:
                    # Assign faculty to this course
                    faculty = available_faculty[allocations_created % len(available_faculty)]
                    
                    try:
                        cursor.execute("""
                            INSERT INTO tbl_faculty_course_allocation
                            (faculty_id, course_id, batch_id, allocation_date, role, status)
                            VALUES (%s, %s, %s, CURDATE(), %s, %s)
                        """, (faculty['faculty_id'], course_id, batch_id, 'primary', 'active'))
                        conn.commit()
                        allocation_id = cursor.lastrowid
                        allocation_map[key] = {'allocation_id': allocation_id}
                        allocations_created += 1
                    except Exception as e:
                        pass
        
        if allocations_created > 0:
            print(f"   ✓ Created {allocations_created} new faculty course allocations")
        print(f"   ✓ Total allocations: {len(allocation_map)}")
        
        # Days of week
        days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']
        
        # Time slots for 5 periods per day
        time_slots = [
            ("09:00:00", "09:50:00", "Period 1"),
            ("10:00:00", "10:50:00", "Period 2"),
            ("11:00:00", "11:50:00", "Period 3"),
            ("12:00:00", "12:50:00", "Period 4"),
            ("14:00:00", "14:50:00", "Period 5"),
        ]
        
        # Rooms and buildings
        rooms = ["101", "102", "103", "201", "202", "203", "301", "302", "303"]
        buildings = ["Main Building", "Science Block", "Engineering Block"]
        
        print("\n5. Creating timetable entries...")
        
        timetable_count = 0
        
        for batch in batches:
            batch_id = batch['batch_id']
            program_id = batch['program_id']
            
            # Get courses for this batch
            batch_courses = courses_by_batch.get(batch_id, [])
            if len(batch_courses) < 5:
                print(f"   ⚠ Batch {batch['batch_name']} has only {len(batch_courses)} courses, needs at least 5")
                continue
            
            # Get class for this batch
            batch_classes = batch_class_map.get(batch_id, [])
            if not batch_classes:
                # Create a class if none exists
                class_name = f"Class A - {batch['batch_name']}"
                cursor.execute("""
                    INSERT INTO tbl_classes (class_name, batch_id, status)
                    VALUES (%s, %s, %s)
                """, (class_name, batch_id, "active"))
                conn.commit()
                class_id = cursor.lastrowid
                print(f"   ✓ Created class for batch {batch['batch_name']}")
            else:
                class_id = batch_classes[0]['class_id']
            
            # Create timetable for each day
            for day_idx, day in enumerate(days):
                # Select 5 different courses for this day (rotate courses)
                courses_for_day = []
                for period_idx in range(5):
                    course_idx = (day_idx * 5 + period_idx) % len(batch_courses)
                    courses_for_day.append(batch_courses[course_idx])
                
                # Create entries for each period
                for period_idx, (start_time, end_time, period_name) in enumerate(time_slots):
                    course = courses_for_day[period_idx]
                    course_id = course['course_id']
                    
                    # Get allocation for this course
                    alloc_key = (course_id, batch_id)
                    allocation_id = allocation_map.get(alloc_key, {}).get('allocation_id')
                    
                    if not allocation_id:
                        print(f"   ⚠ No allocation found for {course['course_code']} in {batch['batch_name']}, skipping...")
                        continue
                    
                    # Check if timetable entry already exists
                    cursor.execute("""
                        SELECT timetable_id FROM tbl_timetable
                        WHERE batch_id = %s AND day_of_week = %s AND start_time = %s
                        AND course_id = %s
                    """, (batch_id, day, start_time, course_id))
                    
                    if cursor.fetchone():
                        continue  # Skip if already exists
                    
                    # Assign room and building
                    room_idx = (day_idx * 5 + period_idx) % len(rooms)
                    building_idx = (day_idx * 5 + period_idx) % len(buildings)
                    
                    # Insert timetable entry
                    cursor.execute("""
                        INSERT INTO tbl_timetable
                        (allocation_id, day_of_week, start_time, end_time, room_number, building,
                         session_type, status, batch_id, class_id, course_id, period_name)
                        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    """, (
                        allocation_id,
                        day,
                        start_time,
                        end_time,
                        rooms[room_idx],
                        buildings[building_idx],
                        'lecture',
                        'active',
                        batch_id,
                        class_id,
                        course_id,
                        period_name
                    ))
                    conn.commit()
                    timetable_count += 1
        
        print(f"\n   ✓ Created {timetable_count} timetable entries")
        
        # Summary
        print("\n" + "=" * 70)
        print("SUMMARY")
        print("=" * 70)
        print(f"✓ Timetable Entries Created: {timetable_count}")
        print(f"✓ Days Covered: Monday - Friday")
        print(f"✓ Periods per Day: 5")
        print("=" * 70)
        
        # Show sample entries
        print("\n6. Sample timetable entries:")
        cursor.execute("""
            SELECT tt.day_of_week, tt.start_time, tt.end_time, tt.period_name,
                   c.course_code, c.course_title, b.batch_name
            FROM tbl_timetable tt
            JOIN tbl_courses c ON tt.course_id = c.course_id
            JOIN tbl_batches b ON tt.batch_id = b.batch_id
            ORDER BY b.batch_name, tt.day_of_week, tt.start_time
            LIMIT 10
        """)
        samples = cursor.fetchall()
        for sample in samples:
            print(f"   {sample['day_of_week']} {sample['start_time']}-{sample['end_time']}: "
                  f"{sample['course_code']} ({sample['batch_name']})")
        
        cursor.close()
        conn.close()
        
    except Exception as e:
        print(f"\n✗ Error: {str(e)}")
        import traceback
        traceback.print_exc()
        sys.exit(1)

if __name__ == '__main__':
    main()

