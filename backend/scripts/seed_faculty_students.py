#!/usr/bin/env python3
"""
Script to seed faculty and student data with login credentials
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
import secrets
import string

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

def generate_password(length=8):
    """Generate a random password"""
    alphabet = string.ascii_letters + string.digits
    return ''.join(secrets.choice(alphabet) for _ in range(length))

def get_or_create_department(cursor, conn, dept_name, dept_code):
    """Get existing department or create a new one"""
    cursor.execute("SELECT department_id FROM tbl_departments WHERE department_name = %s", (dept_name,))
    dept = cursor.fetchone()
    if dept:
        return dept['department_id']
    
    cursor.execute("""
        INSERT INTO tbl_departments (department_name, department_code, contact_email, contact_phone, status)
        VALUES (%s, %s, %s, %s, %s)
    """, (dept_name, dept_code, f"{dept_code.lower()}@rcmas.edu", "0484-1234567", "active"))
    conn.commit()
    return cursor.lastrowid

def get_or_create_program(cursor, conn, dept_id, prog_name, prog_code):
    """Get existing program or create a new one"""
    cursor.execute("SELECT program_id FROM tbl_programs WHERE program_code = %s", (prog_code,))
    prog = cursor.fetchone()
    if prog:
        return prog['program_id']
    
    cursor.execute("""
        INSERT INTO tbl_programs (department_id, program_name, program_code, degree_type, duration_years, total_semesters, status)
        VALUES (%s, %s, %s, %s, %s, %s, %s)
    """, (dept_id, prog_name, prog_code, "UG", 3, 6, "active"))
    conn.commit()
    return cursor.lastrowid

def get_or_create_batch(cursor, conn, dept_id, prog_id, batch_name, start_year):
    """Get existing batch or create a new one"""
    cursor.execute("SELECT batch_id FROM tbl_batches WHERE batch_name = %s", (batch_name,))
    batch = cursor.fetchone()
    if batch:
        return batch['batch_id']
    
    cursor.execute("""
        INSERT INTO tbl_batches (batch_name, start_year, expected_end_year, total_students, current_semester, status, department_id, program_id)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
    """, (batch_name, start_year, start_year + 3, 0, 1, "active", dept_id, prog_id))
    conn.commit()
    return cursor.lastrowid

def create_faculty_login(cursor, conn, faculty_id, email, password):
    """Create login entry for faculty"""
    try:
        cursor.execute("""
            INSERT INTO tbl_login (user_name, user_type, user_id, password, status)
            VALUES (%s, %s, %s, %s, %s)
        """, (email, 'staff', faculty_id, password, 1))
        conn.commit()
        return True
    except pymysql.IntegrityError:
        return False  # Login already exists

def create_student_login(cursor, conn, student_id, enrollment_number, password):
    """Create login entry for student"""
    try:
        cursor.execute("""
            INSERT INTO tbl_login (user_name, user_type, user_id, password, status)
            VALUES (%s, %s, %s, %s, %s)
        """, (enrollment_number, 'student', student_id, password, 1))
        conn.commit()
        return True
    except pymysql.IntegrityError:
        return False  # Login already exists

def main():
    print("=" * 70)
    print("Faculty and Student Data Seeding Script")
    print("=" * 70)
    
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        
        # Create/get departments
        print("\n1. Setting up departments...")
        dept_cs_id = get_or_create_department(cursor, conn, "Computer Science", "CS")
        dept_ee_id = get_or_create_department(cursor, conn, "Electrical Engineering", "EE")
        dept_me_id = get_or_create_department(cursor, conn, "Mechanical Engineering", "ME")
        print("   ✓ Departments ready")
        
        # Create/get programs
        print("\n2. Setting up programs...")
        prog_bca_id = get_or_create_program(cursor, conn, dept_cs_id, "Bachelor of Computer Applications", "BCA")
        prog_mca_id = get_or_create_program(cursor, conn, dept_cs_id, "Master of Computer Applications", "MCA")
        prog_btech_id = get_or_create_program(cursor, conn, dept_ee_id, "Bachelor of Technology", "BTECH")
        print("   ✓ Programs ready")
        
        # Create/get batches
        print("\n3. Setting up batches...")
        batch_2023_id = get_or_create_batch(cursor, conn, dept_cs_id, prog_bca_id, "2023-2026", 2023)
        batch_2024_id = get_or_create_batch(cursor, conn, dept_cs_id, prog_bca_id, "2024-2027", 2024)
        batch_2023_mca_id = get_or_create_batch(cursor, conn, dept_cs_id, prog_mca_id, "MCA 2023-2025", 2023)
        print("   ✓ Batches ready")
        
        # Add Faculty Members
        print("\n4. Adding faculty members...")
        faculty_data = [
            {
                "department_id": dept_cs_id,
                "employee_id": "EMP001",
                "first_name": "Dr. John",
                "last_name": "Mathew",
                "email": "john.mathew@rcmas.edu",
                "phone": "9876543210",
                "designation": "Professor",
                "qualification": "Ph.D. Computer Science",
                "specialization": "Data Structures",
                "date_of_joining": "2020-01-15",
                "status": "active"
            },
            {
                "department_id": dept_cs_id,
                "employee_id": "EMP002",
                "first_name": "Dr. Sarah",
                "last_name": "Thomas",
                "email": "sarah.thomas@rcmas.edu",
                "phone": "9876543211",
                "designation": "Associate Professor",
                "qualification": "Ph.D. Software Engineering",
                "specialization": "Web Development",
                "date_of_joining": "2021-06-01",
                "status": "active"
            },
            {
                "department_id": dept_cs_id,
                "employee_id": "EMP003",
                "first_name": "Mr. Rajesh",
                "last_name": "Kumar",
                "email": "rajesh.kumar@rcmas.edu",
                "phone": "9876543212",
                "designation": "Assistant Professor",
                "qualification": "M.Tech Computer Science",
                "specialization": "Machine Learning",
                "date_of_joining": "2022-01-10",
                "status": "active"
            },
            {
                "department_id": dept_ee_id,
                "employee_id": "EMP004",
                "first_name": "Dr. Priya",
                "last_name": "Nair",
                "email": "priya.nair@rcmas.edu",
                "phone": "9876543213",
                "designation": "Professor",
                "qualification": "Ph.D. Electrical Engineering",
                "specialization": "Power Systems",
                "date_of_joining": "2019-03-01",
                "status": "active"
            },
            {
                "department_id": dept_ee_id,
                "employee_id": "EMP005",
                "first_name": "Mr. Suresh",
                "last_name": "Menon",
                "email": "suresh.menon@rcmas.edu",
                "phone": "9876543214",
                "designation": "Associate Professor",
                "qualification": "M.Tech Electrical Engineering",
                "specialization": "Embedded Systems",
                "date_of_joining": "2020-07-15",
                "status": "active"
            }
        ]
        
        faculty_logins = []
        for fac in faculty_data:
            cursor.execute("SELECT faculty_id FROM tbl_faculty WHERE employee_id = %s", (fac["employee_id"],))
            existing = cursor.fetchone()
            if existing:
                print(f"   ⚠ Faculty {fac['employee_id']} already exists, skipping...")
                continue
            
            cursor.execute("""
                INSERT INTO tbl_faculty (department_id, employee_id, first_name, last_name, email, phone, 
                                        designation, qualification, specialization, date_of_joining, status)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """, (fac["department_id"], fac["employee_id"], fac["first_name"], fac["last_name"], 
                  fac["email"], fac["phone"], fac["designation"], fac["qualification"], 
                  fac["specialization"], fac["date_of_joining"], fac["status"]))
            conn.commit()
            faculty_id = cursor.lastrowid
            
            password = generate_password()
            if create_faculty_login(cursor, conn, faculty_id, fac["email"], password):
                faculty_logins.append({
                    "name": f"{fac['first_name']} {fac['last_name']}",
                    "email": fac["email"],
                    "password": password,
                    "type": "Faculty"
                })
                print(f"   ✓ Added: {fac['first_name']} {fac['last_name']} ({fac['email']})")
            else:
                print(f"   ✓ Added: {fac['first_name']} {fac['last_name']} (login already exists)")
        
        # Add Students
        print("\n5. Adding students...")
        student_data = [
            {
                "batch_id": batch_2023_id,
                "program_id": prog_bca_id,
                "current_semester": 3,
                "enrollment_number": "BCA2023001",
                "first_name": "Akhil",
                "last_name": "Menon",
                "email": "akhil.menon@rcmas.edu",
                "phone": "9876543301",
                "date_of_birth": "2005-05-15",
                "gender": "Male",
                "admission_date": "2023-06-01",
                "status": "active"
            },
            {
                "batch_id": batch_2023_id,
                "program_id": prog_bca_id,
                "current_semester": 3,
                "enrollment_number": "BCA2023002",
                "first_name": "Anjali",
                "last_name": "Krishnan",
                "email": "anjali.krishnan@rcmas.edu",
                "phone": "9876543302",
                "date_of_birth": "2005-08-20",
                "gender": "Female",
                "admission_date": "2023-06-01",
                "status": "active"
            },
            {
                "batch_id": batch_2023_id,
                "program_id": prog_bca_id,
                "current_semester": 3,
                "enrollment_number": "BCA2023003",
                "first_name": "Rahul",
                "last_name": "Nair",
                "email": "rahul.nair@rcmas.edu",
                "phone": "9876543303",
                "date_of_birth": "2005-03-10",
                "gender": "Male",
                "admission_date": "2023-06-01",
                "status": "active"
            },
            {
                "batch_id": batch_2024_id,
                "program_id": prog_bca_id,
                "current_semester": 1,
                "enrollment_number": "BCA2024001",
                "first_name": "Meera",
                "last_name": "Thomas",
                "email": "meera.thomas@rcmas.edu",
                "phone": "9876543401",
                "date_of_birth": "2006-01-25",
                "gender": "Female",
                "admission_date": "2024-06-01",
                "status": "active"
            },
            {
                "batch_id": batch_2024_id,
                "program_id": prog_bca_id,
                "current_semester": 1,
                "enrollment_number": "BCA2024002",
                "first_name": "Vikram",
                "last_name": "Kumar",
                "email": "vikram.kumar@rcmas.edu",
                "phone": "9876543402",
                "date_of_birth": "2006-07-12",
                "gender": "Male",
                "admission_date": "2024-06-01",
                "status": "active"
            },
            {
                "batch_id": batch_2023_mca_id,
                "program_id": prog_mca_id,
                "current_semester": 3,
                "enrollment_number": "MCA2023001",
                "first_name": "Deepa",
                "last_name": "Raj",
                "email": "deepa.raj@rcmas.edu",
                "phone": "9876543501",
                "date_of_birth": "2002-11-30",
                "gender": "Female",
                "admission_date": "2023-06-01",
                "status": "active"
            },
            {
                "batch_id": batch_2023_mca_id,
                "program_id": prog_mca_id,
                "current_semester": 3,
                "enrollment_number": "MCA2023002",
                "first_name": "Arjun",
                "last_name": "Pillai",
                "email": "arjun.pillai@rcmas.edu",
                "phone": "9876543502",
                "date_of_birth": "2002-04-18",
                "gender": "Male",
                "admission_date": "2023-06-01",
                "status": "active"
            },
            {
                "batch_id": batch_2023_id,
                "program_id": prog_bca_id,
                "current_semester": 3,
                "enrollment_number": "BCA2023004",
                "first_name": "Sneha",
                "last_name": "Varma",
                "email": "sneha.varma@rcmas.edu",
                "phone": "9876543304",
                "date_of_birth": "2005-09-05",
                "gender": "Female",
                "admission_date": "2023-06-01",
                "status": "active"
            },
            {
                "batch_id": batch_2024_id,
                "program_id": prog_bca_id,
                "current_semester": 1,
                "enrollment_number": "BCA2024003",
                "first_name": "Kiran",
                "last_name": "Lal",
                "email": "kiran.lal@rcmas.edu",
                "phone": "9876543403",
                "date_of_birth": "2006-02-14",
                "gender": "Male",
                "admission_date": "2024-06-01",
                "status": "active"
            },
            {
                "batch_id": batch_2023_mca_id,
                "program_id": prog_mca_id,
                "current_semester": 3,
                "enrollment_number": "MCA2023003",
                "first_name": "Divya",
                "last_name": "Suresh",
                "email": "divya.suresh@rcmas.edu",
                "phone": "9876543503",
                "date_of_birth": "2002-12-22",
                "gender": "Female",
                "admission_date": "2023-06-01",
                "status": "active"
            }
        ]
        
        student_logins = []
        for stu in student_data:
            cursor.execute("SELECT student_id FROM tbl_students WHERE enrollment_number = %s", (stu["enrollment_number"],))
            existing = cursor.fetchone()
            if existing:
                print(f"   ⚠ Student {stu['enrollment_number']} already exists, skipping...")
                continue
            
            cursor.execute("""
                INSERT INTO tbl_students (batch_id, program_id, current_semester, enrollment_number, first_name, last_name,
                                         email, phone, date_of_birth, gender, admission_date, status)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """, (stu["batch_id"], stu["program_id"], stu["current_semester"], stu["enrollment_number"],
                  stu["first_name"], stu["last_name"], stu["email"], stu["phone"], stu["date_of_birth"],
                  stu["gender"], stu["admission_date"], stu["status"]))
            conn.commit()
            student_id = cursor.lastrowid
            
            password = generate_password()
            if create_student_login(cursor, conn, student_id, stu["enrollment_number"], password):
                student_logins.append({
                    "name": f"{stu['first_name']} {stu['last_name']}",
                    "enrollment": stu["enrollment_number"],
                    "password": password,
                    "type": "Student"
                })
                print(f"   ✓ Added: {stu['first_name']} {stu['last_name']} ({stu['enrollment_number']})")
            else:
                print(f"   ✓ Added: {stu['first_name']} {stu['last_name']} (login already exists)")
        
        # Print login credentials
        print("\n" + "=" * 70)
        print("LOGIN CREDENTIALS")
        print("=" * 70)
        
        if faculty_logins:
            print("\nFACULTY LOGINS:")
            print("-" * 70)
            for login in faculty_logins:
                print(f"Name: {login['name']}")
                print(f"Username: {login['email']}")
                print(f"Password: {login['password']}")
                print()
        
        if student_logins:
            print("\nSTUDENT LOGINS:")
            print("-" * 70)
            for login in student_logins:
                print(f"Name: {login['name']}")
                print(f"Username: {login['enrollment']}")
                print(f"Password: {login['password']}")
                print()
        
        print("=" * 70)
        print(f"✓ Seeding complete!")
        print(f"  - Faculty added: {len(faculty_logins)}")
        print(f"  - Students added: {len(student_logins)}")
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

