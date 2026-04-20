from flask import Flask, jsonify, request
from flask_cors import CORS
from database import db
from models import User, Student
import os
import csv
import io
import zipfile
import pymysql
import openpyxl
from datetime import time, date, datetime, timedelta
from decimal import Decimal
from dotenv import load_dotenv
import secrets
import string
import smtplib
import threading
from email.message import EmailMessage

try:
    _env_path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), '.env')
    load_dotenv(_env_path)
except PermissionError as pe:
    # On some macOS setups reading certain files may be blocked by TCC; continue without .env
    print("Warning: .env file permission error, continuing without loading .env:", pe)
except Exception as e:
    # Other errors shouldn't block startup; log and continue
    print("Warning: failed to load .env:", e)
# Prevent Flask CLI from re-loading .env (which may be blocked); tell Flask to skip dotenv
os.environ.setdefault('FLASK_SKIP_DOTENV', '1')

app = Flask(__name__)
# Enable CORS for API routes. Use a broad allow-origins for local dev (adjust in production).
CORS(app, resources={r"/api/*": {"origins": "*"}}, supports_credentials=True)
# File upload config for leave certificates
UPLOAD_FOLDER = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'uploads', 'certificates')
os.makedirs(UPLOAD_FOLDER, exist_ok=True)
app.config['UPLOAD_FOLDER'] = UPLOAD_FOLDER
ALLOWED_EXTENSIONS = {'pdf', 'jpg', 'jpeg', 'png'}

def allowed_file(filename):
    return '.' in filename and filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

# Database Configuration
# Using XAMPP MySQL on port 3307
DB_HOST = os.getenv("DB_HOST", "localhost")
DB_PORT = int(os.getenv("DB_PORT", "3306"))  # XAMPP MySQL port
DB_USER = os.getenv("DB_USER", "root")
# XAMPP MySQL has no password for root - force empty (ignore AMPPS password)
DB_PASSWORD = ""  # XAMPP MySQL doesn't use password
DB_NAME = os.getenv("DB_NAME", "attendance_db")

# SMTP / email configuration
# Prefer environment variables, but fall back to the static Gmail account
# you provided so that emails work even if env vars are not set.
SMTP_HOST_DEFAULT = os.getenv("SMTP_HOST") or "smtp.gmail.com"
SMTP_PORT_DEFAULT = int(os.getenv("SMTP_PORT") or "587")
SMTP_USERNAME_DEFAULT = os.getenv("SMTP_USERNAME") or "dhanyaninan111@gmail.com"
SMTP_PASSWORD_DEFAULT = os.getenv("SMTP_PASSWORD") or "oudj glrj dupy lkix"
EMAIL_FROM = os.getenv("EMAIL_FROM") or SMTP_USERNAME_DEFAULT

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


def get_batch_coordinator_email(cursor, batch_id, class_id):
    if not batch_id:
        return None
    cursor.execute("""
        SELECT f.email
        FROM tbl_batch_coordinator_allocation bca
        JOIN tbl_faculty f ON bca.faculty_id = f.faculty_id
        WHERE bca.batch_id = %s AND bca.status = 'active'
        ORDER BY CASE WHEN bca.class_id = %s THEN 0 ELSE 1 END ASC, bca.updated_at DESC
        LIMIT 1
    """, (batch_id, class_id))
    result = cursor.fetchone()
    return result['email'] if result else None


# Last SMTP error message (set when send_email fails) so API can return it to the client
_last_email_error = None


def send_email(subject, body, recipients, html_body=None):
    """
    Send an email. `body` is plain-text. If `html_body` is provided, send multipart/alternative.
    Returns True on success, False on failure. On failure, sets global _last_email_error with the exception message.
    If SMTP not configured, prints the message and returns True.
    Gmail: use an App Password (not account password) if 2FA is on; allow "Less secure apps" if no 2FA.
    """
    global _last_email_error
    _last_email_error = None
    if not recipients:
        return False
    msg = EmailMessage()
    msg['Subject'] = subject
    msg['From'] = EMAIL_FROM
    msg['To'] = ', '.join(recipients)
    # plain text part
    msg.set_content(body or '')
    # optional HTML part
    if html_body:
        try:
            msg.add_alternative(html_body, subtype='html')
        except Exception:
            # fallback: ignore html if add_alternative fails
            pass

    # Use configured SMTP values, falling back to the static Gmail defaults.
    smtp_host = SMTP_HOST_DEFAULT
    if not smtp_host:
        print(f"[Email] SMTP host not configured. Recipients: {recipients} | Subject: {subject}")
        print("Plain body:")
        print(body)
        if html_body:
            print("HTML body:")
            print(html_body)
        return True

    smtp_port = SMTP_PORT_DEFAULT
    smtp_user = SMTP_USERNAME_DEFAULT
    smtp_pass = SMTP_PASSWORD_DEFAULT

    # Timeout in seconds. "timed out" usually means port 587 is blocked (firewall/ISP) or server is slow.
    try:
        smtp_timeout = int(os.getenv("SMTP_TIMEOUT", "30"))
    except (ValueError, TypeError):
        smtp_timeout = 30
    smtp_timeout = max(15, min(smtp_timeout, 60))

    try:
        with smtplib.SMTP(smtp_host, smtp_port, timeout=smtp_timeout) as smtp:
            smtp.starttls()
            if smtp_user and smtp_pass:
                smtp.login(smtp_user, smtp_pass)
            smtp.send_message(msg)
        return True
    except Exception as exc:
        _last_email_error = str(exc)
        print(f"[Email] Failed to send: {exc}")
        return False

def _value_exists(cursor, table, column, value, id_column, exclude_id=None, case_insensitive=True):
    """
    Return True if `value` already exists in `table[column]`, excluding `exclude_id`.
    Case-insensitive comparison is used for string values by default.
    """
    if value is None:
        return False
    trimmed = value.strip() if isinstance(value, str) else value
    if isinstance(trimmed, str) and trimmed == '':
        return False

    if case_insensitive and isinstance(trimmed, str):
        clause = f"LOWER(TRIM({column})) = %s"
        compare_value = trimmed.lower()
    else:
        clause = f"{column} = %s"
        compare_value = trimmed

    query = f"SELECT {id_column} FROM {table} WHERE {clause}"
    params = [compare_value]
    if exclude_id:
        query += f" AND {id_column} != %s"
        params.append(exclude_id)
    cursor.execute(query, params)
    return cursor.fetchone() is not None


def _send_faculty_welcome_email(full_name, username, password):
    if not username:
        return
    subject = "Your Faculty Login Details - Attendance Management System"
    body = (
        f"Dear {full_name},\n\n"
        "An account has been created for you in the Attendance Management System.\n\n"
        f"Login URL: http://localhost:5176/\n"
        f"Username: {username}\n"
        f"Password: {password}\n\n"
        "Please log in and change your password after first login.\n\n"
        "Regards,\n"
        "Attendance Management System"
    )
    send_email(subject, body, [username])


def _create_faculty_record(conn, cursor, data):
    try:
        cursor.execute(
            "INSERT INTO tbl_faculty (department_id, employee_id, first_name, last_name, email, phone, designation, qualification, specialization, date_of_joining, date_of_leaving, status) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
            (
                data['department_id'],
                data['employee_id'],
                data['first_name'],
                data['last_name'],
                data['email'],
                data.get('phone'),
                data['designation'],
                data.get('qualification'),
                data.get('specialization'),
                data['date_of_joining'],
                data.get('date_of_leaving'),
                data.get('status', 'active')
            )
        )
        cursor.execute("SELECT * FROM tbl_faculty WHERE faculty_id = LAST_INSERT_ID()")
        new_record = cursor.fetchone()

        username = (data.get('email') or '').strip()
        password = None
        login_created = False
        if new_record and username:
            password = generate_random_password()
            cursor.execute(
                "INSERT INTO tbl_login (user_name, user_type, user_id, password, status) VALUES (%s, %s, %s, %s, %s)",
                (username, 'staff', new_record['faculty_id'], password, 1)
            )
            login_created = True
        conn.commit()
        return new_record, username, password, login_created
    except Exception:
        conn.rollback()
        raise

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


@app.route('/api/dashboard/attendance-summary', methods=['GET'])
def dashboard_attendance_summary():
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        req_date = request.args.get('date')
        from datetime import date as _date
        if not req_date:
            req_date = _date.today().isoformat()

        cursor.execute("""
            SELECT ar.attendance_status AS status, COUNT(*) AS cnt
            FROM tbl_attendance_records ar
            JOIN tbl_attendance_sessions s ON ar.session_id = s.session_id
            WHERE s.session_date = %s
            GROUP BY ar.attendance_status
        """, (req_date,))
        rows = cursor.fetchall()
        cursor.close()
        conn.close()
        result = {'P': 0, 'A': 0, 'L': 0}
        for r in rows:
            k = r.get('status') or r.get('attendance_status') or r.get('status')
            if k in result:
                result[k] = int(r.get('cnt') or 0)
        return jsonify(result), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/dashboard/low-attendance', methods=['GET'])
def dashboard_low_attendance():
    try:
        threshold = float(request.args.get('threshold', 75))
        limit = int(request.args.get('limit', 20))
        conn = get_db_connection()
        cursor = conn.cursor()
        # Calculate present-like (P or L) percentage per student across all recorded sessions
        cursor.execute(f"""
            SELECT s.student_id,
                   CONCAT(s.first_name, ' ', s.last_name) AS student_name,
                   b.batch_name AS batch_name,
                   p.program_name AS program_name,
                   SUM(CASE WHEN ar.attendance_status IN ('P','L') THEN 1 ELSE 0 END) AS present_like,
                   COUNT(ar.attendance_id) AS total_sessions
            FROM tbl_attendance_records ar
            JOIN tbl_students s ON ar.student_id = s.student_id
            LEFT JOIN tbl_batches b ON s.batch_id = b.batch_id
            LEFT JOIN tbl_programs p ON s.program_id = p.program_id
            GROUP BY s.student_id
            HAVING total_sessions > 0 AND (present_like / total_sessions * 100) < %s
            ORDER BY (present_like / total_sessions) ASC
            LIMIT %s
        """, (threshold, limit))
        rows = cursor.fetchall()
        cursor.close()
        conn.close()
        out = []
        for r in rows:
            total = int(r.get('total_sessions') or 0)
            present_like = int(r.get('present_like') or 0)
            pct = round((present_like / total) * 100, 2) if total > 0 else 0.0
            out.append({
                'student_id': r.get('student_id'),
                'student_name': r.get('student_name'),
                'batch_name': r.get('batch_name'),
                'program_name': r.get('program_name'),
                'present_like': present_like,
                'total_sessions': total,
                'attendance_pct': pct
            })
        return jsonify(out), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/dashboard/low-attendance-count', methods=['GET'])
def dashboard_low_attendance_count():
    """
    Total number of students whose overall attendance percentage is below the given threshold.
    Default threshold = 75.
    """
    try:
        threshold = float(request.args.get('threshold', 75))
    except ValueError:
        threshold = 75.0
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT COUNT(*) AS cnt
            FROM (
                SELECT s.student_id,
                       SUM(CASE WHEN ar.attendance_status IN ('P','L') THEN 1 ELSE 0 END) AS present_like,
                       COUNT(ar.attendance_id) AS total_sessions
                FROM tbl_attendance_records ar
                JOIN tbl_students s ON ar.student_id = s.student_id
                GROUP BY s.student_id
                HAVING total_sessions > 0
                   AND (present_like / total_sessions * 100) < %s
            ) AS sub
            """,
            (threshold,)
        )
        row = cursor.fetchone() or {}
        cursor.close()
        conn.close()
        return jsonify({"count": int(row.get("cnt") or 0)}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/reports/attendance/notify', methods=['POST'])
def notify_low_attendance():
    """
    Send a low-attendance notification email for a single student for a given month.
    Request JSON:
      {
        "student_id": <int>,         # required
        "month": "YYYY-MM" | null    # optional, defaults to current month
      }
    This reuses the attendance data for the month to compute an approximate
    attendance percentage and sends an email to the student (and, if available,
    to the batch coordinator) using the common send_email helper.
    """
    data = request.get_json() or {}
    student_id = data.get('student_id')
    month = data.get('month')

    if not student_id:
        return jsonify({"error": "student_id is required"}), 400

    try:
        # Resolve month range using the existing helper so the logic
        # matches the attendance report endpoint.
        start_date, end_date, month_label = get_month_range(month)

        conn = get_db_connection()
        cursor = conn.cursor()

        # Fetch all attendance records for this student in the month.
        cursor.execute(
            """
            SELECT ar.attendance_status,
                   s.session_date,
                   s.batch_id,
                   s.class_id,
                   st.first_name,
                   st.last_name,
                   st.email AS student_email
            FROM tbl_attendance_records ar
            JOIN tbl_attendance_sessions s ON ar.session_id = s.session_id
            JOIN tbl_students st ON ar.student_id = st.student_id
            WHERE ar.student_id = %s
              AND s.session_date BETWEEN %s AND %s
            """,
            (int(student_id), start_date, end_date)
        )
        rows = cursor.fetchall()

        if not rows:
            cursor.close()
            conn.close()
            return jsonify({"error": "No attendance records found for this student/month"}), 404

        # Compute present/total in a way consistent with the day-wise report.
        grouped_by_date = {}
        for row in rows:
            key = row['session_date']
            grouped_by_date.setdefault(key, []).append(row['attendance_status'])

        total_days = 0
        present_like = 0
        for statuses in grouped_by_date.values():
            total_days += 1
            final_status = 'A'
            if 'L' in statuses:
                final_status = 'L'
            else:
                present_count = sum(1 for s in statuses if s == 'P')
                if present_count >= 4:
                    final_status = 'P'
            if final_status == 'P':
                present_like += 1
            elif final_status == 'L':
                present_like += 1

        percentage = round((present_like / total_days) * 100, 2) if total_days else 0.0

        # Determine recipients: student email plus batch coordinator (if configured).
        first_row = rows[0]
        student_email = first_row.get('student_email')
        batch_id = first_row.get('batch_id')
        class_id = first_row.get('class_id')

        recipients = []
        if student_email:
            recipients.append(student_email)

        # Best-effort coordinator email lookup; failures should not block sending.
        coordinator_email = None
        try:
            coordinator_email = get_batch_coordinator_email(cursor, batch_id, class_id)
        except Exception as coord_exc:
            print("Failed to resolve coordinator email:", coord_exc)

        if coordinator_email:
            recipients.append(coordinator_email)

        if not recipients:
            cursor.close()
            conn.close()
            return jsonify({"error": "No recipient email found for this student"}), 400

        student_name = f"{first_row.get('first_name') or ''} {first_row.get('last_name') or ''}".strip() or "Student"

        subject = f"Low Attendance Alert - {month_label}"
        body = (
            f"Dear {student_name},\n\n"
            f"Your attendance for {month_label} is approximately {percentage:.2f}%.\n"
            "This is below the recommended 75% required for university exam eligibility.\n\n"
            "Please improve your attendance to meet the required criteria.\n\n"
            "Regards,\n"
            "Attendance Management System"
        )

        # Send the email using the shared helper. If SMTP is not configured,
        # send_email will log the content and still return True.
        sent = send_email(subject, body, recipients)

        cursor.close()
        conn.close()

        if not sent:
            return jsonify({"error": "Unable to send email"}), 500

        return jsonify({
            "message": "Low attendance notification sent successfully",
            "student_id": int(student_id),
            "month": month or None,
            "percentage": percentage
        }), 200
    except Exception as e:
        print("notify_low_attendance error:", e)
        return jsonify({"error": str(e)}), 500


@app.route('/api/admin/smtp-status', methods=['GET'])
def smtp_status():
    """
    Safe status endpoint to check whether SMTP/email is configured.
    Does NOT return sensitive credentials (username/password).
    """
    try:
        # Report the effective SMTP configuration (including static defaults)
        smtp_host = SMTP_HOST_DEFAULT
        smtp_port = SMTP_PORT_DEFAULT
        email_from = EMAIL_FROM
        configured = bool(smtp_host and str(smtp_host).strip())
        return jsonify({
            "configured": configured,
            "smtp_host": smtp_host or None,
            "smtp_port": int(smtp_port) if smtp_port else None,
            "email_from": email_from or None
        }), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/send-email', methods=['POST'])
def api_send_email():
    """
    Generic email-sending endpoint used by some frontend pages.
    Expects JSON body:
      {
        "to": "addr@example.com" | ["a@example.com","b@example.com"],
        "subject": "Subject text",
        "body": "Plain text body",
        "html_body": "<p>Optional HTML</p>"   # optional
      }
    """
    data = request.get_json() or {}
    to_field = data.get('to') or data.get('recipients')
    subject = data.get('subject') or ''
    body = data.get('body') or ''
    html_body = data.get('html_body')

    if not to_field:
        return jsonify({"error": "Recipient 'to' is required"}), 400
    if not subject.strip():
        return jsonify({"error": "subject is required"}), 400
    if not body.strip() and not html_body:
        return jsonify({"error": "body or html_body is required"}), 400

    if isinstance(to_field, str):
        recipients = [to_field]
    elif isinstance(to_field, list):
        recipients = [str(r) for r in to_field if r]
    else:
        return jsonify({"error": "Invalid 'to' format"}), 400

    if not recipients:
        return jsonify({"error": "No valid recipients provided"}), 400

    try:
        sent = send_email(subject, body, recipients, html_body=html_body)
        if not sent:
            return jsonify({"error": "Unable to send email"}), 500
        return jsonify({"message": "Email sent successfully"}), 200
    except Exception as e:
        print("api_send_email error:", e)
        return jsonify({"error": str(e)}), 500


def _format_date_for_notification(value):
    if isinstance(value, datetime):
        return value.date().strftime('%d %b %Y')
    if isinstance(value, date):
        return value.strftime('%d %b %Y')
    try:
        parsed = datetime.strptime(str(value), '%Y-%m-%d')  # fallback
        return parsed.strftime('%d %b %Y')
    except Exception:
        return str(value)


def _create_notification(cursor, recipient_type, recipient_id, subject, message, notification_type='system'):
    cursor.execute(
        """
        INSERT INTO tbl_notifications (recipient_type, recipient_id, subject, message, notification_type, sent_at, is_read)
        VALUES (%s, %s, %s, %s, %s, NOW(), 0)
        """,
        (recipient_type, recipient_id, subject, message, notification_type)
    )


def _get_batch_assignment(cursor, faculty_id):
    cursor.execute("""
        SELECT bca.batch_id,
               bca.class_id,
               bca.faculty_id,
               COALESCE(b.batch_name, '') AS batch_name,
               COALESCE(cl.class_name, '') AS class_name
        FROM tbl_batch_coordinator_allocation bca
        LEFT JOIN tbl_batches b ON bca.batch_id = b.batch_id
        LEFT JOIN tbl_classes cl ON bca.class_id = cl.class_id
        WHERE bca.faculty_id=%s AND bca.status='active'
        LIMIT 1
    """, (faculty_id,))
    return cursor.fetchone()


def _class_filter_clause(class_id):
    """Filter students by coordinator's class: strict match (student.class_id = coordinator.class_id)."""
    if class_id:
        return " AND st.class_id = %s", [class_id]
    return "", []


def _count_students_in_batch(cursor, batch_id, class_id):
    """Count students in coordinator's assigned batch and class only (strict: batch_id + class_id match)."""
    if class_id:
        cursor.execute(
            "SELECT COUNT(*) AS cnt FROM tbl_students WHERE batch_id = %s AND class_id = %s AND status = 'active'",
            (batch_id, class_id),
        )
    else:
        cursor.execute(
            "SELECT COUNT(*) AS cnt FROM tbl_students WHERE batch_id = %s AND status = 'active'",
            (batch_id,),
        )
    row = cursor.fetchone()
    return int((row.get('cnt') or 0) if row else 0)


def _count_leave_requests_today(cursor, batch_id, class_id, leave_date):
    clause, params = _class_filter_clause(class_id)
    sql = f"""
        SELECT COUNT(*) AS cnt
        FROM tbl_leave_applications la
        JOIN tbl_students st ON la.student_id = st.student_id
        WHERE st.batch_id = %s
          AND la.start_date = %s
          AND st.status = 'active'
          {clause}
    """
    cursor.execute(sql, tuple([batch_id, leave_date] + params))
    row = cursor.fetchone()
    return int((row.get('cnt') or 0) if row else 0)


def _fetch_recent_leave_requests(cursor, batch_id, class_id, limit=5):
    clause, params = _class_filter_clause(class_id)
    sql = f"""
        SELECT la.leave_application_id,
               la.leave_type,
               la.reason,
               la.status,
               la.start_date,
               la.end_date,
               la.application_date,
               CONCAT(st.first_name, ' ', st.last_name) AS student_name,
               st.enrollment_number AS register_number
        FROM tbl_leave_applications la
        JOIN tbl_students st ON la.student_id = st.student_id
        WHERE st.batch_id = %s
          AND st.status = 'active'
          {clause}
        ORDER BY la.application_date DESC
        LIMIT %s
    """
    cursor.execute(sql, tuple([batch_id] + params + [limit]))
    rows = cursor.fetchall()
    return [
        {
            "leave_application_id": r.get("leave_application_id"),
            "student_name": r.get("student_name") or "",
            "register_number": r.get("register_number") or "",
            "leave_type": r.get("leave_type") or "",
            "reason": r.get("reason") or "",
            "status": r.get("status") or "",
            "start_date": r.get("start_date"),
            "end_date": r.get("end_date"),
            "application_date": r.get("application_date"),
        }
        for r in (rows or [])
    ]


def _count_students_below_attendance(cursor, batch_id, class_id, threshold=75.0):
    clause, params = _class_filter_clause(class_id)
    sql = f"""
        SELECT COUNT(DISTINCT student_id) AS cnt FROM (
            SELECT st.student_id
            FROM tbl_attendance_records ar
            JOIN tbl_attendance_sessions s ON ar.session_id = s.session_id
            JOIN tbl_students st ON ar.student_id = st.student_id
            WHERE st.batch_id = %s
              AND st.status = 'active'
              {clause}
            GROUP BY st.student_id, s.course_id
            HAVING SUM(CASE WHEN ar.attendance_status = 'P' THEN 1 ELSE 0 END) * 100 < COUNT(*) * %s
        ) AS shortage
    """
    cursor.execute(sql, tuple([batch_id] + params + [threshold]))
    row = cursor.fetchone()
    return int((row.get('cnt') or 0) if row else 0)


def _session_class_filter(class_id, include_class):
    if include_class and class_id:
        return " AND s.class_id = %s", [class_id]
    return "", []


def _daily_attendance_summary(cursor, batch_id, class_id, target_date, include_class=False, faculty_id=None):
    """
    Count distinct students in coordinator's batch+class who are present/absent today.
    Only considers attendance records marked by this coordinator (faculty_id) when provided.
    If no attendance recorded today, returns 0, 0.
    """
    st_clause, st_params = _class_filter_clause(class_id)
    sess_clause, sess_params = _session_class_filter(class_id, include_class)
    marked_clause = " AND ar.marked_by = %s" if faculty_id is not None else ""
    marked_params = [faculty_id] if faculty_id is not None else []
    sql = f"""
        SELECT
            SUM(CASE WHEN present_cnt >= 4 THEN 1 ELSE 0 END) AS present,
            SUM(CASE WHEN present_cnt <= 3 AND total_cnt > 0 THEN 1 ELSE 0 END) AS absent
        FROM (
            SELECT
                ar.student_id,
                SUM(CASE WHEN ar.attendance_status = 'P' THEN 1 ELSE 0 END) AS present_cnt,
                COUNT(*) AS total_cnt
            FROM tbl_attendance_records ar
            JOIN tbl_attendance_sessions s ON ar.session_id = s.session_id
            JOIN tbl_students st ON ar.student_id = st.student_id AND st.status = 'active'
            WHERE s.batch_id = %s
              AND s.session_date = %s
              AND st.batch_id = %s
              {marked_clause}
              {st_clause}
              {sess_clause}
            GROUP BY ar.student_id
        ) AS per_student
    """
    try:
        params = [batch_id, target_date, batch_id] + marked_params + st_params + sess_params
        cursor.execute(sql, tuple(params))
        row = cursor.fetchone() or {}
        return {
            "present": int(row.get("present") or 0),
            "absent": int(row.get("absent") or 0)
        }
    except Exception:
        return {"present": 0, "absent": 0}


@app.route('/api/staff/dashboard', methods=['GET'])
def staff_dashboard():
    faculty_id = request.args.get('faculty_id')
    try:
        if not faculty_id:
            return jsonify({"error": "faculty_id is required"}), 400
        try:
            fid_int = int(faculty_id)
        except (ValueError, TypeError):
            return jsonify({"assigned": False, "message": "Invalid faculty_id"}), 200

        conn = get_db_connection()
        cursor = conn.cursor()
        coord = _get_batch_assignment(cursor, fid_int)
        if not coord or not coord.get("batch_id"):
            cursor.close()
            conn.close()
            return jsonify({"assigned": False, "message": "No class assigned as batch coordinator"}), 200

        batch_id = coord.get("batch_id")
        class_id = coord.get("class_id")
        batch_name = coord.get("batch_name") or None
        class_name = coord.get("class_name") or None

        total_students = _count_students_in_batch(cursor, batch_id, class_id)
        today = date.today().isoformat()
        leave_requests_today = _count_leave_requests_today(cursor, batch_id, class_id, today)
        students_below_75 = _count_students_below_attendance(cursor, batch_id, class_id, threshold=75.0)
        try:
            cursor.execute("SHOW COLUMNS FROM tbl_attendance_sessions LIKE 'class_id'")
            has_attendance_class_col = cursor.fetchone() is not None
        except Exception:
            has_attendance_class_col = False
        # For the batch coordinator dashboard we want totals for the whole batch,
        # regardless of which faculty marked the attendance. So do not filter by marked_by.
        daily_attendance = _daily_attendance_summary(cursor, batch_id, class_id, today, has_attendance_class_col, faculty_id=None)
        daily_attendance["leave"] = leave_requests_today

        cursor.close()
        conn.close()

        return jsonify({
            "assigned": True,
            "batch_id": batch_id,
            "class_id": class_id,
            "batch_name": batch_name,
            "class_name": class_name,
            "total_students": total_students,
            "present_today": daily_attendance["present"],
            "absent_today": daily_attendance["absent"],
            "leave_today": leave_requests_today,
            "leave_requests_today": leave_requests_today,
            "students_below_75": students_below_75,
        }), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/staff/reports/today-leave-requests', methods=['GET'])
def staff_today_leave_requests():
    faculty_id = request.args.get("faculty_id")
    if not faculty_id:
        return jsonify({"error": "faculty_id is required"}), 400
    try:
        fid = int(faculty_id)
    except (ValueError, TypeError):
        return jsonify({"error": "invalid faculty_id"}), 400

    conn = get_db_connection()
    cursor = conn.cursor()
    coord = _get_batch_assignment(cursor, fid)
    if not coord or not coord.get("batch_id"):
        cursor.close()
        conn.close()
        return jsonify([]), 200

    batch_id = coord.get("batch_id")
    class_id = coord.get("class_id")
    clause, params = _class_filter_clause(class_id)
    today = date.today().isoformat()
    sql = f"""
        SELECT
            la.leave_application_id,
            la.leave_type,
            la.reason,
            la.status,
            la.start_date,
            la.end_date,
            la.application_date,
            CONCAT(st.first_name, ' ', st.last_name) AS student_name,
            st.enrollment_number AS register_number
        FROM tbl_leave_applications la
        JOIN tbl_students st ON la.student_id = st.student_id
        WHERE st.batch_id = %s
          AND la.start_date = %s
          AND st.status = 'active'
          {clause}
        ORDER BY la.application_date DESC
    """
    cursor.execute(sql, tuple([batch_id, today] + params))
    rows = cursor.fetchall() or []
    cursor.close()
    conn.close()

    result = []
    for r in rows:
        result.append({
            "leave_application_id": r.get("leave_application_id"),
            "student_name": r.get("student_name") or "",
            "register_number": r.get("register_number") or "",
            "leave_type": r.get("leave_type") or "",
            "reason": r.get("reason") or "",
            "status": r.get("status") or "",
            "start_date": r.get("start_date"),
            "end_date": r.get("end_date"),
            "application_date": r.get("application_date")
        })
    return jsonify(result), 200


@app.route('/api/staff/reports/attendance-shortage', methods=['GET'])
def staff_attendance_shortage():
    faculty_id = request.args.get("faculty_id")
    threshold = request.args.get("threshold", "75")
    if not faculty_id:
        return jsonify({"error": "faculty_id is required"}), 400
    try:
        fid = int(faculty_id)
    except (TypeError, ValueError):
        return jsonify({"error": "invalid faculty_id"}), 400
    try:
        threshold_val = float(threshold)
    except (TypeError, ValueError):
        threshold_val = 75.0

    conn = get_db_connection()
    cursor = conn.cursor()
    coord = _get_batch_assignment(cursor, fid)
    if not coord or not coord.get("batch_id"):
        cursor.close()
        conn.close()
        return jsonify([]), 200

    batch_id = coord.get("batch_id")
    class_id = coord.get("class_id")
    clause, params = _class_filter_clause(class_id)

    sql = f"""
        SELECT
            st.student_id,
            CONCAT(st.first_name, ' ', st.last_name) AS student_name,
            st.enrollment_number AS register_number,
            COALESCE(c.course_title, c.course_code, '') AS course_name,
            SUM(CASE WHEN ar.attendance_status = 'P' THEN 1 ELSE 0 END) AS present_days,
            COUNT(*) AS total_classes
        FROM tbl_attendance_records ar
        JOIN tbl_attendance_sessions s ON ar.session_id = s.session_id
        JOIN tbl_students st ON ar.student_id = st.student_id
        LEFT JOIN tbl_courses c ON s.course_id = c.course_id
        WHERE st.batch_id = %s
          AND st.status = 'active'
          {clause}
        GROUP BY st.student_id, s.course_id
        HAVING SUM(CASE WHEN ar.attendance_status = 'P' THEN 1 ELSE 0 END) * 100 < COUNT(*) * %s
        ORDER BY student_name, course_name
    """
    cursor.execute(sql, tuple([batch_id] + params + [threshold_val]))
    rows = cursor.fetchall() or []
    cursor.close()
    conn.close()

    result = []
    for r in rows:
        total = r.get("total_classes") or 0
        present = r.get("present_days") or 0
        pct = (present / total * 100) if total else 0
        result.append({
            "student_id": r.get("student_id"),
            "student_name": r.get("student_name") or "",
            "register_number": r.get("register_number") or "",
            "course_name": r.get("course_name") or "",
            "attendance_percentage": round(pct, 2)
        })
    return jsonify(result), 200


@app.route('/api/staff/reports/semester-attendance', methods=['GET'])
def staff_semester_attendance_report():
    """
    Semester wise attendance report for batch coordinators (staff).
    Restricted to the batch/class where the faculty is batch coordinator.
    """
    faculty_id = request.args.get('faculty_id')
    if not faculty_id:
        return jsonify({"error": "faculty_id is required"}), 400
    try:
        try:
            fid = int(faculty_id)
        except (ValueError, TypeError):
            return jsonify({"error": "invalid faculty_id"}), 400
        conn = get_db_connection()
        cursor = conn.cursor()

        # Find coordinated batch/class
        cursor.execute(
            """
            SELECT batch_id, class_id
            FROM tbl_batch_coordinator_allocation
            WHERE faculty_id = %s AND status = 'active'
            LIMIT 1
            """,
            (fid,),
        )
        coord = cursor.fetchone()
        if not coord or not coord.get("batch_id"):
            cursor.close()
            conn.close()
            return jsonify([]), 200
        batch_id = coord.get("batch_id")
        class_id = coord.get("class_id")

        semester_id = request.args.get("semester_id")

        sql = """
            SELECT
                st.student_id,
                st.email,
                CONCAT(st.first_name, ' ', st.last_name) AS student_name,
                st.enrollment_number AS register_number,
                p.program_name,
                b.batch_name,
                sem.semester_name,
                COALESCE(agg.total_classes, 0) AS total_classes,
                COALESCE(agg.present_days, 0) AS present_days,
                COALESCE(agg.absent_days, 0) AS absent_days
            FROM tbl_students st
            JOIN tbl_programs p ON st.program_id = p.program_id
            LEFT JOIN tbl_batches b ON st.batch_id = b.batch_id
            LEFT JOIN tbl_semesters sem ON st.current_semester = sem.semester_id
            LEFT JOIN (
                SELECT
                    ar.student_id,
                    COUNT(ar.attendance_id) AS total_classes,
                    SUM(CASE WHEN ar.attendance_status = 'P' THEN 1 ELSE 0 END) AS present_days,
                    SUM(CASE WHEN ar.attendance_status = 'A' THEN 1 ELSE 0 END) AS absent_days
                FROM tbl_attendance_records ar
                JOIN tbl_attendance_sessions s ON ar.session_id = s.session_id
                LEFT JOIN tbl_courses c ON s.course_id = c.course_id
                WHERE 1=1
        """ + (
            " AND c.semester_id = %s" if semester_id else ""
        ) + """
                GROUP BY ar.student_id
            ) agg ON st.student_id = agg.student_id
            WHERE st.status = 'active'
              AND st.batch_id = %s
        """
        qparams = []
        if semester_id:
            try:
                qparams.append(int(semester_id))
            except (ValueError, TypeError):
                pass
        qparams.append(batch_id)
        if class_id:
            sql += " AND (st.class_id = %s OR st.class_id IS NULL)"
            qparams.append(class_id)

        sql += " ORDER BY st.enrollment_number"
        cursor.execute(sql, tuple(qparams))
        rows = cursor.fetchall()
        result = []
        for r in rows:
            total = r.get("total_classes") or 0
            present = r.get("present_days") or 0
            absent = r.get("absent_days") or 0
            pct = (present / total * 100) if total else 0
            result.append(
                {
                    "student_id": r.get("student_id"),
                    "email": (r.get("email") or "").strip() or None,
                    "student_name": r.get("student_name") or "",
                    "register_number": r.get("register_number") or "",
                    "program_name": r.get("program_name") or "",
                    "batch_name": r.get("batch_name") or "",
                    "semester_name": r.get("semester_name") or "",
                    "total_classes": total,
                    "present_days": present,
                    "absent_days": absent,
                    "attendance_percentage": round(pct, 2),
                }
            )
        cursor.close()
        conn.close()
        return jsonify(result), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/staff/reports/semester-absent', methods=['GET'])
def staff_semester_absent_report():
    """
    Semester wise absent report for batch coordinators (staff).
    Restricted to the batch/class where the faculty is batch coordinator.
    """
    faculty_id = request.args.get('faculty_id')
    if not faculty_id:
        return jsonify({"error": "faculty_id is required"}), 400
    try:
        try:
            fid = int(faculty_id)
        except (ValueError, TypeError):
            return jsonify({"error": "invalid faculty_id"}), 400
        conn = get_db_connection()
        cursor = conn.cursor()

        cursor.execute(
            """
            SELECT batch_id, class_id
            FROM tbl_batch_coordinator_allocation
            WHERE faculty_id = %s AND status = 'active'
            LIMIT 1
            """,
            (fid,),
        )
        coord = cursor.fetchone()
        if not coord or not coord.get("batch_id"):
            cursor.close()
            conn.close()
            return jsonify([]), 200
        batch_id = coord.get("batch_id")
        class_id = coord.get("class_id")

        semester_id = request.args.get("semester_id")

        sql = """
            SELECT
                st.student_id,
                CONCAT(st.first_name, ' ', st.last_name) AS student_name,
                st.enrollment_number AS register_number,
                p.program_name,
                b.batch_name,
                sem.semester_name,
                COALESCE(agg.total_classes, 0) AS total_classes,
                COALESCE(agg.absent_days, 0) AS total_absent_days
            FROM tbl_students st
            JOIN tbl_programs p ON st.program_id = p.program_id
            LEFT JOIN tbl_batches b ON st.batch_id = b.batch_id
            LEFT JOIN tbl_semesters sem ON st.current_semester = sem.semester_id
            LEFT JOIN (
                SELECT
                    ar.student_id,
                    COUNT(DISTINCT s.session_id) AS total_classes,
                    SUM(CASE WHEN ar.attendance_status = 'A' THEN 1 ELSE 0 END) AS absent_days
                FROM tbl_attendance_records ar
                JOIN tbl_attendance_sessions s ON ar.session_id = s.session_id
                LEFT JOIN tbl_courses c ON s.course_id = c.course_id
                WHERE 1=1
        """ + (
            " AND c.semester_id = %s" if semester_id else ""
        ) + """
                GROUP BY ar.student_id
            ) agg ON st.student_id = agg.student_id
            WHERE st.status = 'active'
              AND st.batch_id = %s
        """
        qparams = []
        if semester_id:
            try:
                qparams.append(int(semester_id))
            except (ValueError, TypeError):
                pass
        qparams.append(batch_id)
        if class_id:
            sql += " AND (st.class_id = %s OR st.class_id IS NULL)"
            qparams.append(class_id)

        sql += " ORDER BY st.enrollment_number"
        cursor.execute(sql, tuple(qparams))
        rows = cursor.fetchall()
        result = []
        for r in rows:
            total = r.get("total_classes") or 0
            absent = r.get("total_absent_days") or 0
            present = max(total - absent, 0)
            pct = (present / total * 100) if total else 0
            result.append(
                {
                    "student_id": r.get("student_id"),
                    "student_name": r.get("student_name") or "",
                    "register_number": r.get("register_number") or "",
                    "program_name": r.get("program_name") or "",
                    "batch_name": r.get("batch_name") or "",
                    "semester_name": r.get("semester_name") or "",
                    "total_classes": total,
                    "total_absent_days": absent,
                    "attendance_percentage": round(pct, 2),
                }
            )
        cursor.close()
        conn.close()
        return jsonify(result), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/staff/reports/batch-attendance-summary', methods=['GET'])
def staff_batch_attendance_summary():
    """
    Summary stats for batch coordinator's assigned batch and class only:
    - total_students: count of all students where student.batch_id = coordinator.batch_id AND student.class_id = coordinator.class_id
    - average_attendance: average attendance % among students who have at least one session (per-student per-course)
    - below_75_count: students in batch+class with attendance < 75%
    """
    faculty_id = request.args.get('faculty_id')
    if not faculty_id:
        return jsonify({"error": "faculty_id is required"}), 400
    try:
        try:
            fid = int(faculty_id)
        except (ValueError, TypeError):
            return jsonify({"error": "invalid faculty_id"}), 400
        conn = get_db_connection()
        cursor = conn.cursor()

        cursor.execute(
            """
            SELECT batch_id, class_id
            FROM tbl_batch_coordinator_allocation
            WHERE faculty_id = %s AND status = 'active'
            LIMIT 1
            """,
            (fid,),
        )
        coord = cursor.fetchone()
        if not coord or not coord.get("batch_id"):
            cursor.close()
            conn.close()
            return jsonify({"total_students": 0, "average_attendance": 0, "below_75_count": 0, "below_60_count": 0}), 200
        batch_id = coord.get("batch_id")
        class_id = coord.get("class_id")

        # Total students: all in coordinator's batch+class (strict)
        total_students = _count_students_in_batch(cursor, batch_id, class_id)

        # Attendance agg: per student per course, only for students in this batch+class
        st_clause, st_params = _class_filter_clause(class_id)
        sql = """
            SELECT
                st.student_id,
                COALESCE(agg.total_classes, 0) AS total_classes,
                COALESCE(agg.present_days, 0) AS present_days
            FROM tbl_students st
            LEFT JOIN (
                SELECT
                    ar.student_id,
                    COUNT(ar.attendance_id) AS total_classes,
                    SUM(CASE WHEN ar.attendance_status = 'P' THEN 1 ELSE 0 END) AS present_days
                FROM tbl_attendance_records ar
                JOIN tbl_attendance_sessions s ON ar.session_id = s.session_id
                GROUP BY ar.student_id
            ) agg ON st.student_id = agg.student_id
            WHERE st.status = 'active'
              AND st.batch_id = %s
        """ + st_clause
        qparams = [batch_id] + list(st_params)
        cursor.execute(sql, tuple(qparams))
        rows = cursor.fetchall()
        cursor.close()
        conn.close()

        pct_sum = 0.0
        students_with_attendance = 0
        below_75 = 0
        below_60 = 0
        for r in rows:
            total = r.get("total_classes") or 0
            present = r.get("present_days") or 0
            if total <= 0:
                continue
            pct = (present / total) * 100.0
            students_with_attendance += 1
            pct_sum += pct
            if pct < 75:
                below_75 += 1
            if pct < 60:
                below_60 += 1
        avg = (pct_sum / students_with_attendance) if students_with_attendance else 0.0
        return jsonify(
            {
                "total_students": total_students,
                "average_attendance": round(avg, 2),
                "below_75_count": below_75,
                "below_60_count": below_60,
            }
        ), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/staff/reports/batch-attendance-defaulters', methods=['GET'])
def staff_batch_attendance_defaulters():
    """
    List students in batch coordinator's batch whose attendance is below a given threshold.
    Query params:
      - faculty_id
      - threshold (default 75)
    """
    faculty_id = request.args.get('faculty_id')
    threshold = request.args.get('threshold', '75')
    try:
        threshold_val = float(threshold)
    except (ValueError, TypeError):
        threshold_val = 75.0
    if not faculty_id:
        return jsonify({"error": "faculty_id is required"}), 400
    try:
        try:
            fid = int(faculty_id)
        except (ValueError, TypeError):
            return jsonify({"error": "invalid faculty_id"}), 400
        conn = get_db_connection()
        cursor = conn.cursor()

        cursor.execute(
            """
            SELECT batch_id, class_id
            FROM tbl_batch_coordinator_allocation
            WHERE faculty_id = %s AND status = 'active'
            LIMIT 1
            """,
            (fid,),
        )
        coord = cursor.fetchone()
        if not coord or not coord.get("batch_id"):
            cursor.close()
            conn.close()
            return jsonify([]), 200
        batch_id = coord.get("batch_id")
        class_id = coord.get("class_id")

        sql = """
            SELECT
                st.student_id,
                st.email,
                CONCAT(st.first_name, ' ', st.last_name) AS student_name,
                st.enrollment_number AS register_number,
                p.program_name,
                b.batch_name,
                COALESCE(agg.total_classes, 0) AS total_classes,
                COALESCE(agg.present_days, 0) AS present_days
            FROM tbl_students st
            JOIN tbl_programs p ON st.program_id = p.program_id
            LEFT JOIN tbl_batches b ON st.batch_id = b.batch_id
            LEFT JOIN (
                SELECT
                    ar.student_id,
                    COUNT(DISTINCT s.session_id) AS total_classes,
                    SUM(CASE WHEN ar.attendance_status = 'P' THEN 1 ELSE 0 END) AS present_days
                FROM tbl_attendance_records ar
                JOIN tbl_attendance_sessions s ON ar.session_id = s.session_id
                WHERE 1=1
                GROUP BY ar.student_id
            ) agg ON st.student_id = agg.student_id
            WHERE st.status = 'active'
              AND st.batch_id = %s
        """
        qparams = [batch_id]
        if class_id:
            sql += " AND (st.class_id = %s OR st.class_id IS NULL)"
            qparams.append(class_id)

        cursor.execute(sql, tuple(qparams))
        rows = cursor.fetchall()
        cursor.close()
        conn.close()

        result = []
        for r in rows:
            total = r.get("total_classes") or 0
            present = r.get("present_days") or 0
            if total <= 0:
                continue
            pct = (present / total) * 100.0
            if pct < threshold_val:
                result.append(
                    {
                        "student_id": r.get("student_id"),
                        "email": (r.get("email") or "").strip() or None,
                        "student_name": r.get("student_name") or "",
                        "register_number": r.get("register_number") or "",
                        "program_name": r.get("program_name") or "",
                        "batch_name": r.get("batch_name") or "",
                        "attendance_percentage": round(pct, 2),
                    }
                )
        return jsonify(result), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/academic-years', methods=['POST'])
def create_academic_year():
    try:
        data = request.get_json()
        conn = get_db_connection()
        cursor = conn.cursor()
        year_name = (data.get('year_name') or '').strip()
        if year_name and _value_exists(cursor, 'tbl_academic_years', 'year_name', year_name, 'academic_year_id'):
            cursor.close()
            conn.close()
            return jsonify({"error": "Academic year name already exists"}), 400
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
        batch_name = (data.get('batch_name') or '').strip()
        if batch_name and _value_exists(cursor, 'tbl_batches', 'batch_name', batch_name, 'batch_id'):
            cursor.close()
            conn.close()
            return jsonify({"error": "Batch name already exists"}), 400
        cursor.execute(
            "INSERT INTO tbl_batches (batch_name, start_year, expected_end_year, total_students, current_semester, status, department_id, program_id) VALUES (%s, %s, %s, %s, %s, %s, %s, %s)",
            (
                data['batch_name'],
                data['start_year'],
                data.get('expected_end_year'),
                data.get('total_students', 0),
                data.get('current_semester'),
                data.get('status', 'active'),
                data.get('department_id'),
                data.get('program_id')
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
        batch_name = (data.get('batch_name') or '').strip()
        if batch_name and _value_exists(cursor, 'tbl_batches', 'batch_name', batch_name, 'batch_id', exclude_id=batch_id):
            cursor.close()
            conn.close()
            return jsonify({"error": "Batch name already exists"}), 400
        cursor.execute(
            "UPDATE tbl_batches SET batch_name=%s, start_year=%s, expected_end_year=%s, total_students=%s, current_semester=%s, status=%s, department_id=%s, program_id=%s WHERE batch_id=%s",
            (
                data['batch_name'],
                data['start_year'],
                data.get('expected_end_year'),
                data.get('total_students', 0),
                data.get('current_semester'),
                data.get('status', 'active'),
                data.get('department_id'),
                data.get('program_id'),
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
        batch_id = request.args.get('batch_id')
        if batch_id:
            try:
                batch_id = int(batch_id)
                cursor.execute("""
                    SELECT c.class_id, c.class_name, c.batch_id, c.status, c.created_at, c.updated_at, b.batch_name
                    FROM tbl_classes c
                    LEFT JOIN tbl_batches b ON c.batch_id = b.batch_id
                    WHERE c.batch_id = %s AND c.status = 'active'
                    ORDER BY c.class_name
                """, (batch_id,))
            except (TypeError, ValueError):
                cursor.execute("""
                    SELECT c.class_id, c.class_name, c.batch_id, c.status, c.created_at, c.updated_at, b.batch_name
                    FROM tbl_classes c
                    LEFT JOIN tbl_batches b ON c.batch_id = b.batch_id
                    ORDER BY b.batch_name, c.class_name
                """)
        else:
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
        # Pre-validate duplicate (batch_id, class_name) - do not save if duplicate found
        class_name = (data.get('class_name') or '').strip()
        batch_id = data.get('batch_id')
        if class_name and batch_id is not None:
            cursor.execute(
                "SELECT class_id FROM tbl_classes WHERE batch_id = %s AND LOWER(TRIM(class_name)) = LOWER(%s)",
                (batch_id, class_name)
            )
            if cursor.fetchone():
                cursor.close()
                conn.close()
                return jsonify({"error": "Class name already exists for this batch"}), 400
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


@app.route('/api/classes/<int:class_id>', methods=['GET'])
def get_class(class_id):
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT c.*, b.batch_name FROM tbl_classes c LEFT JOIN tbl_batches b ON c.batch_id = b.batch_id WHERE c.class_id = %s", (class_id,))
        row = cursor.fetchone()
        cursor.close()
        conn.close()
        if not row:
            return jsonify({"error": "Not found"}), 404
        return jsonify(row), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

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
        department_name = (data.get('department_name') or '').strip()
        department_code = (data.get('department_code') or '').strip()
        if department_name and _value_exists(cursor, 'tbl_departments', 'department_name', department_name, 'department_id'):
            cursor.close()
            conn.close()
            return jsonify({"error": "Department name already exists"}), 400
        if department_code and _value_exists(cursor, 'tbl_departments', 'department_code', department_code, 'department_id'):
            cursor.close()
            conn.close()
            return jsonify({"error": "Department code already exists"}), 400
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
        department_name = (data.get('department_name') or '').strip()
        department_code = (data.get('department_code') or '').strip()
        if department_name and _value_exists(cursor, 'tbl_departments', 'department_name', department_name, 'department_id', exclude_id=department_id):
            cursor.close()
            conn.close()
            return jsonify({"error": "Department name already exists"}), 400
        if department_code and _value_exists(cursor, 'tbl_departments', 'department_code', department_code, 'department_id', exclude_id=department_id):
            cursor.close()
            conn.close()
            return jsonify({"error": "Department code already exists"}), 400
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
        semester_number = data.get('semester_number')
        semester_name = (data.get('semester_name') or '').strip()
        if semester_number is not None and _value_exists(cursor, 'tbl_semesters', 'semester_number', semester_number, 'semester_id', case_insensitive=False):
            cursor.close()
            conn.close()
            return jsonify({"error": "Semester number already exists"}), 400
        if semester_name and _value_exists(cursor, 'tbl_semesters', 'semester_name', semester_name, 'semester_id'):
            cursor.close()
            conn.close()
            return jsonify({"error": "Semester name already exists"}), 400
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
        semester_number = data.get('semester_number')
        semester_name = (data.get('semester_name') or '').strip()
        if semester_number is not None and _value_exists(cursor, 'tbl_semesters', 'semester_number', semester_number, 'semester_id', exclude_id=semester_id, case_insensitive=False):
            cursor.close()
            conn.close()
            return jsonify({"error": "Semester number already exists"}), 400
        if semester_name and _value_exists(cursor, 'tbl_semesters', 'semester_name', semester_name, 'semester_id', exclude_id=semester_id):
            cursor.close()
            conn.close()
            return jsonify({"error": "Semester name already exists"}), 400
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

@app.route('/api/admin/semesters/<int:semester_id>/close-attendance', methods=['POST'])
def admin_close_semester_attendance(semester_id):
    """
    Admin endpoint to close attendance for a batch.
    Requires caller to be admin (checked via simple user_type in JSON body).
    """
    try:
        data = request.get_json() or {}
        user_type = (data.get('user_type') or '').lower()
        if user_type != 'admin':
            return jsonify({"error": "Only admin can close semester attendance."}), 403
        conn = get_db_connection()
        cursor = conn.cursor()
        try:
            cursor.execute("SHOW COLUMNS FROM tbl_batches LIKE 'attendance_closed'")
            if not cursor.fetchone():
                cursor.close()
                conn.close()
                return jsonify({"error": "attendance_closed column missing on tbl_batches. Please run: ALTER TABLE tbl_batches ADD COLUMN attendance_closed TINYINT(1) NOT NULL DEFAULT 0;"}), 500
        except Exception as e:
            cursor.close()
            conn.close()
            return jsonify({"error": "Unable to verify attendance_closed column: {}".format(e)}), 500
        # Here semester_id parameter is treated as batch_id for per-batch control
        cursor.execute("UPDATE tbl_batches SET attendance_closed = 1 WHERE batch_id = %s", (semester_id,))
        conn.commit()
        cursor.close()
        conn.close()
        return jsonify({"message": "Semester attendance closed successfully."}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/admin/semesters/<int:semester_id>/open-attendance', methods=['POST'])
def admin_open_semester_attendance(semester_id):
    """
    Admin endpoint to reopen attendance for a batch.
    """
    try:
        data = request.get_json() or {}
        user_type = (data.get('user_type') or '').lower()
        if user_type != 'admin':
            return jsonify({"error": "Only admin can reopen semester attendance."}), 403
        conn = get_db_connection()
        cursor = conn.cursor()
        try:
            cursor.execute("SHOW COLUMNS FROM tbl_batches LIKE 'attendance_closed'")
            if not cursor.fetchone():
                cursor.close()
                conn.close()
        except Exception as e:
            cursor.close()
            conn.close()
            return jsonify({"error": "Unable to verify attendance_closed column: {}".format(e)}), 500
        cursor.execute("UPDATE tbl_batches SET attendance_closed = 0 WHERE batch_id = %s", (semester_id,))
        conn.commit()
        cursor.close()
        conn.close()
        return jsonify({"message": "Semester attendance reopened successfully."}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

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
        program_name = (data.get('program_name') or '').strip()
        program_code = (data.get('program_code') or '').strip()
        if program_name and _value_exists(cursor, 'tbl_programs', 'program_name', program_name, 'program_id'):
            cursor.close()
            conn.close()
            return jsonify({"error": "Program name already exists"}), 400
        if program_code and _value_exists(cursor, 'tbl_programs', 'program_code', program_code, 'program_id'):
            cursor.close()
            conn.close()
            return jsonify({"error": "Program code already exists"}), 400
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
        program_name = (data.get('program_name') or '').strip()
        program_code = (data.get('program_code') or '').strip()
        if program_name and _value_exists(cursor, 'tbl_programs', 'program_name', program_name, 'program_id', exclude_id=program_id):
            cursor.close()
            conn.close()
            return jsonify({"error": "Program name already exists"}), 400
        if program_code and _value_exists(cursor, 'tbl_programs', 'program_code', program_code, 'program_id', exclude_id=program_id):
            cursor.close()
            conn.close()
            return jsonify({"error": "Program code already exists"}), 400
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

@app.route('/api/courses/by-batch/<int:batch_id>', methods=['GET'])
def get_courses_by_batch(batch_id):
    """Get courses for the semester of the given batch. Semester comes from batch (current_semester)."""
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            "SELECT current_semester FROM tbl_batches WHERE batch_id = %s",
            (batch_id,)
        )
        row = cursor.fetchone()
        if not row or not row.get('current_semester'):
            cursor.close()
            conn.close()
            return jsonify([]), 200
        semester_id = row['current_semester']
        cursor.execute("""
            SELECT course_id, course_code, course_title, semester_id, program_id, department_id, status
            FROM tbl_courses
            WHERE semester_id = %s AND status = 'active'
            ORDER BY course_code
        """, (semester_id,))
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
        course_code = (data.get('course_code') or '').strip()
        course_title = (data.get('course_title') or '').strip()
        if course_code and _value_exists(cursor, 'tbl_courses', 'course_code', course_code, 'course_id'):
            cursor.close()
            conn.close()
            return jsonify({"error": "Course code already exists"}), 400
        if course_title and _value_exists(cursor, 'tbl_courses', 'course_title', course_title, 'course_id'):
            cursor.close()
            conn.close()
            return jsonify({"error": "Course title already exists"}), 400
        cursor.execute(
            "INSERT INTO tbl_courses (program_id, semester_id, department_id, course_code, course_title, course_type, theory_hours, practical_hours, description, status) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
            (
                data['program_id'],
                data['semester_id'],
                data['department_id'],
                data['course_code'],
                data['course_title'],
                data['course_type'],
                data.get('theory_hours', 0),
                data.get('practical_hours', 0),
                data.get('description'),
                data.get('status', 'active')
            )
        )
        conn.commit()
        cursor.execute("SELECT * FROM tbl_courses WHERE course_id = LAST_INSERT_ID()")
        new_record = cursor.fetchone()
        cursor.close()
        conn.close()
        return jsonify(new_record), 201
    except Exception as e:
        return jsonify({"error": str(e)}), 400


@app.route('/api/courses/<int:course_id>', methods=['GET'])
def get_course(course_id):
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT c.*, p.program_name, s.semester_name, d.department_name
            FROM tbl_courses c 
            LEFT JOIN tbl_programs p ON c.program_id = p.program_id 
            LEFT JOIN tbl_semesters s ON c.semester_id = s.semester_id 
            LEFT JOIN tbl_departments d ON c.department_id = d.department_id 
            WHERE c.course_id = %s
        """, (course_id,))
        row = cursor.fetchone()
        cursor.close()
        conn.close()
        if not row:
            return jsonify({"error": "Not found"}), 404
        return jsonify(row), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/courses/<int:course_id>', methods=['PUT'])
def update_course(course_id):
    try:
        data = request.get_json()
        conn = get_db_connection()
        cursor = conn.cursor()
        course_code = (data.get('course_code') or '').strip()
        course_title = (data.get('course_title') or '').strip()
        if course_code and _value_exists(cursor, 'tbl_courses', 'course_code', course_code, 'course_id', exclude_id=course_id):
            cursor.close()
            conn.close()
            return jsonify({"error": "Course code already exists"}), 400
        if course_title and _value_exists(cursor, 'tbl_courses', 'course_title', course_title, 'course_id', exclude_id=course_id):
            cursor.close()
            conn.close()
            return jsonify({"error": "Course title already exists"}), 400
        cursor.execute(
            "UPDATE tbl_courses SET program_id=%s, semester_id=%s, department_id=%s, course_code=%s, course_title=%s, course_type=%s, theory_hours=%s, practical_hours=%s, description=%s, status=%s WHERE course_id=%s",
            (
                data['program_id'],
                data['semester_id'],
                data['department_id'],
                data['course_code'],
                data['course_title'],
                data['course_type'],
                data.get('theory_hours', 0),
                data.get('practical_hours', 0),
                data.get('description'),
                data.get('status', 'active'),
                course_id
            )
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

        # Pre-validate duplicates before any insert - do not save if duplicate found
        employee_id = (data.get('employee_id') or '').strip()
        email = (data.get('email') or '').strip()
        if employee_id and _value_exists(cursor, 'tbl_faculty', 'employee_id', employee_id, 'faculty_id'):
            cursor.close()
            conn.close()
            return jsonify({"error": "Employee ID already exists"}), 400
        if email and _value_exists(cursor, 'tbl_faculty', 'email', email, 'faculty_id'):
            cursor.close()
            conn.close()
            return jsonify({"error": "Email already exists for another faculty"}), 400
        if email and _value_exists(cursor, 'tbl_login', 'user_name', email, 'login_id'):
            cursor.close()
            conn.close()
            return jsonify({"error": "Email already exists as login username"}), 400

        new_record, username, password, login_created = _create_faculty_record(conn, cursor, data)
        if new_record and login_created and username:
            try:
                full_name = f"{new_record.get('first_name') or ''} {new_record.get('last_name') or ''}".strip() or "Faculty Member"
                _send_faculty_welcome_email(full_name, username, password)
            except Exception as mail_exc:
                print("Failed to send faculty welcome email:", mail_exc)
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
def _ensure_students_class_id(cursor):
    """Add class_id column to tbl_students if it does not exist (for existing databases)."""
    try:
        cursor.execute("SHOW COLUMNS FROM tbl_students LIKE 'class_id'")
        if cursor.fetchone() is None:
            cursor.execute("ALTER TABLE tbl_students ADD COLUMN class_id INT NULL AFTER batch_id")
    except Exception as e:
        print("_ensure_students_class_id:", e)

@app.route('/api/students', methods=['GET'])
def get_students():
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        _ensure_students_class_id(cursor)
        query = """
            SELECT s.student_id, s.batch_id, s.class_id, s.program_id, s.current_semester,
                   s.enrollment_number, s.first_name, s.last_name, s.email, s.phone,
                   s.date_of_birth, s.gender, s.admission_date, s.status, s.created_at, s.updated_at,
                   b.batch_name, p.program_name, sem.semester_name,
                   cl.class_name
            FROM tbl_students s
            LEFT JOIN tbl_batches b ON s.batch_id = b.batch_id
            LEFT JOIN tbl_programs p ON s.program_id = p.program_id
            LEFT JOIN tbl_semesters sem ON s.current_semester = sem.semester_id
            LEFT JOIN tbl_classes cl ON s.class_id = cl.class_id
        """
        batch_id_param = request.args.get('batch_id')
        class_id_param = request.args.get('class_id')
        faculty_id_param = request.args.get('faculty_id')
        params = []
        conditions = []

        # If faculty_id is provided (batch coordinator/staff), restrict strictly to their coordinated class
        if faculty_id_param:
            try:
                fid = int(faculty_id_param)
            except (TypeError, ValueError):
                fid = None
            if fid:
                cursor.execute(
                    """
                    SELECT batch_id, class_id
                    FROM tbl_batch_coordinator_allocation
                    WHERE faculty_id = %s AND status = 'active'
                    LIMIT 1
                    """,
                    (fid,),
                )
                coord = cursor.fetchone()
                if coord and coord.get('class_id'):
                    conditions.append("s.class_id = %s")
                    params.append(coord.get('class_id'))
                if coord and coord.get('batch_id'):
                    conditions.append("s.batch_id = %s")
                    params.append(coord.get('batch_id'))
        else:
            if batch_id_param:
                try:
                    batch_id_val = int(batch_id_param)
                    conditions.append("s.batch_id = %s")
                    params.append(batch_id_val)
                except (TypeError, ValueError):
                    pass
            if class_id_param:
                try:
                    cid = int(class_id_param)
                    conditions.append("s.class_id = %s")
                    params.append(cid)
                except (TypeError, ValueError):
                    pass

        if conditions:
            query += " WHERE " + " AND ".join(conditions) + " AND s.status = 'active'"
        else:
            query += " WHERE s.status = 'active'"
        query += " ORDER BY s.enrollment_number"
        cursor.execute(query, params)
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
        _ensure_students_class_id(cursor)

        # Pre-validate duplicates before any insert - do not save if duplicate found
        enrollment = (data.get('enrollment_number') or '').strip()
        email = (data.get('email') or '').strip()
        if enrollment and _value_exists(cursor, 'tbl_students', 'enrollment_number', enrollment, 'student_id'):
            cursor.close()
            conn.close()
            return jsonify({"error": "Enrollment number already exists"}), 400
        if email and _value_exists(cursor, 'tbl_students', 'email', email, 'student_id'):
            cursor.close()
            conn.close()
            return jsonify({"error": "Email already exists for another student"}), 400
        if email and _value_exists(cursor, 'tbl_login', 'user_name', email, 'login_id'):
            cursor.close()
            conn.close()
            return jsonify({"error": "Email already exists as login username"}), 400

        class_id = data.get('class_id')
        if class_id == '' or class_id is None:
            class_id = None
        else:
            try:
                class_id = int(class_id)
            except (TypeError, ValueError):
                class_id = None

        try:
            cursor.execute(
                "INSERT INTO tbl_students (batch_id, class_id, program_id, current_semester, enrollment_number, first_name, last_name, email, phone, date_of_birth, gender, admission_date, status) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)",
                (data['batch_id'], class_id, data['program_id'], data['current_semester'], data['enrollment_number'], data['first_name'], data['last_name'], data['email'], data.get('phone'), data.get('date_of_birth'), data.get('gender'), data['admission_date'], data.get('status', 'active'))
            )
            cursor.execute("SELECT * FROM tbl_students WHERE student_id = LAST_INSERT_ID()")
            new_record = cursor.fetchone()
            username = data.get('email', '').strip()
            password = generate_random_password()
            login_created = False
            if new_record and username:
                cursor.execute(
                    "INSERT INTO tbl_login (user_name, user_type, user_id, password, status) VALUES (%s, %s, %s, %s, %s)",
                    (username, 'student', new_record['student_id'], password, 1)
                )
                login_created = True
            conn.commit()
        except Exception:
            conn.rollback()
            raise

        email_sent = False
        email_error = None
        if new_record and login_created and username:
            full_name = f"{new_record.get('first_name') or ''} {new_record.get('last_name') or ''}".strip() or "Student"
            subject = "Your Student Login Details - Attendance Management System"
            body = (
                f"Dear {full_name},\n\n"
                "An account has been created for you in the Attendance Management System.\n\n"
                f"Login URL: http://localhost:5176/\n"
                f"Username: {username}\n"
                f"Password: {password}\n\n"
                "Please log in and change your password after first login.\n\n"
                "Regards,\n"
                "Attendance Management System"
            )
            email_sent = send_email(subject, body, [username])
            if not email_sent:
                email_error = _last_email_error or "Unknown error"
                print(f"[Email] Student welcome email failed for {username}: {email_error}")

        cursor.close()
        conn.close()
        resp = dict(new_record) if new_record else {}
        resp['email_sent'] = email_sent
        if email_error:
            resp['email_error'] = email_error
        return jsonify(resp), 201
    except Exception as e:
        return jsonify({"error": str(e)}), 400

@app.route('/api/students/<int:student_id>', methods=['PUT'])
def update_student(student_id):
    try:
        data = request.get_json()
        conn = get_db_connection()
        cursor = conn.cursor()
        _ensure_students_class_id(cursor)
        class_id = data.get('class_id')
        if class_id == '' or class_id is None:
            class_id = None
        else:
            try:
                class_id = int(class_id)
            except (TypeError, ValueError):
                class_id = None
        cursor.execute(
            "UPDATE tbl_students SET batch_id=%s, class_id=%s, program_id=%s, current_semester=%s, enrollment_number=%s, first_name=%s, last_name=%s, email=%s, phone=%s, date_of_birth=%s, gender=%s, admission_date=%s, status=%s WHERE student_id=%s",
            (data['batch_id'], class_id, data['program_id'], data['current_semester'], data['enrollment_number'], data['first_name'], data['last_name'], data['email'], data.get('phone'), data.get('date_of_birth'), data.get('gender'), data['admission_date'], data.get('status', 'active'), student_id)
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


STUDENT_BULK_HEADERS = {
    'enrollment number': 'Enrollment Number',
    'enrollment_number': 'Enrollment Number',
    'register number': 'Enrollment Number',
    'register_number': 'Enrollment Number',
    'first name': 'First Name',
    'first_name': 'First Name',
    'last name': 'Last Name',
    'last_name': 'Last Name',
    'batch': 'Batch',
    'batch name': 'Batch',
    'batch_name': 'Batch',
    'program': 'Program',
    'program name': 'Program',
    'program_name': 'Program',
    'class': 'Class',
    'class name': 'Class',
    'class_name': 'Class',
    'email': 'Email',
    'phone': 'Phone',
    'date of birth': 'Date of Birth',
    'date_of_birth': 'Date of Birth',
    'dob': 'Date of Birth',
    'gender': 'Gender',
    'status': 'Status',
    'admission date': 'Admission Date',
    'admission_date': 'Admission Date',
}


def _parse_student_bulk_rows(raw, filename):
    """Parse CSV or Excel into list of dicts with normalized keys. Returns list of {row_number, data, raw}."""
    filename_lower = (filename or '').lower()
    rows = []

    if filename_lower.endswith('.csv'):
        try:
            text = raw.decode('utf-8-sig')
        except Exception:
            text = raw.decode('latin-1')
        reader = csv.DictReader(io.StringIO(text))
        fieldnames = reader.fieldnames or []
        header_map = {}
        for f in fieldnames:
            key = (str(f).strip().lower() if f else '')
            canonical = STUDENT_BULK_HEADERS.get(key)
            if canonical:
                header_map[f] = canonical
        for idx, csv_row in enumerate(reader, start=2):
            normalized = {}
            for raw_key, raw_value in csv_row.items():
                canonical = header_map.get(raw_key)
                if canonical:
                    val = (raw_value or '').strip()
                    if isinstance(raw_value, (datetime, date)):
                        val = raw_value.date().isoformat() if hasattr(raw_value, 'date') else str(raw_value)
                    normalized[canonical] = val
            if not any((v or '').strip() for v in normalized.values()):
                continue
            row_dict = {k: (csv_row.get(k) or '').strip() for k in csv_row}
            rows.append({"row_number": idx, "data": normalized, "raw": row_dict})
    else:
        try:
            workbook = openpyxl.load_workbook(io.BytesIO(raw), data_only=True)
        except (KeyError, OSError, zipfile.BadZipFile, IOError) as e:
            err_msg = str(e)
            if "Content_Types" in err_msg or "archive" in err_msg.lower() or "BadZipFile" in err_msg or "zip" in err_msg.lower():
                # Fallback: try parsing as CSV (file may be CSV with wrong extension)
                try:
                    text = raw.decode('utf-8-sig')
                except Exception:
                    try:
                        text = raw.decode('latin-1')
                    except Exception:
                        raise ValueError(
                            "Invalid Excel file. Please save your file as CSV (File > Save As > CSV) and upload that."
                        )
                reader = csv.DictReader(io.StringIO(text))
                fieldnames = reader.fieldnames or []
                header_map = {}
                for f in fieldnames:
                    key = (str(f).strip().lower() if f else '')
                    canonical = STUDENT_BULK_HEADERS.get(key)
                    if canonical:
                        header_map[f] = canonical
                for idx, csv_row in enumerate(reader, start=2):
                    normalized = {}
                    for raw_key, raw_value in csv_row.items():
                        canonical = header_map.get(raw_key)
                        if canonical:
                            val = (raw_value or '').strip()
                            if isinstance(raw_value, (datetime, date)):
                                val = raw_value.date().isoformat() if hasattr(raw_value, 'date') else str(raw_value)
                            normalized[canonical] = val
                    if not any((v or '').strip() for v in normalized.values()):
                        continue
                    row_dict = {k: (csv_row.get(k) or '').strip() for k in csv_row}
                    rows.append({"row_number": idx, "data": normalized, "raw": row_dict})
                return rows
            raise ValueError(f"Could not read Excel file: {err_msg}")
        sheet = workbook.active
        header_row = next(sheet.iter_rows(min_row=1, max_row=1, values_only=True), None)
        if not header_row:
            raise ValueError("The uploaded file must contain a header row.")
        canonical_list = []
        for h in header_row:
            key = (str(h).strip().lower() if h else '')
            canonical_list.append(STUDENT_BULK_HEADERS.get(key))
        for idx, row_cells in enumerate(sheet.iter_rows(min_row=2, values_only=True), start=2):
            normalized = {}
            raw_dict = {}
            for col_idx, cell_value in enumerate(row_cells):
                if col_idx >= len(header_row):
                    break
                orig_header = str(header_row[col_idx] or '').strip()
                canonical = canonical_list[col_idx] if col_idx < len(canonical_list) else None
                val = _normalize_bulk_cell(cell_value)
                if orig_header:
                    raw_dict[orig_header] = val
                if canonical:
                    normalized[canonical] = val
            if not any((str(v).strip() if v is not None else '') for v in normalized.values()):
                continue
            rows.append({"row_number": idx, "data": normalized, "raw": raw_dict})
    return rows


def _parse_date_safe(val):
    """Parse date string (YYYY-MM-DD, DD/MM/YYYY, etc.) to date or None."""
    if not val or not str(val).strip():
        return None
    val = str(val).strip()
    for fmt in ('%Y-%m-%d', '%d/%m/%Y', '%d-%m-%Y', '%m/%d/%Y'):
        try:
            return datetime.strptime(val, fmt).date()
        except ValueError:
            continue
    return None


@app.route('/api/students/bulk-upload', methods=['POST'])
def students_bulk_upload():
    """
    Bulk upload students from CSV or Excel file.
    Expected columns: Enrollment Number, First Name, Last Name, Batch, Program,
    Class (optional), Email, Phone, Date of Birth, Gender, Status.
    Batch, Program, Class are mapped to IDs by name from master tables.
    """
    upload = request.files.get('file')
    if not upload or not upload.filename:
        return jsonify({"error": "No file uploaded"}), 400

    try:
        raw = upload.read()
        rows = _parse_student_bulk_rows(raw, upload.filename)
        total_rows = len(rows)
        if total_rows == 0:
            return jsonify({
                "total_rows": 0,
                "inserted": 0,
                "failed": 0,
                "error_rows": []
            }), 200

        conn = get_db_connection()
        cursor = conn.cursor()
        _ensure_students_class_id(cursor)

        cursor.execute("SELECT program_id, program_name, department_id FROM tbl_programs")
        prog_rows = cursor.fetchall()
        prog_by_name = {}
        for r in prog_rows:
            key = (r.get('program_name') or '').strip().lower()
            prog_by_name.setdefault(key, []).append(r)

        cursor.execute("SELECT batch_id, batch_name, program_id, department_id, current_semester FROM tbl_batches")
        batch_rows = cursor.fetchall()
        batch_by_name = {}
        for r in batch_rows:
            key = (r.get('batch_name') or '').strip().lower()
            batch_by_name.setdefault(key, []).append(r)

        cursor.execute("SELECT class_id, class_name, batch_id FROM tbl_classes")
        class_rows = cursor.fetchall()
        class_by_name = {}
        for r in class_rows:
            key = (r.get('class_name') or '').strip().lower()
            class_by_name.setdefault(key, []).append(r)

        cursor.execute("SELECT semester_id FROM tbl_semesters ORDER BY semester_id ASC LIMIT 1")
        default_sem_row = cursor.fetchone()
        default_semester = default_sem_row.get('semester_id') if default_sem_row else 1

        inserted = 0
        error_rows = []

        for entry in rows:
            idx = entry['row_number']
            d = entry['data']
            row_raw = entry.get('raw') or d

            enrollment_no = (d.get('Enrollment Number') or '').strip()
            fn = (d.get('First Name') or '').strip()
            ln = (d.get('Last Name') or '').strip()
            batch_name = (d.get('Batch') or '').strip()
            prog_name = (d.get('Program') or '').strip()
            class_name = (d.get('Class') or '').strip()
            email = (d.get('Email') or '').strip()
            phone = (d.get('Phone') or '').strip() or None
            dob_str = (d.get('Date of Birth') or '').strip() or None
            gender_raw = (d.get('Gender') or '').strip() or None
            status_raw = (d.get('Status') or 'active').strip().lower() or 'active'
            admission_str = (d.get('Admission Date') or '').strip() or None

            problems = []
            if not enrollment_no:
                problems.append("Enrollment Number is required")
            if not fn:
                problems.append("First Name is required")
            if not ln:
                problems.append("Last Name is required")
            if not email:
                problems.append("Email is required")
            if not batch_name:
                problems.append("Batch is required")
            if not prog_name:
                problems.append("Program is required")

            prog_id = None
            if prog_name:
                candidates = prog_by_name.get(prog_name.lower(), [])
                if not candidates:
                    problems.append(f"Program '{prog_name}' not found")
                else:
                    prog_id = candidates[0].get('program_id')

            batch_id = None
            current_semester = default_semester
            if batch_name:
                b_candidates = batch_by_name.get(batch_name.lower(), [])
                if prog_id:
                    b_candidates = [b for b in b_candidates if b.get('program_id') == prog_id]
                if not b_candidates:
                    problems.append(f"Batch '{batch_name}' not found" + (f" for program '{prog_name}'" if prog_name else ""))
                else:
                    batch_id = b_candidates[0].get('batch_id')
                    bs = b_candidates[0].get('current_semester')
                    if bs is not None:
                        current_semester = bs

            class_id = None
            if class_name:
                c_candidates = class_by_name.get(class_name.lower(), [])
                if batch_id:
                    c_candidates = [c for c in c_candidates if c.get('batch_id') == batch_id]
                if not c_candidates:
                    problems.append(f"Class '{class_name}' not found" + (f" for batch '{batch_name}'" if batch_name else ""))
                else:
                    class_id = c_candidates[0].get('class_id')

            gender = None
            if gender_raw:
                g = gender_raw.strip().lower()
                if g in ('male', 'female', 'other'):
                    gender = gender_raw.strip()
                else:
                    problems.append(f"Gender must be Male, Female, or Other (got '{gender_raw}')")

            status = 'active'
            if status_raw in ('active', 'inactive', 'graduated', 'dropped'):
                status = status_raw
            elif status_raw:
                problems.append(f"Status must be active, inactive, graduated, or dropped (got '{status_raw}')")

            date_of_birth = _parse_date_safe(dob_str)
            admission_date = _parse_date_safe(admission_str) or date.today()

            if problems:
                error_rows.append({
                    "row_number": idx,
                    "reason": "; ".join(problems),
                    "data": dict(d)
                })
                continue

            # Pre-validate duplicates - do not save if duplicate found
            if enrollment_no and _value_exists(cursor, 'tbl_students', 'enrollment_number', enrollment_no, 'student_id'):
                error_rows.append({
                    "row_number": idx,
                    "reason": "Enrollment number already exists",
                    "data": dict(d)
                })
                continue
            if email and _value_exists(cursor, 'tbl_students', 'email', email, 'student_id'):
                error_rows.append({
                    "row_number": idx,
                    "reason": "Email already exists for another student",
                    "data": dict(d)
                })
                continue
            if email and _value_exists(cursor, 'tbl_login', 'user_name', email, 'login_id'):
                error_rows.append({
                    "row_number": idx,
                    "reason": "Email already exists as login username",
                    "data": dict(d)
                })
                continue

            try:
                cursor.execute(
                    """
                    INSERT INTO tbl_students (
                        batch_id, class_id, program_id, current_semester,
                        enrollment_number, first_name, last_name, email, phone,
                        date_of_birth, gender, admission_date, status
                    ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    """,
                    (
                        batch_id,
                        class_id,
                        prog_id,
                        current_semester,
                        enrollment_no,
                        fn,
                        ln,
                        email,
                        phone,
                        date_of_birth,
                        gender,
                        admission_date,
                        status
                    )
                )
                student_id = cursor.lastrowid

                # Create login and send email (same as single student creation)
                password = generate_random_password()
                login_created = False
                try:
                    cursor.execute(
                        "INSERT INTO tbl_login (user_name, user_type, user_id, password, status) VALUES (%s, %s, %s, %s, %s)",
                        (email, 'student', student_id, password, 1)
                    )
                    conn.commit()
                    login_created = True
                except pymysql.IntegrityError as ie:
                    try:
                        conn.rollback()
                    except Exception:
                        pass
                    error_rows.append({
                        "row_number": idx,
                        "reason": "Login creation failed (email may already be in use for another account)",
                        "data": dict(d)
                    })
                    continue

                if login_created and email:
                    try:
                        full_name = f"{fn} {ln}".strip() or "Student"
                        subject = "Your Student Login Details - Attendance Management System"
                        body = (
                            f"Dear {full_name},\n\n"
                            "An account has been created for you in the Attendance Management System.\n\n"
                            "Login URL: http://localhost:5176/\n"
                            f"Username: {email}\n"
                            f"Password: {password}\n\n"
                            "Please log in and change your password after first login.\n\n"
                            "Regards,\n"
                            "Attendance Management System"
                        )
                        send_email(subject, body, [email])
                    except Exception as mail_exc:
                        print("Failed to send student welcome email:", mail_exc)

                inserted += 1
            except Exception as ins_err:
                try:
                    conn.rollback()
                except Exception:
                    pass
                err_msg = str(ins_err)
                if 'Duplicate entry' in err_msg or 'unique' in err_msg.lower():
                    error_rows.append({
                        "row_number": idx,
                        "reason": f"Duplicate enrollment number or email: {err_msg[:100]}",
                        "data": dict(d)
                    })
                else:
                    error_rows.append({
                        "row_number": idx,
                        "reason": f"Insert failed: {err_msg}",
                        "data": dict(d)
                    })
            else:
                conn.commit()

        cursor.close()
        conn.close()

        failed_count = len(error_rows)
        return jsonify({
            "total_rows": int(total_rows),
            "inserted": int(inserted),
            "failed": int(failed_count),
            "error_rows": error_rows
        }), 200
    except ValueError as ve:
        return jsonify({"error": str(ve)}), 400
    except Exception as e:
        return jsonify({"error": str(e)}), 500


CANONICAL_FACULTY_HEADERS = {
    'employee id': 'employee_id',
    'employee_id': 'employee_id',
    'first name': 'first_name',
    'first_name': 'first_name',
    'last name': 'last_name',
    'last_name': 'last_name',
    'email': 'email',
    'phone': 'phone',
    'phone number': 'phone',
    'department name': 'department_name',
    'department': 'department_name',
    'dept name': 'department_name',
    'designation': 'designation',
    'qualification': 'qualification',
    'specialization': 'specialization',
    'date of joining': 'date_of_joining',
    'date_of_joining': 'date_of_joining',
    'joining date': 'date_of_joining',
    'date of leaving': 'date_of_leaving',
    'date_of_leaving': 'date_of_leaving',
    'status': 'status'
}


def _normalize_bulk_cell(value):
    if value is None:
        return ''
    if isinstance(value, datetime):
        return value.date().isoformat()
    if isinstance(value, date):
        return value.isoformat()
    return str(value).strip()


@app.route('/api/faculty/bulk-upload', methods=['POST'])
def faculty_bulk_upload():
    upload = request.files.get('file')
    if not upload or not upload.filename:
        return jsonify({"error": "No file uploaded"}), 400

    raw = upload.read()
    filename = (upload.filename or '').lower()
    rows = []
    try:
        if filename.endswith('.csv'):
            try:
                text = raw.decode('utf-8-sig')
            except Exception:
                text = raw.decode('latin-1')
            reader = csv.DictReader(io.StringIO(text))
            fieldnames = reader.fieldnames or []
            header_map = {field: CANONICAL_FACULTY_HEADERS.get(field.strip().lower(), None) for field in fieldnames}
            for idx, csv_row in enumerate(reader, start=2):
                normalized = {}
                for raw_key, raw_value in csv_row.items():
                    canonical = header_map.get(raw_key)
                    if not canonical:
                        continue
                    normalized[canonical] = (raw_value or '').strip()
                if not any((value or '').strip() for value in normalized.values()):
                    continue
                rows.append({"row_number": idx, "data": normalized, "raw": normalized.copy()})
        else:
            workbook = openpyxl.load_workbook(io.BytesIO(raw), data_only=True)
            sheet = workbook.active
            header_row = next(sheet.iter_rows(min_row=1, max_row=1, values_only=True), None)
            if not header_row:
                raise ValueError("The uploaded file must contain a header row.")
            canonical_headers = []
            for header in header_row:
                normalized_header = (str(header).strip().lower() if header else '')
                canonical_headers.append(CANONICAL_FACULTY_HEADERS.get(normalized_header))
            for idx, row_cells in enumerate(sheet.iter_rows(min_row=2, values_only=True), start=2):
                normalized = {}
                for col_index, cell_value in enumerate(row_cells):
                    if col_index >= len(canonical_headers):
                        continue
                    key = canonical_headers[col_index]
                    if not key:
                        continue
                    normalized_value = _normalize_bulk_cell(cell_value)
                    normalized[key] = normalized_value
                if not any(normalized.values()):
                    continue
                rows.append({"row_number": idx, "data": normalized, "raw": normalized.copy()})
    except Exception as parse_err:
        return jsonify({"error": f"Failed to parse file: {parse_err}"}), 400

    total_rows = len(rows)
    if total_rows == 0:
        return jsonify({"total_rows": 0, "inserted": 0, "failed": 0, "error_rows": []}), 200

    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT department_id, department_name FROM tbl_departments")
    dept_map = { (r.get('department_name') or '').strip().lower(): r.get('department_id') for r in cursor.fetchall() }

    inserted = 0
    error_rows = []

    for entry in rows:
        idx = entry['row_number']
        row_data = entry['data']
        raw_data = entry.get('raw') or row_data

        employee_id = (row_data.get('employee_id') or '').strip()
        first_name = (row_data.get('first_name') or '').strip()
        last_name = (row_data.get('last_name') or '').strip()
        email = (row_data.get('email') or '').strip()
        dept_name = (row_data.get('department_name') or '').strip()
        designation = (row_data.get('designation') or 'Lecturer').strip()
        qualification = (row_data.get('qualification') or '').strip()
        specialization = (row_data.get('specialization') or '').strip()
        phone = (row_data.get('phone') or '').strip()
        doj = (row_data.get('date_of_joining') or '').strip()
        dol = (row_data.get('date_of_leaving') or '').strip()
        status = (row_data.get('status') or 'active').strip().lower() or 'active'

        problems = []
        if not employee_id:
            problems.append("Employee ID is required")
        if not first_name:
            problems.append("First Name is required")
        if not last_name:
            problems.append("Last Name is required")
        if not email:
            problems.append("Email is required")
        if not doj:
            problems.append("Date of Joining is required")

        dept_id = None
        if dept_name:
            dept_id = dept_map.get(dept_name.lower())
            if not dept_id:
                problems.append(f"Department '{dept_name}' not found")
        else:
            problems.append("Department Name is required")

        if problems:
            error_rows.append({
                "row_number": idx,
                "reason": "; ".join(problems),
                "data": raw_data
            })
            continue

        # Pre-validate duplicates - do not save if duplicate found
        if employee_id and _value_exists(cursor, 'tbl_faculty', 'employee_id', employee_id, 'faculty_id'):
            error_rows.append({
                "row_number": idx,
                "reason": "Employee ID already exists",
                "data": raw_data
            })
            continue
        if email and _value_exists(cursor, 'tbl_faculty', 'email', email, 'faculty_id'):
            error_rows.append({
                "row_number": idx,
                "reason": "Email already exists for another faculty",
                "data": raw_data
            })
            continue
        if email and _value_exists(cursor, 'tbl_login', 'user_name', email, 'login_id'):
            error_rows.append({
                "row_number": idx,
                "reason": "Email already exists as login username",
                "data": raw_data
            })
            continue

        payload = {
            "department_id": dept_id,
            "employee_id": employee_id,
            "first_name": first_name,
            "last_name": last_name,
            "email": email,
            "phone": phone or None,
            "designation": designation or 'Lecturer',
            "qualification": qualification or None,
            "specialization": specialization or None,
            "date_of_joining": doj,
            "date_of_leaving": dol or None,
            "status": status
        }

        try:
            new_record, username, password, login_created = _create_faculty_record(conn, cursor, payload)
            if new_record:
                inserted += 1
                if login_created and username:
                    try:
                        full_name = f"{new_record.get('first_name') or ''} {new_record.get('last_name') or ''}".strip() or "Faculty Member"
                        _send_faculty_welcome_email(full_name, username, password)
                    except Exception as mail_exc:
                        print("Failed to send faculty welcome email:", mail_exc)
            else:
                error_rows.append({
                    "row_number": idx,
                    "reason": "Record insertion failed",
                    "data": raw_data
                })
        except pymysql.IntegrityError as ins_err:
            conn.rollback()
            error_rows.append({
                "row_number": idx,
                "reason": f"Database error: {ins_err}",
                "data": raw_data
            })
        except Exception as exc:
            conn.rollback()
            error_rows.append({
                "row_number": idx,
                "reason": str(exc),
                "data": raw_data
            })

    cursor.close()
    conn.close()

    return jsonify({
        "total_rows": total_rows,
        "inserted": inserted,
        "failed": len(error_rows),
        "error_rows": error_rows
    }), 200

MENU_CONFIG = {
    'admin': [
            {"id": 1, "name": "academic", "label": "Academic", "icon": "FiCalendar", "route": "/academic", "order": 1, "submenus": []},
        {"id": 3, "name": "department", "label": "Department", "icon": "FiGrid", "route": "/department", "order": 2, "submenus": []},
        {"id": 5, "name": "program", "label": "Program", "icon": "FiBookOpen", "route": "/program", "order": 3, "submenus": []},
            {"id": 4, "name": "semester", "label": "Semester", "icon": "FiLayers", "route": "/semester", "order": 4, "submenus": []},
        {"id": 6, "name": "course", "label": "Course", "icon": "FiBook", "route": "/course", "order": 5, "submenus": []},
        {"id": 2, "name": "batch", "label": "Batch", "icon": "FiUsers", "route": "/batch", "order": 6, "submenus": []},
        {"id": 21, "name": "class", "label": "Classes", "icon": "FiGrid", "route": "/class", "order": 7, "submenus": []},
        {"id": 7, "name": "faculty", "label": "Faculty", "icon": "FiUserCheck", "route": "/faculty", "order": 8, "submenus": []},
        {"id": 8, "name": "student", "label": "Student", "icon": "FiUsers", "route": "/student", "order": 9, "submenus": []},
        {"id": 9, "name": "allocation", "label": "Allocation", "icon": "FiCopy", "route": "/allocation", "order": 10, "submenus": [
                {"id": 91, "name": "faculty_course", "label": "Faculty Course", "icon": "FiLink", "route": "/allocation/faculty-course", "order": 1},
                {"id": 92, "name": "batch_coordinator", "label": "Batch Coordinator", "icon": "FiUserPlus", "route": "/allocation/batch-coordinator", "order": 2}
            ]},
        {"id": 10, "name": "timetable", "label": "Timetable", "icon": "FiClock", "route": "/timetable", "order": 11, "submenus": []},
        {"id": 11, "name": "attendance", "label": "Attendance Management", "icon": "FiCheckSquare", "route": "/attendance", "order": 12, "submenus": [
            {"id":1111, "name":"mark_attendance", "label":"Mark Attendance", "icon":"FiCheckSquare", "route":"/attendance", "order":1},
            {"id":1114, "name":"day_subject_attendance", "label":"Day Subject Attendance", "icon":"FiCalendar", "route":"/attendance/day-subject-attendance", "order":2},
            {"id":1112, "name":"attendance_report", "label":"Attendance Report", "icon":"FiBarChart2", "route":"/reports/attendance", "order":3},
            {"id":1113, "name":"compensatory", "label":"Compensatory Classes", "icon":"FiRepeat", "route":"/admin/compensatory", "order":4}
        ]},
        {"id": 12, "name": "leave", "label": "Leave", "icon": "FiFileText", "route": "/leave", "order": 13, "submenus": [
            {"id": 121, "name": "sick_leave", "label": "Sick Leave", "icon": "FiThermometer", "route": "/leave", "order": 1},
            {"id": 122, "name": "cocurricular_leave", "label": "Co-curricular Leave", "icon": "FiAward", "route": "/leave/co-curricular", "order": 2}
        ]},
        {"id": 13, "name": "reports", "label": "Report and Analytics", "icon": "FiBarChart2", "route": "/reports", "order": 14, "submenus": [
            {"id": 131, "name": "attendance_report", "label": "Attendance", "icon": "FiCheckSquare", "route": "/reports/attendance", "order": 1},
            {"id": 132, "name": "attendance_reopen_requests", "label": "Reopen Requests", "icon": "FiRefreshCw", "route": "/admin/reopen-requests", "order": 2},
            {"id": 133, "name": "attendance_edit_logs", "label": "Edit Logs", "icon": "FiClock", "route": "/admin/edit-logs", "order": 3},
            {"id": 134, "name": "attendance_sessions", "label": "Manage Sessions", "icon": "FiLock", "route": "/admin/sessions", "order": 4}
        ]},
    ],
    'teacher': [
        {"id": 1, "name": "attendance", "label": "Attendance", "icon": "FiCheckSquare", "route": "/attendance", "order": 1, "submenus": [
            {"id":2111, "name":"mark_attendance", "label":"Mark Attendance", "icon":"FiCheckSquare", "route":"/attendance", "order":1},
            {"id":2112, "name":"my_attendance", "label":"My Attendance", "icon":"FiClock", "route":"/attendance/my", "order":2},
            {"id":2113, "name":"compensatory", "label":"Compensatory Classes", "icon":"FiRepeat", "route":"/compensatory", "order":3}
        ]},
        {"id": 2, "name": "leave", "label": "Leave", "icon": "FiFileText", "route": "/leave", "order": 2, "submenus": []},
        {"id": 3, "name": "reports", "label": "Report and Analytics", "icon": "FiBarChart2", "route": "/reports", "order": 3, "submenus": []},
    ],
    'staff': [
        {"id": 21, "name": "attendance", "label": "Attendance", "icon": "FiCheckSquare", "route": "/attendance", "order": 1, "submenus": []},
        {"id": 22, "name": "leave", "label": "Leave", "icon": "FiFileText", "route": "/leave", "order": 2, "submenus": [
            {"id": 221, "name": "sick_leave", "label": "Sick Leave", "icon": "FiThermometer", "route": "/leave", "order": 1},
            {"id": 222, "name": "cocurricular_leave", "label": "Co-curricular Leave", "icon": "FiAward", "route": "/leave/co-curricular", "order": 2}
        ]},
        {"id": 23, "name": "student", "label": "Student List", "icon": "FiUsers", "route": "/student", "order": 3, "submenus": []},
        {"id": 25, "name": "course", "label": "Course", "icon": "FiBook", "route": "/course", "order": 4, "submenus": []},
        {"id": 26, "name": "batch", "label": "Batch", "icon": "FiUsers", "route": "/batch", "order": 5, "submenus": []},
        {"id": 27, "name": "class", "label": "Classes", "icon": "FiGrid", "route": "/class", "order": 6, "submenus": []},
        {"id": 28, "name": "timetable", "label": "Timetable", "icon": "FiClock", "route": "/timetable", "order": 7, "submenus": []},
    ],
    'student': [
        {"id": 31, "name": "period", "label": "Period", "icon": "FiClock", "route": "/timetable", "order": 1, "submenus": []},
        {"id": 32, "name": "leave", "label": "Leave", "icon": "FiFileText", "route": "/leave", "order": 2, "submenus": [
            {"id": 321, "name": "sick_leave", "label": "Sick Leave", "icon": "FiThermometer", "route": "/leave", "order": 1},
            {"id": 322, "name": "cocurricular_leave", "label": "Co-curricular Leave", "icon": "FiAward", "route": "/leave/co-curricular", "order": 2}
        ]},
        {"id": 33, "name": "attendance_report", "label": "Attendance Report", "icon": "FiBarChart2", "route": "/reports?show=attendance", "order": 3, "submenus": []},
    ]
}

def _resolve_menu_for_user(user_type):
    normalized = (user_type or 'admin').lower()
    if normalized == 'faculty':
        normalized = 'staff'
    return MENU_CONFIG.get(normalized, MENU_CONFIG['admin'])

@app.route('/api/menus', methods=['GET'])
def get_menus():
    user_type = request.args.get('user_type', 'admin')
    menus = _resolve_menu_for_user(user_type)
    return jsonify(menus)
def _fetch_student_details(cursor, identifier):
    if not identifier:
        return None
    identifier = str(identifier).strip()
    if identifier.isdigit():
        cursor.execute(
            """
            SELECT student_id,
                   enrollment_number,
                   batch_id,
                   program_id,
                   current_semester,
                   first_name,
                   last_name,
                   phone,
                   email
            FROM tbl_students
            WHERE student_id = %s
            LIMIT 1
            """,
            (int(identifier),)
        )
        student = cursor.fetchone()
        if student:
            return student

    cursor.execute(
        """
        SELECT student_id,
               enrollment_number,
               batch_id,
               program_id,
               current_semester,
               first_name,
               last_name,
               phone,
               email
        FROM tbl_students
        WHERE enrollment_number = %s
        LIMIT 1
        """,
        (identifier,)
    )
    return cursor.fetchone()

def _fetch_faculty_details(cursor, identifier):
    if not identifier:
        return None
    identifier = str(identifier).strip()
    cursor.execute(
        """
        SELECT faculty_id,
               first_name,
               last_name,
               department_id,
               designation,
               phone,
               email
        FROM tbl_faculty
        WHERE faculty_id = %s OR employee_id = %s
        LIMIT 1
        """,
        (identifier if identifier.isdigit() else 0, identifier)
    )
    faculty = cursor.fetchone()
    return faculty


def generate_random_password(length=10):
    alphabet = string.ascii_letters + string.digits
    return ''.join(secrets.choice(alphabet) for _ in range(length))


@app.route('/api/profile', methods=['PUT'])
def update_profile():
    """
    Update profile for the currently logged-in user.

    Behaviour (aligned with student profile modal requirements):
    - Username and email come from tbl_login and are NOT updated here.
    - Password can be updated only if:
        * current_password matches the value in tbl_login, and
        * new_password is provided.
    - Phone number can be updated in the respective student/faculty table.
    """
    data = request.get_json() or {}

    login_id = data.get('login_id')
    user_type = (data.get('user_type') or '').lower()
    current_password = (data.get('current_password') or '').strip()
    new_password = (data.get('new_password') or '').strip()
    phone = (data.get('phone') or '').strip() or None

    if not login_id:
        return jsonify({"error": "login_id is required"}), 400

    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        # Try to fetch username, email and password for this login_id
        try:
            cursor.execute(
                """
                SELECT login_id, user_name, user_type, user_id, password, email
                FROM tbl_login
                WHERE login_id = %s
                """,
                (login_id,)
            )
        except Exception:
            # Fallback for schemas without email column
            cursor.execute(
                """
                SELECT login_id, user_name, user_type, user_id, password, NULL AS email
                FROM tbl_login
                WHERE login_id = %s
                """,
                (login_id,)
            )

        login_row = cursor.fetchone()
        if not login_row:
            cursor.close()
            conn.close()
            return jsonify({"error": "User not found"}), 404

        updated_phone = None
        db_user_id = login_row.get('user_id')
        db_user_type = (login_row.get('user_type') or '').lower()

        # --- Password update logic ---
        if new_password:
            if not current_password:
                cursor.close()
                conn.close()
                return jsonify({"error": "Current password is required"}), 400

            stored_password = (login_row.get('password') or '').strip()
            if stored_password != current_password:
                cursor.close()
                conn.close()
                return jsonify({"error": "Current password is incorrect"}), 400

            cursor.execute(
                "UPDATE tbl_login SET password = %s WHERE user_id = %s AND LOWER(user_type) = %s",
                (new_password, db_user_id, db_user_type)
            )

        # --- Phone update logic (optional) ---
        if phone:
            if user_type == 'student':
                student = _fetch_student_details(cursor, db_user_id)
                if student:
                    cursor.execute(
                        "UPDATE tbl_students SET phone = %s WHERE student_id = %s",
                        (phone, student['student_id'])
                    )
                    updated_phone = phone
            elif user_type in ('staff', 'faculty', 'teacher', 'admin'):
                faculty = _fetch_faculty_details(cursor, db_user_id)
                if faculty:
                    cursor.execute(
                        "UPDATE tbl_faculty SET phone = %s WHERE faculty_id = %s",
                        (phone, faculty['faculty_id'])
                    )
                    updated_phone = phone

        conn.commit()
        cursor.close()
        conn.close()

        # Username and email are always read-only and come from tbl_login
        response = {
            "success": True,
            "user": {
                "login_id": login_row.get('login_id'),
                "username": login_row.get('user_name'),
                "email": login_row.get('email'),
                "phone": updated_phone
            }
        }
        return jsonify(response), 200
    except Exception as exc:
        return jsonify({"error": str(exc)}), 500

@app.route('/api/login', methods=['POST'])
def authenticate():
    data = request.get_json() or {}
    username = (data.get('username') or '').strip()
    password = (data.get('password') or '').strip()

    if not username or not password:
        return jsonify({"success": False, "message": "Username and password are required"}), 400

    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        # Try to include email if the column exists; fall back gracefully otherwise
        try:
            cursor.execute("""
                SELECT login_id, user_name, user_type, user_id, password, status, email
                FROM tbl_login
                WHERE user_id = %s OR user_name = %s
                LIMIT 1
            """, (username, username))
        except Exception:
            cursor.execute("""
                SELECT login_id, user_name, user_type, user_id, password, status, NULL AS email
                FROM tbl_login
                WHERE user_id = %s OR user_name = %s
                LIMIT 1
            """, (username, username))
        record = cursor.fetchone()

        if not record or record.get('status', 1) != 1:
            cursor.close()
            conn.close()
            return jsonify({"success": False, "message": "Invalid credentials"}), 401

        stored_password = record.get('password')
        if stored_password != password:
            cursor.close()
            conn.close()
            return jsonify({"success": False, "message": "Invalid credentials"}), 401

        student_data = None
        faculty_data = None
        user_type = (record.get('user_type') or 'admin').lower()
        if user_type == 'student':
            student_data = _fetch_student_details(cursor, record.get('user_id'))
        elif user_type in ('staff', 'faculty', 'teacher', 'admin', 'hod'):
            faculty_data = _fetch_faculty_details(cursor, record.get('user_id'))

        user_payload = {
            "login_id": record['login_id'],
            "userName": record['user_name'],
            "userType": record['user_type'],
            "userId": record['user_id'],
            # will be overridden below with value from student/faculty tables
            "email": record.get('email')
        }

        phone = None
        email_from_details = None
        if student_data:
            user_payload.update({
                "studentId": student_data['student_id'],
                "enrollmentNumber": student_data.get('enrollment_number'),
                "batchId": student_data.get('batch_id'),
                "programId": student_data.get('program_id'),
                "studentName": f"{student_data.get('first_name', '')} {student_data.get('last_name', '')}".strip(),
                "currentSemester": student_data.get('current_semester')
            })
            phone = student_data.get('phone')
            # prefer email from student table if present
            email_from_details = student_data.get('email')

        if faculty_data:
            user_payload.update({
                "facultyId": faculty_data['faculty_id'],
                "facultyName": f"{faculty_data.get('first_name', '')} {faculty_data.get('last_name', '')}".strip(),
                "facultyDepartment": faculty_data.get('department_id'),
                "facultyDesignation": faculty_data.get('designation')
            })
            phone = faculty_data.get('phone')
            # prefer email from faculty table if present
            email_from_details = faculty_data.get('email')

        if phone:
            user_payload['phone'] = phone
        if email_from_details:
            user_payload['email'] = email_from_details

        cursor.close()
        conn.close()

        return jsonify({"success": True, "user": user_payload})
    except Exception as exc:
        return jsonify({"success": False, "message": str(exc)}), 500


def _ensure_password_reset_table(cursor):
    """Create tbl_password_reset_tokens if it does not exist."""
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS tbl_password_reset_tokens (
            id INT AUTO_INCREMENT PRIMARY KEY,
            token VARCHAR(64) NOT NULL UNIQUE,
            user_id VARCHAR(20) NOT NULL,
            user_type VARCHAR(20) NOT NULL,
            expires_at DATETIME NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_token (token),
            INDEX idx_expires (expires_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    """)


@app.route('/api/forgot-password', methods=['POST'])
def forgot_password():
    """
    Verify email only (no email sending).
    Accepts { "email": "user@example.com" }.
    Looks up email in tbl_students, then tbl_faculty.
    Returns user_id and user_type for redirect to reset-password page.
    """
    data = request.get_json() or {}
    email = (data.get('email') or '').strip().lower()
    if not email:
        return jsonify({"status": "error", "message": "Email is required"}), 400

    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        user_id = None
        user_type = None

        # 1. Check tbl_students
        cursor.execute(
            "SELECT student_id FROM tbl_students WHERE LOWER(TRIM(email)) = %s AND status = 'active' LIMIT 1",
            (email,)
        )
        row = cursor.fetchone()
        if row:
            user_id = str(row['student_id'])
            user_type = 'student'

        # 2. Else check tbl_faculty
        if not user_id:
            cursor.execute(
                "SELECT faculty_id FROM tbl_faculty WHERE LOWER(TRIM(email)) = %s AND status = 'active' LIMIT 1",
                (email,)
            )
            row = cursor.fetchone()
            if row:
                user_id = str(row['faculty_id'])
                user_type = 'staff'

        # 3. If not found in both
        if not user_id:
            cursor.close()
            conn.close()
            return jsonify({"status": "error", "message": "Email not registered"}), 404

        cursor.close()
        conn.close()

        return jsonify({
            "status": "success",
            "user_id": user_id,
            "user_type": user_type
        }), 200
    except Exception as e:
        print("forgot_password error:", e)
        return jsonify({"status": "error", "message": str(e)}), 500


@app.route('/api/reset-password', methods=['POST'])
def reset_password():
    """
    Update password in tbl_login by user_id and user_type (no token).
    Accepts { "user_id", "user_type", "new_password" }.
    user_type must be 'student' or 'staff'.
    """
    data = request.get_json() or {}
    user_id = data.get('user_id')
    user_type = (data.get('user_type') or '').strip().lower()
    new_password = (data.get('new_password') or '').strip()

    if not user_id or not user_type or not new_password:
        return jsonify({"status": "error", "message": "user_id, user_type, and new_password are required"}), 400

    if user_type not in ('student', 'staff'):
        return jsonify({"status": "error", "message": "user_type must be 'student' or 'staff'"}), 400

    if len(new_password) < 4:
        return jsonify({"status": "error", "message": "Password must be at least 4 characters"}), 400

    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        if user_type == 'student':
            cursor.execute(
                "UPDATE tbl_login SET password = %s WHERE user_id = %s AND LOWER(user_type) = 'student'",
                (new_password, str(user_id))
            )
        else:
            cursor.execute(
                "UPDATE tbl_login SET password = %s WHERE user_id = %s AND LOWER(user_type) IN ('staff', 'faculty', 'teacher')",
                (new_password, str(user_id))
            )

        if cursor.rowcount == 0:
            cursor.close()
            conn.close()
            return jsonify({"status": "error", "message": "User not found"}), 404

        conn.commit()
        cursor.close()
        conn.close()

        return jsonify({"status": "success", "message": "Password updated successfully"}), 200
    except Exception as e:
        print("reset_password error:", e)
        return jsonify({"status": "error", "message": str(e)}), 500


# ========== FACULTY COURSE ALLOCATION APIs ==========
@app.route('/api/faculty-course-allocation', methods=['GET'])
def get_faculty_course_allocation():
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT 
                fca.allocation_id,
                fca.faculty_id,
                fca.course_id,
                fca.batch_id,
                fca.class_id,
                fca.semester_id,
                fca.allocation_date,
                fca.role,
                fca.status,
                CONCAT(f.first_name, ' ', f.last_name) as faculty_name,
                c.course_code,
                c.course_title,
                b.batch_name,
                d.department_name as department,
                p.program_id,
                p.program_name
            FROM tbl_faculty_course_allocation fca
            LEFT JOIN tbl_faculty f ON fca.faculty_id = f.faculty_id
            LEFT JOIN tbl_courses c ON fca.course_id = c.course_id
            LEFT JOIN tbl_batches b ON fca.batch_id = b.batch_id
            LEFT JOIN tbl_departments d ON c.department_id = d.department_id
            LEFT JOIN tbl_programs p ON c.program_id = p.program_id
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
        batch_id = data.get('batch_id')
        semester_id = data.get('semester_id')
        if batch_id and not semester_id:
            cursor.execute(
                "SELECT current_semester FROM tbl_batches WHERE batch_id = %s",
                (batch_id,)
            )
            batch_row = cursor.fetchone()
            if batch_row and batch_row.get('current_semester'):
                semester_id = batch_row['current_semester']
        cursor.execute(
            """INSERT INTO tbl_faculty_course_allocation 
               (faculty_id, course_id, batch_id, class_id, semester_id, allocation_date, role, status) 
               VALUES (%s, %s, %s, %s, %s, %s, %s, %s)""",
            (
                data['faculty_id'],
                data['course_id'],
                data['batch_id'],
                data['class_id'],
                semester_id,
                data.get('allocation_date', 'CURRENT_DATE'),
                data.get('role', 'primary'),
                data.get('status', 'active')
            )
        )
        allocation_id = cursor.lastrowid

        conn.commit()
        cursor.close()
        conn.close()
        return jsonify({"message": "Allocation created successfully", "allocation_id": allocation_id}), 201
    except Exception as e:
        return jsonify({"error": str(e)}), 400

# ========== BATCH COORDINATOR ALLOCATION APIs ==========
@app.route('/api/batch-coordinator-allocation', methods=['GET'])
def get_batch_coordinator_allocation():
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT bca.coordinator_allocation_id, bca.faculty_id, bca.batch_id, bca.class_id, bca.academic_year_id, bca.program_id, bca.status,
                   CONCAT(f.first_name, ' ', f.last_name) as faculty_name,
                   b.batch_name,
                   cl.class_name as class_name,
                   CONCAT('Semester ', COALESCE(s.semester_number, b.current_semester, b.current_semester), 
                          CASE WHEN s.semester_name IS NOT NULL AND s.semester_name != '' THEN CONCAT(' - ', s.semester_name) ELSE '' END
                     ) AS semester,
                   p.program_name as program,
                   s.semester_name,
                   s.semester_number,
                   b.current_semester AS batch_current_semester
            FROM tbl_batch_coordinator_allocation bca
            LEFT JOIN tbl_faculty f ON bca.faculty_id = f.faculty_id
            LEFT JOIN tbl_batches b ON bca.batch_id = b.batch_id
            LEFT JOIN tbl_programs p ON bca.program_id = p.program_id
            LEFT JOIN tbl_classes cl ON bca.class_id = cl.class_id
            LEFT JOIN tbl_semesters s ON b.current_semester = s.semester_id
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
            """INSERT INTO tbl_batch_coordinator_allocation (faculty_id, batch_id, class_id, academic_year_id, program_id, status) 
               VALUES (%s, %s, %s, %s, %s, %s)""",
            (data['faculty_id'], data['batch_id'], data.get('class_id'), data['academic_year_id'], data['program_id'], 
             data.get('status', 'active'))
        )
        conn.commit()
        cursor.close()
        conn.close()
        return jsonify({"message": "Allocation created successfully"}), 201
    except Exception as e:
        return jsonify({"error": str(e)}), 400


def mark_leave_attendance(cursor, student_id, batch_id, class_id, start_date, end_date, marked_by):
    if not batch_id or not start_date or not end_date:
        return
    if isinstance(start_date, datetime):
        start_date_obj = start_date.date()
    else:
        start_date_obj = start_date
    if isinstance(end_date, datetime):
        end_date_obj = end_date.date()
    else:
        end_date_obj = end_date

    current_date = start_date_obj
    while current_date <= end_date_obj:
        cursor.execute("""
            SELECT session_id FROM tbl_attendance_sessions
            WHERE batch_id = %s AND session_date = %s
        """, (batch_id, current_date))
        sessions = cursor.fetchall()
        for session in sessions:
            session_id = session.get('session_id')
            if not session_id:
                continue
            cursor.execute("""
                INSERT INTO tbl_attendance_records (session_id, student_id, attendance_status, attendance_date, marked_by)
                VALUES (%s, %s, 'L', %s, %s)
                ON DUPLICATE KEY UPDATE attendance_status = 'L',
                                        attendance_date = VALUES(attendance_date),
                                        marked_by = VALUES(marked_by),
                                        marked_at = NOW()
            """, (session_id, student_id, current_date, marked_by))
        current_date += timedelta(days=1)


@app.route('/api/batch-coordinator-allocation/<int:coordinator_allocation_id>', methods=['PUT'])
def update_batch_coordinator_allocation(coordinator_allocation_id):
    try:
        data = request.get_json()
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            """UPDATE tbl_batch_coordinator_allocation
               SET faculty_id=%s, batch_id=%s, class_id=%s, academic_year_id=%s, program_id=%s, status=%s
               WHERE coordinator_allocation_id=%s""",
            (
                data['faculty_id'],
                data['batch_id'],
                data.get('class_id'),
                data['academic_year_id'],
                data['program_id'],
                data.get('status', 'active'),
                coordinator_allocation_id
            )
        )
        conn.commit()
        cursor.close()
        conn.close()
        return jsonify({"message": "Allocation updated successfully"}), 200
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

# Helper: check if attendance for a batch is closed
def _is_semester_attendance_closed(cursor, course_id=None, batch_id=None, class_id=None):
    """
    Returns True if attendance is closed for the given batch_id.
    Implemented via tbl_batches.attendance_closed so closure is per batch/year.
    Safe to call even if the column does not exist (returns False).
    """
    try:
        cursor.execute("SHOW COLUMNS FROM tbl_batches LIKE 'attendance_closed'")
        if not cursor.fetchone():
            return False
    except Exception:
        return False
    try:
        # If batch_id is not directly known but class_id is, resolve batch_id from tbl_classes
        if not batch_id and class_id:
            cursor.execute(
                "SELECT batch_id FROM tbl_classes WHERE class_id = %s LIMIT 1",
                (class_id,),
            )
            row = cursor.fetchone()
            if row:
                batch_id = row.get("batch_id")
        if not batch_id:
            return False
        cursor.execute(
            "SELECT attendance_closed FROM tbl_batches WHERE batch_id = %s LIMIT 1",
            (batch_id,),
        )
        row = cursor.fetchone()
        if not row:
            return False
        return bool(row.get("attendance_closed"))
    except Exception:
        return False

# ========== LEAVE APPLICATIONS APIs ==========
@app.route('/api/leave-applications', methods=['GET'])
def get_leave_applications():
    student_id = request.args.get('student_id')
    faculty_id = request.args.get('faculty_id')
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        base_query = """
            SELECT 
                la.*,
                CONCAT(s.first_name, ' ', s.last_name) AS student_name,
                s.enrollment_number,
                s.batch_id,
                s.program_id,
                s.class_id,
                p.program_name,
                p.department_id,
                d.department_name,
                b.batch_name,
                c.class_name,
                CONCAT(approver.first_name, ' ', approver.last_name) AS approved_by_name
            FROM tbl_leave_applications la
            LEFT JOIN tbl_students s ON la.student_id = s.student_id
            LEFT JOIN tbl_programs p ON s.program_id = p.program_id
            LEFT JOIN tbl_departments d ON p.department_id = d.department_id
            LEFT JOIN tbl_batches b ON s.batch_id = b.batch_id
            LEFT JOIN tbl_classes c ON s.class_id = c.class_id
            LEFT JOIN tbl_faculty approver ON la.approved_by = approver.faculty_id
        """
        params = []
        conditions = []
        batch_ids = []
        if faculty_id:
            try:
                faculty_id_int = int(faculty_id)
            except (ValueError, TypeError):
                faculty_id_int = None
        else:
            faculty_id_int = None
        if faculty_id_int:
            cursor.execute(
                "SELECT batch_id FROM tbl_batch_coordinator_allocation WHERE faculty_id = %s AND status = 'active'",
                (faculty_id_int,)
            )
            batch_rows = cursor.fetchall()
            batch_ids = [row['batch_id'] for row in batch_rows if row.get('batch_id')]
            if not batch_ids:
                cursor.close()
                conn.close()
                return jsonify([]), 200
        if student_id:
            try:
                student_id_int = int(student_id)
            except (ValueError, TypeError):
                student_id_int = None
            if student_id_int is not None:
                conditions.append("la.student_id = %s")
                params.append(student_id_int)
        if batch_ids:
            placeholders = ','.join(['%s'] * len(batch_ids))
            conditions.append(f"s.batch_id IN ({placeholders})")
            params.extend(batch_ids)
        elif faculty_id_int and not batch_ids:
            cursor.close()
            conn.close()
            return jsonify([]), 200
        if conditions:
            base_query += " WHERE " + " AND ".join(conditions)
        base_query += " ORDER BY la.application_date DESC"
        cursor.execute(base_query, params)
        data = cursor.fetchall()
        cursor.close()
        conn.close()
        return jsonify(data), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/leave-applications', methods=['POST'])
def create_leave_application():
    data = request.get_json() or {}
    student_id = data.get('student_id')
    batch_id = data.get('batch_id')
    from_date = data.get('start_date') or data.get('from_date')
    to_date = data.get('end_date') or data.get('to_date')
    leave_type = data.get('leave_type') or 'Leave'
    reason = data.get('reason')

    if not student_id or not from_date or not to_date or not reason:
        return jsonify({"error": "student_id, start_date, end_date, and reason are required"}), 400

    try:
        start = datetime.strptime(from_date, '%Y-%m-%d').date()
        end = datetime.strptime(to_date, '%Y-%m-%d').date()
    except ValueError:
        return jsonify({"error": "Invalid date format; expected YYYY-MM-DD"}), 400

    if end < start:
        return jsonify({"error": "end date cannot be before the start date"}), 400
    faculty_id = data.get('faculty_id')

    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        # Enforce per-student sick leave limit: max 2 sick-leave applications per month.
        # Treat both correctly-spelled "Sick Leave" and the configured "Sink Leave" as sick leave.
        normalized_type = (leave_type or '').strip().lower()
        if normalized_type in ('sick leave'.lower(), 'sink leave'.lower()):
            # Use the month of the start date to determine the window.
            month_start = date(start.year, start.month, 1)
            if start.month == 12:
                month_end = date(start.year + 1, 1, 1) - timedelta(days=1)
            else:
                month_end = date(start.year, start.month + 1, 1) - timedelta(days=1)

            cursor.execute(
                """
                SELECT COUNT(*) AS cnt
                FROM tbl_leave_applications
                WHERE student_id = %s
                  AND LOWER(leave_type) IN ('sick leave', 'sink leave')
                  AND start_date BETWEEN %s AND %s
                  AND status <> 'rejected'
                """,
                (student_id, month_start, month_end)
            )
            row = cursor.fetchone() or {}
            existing_sick_count = row.get('cnt', 0)
            if existing_sick_count >= 2:
                cursor.close()
                conn.close()
                return jsonify({
                    "error": "Sick leave limit is over for this month. Please contact your batch coordinator; you cannot apply more sick leave."
                }), 400

        # Note: total_days is a GENERATED column in the DB, so we don't insert it explicitly.
        # program_id column has been removed from tbl_leave_applications, so we no longer
        # reference it in the INSERT.
        cursor.execute("""
            INSERT INTO tbl_leave_applications
                (student_id, batch_id, leave_type, start_date, end_date, reason, status)
            VALUES (%s, %s, %s, %s, %s, %s, %s)
        """, (
            student_id,
            batch_id,
            leave_type,
            start,
            end,
            reason,
            data.get('status', 'pending')
        ))
        conn.commit()
        last_id = cursor.lastrowid
        cursor.execute("""
            SELECT la.leave_application_id, la.start_date, la.end_date, la.total_days,
                   la.reason, la.status, la.leave_type, la.application_date,
                   CONCAT(s.first_name, ' ', s.last_name) AS student_name,
                   s.enrollment_number
            FROM tbl_leave_applications la
            LEFT JOIN tbl_students s ON la.student_id = s.student_id
            WHERE la.leave_application_id = %s
        """, (last_id,))
        new_record = cursor.fetchone()
        cursor.close()
        conn.close()
        return jsonify(new_record), 201
    except Exception as e:
        return jsonify({"error": str(e)}), 400


@app.route('/api/leave-applications/<int:leave_id>/approve', methods=['POST'])
def approve_leave_application(leave_id):
    data = request.get_json() or {}
    faculty_id = data.get('faculty_id') or data.get('userId') or data.get('user_id')
    approval_remarks = data.get('approval_remarks') or ''
    action = (data.get('action') or 'approve').strip().lower()
    if action not in ('approve', 'reject'):
        action = 'approve'

    try:
        faculty_id_int = int(faculty_id)
    except (TypeError, ValueError):
        return jsonify({"error": "Valid faculty_id is required"}), 400

    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT la.leave_application_id, la.student_id,
                   COALESCE(la.batch_id, s.batch_id) AS batch_id,
                   s.class_id AS student_class_id
            FROM tbl_leave_applications la
            LEFT JOIN tbl_students s ON la.student_id = s.student_id
            WHERE la.leave_application_id = %s
            """,
            (leave_id,)
        )
        leave_record = cursor.fetchone()
        if not leave_record:
            cursor.close()
            conn.close()
            return jsonify({"error": "Leave application not found"}), 404

        student_id = leave_record.get('student_id')
        target_batch = leave_record.get('batch_id')
        class_ref = leave_record.get('student_class_id')
        if not student_id or not target_batch:
            cursor.close()
            conn.close()
            return jsonify({"error": "Leave has no student or batch"}), 400
        try:
            target_batch = int(target_batch)
        except (TypeError, ValueError):
            cursor.close()
            conn.close()
            return jsonify({"error": "Invalid batch"}), 400

        faculty_id_to_use = faculty_id_int
        authorized = False

        # 1) Batch coordinator for this batch (class optional: match batch-level or same class)
        cursor.execute(
            """
            SELECT 1 FROM tbl_batch_coordinator_allocation
            WHERE faculty_id = %s AND batch_id = %s AND status = 'active'
              AND (class_id IS NULL OR (%s IS NOT NULL AND class_id = %s))
            LIMIT 1
            """,
            (faculty_id_int, target_batch, class_ref, class_ref)
        )
        if cursor.fetchone() is not None:
            authorized = True
        if not authorized:
            cursor.execute(
                """
                SELECT 1 FROM tbl_faculty_course_allocation
                WHERE faculty_id = %s AND batch_id = %s AND status = 'active'
                LIMIT 1
                """,
                (faculty_id_int, target_batch)
            )
            if cursor.fetchone() is not None:
                authorized = True
        if not authorized:
            cursor.execute(
                "SELECT user_id FROM tbl_login WHERE login_id = %s AND LOWER(COALESCE(user_type,'')) IN ('staff','faculty','teacher','admin') LIMIT 1",
                (faculty_id_int,)
            )
            login_row = cursor.fetchone()
            if login_row and login_row.get('user_id') is not None:
                try:
                    resolved = int(login_row['user_id'])
                    faculty_id_to_use = resolved
                    cursor.execute(
                        """
                        SELECT 1 FROM tbl_batch_coordinator_allocation
                        WHERE faculty_id = %s AND batch_id = %s AND status = 'active'
                          AND (class_id IS NULL OR (%s IS NOT NULL AND class_id = %s))
                        LIMIT 1
                        """,
                        (resolved, target_batch, class_ref, class_ref)
                    )
                    if cursor.fetchone() is not None:
                        authorized = True
                    if not authorized:
                        cursor.execute(
                            "SELECT 1 FROM tbl_faculty_course_allocation WHERE faculty_id = %s AND batch_id = %s AND status = 'active' LIMIT 1",
                            (resolved, target_batch)
                        )
                        if cursor.fetchone() is not None:
                            authorized = True
                except (TypeError, ValueError):
                    pass
        if not authorized:
            cursor.close()
            conn.close()
            return jsonify({"error": "Not authorized to approve this leave"}), 403

        new_status = 'approved' if action == 'approve' else 'rejected'
        cursor.execute(
            """
            UPDATE tbl_leave_applications
            SET status = %s,
                approved_by = %s,
                approval_date = NOW(),
                approval_remarks = %s
            WHERE leave_application_id = %s
            """,
            (new_status, faculty_id_to_use, approval_remarks, leave_id)
        )
        cursor.execute("""
            SELECT 
                la.*,
                la.student_id,
                COALESCE(la.batch_id, s.batch_id) AS batch_id,
                s.class_id,
                s.program_id AS student_program_id
            FROM tbl_leave_applications la
            LEFT JOIN tbl_students s ON la.student_id = s.student_id
            WHERE la.leave_application_id = %s
        """, (leave_id,))
        leave_details = cursor.fetchone()

        if leave_details:
            student_id = leave_details.get('student_id')
            batch_id = leave_details.get('batch_id')
            class_id = leave_details.get('class_id')
            from_date = leave_details.get('start_date')
            to_date = leave_details.get('end_date')
            leave_type = leave_details.get('leave_type') or 'Leave'
            if new_status == 'approved' and student_id and batch_id and from_date and to_date:
                cursor.execute("""
                    SELECT batch_id, class_id FROM tbl_students WHERE student_id = %s
                """, (student_id,))
                student_info = cursor.fetchone()
                batch_ref = batch_id or (student_info and student_info.get('batch_id'))
                class_ref = class_id or (student_info and student_info.get('class_id'))
                mark_leave_attendance(cursor, student_id, batch_ref, class_ref, from_date, to_date, faculty_id_to_use)
            if student_id:
                notification_subject = "Leave Approved" if new_status == 'approved' else "Leave Rejected"
                formatted_date = _format_date_for_notification(from_date)
                message = f"Your {leave_type} request submitted on {formatted_date} has been {new_status}."
                _create_notification(cursor, 'student', student_id, notification_subject, message, 'leave')

        conn.commit()
        cursor.execute("""
            SELECT 
                la.*,
                CONCAT(s.first_name, ' ', s.last_name) AS student_name,
                s.enrollment_number,
                s.batch_id,
                s.program_id,
                p.program_name,
                d.department_name,
                b.batch_name
            FROM tbl_leave_applications la
            LEFT JOIN tbl_students s ON la.student_id = s.student_id
            LEFT JOIN tbl_programs p ON s.program_id = p.program_id
            LEFT JOIN tbl_departments d ON p.department_id = d.department_id
            LEFT JOIN tbl_batches b ON la.batch_id = b.batch_id
            WHERE la.leave_application_id = %s
        """, (leave_id,))
        updated_record = cursor.fetchone()
        cursor.close()
        conn.close()
        return jsonify(updated_record), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500
def _ensure_cocurricular_table():
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS tbl_cocurricular_leave (
                id INT NOT NULL AUTO_INCREMENT,
                student_id INT NOT NULL,
                event_name VARCHAR(255) NOT NULL,
                start_date DATE NOT NULL,
                end_date DATE NOT NULL,
                days INT NOT NULL,
                reason TEXT NULL,
                certificate_path VARCHAR(500) NULL,
                status ENUM('pending','approved','rejected') DEFAULT 'pending',
                approved_by INT NULL,
                approved_date TIMESTAMP NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                PRIMARY KEY (id),
                FOREIGN KEY (student_id) REFERENCES tbl_students(student_id) ON DELETE RESTRICT,
                INDEX idx_cc_student_status (student_id, status)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        """)
        conn.commit()
        cursor.close()
        conn.close()
    except Exception:
        pass

_ensure_cocurricular_table()


@app.route('/api/cocurricular-leave', methods=['GET'])
def get_cocurricular_leaves():
    student_id = request.args.get('student_id')
    faculty_id = request.args.get('faculty_id')
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        base_query = """
            SELECT cl.*,
                   CONCAT(s.first_name, ' ', s.last_name) AS student_name,
                   s.enrollment_number,
                   s.current_semester,
                   s.batch_id,
                   s.program_id,
                   s.class_id,
                   p.program_name,
                   p.department_id,
                   d.department_name,
                   b.batch_name,
                   c.class_name
            FROM tbl_cocurricular_leave cl
            LEFT JOIN tbl_students s ON cl.student_id = s.student_id
            LEFT JOIN tbl_batches b ON s.batch_id = b.batch_id
            LEFT JOIN tbl_programs p ON s.program_id = p.program_id
            LEFT JOIN tbl_departments d ON p.department_id = d.department_id
            LEFT JOIN tbl_classes c ON s.class_id = c.class_id
        """
        conditions = []
        params = []
        if student_id:
            conditions.append("cl.student_id = %s")
            params.append(int(student_id))
        if faculty_id:
            try:
                fid = int(faculty_id)
            except (ValueError, TypeError):
                fid = None
            if fid:
                cursor.execute("SELECT batch_id FROM tbl_batch_coordinator_allocation WHERE faculty_id = %s AND status = 'active'", (fid,))
                batch_rows = cursor.fetchall()
                batch_ids = [r['batch_id'] for r in batch_rows if r.get('batch_id')]
                if not batch_ids:
                    cursor.execute(
                        "SELECT DISTINCT batch_id FROM tbl_faculty_course_allocation WHERE faculty_id = %s AND status = 'active' AND batch_id IS NOT NULL",
                        (fid,)
                    )
                    fac_rows = cursor.fetchall()
                    batch_ids = [r['batch_id'] for r in fac_rows if r.get('batch_id')]
                if not batch_ids:
                    cursor.close(); conn.close(); return jsonify([]), 200
                placeholders = ','.join(['%s'] * len(batch_ids))
                conditions.append(f"s.batch_id IN ({placeholders})")
                params.extend(batch_ids)
        if conditions:
            base_query += " WHERE " + " AND ".join(conditions)
        base_query += " ORDER BY cl.created_at DESC"
        cursor.execute(base_query, params)
        data = cursor.fetchall()
        cursor.close()
        conn.close()
        # serialize dates
        results = []
        for row in data:
            item = {}
            for k,v in row.items():
                if isinstance(v, (date, datetime)):
                    item[k] = v.isoformat()
                else:
                    item[k] = v
            results.append(item)
        return jsonify(results), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/cocurricular-leave', methods=['POST'])
def create_cocurricular_leave():
    # multipart/form-data
    student_id = request.form.get('student_id')
    event_name = request.form.get('event_name')
    start_date = request.form.get('start_date') or request.form.get('from_date')
    end_date = request.form.get('end_date') or request.form.get('to_date')
    days = request.form.get('days')
    reason = request.form.get('reason') or event_name
    certificate = request.files.get('certificate')
    if not all([student_id, event_name, start_date, end_date, days]):
        return jsonify({"error": "student_id, event_name, start_date, end_date and days are required"}), 400
    if not certificate or not allowed_file(certificate.filename):
        return jsonify({"error": "Certificate is required (PDF, JPG, PNG)"}), 400
    try:
        sdate = datetime.strptime(start_date, '%Y-%m-%d').date()
        edate = datetime.strptime(end_date, '%Y-%m-%d').date()
    except Exception:
        return jsonify({"error":"Invalid date format; expected YYYY-MM-DD"}), 400
    if edate < sdate:
        return jsonify({"error":"end date cannot be before start date"}), 400
    try:
        ext = certificate.filename.rsplit('.',1)[1].lower()
        filename = f"cocurricular_{student_id}_{datetime.now().strftime('%Y%m%d%H%M%S')}.{ext}"
        filepath = os.path.join(app.config['UPLOAD_FOLDER'], filename)
        certificate.save(filepath)
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
            INSERT INTO tbl_cocurricular_leave
                (student_id, event_name, start_date, end_date, days, reason, certificate_path, status)
            VALUES (%s,%s,%s,%s,%s,%s,%s,'pending')
        """, (int(student_id), event_name, sdate, edate, int(days), reason, filename))
        conn.commit()
        new_id = cursor.lastrowid
        cursor.close()
        conn.close()
        return jsonify({"message":"Co-curricular leave applied","id":new_id}), 201
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/cocurricular-leave/<int:leave_id>/approve', methods=['POST'])
def approve_cocurricular_leave(leave_id):
    data = request.get_json() or {}
    faculty_id = data.get('faculty_id') or data.get('userId') or data.get('user_id')
    action = (data.get('action') or 'approve').strip().lower()
    if action not in ('approve', 'reject'):
        action = 'approve'
    try:
        faculty_id_int = int(faculty_id)
    except (TypeError, ValueError):
        return jsonify({"error": "Valid faculty_id is required"}), 400
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM tbl_cocurricular_leave WHERE id = %s", (leave_id,))
        leave = cursor.fetchone()
        if not leave:
            cursor.close()
            conn.close()
            return jsonify({"error": "Leave not found"}), 404
        student_id = leave['student_id']
        cursor.execute("SELECT batch_id FROM tbl_students WHERE student_id = %s", (student_id,))
        student = cursor.fetchone()
        if not student or student.get('batch_id') is None:
            cursor.close()
            conn.close()
            return jsonify({"error": "Student or batch not found"}), 404
        try:
            batch_id = int(student['batch_id'])
        except (TypeError, ValueError):
            batch_id = None
        if batch_id is None:
            cursor.close()
            conn.close()
            return jsonify({"error": "Student has no batch"}), 400

        # Resolve faculty_id: if the given id has no allocation, try treating it as login_id and get user_id (real faculty_id)
        faculty_id_to_use = faculty_id_int
        cursor.execute(
            "SELECT 1 FROM tbl_batch_coordinator_allocation WHERE faculty_id = %s AND batch_id = %s AND status = 'active' LIMIT 1",
            (faculty_id_int, batch_id)
        )
        if cursor.fetchone() is None:
            cursor.execute(
                "SELECT 1 FROM tbl_faculty_course_allocation WHERE faculty_id = %s AND batch_id = %s AND status = 'active' LIMIT 1",
                (faculty_id_int, batch_id)
            )
            if cursor.fetchone() is None:
                cursor.execute(
                    "SELECT user_id FROM tbl_login WHERE login_id = %s AND LOWER(COALESCE(user_type,'')) IN ('staff','faculty','teacher','admin') LIMIT 1",
                    (faculty_id_int,)
                )
                login_row = cursor.fetchone()
                if login_row and login_row.get('user_id') is not None:
                    try:
                        faculty_id_to_use = int(login_row['user_id'])
                    except (TypeError, ValueError):
                        pass

        # Authorize: faculty must be batch coordinator OR have course allocation for this batch
        cursor.execute(
            """SELECT 1 FROM tbl_batch_coordinator_allocation
               WHERE faculty_id = %s AND batch_id = %s AND status = 'active'
               LIMIT 1""",
            (faculty_id_to_use, batch_id)
        )
        if cursor.fetchone() is not None:
            authorized = True
        else:
            cursor.execute(
                """SELECT 1 FROM tbl_faculty_course_allocation
                   WHERE faculty_id = %s AND batch_id = %s AND status = 'active'
                   LIMIT 1""",
                (faculty_id_to_use, batch_id)
            )
            authorized = cursor.fetchone() is not None

        if not authorized:
            cursor.close()
            conn.close()
            return jsonify({"error": "Not authorized to approve this leave"}), 403

        new_status = 'approved' if action == 'approve' else 'rejected'
        cursor.execute(
            "UPDATE tbl_cocurricular_leave SET status = %s, approved_by = %s, approved_date = NOW() WHERE id = %s",
            (new_status, faculty_id_to_use, leave_id)
        )
        if new_status == 'approved':
            start_date = leave.get('start_date')
            end_date = leave.get('end_date')
            if isinstance(start_date, datetime):
                start_date = start_date.date()
            if isinstance(end_date, datetime):
                end_date = end_date.date()
            if start_date and end_date and batch_id:
                current_date = start_date
                while current_date <= end_date:
                    cursor.execute(
                        "SELECT session_id FROM tbl_attendance_sessions WHERE batch_id = %s AND session_date = %s",
                        (batch_id, current_date)
                    )
                    for s in cursor.fetchall():
                        sid = s.get('session_id')
                        if sid:
                            cursor.execute(
                                """INSERT INTO tbl_attendance_records (session_id, student_id, attendance_status, attendance_date, marked_by)
                                   VALUES (%s, %s, 'P', %s, %s)
                                   ON DUPLICATE KEY UPDATE attendance_status = 'P',
                                                           attendance_date = VALUES(attendance_date),
                                                           marked_by = VALUES(marked_by),
                                                           marked_at = NOW()""",
                                (sid, student_id, current_date, faculty_id_to_use)
                            )
                    current_date += timedelta(days=1)
        if student_id:
            leave_type = leave.get('leave_type') or 'Co-curricular Leave'
            formatted_date = _format_date_for_notification(leave.get('start_date'))
            message = f"Your {leave_type} request submitted on {formatted_date} has been {new_status}."
            subject = "Leave Approved" if new_status == 'approved' else "Leave Rejected"
            _create_notification(cursor, 'student', student_id, subject, message, 'leave')
        conn.commit()
        cursor.close()
        conn.close()
        return jsonify({"message": f"Leave {new_status}"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/uploads/certificates/<path:filename>', methods=['GET'])
def serve_certificate(filename):
    from flask import send_from_directory
    return send_from_directory(app.config['UPLOAD_FOLDER'], filename)

# ========== TIMETABLE APIs ==========

# ========== STUDENT REPORT APIS ==========
@app.route('/api/student/subject-attendance', methods=['GET'])
def api_student_subject_attendance():
    student_id = request.args.get('student_id')
    semester_id = request.args.get('semester_id')
    batch_id = request.args.get('batch_id')
    if not student_id:
        return jsonify({"error": "student_id is required"}), 400
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        # For each course where this student has attendance records, compute totals
        # Optionally filter by course.semester_id if semester_id is provided
        # 1) Aggregate attendance per course where records exist
        base_sql = """
            SELECT
                co.course_id,
                COALESCE(co.course_title, co.course_code, '') AS course_name,
                co.semester_id AS course_semester,
                COUNT(ar.attendance_id) AS total_conducted,
                SUM(CASE WHEN ar.attendance_status = 'P' THEN 1 ELSE 0 END) AS total_present,
                SUM(CASE WHEN ar.attendance_status = 'A' THEN 1 ELSE 0 END) AS total_absent,
                SUM(CASE WHEN ar.attendance_status = 'L' THEN 1 ELSE 0 END) AS total_leave
            FROM tbl_attendance_records ar
            JOIN tbl_attendance_sessions s ON ar.session_id = s.session_id
            LEFT JOIN tbl_courses co ON s.course_id = co.course_id
            JOIN tbl_students st ON ar.student_id = st.student_id
            WHERE ar.student_id = %s
              AND (co.program_id = st.program_id OR co.program_id IS NULL)
        """
        params = [int(student_id)]
        if batch_id:
            try:
                bid_int = int(batch_id)
                base_sql += " AND s.batch_id = %s"
                params.append(bid_int)
            except (ValueError, TypeError):
                pass
        if semester_id:
            try:
                sem_int = int(semester_id)
                base_sql += " AND co.semester_id = %s"
                params.append(sem_int)
            except (ValueError, TypeError):
                pass
        base_sql += " GROUP BY co.course_id, co.course_title, co.semester_id ORDER BY co.course_title"
        cursor.execute(base_sql, tuple(params))
        rows = cursor.fetchall()
        # If no rows and semester filter was provided, try a fallback without semester filter
        if (not rows) and semester_id:
            print(f"[debug] subject-attendance: no rows for student_id={student_id} semester_id={semester_id}, trying without semester filter")
            fallback_sql = """
                SELECT
                    co.course_id,
                    COALESCE(co.course_title, co.course_code, '') AS course_name,
                    COUNT(ar.attendance_id) AS total_conducted,
                    SUM(CASE WHEN ar.attendance_status = 'P' THEN 1 ELSE 0 END) AS total_present,
                    SUM(CASE WHEN ar.attendance_status = 'A' THEN 1 ELSE 0 END) AS total_absent,
                    SUM(CASE WHEN ar.attendance_status = 'L' THEN 1 ELSE 0 END) AS total_leave
                FROM tbl_attendance_records ar
                JOIN tbl_attendance_sessions s ON ar.session_id = s.session_id
                LEFT JOIN tbl_courses co ON s.course_id = co.course_id
                JOIN tbl_students st ON ar.student_id = st.student_id
                WHERE ar.student_id = %s
                  AND (co.program_id = st.program_id OR co.program_id IS NULL)
        """
            fb_params = [int(student_id)]
            if batch_id:
                try:
                    bid_int = int(batch_id)
                    fallback_sql += " AND s.batch_id = %s"
                    fb_params.append(bid_int)
                except (ValueError, TypeError):
                    pass
            fallback_sql += """
                GROUP BY co.course_id, co.course_title
                ORDER BY co.course_title
            """
            cursor.execute(fallback_sql, tuple(fb_params))
            rows = cursor.fetchall()
        # 2) Ensure all courses for this student/program/semester are present,
        #    even if no attendance has been marked yet.
        student_info = None
        try:
            cursor.execute(
                "SELECT program_id, current_semester, batch_id FROM tbl_students WHERE student_id = %s",
                (int(student_id),)
            )
            student_info = cursor.fetchone()
        except Exception:
            student_info = None

        course_semester = None
        if semester_id:
            try:
                course_semester = int(semester_id)
            except (ValueError, TypeError):
                course_semester = None
        if course_semester is None and student_info:
            course_semester = student_info.get('current_semester')

        program_id = student_info.get('program_id') if student_info else None

        extra_courses = []
        if program_id or course_semester:
            course_sql = """
                SELECT
                    co.course_id,
                    COALESCE(co.course_title, co.course_code, '') AS course_name,
                    co.semester_id AS course_semester
                FROM tbl_courses co
                WHERE co.status = 'active'
            """
            c_params = []
            if program_id:
                course_sql += " AND co.program_id = %s"
                c_params.append(program_id)
            if course_semester:
                course_sql += " AND co.semester_id = %s"
                c_params.append(course_semester)
            course_sql += " ORDER BY co.course_title"
            cursor.execute(course_sql, tuple(c_params))
            extra_courses = cursor.fetchall()

        # Merge aggregates with full course list
        aggregates_by_course = {}
        for r in rows:
            cid = r.get('course_id')
            if cid is not None:
                aggregates_by_course[cid] = r

        merged_rows = list(rows)
        for c in extra_courses:
            cid = c.get('course_id')
            if cid is None or cid in aggregates_by_course:
                continue
            merged_rows.append({
                "course_id": cid,
                "course_name": c.get('course_name') or 'Unknown',
                "course_semester": c.get('course_semester'),
                "total_conducted": 0,
                "total_present": 0,
                "total_absent": 0,
                "total_leave": 0
            })

        # 3) Build final response with percentages
        result = []
        for r in merged_rows:
            total = r.get('total_conducted') or 0
            present = r.get('total_present') or 0
            leave = r.get('total_leave') or 0
            absent = r.get('total_absent') or 0
            denom = total if total > 0 else 0
            pct = (present / denom * 100) if denom > 0 else 0
            result.append({
                "course_id": r.get('course_id'),
                "course_name": r.get('course_name') or 'Unknown',
                "total_conducted": total,
                "total_present": present,
                "total_absent": absent,
                "total_leave": leave,
                "attendance_percentage": round(pct, 2)
            })
        cursor.close()
        conn.close()
        return jsonify(result), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/student/attendance-trend', methods=['GET'])
def api_student_attendance_trend():
    """
    Returns date-wise attendance percentage for the logged-in student
    for the current semester (or for all records if no semester dates
    are configured).

    Query params:
      - student_id [required]

    Response:
      [
        {
          "date": "2025-01-10",
          "present_classes": 3,
          "total_classes": 4,
          "attendance_percentage": 75.0
        },
        ...
      ]
    """
    student_id = request.args.get('student_id')
    if not student_id:
        return jsonify({"error": "student_id is required"}), 400

    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        # Find the student's current semester (if any)
        cursor.execute(
            "SELECT current_semester FROM tbl_students WHERE student_id = %s",
            (int(student_id),)
        )
        stu_row = cursor.fetchone()
        current_sem_id = (stu_row or {}).get('current_semester')

        start_date = None
        end_date = None

        # Resolve semester date range if we have a semester id
        if current_sem_id:
            try:
                cursor.execute(
                    "SELECT start_date, end_date FROM tbl_semesters WHERE semester_id = %s",
                    (current_sem_id,)
                )
                sem_row = cursor.fetchone() or {}
                start_date = sem_row.get('start_date')
                end_date = sem_row.get('end_date')
            except Exception:
                # If semester lookup fails, fall back to all records
                start_date = None
                end_date = None

        # Build the base query for date-wise aggregation
        base_sql = """
            SELECT
                s.session_date AS session_date,
                SUM(CASE WHEN ar.attendance_status = 'P' THEN 1 ELSE 0 END) AS present_classes,
                COUNT(*) AS total_classes
            FROM tbl_attendance_records ar
            JOIN tbl_attendance_sessions s ON ar.session_id = s.session_id
            WHERE ar.student_id = %s
        """
        params = [int(student_id)]

        if start_date and end_date:
            base_sql += " AND s.session_date BETWEEN %s AND %s"
            params.extend([start_date, end_date])

        base_sql += " GROUP BY s.session_date ORDER BY s.session_date"

        cursor.execute(base_sql, tuple(params))
        rows = cursor.fetchall() or []

        result = []
        for r in rows:
            total = r.get('total_classes') or 0
            present = r.get('present_classes') or 0
            pct = float(present) / float(total) * 100.0 if total else 0.0
            result.append({
                "date": r.get('session_date'),
                "present_classes": int(present),
                "total_classes": int(total),
                "attendance_percentage": round(pct, 2)
            })

        cursor.close()
        conn.close()
        return jsonify(result), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/student/absent-report', methods=['GET'])
def api_student_absent_report():
    student_id = request.args.get('student_id')
    batch_id = request.args.get('batch_id')
    if not student_id:
        return jsonify({"error": "student_id is required"}), 400
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        base_sql = """
            SELECT
                co.course_title AS course_name,
                s.session_date,
                s.session_start_time,
                s.session_end_time,
                ar.attendance_status,
                la.leave_type AS regular_leave_type,
                CASE WHEN cl.id IS NOT NULL THEN 'Co-curricular' ELSE NULL END AS cocurricular_leave_type
            FROM tbl_attendance_records ar
            JOIN tbl_attendance_sessions s ON ar.session_id = s.session_id
            LEFT JOIN tbl_courses co ON s.course_id = co.course_id
            JOIN tbl_students st ON ar.student_id = st.student_id
            LEFT JOIN tbl_leave_applications la
                ON la.student_id = ar.student_id
                AND s.session_date BETWEEN la.start_date AND la.end_date
                AND la.status IN ('pending', 'approved')
            LEFT JOIN tbl_cocurricular_leave cl
                ON cl.student_id = ar.student_id
                AND s.session_date BETWEEN cl.start_date AND cl.end_date
                AND cl.status IN ('pending', 'approved')
            WHERE ar.student_id = %s
              AND ar.attendance_status = 'A'
              AND (co.program_id = st.program_id OR co.program_id IS NULL)
        """
        params = [int(student_id)]
        if batch_id:
            try:
                bid_int = int(batch_id)
                base_sql += " AND s.batch_id = %s"
                params.append(bid_int)
            except (ValueError, TypeError):
                pass
        base_sql += " ORDER BY s.session_date DESC, s.session_start_time DESC"
        cursor.execute(base_sql, tuple(params))
        rows = cursor.fetchall()
        result = []
        for r in rows:
            # Determine leave type: regular leave > co-curricular > Uninformed
            leave_type = r.get('regular_leave_type') or r.get('cocurricular_leave_type') or 'Uninformed'
            result.append({
                "course_name": r.get('course_name') or 'Unknown',
                "date": r.get('session_date').isoformat() if isinstance(r.get('session_date'), (date, datetime)) else r.get('session_date'),
                "period": f"{r.get('session_start_time') or ''} - {r.get('session_end_time') or ''}",
                "status": r.get('attendance_status'),
                "leave_type": leave_type
            })
        cursor.close()
        conn.close()
        return jsonify(result), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/admin/absent-report', methods=['GET'])
def api_admin_absent_report():
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        department_id = request.args.get('department_id')
        program_id = request.args.get('program_id')
        semester_id = request.args.get('semester_id')
        batch_id = request.args.get('batch_id')
        date_from = request.args.get('date_from')
        date_to = request.args.get('date_to')

        base_sql = """
            SELECT
                CONCAT(st.first_name, ' ', st.last_name) AS student_name,
                st.enrollment_number,
                co.course_title AS course_name,
                s.session_date,
                s.session_start_time,
                s.session_end_time,
                ar.attendance_status
            FROM tbl_attendance_records ar
            JOIN tbl_attendance_sessions s ON ar.session_id = s.session_id
            LEFT JOIN tbl_courses co ON s.course_id = co.course_id
            JOIN tbl_students st ON ar.student_id = st.student_id
            LEFT JOIN tbl_batches b ON st.batch_id = b.batch_id
            LEFT JOIN tbl_programs p ON st.program_id = p.program_id
            LEFT JOIN tbl_departments d ON p.department_id = d.department_id
            LEFT JOIN tbl_semesters sem ON st.current_semester = sem.semester_id
            WHERE ar.attendance_status = 'A'
        """
        params = []
        if department_id:
            try:
                did = int(department_id)
                base_sql += " AND d.department_id = %s"
                params.append(did)
            except (ValueError, TypeError):
                pass
        if program_id:
            try:
                pid = int(program_id)
                base_sql += " AND p.program_id = %s"
                params.append(pid)
            except (ValueError, TypeError):
                pass
        if semester_id:
            try:
                sid = int(semester_id)
                base_sql += " AND sem.semester_id = %s"
                params.append(sid)
            except (ValueError, TypeError):
                pass
        if batch_id:
            try:
                bid = int(batch_id)
                base_sql += " AND b.batch_id = %s"
                params.append(bid)
            except (ValueError, TypeError):
                pass
        if date_from:
            base_sql += " AND s.session_date >= %s"
            params.append(date_from)
        if date_to:
            base_sql += " AND s.session_date <= %s"
            params.append(date_to)

        base_sql += " ORDER BY s.session_date DESC, s.session_start_time DESC"
        cursor.execute(base_sql, tuple(params))
        rows = cursor.fetchall()
        result = []
        for r in rows:
            result.append({
                "student_name": r.get('student_name') or 'Unknown',
                "enrollment_number": r.get('enrollment_number'),
                "course_name": r.get('course_name') or 'Unknown',
                "date": r.get('session_date').isoformat() if isinstance(r.get('session_date'), (date, datetime)) else r.get('session_date'),
                "period": f"{r.get('session_start_time') or ''} - {r.get('session_end_time') or ''}",
                "status": r.get('attendance_status') or 'A'
            })
        cursor.close()
        conn.close()
        return jsonify(result), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/staff/absent-report', methods=['GET'])
def api_staff_absent_report():
    try:
        faculty_id = request.args.get('faculty_id')
        if not faculty_id:
            return jsonify([]), 200
        conn = get_db_connection()
        cursor = conn.cursor()
        try:
            fid = int(faculty_id)
        except (ValueError, TypeError):
            fid = None
        if not fid:
            cursor.close()
            conn.close()
            return jsonify([]), 200

        cursor.execute(
            "SELECT batch_id FROM tbl_batch_coordinator_allocation WHERE faculty_id = %s AND status = 'active' LIMIT 1",
            (fid,)
        )
        row = cursor.fetchone()
        if not row or not row.get('batch_id'):
            cursor.close()
            conn.close()
            return jsonify([]), 200
        batch_id = row.get('batch_id')

        base_sql = """
            SELECT
                CONCAT(st.first_name, ' ', st.last_name) AS student_name,
                st.enrollment_number,
                co.course_title AS course_name,
                s.session_date,
                s.session_start_time,
                s.session_end_time,
                ar.attendance_status
            FROM tbl_attendance_records ar
            JOIN tbl_attendance_sessions s ON ar.session_id = s.session_id
            LEFT JOIN tbl_courses co ON s.course_id = co.course_id
            JOIN tbl_students st ON ar.student_id = st.student_id
            WHERE ar.attendance_status = 'A'
              AND st.batch_id = %s
        """
        cursor.execute(base_sql, (batch_id,))
        rows = cursor.fetchall()
        result = []
        for r in rows:
            result.append({
                "student_name": r.get('student_name') or 'Unknown',
                "enrollment_number": r.get('enrollment_number'),
                "course_name": r.get('course_name') or 'Unknown',
                "date": r.get('session_date').isoformat() if isinstance(r.get('session_date'), (date, datetime)) else r.get('session_date'),
                "period": f"{r.get('session_start_time') or ''} - {r.get('session_end_time') or ''}",
                "status": r.get('attendance_status') or 'A'
            })
        cursor.close()
        conn.close()
        return jsonify(result), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/hod/dashboard', methods=['GET'])
def api_hod_dashboard():
    department_id = request.args.get('department_id')
    if not department_id:
        return jsonify({"error": "department_id is required"}), 400
    try:
        did = int(department_id)
    except (ValueError, TypeError):
        return jsonify({"error": "invalid department_id"}), 400
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT department_name FROM tbl_departments WHERE department_id = %s
            """,
            (did,)
        )
        dept = cursor.fetchone() or {}
        cursor.execute(
            """
            SELECT COUNT(*) AS total_students
            FROM tbl_students s
            JOIN tbl_programs p ON s.program_id = p.program_id
            WHERE p.department_id = %s AND s.status = 'active'
            """,
            (did,)
        )
        row = cursor.fetchone() or {}
        total_students = row.get('total_students') or 0

        today = date.today()
        cursor.execute(
            """
            SELECT
                SUM(CASE WHEN ar.attendance_status = 'P' THEN 1 ELSE 0 END) AS present_count,
                SUM(CASE WHEN ar.attendance_status = 'A' THEN 1 ELSE 0 END) AS absent_count
            FROM tbl_attendance_records ar
            JOIN tbl_attendance_sessions s ON ar.session_id = s.session_id
            JOIN tbl_students st ON ar.student_id = st.student_id
            JOIN tbl_programs p ON st.program_id = p.program_id
            WHERE s.session_date = %s AND p.department_id = %s
            """,
            (today, did)
        )
        today_row = cursor.fetchone() or {}
        today_present = today_row.get('present_count') or 0
        today_absent = today_row.get('absent_count') or 0

        start_week = today - timedelta(days=today.weekday())
        weekly = []
        for i in range(6):
            d = start_week + timedelta(days=i)
            cursor.execute(
                """
                SELECT
                    SUM(CASE WHEN ar.attendance_status = 'P' THEN 1 ELSE 0 END) AS present_count,
                    SUM(CASE WHEN ar.attendance_status = 'A' THEN 1 ELSE 0 END) AS absent_count
                FROM tbl_attendance_records ar
                JOIN tbl_attendance_sessions s ON ar.session_id = s.session_id
                JOIN tbl_students st ON ar.student_id = st.student_id
                JOIN tbl_programs p ON st.program_id = p.program_id
                WHERE s.session_date = %s AND p.department_id = %s
                """,
                (d, did)
            )
            wrow = cursor.fetchone() or {}
            weekly.append({
                "date": d.isoformat(),
                "present": wrow.get('present_count') or 0,
                "absent": wrow.get('absent_count') or 0
            })

        cursor.close()
        conn.close()
        return jsonify({
            "department_id": did,
            "department_name": dept.get('department_name'),
            "total_students": total_students,
            "today_present": today_present,
            "today_absent": today_absent,
            "weekly": weekly
        }), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/hod/dashboard-summary', methods=['GET'])
def api_hod_dashboard_summary():
    """
    Returns department-level summary metrics for HOD dashboard.
    Expects faculty_id (mapped from HOD login's faculty record).
    """
    faculty_id = request.args.get('faculty_id')
    if not faculty_id:
        return jsonify({"error": "faculty_id is required"}), 400
    try:
        fid = int(faculty_id)
    except (ValueError, TypeError):
        return jsonify({"error": "invalid faculty_id"}), 400
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        # Find department for this faculty (HOD)
        cursor.execute(
            "SELECT department_id FROM tbl_faculty WHERE faculty_id = %s LIMIT 1",
            (fid,)
        )
        row = cursor.fetchone()
        if not row or not row.get('department_id'):
            cursor.close()
            conn.close()
            return jsonify({"error": "No department mapped for this HOD user."}), 400
        dept_id = row.get('department_id')

        # Total programs under department
        cursor.execute(
            "SELECT COUNT(*) AS cnt FROM tbl_programs WHERE department_id = %s",
            (dept_id,)
        )
        total_programs = (cursor.fetchone() or {}).get('cnt') or 0

        # Total staff/faculty under department
        cursor.execute(
            "SELECT COUNT(*) AS cnt FROM tbl_faculty WHERE department_id = %s",
            (dept_id,)
        )
        total_staff = (cursor.fetchone() or {}).get('cnt') or 0

        # Total students under department (via program.department_id)
        cursor.execute(
            """
            SELECT COUNT(*) AS cnt
            FROM tbl_students s
            JOIN tbl_programs p ON s.program_id = p.program_id
            WHERE p.department_id = %s AND s.status = 'active'
            """,
            (dept_id,)
        )
        total_students = (cursor.fetchone() or {}).get('cnt') or 0

        # Total courses under department (via program.department_id)
        cursor.execute(
            """
            SELECT COUNT(*) AS cnt
            FROM tbl_courses c
            JOIN tbl_programs p ON c.program_id = p.program_id
            WHERE p.department_id = %s AND c.status = 'active'
            """,
            (dept_id,)
        )
        total_courses = (cursor.fetchone() or {}).get('cnt') or 0

        # Students with attendance below 75% in current semester
        cursor.execute("SELECT COALESCE(MAX(semester_id), 1) AS sid FROM tbl_semesters")
        current_sem_row = cursor.fetchone()
        current_semester_id = (current_sem_row or {}).get('sid') or 1
        cursor.execute(
            """
            SELECT COUNT(DISTINCT st.student_id) AS cnt
            FROM tbl_students st
            JOIN tbl_programs p ON st.program_id = p.program_id
            LEFT JOIN tbl_batches b ON st.batch_id = b.batch_id
            LEFT JOIN tbl_semesters sem ON st.current_semester = sem.semester_id
            LEFT JOIN (
                SELECT
                    ar.student_id,
                    COUNT(DISTINCT s.session_id) AS total_classes,
                    SUM(CASE WHEN ar.attendance_status = 'P' THEN 1 ELSE 0 END) AS present_days,
                    SUM(CASE WHEN ar.attendance_status = 'A' THEN 1 ELSE 0 END) AS absent_days
                FROM tbl_attendance_records ar
                JOIN tbl_attendance_sessions s ON ar.session_id = s.session_id
                LEFT JOIN tbl_courses c ON s.course_id = c.course_id
                WHERE c.semester_id = %s
                GROUP BY ar.student_id
            ) agg ON st.student_id = agg.student_id
            WHERE p.department_id = %s AND st.status = 'active'
              AND COALESCE(agg.total_classes, 0) > 0
              AND (COALESCE(agg.total_classes, 0) - COALESCE(agg.absent_days, 0)) / COALESCE(agg.total_classes, 0) * 100 < 75
            """,
            (current_semester_id, dept_id)
        )
        students_below_75 = (cursor.fetchone() or {}).get('cnt') or 0

        cursor.close()
        conn.close()
        return jsonify({
            "department_id": dept_id,
            "total_programs": total_programs,
            "total_staff": total_staff,
            "total_students": total_students,
            "total_courses": total_courses,
            "students_below_75": students_below_75
        }), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


def _hod_dept_from_faculty(cursor, faculty_id):
    """Return department_id for HOD from tbl_faculty. Returns None if not found."""
    try:
        fid = int(faculty_id)
    except (ValueError, TypeError):
        return None
    cursor.execute(
        "SELECT department_id FROM tbl_faculty WHERE faculty_id = %s LIMIT 1",
        (fid,)
    )
    row = cursor.fetchone()
    return (row.get('department_id') if row else None)


@app.route('/api/hod/filter-options', methods=['GET'])
def api_hod_filter_options():
    faculty_id = request.args.get('faculty_id')
    if not faculty_id:
        return jsonify({"error": "faculty_id is required"}), 400
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        dept_id = _hod_dept_from_faculty(cursor, faculty_id)
        if not dept_id:
            cursor.close()
            conn.close()
            return jsonify({"error": "No department mapped for this HOD user."}), 400
        cursor.execute(
            "SELECT program_id, program_name FROM tbl_programs WHERE department_id = %s AND status = 'active' ORDER BY program_name",
            (dept_id,)
        )
        programs = cursor.fetchall()
        cursor.execute(
            """SELECT b.batch_id, b.batch_name, b.program_id FROM tbl_batches b
               JOIN tbl_programs p ON b.program_id = p.program_id
               WHERE p.department_id = %s ORDER BY b.batch_name""",
            (dept_id,)
        )
        batches = cursor.fetchall()
        cursor.execute("SELECT semester_id, semester_name FROM tbl_semesters ORDER BY semester_id")
        semesters = cursor.fetchall()
        cursor.execute(
            """SELECT c.class_id, c.class_name, c.batch_id FROM tbl_classes c
               JOIN tbl_batches b ON c.batch_id = b.batch_id
               JOIN tbl_programs p ON b.program_id = p.program_id
               WHERE p.department_id = %s AND c.status = 'active' ORDER BY c.class_name""",
            (dept_id,)
        )
        classes = cursor.fetchall()
        cursor.close()
        conn.close()
        return jsonify({
            "programs": programs,
            "batches": batches,
            "semesters": semesters,
            "classes": classes
        }), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/hod/reports/semester-attendance', methods=['GET'])
def api_hod_semester_attendance():
    faculty_id = request.args.get('faculty_id')
    program_id = request.args.get('program_id')
    batch_id = request.args.get('batch_id')
    semester_id = request.args.get('semester_id')
    class_id = request.args.get('class_id')
    if not faculty_id:
        return jsonify({"error": "faculty_id is required"}), 400
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        dept_id = _hod_dept_from_faculty(cursor, faculty_id)
        if not dept_id:
            cursor.close()
            conn.close()
            return jsonify({"error": "No department mapped for this HOD user."}), 400

        sql = """
            SELECT
                st.student_id,
                st.email,
                CONCAT(st.first_name, ' ', st.last_name) AS student_name,
                st.enrollment_number AS register_number,
                d.department_name,
                p.program_name,
                b.batch_name,
                cls.class_name,
                sem.semester_name,
                COALESCE(agg.total_classes, 0) AS total_classes,
                COALESCE(agg.present_days, 0) AS present_days,
                COALESCE(agg.absent_days, 0) AS absent_days
            FROM tbl_students st
            JOIN tbl_programs p ON st.program_id = p.program_id
            LEFT JOIN tbl_departments d ON p.department_id = d.department_id
            LEFT JOIN tbl_batches b ON st.batch_id = b.batch_id
            LEFT JOIN tbl_classes cls ON st.class_id = cls.class_id
            LEFT JOIN tbl_semesters sem ON st.current_semester = sem.semester_id
            LEFT JOIN (
                SELECT
                    ar.student_id,
                    COUNT(DISTINCT s.session_id) AS total_classes,
                    SUM(CASE WHEN ar.attendance_status = 'P' THEN 1 ELSE 0 END) AS present_days,
                    SUM(CASE WHEN ar.attendance_status = 'A' THEN 1 ELSE 0 END) AS absent_days
                FROM tbl_attendance_records ar
                JOIN tbl_attendance_sessions s ON ar.session_id = s.session_id
                LEFT JOIN tbl_courses c ON s.course_id = c.course_id
                WHERE 1=1
            """ + (" AND c.semester_id = %s" if semester_id else "") + """
                GROUP BY ar.student_id
            ) agg ON st.student_id = agg.student_id
            WHERE p.department_id = %s AND st.status = 'active'
        """
        qparams = [dept_id]
        if semester_id:
            try:
                qparams.insert(0, int(semester_id))
            except (ValueError, TypeError):
                pass
        if program_id:
            try:
                qparams.append(int(program_id))
                sql += " AND st.program_id = %s"
            except (ValueError, TypeError):
                pass
        if batch_id:
            try:
                qparams.append(int(batch_id))
                sql += " AND st.batch_id = %s"
            except (ValueError, TypeError):
                pass
        if semester_id:
            try:
                qparams.append(int(semester_id))
                sql += " AND st.current_semester = %s"
            except (ValueError, TypeError):
                pass
        if class_id:
            try:
                qparams.append(int(class_id))
                sql += " AND (st.class_id = %s OR st.class_id IS NULL)"
            except (ValueError, TypeError):
                pass
        sql += " ORDER BY st.enrollment_number"
        cursor.execute(sql, tuple(qparams))
        rows = cursor.fetchall()
        result = []
        for r in rows:
            total = r.get('total_classes') or 0
            present = r.get('present_days') or 0
            absent = r.get('absent_days') or 0
            pct = (present / total * 100) if total else 0
            result.append({
                "student_id": r.get('student_id'),
                "email": (r.get('email') or '').strip() or None,
                "student_name": r.get('student_name') or '',
                "register_number": r.get('register_number') or '',
                "department_name": r.get('department_name') or '',
                "program_name": r.get('program_name') or '',
                "batch_name": r.get('batch_name') or '',
                "class_name": r.get('class_name') or '',
                "semester_name": r.get('semester_name') or '',
                "total_classes": total,
                "present_days": present,
                "absent_days": absent,
                "attendance_percentage": round(pct, 2)
            })
        cursor.close()
        conn.close()
        return jsonify(result), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/admin/semester-attendance-report', methods=['GET'])
def api_admin_semester_attendance_report():
    """
    Semester wise attendance report for Admin users.
    Supports filters:
    - department_id, program_id, batch_id, semester_id, class_id
    """
    department_id = request.args.get('department_id')
    program_id = request.args.get('program_id')
    batch_id = request.args.get('batch_id')
    semester_id = request.args.get('semester_id')
    class_id = request.args.get('class_id')
    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        sql = """
            SELECT
                st.student_id,
                CONCAT(st.first_name, ' ', st.last_name) AS student_name,
                st.enrollment_number AS register_number,
                d.department_name,
                p.program_name,
                b.batch_name,
                cls.class_name,
                sem.semester_name,
                COALESCE(agg.total_classes, 0) AS total_classes,
                COALESCE(agg.present_days, 0) AS present_days,
                COALESCE(agg.absent_days, 0) AS absent_days
            FROM tbl_students st
            JOIN tbl_programs p ON st.program_id = p.program_id
            LEFT JOIN tbl_departments d ON p.department_id = d.department_id
            LEFT JOIN tbl_batches b ON st.batch_id = b.batch_id
            LEFT JOIN tbl_classes cls ON st.class_id = cls.class_id
            LEFT JOIN tbl_semesters sem ON st.current_semester = sem.semester_id
            LEFT JOIN (
                SELECT
                    ar.student_id,
                    COUNT(DISTINCT s.session_id) AS total_classes,
                    SUM(CASE WHEN ar.attendance_status = 'P' THEN 1 ELSE 0 END) AS present_days,
                    SUM(CASE WHEN ar.attendance_status = 'A' THEN 1 ELSE 0 END) AS absent_days
                FROM tbl_attendance_records ar
                JOIN tbl_attendance_sessions s ON ar.session_id = s.session_id
                LEFT JOIN tbl_courses c ON s.course_id = c.course_id
                WHERE 1=1
        """ + (" AND c.semester_id = %s" if semester_id else "") + """
                GROUP BY ar.student_id
            ) agg ON st.student_id = agg.student_id
            WHERE st.status = 'active'
        """
        qparams = []
        if semester_id:
            try:
                qparams.append(int(semester_id))
            except (ValueError, TypeError):
                pass
        if department_id:
            try:
                qparams.append(int(department_id))
                sql += " AND d.department_id = %s"
            except (ValueError, TypeError):
                pass
        if program_id:
            try:
                qparams.append(int(program_id))
                sql += " AND st.program_id = %s"
            except (ValueError, TypeError):
                pass
        if batch_id:
            try:
                qparams.append(int(batch_id))
                sql += " AND st.batch_id = %s"
            except (ValueError, TypeError):
                pass
        if semester_id:
            try:
                qparams.append(int(semester_id))
                sql += " AND st.current_semester = %s"
            except (ValueError, TypeError):
                pass
        if class_id:
            try:
                qparams.append(int(class_id))
                sql += " AND (st.class_id = %s OR st.class_id IS NULL)"
            except (ValueError, TypeError):
                pass

        sql += " ORDER BY st.enrollment_number"
        cursor.execute(sql, tuple(qparams))
        rows = cursor.fetchall()
        result = []
        for r in rows:
            total = r.get('total_classes') or 0
            present = r.get('present_days') or 0
            absent = r.get('absent_days') or 0
            pct = (present / total * 100) if total else 0
            result.append({
                "student_id": r.get('student_id'),
                "student_name": r.get('student_name') or '',
                "register_number": r.get('register_number') or '',
                "department_name": r.get('department_name') or '',
                "program_name": r.get('program_name') or '',
                "batch_name": r.get('batch_name') or '',
                "class_name": r.get('class_name') or '',
                "semester_name": r.get('semester_name') or '',
                "total_classes": total,
                "present_days": present,
                "absent_days": absent,
                "attendance_percentage": round(pct, 2)
            })
        cursor.close()
        conn.close()
        return jsonify(result), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/admin/subject-wise-attendance', methods=['GET'])
def api_admin_subject_wise_attendance():
    """
    Subject-wise attendance percentages per student for Admin.
    Filters:
    - department_id, program_id, batch_id, semester_id, class_id
    """
    department_id = request.args.get('department_id')
    program_id = request.args.get('program_id')
    batch_id = request.args.get('batch_id')
    semester_id = request.args.get('semester_id')
    class_id = request.args.get('class_id')
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        sql = """
            SELECT
                st.student_id,
                st.email,
                CONCAT(st.first_name, ' ', st.last_name) AS student_name,
                st.enrollment_number AS register_number,
                d.department_name,
                p.program_name,
                b.batch_name,
                cls.class_name,
                c.course_id,
                c.course_title AS course_name,
                COALESCE(SUM(CASE WHEN ar.attendance_status = 'P' THEN 1 ELSE 0 END), 0) AS present_classes,
                COUNT(ar.attendance_id) AS total_classes
            FROM tbl_attendance_records ar
            JOIN tbl_attendance_sessions s ON ar.session_id = s.session_id
            JOIN tbl_students st ON ar.student_id = st.student_id
            LEFT JOIN tbl_programs p ON st.program_id = p.program_id
            LEFT JOIN tbl_departments d ON p.department_id = d.department_id
            LEFT JOIN tbl_batches b ON st.batch_id = b.batch_id
            LEFT JOIN tbl_classes cls ON st.class_id = cls.class_id
            LEFT JOIN tbl_courses c ON s.course_id = c.course_id
            LEFT JOIN tbl_semesters sem ON st.current_semester = sem.semester_id
            WHERE st.status = 'active'
        """
        qparams = []
        if department_id:
            try:
                qparams.append(int(department_id))
                sql += " AND d.department_id = %s"
            except (ValueError, TypeError):
                pass
        if program_id:
            try:
                qparams.append(int(program_id))
                sql += " AND st.program_id = %s"
            except (ValueError, TypeError):
                pass
        if batch_id:
            try:
                qparams.append(int(batch_id))
                sql += " AND st.batch_id = %s"
            except (ValueError, TypeError):
                pass
        if semester_id:
            try:
                qparams.append(int(semester_id))
                sql += " AND st.current_semester = %s"
            except (ValueError, TypeError):
                pass
        if class_id:
            try:
                qparams.append(int(class_id))
                sql += " AND (st.class_id = %s OR st.class_id IS NULL)"
            except (ValueError, TypeError):
                pass

        sql += """
            GROUP BY
                st.student_id,
                st.email,
                d.department_name,
                p.program_name,
                b.batch_name,
                cls.class_name,
                c.course_id,
                c.course_title
            HAVING COUNT(ar.attendance_id) > 0
            ORDER BY d.department_name, p.program_name, b.batch_name, st.enrollment_number, c.course_title
        """
        cursor.execute(sql, tuple(qparams))
        rows = cursor.fetchall()
        result = []
        for r in rows:
            total = r.get('total_classes') or 0
            present = r.get('present_classes') or 0
            pct = (present / total * 100) if total else 0
            result.append({
                "student_id": r.get('student_id'),
                "email": (r.get('email') or '').strip() or None,
                "student_name": r.get('student_name') or '',
                "register_number": r.get('register_number') or '',
                "department_name": r.get('department_name') or '',
                "program_name": r.get('program_name') or '',
                "batch_name": r.get('batch_name') or '',
                "class_name": r.get('class_name') or '',
                "course_id": r.get('course_id'),
                "course_name": r.get('course_name') or '',
                "attendance_percentage": round(pct, 2)
            })
        cursor.close()
        conn.close()
        return jsonify(result), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/hod/reports/semester-absent', methods=['GET'])
def api_hod_semester_absent():
    faculty_id = request.args.get('faculty_id')
    program_id = request.args.get('program_id')
    batch_id = request.args.get('batch_id')
    semester_id = request.args.get('semester_id')
    class_id = request.args.get('class_id')
    if not faculty_id:
        return jsonify({"error": "faculty_id is required"}), 400
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        dept_id = _hod_dept_from_faculty(cursor, faculty_id)
        if not dept_id:
            cursor.close()
            conn.close()
            return jsonify({"error": "No department mapped for this HOD user."}), 400

        sql = """
            SELECT
                st.student_id,
                CONCAT(st.first_name, ' ', st.last_name) AS student_name,
                st.enrollment_number AS register_number,
                p.program_name,
                b.batch_name,
                cls.class_name,
                sem.semester_name,
                COALESCE(agg.total_classes, 0) AS total_classes,
                COALESCE(agg.absent_days, 0) AS total_absent_days
            FROM tbl_students st
            JOIN tbl_programs p ON st.program_id = p.program_id
            LEFT JOIN tbl_batches b ON st.batch_id = b.batch_id
            LEFT JOIN tbl_classes cls ON st.class_id = cls.class_id
            LEFT JOIN tbl_semesters sem ON st.current_semester = sem.semester_id
            LEFT JOIN (
                SELECT
                    ar.student_id,
                    COUNT(DISTINCT s.session_id) AS total_classes,
                    SUM(CASE WHEN ar.attendance_status = 'A' THEN 1 ELSE 0 END) AS absent_days
                FROM tbl_attendance_records ar
                JOIN tbl_attendance_sessions s ON ar.session_id = s.session_id
                LEFT JOIN tbl_courses c ON s.course_id = c.course_id
                WHERE 1=1
            """ + (" AND c.semester_id = %s" if semester_id else "") + """
                GROUP BY ar.student_id
            ) agg ON st.student_id = agg.student_id
            WHERE p.department_id = %s AND st.status = 'active'
        """
        qparams = [dept_id]
        if semester_id:
            try:
                qparams.insert(0, int(semester_id))
            except (ValueError, TypeError):
                pass
        if program_id:
            try:
                qparams.append(int(program_id))
                sql += " AND st.program_id = %s"
            except (ValueError, TypeError):
                pass
        if batch_id:
            try:
                qparams.append(int(batch_id))
                sql += " AND st.batch_id = %s"
            except (ValueError, TypeError):
                pass
        if semester_id:
            try:
                qparams.append(int(semester_id))
                sql += " AND st.current_semester = %s"
            except (ValueError, TypeError):
                pass
        if class_id:
            try:
                qparams.append(int(class_id))
                sql += " AND (st.class_id = %s OR st.class_id IS NULL)"
            except (ValueError, TypeError):
                pass
        sql += " ORDER BY st.enrollment_number"
        cursor.execute(sql, tuple(qparams))
        rows = cursor.fetchall()
        result = []
        for r in rows:
            result.append({
                "student_id": r.get('student_id'),
                "student_name": r.get('student_name') or '',
                "register_number": r.get('register_number') or '',
                "program_name": r.get('program_name') or '',
                "batch_name": r.get('batch_name') or '',
                "class_name": r.get('class_name') or '',
                "semester_name": r.get('semester_name') or '',
                "total_classes": r.get('total_classes') or 0,
                "total_absent_days": r.get('total_absent_days') or 0
            })
        cursor.close()
        conn.close()
        return jsonify(result), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/hod/subject-wise-attendance', methods=['GET'])
def api_hod_subject_wise_attendance():
    """
    Subject-wise attendance percentages per student for HOD, scoped to their department.
    Filters:
    - program_id, batch_id, semester_id, class_id
    """
    faculty_id = request.args.get('faculty_id')
    program_id = request.args.get('program_id')
    batch_id = request.args.get('batch_id')
    semester_id = request.args.get('semester_id')
    class_id = request.args.get('class_id')
    if not faculty_id:
        return jsonify({"error": "faculty_id is required"}), 400
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        dept_id = _hod_dept_from_faculty(cursor, faculty_id)
        if not dept_id:
            cursor.close()
            conn.close()
            return jsonify({"error": "No department mapped for this HOD user."}), 400

        sql = """
            SELECT
                st.student_id,
                st.email,
                CONCAT(st.first_name, ' ', st.last_name) AS student_name,
                st.enrollment_number AS register_number,
                p.program_name,
                b.batch_name,
                cls.class_name,
                c.course_id,
                c.course_title AS course_name,
                COALESCE(SUM(CASE WHEN ar.attendance_status = 'P' THEN 1 ELSE 0 END), 0) AS present_classes,
                COUNT(ar.attendance_id) AS total_classes
            FROM tbl_attendance_records ar
            JOIN tbl_attendance_sessions s ON ar.session_id = s.session_id
            JOIN tbl_students st ON ar.student_id = st.student_id
            JOIN tbl_programs p ON st.program_id = p.program_id
            LEFT JOIN tbl_batches b ON st.batch_id = b.batch_id
            LEFT JOIN tbl_classes cls ON st.class_id = cls.class_id
            LEFT JOIN tbl_courses c ON s.course_id = c.course_id
            LEFT JOIN tbl_semesters sem ON st.current_semester = sem.semester_id
            WHERE st.status = 'active'
              AND p.department_id = %s
        """
        qparams = [dept_id]
        if program_id:
            try:
                qparams.append(int(program_id))
                sql += " AND st.program_id = %s"
            except (ValueError, TypeError):
                pass
        if batch_id:
            try:
                qparams.append(int(batch_id))
                sql += " AND st.batch_id = %s"
            except (ValueError, TypeError):
                pass
        if semester_id:
            try:
                qparams.append(int(semester_id))
                sql += " AND st.current_semester = %s"
            except (ValueError, TypeError):
                pass
        if class_id:
            try:
                qparams.append(int(class_id))
                sql += " AND (st.class_id = %s OR st.class_id IS NULL)"
            except (ValueError, TypeError):
                pass

        sql += """
            GROUP BY
                st.student_id,
                st.email,
                p.program_name,
                b.batch_name,
                cls.class_name,
                c.course_id,
                c.course_title
            HAVING COUNT(ar.attendance_id) > 0
            ORDER BY p.program_name, b.batch_name, st.enrollment_number, c.course_title
        """
        cursor.execute(sql, tuple(qparams))
        rows = cursor.fetchall()
        result = []
        for r in rows:
            total = r.get('total_classes') or 0
            present = r.get('present_classes') or 0
            pct = (present / total * 100) if total else 0
            result.append({
                "student_id": r.get('student_id'),
                "email": (r.get('email') or '').strip() or None,
                "student_name": r.get('student_name') or '',
                "register_number": r.get('register_number') or '',
                "program_name": r.get('program_name') or '',
                "batch_name": r.get('batch_name') or '',
                "class_name": r.get('class_name') or '',
                "course_id": r.get('course_id'),
                "course_name": r.get('course_name') or '',
                "attendance_percentage": round(pct, 2)
            })
        cursor.close()
        conn.close()
        return jsonify(result), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/staff/subject-wise-attendance', methods=['GET'])
def api_staff_subject_wise_attendance():
    """
    Subject-wise attendance percentages per student for batch coordinators (staff).
    Restricted to the batch/class where the faculty is batch coordinator.
    """
    faculty_id = request.args.get('faculty_id')
    if not faculty_id:
        return jsonify({"error": "faculty_id is required"}), 400
    try:
        try:
            fid = int(faculty_id)
        except (ValueError, TypeError):
            return jsonify({"error": "invalid faculty_id"}), 400
        conn = get_db_connection()
        cursor = conn.cursor()

        cursor.execute(
            """
            SELECT batch_id, class_id
            FROM tbl_batch_coordinator_allocation
            WHERE faculty_id = %s AND status = 'active'
            LIMIT 1
            """,
            (fid,),
        )
        coord = cursor.fetchone()
        if not coord or not coord.get("batch_id"):
            cursor.close()
            conn.close()
            return jsonify([]), 200
        batch_id = coord.get("batch_id")
        class_id = coord.get("class_id")

        sql = """
            SELECT
                st.student_id,
                st.email,
                CONCAT(st.first_name, ' ', st.last_name) AS student_name,
                st.enrollment_number AS register_number,
                p.program_name,
                b.batch_name,
                cls.class_name,
                c.course_id,
                c.course_title AS course_name,
                COALESCE(SUM(CASE WHEN ar.attendance_status = 'P' THEN 1 ELSE 0 END), 0) AS present_classes,
                COUNT(ar.attendance_id) AS total_classes
            FROM tbl_attendance_records ar
            JOIN tbl_attendance_sessions s ON ar.session_id = s.session_id
            JOIN tbl_students st ON ar.student_id = st.student_id
            JOIN tbl_programs p ON st.program_id = p.program_id
            LEFT JOIN tbl_batches b ON st.batch_id = b.batch_id
            LEFT JOIN tbl_classes cls ON st.class_id = cls.class_id
            LEFT JOIN tbl_courses c ON s.course_id = c.course_id
            LEFT JOIN tbl_semesters sem ON st.current_semester = sem.semester_id
            WHERE st.status = 'active'
              AND st.batch_id = %s
        """
        qparams = [batch_id]
        if class_id:
            sql += " AND (st.class_id = %s OR st.class_id IS NULL)"
            qparams.append(class_id)

        sql += """
            GROUP BY
                st.student_id,
                st.email,
                p.program_name,
                b.batch_name,
                cls.class_name,
                c.course_id,
                c.course_title
            HAVING COUNT(ar.attendance_id) > 0
            ORDER BY p.program_name, b.batch_name, st.enrollment_number, c.course_title
        """
        cursor.execute(sql, tuple(qparams))
        rows = cursor.fetchall()
        result = []
        for r in rows:
            total = r.get('total_classes') or 0
            present = r.get('present_classes') or 0
            pct = (present / total * 100) if total else 0
            result.append({
                "student_id": r.get('student_id'),
                "email": (r.get('email') or '').strip() or None,
                "student_name": r.get('student_name') or '',
                "register_number": r.get('register_number') or '',
                "program_name": r.get('program_name') or '',
                "batch_name": r.get('batch_name') or '',
                "class_name": r.get('class_name') or '',
                "course_id": r.get('course_id'),
                "course_name": r.get('course_name') or '',
                "attendance_percentage": round(pct, 2)
            })
        cursor.close()
        conn.close()
        return jsonify(result), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/admin/semester-absent-report', methods=['GET'])
def api_admin_semester_absent_report():
    """
    Semester wise absent report for Admin users.
    Supports filters:
    - department_id, program_id, batch_id, semester_id, class_id
    """
    department_id = request.args.get('department_id')
    program_id = request.args.get('program_id')
    batch_id = request.args.get('batch_id')
    semester_id = request.args.get('semester_id')
    class_id = request.args.get('class_id')
    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        sql = """
            SELECT
                st.student_id,
                CONCAT(st.first_name, ' ', st.last_name) AS student_name,
                st.enrollment_number AS register_number,
                d.department_name,
                p.program_name,
                b.batch_name,
                cls.class_name,
                sem.semester_name,
                COALESCE(agg.total_classes, 0) AS total_classes,
                COALESCE(agg.absent_days, 0) AS total_absent_days
            FROM tbl_students st
            JOIN tbl_programs p ON st.program_id = p.program_id
            LEFT JOIN tbl_departments d ON p.department_id = d.department_id
            LEFT JOIN tbl_batches b ON st.batch_id = b.batch_id
            LEFT JOIN tbl_classes cls ON st.class_id = cls.class_id
            LEFT JOIN tbl_semesters sem ON st.current_semester = sem.semester_id
            LEFT JOIN (
                SELECT
                    ar.student_id,
                    COUNT(DISTINCT s.session_id) AS total_classes,
                    SUM(CASE WHEN ar.attendance_status = 'A' THEN 1 ELSE 0 END) AS absent_days
                FROM tbl_attendance_records ar
                JOIN tbl_attendance_sessions s ON ar.session_id = s.session_id
                LEFT JOIN tbl_courses c ON s.course_id = c.course_id
                WHERE 1=1
        """ + (" AND c.semester_id = %s" if semester_id else "") + """
                GROUP BY ar.student_id
            ) agg ON st.student_id = agg.student_id
            WHERE st.status = 'active'
        """
        qparams = []
        if semester_id:
            try:
                qparams.append(int(semester_id))
            except (ValueError, TypeError):
                pass
        if department_id:
            try:
                qparams.append(int(department_id))
                sql += " AND d.department_id = %s"
            except (ValueError, TypeError):
                pass
        if program_id:
            try:
                qparams.append(int(program_id))
                sql += " AND st.program_id = %s"
            except (ValueError, TypeError):
                pass
        if batch_id:
            try:
                qparams.append(int(batch_id))
                sql += " AND st.batch_id = %s"
            except (ValueError, TypeError):
                pass
        if semester_id:
            try:
                qparams.append(int(semester_id))
                sql += " AND st.current_semester = %s"
            except (ValueError, TypeError):
                pass
        if class_id:
            try:
                qparams.append(int(class_id))
                sql += " AND (st.class_id = %s OR st.class_id IS NULL)"
            except (ValueError, TypeError):
                pass

        sql += " ORDER BY st.enrollment_number"
        cursor.execute(sql, tuple(qparams))
        rows = cursor.fetchall()
        result = []
        for r in rows:
            total = r.get('total_classes') or 0
            absent = r.get('total_absent_days') or 0
            present = max(total - absent, 0)
            pct = (present / total * 100) if total else 0
            result.append({
                "student_id": r.get('student_id'),
                "student_name": r.get('student_name') or '',
                "register_number": r.get('register_number') or '',
                "department_name": r.get('department_name') or '',
                "program_name": r.get('program_name') or '',
                "batch_name": r.get('batch_name') or '',
                "class_name": r.get('class_name') or '',
                "semester_name": r.get('semester_name') or '',
                "total_classes": total,
                "total_absent_days": absent,
                "attendance_percentage": round(pct, 2)
            })
        cursor.close()
        conn.close()
        return jsonify(result), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/admin/department-attendance-comparison', methods=['GET'])
def api_admin_department_attendance_comparison():
    """
    Department level average attendance comparison for Admin users.
    Optional filters:
    - program_id, batch_id, semester_id
    """
    program_id = request.args.get('program_id')
    batch_id = request.args.get('batch_id')
    semester_id = request.args.get('semester_id')
    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        sql = """
            SELECT
                d.department_id,
                d.department_name,
                COUNT(DISTINCT st.student_id) AS total_students,
                COALESCE(SUM(agg.total_classes), 0) AS dept_total_classes,
                COALESCE(SUM(agg.present_days), 0) AS dept_present_days
            FROM tbl_departments d
            LEFT JOIN tbl_programs p ON p.department_id = d.department_id
            LEFT JOIN tbl_students st ON st.program_id = p.program_id
            LEFT JOIN (
                SELECT
                    ar.student_id,
                    COUNT(DISTINCT s.session_id) AS total_classes,
                    SUM(CASE WHEN ar.attendance_status = 'P' THEN 1 ELSE 0 END) AS present_days
                FROM tbl_attendance_records ar
                JOIN tbl_attendance_sessions s ON ar.session_id = s.session_id
                LEFT JOIN tbl_courses c ON s.course_id = c.course_id
                WHERE 1=1
        """ + (" AND c.semester_id = %s" if semester_id else "") + """
                GROUP BY ar.student_id
            ) agg ON st.student_id = agg.student_id
            WHERE d.status = 'active'
        """
        qparams = []
        if semester_id:
            try:
                qparams.append(int(semester_id))
            except (ValueError, TypeError):
                pass
        if program_id:
            try:
                qparams.append(int(program_id))
                sql += " AND p.program_id = %s"
            except (ValueError, TypeError):
                pass
        if batch_id:
            try:
                qparams.append(int(batch_id))
                sql += " AND st.batch_id = %s"
            except (ValueError, TypeError):
                pass

        sql += " GROUP BY d.department_id, d.department_name ORDER BY d.department_name"
        cursor.execute(sql, tuple(qparams))
        rows = cursor.fetchall()
        result = []
        for r in rows:
            total_classes = r.get('dept_total_classes') or 0
            present_days = r.get('dept_present_days') or 0
            pct = (present_days / total_classes * 100) if total_classes else 0
            result.append({
                "department_id": r.get('department_id'),
                "department_name": r.get('department_name') or '',
                "total_students": r.get('total_students') or 0,
                "average_attendance": round(pct, 2)
            })
        cursor.close()
        conn.close()
        return jsonify(result), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/hod/attendance-shortage', methods=['GET'])
def api_hod_attendance_shortage():
    """
    List students whose attendance percentage is below 75%.
    - HOD: scoped to their department (via faculty_id).
    - Admin: can view all departments or filter by department_id.
    """
    faculty_id = request.args.get('faculty_id')
    program_id = request.args.get('program_id')
    batch_id = request.args.get('batch_id')
    semester_id = request.args.get('semester_id')
    class_id = request.args.get('class_id')
    department_id = request.args.get('department_id')
    role = (request.args.get('role') or '').lower()
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        dept_id = None
        if role == 'admin':
            if department_id:
                try:
                    dept_id = int(department_id)
                except (ValueError, TypeError):
                    dept_id = None
        else:
            if not faculty_id:
                cursor.close()
                conn.close()
                return jsonify({"error": "faculty_id is required"}), 400
            dept_id = _hod_dept_from_faculty(cursor, faculty_id)
            if not dept_id:
                cursor.close()
                conn.close()
                return jsonify({"error": "No department mapped for this HOD user."}), 400

        sql = """
            SELECT
                st.student_id,
                CONCAT(st.first_name, ' ', st.last_name) AS student_name,
                st.enrollment_number AS register_number,
                p.program_name,
                b.batch_name,
                sem.semester_name,
                COALESCE(agg.total_classes, 0) AS total_classes,
                COALESCE(agg.present_days, 0) AS total_present,
                COALESCE(agg.absent_days, 0) AS total_absent
            FROM tbl_students st
            JOIN tbl_programs p ON st.program_id = p.program_id
            LEFT JOIN tbl_batches b ON st.batch_id = b.batch_id
            LEFT JOIN tbl_semesters sem ON st.current_semester = sem.semester_id
            LEFT JOIN (
                SELECT
                    ar.student_id,
                    COUNT(DISTINCT s.session_id) AS total_classes,
                    SUM(CASE WHEN ar.attendance_status = 'P' THEN 1 ELSE 0 END) AS present_days,
                    SUM(CASE WHEN ar.attendance_status = 'A' THEN 1 ELSE 0 END) AS absent_days
                FROM tbl_attendance_records ar
                JOIN tbl_attendance_sessions s ON ar.session_id = s.session_id
                LEFT JOIN tbl_courses c ON s.course_id = c.course_id
                WHERE 1=1
        """ + (" AND c.semester_id = %s" if semester_id else "") + """
                GROUP BY ar.student_id
            ) agg ON st.student_id = agg.student_id
            WHERE st.status = 'active'
              AND COALESCE(agg.total_classes, 0) > 0
              AND (COALESCE(agg.total_classes, 0) - COALESCE(agg.absent_days, 0)) / COALESCE(agg.total_classes, 0) * 100 < 75
        """
        qparams = []
        if semester_id:
            try:
                qparams.append(int(semester_id))
            except (ValueError, TypeError):
                pass
        if dept_id is not None:
            sql += " AND p.department_id = %s"
            qparams.append(dept_id)
        if program_id:
            try:
                qparams.append(int(program_id))
                sql += " AND st.program_id = %s"
            except (ValueError, TypeError):
                pass
        if batch_id:
            try:
                qparams.append(int(batch_id))
                sql += " AND st.batch_id = %s"
            except (ValueError, TypeError):
                pass
        if semester_id:
            try:
                qparams.append(int(semester_id))
                sql += " AND st.current_semester = %s"
            except (ValueError, TypeError):
                pass
        if class_id:
            try:
                qparams.append(int(class_id))
                sql += " AND (st.class_id = %s OR st.class_id IS NULL)"
            except (ValueError, TypeError):
                pass
        sql += " ORDER BY st.enrollment_number"
        cursor.execute(sql, tuple(qparams))
        rows = cursor.fetchall()
        result = []
        for r in rows:
            total = r.get('total_classes') or 0
            present = r.get('total_present') or 0
            absent = r.get('total_absent') or 0
            pct = ((total - absent) / total * 100) if total else 0
            result.append({
                "student_id": r.get('student_id'),
                "student_name": r.get('student_name') or '',
                "register_number": r.get('register_number') or '',
                "program_name": r.get('program_name') or '',
                "batch_name": r.get('batch_name') or '',
                "semester_name": r.get('semester_name') or '',
                "total_classes": total,
                "total_present": present,
                "total_absent": absent,
                "attendance_percentage": round(pct, 2),
                "status": "Shortage"
            })
        cursor.close()
        conn.close()
        return jsonify(result), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/hod/reports/student-absence-details', methods=['GET'])
def api_hod_student_absence_details():
    faculty_id = request.args.get('faculty_id')
    student_id = request.args.get('student_id')
    semester_id = request.args.get('semester_id')
    batch_id = request.args.get('batch_id')
    class_id = request.args.get('class_id')
    if not faculty_id or not student_id:
        return jsonify({"error": "faculty_id and student_id are required"}), 400
    try:
        sid = int(student_id)
    except (ValueError, TypeError):
        return jsonify({"error": "invalid student_id"}), 400
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        dept_id = _hod_dept_from_faculty(cursor, faculty_id)
        if not dept_id:
            cursor.close()
            conn.close()
            return jsonify({"error": "No department mapped for this HOD user."}), 400

        cursor.execute(
            """
            SELECT st.student_id,
                   CONCAT(st.first_name, ' ', st.last_name) AS student_name,
                   st.enrollment_number AS register_number,
                   p.program_name,
                   b.batch_name,
                   sem.semester_name
            FROM tbl_students st
            JOIN tbl_programs p ON st.program_id = p.program_id
            LEFT JOIN tbl_batches b ON st.batch_id = b.batch_id
            LEFT JOIN tbl_semesters sem ON st.current_semester = sem.semester_id
            WHERE st.student_id = %s AND p.department_id = %s AND st.status = 'active'
            LIMIT 1
            """,
            (sid, dept_id)
        )
        student_row = cursor.fetchone()
        if not student_row:
            cursor.close()
            conn.close()
            return jsonify({"error": "Student not found or not in your department."}), 404

        sql = """
            SELECT
                s.session_date,
                s.session_start_time,
                s.session_end_time,
                COALESCE(c.course_title, c.course_code, '') AS course_name,
                ar.attendance_status
            FROM tbl_attendance_records ar
            JOIN tbl_attendance_sessions s ON ar.session_id = s.session_id
            LEFT JOIN tbl_courses c ON s.course_id = c.course_id
            WHERE ar.student_id = %s AND ar.attendance_status = 'A'
        """
        params = [sid]
        if semester_id:
            try:
                params.append(int(semester_id))
                sql += " AND c.semester_id = %s"
            except (ValueError, TypeError):
                pass
        if batch_id:
            try:
                params.append(int(batch_id))
                sql += " AND s.batch_id = %s"
            except (ValueError, TypeError):
                pass
        if class_id:
            try:
                params.append(int(class_id))
                sql += " AND s.class_id = %s"
            except (ValueError, TypeError):
                pass
        sql += " ORDER BY s.session_date, s.session_start_time"
        cursor.execute(sql, tuple(params))
        rows = cursor.fetchall()
        result_rows = []
        for r in rows:
            session_date = r.get('session_date')
            if isinstance(session_date, (date, datetime)):
                day_name = session_date.strftime('%A')
                date_str = session_date.strftime('%d-%m-%Y')
            else:
                day_name = ''
                date_str = str(session_date) if session_date else ''
            start_t = r.get('session_start_time')
            end_t = r.get('session_end_time')
            if start_t and hasattr(start_t, 'strftime'):
                start_s = start_t.strftime('%H:%M')
            else:
                start_s = str(start_t) if start_t else ''
            if end_t and hasattr(end_t, 'strftime'):
                end_s = end_t.strftime('%H:%M')
            else:
                end_s = str(end_t) if end_t else ''
            period = f"{start_s} - {end_s}" if (start_s or end_s) else '-'
            result_rows.append({
                "date": date_str,
                "day": day_name,
                "course_name": r.get('course_name') or 'Unknown',
                "period": period,
                "status": "Absent"
            })
        student_info = {
            "student_name": student_row.get('student_name') or '',
            "register_number": student_row.get('register_number') or '',
            "program_name": student_row.get('program_name') or '',
            "batch_name": student_row.get('batch_name') or '',
            "semester_name": student_row.get('semester_name') or ''
        }
        cursor.close()
        conn.close()
        return jsonify({
            "student": student_info,
            "total_absent_days": len(result_rows),
            "rows": result_rows
        }), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


def serialize_record(record):
    converted = {}
    for key, val in record.items():
        if isinstance(val, time):
            converted[key] = val.strftime('%H:%M:%S')
        elif isinstance(val, (datetime, date)):
            converted[key] = val.isoformat()
        elif isinstance(val, timedelta):
            converted[key] = str(val)
        elif isinstance(val, Decimal):
            converted[key] = float(val)
        else:
            converted[key] = val
    return converted

@app.route('/api/timetable', methods=['GET'])
def get_timetable():
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        timetable_id = request.args.get('timetable_id')
        faculty_id_param = request.args.get('faculty_id')
        day_param = request.args.get('day_of_week') or request.args.get('day')
        base_cols = """
            tt.timetable_id,
            tt.allocation_id,
            tt.day_of_week,
            tt.start_time,
            tt.end_time,
            tt.room_number,
            tt.building,
            tt.session_type,
            tt.period_name,
            tt.status,
            COALESCE(tt.batch_id, cl.batch_id) AS batch_id,
            tt.class_id,
            tt.course_id,
            co.program_id,
            co.department_id,
            COALESCE(b.batch_name, b_tt.batch_name) AS batch_name,
            cl.class_name,
            co.course_code,
            co.course_title,
            COALESCE(
                TRIM(CONCAT(IFNULL(f.first_name, ''), ' ', IFNULL(f.last_name, ''))),
                (SELECT TRIM(CONCAT(IFNULL(f2.first_name, ''), ' ', IFNULL(f2.last_name, '')))
                 FROM tbl_faculty_course_allocation fca2
                 JOIN tbl_faculty f2 ON fca2.faculty_id = f2.faculty_id
                 WHERE fca2.course_id = tt.course_id AND fca2.batch_id = tt.batch_id AND fca2.faculty_id IS NOT NULL
                 LIMIT 1)
            ) AS faculty_name,
            p.program_name,
            d.department_name
        """
        try:
            cursor.execute("SHOW COLUMNS FROM tbl_timetable LIKE 'cancellation_reason'")
            if cursor.fetchone():
                base_cols = base_cols.replace("tt.status,", "tt.status, tt.cancellation_reason,")
        except Exception:
            pass
        query = f"""
            SELECT {base_cols}
            FROM tbl_timetable tt
            LEFT JOIN tbl_classes cl ON tt.class_id = cl.class_id
            LEFT JOIN tbl_batches b ON cl.batch_id = b.batch_id
            LEFT JOIN tbl_batches b_tt ON tt.batch_id = b_tt.batch_id
            LEFT JOIN tbl_courses co ON tt.course_id = co.course_id
            LEFT JOIN tbl_programs p ON co.program_id = p.program_id
            LEFT JOIN tbl_departments d ON co.department_id = d.department_id
            LEFT JOIN tbl_faculty_course_allocation fca ON tt.allocation_id = fca.allocation_id
            LEFT JOIN tbl_faculty f ON fca.faculty_id = f.faculty_id
        """
        params = []
        conditions = []

        if timetable_id:
            try:
                tid = int(timetable_id)
                conditions.append("tt.timetable_id = %s")
                params.append(tid)
            except (TypeError, ValueError):
                pass

        # Optional filter: only periods allocated to a specific faculty member
        if faculty_id_param:
            try:
                fid = int(faculty_id_param)
                if fid > 0:
                    conditions.append("fca.faculty_id = %s")
                    params.append(fid)
            except (TypeError, ValueError):
                # ignore invalid faculty_id; behave as if not provided
                pass

        # Optional filter: specific day of week (e.g. 'Monday')
        if day_param:
            day_clean = day_param.strip()
            if day_clean:
                conditions.append("tt.day_of_week = %s")
                params.append(day_clean)

        if conditions:
            query += " WHERE " + " AND ".join(conditions)
        query += " ORDER BY tt.day_of_week, tt.start_time"
        cursor.execute(query, tuple(params))
        data = cursor.fetchall()
        cursor.close()
        conn.close()
        serialized = [serialize_record(dict(row)) for row in data]
        return jsonify(serialized), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/timetable', methods=['POST'])
def create_timetable_entry():
    try:
        data = request.get_json()
        if not data:
            return jsonify({"error": "Request body is required"}), 400
        batch_id = data.get('batch_id')
        class_id = data.get('class_id')
        course_id = data.get('course_id')
        if batch_id is None or class_id is None or course_id is None:
            return jsonify({"error": "batch_id, class_id, and course_id are required"}), 400

        conn = get_db_connection()
        cursor = conn.cursor()

        cursor.execute(
            "SELECT batch_id FROM tbl_classes WHERE class_id = %s",
            (class_id,)
        )
        class_row = cursor.fetchone()
        if not class_row:
            cursor.close()
            conn.close()
            return jsonify({"error": "Invalid class. Class not found."}), 400
        if int(class_row['batch_id']) != int(batch_id):
            cursor.close()
            conn.close()
            return jsonify({"error": "Class does not belong to the selected batch. Batch and class must match."}), 400

        cursor.execute(
            "SELECT program_id FROM tbl_batches WHERE batch_id = %s",
            (batch_id,)
        )
        batch_row = cursor.fetchone()
        cursor.execute(
            "SELECT program_id FROM tbl_courses WHERE course_id = %s",
            (course_id,)
        )
        course_row = cursor.fetchone()
        if not batch_row or not course_row:
            cursor.close()
            conn.close()
            return jsonify({"error": "Invalid batch or course."}), 400
        if int(batch_row['program_id']) != int(course_row['program_id']):
            cursor.close()
            conn.close()
            return jsonify({"error": "Batch and course must belong to the same program."}), 400

        day_of_week = data.get('day_of_week')
        start_time = data.get('start_time')
        end_time = data.get('end_time')
        if day_of_week and start_time and end_time:
            cursor.execute(
                """SELECT start_time, end_time FROM tbl_timetable
                   WHERE batch_id = %s AND class_id = %s AND day_of_week = %s AND (status IS NULL OR status != 'cancelled')""",
                (batch_id, class_id, day_of_week),
            )
            existing = cursor.fetchall()
            for ex in existing:
                if _times_overlap(start_time, end_time, ex['start_time'], ex['end_time']):
                    cursor.close()
                    conn.close()
                    return jsonify({"error": "Time conflict detected. Another period already exists for this class during the selected time."}), 400

        cursor.execute(
            """INSERT INTO tbl_timetable
               (allocation_id, day_of_week, start_time, end_time, room_number, building, session_type, status, batch_id, class_id, course_id, period_name)
               VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)""",
            (
                data['allocation_id'],
                data['day_of_week'],
                data['start_time'],
                data['end_time'],
                data.get('room_number'),
                data.get('building'),
                data.get('session_type', 'lecture'),
                data.get('status', 'active'),
                data['batch_id'],
                data['class_id'],
                data['course_id'],
                data.get('period_name')
            )
        )
        conn.commit()
        cursor.execute("SELECT * FROM tbl_timetable WHERE timetable_id = LAST_INSERT_ID()")
        new_record = cursor.fetchone()
        cursor.close()
        conn.close()
        serialized = serialize_record(dict(new_record)) if new_record else {}
        return jsonify(serialized), 201
    except Exception as e:
        return jsonify({"error": str(e)}), 400


def _require_staff_or_admin():
    """Return True if request is from admin or staff. Uses X-User-Type header from frontend."""
    user_type = (request.headers.get("X-User-Type") or request.headers.get("x-user-type") or "").strip().lower()
    return user_type in ("admin", "staff")


def _parse_time(v):
    """Parse time string HH:MM:SS or HH:MM to time object."""
    if v is None:
        return None
    if isinstance(v, time):
        return v
    s = str(v).strip()
    if not s:
        return None
    parts = s.replace(".", ":").split(":")
    h = int(parts[0]) if len(parts) > 0 else 0
    m = int(parts[1]) if len(parts) > 1 else 0
    sec = int(parts[2]) if len(parts) > 2 else 0
    return time(h, m, sec)


def _times_overlap(s1, e1, s2, e2):
    """True if [s1,e1) overlaps [s2,e2). End times are exclusive for same-period check."""
    t1s, t1e = _parse_time(s1), _parse_time(e1)
    t2s, t2e = _parse_time(s2), _parse_time(e2)
    if not all([t1s, t1e, t2s, t2e]):
        return False
    return t1s < t2e and t2s < t1e


@app.route('/api/period/update/<int:period_id>', methods=['PUT'])
def period_update(period_id):
    if not _require_staff_or_admin():
        return jsonify({"error": "Only admin or staff can update periods"}), 403
    try:
        data = request.get_json() or {}
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            """SELECT timetable_id, allocation_id, day_of_week, start_time, end_time, batch_id, class_id, status
               FROM tbl_timetable WHERE timetable_id = %s""",
            (period_id,),
        )
        row = cursor.fetchone()
        if not row:
            cursor.close()
            conn.close()
            return jsonify({"error": "Period not found"}), 404
        row = dict(row)
        if str(row.get("status") or "") == "cancelled":
            cursor.close()
            conn.close()
            return jsonify({"error": "Cannot edit a cancelled period"}), 400
        batch_id = row["batch_id"]
        class_id = row["class_id"]
        cursor.execute(
            "SELECT batch_id FROM tbl_classes WHERE class_id = %s",
            (class_id,)
        )
        class_row = cursor.fetchone()
        if class_row and class_row.get("batch_id") is not None:
            if batch_id != class_row["batch_id"]:
                batch_id = class_row["batch_id"]
        else:
            if class_id and batch_id:
                cursor.execute(
                    "SELECT 1 FROM tbl_classes WHERE class_id = %s AND batch_id = %s",
                    (class_id, batch_id)
                )
                if not cursor.fetchone():
                    cursor.close()
                    conn.close()
                    return jsonify({"error": "This timetable entry has an invalid combination: class does not belong to batch. Please contact admin to fix the data."}), 400
        day_of_week = row["day_of_week"]
        start_time = data.get("start_time") or row["start_time"]
        end_time = data.get("end_time") or row["end_time"]
        period_name = data.get("period_name") if "period_name" in data else row.get("period_name")
        allocation_id = data.get("allocation_id") if data.get("allocation_id") is not None else row["allocation_id"]
        course_id = data.get("course_id")
        session_type = data.get("session_type") or row.get("session_type") or "lecture"
        if allocation_id is not None and course_id is None:
            cursor.execute("SELECT course_id FROM tbl_faculty_course_allocation WHERE allocation_id = %s", (allocation_id,))
            arow = cursor.fetchone()
            if arow:
                course_id = arow["course_id"]
        if course_id is None:
            course_id = row.get("course_id")
        cursor.execute(
            """SELECT timetable_id, start_time, end_time FROM tbl_timetable
               WHERE batch_id = %s AND class_id = %s AND day_of_week = %s AND timetable_id != %s AND (status IS NULL OR status != 'cancelled')""",
            (batch_id, class_id, day_of_week, period_id),
        )
        others = cursor.fetchall()
        for o in others:
            if _times_overlap(start_time, end_time, o["start_time"], o["end_time"]):
                cursor.close()
                conn.close()
                return jsonify({"error": "Time conflict detected. Another period already exists for this class during the selected time."}), 400
        update_cols = "period_name = %s, allocation_id = %s, course_id = %s, start_time = %s, end_time = %s, session_type = %s"
        update_params = [period_name, allocation_id, course_id, start_time, end_time, session_type]
        if batch_id != row.get("batch_id"):
            update_cols += ", batch_id = %s"
            update_params.append(batch_id)
        update_params.append(period_id)
        cursor.execute(
            f"""UPDATE tbl_timetable SET {update_cols}, updated_at = NOW()
               WHERE timetable_id = %s""",
            tuple(update_params),
        )
        conn.commit()
        cursor.close()
        conn.close()
        return jsonify({"success": True}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/period/switch', methods=['POST'])
def period_switch():
    if not _require_staff_or_admin():
        return jsonify({"error": "Only admin or staff can switch periods"}), 403
    try:
        data = request.get_json() or {}
        id_a = data.get("timetable_id_a") or data.get("period_id_a")
        id_b = data.get("timetable_id_b") or data.get("period_id_b")
        if id_a is None or id_b is None:
            return jsonify({"error": "timetable_id_a and timetable_id_b are required"}), 400
        id_a, id_b = int(id_a), int(id_b)
        if id_a == id_b:
            return jsonify({"error": "Select two different periods"}), 400
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute(
            "SELECT timetable_id, day_of_week, start_time, end_time FROM tbl_timetable WHERE timetable_id IN (%s, %s)",
            (id_a, id_b),
        )
        rows = cursor.fetchall()
        if len(rows) != 2:
            cursor.close()
            conn.close()
            return jsonify({"error": "One or both periods not found"}), 404
        by_id = {int(r["timetable_id"]): dict(r) for r in rows}
        ra, rb = by_id.get(id_a), by_id.get(id_b)
        if ra["day_of_week"] != rb["day_of_week"]:
            cursor.close()
            conn.close()
            return jsonify({"error": "Both periods must be on the same day"}), 400
        cursor.execute(
            "UPDATE tbl_timetable SET start_time = %s, end_time = %s, updated_at = NOW() WHERE timetable_id = %s",
            (rb["start_time"], rb["end_time"], id_a),
        )
        cursor.execute(
            "UPDATE tbl_timetable SET start_time = %s, end_time = %s, updated_at = NOW() WHERE timetable_id = %s",
            (ra["start_time"], ra["end_time"], id_b),
        )
        conn.commit()
        cursor.close()
        conn.close()
        return jsonify({"success": True}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


def _ensure_cancelled_dates_table(cursor, conn):
    """Create tbl_timetable_cancelled_dates if it does not exist (per-date cancellation)."""
    try:
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS tbl_timetable_cancelled_dates (
                id INT NOT NULL AUTO_INCREMENT,
                timetable_id INT NOT NULL,
                cancelled_date DATE NOT NULL,
                cancellation_reason VARCHAR(500) NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (id),
                UNIQUE KEY uq_timetable_date (timetable_id, cancelled_date),
                FOREIGN KEY (timetable_id) REFERENCES tbl_timetable(timetable_id) ON DELETE CASCADE
            )
        """)
        conn.commit()
    except Exception:
        pass


@app.route('/api/period/cancel/<int:period_id>', methods=['PUT'])
def period_cancel(period_id):
    if not _require_staff_or_admin():
        return jsonify({"error": "Only admin or staff can cancel periods"}), 403
    try:
        data = request.get_json() or {}
        cancelled_date = (data.get("cancelled_date") or "").strip()
        reason = (data.get("cancellation_reason") or "").strip()
        if not cancelled_date:
            return jsonify({"error": "cancelled_date is required (YYYY-MM-DD). Cancellation applies only to this date; other Mondays are unaffected."}), 400
        try:
            day_dt = datetime.strptime(cancelled_date, '%Y-%m-%d').date()
        except ValueError:
            return jsonify({"error": "cancelled_date must be YYYY-MM-DD"}), 400

        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT timetable_id FROM tbl_timetable WHERE timetable_id = %s", (period_id,))
        row = cursor.fetchone()
        if not row:
            cursor.close()
            conn.close()
            return jsonify({"error": "Period not found"}), 404

        _ensure_cancelled_dates_table(cursor, conn)
        cursor.execute(
            """INSERT INTO tbl_timetable_cancelled_dates (timetable_id, cancelled_date, cancellation_reason)
               VALUES (%s, %s, %s)
               ON DUPLICATE KEY UPDATE cancellation_reason = VALUES(cancellation_reason)""",
            (period_id, cancelled_date, reason or None),
        )
        conn.commit()
        cursor.close()
        conn.close()
        return jsonify({"success": True, "message": "Class cancelled for the selected date only. Other days are unaffected."}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/period/uncancel/<int:period_id>', methods=['PUT'])
def period_uncancel(period_id):
    if not _require_staff_or_admin():
        return jsonify({"error": "Only admin or staff can reconduct periods"}), 403
    try:
        data = request.get_json() or {}
        cancelled_date = data.get("cancelled_date")
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT timetable_id, status FROM tbl_timetable WHERE timetable_id = %s", (period_id,))
        row = cursor.fetchone()
        if not row:
            cursor.close()
            conn.close()
            return jsonify({"error": "Period not found"}), 404

        if cancelled_date:
            _ensure_cancelled_dates_table(cursor, conn)
            cursor.execute(
                "DELETE FROM tbl_timetable_cancelled_dates WHERE timetable_id = %s AND cancelled_date = %s",
                (period_id, cancelled_date),
            )
            deleted = cursor.rowcount
            conn.commit()
            cursor.close()
            conn.close()
            if deleted == 0:
                return jsonify({"error": "No cancellation found for this date"}), 404
            return jsonify({"success": True}), 200

        if str(row.get("status") or "") != "cancelled":
            cursor.close()
            conn.close()
            return jsonify({"error": "Period is not cancelled"}), 400
        cursor.execute(
            "UPDATE tbl_timetable SET status = 'active', cancellation_reason = NULL, updated_at = NOW() WHERE timetable_id = %s",
            (period_id,),
        )
        conn.commit()
        cursor.close()
        conn.close()
        return jsonify({"success": True}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/period/<int:period_id>/cancelled-dates', methods=['GET'])
def period_cancelled_dates(period_id):
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        _ensure_cancelled_dates_table(cursor, conn)
        cursor.execute(
            """SELECT cancelled_date, cancellation_reason, created_at
               FROM tbl_timetable_cancelled_dates WHERE timetable_id = %s ORDER BY cancelled_date DESC""",
            (period_id,),
        )
        rows = cursor.fetchall()
        cursor.close()
        conn.close()
        return jsonify([dict(r) for r in rows]), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


# ========== ATTENDANCE SESSIONS APIs ==========
@app.route('/api/attendance-sessions', methods=['GET'])
def get_attendance_sessions():
    timetable_id = request.args.get('timetable_id')
    session_date = request.args.get('session_date')
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        query = "SELECT * FROM tbl_attendance_sessions"
        filters = []
        params = []
        if timetable_id:
            filters.append("timetable_id = %s")
            params.append(timetable_id)
        if session_date:
            filters.append("session_date = %s")
            params.append(session_date)
        if filters:
            query += " WHERE " + " AND ".join(filters)
        query += " ORDER BY session_date DESC"
        if timetable_id and not session_date:
            query += " LIMIT 1"
        cursor.execute(query, tuple(params))
        data = cursor.fetchall()
        cursor.close()
        conn.close()
        return jsonify(data), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


def _get_marker_user_type(cursor, marked_by_or_faculty_id):
    """Return user_type from tbl_login for the given user_id (staff=faculty_id). Admin/HOD bypass date restrictions."""
    if not marked_by_or_faculty_id:
        return None
    cursor.execute(
        "SELECT LOWER(COALESCE(user_type, '')) AS ut FROM tbl_login WHERE user_id = %s LIMIT 1",
        (marked_by_or_faculty_id,)
    )
    row = cursor.fetchone()
    return (row.get('ut') or '').strip() if row else None


@app.route('/api/attendance-sessions', methods=['POST'])
def create_attendance_session():
    try:
        data = request.get_json()
        timetable_id = data.get('timetable_id')
        session_date = data.get('session_date')
        attendance_records = data.get('attendance_records', [])

        if not timetable_id:
            return jsonify({"error": "Timetable ID is required"}), 400
        if not session_date:
            return jsonify({"error": "Session date is required"}), 400
        if not attendance_records:
            return jsonify({"error": "Attendance records are required"}), 400

        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT tt.*, fca.faculty_id
            FROM tbl_timetable tt
            LEFT JOIN tbl_faculty_course_allocation fca ON tt.allocation_id = fca.allocation_id
            WHERE tt.timetable_id = %s
        """, (timetable_id,))
        timetable_entry = cursor.fetchone()

        if not timetable_entry:
            cursor.close()
            conn.close()
            return jsonify({"error": "Timetable entry not found"}), 404

        faculty_id = timetable_entry.get('faculty_id')
        if not faculty_id:
            cursor.close()
            conn.close()
            return jsonify({"error": "Faculty allocation missing for this timetable entry"}), 400

        # Block marking if attendance is closed for this batch (per academic year)
        if _is_semester_attendance_closed(
            cursor,
            course_id=timetable_entry.get('course_id'),
            batch_id=timetable_entry.get('batch_id'),
            class_id=timetable_entry.get('class_id'),
        ):
            cursor.close()
            conn.close()
            return jsonify({"error": "Attendance for this semester is closed by Admin."}), 403

        try:
            cursor.execute(
                "SELECT 1 FROM tbl_timetable_cancelled_dates WHERE timetable_id = %s AND cancelled_date = %s",
                (timetable_id, session_date),
            )
            if cursor.fetchone():
                cursor.close()
                conn.close()
                return jsonify({"error": "This class is cancelled for the selected date. Choose another date or reconduct the class from My Timetable."}), 400
        except Exception:
            pass

        # Staff date validation: no future dates, no edits for dates older than LOCK_EDIT_DAYS
        marked_by = data.get('marked_by') or faculty_id
        marker_type = _get_marker_user_type(cursor, marked_by)
        if marker_type not in ('admin', 'hod'):
            try:
                day_dt = datetime.strptime(session_date, '%Y-%m-%d').date()
            except ValueError:
                cursor.close()
                conn.close()
                return jsonify({"error": "Invalid session_date format"}), 400
            today = date.today()
            if day_dt > today:
                cursor.close()
                conn.close()
                return jsonify({"error": "Attendance cannot be marked for future dates."}), 400
            days_diff = (today - day_dt).days
            if days_diff > LOCK_EDIT_DAYS:
                if not _has_approved_unlock(cursor, timetable_id, day_dt):
                    cursor.close()
                    conn.close()
                    return jsonify({"error": "Attendance for this date is locked. Please request unlock from Admin/HOD."}), 403

        # Substitute handling: if frontend provides actual_allocation_id, use it
        actual_allocation_id = data.get('actual_allocation_id') or data.get('actual_allocation')
        substitution = False
        actual_course_id = None
        actual_faculty_id = None
        actual_batch_id = None
        actual_class_id = None
        if actual_allocation_id:
            try:
                cursor.execute("SELECT * FROM tbl_faculty_course_allocation WHERE allocation_id=%s", (actual_allocation_id,))
                alloc = cursor.fetchone()
                if alloc:
                    actual_course_id = alloc.get('course_id')
                    actual_faculty_id = alloc.get('faculty_id')
                    actual_batch_id = alloc.get('batch_id')
                    actual_class_id = alloc.get('class_id') if 'class_id' in alloc else None
                    # If actual course differs from scheduled, mark substitution
                    if actual_course_id and actual_course_id != timetable_entry.get('course_id'):
                        substitution = True
                        # Mark original timetable entry as pending
                        try:
                            cursor.execute("UPDATE tbl_timetable SET status='pending' WHERE timetable_id=%s", (timetable_id,))
                        except Exception:
                            pass
            except Exception:
                # ignore allocation lookup errors
                pass

        cursor.execute(
            "SELECT * FROM tbl_attendance_sessions WHERE timetable_id = %s AND session_date = %s",
            (timetable_id, session_date)
        )
        session = cursor.fetchone()
        # If a session already exists and is locked, prevent any further edits
        if session and session.get('is_locked'):
            cursor.close()
            conn.close()
            return jsonify({
                "error": "Attendance is locked. Please contact HOD/Admin to unlock before editing."
            }), 403
        if not session:
            session_type = timetable_entry.get('session_type') or 'lecture'
            # If substitution occurred, use actual course/faculty/batch for the session
            insert_course_id = actual_course_id if substitution and actual_course_id else timetable_entry.get('course_id')
            insert_faculty_id = actual_faculty_id if substitution and actual_faculty_id else faculty_id
            insert_batch_id = actual_batch_id if substitution and actual_batch_id else timetable_entry.get('batch_id')
            insert_class_id = actual_class_id if substitution and actual_class_id else timetable_entry.get('class_id')
            cursor.execute(
                """
                INSERT INTO tbl_attendance_sessions 
                    (timetable_id, course_id, faculty_id, batch_id, class_id, session_date, session_start_time, session_end_time, session_type, status, marked_by, attendance_marked_at)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, NOW())
                """,
                (
                    timetable_entry['timetable_id'],
                    insert_course_id,
                    insert_faculty_id,
                    insert_batch_id,
                    insert_class_id,
                    session_date,
                    timetable_entry['start_time'],
                    timetable_entry['end_time'],
                    session_type,
                    'completed',
                    marked_by
                )
            )
            session_id = cursor.lastrowid
        else:
            session_id = session['session_id']

        present_count = 0
        for record in attendance_records:
            student_id = record.get('student_id')
            status = (record.get('attendance_status') or 'A').upper()
            if not student_id:
                continue
            if status not in {'P', 'A', 'L'}:
                status = 'A'
            if status == 'P':
                present_count += 1

            cursor.execute(
                "SELECT * FROM tbl_attendance_records WHERE session_id = %s AND student_id = %s",
                (session_id, student_id)
            )
            existing_record = cursor.fetchone()
            if existing_record:
                cursor.execute(
                    """
                    UPDATE tbl_attendance_records
                    SET attendance_status = %s,
                        attendance_date = (SELECT session_date FROM tbl_attendance_sessions WHERE session_id = %s),
                        marked_at = NOW()
                    WHERE attendance_id = %s
                    """,
                    (status, session_id, existing_record['attendance_id'])
                )
            else:
                cursor.execute(
                    """
                    INSERT INTO tbl_attendance_records (session_id, student_id, attendance_status, attendance_date, marked_by)
                    VALUES (%s, %s, %s, (SELECT session_date FROM tbl_attendance_sessions WHERE session_id = %s), %s)
                    """,
                    (session_id, student_id, status, session_id, marked_by)
                )

        cursor.execute(
            "UPDATE tbl_attendance_sessions SET total_students_present = %s WHERE session_id = %s",
            (present_count, session_id)
        )
        conn.commit()
        cursor.close()
        conn.close()
        return jsonify({"message": "Attendance recorded successfully", "session_id": session_id}), 201
    except Exception as e:
        return jsonify({"error": str(e)}), 400


@app.route('/api/attendance-records', methods=['GET'])
def get_attendance_records():
    session_id = request.args.get('session_id')
    timetable_id = request.args.get('timetable_id')
    session_date = request.args.get('session_date')
    if not session_id and (not timetable_id or not session_date):
        return jsonify({"error": "session_id or (timetable_id and session_date) is required"}), 400

    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        if session_id:
            cursor.execute("""
                SELECT ar.student_id, ar.attendance_status
                FROM tbl_attendance_records ar
                WHERE ar.session_id = %s
            """, (session_id,))
        else:
            cursor.execute("""
                SELECT ar.student_id, ar.attendance_status
                FROM tbl_attendance_records ar
                JOIN tbl_attendance_sessions s ON ar.session_id = s.session_id
                WHERE s.timetable_id = %s AND s.session_date = %s
            """, (timetable_id, session_date))
        records = cursor.fetchall()
        conn.commit()
        cursor.close()
        conn.close()
        return jsonify(records), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


def get_month_range(month_str):
    if month_str:
        year, mo = map(int, month_str.split('-'))
    else:
        today = date.today()
        year, mo = today.year, today.month
    start_date = date(year, mo, 1)
    if mo == 12:
        end_date = date(year + 1, 1, 1) - timedelta(days=1)
    else:
        end_date = date(year, mo + 1, 1) - timedelta(days=1)
    month_label = start_date.strftime('%B %Y')
    return start_date, end_date, month_label


@app.route('/api/reports/attendance', methods=['GET'])
def attendance_report():
    month = request.args.get('month')  # expecting YYYY-MM
    department_id = request.args.get('department_id')
    program_id = request.args.get('program_id')
    batch_id = request.args.get('batch_id')
    class_id = request.args.get('class_id')

    try:
        if month:
            year, mo = map(int, month.split('-'))
        else:
            today = date.today()
            year, mo = today.year, today.month
        start_date = date(year, mo, 1)
        if mo == 12:
            end_date = date(year + 1, 1, 1) - timedelta(days=1)
        else:
            end_date = date(year, mo + 1, 1) - timedelta(days=1)

        conn = get_db_connection()
        cursor = conn.cursor()
        query = """
            SELECT ar.student_id, ar.attendance_status, s.session_date,
                   s.batch_id, s.class_id, s.course_id,
                   st.first_name, st.last_name, st.email AS student_email, st.batch_id AS student_batch_id,
                   b.batch_name, cl.class_name,
                   p.program_name, p.department_id, d.department_name
            FROM tbl_attendance_records ar
            JOIN tbl_attendance_sessions s ON ar.session_id = s.session_id
            JOIN tbl_students st ON ar.student_id = st.student_id
            LEFT JOIN tbl_batches b ON s.batch_id = b.batch_id
            LEFT JOIN tbl_classes cl ON s.class_id = cl.class_id
            LEFT JOIN tbl_programs p ON st.program_id = p.program_id
            LEFT JOIN tbl_departments d ON p.department_id = d.department_id
            WHERE s.session_date BETWEEN %s AND %s
        """
        params = [start_date, end_date]
        if department_id:
            query += " AND p.department_id = %s"
            params.append(department_id)
        if program_id:
            query += " AND st.program_id = %s"
            params.append(program_id)
        if batch_id:
            query += " AND s.batch_id = %s"
            params.append(batch_id)
        if class_id:
            query += " AND s.class_id = %s"
            params.append(class_id)
        cursor.execute(query, tuple(params))
        rows = cursor.fetchall()

        grouped = {}
        for row in rows:
            key = (row['student_id'], row['session_date'])
            grouped.setdefault(key, {
                'student_id': row['student_id'],
                'student_name': f"{row['first_name'] or ''} {row['last_name'] or ''}".strip(),
                'batch_name': row.get('batch_name') or '',
                'class_name': row.get('class_name') or '',
                'department_name': row.get('department_name') or '',
                'program_name': row.get('program_name') or '',
                'date': row['session_date'].isoformat() if isinstance(row['session_date'], date) else str(row['session_date']),
                'statuses': []
            })
            grouped[key]['statuses'].append(row['attendance_status'])

        report = []
        student_totals = {}
        for entry in grouped.values():
            statuses = entry['statuses']
            present_count = sum(1 for s in statuses if s == 'P')
            periods_total = len(statuses)
            final_status = 'A'
            # If any period is Leave, treat whole day as Leave
            if 'L' in statuses:
                final_status = 'L'
            # If student is present in all recorded periods that day, mark as Present
            elif periods_total > 0 and present_count == periods_total:
                final_status = 'P'
            # Otherwise, if there is at least one Present but also some Absents, keep as Absent
            elif present_count >= 1:
                final_status = 'A'
            report.append({
                "student_id": entry['student_id'],
                "student_name": entry['student_name'],
                "batch_name": entry['batch_name'],
                "class_name": entry['class_name'],
                "department_name": entry['department_name'],
                "program_name": entry['program_name'],
                "date": entry['date'],
                "final_status": final_status,
                "periods_attended": present_count,
                "periods_total": periods_total
            })

            totals = student_totals.setdefault(entry['student_id'], {'present': 0, 'total': 0})
            totals['total'] += 1
            if final_status == 'P':
                totals['present'] += 1
            elif final_status == 'L':
                totals['present'] += 1

        student_details = {}
        for row in rows:
            sid = row['student_id']
            if sid not in student_details:
                student_details[sid] = {
                    'student_email': row.get('student_email'),
                    'batch_id': row.get('batch_id') or row.get('student_batch_id'),
                    'class_id': row.get('class_id')
                }

        def fetch_coordinator_email(cur, batch_id, class_id):
            if not batch_id:
                return None
            cur.execute("""
                SELECT f.email
                FROM tbl_batch_coordinator_allocation bca
                JOIN tbl_faculty f ON bca.faculty_id = f.faculty_id
                WHERE bca.batch_id = %s AND bca.status = 'active'
                ORDER BY CASE WHEN bca.class_id = %s THEN 0 ELSE 1 END ASC, bca.updated_at DESC
                LIMIT 1
            """, (batch_id, class_id))
            coord = cur.fetchone()
            return coord['email'] if coord else None

        summary_map = []
        for sid, totals in student_totals.items():
            detail = student_details.get(sid, {})
            avg_attendance = round((totals['present'] / totals['total']) * 100, 2) if totals['total'] else 0
            coordinator_email = fetch_coordinator_email(cursor, detail.get('batch_id'), detail.get('class_id'))
            summary_map.append({
                'student_id': sid,
                'average_attendance': avg_attendance,
                'student_email': detail.get('student_email'),
                'batch_id': detail.get('batch_id'),
                'class_id': detail.get('class_id'),
                'coordinator_email': coordinator_email
            })

        report.sort(key=lambda x: (x["date"], x["student_name"]))
        # Fetch public holidays in the month (tbl_holidays)
        holiday_dates = []
        try:
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS tbl_holidays (
                    holiday_id INT AUTO_INCREMENT PRIMARY KEY,
                    holiday_name VARCHAR(255) NULL,
                    holiday_date DATE NOT NULL,
                    UNIQUE KEY uk_holiday_date (holiday_date)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
            """)
            cursor.execute(
                "SELECT holiday_date FROM tbl_holidays WHERE holiday_date BETWEEN %s AND %s",
                (start_date, end_date)
            )
            for row in cursor.fetchall():
                d = row.get('holiday_date')
                if d:
                    holiday_dates.append(d.isoformat() if hasattr(d, 'isoformat') else str(d))
        except Exception:
            pass
        cursor.close()
        conn.close()
        return jsonify({
            'rows': report,
            'student_summary': summary_map,
            'holiday_dates': holiday_dates
        }), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/attendance/student-records', methods=['GET'])
def student_monthly_attendance():
    student_id = request.args.get('student_id')
    month = request.args.get('month')
    if not student_id:
        return jsonify({"error": "student_id is required"}), 400

    start_date, end_date, month_label = get_month_range(month)

    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT s.session_date, ar.attendance_status
            FROM tbl_attendance_records ar
            JOIN tbl_attendance_sessions s ON ar.session_id = s.session_id
            WHERE ar.student_id = %s AND s.session_date BETWEEN %s AND %s
        """, (student_id, start_date, end_date))
        rows = cursor.fetchall()

        statuses = {row['session_date'].isoformat() if isinstance(row['session_date'], date) else str(row['session_date']): row['attendance_status'] for row in rows}

        # Period-based totals for the month (consistent percentage rule)
        cursor.execute(
            """
            SELECT
                COUNT(ar.attendance_id) AS total_conducted,
                SUM(CASE WHEN ar.attendance_status = 'P' THEN 1 ELSE 0 END) AS total_attended
            FROM tbl_attendance_records ar
            JOIN tbl_attendance_sessions s ON ar.session_id = s.session_id
            WHERE ar.student_id = %s AND s.session_date BETWEEN %s AND %s
            """,
            (student_id, start_date, end_date),
        )
        tot = cursor.fetchone() or {}
        total_conducted = int(tot.get("total_conducted") or 0)
        total_attended = int(tot.get("total_attended") or 0)
        overall_pct = round((total_attended / total_conducted) * 100.0, 2) if total_conducted > 0 else 0.0

        # Subject-wise totals for the month
        cursor.execute(
            """
            SELECT
                s.course_id,
                COALESCE(c.course_title, c.course_code, '') AS course_name,
                COUNT(ar.attendance_id) AS total_conducted,
                SUM(CASE WHEN ar.attendance_status = 'P' THEN 1 ELSE 0 END) AS total_attended
            FROM tbl_attendance_records ar
            JOIN tbl_attendance_sessions s ON ar.session_id = s.session_id
            LEFT JOIN tbl_courses c ON s.course_id = c.course_id
            WHERE ar.student_id = %s AND s.session_date BETWEEN %s AND %s
            GROUP BY s.course_id, c.course_title, c.course_code
            ORDER BY course_name
            """,
            (student_id, start_date, end_date),
        )
        subj_rows = cursor.fetchall() or []
        subject_totals = []
        for r in subj_rows:
            sc = int(r.get("total_conducted") or 0)
            sa = int(r.get("total_attended") or 0)
            sp = round((sa / sc) * 100.0, 2) if sc > 0 else 0.0
            subject_totals.append(
                {
                    "course_id": r.get("course_id"),
                    "course_name": r.get("course_name") or "",
                    "total_conducted": sc,
                    "total_attended": sa,
                    "attendance_percentage": sp,
                }
            )
        cursor.close()
        conn.close()

        dates = []
        current = start_date
        while current <= end_date:
            dates.append(current.isoformat())
            current += timedelta(days=1)

        return jsonify({
            'month_label': month_label,
            'dates': dates,
            'statuses': statuses,
            'overall': {
                'total_conducted': total_conducted,
                'total_attended': total_attended,
                'attendance_percentage': overall_pct
            },
            'subjects': subject_totals
        }), 200
    except Exception as exc:
        return jsonify({"error": str(exc)}), 500


def get_month_range(month_str):
    if month_str:
        year, mo = map(int, month_str.split('-'))
    else:
        today = date.today()
        year, mo = today.year, today.month
    start_date = date(year, mo, 1)
    if mo == 12:
        end_date = date(year + 1, 1, 1) - timedelta(days=1)
    else:
        end_date = date(year, mo + 1, 1) - timedelta(days=1)
    month_label = start_date.strftime('%B %Y')
    return start_date, end_date, month_label

@app.route('/api/attendance-record', methods=['POST'])
def create_or_update_attendance_record():
    try:
        data = request.get_json()
        timetable_id = data.get('timetable_id')
        session_date = data.get('session_date')
        student_id = data.get('student_id')
        attendance_status = (data.get('attendance_status') or 'A').upper()

        if not timetable_id or not session_date or not student_id:
            return jsonify({"error": "timetable_id, session_date, and student_id are required"}), 400

        if attendance_status not in {'P', 'A', 'L'}:
            attendance_status = 'A'

        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT tt.*, fca.faculty_id
            FROM tbl_timetable tt
            LEFT JOIN tbl_faculty_course_allocation fca ON tt.allocation_id = fca.allocation_id
            WHERE tt.timetable_id = %s
        """, (timetable_id,))
        timetable_entry = cursor.fetchone()

        if not timetable_entry:
            cursor.close()
            conn.close()
            return jsonify({"error": "Timetable entry not found"}), 404

        faculty_id = timetable_entry.get('faculty_id')
        if not faculty_id:
            cursor.close()
            conn.close()
            return jsonify({"error": "Faculty allocation missing for this timetable entry"}), 400

        # Block marking if attendance is closed for this batch (per academic year)
        if _is_semester_attendance_closed(
            cursor,
            course_id=timetable_entry.get('course_id'),
            batch_id=timetable_entry.get('batch_id'),
            class_id=timetable_entry.get('class_id'),
        ):
            cursor.close()
            conn.close()
            return jsonify({"error": "Attendance for this semester is closed by Admin."}), 403

        cursor.execute(
            "SELECT * FROM tbl_attendance_sessions WHERE timetable_id = %s AND session_date = %s",
            (timetable_id, session_date)
        )
        session = cursor.fetchone()

        if not session:
            session_type = timetable_entry.get('session_type') or 'lecture'
            insert_class_id = timetable_entry.get('class_id')
            if insert_class_id is None or insert_class_id == '':
                try:
                    cursor.execute("SHOW COLUMNS FROM tbl_students LIKE 'class_id'")
                    if cursor.fetchone():
                        cursor.execute(
                            "SELECT class_id FROM tbl_students WHERE student_id = %s LIMIT 1",
                            (student_id,),
                        )
                        crow = cursor.fetchone()
                        if crow and crow.get('class_id') is not None:
                            insert_class_id = crow.get('class_id')
                except Exception:
                    pass
            if insert_class_id is None or insert_class_id == '':
                insert_class_id = 0
            cursor.execute(
                """
                INSERT INTO tbl_attendance_sessions 
                    (timetable_id, course_id, faculty_id, batch_id, class_id, session_date, session_start_time, session_end_time, session_type, status, marked_by, attendance_marked_at)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, NOW())
                """,
                (
                    timetable_entry['timetable_id'],
                    timetable_entry['course_id'],
                    faculty_id,
                    timetable_entry['batch_id'],
                    insert_class_id,
                    session_date,
                    timetable_entry['start_time'],
                    timetable_entry['end_time'],
                    session_type,
                    'completed',
                    faculty_id
                )
            )
            session_id = cursor.lastrowid
        else:
            session_id = session['session_id']

        # 10-day auto-lock: Staff cannot edit attendance older than 10 days unless approved unlock
        user_type = (data.get('user_type') or '').lower()
        is_staff_requester = user_type in ('staff', 'faculty')
        if is_staff_requester:
            try:
                day_dt = datetime.strptime(session_date, '%Y-%m-%d').date()
            except (ValueError, TypeError):
                day_dt = None
            if day_dt:
                days_diff = (date.today() - day_dt).days
                if days_diff > LOCK_EDIT_DAYS and not _has_approved_unlock(cursor, timetable_id, day_dt):
                    cursor.close()
                    conn.close()
                    return jsonify({
                        "error": "Attendance older than 10 days is locked. Request unlock to edit."
                    }), 403

        cursor.execute(
            "SELECT * FROM tbl_attendance_records WHERE session_id = %s AND student_id = %s",
            (session_id, student_id)
        )
        existing_record = cursor.fetchone()

        if existing_record:
            # log edit if status changed
            old_status = existing_record.get('attendance_status')
            if old_status != attendance_status:
                try:
                    cursor.execute(
                        "INSERT INTO tbl_attendance_edit_logs (attendance_id, student_id, course_id, edited_by, edit_reason, old_status, new_status, edited_at) VALUES (%s,%s,%s,%s,%s,%s,%s,NOW())",
                        (existing_record['attendance_id'], student_id, timetable_entry.get('course_id'), faculty_id, data.get('edit_reason'), old_status, attendance_status)
                    )
                except Exception:
                    # ignore logging errors
                    pass
            cursor.execute(
                """
                UPDATE tbl_attendance_records
                SET attendance_status = %s,
                    attendance_date = (SELECT session_date FROM tbl_attendance_sessions WHERE session_id = %s),
                    marked_at = NOW()
                WHERE attendance_id = %s
                """,
                (attendance_status, session_id, existing_record['attendance_id'])
            )
        else:
            cursor.execute(
                """
                INSERT INTO tbl_attendance_records (session_id, student_id, attendance_status, attendance_date, marked_by)
                VALUES (%s, %s, %s, (SELECT session_date FROM tbl_attendance_sessions WHERE session_id = %s), %s)
                """,
                (session_id, student_id, attendance_status, session_id, faculty_id)
            )
            # log creation as edit (old_status NULL -> new_status)
            try:
                last_id = cursor.lastrowid
                cursor.execute(
                    "INSERT INTO tbl_attendance_edit_logs (attendance_id, student_id, course_id, edited_by, edit_reason, old_status, new_status, edited_at) VALUES (%s,%s,%s,%s,%s,%s,%s,NOW())",
                    (last_id, student_id, timetable_entry.get('course_id'), faculty_id, data.get('edit_reason'), 'NULL', attendance_status)
                )
            except Exception:
                pass

        cursor.execute(
            "UPDATE tbl_attendance_sessions SET total_students_present = (SELECT COUNT(*) FROM tbl_attendance_records WHERE session_id = %s AND attendance_status = 'P') WHERE session_id = %s",
            (session_id, session_id)
        )
        conn.commit()
        cursor.close()
        conn.close()
        return jsonify({"message": "Attendance saved"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 400


@app.route('/api/day-subject-attendance', methods=['GET'])
def day_subject_attendance():
    """
    Returns a matrix of students x subjects (timetable entries) for a given day.
    Query params:
      - date (YYYY-MM-DD) [required]
      - batch_id [required]
      - class_id [required]
      - department_id [optional]
      - program_id [optional]
      - user_type [optional: 'admin' | 'staff']
      - faculty_id [required when user_type is staff for authorization]
    Response:
      {
        "students": [{student_id, student_name}],
        "subjects": [{timetable_id, course_id, course_code, course_title}],
        "attendance": [{student_id, timetable_id, status}]
      }
    """
    q_date = request.args.get('date')
    batch_id = request.args.get('batch_id')
    class_id = request.args.get('class_id')
    department_id = request.args.get('department_id')
    program_id = request.args.get('program_id')
    user_type = (request.args.get('user_type') or '').lower()
    faculty_id = request.args.get('faculty_id')

    if not q_date or not batch_id or not class_id:
        return jsonify({"error": "date, batch_id, and class_id are required"}), 400

    try:
        day_date = datetime.strptime(q_date, '%Y-%m-%d').date()
    except ValueError:
        return jsonify({"error": "Invalid date format; expected YYYY-MM-DD"}), 400

    day_name = day_date.strftime('%A')  # e.g., 'Monday'

    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        # If staff, enforce that they are batch coordinator for this batch/class.
        if user_type in ('staff', 'faculty'):
            if not faculty_id:
                cursor.close()
                conn.close()
                return jsonify({"error": "faculty_id is required for staff access"}), 400
            try:
                fid = int(faculty_id)
            except ValueError:
                cursor.close()
                conn.close()
                return jsonify({"error": "Invalid faculty_id"}), 400
            cursor.execute(
                """
                SELECT 1
                FROM tbl_batch_coordinator_allocation
                WHERE faculty_id = %s
                  AND batch_id = %s
                  AND status = 'active'
                  AND (class_id IS NULL OR class_id = %s)
                LIMIT 1
                """,
                (fid, batch_id, class_id)
            )
            if cursor.fetchone() is None:
                cursor.close()
                conn.close()
                return jsonify({"error": "Not authorized to view this class/batch attendance"}), 403

        # If HOD, ensure batch/class belongs to HOD's department
        if user_type == 'hod':
            if not faculty_id:
                cursor.close()
                conn.close()
                return jsonify({"error": "faculty_id is required for HOD access"}), 400
            dept_id = _hod_dept_from_faculty(cursor, faculty_id)
            if not dept_id:
                cursor.close()
                conn.close()
                return jsonify({"error": "No department mapped for this HOD user."}), 400
            cursor.execute(
                """
                SELECT 1 FROM tbl_batches b
                JOIN tbl_programs p ON b.program_id = p.program_id
                WHERE b.batch_id = %s AND p.department_id = %s
                LIMIT 1
                """,
                (batch_id, dept_id)
            )
            if cursor.fetchone() is None:
                cursor.close()
                conn.close()
                return jsonify({"error": "Batch does not belong to your department."}), 403

        # Fetch students for batch/class
        cursor.execute("SHOW COLUMNS FROM tbl_students LIKE 'class_id'")
        has_class_col = cursor.fetchone() is not None

        if has_class_col:
            cursor.execute(
                """
                SELECT student_id,
                       CONCAT(COALESCE(first_name,''),' ',COALESCE(last_name,'')) AS student_name,
                       enrollment_number AS register_number
                FROM tbl_students
                WHERE batch_id = %s AND class_id = %s AND status = 'active'
                ORDER BY first_name, last_name
                """,
                (batch_id, class_id)
            )
        else:
            cursor.execute(
                """
                SELECT student_id,
                       CONCAT(COALESCE(first_name,''),' ',COALESCE(last_name,'')) AS student_name,
                       enrollment_number AS register_number
                FROM tbl_students
                WHERE batch_id = %s AND status = 'active'
                ORDER BY first_name, last_name
                """
            )
        students = cursor.fetchall()
        # Normalize in case enrollment_number column missing
        for s in students:
            if 'register_number' not in s:
                s['register_number'] = s.get('enrollment_number') or ''

        # Fetch timetable entries (subjects) for that batch/class/day
        timetable_params = [batch_id, day_name]
        timetable_query = """
            SELECT 
                tt.timetable_id,
                tt.course_id,
                tt.day_of_week,
                tt.start_time,
                tt.end_time,
                tt.period_name,
                co.course_code,
                co.course_title
            FROM tbl_timetable tt
            JOIN tbl_courses co ON tt.course_id = co.course_id
            WHERE tt.batch_id = %s
              AND tt.day_of_week = %s
        """
        if class_id:
            timetable_query += " AND (tt.class_id = %s OR tt.class_id IS NULL)"
            timetable_params.append(class_id)
        if department_id:
            timetable_query += " AND co.department_id = %s"
            timetable_params.append(department_id)
        if program_id:
            timetable_query += " AND co.program_id = %s"
            timetable_params.append(program_id)
        timetable_query += " ORDER BY tt.start_time"

        cursor.execute(timetable_query, tuple(timetable_params))
        raw_subjects = cursor.fetchall()
        # Normalize time fields to simple HH:MM strings to avoid timedelta serialization issues
        subjects = []
        for idx, row in enumerate(raw_subjects):
            start_val = row.get('start_time')
            end_val = row.get('end_time')
            if isinstance(start_val, timedelta):
                total_seconds = int(start_val.total_seconds())
                hh = total_seconds // 3600
                mm = (total_seconds % 3600) // 60
                start_str = f"{hh:02d}:{mm:02d}"
            else:
                start_str = str(start_val) if start_val is not None else None
            if isinstance(end_val, timedelta):
                total_seconds = int(end_val.total_seconds())
                hh = total_seconds // 3600
                mm = (total_seconds % 3600) // 60
                end_str = f"{hh:02d}:{mm:02d}"
            else:
                end_str = str(end_val) if end_val is not None else None
            period_name = row.get('period_name') or ('Period ' + str(idx + 1))
            subjects.append({
                "timetable_id": row.get("timetable_id"),
                "course_id": row.get("course_id"),
                "course_code": row.get("course_code"),
                "course_title": row.get("course_title"),
                "day_of_week": row.get("day_of_week"),
                "start_time": start_str,
                "end_time": end_str,
                "period_name": period_name,
                "period_index": idx + 1
            })

        timetable_ids = [row['timetable_id'] for row in raw_subjects]

        # 10-day auto-lock: compute edit status per subject for staff
        today = date.today()
        days_diff = (today - day_date).days
        is_staff = user_type in ('staff', 'faculty')
        for sub in subjects:
            tid = sub.get('timetable_id')
            unlock_status = _get_unlock_request_status(cursor, tid, day_date) if tid else None
            if is_staff:
                sub['is_editable'] = days_diff <= LOCK_EDIT_DAYS or unlock_status == 'approved'
                sub['unlock_request_status'] = None if days_diff <= LOCK_EDIT_DAYS else unlock_status
            else:
                sub['is_editable'] = True  # Admin/HOD can always edit
                sub['unlock_request_status'] = None

        attendance_rows = []
        timetable_sessions = {}
        attendance_tids_with_records = set()
        if timetable_ids:
            # Fetch attendance records and session metadata for these timetable slots on this date
            format_strings = ','.join(['%s'] * len(timetable_ids))
            query = f"""
                SELECT 
                    ar.student_id,
                    s.timetable_id,
                    ar.attendance_status,
                    s.session_id,
                    s.is_locked,
                    s.attendance_marked_at,
                    s.marked_by,
                    CONCAT(COALESCE(f.first_name, ''), ' ', COALESCE(f.last_name, '')) AS marked_by_name
                FROM tbl_attendance_records ar
                JOIN tbl_attendance_sessions s ON ar.session_id = s.session_id
                LEFT JOIN tbl_faculty f ON s.marked_by = f.faculty_id
                WHERE s.session_date = %s
                  AND s.timetable_id IN ({format_strings})
            """
            params = [day_date] + timetable_ids
            cursor.execute(query, tuple(params))
            rows = cursor.fetchall()
            for r in rows:
                attendance_rows.append({
                    "student_id": r['student_id'],
                    "timetable_id": r['timetable_id'],
                    "status": r['attendance_status']
                })
                tid = r.get('timetable_id')
                attendance_tids_with_records.add(tid)
                if tid not in timetable_sessions:
                    marked_at_val = r.get('attendance_marked_at')
                    if isinstance(marked_at_val, datetime):
                        marked_at_str = marked_at_val.strftime('%H:%M')
                    else:
                        marked_at_str = str(marked_at_val) if marked_at_val is not None else None
                    timetable_sessions[tid] = {
                        "session_id": r.get('session_id'),
                        "is_locked": bool(r.get('is_locked')),
                        "marked_by": r.get('marked_by'),
                        "marked_by_name": r.get('marked_by_name') or "",
                        "marked_at": marked_at_str
                    }

        # Ensure any students with attendance records are included even if not currently active
        if attendance_rows:
            existing_ids = {s['student_id'] for s in students}
            present_ids = {ar['student_id'] for ar in attendance_rows}
            missing_ids = present_ids - existing_ids
            if missing_ids:
                try:
                    placeholders = ','.join(['%s'] * len(missing_ids))
                    cursor.execute(
                        f"""
                        SELECT student_id,
                               CONCAT(COALESCE(first_name,''),' ',COALESCE(last_name,'')) AS student_name,
                               enrollment_number AS register_number
                        FROM tbl_students
                        WHERE student_id IN ({placeholders})
                        """,
                        tuple(missing_ids)
                    )
                    extra_students = cursor.fetchall()
                    for s in extra_students:
                        if 'register_number' not in s:
                            s['register_number'] = s.get('enrollment_number') or ''
                        students.append(s)
                except Exception:
                    # If this fails, we still proceed with existing students list
                    pass
            # Sort combined list by name for consistency
            try:
                students.sort(key=lambda s: (s.get('student_name') or '').strip().lower())
            except Exception:
                pass

        # Subject-wise attendance summary (present % per subject)
        student_count = len(students)
        subject_summary = []
        for sub in subjects:
            tid = sub['timetable_id']
            present_count = 0
            absent_count = 0
            leave_count = 0
            has_records = False
            for ar in attendance_rows:
                if ar['timetable_id'] == tid:
                    has_records = True
                    if ar['status'] == 'P':
                        present_count += 1
                    elif ar['status'] == 'A':
                        absent_count += 1
                    elif ar['status'] == 'L':
                        leave_count += 1
            if has_records and student_count:
                pct = round((present_count / student_count) * 100, 1)
            else:
                pct = None
            subject_summary.append({
                "timetable_id": tid,
                "course_title": sub.get("course_title") or sub.get("course_code") or "",
                "total_students": student_count,
                "present_count": present_count,
                "absent_count": absent_count,
                "leave_count": leave_count,
                "percentage": pct,
                "is_marked": has_records
            })

        # Periods where attendance has not been marked at all (no records)
        unmarked_periods = []
        for sub in subjects:
            tid = sub['timetable_id']
            if tid not in attendance_tids_with_records:
                unmarked_periods.append({
                    "timetable_id": tid,
                    "period_name": sub.get("period_name"),
                    "course_title": sub.get("course_title") or sub.get("course_code") or ""
                })

        # Check if selected date is a holiday (weekend or in tbl_holidays)
        is_holiday = day_date.weekday() >= 5  # 5=Saturday, 6=Sunday
        if not is_holiday:
            try:
                cursor.execute(
                    "SELECT 1 FROM tbl_holidays WHERE holiday_date = %s LIMIT 1",
                    (day_date,)
                )
                is_holiday = cursor.fetchone() is not None
            except Exception:
                pass

        # Flatten timetable_sessions dict for JSON response
        timetable_sessions_list = []
        for tid, meta in timetable_sessions.items():
            m = {
                "timetable_id": tid,
                "is_locked": bool(meta.get("is_locked")),
                "marked_by": meta.get("marked_by"),
                "marked_by_name": meta.get("marked_by_name"),
                "marked_at": meta.get("marked_at")
            }
            timetable_sessions_list.append(m)

        # 10-day rule: for staff, is_locked_any = any subject not editable
        if is_staff:
            any_locked = any(not (s.get('is_editable', True)) for s in subjects)
        else:
            any_locked = False  # Admin/HOD can always edit

        cursor.close()
        conn.close()

        return jsonify({
            "students": students,
            "subjects": subjects,
            "attendance": attendance_rows,
            "subject_summary": subject_summary,
            "is_holiday": is_holiday,
            "timetable_sessions": timetable_sessions_list,
            "unmarked_periods": unmarked_periods,
            "is_locked_any": any_locked
        }), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/day-subject-attendance/student-detail', methods=['GET'])
def day_subject_attendance_student_detail():
    """
    Returns per-course attendance for a single student on a specific date.
    Query params:
      - student_id [required]
      - class_id   [required]
      - date (YYYY-MM-DD) [required]
    Response:
      {
        "student": { "student_id", "student_name" },
        "date": "YYYY-MM-DD",
        "courses": [
          {
            "course_id",
            "course_name",
            "status",                 # 'P' | 'A' | 'L' | None (not marked)
            "attendance_percentage"   # float or null
          },
          ...
        ]
      }
    """
    student_id = request.args.get('student_id')
    class_id = request.args.get('class_id')
    q_date = request.args.get('date')

    if not student_id or not class_id or not q_date:
        return jsonify({"error": "student_id, class_id and date are required"}), 400

    try:
        day_date = datetime.strptime(q_date, '%Y-%m-%d').date()
    except ValueError:
        return jsonify({"error": "Invalid date format; expected YYYY-MM-DD"}), 400

    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        # Load student and ensure they belong to the given class (when class column exists)
        cursor.execute("SHOW COLUMNS FROM tbl_students LIKE 'class_id'")
        has_class_col = cursor.fetchone() is not None

        if has_class_col:
            cursor.execute(
                """
                SELECT student_id,
                       CONCAT(COALESCE(first_name,''),' ',COALESCE(last_name,'')) AS student_name,
                       batch_id,
                       class_id
                FROM tbl_students
                WHERE student_id = %s
                """,
                (student_id,)
            )
        else:
            cursor.execute(
                """
                SELECT student_id,
                       CONCAT(COALESCE(first_name,''),' ',COALESCE(last_name,'')) AS student_name,
                       batch_id,
                       NULL AS class_id
                FROM tbl_students
                WHERE student_id = %s
                """,
                (student_id,)
            )
        stu = cursor.fetchone()
        if not stu:
            cursor.close()
            conn.close()
            return jsonify({"error": "Student not found"}), 404

        if has_class_col and str(stu.get('class_id')) != str(class_id):
            cursor.close()
            conn.close()
            return jsonify({"error": "Student does not belong to this class"}), 400

        batch_id = stu.get('batch_id')
        if not batch_id:
            cursor.close()
            conn.close()
            return jsonify({"error": "Student batch information missing"}), 400

        day_name = day_date.strftime('%A')

        # Timetable entries (courses) for this batch/class/day
        timetable_params = [batch_id, day_name]
        timetable_query = """
            SELECT 
                tt.timetable_id,
                tt.course_id,
                tt.period_name,
                co.course_title,
                co.course_code
            FROM tbl_timetable tt
            JOIN tbl_courses co ON tt.course_id = co.course_id
            WHERE tt.batch_id = %s
              AND tt.day_of_week = %s
        """
        if class_id:
            timetable_query += " AND (tt.class_id = %s OR tt.class_id IS NULL)"
            timetable_params.append(class_id)
        timetable_query += " ORDER BY tt.start_time"

        cursor.execute(timetable_query, tuple(timetable_params))
        timetable_rows = cursor.fetchall()

        if not timetable_rows:
            cursor.close()
            conn.close()
            return jsonify({
                "student": {
                    "student_id": stu['student_id'],
                    "student_name": stu.get('student_name') or ''
                },
                "date": day_date.isoformat(),
                "courses": []
            }), 200

        timetable_ids = [row['timetable_id'] for row in timetable_rows]
        course_ids = sorted({row['course_id'] for row in timetable_rows if row.get('course_id')})

        # Daily status for this student on that date per timetable slot
        daily_status_by_tid = {}
        if timetable_ids:
            fmt = ','.join(['%s'] * len(timetable_ids))
            query = f"""
                SELECT 
                    s.timetable_id,
                    ar.attendance_status
                FROM tbl_attendance_sessions s
                LEFT JOIN tbl_attendance_records ar 
                       ON ar.session_id = s.session_id
                      AND ar.student_id = %s
                WHERE s.session_date = %s
                  AND s.timetable_id IN ({fmt})
            """
            params = [student_id, day_date] + timetable_ids
            cursor.execute(query, tuple(params))
            for r in cursor.fetchall():
                tid = r.get('timetable_id')
                if tid is None:
                    continue
                # If multiple records for any reason, last one wins
                daily_status_by_tid[tid] = r.get('attendance_status')

        # Overall attendance percentage per course for this student
        overall_by_course = {}
        if course_ids:
            fmt = ','.join(['%s'] * len(course_ids))
            query = f"""
                SELECT 
                    s.course_id,
                    COUNT(DISTINCT s.session_id) AS total_conducted,
                    SUM(CASE WHEN ar.attendance_status = 'P' THEN 1 ELSE 0 END) AS total_present
                FROM tbl_attendance_records ar
                JOIN tbl_attendance_sessions s ON ar.session_id = s.session_id
                WHERE ar.student_id = %s
                  AND s.course_id IN ({fmt})
                GROUP BY s.course_id
            """
            params = [student_id] + course_ids
            cursor.execute(query, tuple(params))
            for r in cursor.fetchall():
                cid = r.get('course_id')
                total_conducted = r.get('total_conducted') or 0
                total_present = r.get('total_present') or 0
                if total_conducted:
                    pct = round((total_present / total_conducted) * 100, 1)
                else:
                    pct = None
                overall_by_course[cid] = pct

        courses = []
        for row in timetable_rows:
            cid = row.get('course_id')
            tid = row.get('timetable_id')
            name = row.get('course_title') or row.get('course_code') or ''
            daily_status = daily_status_by_tid.get(tid)
            overall_pct = overall_by_course.get(cid)
            courses.append({
                "course_id": cid,
                "course_name": name,
                "status": daily_status,
                "attendance_percentage": overall_pct
            })

        cursor.close()
        conn.close()
        return jsonify({
            "student": {
                "student_id": stu['student_id'],
                "student_name": stu.get('student_name') or ''
            },
            "date": day_date.isoformat(),
            "courses": courses
        }), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/student-day-attendance', methods=['GET'])
def student_day_attendance():
    """
    Returns period-wise attendance for a single student on a specific date.
    Query params:
      - student_id [required]
      - date (YYYY-MM-DD) [required]
    Response:
      {
        "student": { "student_id", "student_name", "enrollment_number" },
        "date": "YYYY-MM-DD",
        "records": [
          {
            "course_id",
            "course_name",
            "period_name",
            "status"
          },
          ...
        ]
      }
    """
    student_id = request.args.get('student_id')
    q_date = request.args.get('date')

    if not student_id or not q_date:
        return jsonify({"error": "student_id and date are required"}), 400

    try:
        day_date = datetime.strptime(q_date, '%Y-%m-%d').date()
    except ValueError:
        return jsonify({"error": "Invalid date format; expected YYYY-MM-DD"}), 400

    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        # Load student basic info
        cursor.execute(
            """
            SELECT 
                student_id,
                CONCAT(COALESCE(first_name,''),' ',COALESCE(last_name,'')) AS student_name,
                enrollment_number,
                batch_id,
                class_id
            FROM tbl_students
            WHERE student_id = %s
            """,
            (student_id,)
        )
        stu = cursor.fetchone()
        if not stu:
            cursor.close()
            conn.close()
            return jsonify({"error": "Student not found"}), 404

        batch_id = stu.get('batch_id')
        class_id = stu.get('class_id')
        if not batch_id:
            cursor.close()
            conn.close()
            return jsonify({"error": "Student batch information missing"}), 400

        day_name = day_date.strftime('%A')

        # Timetable slots for this student's batch/class/day
        timetable_params = [batch_id, day_name]
        timetable_query = """
            SELECT 
                tt.timetable_id,
                tt.course_id,
                tt.period_name,
                co.course_title,
                co.course_code
            FROM tbl_timetable tt
            JOIN tbl_courses co ON tt.course_id = co.course_id
            WHERE tt.batch_id = %s
              AND tt.day_of_week = %s
        """
        if class_id:
            timetable_query += " AND (tt.class_id = %s OR tt.class_id IS NULL)"
            timetable_params.append(class_id)
        timetable_query += " ORDER BY tt.start_time"

        cursor.execute(timetable_query, tuple(timetable_params))
        timetable_rows = cursor.fetchall()

        if not timetable_rows:
            cursor.close()
            conn.close()
            return jsonify({
                "student": {
                    "student_id": stu['student_id'],
                    "student_name": stu.get('student_name') or '',
                    "enrollment_number": stu.get('enrollment_number') or ''
                },
                "date": day_date.isoformat(),
                "records": []
            }), 200

        timetable_ids = [row['timetable_id'] for row in timetable_rows]

        # Daily status for this student on that date per timetable slot
        daily_status_by_tid = {}
        fmt = ','.join(['%s'] * len(timetable_ids))
        query = f"""
            SELECT 
                s.timetable_id,
                ar.attendance_status
            FROM tbl_attendance_sessions s
            LEFT JOIN tbl_attendance_records ar 
                   ON ar.session_id = s.session_id
                  AND ar.student_id = %s
            WHERE s.session_date = %s
              AND s.timetable_id IN ({fmt})
        """
        params = [student_id, day_date] + timetable_ids
        cursor.execute(query, tuple(params))
        for r in cursor.fetchall():
            tid = r.get('timetable_id')
            if tid is None:
                continue
            daily_status_by_tid[tid] = r.get('attendance_status')

        records = []
        for row in timetable_rows:
            tid = row.get('timetable_id')
            cid = row.get('course_id')
            course_name = row.get('course_title') or row.get('course_code') or ''
            period_name = row.get('period_name') or ''
            status = daily_status_by_tid.get(tid)
            records.append({
                "course_id": cid,
                "course_name": course_name,
                "period_name": period_name,
                "status": status
            })

        cursor.close()
        conn.close()
        return jsonify({
            "student": {
                "student_id": stu['student_id'],
                "student_name": stu.get('student_name') or '',
                "enrollment_number": stu.get('enrollment_number') or ''
            },
            "date": day_date.isoformat(),
            "records": records
        }), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/attendance/unlock-session', methods=['POST'])
def unlock_attendance_for_class_date():
    """
    Allows an admin or HOD to unlock attendance sessions for a given class and date.
    Body (JSON):
      - class_id [required]
      - date (YYYY-MM-DD) [required]
      - user_id [required]
      - user_type [optional: 'admin' | 'hod']
    """
    data = request.get_json() or {}
    class_id = data.get('class_id')
    q_date = data.get('date')
    user_id = data.get('user_id')
    user_type = (data.get('user_type') or '').lower()

    if not class_id or not q_date or not user_id:
        return jsonify({"error": "class_id, date and user_id are required"}), 400

    try:
        day_date = datetime.strptime(q_date, '%Y-%m-%d').date()
    except ValueError:
        return jsonify({"error": "Invalid date format; expected YYYY-MM-DD"}), 400

    try:
        uid_int = int(user_id)
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid user_id"}), 400

    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        # Authorize: only admin or HOD
        if user_type == 'hod':
            dept_id = _hod_dept_from_faculty(cursor, uid_int)
            if not dept_id:
                cursor.close()
                conn.close()
                return jsonify({"error": "Not authorized to unlock attendance"}), 403
        elif user_type and user_type != 'admin':
            cursor.close()
            conn.close()
            return jsonify({"error": "Not authorized to unlock attendance"}), 403

        # Find sessions for this class/date
        params = [day_date, class_id]
        query = """
            SELECT s.session_id
            FROM tbl_attendance_sessions s
            JOIN tbl_timetable tt ON s.timetable_id = tt.timetable_id
            WHERE s.session_date = %s
              AND (tt.class_id = %s OR tt.class_id IS NULL)
        """
        cursor.execute(query, tuple(params))
        rows = cursor.fetchall()
        session_ids = [r.get('session_id') for r in rows if r.get('session_id')]

        if not session_ids:
            cursor.close()
            conn.close()
            return jsonify({"error": "No attendance sessions found for this class and date"}), 404

        fmt = ','.join(['%s'] * len(session_ids))

        # Unlock sessions
        cursor.execute(
            f"""
            UPDATE tbl_attendance_sessions
            SET is_locked = 0,
                unlocked_by_admin = %s
            WHERE session_id IN ({fmt})
            """,
            tuple([uid_int] + session_ids)
        )
        # Unlock corresponding records as well
        cursor.execute(
            f"""
            UPDATE tbl_attendance_records
            SET is_locked = 0,
                unlocked_by_admin = %s
            WHERE session_id IN ({fmt})
            """,
            tuple([uid_int] + session_ids)
        )

        conn.commit()
        cursor.close()
        conn.close()
        return jsonify({"message": "Attendance unlocked successfully", "unlocked_sessions": len(session_ids)}), 200
    except Exception as e:
        try:
            conn.rollback()
        except Exception:
            pass
        return jsonify({"error": str(e)}), 500


@app.route('/api/hod/lock-day-attendance', methods=['POST'])
def hod_lock_day_attendance():
    """
    Allows a HOD user to lock attendance for all sessions of a given batch/class on a specific date.
    Once locked, edits through /api/attendance-record are blocked (via session is_locked flag).
    """
    data = request.get_json() or {}
    q_date = data.get('date')
    batch_id = data.get('batch_id')
    class_id = data.get('class_id')
    faculty_id = data.get('faculty_id')  # HOD faculty id

    if not q_date or not batch_id or not faculty_id:
        return jsonify({"error": "date, batch_id and faculty_id are required"}), 400

    try:
        day_date = datetime.strptime(q_date, '%Y-%m-%d').date()
    except ValueError:
        return jsonify({"error": "Invalid date format; expected YYYY-MM-DD"}), 400

    try:
        conn = get_db_connection()
        cursor = conn.cursor()

        # Verify HOD and that batch belongs to HOD's department
        dept_id = _hod_dept_from_faculty(cursor, faculty_id)
        if not dept_id:
            cursor.close()
            conn.close()
            return jsonify({"error": "No department mapped for this HOD user."}), 400

        cursor.execute(
            """
            SELECT 1 FROM tbl_batches b
            JOIN tbl_programs p ON b.program_id = p.program_id
            WHERE b.batch_id = %s AND p.department_id = %s
            LIMIT 1
            """,
            (batch_id, dept_id)
        )
        if cursor.fetchone() is None:
            cursor.close()
            conn.close()
            return jsonify({"error": "Batch does not belong to your department."}), 403

        # Find all attendance sessions for this batch/class & date
        params = [day_date, batch_id]
        base_query = """
            SELECT s.session_id
            FROM tbl_attendance_sessions s
            JOIN tbl_timetable tt ON s.timetable_id = tt.timetable_id
            WHERE s.session_date = %s
              AND tt.batch_id = %s
        """
        if class_id:
            base_query += " AND (tt.class_id = %s OR tt.class_id IS NULL)"
            params.append(class_id)

        cursor.execute(base_query, tuple(params))
        session_rows = cursor.fetchall()
        session_ids = [row['session_id'] for row in session_rows if row.get('session_id')]

        locked_count = 0
        if session_ids:
            format_strings = ','.join(['%s'] * len(session_ids))
            # Lock sessions
            cursor.execute(
                f"UPDATE tbl_attendance_sessions SET is_locked = 1, locked_at = NOW(), unlocked_by_admin = 0 WHERE session_id IN ({format_strings})",
                tuple(session_ids)
            )
            # Lock corresponding records
            cursor.execute(
                f"UPDATE tbl_attendance_records SET is_locked = 1, locked_at = NOW(), unlocked_by_admin = 0 WHERE session_id IN ({format_strings})",
                tuple(session_ids)
            )
            locked_count = cursor.rowcount

        conn.commit()
        cursor.close()
        conn.close()
        return jsonify({"message": "Attendance locked for the selected day.", "locked_sessions": len(session_ids), "locked_rows": locked_count}), 200
    except Exception as e:
        try:
            conn.rollback()
        except Exception:
            pass
        return jsonify({"error": str(e)}), 500


# ========== ATTENDANCE UNLOCK REQUESTS (10-day auto-lock) ==========
LOCK_EDIT_DAYS = 5  # Staff cannot edit attendance older than this many days without unlock approval

def _has_approved_unlock(cursor, timetable_id, session_date):
    """Check if there is an approved unlock request for (timetable_id, session_date)."""
    cursor.execute(
        """SELECT 1 FROM tbl_attendance_unlock_requests
           WHERE timetable_id = %s AND session_date = %s AND status = 'approved' LIMIT 1""",
        (timetable_id, session_date)
    )
    return cursor.fetchone() is not None

def _get_unlock_request_status(cursor, timetable_id, session_date):
    """Return 'approved', 'unlock_requested', or None for (timetable_id, session_date)."""
    cursor.execute(
        """SELECT status FROM tbl_attendance_unlock_requests
           WHERE timetable_id = %s AND session_date = %s AND (allocation_id IS NULL OR allocation_id = 0)
           ORDER BY created_at DESC LIMIT 1""",
        (timetable_id, session_date)
    )
    row = cursor.fetchone()
    return row.get('status') if row else None


def _has_approved_unlock_allocation(cursor, allocation_id, session_date):
    """Check if there is an approved unlock request for (allocation_id, session_date). Used for compensatory."""
    if not allocation_id:
        return False
    cursor.execute(
        """SELECT 1 FROM tbl_attendance_unlock_requests
           WHERE allocation_id = %s AND session_date = %s AND status = 'approved' LIMIT 1""",
        (allocation_id, session_date)
    )
    return cursor.fetchone() is not None


def _get_unlock_request_status_allocation(cursor, allocation_id, session_date):
    """Return 'approved', 'unlock_requested', or None for (allocation_id, session_date)."""
    if not allocation_id:
        return None
    cursor.execute(
        """SELECT status FROM tbl_attendance_unlock_requests
           WHERE allocation_id = %s AND session_date = %s
           ORDER BY created_at DESC LIMIT 1""",
        (allocation_id, session_date)
    )
    row = cursor.fetchone()
    return row.get('status') if row else None


@app.route('/api/attendance/request-unlock', methods=['POST'])
def request_attendance_unlock():
    """
    Staff creates an unlock request for a session (timetable_id + date or allocation_id + date) older than 10 days.
    Sends notification to Admin and HOD.
    """
    data = request.get_json() or {}
    timetable_id = data.get('timetable_id')
    allocation_id = data.get('allocation_id')
    session_date = data.get('session_date')
    batch_id = data.get('batch_id')
    class_id = data.get('class_id')
    requested_by = data.get('requested_by')
    reason = (data.get('reason') or '').strip()

    if not session_date or not batch_id or not requested_by:
        return jsonify({"error": "session_date, batch_id and requested_by are required"}), 400
    if not timetable_id and not allocation_id:
        return jsonify({"error": "timetable_id or allocation_id is required"}), 400
    class_id = class_id if class_id is not None and class_id != '' else 0

    try:
        day_date = datetime.strptime(str(session_date)[:10], '%Y-%m-%d').date()
    except (ValueError, TypeError):
        return jsonify({"error": "Invalid session_date; expected YYYY-MM-DD"}), 400

    today = date.today()
    days_diff = (today - day_date).days
    if days_diff <= LOCK_EDIT_DAYS:
        return jsonify({"error": "Attendance within 10 days can be edited without requesting unlock"}), 400

    try:
        conn = get_db_connection()
        cursor = conn.cursor(pymysql.cursors.DictCursor)

        tid_val = timetable_id if timetable_id else 0
        alloc_val = allocation_id or None

        # Check for existing pending or approved request
        if alloc_val:
            cursor.execute(
                """SELECT status FROM tbl_attendance_unlock_requests
                   WHERE allocation_id = %s AND session_date = %s ORDER BY created_at DESC LIMIT 1""",
                (alloc_val, day_date)
            )
        else:
            cursor.execute(
                """SELECT status FROM tbl_attendance_unlock_requests
                   WHERE timetable_id = %s AND session_date = %s AND (allocation_id IS NULL OR allocation_id = 0)
                   ORDER BY created_at DESC LIMIT 1""",
                (tid_val, day_date)
            )
        existing = cursor.fetchone()
        if existing:
            if existing.get('status') == 'unlock_requested':
                cursor.close()
                conn.close()
                return jsonify({"error": "An unlock request is already pending for this session"}), 400
            if existing.get('status') == 'approved':
                cursor.close()
                conn.close()
                return jsonify({"message": "This session is already approved for editing"}), 200

        cursor.execute(
            """INSERT INTO tbl_attendance_unlock_requests
               (timetable_id, session_date, batch_id, class_id, requested_by, reason, status, allocation_id)
               VALUES (%s, %s, %s, %s, %s, %s, 'unlock_requested', %s)""",
            (tid_val, day_date, batch_id, class_id, requested_by, reason or None, alloc_val)
        )
        req_id = cursor.lastrowid

        # Get course/period info for notification
        period_name = 'Period'
        course_name = ''
        if alloc_val:
            cursor.execute(
                """SELECT c.course_title, c.course_code FROM tbl_faculty_course_allocation fca
                   JOIN tbl_courses c ON fca.course_id = c.course_id WHERE fca.allocation_id = %s""",
                (alloc_val,)
            )
            alloc_info = cursor.fetchone()
            if alloc_info:
                period_name = 'Compensatory'
                course_name = (alloc_info.get('course_title') or alloc_info.get('course_code') or '').strip()
        elif tid_val:
            cursor.execute(
                """SELECT tt.period_name, c.course_title, c.course_code FROM tbl_timetable tt
                   JOIN tbl_courses c ON tt.course_id = c.course_id WHERE tt.timetable_id = %s""",
                (tid_val,)
            )
            tt_info = cursor.fetchone()
            if tt_info:
                period_name = tt_info.get('period_name') or 'Period'
                course_name = (tt_info.get('course_title') or tt_info.get('course_code') or '').strip()

        # Notify Admin and HOD
        cursor.execute("SELECT login_id FROM tbl_login WHERE user_type = 'admin' AND status = 1")
        admins = cursor.fetchall()
        for a in admins:
            try:
                cursor.execute(
                    """INSERT INTO tbl_notifications (recipient_type, recipient_id, subject, message, notification_type)
                       VALUES ('admin', %s, 'Attendance Unlock Request',
                               %s, 'attendance')""",
                    (a['login_id'], f"Staff requested unlock for {period_name} - {course_name} on {session_date}. Reason: {reason or 'N/A'}")
                )
            except Exception:
                pass

        cursor.execute("SELECT login_id FROM tbl_login WHERE user_type = 'hod' AND status = 1")
        hod_logins = cursor.fetchall()
        for h in hod_logins:
            try:
                cursor.execute(
                    """INSERT INTO tbl_notifications (recipient_type, recipient_id, subject, message, notification_type)
                       VALUES ('hod', %s, 'Attendance Unlock Request',
                               %s, 'attendance')""",
                    (h['login_id'], f"Staff requested unlock for {period_name} - {course_name} on {session_date}. Reason: {reason or 'N/A'}")
                )
            except Exception:
                pass

        conn.commit()
        cursor.close()
        conn.close()
        return jsonify({"message": "Unlock request created", "id": req_id}), 201
    except Exception as e:
        try:
            conn.rollback()
        except Exception:
            pass
        return jsonify({"error": str(e)}), 500


@app.route('/api/attendance/unlock-status', methods=['GET'])
def get_unlock_status():
    """
    Get unlock request status for a given timetable+date or allocation+date.
    Returns: { "status": "approved" | "unlock_requested" | null }
    """
    timetable_id = request.args.get('timetable_id')
    allocation_id = request.args.get('allocation_id')
    session_date = request.args.get('session_date')
    if not session_date:
        return jsonify({"error": "session_date is required"}), 400
    if not timetable_id and not allocation_id:
        return jsonify({"error": "timetable_id or allocation_id is required"}), 400
    try:
        day_date = datetime.strptime(str(session_date)[:10], '%Y-%m-%d').date()
    except (ValueError, TypeError):
        return jsonify({"error": "Invalid session_date"}), 400
    try:
        conn = get_db_connection()
        cursor = conn.cursor(pymysql.cursors.DictCursor)
        if allocation_id:
            status = _get_unlock_request_status_allocation(cursor, int(allocation_id), day_date)
        else:
            status = _get_unlock_request_status(cursor, int(timetable_id), day_date)
        cursor.close()
        conn.close()
        return jsonify({"status": status}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/attendance/unlock-requests', methods=['GET'])
def list_attendance_unlock_requests():
    """
    List unlock requests for Admin/HOD. Query: status (unlock_requested, approved, rejected)
    """
    status_filter = (request.args.get('status') or 'unlock_requested').strip().lower()
    user_type = (request.args.get('user_type') or '').lower()
    faculty_id = request.args.get('faculty_id')

    try:
        conn = get_db_connection()
        cursor = conn.cursor(pymysql.cursors.DictCursor)

        query = """
            SELECT r.id, r.timetable_id, r.allocation_id, r.session_date, r.batch_id, r.class_id, r.requested_by,
                   r.reason, r.status, r.approved_by, r.approved_at, r.created_at,
                   CONCAT(COALESCE(f.first_name,''),' ',COALESCE(f.last_name,'')) AS requested_by_name,
                   COALESCE(tt.period_name, 'Period') AS period_name,
                   COALESCE(c.course_title, c2.course_title) AS course_title,
                   COALESCE(c.course_code, c2.course_code) AS course_code,
                   b.batch_name, cl.class_name
            FROM tbl_attendance_unlock_requests r
            LEFT JOIN tbl_faculty f ON r.requested_by = f.faculty_id
            LEFT JOIN tbl_timetable tt ON r.timetable_id = tt.timetable_id AND r.timetable_id > 0
            LEFT JOIN tbl_courses c ON tt.course_id = c.course_id
            LEFT JOIN tbl_faculty_course_allocation fca ON r.allocation_id = fca.allocation_id
            LEFT JOIN tbl_courses c2 ON fca.course_id = c2.course_id
            LEFT JOIN tbl_batches b ON r.batch_id = b.batch_id
            LEFT JOIN tbl_classes cl ON r.class_id = cl.class_id AND r.class_id > 0
            WHERE 1=1
        """
        params = []
        if status_filter and status_filter != 'all':
            query += " AND r.status = %s"
            params.append(status_filter)
        if user_type == 'hod' and faculty_id:
            dept_id = _hod_dept_from_faculty(cursor, faculty_id)
            if dept_id:
                query += " AND EXISTS (SELECT 1 FROM tbl_batches b2 JOIN tbl_programs p ON b2.program_id = p.program_id WHERE b2.batch_id = r.batch_id AND p.department_id = %s)"
                params.append(dept_id)
        query += " ORDER BY r.created_at DESC"
        cursor.execute(query, tuple(params))
        rows = cursor.fetchall()
        for r in rows:
            if r.get('session_date'):
                r['session_date'] = r['session_date'].strftime('%Y-%m-%d') if hasattr(r['session_date'], 'strftime') else str(r['session_date'])
            if r.get('approved_at'):
                r['approved_at'] = r['approved_at'].strftime('%Y-%m-%d %H:%M') if hasattr(r['approved_at'], 'strftime') else str(r['approved_at'])
            if r.get('created_at'):
                r['created_at'] = r['created_at'].strftime('%Y-%m-%d %H:%M') if hasattr(r['created_at'], 'strftime') else str(r['created_at'])
        cursor.close()
        conn.close()
        return jsonify(rows), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/attendance/unlock-requests/<int:req_id>/approve', methods=['POST'])
def approve_attendance_unlock_request(req_id):
    """Admin or HOD approves an unlock request."""
    return _process_unlock_request(req_id, 'approve')


@app.route('/api/attendance/unlock-requests/<int:req_id>/reject', methods=['POST'])
def reject_attendance_unlock_request(req_id):
    """Admin or HOD rejects an unlock request."""
    return _process_unlock_request(req_id, 'reject')


def _process_unlock_request(req_id, action):
    data = request.get_json() or {}
    approver_id = data.get('approver_id') or data.get('user_id') or data.get('admin_id')
    user_type = (data.get('user_type') or '').lower()

    if not approver_id:
        return jsonify({"error": "approver_id or user_id is required"}), 400

    # Only admin users are allowed to approve/reject unlock requests
    if user_type != 'admin':
        return jsonify({"error": "Only admin can process unlock requests"}), 403

    try:
        conn = get_db_connection()
        cursor = conn.cursor(pymysql.cursors.DictCursor)
        cursor.execute("SELECT * FROM tbl_attendance_unlock_requests WHERE id = %s", (req_id,))
        req = cursor.fetchone()
        if not req:
            cursor.close()
            conn.close()
            return jsonify({"error": "Request not found"}), 404

        if req.get('status') != 'unlock_requested':
            cursor.close()
            conn.close()
            return jsonify({"error": "Request has already been processed"}), 400

        new_status = 'approved' if action == 'approve' else 'rejected'
        cursor.execute(
            "UPDATE tbl_attendance_unlock_requests SET status = %s, approved_by = %s, approved_at = NOW() WHERE id = %s",
            (new_status, approver_id, req_id)
        )
        conn.commit()

        # Build context for notification and email
        session_date_str = req.get('session_date').strftime('%Y-%m-%d') if hasattr(req.get('session_date'), 'strftime') else str(req.get('session_date', ''))
        period_name = 'Period'
        course_name = ''
        tid = req.get('timetable_id')
        alloc_id = req.get('allocation_id')
        if alloc_id:
            cursor.execute(
                """SELECT c.course_title, c.course_code FROM tbl_faculty_course_allocation fca
                   JOIN tbl_courses c ON fca.course_id = c.course_id WHERE fca.allocation_id = %s""",
                (alloc_id,)
            )
            ai = cursor.fetchone()
            if ai:
                period_name = 'Compensatory'
                course_name = (ai.get('course_title') or ai.get('course_code') or '').strip()
        elif tid:
            cursor.execute(
                """SELECT tt.period_name, c.course_title, c.course_code FROM tbl_timetable tt
                   JOIN tbl_courses c ON tt.course_id = c.course_id WHERE tt.timetable_id = %s""",
                (tid,)
            )
            ti = cursor.fetchone()
            if ti:
                period_name = ti.get('period_name') or 'Period'
                course_name = (ti.get('course_title') or ti.get('course_code') or '').strip()

        # Get staff email for notification and email (corresponding staff who requested the unlock)
        staff_email = None
        staff_name = ''
        requested_by_val = req.get('requested_by')
        if requested_by_val is not None:
            faculty_id_for_lookup = None
            try:
                # First try: requested_by is faculty_id
                cursor.execute(
                    "SELECT faculty_id, email, CONCAT(COALESCE(first_name,''),' ',COALESCE(last_name,'')) AS name FROM tbl_faculty WHERE faculty_id = %s",
                    (requested_by_val,)
                )
                fr = cursor.fetchone()
                if fr:
                    faculty_id_for_lookup = fr.get('faculty_id')
                    staff_email = (fr.get('email') or '').strip() or None
                    staff_name = (fr.get('name') or '').strip()
            except Exception:
                pass
            if not staff_email:
                # Second try: requested_by might be login_id – resolve to faculty_id via tbl_login
                try:
                    cursor.execute(
                        "SELECT user_id, user_name, user_type FROM tbl_login WHERE (login_id = %s OR user_id = %s) AND LOWER(COALESCE(user_type,'')) IN ('staff','faculty','teacher')",
                        (requested_by_val, requested_by_val)
                    )
                    lr = cursor.fetchone()
                    if lr:
                        uid = lr.get('user_id')
                        if uid is not None:
                            cursor.execute(
                                "SELECT email, CONCAT(COALESCE(first_name,''),' ',COALESCE(last_name,'')) AS name FROM tbl_faculty WHERE faculty_id = %s",
                                (uid,)
                            )
                            fr2 = cursor.fetchone()
                            if fr2:
                                faculty_id_for_lookup = uid
                                staff_email = (fr2.get('email') or '').strip() or None
                                staff_name = (fr2.get('name') or '').strip()
                        if not staff_email and '@' in str(lr.get('user_name') or ''):
                            staff_email = (lr.get('user_name') or '').strip()
                except Exception:
                    pass
            # Ensure notification uses consistent faculty id when present
            if faculty_id_for_lookup is not None:
                req['requested_by'] = faculty_id_for_lookup

        # In-app notification
        if action == 'approve' and req.get('requested_by'):
            msg = f"Your unlock request for {period_name} - {course_name} on {session_date_str} has been approved. You can now mark or edit the attendance."
            try:
                cursor.execute(
                    """INSERT INTO tbl_notifications (recipient_type, recipient_id, subject, message, notification_type)
                       VALUES ('faculty', %s, 'Attendance Unlocked', %s, 'attendance')""",
                    (req['requested_by'], msg)
                )
                conn.commit()
            except Exception:
                pass

        # Send email to staff (both approve and reject)
        email_sent = False
        if staff_email:
            if action == 'approve':
                subject = "Attendance Unlock Request - Approved"
                body = (
                    f"Dear {staff_name or 'Staff'},\n\n"
                    f"Your unlock request for attendance on {session_date_str} ({period_name} - {course_name}) has been approved.\n\n"
                    "You can now mark or edit the attendance for that date.\n\n"
                    "Regards,\nAttendance Management System"
                )
            else:
                subject = "Attendance Unlock Request - Rejected"
                body = (
                    f"Dear {staff_name or 'Staff'},\n\n"
                    f"Your unlock request for attendance on {session_date_str} ({period_name} - {course_name}) has been rejected.\n\n"
                    "If you need to edit attendance for this date, please contact Admin/HOD.\n\n"
                    "Regards,\nAttendance Management System"
                )
            try:
                email_sent = send_email(subject, body, [staff_email])
                if not email_sent:
                    print("Unlock request: email send returned False for", staff_email)
            except Exception as mail_err:
                print("Unlock request: failed to send email to staff", staff_email, mail_err)
                email_sent = False
        else:
            if requested_by_val is not None:
                print("Unlock request: no staff email found for requested_by", requested_by_val, "- ensure tbl_faculty.email is set for the requesting staff")

        cursor.close()
        conn.close()
        resp = {
            "message": f"Request {action}d successfully",
            "email_sent": email_sent,
            "email_to": staff_email if staff_email else None
        }
        if not email_sent and staff_email:
            err = globals().get('_last_email_error')
            if err:
                resp["email_error"] = err
        return jsonify(resp), 200
    except Exception as e:
        try:
            conn.rollback()
        except Exception:
            pass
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


@app.route('/api/notifications/mark-read', methods=['POST'])
def mark_notifications_read():
    data = request.get_json() or {}
    ids = data.get('notification_ids') or data.get('ids') or []
    if not ids or not isinstance(ids, list):
        return jsonify({"error": "notification_ids is required and must be a list"}), 400
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        placeholders = ','.join(['%s'] * len(ids))
        cursor.execute(
            f"UPDATE tbl_notifications SET is_read = 1, read_at=NOW() WHERE notification_id IN ({placeholders})",
            tuple(ids)
        )
        conn.commit()
        cursor.close()
        conn.close()
        return jsonify({"message": f"Marked {len(ids)} notifications as read"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500
    
def _ensure_attendance_lock_tables():
    """Ensure necessary columns and tables for lock/reopen/logging exist."""
    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        # Add lock columns to attendance sessions
        try:
            cursor.execute("ALTER TABLE tbl_attendance_sessions ADD COLUMN is_locked TINYINT(1) NOT NULL DEFAULT 0")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE tbl_attendance_sessions ADD COLUMN locked_at DATETIME NULL")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE tbl_attendance_sessions ADD COLUMN unlocked_by_admin TINYINT(1) NOT NULL DEFAULT 0")
        except Exception:
            pass

        # Add lock columns to attendance records
        try:
            cursor.execute("ALTER TABLE tbl_attendance_records ADD COLUMN is_locked TINYINT(1) NOT NULL DEFAULT 0")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE tbl_attendance_records ADD COLUMN locked_at DATETIME NULL")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE tbl_attendance_records ADD COLUMN unlocked_by_admin TINYINT(1) NOT NULL DEFAULT 0")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE tbl_attendance_records ADD COLUMN last_edited_at DATETIME NULL")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE tbl_attendance_records ADD COLUMN last_edited_by INT NULL")
        except Exception:
            pass

        # Create reopen requests table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS tbl_attendance_reopen_requests (
                id INT AUTO_INCREMENT PRIMARY KEY,
                teacher_id INT NOT NULL,
                course_id INT NOT NULL,
                attendance_date DATE NOT NULL,
                period VARCHAR(64) DEFAULT NULL,
                reason TEXT NOT NULL,
                status ENUM('Pending','Approved','Rejected') NOT NULL DEFAULT 'Pending',
                requested_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                approved_by INT NULL,
                approved_at DATETIME NULL,
                INDEX idx_reopen_status (status),
                INDEX idx_reopen_teacher (teacher_id),
                INDEX idx_reopen_course (course_id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        """)

        # Create edit logs table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS tbl_attendance_edit_logs (
                id INT AUTO_INCREMENT PRIMARY KEY,
                attendance_id INT NULL,
                student_id INT NOT NULL,
                course_id INT NULL,
                edited_by INT NOT NULL,
                edit_reason TEXT NULL,
                old_status ENUM('P','A','L') NOT NULL,
                new_status ENUM('P','A','L') NOT NULL,
                edited_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_edit_attendance (attendance_id),
                INDEX idx_edit_student (student_id),
                INDEX idx_edit_by (edited_by)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        """)

        # Create attendance unlock requests table (10-day auto-lock system)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS tbl_attendance_unlock_requests (
                id INT AUTO_INCREMENT PRIMARY KEY,
                timetable_id INT NOT NULL DEFAULT 0,
                session_date DATE NOT NULL,
                batch_id INT NOT NULL,
                class_id INT NOT NULL,
                requested_by INT NOT NULL,
                reason VARCHAR(500) NULL,
                status ENUM('unlock_requested', 'approved', 'rejected') NOT NULL DEFAULT 'unlock_requested',
                approved_by INT NULL,
                approved_at DATETIME NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                allocation_id INT NULL,
                INDEX idx_unlock_status (status),
                INDEX idx_unlock_timetable_date (timetable_id, session_date),
                INDEX idx_unlock_requested_by (requested_by),
                INDEX idx_unlock_tid_date_status (timetable_id, session_date, status),
                INDEX idx_unlock_allocation_date (allocation_id, session_date)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        """)
        try:
            cursor.execute("ALTER TABLE tbl_attendance_unlock_requests ADD COLUMN allocation_id INT NULL")
        except Exception:
            pass

        conn.commit()
    except Exception as e:
        try:
            conn.rollback()
        except Exception:
            pass
        print("Error ensuring attendance lock tables:", e)
    finally:
        cursor.close()
        conn.close()

def _ensure_compensatory_table():
    """Ensure tbl_compensatory_classes exists."""
    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS tbl_compensatory_classes (
                compensatory_id INT AUTO_INCREMENT PRIMARY KEY,
                allocation_id INT NOT NULL,
                faculty_id INT NOT NULL,
                course_id INT NOT NULL,
                batch_id INT NOT NULL,
                class_id INT NULL,
                compensatory_date DATE NOT NULL,
                start_time TIME NOT NULL,
                end_time TIME NOT NULL,
                period_name VARCHAR(25),
                reason TEXT,
                status ENUM('scheduled','completed','cancelled') DEFAULT 'scheduled',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_comp_faculty (faculty_id),
                INDEX idx_comp_course (course_id),
                INDEX idx_comp_batch (batch_id),
                FOREIGN KEY (allocation_id) REFERENCES tbl_faculty_course_allocation(allocation_id),
                FOREIGN KEY (faculty_id) REFERENCES tbl_faculty(faculty_id),
                FOREIGN KEY (course_id) REFERENCES tbl_courses(course_id),
                FOREIGN KEY (batch_id) REFERENCES tbl_batches(batch_id),
                FOREIGN KEY (class_id) REFERENCES tbl_classes(class_id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        """)
        # Ensure class_id is nullable even if table was created previously with NOT NULL
        try:
            cursor.execute("ALTER TABLE tbl_compensatory_classes MODIFY COLUMN class_id INT NULL")
        except Exception:
            pass
        conn.commit()
    except Exception as e:
        try:
            conn.rollback()
        except Exception:
            pass
        print("Error ensuring compensatory table:", e)
    finally:
        cursor.close()
        conn.close()


def _initialize_runtime_schema():
    """Apply lightweight schema repairs on every app start/import."""
    try:
        _ensure_attendance_lock_tables()
    except Exception as e:
        print("Warning: failed to ensure attendance lock tables:", e)
    try:
        _ensure_compensatory_table()
    except Exception as e:
        print("Warning: failed to ensure compensatory table:", e)


_initialize_runtime_schema()


def _safe_execute(cursor, query, params=None):
    """Execute a query after checking placeholder/param count to avoid formatting errors."""
    if params is None:
        return cursor.execute(query)
    try:
        placeholder_count = query.count("%s")
        param_len = len(params) if isinstance(params, (list, tuple)) else 1
        if placeholder_count != param_len:
            raise Exception(f"SQL placeholder count ({placeholder_count}) does not match params length ({param_len}) for query: {query}")
    except Exception:
        # If counting fails, still attempt to execute and let DB raise meaningful error
        pass
    try:
        return cursor.execute(query, params)
    except Exception as e:
        # Provide detailed context for debugging
        raise Exception(f"Execute failed: {e!s}; query={query!r}; params={params!r}")


@app.route('/api/attendance-reopen-requests', methods=['POST'])
def create_reopen_request():
    try:
        data = request.get_json() or {}
        teacher_id = data.get('teacher_id')
        course_id = data.get('course_id')
        attendance_date = data.get('attendance_date')
        period = data.get('period')
        reason = data.get('reason')
        if not (teacher_id and course_id and attendance_date and reason):
            return jsonify({"error": "teacher_id, course_id, attendance_date and reason are required"}), 400
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
            INSERT INTO tbl_attendance_reopen_requests
                (teacher_id, course_id, attendance_date, period, reason, status, requested_at)
            VALUES (%s,%s,%s,%s,%s,'Pending',NOW())
        """, (teacher_id, course_id, attendance_date, period, reason))
        conn.commit()
        nid = cursor.lastrowid
        # Notify admins by email (use tbl_login.user_name as admin email)
        try:
            cursor.execute("SELECT user_name FROM tbl_login WHERE user_type='admin'")
            admins = cursor.fetchall()
            recipients = [r.get('user_name') for r in admins if r.get('user_name')]
            if recipients:
                subject = "Attendance Reopen Request"
                body = f"Teacher ID: {teacher_id}\\nCourse ID: {course_id}\\nDate: {attendance_date}\\nPeriod: {period}\\nReason: {reason}"
                send_email(subject, body, recipients)
        except Exception as e:
            print("Failed to send reopen notification:", e)
        cursor.close()
        conn.close()
        return jsonify({"message": "Request created", "id": nid}), 201
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/attendance-reopen-requests', methods=['GET'])
def list_reopen_requests():
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM tbl_attendance_reopen_requests ORDER BY requested_at DESC")
        data = cursor.fetchall()
        cursor.close()
        conn.close()
        return jsonify(data), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/attendance-reopen-requests/<int:req_id>/process', methods=['POST'])
def process_reopen_request(req_id):
    try:
        data = request.get_json() or {}
        action = (data.get('action') or 'approve').lower()
        admin_id = data.get('admin_id')
        if action not in ('approve', 'reject'):
            return jsonify({"error": "Invalid action"}), 400
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM tbl_attendance_reopen_requests WHERE id = %s", (req_id,))
        req = cursor.fetchone()
        if not req:
            cursor.close(); conn.close(); return jsonify({"error": "Request not found"}), 404
        if action == 'approve':
            cursor.execute("UPDATE tbl_attendance_reopen_requests SET status='Approved', approved_by=%s, approved_at=NOW() WHERE id=%s", (admin_id, req_id))
            # Unlock related session(s)
            try:
                cursor.execute("UPDATE tbl_attendance_sessions SET is_locked=0, unlocked_by_admin=1 WHERE course_id=%s AND session_date=%s AND (period=%s OR %s IS NULL)", (req['course_id'], req['attendance_date'], req['period'], req['period']))
            except Exception:
                pass
        else:
            cursor.execute("UPDATE tbl_attendance_reopen_requests SET status='Rejected', approved_by=%s, approved_at=NOW() WHERE id=%s", (admin_id, req_id))
        conn.commit()
        cursor.close()
        conn.close()
        return jsonify({"message": f"Request {action}d"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/attendance-edit-logs', methods=['GET'])
def get_attendance_edit_logs():
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM tbl_attendance_edit_logs ORDER BY edited_at DESC LIMIT 500")
        data = cursor.fetchall()
        cursor.close()
        conn.close()
        return jsonify(data), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/attendance-sessions/<int:session_id>/lock', methods=['POST'])
def lock_attendance_session(session_id):
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("UPDATE tbl_attendance_sessions SET is_locked=1, locked_at=NOW(), unlocked_by_admin=0 WHERE session_id=%s", (session_id,))
        conn.commit()
        cursor.close()
        conn.close()
        return jsonify({"message": "Session locked"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/attendance-sessions/<int:session_id>/unlock', methods=['POST'])
def unlock_attendance_session(session_id):
    try:
        data = request.get_json() or {}
        admin_id = data.get('admin_id')
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("UPDATE tbl_attendance_sessions SET is_locked=0, unlocked_by_admin=1, locked_at=NULL WHERE session_id=%s", (session_id,))
        conn.commit()
        # Optionally record admin action in notifications/logs
        cursor.close()
        conn.close()
        return jsonify({"message": "Session unlocked"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/compensatory/create', methods=['POST'])
def create_compensatory():
    try:
        import traceback
        data = request.get_json() or {}
        required = ['allocation_id','faculty_id','course_id','batch_id','compensatory_date','start_time','end_time']
        for f in required:
            if not data.get(f):
                return jsonify({"error": f"{f} is required"}), 400
        allocation_id = data.get('allocation_id')
        faculty_id = data.get('faculty_id')
        course_id = data.get('course_id')
        batch_id = data.get('batch_id')
        class_id = data.get('class_id')
        comp_date = data.get('compensatory_date')
        start_time = data.get('start_time')
        end_time = data.get('end_time')
        period_name = data.get('period_name')
        reason = data.get('reason')
        session_type = data.get('session_type', 'compensatory')

        conn = get_db_connection()
        cursor = conn.cursor()
        # Convert numeric fields to proper types to avoid mogrify formatting issues
        def to_int_or_none(v):
            try:
                return int(v) if v is not None else None
            except Exception:
                return None

        alloc_id_i = to_int_or_none(allocation_id)
        faculty_id_i = to_int_or_none(faculty_id)
        course_id_i = to_int_or_none(course_id)
        batch_id_i = to_int_or_none(batch_id)
        class_id_i = to_int_or_none(class_id)

        # Ensure compensatory table has necessary columns (fix older schemas)
        try:
            cursor.execute("ALTER TABLE tbl_compensatory_classes ADD COLUMN allocation_id INT NULL")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE tbl_compensatory_classes ADD COLUMN faculty_id INT NULL")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE tbl_compensatory_classes ADD COLUMN course_id INT NULL")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE tbl_compensatory_classes ADD COLUMN batch_id INT NULL")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE tbl_compensatory_classes ADD COLUMN class_id INT NULL")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE tbl_compensatory_classes ADD COLUMN compensatory_date DATE NULL")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE tbl_compensatory_classes ADD COLUMN start_time TIME NULL")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE tbl_compensatory_classes ADD COLUMN end_time TIME NULL")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE tbl_compensatory_classes ADD COLUMN period_name VARCHAR(25) NULL")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE tbl_compensatory_classes ADD COLUMN reason TEXT NULL")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE tbl_compensatory_classes ADD COLUMN compensating_for VARCHAR(500) NULL")
        except Exception:
            pass
        try:
            cursor.execute("ALTER TABLE tbl_compensatory_classes ADD COLUMN status ENUM('scheduled','completed','cancelled') DEFAULT 'scheduled'")
        except Exception:
            pass

        compensating_for = (data.get('compensating_for') or '').strip() or None

        # Prepare compensatory insert using clear param order
        comp_query = """
        INSERT INTO tbl_compensatory_classes
        (
        allocation_id,
        faculty_id,
        course_id,
        batch_id,
        class_id,
        compensatory_date,
        start_time,
        end_time,
        period_name,
        compensating_for,
        reason,
        status
        )
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
        """
        comp_params = (
            alloc_id_i,
            faculty_id_i,
            course_id_i,
            batch_id_i,
            class_id_i,
            comp_date,
            start_time,
            end_time,
            period_name,
            compensating_for,
            reason,
            'scheduled'
        )
        cursor.execute(comp_query, comp_params)
        comp_id = cursor.lastrowid

        # normalize session_type to match tbl_attendance_sessions enum
        sql_session_type = session_type
        if session_type and session_type.lower() in ('compensatory', 'comp'):
            sql_session_type = 'co-curricular'

        # create attendance session using columns that exist in tbl_attendance_sessions
        session_query = """
            INSERT INTO tbl_attendance_sessions
            (timetable_id, course_id, faculty_id, batch_id, class_id, session_date, session_start_time, session_end_time, session_type, status, marked_by)
            VALUES (0, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
        """
        session_params = (course_id_i, faculty_id_i, batch_id_i, class_id_i, comp_date, start_time, end_time, sql_session_type, 'scheduled', faculty_id_i)
        # Debug types and values to diagnose mogrify formatting issues
        try:
            print("DEBUG session_query:", session_query)
            print("DEBUG session_params:", session_params)
            print("DEBUG session_param_types:", tuple(type(p).__name__ for p in session_params))
            print("DEBUG session_param_reprs:", tuple(repr(p) for p in session_params))
            placeholder_count = session_query.count("%s")
            params_len = len(session_params) if hasattr(session_params, "__len__") else 1
            print("DEBUG placeholder_count:", placeholder_count)
            print("DEBUG params_len:", params_len)
            if placeholder_count != params_len:
                raise Exception(f"Placeholder count ({placeholder_count}) does not match params length ({params_len})")
        except Exception as dbg_e:
            # Include debug info in exception to return to client
            raise Exception(f"Debug check failed before executing session_query: {dbg_e}")
        cursor.execute(session_query, session_params)
        session_id = cursor.lastrowid

        # link session id back to compensatory record (if desired)
        try:
            cursor.execute("ALTER TABLE tbl_compensatory_classes ADD COLUMN session_id INT NULL")
        except Exception:
            pass
        try:
            cursor.execute("UPDATE tbl_compensatory_classes SET session_id=%s WHERE compensatory_id=%s", (session_id, comp_id))
        except Exception:
            pass

        conn.commit()
        cursor.close()
        conn.close()
        return jsonify({"message":"Compensatory created","compensatory_id": comp_id, "session_id": session_id}), 201
    except Exception as e:
        import traceback
        tb = traceback.format_exc()
        # Return full traceback to help debug (safe for local dev)
        return jsonify({"error": str(e), "trace": tb}), 500


@app.route('/api/compensatory/list', methods=['GET'])
def list_compensatory():
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        user_type = request.args.get('user_type')
        faculty_id = request.args.get('faculty_id')
        query = """
            SELECT cc.*, CONCAT(f.first_name,' ',f.last_name) AS faculty_name, c.course_title, b.batch_name
            FROM tbl_compensatory_classes cc
            LEFT JOIN tbl_faculty f ON cc.faculty_id = f.faculty_id
            LEFT JOIN tbl_courses c ON cc.course_id = c.course_id
            LEFT JOIN tbl_batches b ON cc.batch_id = b.batch_id
            ORDER BY cc.created_at DESC
        """
        cursor.execute(query)
        data = cursor.fetchall()
        # convert non-JSON-serializable types (timedelta, date, time, datetime) to strings/numbers
        def serialize_value(v):
            try:
                if isinstance(v, timedelta):
                    # convert timedelta to total minutes
                    return int(v.total_seconds() // 60)
                if isinstance(v, datetime):
                    return v.isoformat()
                if isinstance(v, date):
                    return v.isoformat()
                if isinstance(v, time):
                    return v.strftime('%H:%M:%S')
            except Exception:
                pass
            return v

        serialized = []
        for row in data:
            if isinstance(row, dict):
                new_row = {}
                for k, val in row.items():
                    new_row[k] = serialize_value(val)
                serialized.append(new_row)
            else:
                # row is a tuple/list — convert elements
                serialized.append([serialize_value(v) for v in row])
        data = serialized
        cursor.close()
        conn.close()
        return jsonify(data), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/compensatory/current-week', methods=['GET'])
def compensatory_current_week():
    """Return compensatory classes for the current week for the given faculty_id."""
    faculty_id = request.args.get('faculty_id')
    if not faculty_id:
        return jsonify({"error": "faculty_id is required"}), 400
    try:
        faculty_id_int = int(faculty_id)
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid faculty_id"}), 400
    try:
        today = date.today()
        start_week = today - timedelta(days=today.weekday())
        end_week = start_week + timedelta(days=6)
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT cc.compensatory_id, cc.allocation_id, cc.faculty_id, cc.course_id, cc.batch_id, cc.class_id,
                   cc.compensatory_date, cc.start_time, cc.end_time, cc.period_name, cc.reason, cc.status,
                   cc.created_at, c.course_title, b.batch_name
            FROM tbl_compensatory_classes cc
            LEFT JOIN tbl_courses c ON cc.course_id = c.course_id
            LEFT JOIN tbl_batches b ON cc.batch_id = b.batch_id
            WHERE cc.faculty_id = %s AND cc.compensatory_date BETWEEN %s AND %s
            ORDER BY cc.compensatory_date ASC, cc.start_time ASC
        """, (faculty_id_int, start_week, end_week))
        data = cursor.fetchall()
        def serialize_value(v):
            try:
                if isinstance(v, timedelta):
                    return int(v.total_seconds() // 60)
                if isinstance(v, datetime):
                    return v.isoformat()
                if isinstance(v, date):
                    return v.isoformat()
                if isinstance(v, time):
                    return v.strftime('%H:%M')
            except Exception:
                pass
            return v
        out = []
        for row in data:
            if isinstance(row, dict):
                out.append({k: serialize_value(v) for k, v in row.items()})
            else:
                out.append([serialize_value(v) for v in row])
        cursor.close()
        conn.close()
        return jsonify(out), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/compensatory/pending', methods=['GET'])
def compensatory_pending():
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM tbl_compensatory_classes WHERE status='scheduled' ORDER BY compensatory_date DESC")
        data = cursor.fetchall()
        cursor.close()
        conn.close()
        return jsonify(data), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/compensatory/<int:comp_id>/students', methods=['GET'])
def comp_students(comp_id):
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        # fetch compensatory record (basic)
        cursor.execute("SELECT * FROM tbl_compensatory_classes WHERE compensatory_id = %s", (comp_id,))
        comp = cursor.fetchone()
        if not comp:
            cursor.close(); conn.close()
            return jsonify({"error": "Compensatory class not found"}), 404
        batch_id = comp.get('batch_id')
        class_id = comp.get('class_id')
        # Check whether tbl_students has class_id column in this database schema
        try:
            cursor.execute("SHOW COLUMNS FROM tbl_students LIKE 'class_id'")
            has_class_col = cursor.fetchone() is not None
        except Exception:
            has_class_col = False

        params = [batch_id]
        query = "SELECT student_id, CONCAT(first_name,' ',last_name) AS student_name, enrollment_number"
        # include class_id in select if available
        if has_class_col:
            query += ", class_id"
        query += " FROM tbl_students WHERE batch_id = %s AND status='active'"
        if has_class_col and class_id:
            query += " AND class_id = %s"
            params.append(class_id)
        cursor.execute(query, tuple(params))
        students = cursor.fetchall()
        cursor.close()
        conn.close()
        return jsonify(students), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/compensatory/<int:comp_id>/session', methods=['GET'])
def comp_session(comp_id):
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM tbl_compensatory_classes WHERE compensatory_id = %s", (comp_id,))
        comp = cursor.fetchone()
        if not comp:
            cursor.close(); conn.close()
            return jsonify({"error": "Compensatory not found"}), 404
        allocation_id = comp.get('allocation_id')
        session_date = comp.get('compensatory_date')
        start_time = comp.get('start_time')
        end_time = comp.get('end_time')
        # session_type stored as co-curricular for compensatory
        cursor.execute("""
            SELECT session_id FROM tbl_attendance_sessions
            WHERE allocation_id = %s AND session_date = %s AND session_start_time = %s AND session_end_time = %s AND session_type = %s
            LIMIT 1
        """, (allocation_id, session_date, start_time, end_time, 'co-curricular'))
        row = cursor.fetchone()
        # normalize row to JSON-serializable dict
        def _serialize_value(v):
            try:
                if isinstance(v, timedelta):
                    return int(v.total_seconds() // 60)
                if isinstance(v, datetime):
                    return v.isoformat()
                if isinstance(v, date):
                    return v.isoformat()
                if isinstance(v, time):
                    return v.strftime('%H:%M')
            except Exception:
                pass
            return v
        if row and not isinstance(row, dict):
            cols = [col[0] for col in cursor.description] if getattr(cursor, "description", None) else []
            if cols and isinstance(row, (list, tuple)):
                row = {k: _serialize_value(v) for k, v in zip(cols, row)}
            else:
                row = {"value": _serialize_value(row)}
        elif isinstance(row, dict):
            row = {k: _serialize_value(v) for k, v in row.items()}
        cursor.close(); conn.close()
        return jsonify(row or {}), 200
    except Exception as e:
        # Treat any lookup/serialization problems as "no existing session yet"
        try:
            cursor.close()
            conn.close()
        except Exception:
            pass
        return jsonify({}), 200


@app.route('/api/compensatory/<int:comp_id>', methods=['GET'])
def get_compensatory(comp_id):
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        # fetch compensatory with joined readable names for course, batch, class, and faculty
        cursor.execute("""
            SELECT cc.*, 
                   c.course_title AS course_title,
                   b.batch_name AS batch_name,
                   cl.class_name AS class_name,
                   CONCAT(f.first_name, ' ', f.last_name) AS faculty_name
            FROM tbl_compensatory_classes cc
            LEFT JOIN tbl_courses c ON cc.course_id = c.course_id
            LEFT JOIN tbl_batches b ON cc.batch_id = b.batch_id
            LEFT JOIN tbl_classes cl ON cc.class_id = cl.class_id
            LEFT JOIN tbl_faculty f ON cc.faculty_id = f.faculty_id
            WHERE cc.compensatory_id = %s
            LIMIT 1
        """, (comp_id,))
        comp = cursor.fetchone()
        if not comp:
            cursor.close()
            conn.close()
            return jsonify({"error": "Compensatory not found"}), 404
        # normalize any date/time/datetime/timedelta values so jsonify does not error
        def _serialize_value(v):
            try:
                if isinstance(v, timedelta):
                    return int(v.total_seconds() // 60)
                if isinstance(v, datetime):
                    return v.isoformat()
                if isinstance(v, date):
                    return v.isoformat()
                if isinstance(v, time):
                    return v.strftime('%H:%M')
            except Exception:
                pass
            return v
        # ensure comp is JSON-serializable dict
        if not isinstance(comp, dict):
            # if cursor returned a sequence, build dict using column names
            columns = [col[0] for col in cursor.description] if getattr(cursor, "description", None) else []
            if columns and isinstance(comp, (list, tuple)):
                comp = {k: _serialize_value(v) for k, v in zip(columns, comp)}
            else:
                comp = {"value": _serialize_value(comp)}
        else:
            comp = {k: _serialize_value(v) for k, v in comp.items()}
        cursor.close()
        conn.close()
        # also include student list for the batch/class in a single API response
        try:
            conn = get_db_connection()
            cursor = conn.cursor()
            batch_id = comp.get('batch_id')
            class_id = comp.get('class_id')
            # detect if tbl_students has class_id column
            cursor.execute("SHOW COLUMNS FROM tbl_students LIKE 'class_id'")
            has_class_col = cursor.fetchone() is not None
            params = [batch_id]
            students_query = "SELECT student_id, first_name, last_name, enrollment_number"
            if has_class_col:
                students_query += ", class_id"
            students_query += " FROM tbl_students WHERE batch_id = %s AND status='active'"
            if has_class_col and class_id:
                students_query += " AND class_id = %s"
                params.append(class_id)
            cursor.execute(students_query, tuple(params))
            students = cursor.fetchall()
            cursor.close()
            conn.close()
            comp['students'] = students
        except Exception:
            comp['students'] = []
        return jsonify(comp), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/compensatory/<int:comp_id>/attendance', methods=['POST'])
def comp_mark_attendance(comp_id):
    try:
        data = request.get_json() or {}
        attendance_records = data.get('attendance_records', [])
        marked_by = data.get('marked_by')
        if not attendance_records:
            return jsonify({"error": "attendance_records required"}), 400
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM tbl_compensatory_classes WHERE compensatory_id = %s", (comp_id,))
        comp = cursor.fetchone()
        if not comp:
            cursor.close(); conn.close()
            return jsonify({"error": "Compensatory not found"}), 404
        # Block marking if attendance is closed for this batch (per academic year)
        if _is_semester_attendance_closed(
            cursor,
            course_id=comp.get('course_id'),
            batch_id=comp.get('batch_id'),
        ):
            cursor.close(); conn.close()
            return jsonify({"error": "Attendance for this semester is closed by Admin."}), 403
        session_date = comp.get('compensatory_date')
        effective_marker = marked_by or comp.get('faculty_id')
        marker_type = _get_marker_user_type(cursor, effective_marker) if effective_marker else None
        if marker_type not in ('admin', 'hod') and session_date:
            day_dt = None
            if hasattr(session_date, 'year') and hasattr(session_date, 'month'):
                day_dt = session_date
            else:
                try:
                    day_dt = datetime.strptime(str(session_date)[:10], '%Y-%m-%d').date()
                except (ValueError, TypeError):
                    pass
            if day_dt:
                today = date.today()
                if day_dt > today:
                    cursor.close()
                    conn.close()
                    return jsonify({"error": "Attendance cannot be marked for future dates."}), 400
                days_diff = (today - day_dt).days
                if days_diff > LOCK_EDIT_DAYS:
                    comp_alloc = comp.get('allocation_id')
                    if not _has_approved_unlock_allocation(cursor, comp_alloc, day_dt):
                        cursor.close()
                        conn.close()
                        return jsonify({"error": "Attendance for this date is locked. Please request unlock from Admin/HOD."}), 403
        allocation_id = comp.get('allocation_id')
        course_id = comp.get('course_id')
        batch_id = comp.get('batch_id')
        class_id = comp.get('class_id')
        session_date = comp.get('compensatory_date')
        start_time = comp.get('start_time')
        end_time = comp.get('end_time')

        # find or create session
        cursor.execute("""
            SELECT session_id FROM tbl_attendance_sessions
            WHERE allocation_id=%s AND session_date=%s AND session_start_time=%s AND session_end_time=%s AND session_type=%s
            LIMIT 1
        """, (allocation_id, session_date, start_time, end_time, 'co-curricular'))
        s = cursor.fetchone()
        if s and s.get('session_id'):
            session_id = s.get('session_id')
        else:
            cursor.execute("""
                INSERT INTO tbl_attendance_sessions
                 (timetable_id, allocation_id, course_id, faculty_id, batch_id, class_id, session_date, session_start_time, session_end_time, session_type, status, marked_by, created_at)
                 VALUES (0,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,NOW())
            """, (allocation_id, course_id, marked_by, batch_id, class_id, session_date, start_time, end_time, 'co-curricular', 'scheduled'))
            session_id = cursor.lastrowid

        # insert/update attendance records
        for rec in attendance_records:
            student_id = rec.get('student_id')
            status_val = rec.get('status') or rec.get('attendance_status')
            if not student_id or not status_val:
                continue
            cursor.execute("SELECT attendance_id FROM tbl_attendance_records WHERE session_id=%s AND student_id=%s", (session_id, student_id))
            existing = cursor.fetchone()
            if existing and existing.get('attendance_id'):
                cursor.execute(
                    """
                    UPDATE tbl_attendance_records
                    SET attendance_status = %s,
                        attendance_date = (SELECT session_date FROM tbl_attendance_sessions WHERE session_id = %s),
                        marked_by = %s,
                        marked_at = NOW()
                    WHERE attendance_id = %s
                    """,
                    (status_val, session_id, marked_by, existing.get('attendance_id'))
                )
            else:
                cursor.execute(
                    """
                    INSERT INTO tbl_attendance_records (session_id, student_id, attendance_status, attendance_date, marked_by, marked_at)
                    VALUES (%s,%s,%s,(SELECT session_date FROM tbl_attendance_sessions WHERE session_id = %s),%s,NOW())
                    """,
                    (session_id, student_id, status_val, session_id, marked_by)
                )

        # update session summary
        try:
            cursor.execute("UPDATE tbl_attendance_sessions SET total_students_present = (SELECT COUNT(*) FROM tbl_attendance_records WHERE session_id=%s AND attendance_status = 'P') WHERE session_id=%s", (session_id, session_id))
        except Exception:
            pass

        # mark compensatory completed
        try:
            cursor.execute("UPDATE tbl_compensatory_classes SET status='completed' WHERE compensatory_id=%s", (comp_id,))
        except Exception:
            pass

        conn.commit()
        cursor.close()
        conn.close()
        return jsonify({"message":"Attendance saved","session_id": session_id}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/compensatory/mark-attendance', methods=['POST'])
def compensatory_mark_attendance():
    try:
        data = request.get_json() or {}
        session_id = data.get('session_id')
        attendance_records = data.get('attendance_records', [])
        marked_by = data.get('marked_by')
        if not session_id or not attendance_records:
            return jsonify({"error":"session_id and attendance_records are required"}), 400
        conn = get_db_connection()
        cursor = conn.cursor()
        # ensure session exists
        cursor.execute("SELECT * FROM tbl_attendance_sessions WHERE session_id=%s", (session_id,))
        session = cursor.fetchone()
        if not session:
            cursor.close(); conn.close()
            return jsonify({"error":"Session not found"}), 404

        for rec in attendance_records:
            student_id = rec.get('student_id')
            status = rec.get('attendance_status') or rec.get('status') or 'A'
            cursor.execute("SELECT * FROM tbl_attendance_records WHERE session_id=%s AND student_id=%s", (session_id, student_id))
            existing = cursor.fetchone()
            if existing:
                old_status = existing.get('attendance_status')
                if old_status != status:
                    try:
                        cursor.execute("INSERT INTO tbl_attendance_edit_logs (attendance_id, student_id, course_id, edited_by, edit_reason, old_status, new_status, edited_at) VALUES (%s,%s,%s,%s,%s,%s,%s,NOW())", (existing['attendance_id'], student_id, session.get('course_id'), marked_by, data.get('edit_reason'), old_status, status))
                    except Exception:
                        pass
                cursor.execute(
                    """
                    UPDATE tbl_attendance_records
                    SET attendance_status = %s,
                        attendance_date = (SELECT session_date FROM tbl_attendance_sessions WHERE session_id = %s),
                        marked_by = %s,
                        marked_at = NOW()
                    WHERE attendance_id = %s
                    """,
                    (status, session_id, marked_by, existing['attendance_id'])
                )
            else:
                cursor.execute(
                    """
                    INSERT INTO tbl_attendance_records (session_id, student_id, attendance_status, attendance_date, marked_by)
                    VALUES (%s,%s,%s,(SELECT session_date FROM tbl_attendance_sessions WHERE session_id = %s),%s)
                    """,
                    (session_id, student_id, status, session_id, marked_by)
                )
                try:
                    last_id = cursor.lastrowid
                    cursor.execute("INSERT INTO tbl_attendance_edit_logs (attendance_id, student_id, course_id, edited_by, edit_reason, old_status, new_status, edited_at) VALUES (%s,%s,%s,%s,%s,%s,%s,NOW())", (last_id, student_id, session.get('course_id'), marked_by, data.get('edit_reason'), 'NULL', status))
                except Exception:
                    pass

        # update session summary
        try:
            cursor.execute("UPDATE tbl_attendance_sessions SET total_students_present = (SELECT COUNT(*) FROM tbl_attendance_records WHERE session_id=%s AND attendance_status='P') WHERE session_id=%s", (session_id, session_id))
        except Exception:
            pass

        # mark compensatory class as completed if linked
        try:
            cursor.execute("UPDATE tbl_compensatory_classes SET status='completed' WHERE session_id=%s", (session_id,))
        except Exception:
            pass

        conn.commit()
        cursor.close()
        conn.close()
        return jsonify({"message":"Attendance recorded"}), 200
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
    _initialize_runtime_schema()
    app.run(debug=True, host='127.0.0.1', port=5001)
