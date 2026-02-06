from flask import Flask, jsonify, request
from flask_cors import CORS
from database import db
from models import User, Student
import os
import pymysql
from dotenv import load_dotenv

load_dotenv()

app = Flask(__name__)
CORS(app)

# Database Configuration
# Using XAMPP MySQL on port 3307
DB_HOST = os.getenv("DB_HOST", "localhost")
DB_PORT = int(os.getenv("DB_PORT", "3306"))  # XAMPP MySQL port
DB_USER = os.getenv("DB_USER", "root")
# XAMPP MySQL has no password for root - force empty (ignore AMPPS password)
DB_PASSWORD = ""  # XAMPP MySQL doesn't use password
DB_NAME = os.getenv("DB_NAME", "attendance_db")

# Build SQLALCHEMY URI - using TCP connection on port 3307
# Try XAMPP socket first, fallback to TCP
xampp_socket_path = '/Applications/XAMPP/xamppfiles/var/mysql/mysql.sock'
if os.path.exists(xampp_socket_path):
    if DB_PASSWORD and DB_PASSWORD.strip():
        app.config['SQLALCHEMY_DATABASE_URI'] = f'mysql+pymysql://{DB_USER}:{DB_PASSWORD}@/{DB_NAME}?unix_socket={xampp_socket_path}'
    else:
        app.config['SQLALCHEMY_DATABASE_URI'] = f'mysql+pymysql://{DB_USER}@/{DB_NAME}?unix_socket={xampp_socket_path}'
else:
    # Use TCP connection on port 3307
    if DB_PASSWORD and DB_PASSWORD.strip():
        app.config['SQLALCHEMY_DATABASE_URI'] = f'mysql+pymysql://{DB_USER}:{DB_PASSWORD}@{DB_HOST}:{DB_PORT}/{DB_NAME}'
    else:
        app.config['SQLALCHEMY_DATABASE_URI'] = f'mysql+pymysql://{DB_USER}@{DB_HOST}:{DB_PORT}/{DB_NAME}'
app.config['SQLALCHEMY_TRACK_MODIFICATIONS'] = False

db.init_app(app)

# Helper function for database connection
def get_db_connection():
    # Using XAMPP MySQL on port 3307
    conn_kwargs = dict(
        user=DB_USER,
        database=DB_NAME,
        charset='utf8mb4',
        cursorclass=pymysql.cursors.DictCursor
    )
    
    # Try XAMPP socket first, fallback to TCP on port 3307
    xampp_socket_path = '/Applications/XAMPP/xamppfiles/var/mysql/mysql.sock'
    if os.path.exists(xampp_socket_path):
        conn_kwargs["unix_socket"] = xampp_socket_path
    else:
        conn_kwargs["host"] = DB_HOST
        conn_kwargs["port"] = DB_PORT
    
    # Only add password if it's not empty
    if DB_PASSWORD and DB_PASSWORD.strip():
        conn_kwargs["password"] = DB_PASSWORD
    
    return pymysql.connect(**conn_kwargs)

@app.route('/api/health', methods=['GET'])
def health_check():
    return jsonify({"status": "healthy", "message": "Backend is running!"})

@app.route('/api/users', methods=['GET'])
def get_users():
    users = User.query.all()
    return jsonify([{"id": user.id, "name": user.name, "email": user.email} for user in users])

@app.route('/api/users', methods=['POST'])
def create_user():
    data = request.get_json()
    new_user = User(name=data['name'], email=data['email'])
    try:
        db.session.add(new_user)
        db.session.commit()
        return jsonify({"message": "User created successfully", "user": {"id": new_user.id, "name": new_user.name, "email": new_user.email}}), 201
    except Exception as e:
        db.session.rollback()
        return jsonify({"error": str(e)}), 400

# ========== ACADEMIC YEAR APIs ==========
@app.route('/api/academic-years', methods=['GET'])
def get_academic_years():
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM tbl_academic_years ORDER BY start_date DESC")
        data = cursor.fetchall()
        cursor.close()
        conn.close()
        return jsonify(data), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/academic-years', methods=['POST'])
def create_academic_year():
    try:
        data = request.get_json()
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            "INSERT INTO tbl_academic_years (year_name, start_date, end_date, status) VALUES (%s, %s, %s, %s)",
            (data['year_name'], data['start_date'], data['end_date'], data.get('status', 'upcoming'))
        )
        conn.commit()
        cursor.execute("SELECT * FROM tbl_academic_years WHERE academic_year_id = LAST_INSERT_ID()")
        new_record = cursor.fetchone()
        cursor.close()
        conn.close()
        return jsonify(new_record), 201
    except Exception as e:
        return jsonify({"error": str(e)}), 400

@app.route('/api/academic-years/<int:academic_year_id>', methods=['PUT'])
def update_academic_year(academic_year_id):
    try:
        data = request.get_json()
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            "UPDATE tbl_academic_years SET year_name=%s, start_date=%s, end_date=%s, status=%s WHERE academic_year_id=%s",
            (data['year_name'], data['start_date'], data['end_date'], data.get('status', 'upcoming'), academic_year_id)
        )
        conn.commit()
        cursor.execute("SELECT * FROM tbl_academic_years WHERE academic_year_id = %s", (academic_year_id,))
        updated_record = cursor.fetchone()
        cursor.close()
        conn.close()
        return jsonify(updated_record), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 400

@app.route('/api/academic-years/<int:academic_year_id>', methods=['DELETE'])
def delete_academic_year(academic_year_id):
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("DELETE FROM tbl_academic_years WHERE academic_year_id = %s", (academic_year_id,))
        conn.commit()
        cursor.close()
        conn.close()
        return jsonify({"message": "Academic year deleted successfully"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 400

# ========== BATCH APIs ==========
@app.route('/api/batches', methods=['GET'])
def get_batches():
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM tbl_batches ORDER BY start_year DESC, batch_name")
        data = cursor.fetchall()
        cursor.close()
        conn.close()
        return jsonify(data), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/batches', methods=['POST'])
def create_batch():
    try:
        data = request.get_json()
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            "INSERT INTO tbl_batches (batch_name, start_year, expected_end_year, total_students, status, current_semester) VALUES (%s, %s, %s, %s, %s, %s)",
            (
                data['batch_name'],
                data['start_year'],
                data.get('expected_end_year'),
                data.get('total_students', 0),
                data.get('status', 'active'),
                data.get('current_semester')
            )
        )
        conn.commit()
        cursor.execute("SELECT * FROM tbl_batches WHERE batch_id = LAST_INSERT_ID()")
        new_record = cursor.fetchone()
        cursor.close()
        conn.close()
        return jsonify(new_record), 201
    except Exception as e:
        return jsonify({"error": str(e)}), 400

@app.route('/api/batches/<int:batch_id>', methods=['PUT'])
def update_batch(batch_id):
    try:
        data = request.get_json()
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            "UPDATE tbl_batches SET batch_name=%s, start_year=%s, expected_end_year=%s, total_students=%s, status=%s, current_semester=%s WHERE batch_id=%s",
            (
                data['batch_name'],
                data['start_year'],
                data.get('expected_end_year'),
                data.get('total_students', 0),
                data.get('status', 'active'),
                data.get('current_semester'),
                batch_id
            )
        )
        conn.commit()
        cursor.execute("SELECT * FROM tbl_batches WHERE batch_id = %s", (batch_id,))
        updated_record = cursor.fetchone()
        cursor.close()
        conn.close()
        return jsonify(updated_record), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 400

@app.route('/api/batches/<int:batch_id>', methods=['DELETE'])
def delete_batch(batch_id):
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("DELETE FROM tbl_batches WHERE batch_id = %s", (batch_id,))
        conn.commit()
        cursor.close()
        conn.close()
        return jsonify({"message": "Batch deleted successfully"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 400

# ========== CLASS APIs ==========
@app.route('/api/classes', methods=['GET'])
def get_classes():
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT c.class_id, c.class_name, c.batch_id, c.status, c.created_at, c.updated_at, b.batch_name
            FROM tbl_classes c
            LEFT JOIN tbl_batches b ON c.batch_id = b.batch_id
            ORDER BY b.batch_name, c.class_name
        """)
        data = cursor.fetchall()
        cursor.close()
        conn.close()
        return jsonify(data), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/classes', methods=['POST'])
def create_class():
    try:
        data = request.get_json()
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            "INSERT INTO tbl_classes (class_name, batch_id, status) VALUES (%s, %s, %s)",
            (data['class_name'], data['batch_id'], data.get('status', 'active'))
        )
        conn.commit()
        cursor.execute("SELECT c.*, b.batch_name FROM tbl_classes c LEFT JOIN tbl_batches b ON c.batch_id = b.batch_id WHERE class_id = LAST_INSERT_ID()")
        new_record = cursor.fetchone()
        cursor.close()
        conn.close()
        return jsonify(new_record), 201
    except Exception as e:
        return jsonify({"error": str(e)}), 400

@app.route('/api/classes/<int:class_id>', methods=['PUT'])
def update_class(class_id):
    try:
        data = request.get_json()
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            "UPDATE tbl_classes SET class_name=%s, batch_id=%s, status=%s WHERE class_id=%s",
            (data['class_name'], data['batch_id'], data.get('status', 'active'), class_id)
        )
        conn.commit()
        cursor.execute("SELECT c.*, b.batch_name FROM tbl_classes c LEFT JOIN tbl_batches b ON c.batch_id = b.batch_id WHERE class_id = %s", (class_id,))
        updated_record = cursor.fetchone()
        cursor.close()
        conn.close()
        return jsonify(updated_record), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 400

@app.route('/api/classes/<int:class_id>', methods=['DELETE'])
def delete_class(class_id):
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("DELETE FROM tbl_classes WHERE class_id = %s", (class_id,))
        conn.commit()
        cursor.close()
        conn.close()
        return jsonify({"message": "Class deleted successfully"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 400

# ========== DEPARTMENT APIs ==========
@app.route('/api/departments', methods=['GET'])
def get_departments():
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM tbl_departments ORDER BY department_name")
        data = cursor.fetchall()
        cursor.close()
        conn.close()
        return jsonify(data), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/departments', methods=['POST'])
def create_department():
    try:
        data = request.get_json()
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            "INSERT INTO tbl_departments (department_name, department_code, contact_email, contact_phone, status) VALUES (%s, %s, %s, %s, %s)",
            (data['department_name'], data['department_code'], data.get('contact_email'), data.get('contact_phone'), data.get('status', 'active'))
        )
        conn.commit()
        cursor.execute("SELECT * FROM tbl_departments WHERE department_id = LAST_INSERT_ID()")
        new_record = cursor.fetchone()
        cursor.close()
        conn.close()
        return jsonify(new_record), 201
    except Exception as e:
        return jsonify({"error": str(e)}), 400

@app.route('/api/departments/<int:department_id>', methods=['PUT'])
def update_department(department_id):
    try:
        data = request.get_json()
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            "UPDATE tbl_departments SET department_name=%s, department_code=%s, contact_email=%s, contact_phone=%s, status=%s WHERE department_id=%s",
            (data['department_name'], data['department_code'], data.get('contact_email'), data.get('contact_phone'), data.get('status', 'active'), department_id)
        )
        conn.commit()
        cursor.execute("SELECT * FROM tbl_departments WHERE department_id = %s", (department_id,))
        updated_record = cursor.fetchone()
        cursor.close()
        conn.close()
        return jsonify(updated_record), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 400

@app.route('/api/departments/<int:department_id>', methods=['DELETE'])
def delete_department(department_id):
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("DELETE FROM tbl_departments WHERE department_id = %s", (department_id,))
        conn.commit()
        cursor.close()
        conn.close()
        return jsonify({"message": "Department deleted successfully"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 400

# ========== SEMESTER APIs ==========
@app.route('/api/semesters', methods=['GET'])
def get_semesters():
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM tbl_semesters ORDER BY semester_number")
        data = cursor.fetchall()
        cursor.close()
        conn.close()
        return jsonify(data), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/semesters', methods=['POST'])
def create_semester():
    try:
        data = request.get_json()
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            "INSERT INTO tbl_semesters (semester_number, semester_name, start_date, end_date) VALUES (%s, %s, %s, %s)",
            (data['semester_number'], data.get('semester_name'), data['start_date'], data['end_date'])
        )
        conn.commit()
        cursor.execute("SELECT * FROM tbl_semesters WHERE semester_id = LAST_INSERT_ID()")
        new_record = cursor.fetchone()
        cursor.close()
        conn.close()
        return jsonify(new_record), 201
    except Exception as e:
        return jsonify({"error": str(e)}), 400

@app.route('/api/semesters/<int:semester_id>', methods=['PUT'])
def update_semester(semester_id):
    try:
        data = request.get_json()
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            "UPDATE tbl_semesters SET semester_number=%s, semester_name=%s, start_date=%s, end_date=%s WHERE semester_id=%s",
            (data['semester_number'], data.get('semester_name'), data['start_date'], data['end_date'], semester_id)
        )
        conn.commit()
        cursor.execute("SELECT * FROM tbl_semesters WHERE semester_id = %s", (semester_id,))
        updated_record = cursor.fetchone()
        cursor.close()
        conn.close()
        return jsonify(updated_record), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 400

@app.route('/api/semesters/<int:semester_id>', methods=['DELETE'])
def delete_semester(semester_id):
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("DELETE FROM tbl_semesters WHERE semester_id = %s", (semester_id,))
        conn.commit()
        cursor.close()
        conn.close()
        return jsonify({"message": "Semester deleted successfully"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 400

# ========== PROGRAM APIs ==========
@app.route('/api/programs', methods=['GET'])
def get_programs():
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT p.*, d.department_name 
            FROM tbl_programs p 
            LEFT JOIN tbl_departments d ON p.department_id = d.department_id 
            ORDER BY p.program_name
        """)
        data = cursor.fetchall()
        cursor.close()
        conn.close()
        return jsonify(data), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/programs', methods=['POST'])
def create_program():
    try:
        data = request.get_json()
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            "INSERT INTO tbl_programs (department_id, program_name, program_code, degree_type, duration_years, total_semesters, description, status) VALUES (%s, %s, %s, %s, %s, %s, %s, %s)",
            (data['department_id'], data['program_name'], data['program_code'], data['degree_type'], data['duration_years'], data['total_semesters'], data.get('description'), data.get('status', 'active'))
        )
        conn.commit()
        cursor.execute("SELECT * FROM tbl_programs WHERE program_id = LAST_INSERT_ID()")
        new_record = cursor.fetchone()
        cursor.close()
        conn.close()
        return jsonify(new_record), 201
    except Exception as e:
        return jsonify({"error": str(e)}), 400

@app.route('/api/programs/<int:program_id>', methods=['PUT'])
def update_program(program_id):
    try:
        data = request.get_json()
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            "UPDATE tbl_programs SET department_id=%s, program_name=%s, program_code=%s, degree_type=%s, duration_years=%s, total_semesters=%s, description=%s, status=%s WHERE program_id=%s",
            (data['department_id'], data['program_name'], data['program_code'], data['degree_type'], data['duration_years'], data['total_semesters'], data.get('description'), data.get('status', 'active'), program_id)
        )
        conn.commit()
        cursor.execute("SELECT * FROM tbl_programs WHERE program_id = %s", (program_id,))
        updated_record = cursor.fetchone()
        cursor.close()
        conn.close()
        return jsonify(updated_record), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 400

@app.route('/api/programs/<int:program_id>', methods=['DELETE'])
def delete_program(program_id):
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("DELETE FROM tbl_programs WHERE program_id = %s", (program_id,))
        conn.commit()
        cursor.close()
        conn.close()
        return jsonify({"message": "Program deleted successfully"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 400

# ========== COURSE APIs ==========
@app.route('/api/courses', methods=['GET'])
def get_courses():
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT c.*, p.program_name, s.semester_name, d.department_name 
            FROM tbl_courses c 
            LEFT JOIN tbl_programs p ON c.program_id = p.program_id 
            LEFT JOIN tbl_semesters s ON c.semester_id = s.semester_id 
            LEFT JOIN tbl_departments d ON c.department_id = d.department_id 
            ORDER BY c.course_code
        """)
        data = cursor.fetchall()
        cursor.close()
        conn.close()
        return jsonify(data), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/courses', methods=['POST'])
def create_course():
    try:
        data = request.get_json()
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            "INSERT INTO tbl_courses (program_id, semester_id, department_id, course_code, course_title, course_type, theory_hours, practical_hours, description, status) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
            (data['program_id'], data['semester_id'], data['department_id'], data['course_code'], data['course_title'], data['course_type'], data.get('theory_hours', 0), data.get('practical_hours', 0), data.get('description'), data.get('status', 'active'))
        )
        conn.commit()
        cursor.execute("SELECT * FROM tbl_courses WHERE course_id = LAST_INSERT_ID()")
        new_record = cursor.fetchone()
        cursor.close()
        conn.close()
        return jsonify(new_record), 201
    except Exception as e:
        return jsonify({"error": str(e)}), 400

@app.route('/api/courses/<int:course_id>', methods=['PUT'])
def update_course(course_id):
    try:
        data = request.get_json()
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            "UPDATE tbl_courses SET program_id=%s, semester_id=%s, department_id=%s, course_code=%s, course_title=%s, course_type=%s, theory_hours=%s, practical_hours=%s, description=%s, status=%s WHERE course_id=%s",
            (data['program_id'], data['semester_id'], data['department_id'], data['course_code'], data['course_title'], data['course_type'], data.get('theory_hours', 0), data.get('practical_hours', 0), data.get('description'), data.get('status', 'active'), course_id)
        )
        conn.commit()
        cursor.execute("SELECT * FROM tbl_courses WHERE course_id = %s", (course_id,))
        updated_record = cursor.fetchone()
        cursor.close()
        conn.close()
        return jsonify(updated_record), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 400

@app.route('/api/courses/<int:course_id>', methods=['DELETE'])
def delete_course(course_id):
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("DELETE FROM tbl_courses WHERE course_id = %s", (course_id,))
        conn.commit()
        cursor.close()
        conn.close()
        return jsonify({"message": "Course deleted successfully"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 400

# ========== FACULTY APIs ==========
@app.route('/api/faculty', methods=['GET'])
def get_faculty():
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT f.*, d.department_name 
            FROM tbl_faculty f 
            LEFT JOIN tbl_departments d ON f.department_id = d.department_id 
            ORDER BY f.first_name, f.last_name
        """)
        data = cursor.fetchall()
        cursor.close()
        conn.close()
        return jsonify(data), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/faculty', methods=['POST'])
def create_faculty():
    try:
        data = request.get_json()
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            "INSERT INTO tbl_faculty (department_id, employee_id, first_name, last_name, email, phone, designation, qualification, specialization, date_of_joining, date_of_leaving, status) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
            (data['department_id'], data['employee_id'], data['first_name'], data['last_name'], data['email'], data.get('phone'), data['designation'], data.get('qualification'), data.get('specialization'), data['date_of_joining'], data.get('date_of_leaving'), data.get('status', 'active'))
        )
        conn.commit()
        cursor.execute("SELECT * FROM tbl_faculty WHERE faculty_id = LAST_INSERT_ID()")
        new_record = cursor.fetchone()
        cursor.close()
        conn.close()
        return jsonify(new_record), 201
    except Exception as e:
        return jsonify({"error": str(e)}), 400

@app.route('/api/faculty/<int:faculty_id>', methods=['PUT'])
def update_faculty(faculty_id):
    try:
        data = request.get_json()
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            "UPDATE tbl_faculty SET department_id=%s, employee_id=%s, first_name=%s, last_name=%s, email=%s, phone=%s, designation=%s, qualification=%s, specialization=%s, date_of_joining=%s, date_of_leaving=%s, status=%s WHERE faculty_id=%s",
            (data['department_id'], data['employee_id'], data['first_name'], data['last_name'], data['email'], data.get('phone'), data['designation'], data.get('qualification'), data.get('specialization'), data['date_of_joining'], data.get('date_of_leaving'), data.get('status', 'active'), faculty_id)
        )
        conn.commit()
        cursor.execute("SELECT * FROM tbl_faculty WHERE faculty_id = %s", (faculty_id,))
        updated_record = cursor.fetchone()
        cursor.close()
        conn.close()
        return jsonify(updated_record), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 400

@app.route('/api/faculty/<int:faculty_id>', methods=['DELETE'])
def delete_faculty(faculty_id):
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("DELETE FROM tbl_faculty WHERE faculty_id = %s", (faculty_id,))
        conn.commit()
        cursor.close()
        conn.close()
        return jsonify({"message": "Faculty deleted successfully"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 400

# ========== STUDENT APIs ==========
@app.route('/api/students', methods=['GET'])
def get_students():
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT s.*, b.batch_name, p.program_name, sem.semester_name 
            FROM tbl_students s 
            LEFT JOIN tbl_batches b ON s.batch_id = b.batch_id 
            LEFT JOIN tbl_programs p ON s.program_id = p.program_id 
            LEFT JOIN tbl_semesters sem ON s.current_semester = sem.semester_id 
            ORDER BY s.enrollment_number
        """)
        data = cursor.fetchall()
        cursor.close()
        conn.close()
        return jsonify(data), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/students', methods=['POST'])
def create_student():
    try:
        data = request.get_json()
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            "INSERT INTO tbl_students (batch_id, program_id, current_semester, enrollment_number, first_name, last_name, email, phone, date_of_birth, gender, admission_date, status) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
            (data['batch_id'], data['program_id'], data['current_semester'], data['enrollment_number'], data['first_name'], data['last_name'], data['email'], data.get('phone'), data.get('date_of_birth'), data.get('gender'), data['admission_date'], data.get('status', 'active'))
        )
        conn.commit()
        cursor.execute("SELECT * FROM tbl_students WHERE student_id = LAST_INSERT_ID()")
        new_record = cursor.fetchone()
        cursor.close()
        conn.close()
        return jsonify(new_record), 201
    except Exception as e:
        return jsonify({"error": str(e)}), 400

@app.route('/api/students/<int:student_id>', methods=['PUT'])
def update_student(student_id):
    try:
        data = request.get_json()
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            "UPDATE tbl_students SET batch_id=%s, program_id=%s, current_semester=%s, enrollment_number=%s, first_name=%s, last_name=%s, email=%s, phone=%s, date_of_birth=%s, gender=%s, admission_date=%s, status=%s WHERE student_id=%s",
            (data['batch_id'], data['program_id'], data['current_semester'], data['enrollment_number'], data['first_name'], data['last_name'], data['email'], data.get('phone'), data.get('date_of_birth'), data.get('gender'), data['admission_date'], data.get('status', 'active'), student_id)
        )
        conn.commit()
        cursor.execute("SELECT * FROM tbl_students WHERE student_id = %s", (student_id,))
        updated_record = cursor.fetchone()
        cursor.close()
        conn.close()
        return jsonify(updated_record), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 400

@app.route('/api/students/<int:student_id>', methods=['DELETE'])
def delete_student(student_id):
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("DELETE FROM tbl_students WHERE student_id = %s", (student_id,))
        conn.commit()
        cursor.close()
        conn.close()
        return jsonify({"message": "Student deleted successfully"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 400

@app.route('/api/menus', methods=['GET'])
def get_menus():
    user_type = request.args.get('user_type', 'admin')
    
    # Hardcoded menus for admin - can be changed to database later
    if user_type == 'admin':
        menus = [
            {"id": 1, "name": "academic", "label": "Academic", "icon": "FiCalendar", "route": "/academic", "order": 1, "submenus": []},
            {"id": 2, "name": "batch", "label": "Batch", "icon": "FiUsers", "route": "/batch", "order": 2, "submenus": []},
            {"id": 3, "name": "department", "label": "Department", "icon": "FiGrid", "route": "/department", "order": 3, "submenus": []},
            {"id": 4, "name": "semester", "label": "Semester", "icon": "FiLayers", "route": "/semester", "order": 4, "submenus": []},
            {"id": 5, "name": "program", "label": "Program", "icon": "FiBookOpen", "route": "/program", "order": 5, "submenus": []},
            {"id": 6, "name": "course", "label": "Course", "icon": "FiBook", "route": "/course", "order": 6, "submenus": []},
            {"id": 7, "name": "faculty", "label": "Faculty", "icon": "FiUserCheck", "route": "/faculty", "order": 7, "submenus": []},
            {"id": 8, "name": "student", "label": "Student", "icon": "FiUsers", "route": "/student", "order": 8, "submenus": []},
            {"id": 9, "name": "allocation", "label": "Allocation", "icon": "FiCopy", "route": "/allocation", "order": 9, "submenus": [
                {"id": 91, "name": "faculty_course", "label": "Faculty Course", "icon": "FiLink", "route": "/allocation/faculty-course", "order": 1},
                {"id": 92, "name": "batch_coordinator", "label": "Batch Coordinator", "icon": "FiUserPlus", "route": "/allocation/batch-coordinator", "order": 2}
            ]},
            {"id": 10, "name": "timetable", "label": "Timetable", "icon": "FiClock", "route": "/timetable", "order": 10, "submenus": []},
            {"id": 11, "name": "attendance", "label": "Attendance", "icon": "FiCheckSquare", "route": "/attendance", "order": 11, "submenus": []},
            {"id": 12, "name": "leave", "label": "Leave", "icon": "FiFileText", "route": "/leave", "order": 12, "submenus": []},
            {"id": 13, "name": "reports", "label": "Report and Analytics", "icon": "FiBarChart2", "route": "/reports", "order": 13, "submenus": []},
            {"id": 14, "name": "notification", "label": "Notification", "icon": "FiBell", "route": "/notification", "order": 14, "submenus": []},
        ]
        return jsonify(menus)
    
    # For other user types, return empty for now
    return jsonify([])

# ========== FACULTY COURSE ALLOCATION APIs ==========
@app.route('/api/faculty-course-allocation', methods=['GET'])
def get_faculty_course_allocation():
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT fca.allocation_id, fca.faculty_id, fca.course_id, fca.batch_id, fca.allocation_date, fca.role, fca.status,
                   CONCAT(f.first_name, ' ', f.last_name) as faculty_name,
                   c.course_code, c.course_title,
                   b.batch_name,
                   d.department_name as department
            FROM tbl_faculty_course_allocation fca
            LEFT JOIN tbl_faculty f ON fca.faculty_id = f.faculty_id
            LEFT JOIN tbl_courses c ON fca.course_id = c.course_id
            LEFT JOIN tbl_batches b ON fca.batch_id = b.batch_id
            LEFT JOIN tbl_departments d ON c.department_id = d.department_id
            ORDER BY fca.allocation_date DESC
        """)
        data = cursor.fetchall()
        cursor.close()
        conn.close()
        return jsonify(data), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/faculty-course-allocation', methods=['POST'])
def create_faculty_course_allocation():
    try:
        data = request.get_json()
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            """INSERT INTO tbl_faculty_course_allocation (faculty_id, course_id, batch_id, allocation_date, role, status) 
               VALUES (%s, %s, %s, %s, %s, %s)""",
            (data['faculty_id'], data['course_id'], data['batch_id'], data.get('allocation_date', 'CURRENT_DATE'), 
             data.get('role', 'primary'), data.get('status', 'active'))
        )
        conn.commit()
        cursor.close()
        conn.close()
        return jsonify({"message": "Allocation created successfully"}), 201
    except Exception as e:
        return jsonify({"error": str(e)}), 400

# ========== BATCH COORDINATOR ALLOCATION APIs ==========
@app.route('/api/batch-coordinator-allocation', methods=['GET'])
def get_batch_coordinator_allocation():
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT bca.coordinator_allocation_id, bca.faculty_id, bca.batch_id, bca.academic_year_id, bca.program_id, bca.status,
                   CONCAT(f.first_name, ' ', f.last_name) as faculty_name,
                   b.batch_name,
                   s.semester_number, s.semester_name as semester,
                   p.program_name as program
            FROM tbl_batch_coordinator_allocation bca
            LEFT JOIN tbl_faculty f ON bca.faculty_id = f.faculty_id
            LEFT JOIN tbl_batches b ON bca.batch_id = b.batch_id
            LEFT JOIN tbl_programs p ON bca.program_id = p.program_id
            LEFT JOIN tbl_semesters s ON s.semester_id = (SELECT MIN(semester_id) FROM tbl_semesters)
            ORDER BY bca.coordinator_allocation_id DESC
        """)
        data = cursor.fetchall()
        cursor.close()
        conn.close()
        return jsonify(data), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/batch-coordinator-allocation', methods=['POST'])
def create_batch_coordinator_allocation():
    try:
        data = request.get_json()
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            """INSERT INTO tbl_batch_coordinator_allocation (faculty_id, batch_id, academic_year_id, program_id, status) 
               VALUES (%s, %s, %s, %s, %s)""",
            (data['faculty_id'], data['batch_id'], data['academic_year_id'], data['program_id'], 
             data.get('status', 'active'))
        )
        conn.commit()
        cursor.close()
        conn.close()
        return jsonify({"message": "Allocation created successfully"}), 201
    except Exception as e:
        return jsonify({"error": str(e)}), 400

@app.route('/api/faculty-course-allocation/<int:allocation_id>', methods=['DELETE'])
def delete_faculty_course_allocation(allocation_id):
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("DELETE FROM tbl_faculty_course_allocation WHERE allocation_id = %s", (allocation_id,))
        conn.commit()
        cursor.close()
        conn.close()
        return jsonify({"message": "Allocation deleted successfully"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 400

@app.route('/api/batch-coordinator-allocation/<int:coordinator_allocation_id>', methods=['DELETE'])
def delete_batch_coordinator_allocation(coordinator_allocation_id):
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("DELETE FROM tbl_batch_coordinator_allocation WHERE coordinator_allocation_id = %s", (coordinator_allocation_id,))
        conn.commit()
        cursor.close()
        conn.close()
        return jsonify({"message": "Allocation deleted successfully"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 400

# ========== LEAVE APPLICATIONS APIs ==========
@app.route('/api/leave-applications', methods=['GET'])
def get_leave_applications():
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM tbl_leave_applications ORDER BY application_date DESC")
        data = cursor.fetchall()
        cursor.close()
        conn.close()
        return jsonify(data), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

# ========== TIMETABLE APIs ==========
@app.route('/api/timetable', methods=['GET'])
def get_timetable():
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM tbl_timetable ORDER BY day_of_week, start_time")
        data = cursor.fetchall()
        cursor.close()
        conn.close()
        return jsonify(data), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

# ========== ATTENDANCE SESSIONS APIs ==========
@app.route('/api/attendance-sessions', methods=['GET'])
def get_attendance_sessions():
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM tbl_attendance_sessions ORDER BY session_date DESC")
        data = cursor.fetchall()
        cursor.close()
        conn.close()
        return jsonify(data), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

# ========== NOTIFICATIONS APIs ==========
@app.route('/api/notifications', methods=['GET'])
def get_notifications():
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        recipient_type = request.args.get('recipient_type', 'admin')
        recipient_id = request.args.get('recipient_id', '0')
        
        if recipient_type == 'all':
            cursor.execute("SELECT * FROM tbl_notifications ORDER BY sent_at DESC LIMIT 50")
        else:
            cursor.execute("SELECT * FROM tbl_notifications WHERE recipient_type = %s AND recipient_id = %s ORDER BY sent_at DESC LIMIT 50", 
                          (recipient_type, recipient_id))
        data = cursor.fetchall()
        cursor.close()
        conn.close()
        return jsonify(data), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500
    
    # Database code (commented out for now - can be enabled later)
    # try:
    #     # Query main menus (parent_id IS NULL) based on user type with permissions
    #     main_query = """
    #         SELECT m.id, m.menu_name, m.menu_label, m.icon, m.route, 
    #                m.display_order, m.parent_id
    #         FROM menus m
    #         INNER JOIN menu_permissions mp ON m.id = mp.menu_id
    #         WHERE mp.user_type = %s 
    #           AND mp.can_view = 1 
    #           AND m.is_active = 1
    #           AND m.parent_id IS NULL
    #         ORDER BY m.display_order
    #     """
    #     
    #     main_result = db.session.execute(main_query, [user_type])
    #     menus = []
    #     
    #     for row in main_result:
    #         menu_id = row[0]
    #         menu = {
    #             "id": menu_id,
    #             "name": row[1],
    #             "label": row[2],
    #             "icon": row[3],
    #             "route": row[4],
    #             "order": row[5],
    #             "parent_id": row[6],
    #             "submenus": []
    #         }
    #         
    #         # Query submenus for this menu
    #         submenu_query = """
    #             SELECT m.id, m.menu_name, m.menu_label, m.icon, m.route, 
    #                    m.display_order, m.parent_id
    #             FROM menus m
    #             INNER JOIN menu_permissions mp ON m.id = mp.menu_id
    #             WHERE mp.user_type = %s 
    #               AND mp.can_view = 1 
    #               AND m.is_active = 1
    #               AND m.parent_id = %s
    #             ORDER BY m.display_order
    #         """
    #         
    #         submenu_result = db.session.execute(submenu_query, [user_type, menu_id])
    #         
    #         for sub_row in submenu_result:
    #             submenu = {
    #                 "id": sub_row[0],
    #                 "name": sub_row[1],
    #                 "label": sub_row[2],
    #                 "icon": sub_row[3],
    #                 "route": sub_row[4],
    #                 "order": sub_row[5]
    #             }
    #             menu["submenus"].append(submenu)
    #         
    #         menus.append(menu)
    #     
    #     return jsonify(menus)
    # 
    # except Exception as e:
    #     print(f"Error fetching menus: {str(e)}")
    #     import traceback
    #     traceback.print_exc()
    #     return jsonify([])

if __name__ == '__main__':
    # Don't create tables on startup - menus are hardcoded for now
    # with app.app_context():
    #     db.create_all()
    app.run(debug=True, host='127.0.0.1', port=5001)
