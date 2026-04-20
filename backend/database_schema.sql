-- Student Attendance and Leave Management System
-- Database Schema Creation Script
-- Based on Project Documentation

-- Create Database
CREATE DATABASE IF NOT EXISTS attendance_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE attendance_db;

-- Table 1: tbl_login
CREATE TABLE IF NOT EXISTS tbl_login (
    login_id INT(11) NOT NULL AUTO_INCREMENT,
    user_name VARCHAR(50) NOT NULL,
    user_type VARCHAR(20) NOT NULL COMMENT 'admin/faculty/student/coordinator/hod',
    user_id VARCHAR(20) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL COMMENT 'Password hash',
    status TINYINT(1) NOT NULL DEFAULT 1 COMMENT '1=active, 0=inactive',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (login_id),
    INDEX idx_user_id (user_id),
    INDEX idx_user_type (user_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seed default logins for admin, staff, and student
INSERT INTO tbl_login (user_name, user_type, user_id, password, status)
VALUES
    ('admin', 'admin', 'admin', '123456', 1),
    ('dhanya', 'student', 'dhanya', '123456', 1),
    ('aggie', 'staff', 'aggie', '123456', 1)
ON DUPLICATE KEY UPDATE
    user_name = VALUES(user_name),
    user_type = VALUES(user_type),
    password = VALUES(password),
    status = VALUES(status),
    updated_at = CURRENT_TIMESTAMP;

-- Table 2: tbl_academic_years
CREATE TABLE IF NOT EXISTS tbl_academic_years (
    academic_year_id INT NOT NULL AUTO_INCREMENT,
    year_name VARCHAR(20) NOT NULL UNIQUE,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    status ENUM('upcoming', 'active', 'completed') DEFAULT 'upcoming',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (academic_year_id),
    CHECK (end_date > start_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 3: tbl_batches
CREATE TABLE IF NOT EXISTS tbl_batches (
    batch_id INT NOT NULL AUTO_INCREMENT,
    batch_name VARCHAR(50) NOT NULL,
    start_year YEAR NOT NULL,
    expected_end_year YEAR,
    total_students INT DEFAULT 0,
    current_semester INT NULL,
    department_id INT NULL,
    program_id INT NULL,
    status ENUM('active', 'inactive', 'completed') DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (batch_id),
    FOREIGN KEY (department_id) REFERENCES tbl_departments(department_id) ON DELETE SET NULL,
    FOREIGN KEY (program_id) REFERENCES tbl_programs(program_id) ON DELETE SET NULL,
    CHECK (expected_end_year >= start_year OR expected_end_year IS NULL)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 3a: tbl_classes
CREATE TABLE IF NOT EXISTS tbl_classes (
    class_id INT NOT NULL AUTO_INCREMENT,
    class_name VARCHAR(50) NOT NULL,
    batch_id INT NOT NULL,
    status ENUM('active', 'inactive') DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (class_id),
    UNIQUE KEY uq_class_per_batch (batch_id, class_name),
    FOREIGN KEY (batch_id) REFERENCES tbl_batches(batch_id) ON DELETE CASCADE,
    INDEX idx_class_batch (batch_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 4: tbl_batches_academic
CREATE TABLE IF NOT EXISTS tbl_batches_academic (
    id INT NOT NULL AUTO_INCREMENT,
    batch_id INT NOT NULL,
    academic_id INT NOT NULL,
    year VARCHAR(50) NULL COMMENT 'year like first year',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    FOREIGN KEY (batch_id) REFERENCES tbl_batches(batch_id) ON DELETE CASCADE,
    FOREIGN KEY (academic_id) REFERENCES tbl_academic_years(academic_year_id) ON DELETE CASCADE,
    INDEX idx_batch_academic (batch_id, academic_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 5: tbl_departments
CREATE TABLE IF NOT EXISTS tbl_departments (
    department_id INT NOT NULL AUTO_INCREMENT,
    department_name VARCHAR(30) NOT NULL,
    department_code VARCHAR(10) NOT NULL UNIQUE,
    contact_email VARCHAR(30) NULL,
    contact_phone VARCHAR(15) NULL,
    status ENUM('active', 'inactive') DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (department_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 6: tbl_semesters
CREATE TABLE IF NOT EXISTS tbl_semesters (
    semester_id INT NOT NULL AUTO_INCREMENT,
    semester_number INT NOT NULL,
    semester_name VARCHAR(50) NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (semester_id),
    CHECK (semester_number > 0),
    CHECK (end_date > start_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE tbl_batches
    ADD CONSTRAINT fk_batches_current_semester
    FOREIGN KEY (current_semester) REFERENCES tbl_semesters(semester_id) ON DELETE SET NULL;

CREATE INDEX idx_batches_current_semester ON tbl_batches(current_semester);

-- Table 7: tbl_programs
CREATE TABLE IF NOT EXISTS tbl_programs (
    program_id INT NOT NULL AUTO_INCREMENT,
    department_id INT NOT NULL,
    program_name VARCHAR(30) NOT NULL,
    program_code VARCHAR(20) NOT NULL UNIQUE,
    degree_type ENUM('UG', 'PG', 'Diploma', 'Certificate') NOT NULL,
    duration_years DECIMAL(3,1) NOT NULL,
    total_semesters INT NOT NULL,
    description TEXT NULL,
    status ENUM('active', 'inactive', 'upcoming') DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (program_id),
    FOREIGN KEY (department_id) REFERENCES tbl_departments(department_id) ON DELETE RESTRICT,
    CHECK (duration_years > 0),
    CHECK (total_semesters > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 8: tbl_courses
CREATE TABLE IF NOT EXISTS tbl_courses (
    course_id INT NOT NULL AUTO_INCREMENT,
    program_id INT NOT NULL,
    semester_id INT NOT NULL,
    department_id INT NOT NULL,
    course_code VARCHAR(20) NOT NULL UNIQUE,
    course_title VARCHAR(100) NOT NULL,
    course_type ENUM('Theory', 'Practical', 'Lab', 'Project', 'Seminar', 'Elective') NOT NULL,
    theory_hours INT DEFAULT 0,
    practical_hours INT DEFAULT 0,
    total_hours INT GENERATED ALWAYS AS (theory_hours + practical_hours) STORED,
    description TEXT NULL,
    status ENUM('active', 'inactive') DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (course_id),
    FOREIGN KEY (program_id) REFERENCES tbl_programs(program_id) ON DELETE RESTRICT,
    FOREIGN KEY (semester_id) REFERENCES tbl_semesters(semester_id) ON DELETE RESTRICT,
    FOREIGN KEY (department_id) REFERENCES tbl_departments(department_id) ON DELETE RESTRICT,
    CHECK (theory_hours >= 0),
    CHECK (practical_hours >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 9: tbl_faculty
CREATE TABLE IF NOT EXISTS tbl_faculty (
    faculty_id INT NOT NULL AUTO_INCREMENT,
    department_id INT NOT NULL,
    employee_id VARCHAR(20) NOT NULL UNIQUE,
    first_name VARCHAR(50) NOT NULL,
    last_name VARCHAR(50) NOT NULL,
    email VARCHAR(30) NOT NULL UNIQUE,
    phone VARCHAR(15) NULL,
    designation ENUM('Professor', 'Associate Professor', 'Assistant Professor', 'Lecturer', 'HOD', 'Coordinator') NOT NULL,
    qualification VARCHAR(30) NULL,
    specialization VARCHAR(30) NULL,
    date_of_joining DATE NOT NULL,
    date_of_leaving DATE NULL,
    status ENUM('active', 'inactive', 'retired') DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (faculty_id),
    FOREIGN KEY (department_id) REFERENCES tbl_departments(department_id) ON DELETE RESTRICT,
    CHECK (date_of_leaving IS NULL OR date_of_leaving >= date_of_joining)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 10: tbl_students
CREATE TABLE IF NOT EXISTS tbl_students (
    student_id INT NOT NULL AUTO_INCREMENT,
    batch_id INT NOT NULL,
    class_id INT NULL,
    program_id INT NOT NULL,
    current_semester INT NOT NULL,
    enrollment_number VARCHAR(30) NOT NULL UNIQUE,
    first_name VARCHAR(50) NOT NULL,
    last_name VARCHAR(50) NOT NULL,
    email VARCHAR(30) NOT NULL UNIQUE,
    phone VARCHAR(15) NULL,
    date_of_birth DATE NULL,
    gender ENUM('Male', 'Female', 'Other') NULL,
    admission_date DATE NOT NULL,
    status ENUM('active', 'inactive', 'graduated', 'dropped') DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (student_id),
    FOREIGN KEY (batch_id) REFERENCES tbl_batches(batch_id) ON DELETE RESTRICT,
    FOREIGN KEY (class_id) REFERENCES tbl_classes(class_id) ON DELETE SET NULL,
    FOREIGN KEY (program_id) REFERENCES tbl_programs(program_id) ON DELETE RESTRICT,
    FOREIGN KEY (current_semester) REFERENCES tbl_semesters(semester_id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 11: tbl_faculty_course_allocation
CREATE TABLE IF NOT EXISTS tbl_faculty_course_allocation (
    allocation_id INT NOT NULL AUTO_INCREMENT,
    faculty_id INT NULL,
    course_id INT NULL,
    leave_type VARCHAR(50) NOT NULL,
    batch_id INT NOT NULL,
    allocation_date DATE NOT NULL,
    role ENUM('primary', 'secondary', 'co-teacher') DEFAULT 'primary',
    status ENUM('active', 'inactive') DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (allocation_id),
    FOREIGN KEY (faculty_id) REFERENCES tbl_faculty(faculty_id) ON DELETE RESTRICT,
    FOREIGN KEY (course_id) REFERENCES tbl_courses(course_id) ON DELETE RESTRICT,
    FOREIGN KEY (batch_id) REFERENCES tbl_batches(batch_id) ON DELETE RESTRICT,
    INDEX idx_faculty_course (faculty_id, course_id),
    INDEX idx_course_batch (course_id, batch_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 12: tbl_batch_coordinator_allocation
CREATE TABLE IF NOT EXISTS tbl_batch_coordinator_allocation (
    coordinator_allocation_id INT NOT NULL AUTO_INCREMENT,
    faculty_id INT NOT NULL,
    batch_id INT NOT NULL,
    class_id INT NULL,
    academic_year_id INT NOT NULL,
    program_id INT NOT NULL,
    status ENUM('active', 'inactive') DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (coordinator_allocation_id),
    FOREIGN KEY (faculty_id) REFERENCES tbl_faculty(faculty_id) ON DELETE RESTRICT,
    FOREIGN KEY (batch_id) REFERENCES tbl_batches(batch_id) ON DELETE RESTRICT,
    FOREIGN KEY (class_id) REFERENCES tbl_classes(class_id) ON DELETE SET NULL,
    FOREIGN KEY (academic_year_id) REFERENCES tbl_academic_years(academic_year_id) ON DELETE RESTRICT,
    FOREIGN KEY (program_id) REFERENCES tbl_programs(program_id) ON DELETE RESTRICT,
    INDEX idx_faculty_batch (faculty_id, batch_id),
    INDEX idx_batch_academic (batch_id, academic_year_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 13: tbl_timetable
CREATE TABLE IF NOT EXISTS tbl_timetable (
    timetable_id INT NOT NULL AUTO_INCREMENT,
    allocation_id INT NOT NULL,
    day_of_week ENUM('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday') NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    room_number VARCHAR(20) NULL,
    building VARCHAR(50) NULL,
    session_type ENUM('lecture', 'lab', 'tutorial', 'seminar', 'practical') DEFAULT 'lecture',
    period_name VARCHAR(100) NULL,
    batch_id INT NOT NULL,
    class_id INT NOT NULL,
    course_id INT NOT NULL,
    status ENUM('active', 'inactive', 'cancelled') DEFAULT 'active',
    cancellation_reason VARCHAR(500) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (timetable_id),
    FOREIGN KEY (allocation_id) REFERENCES tbl_faculty_course_allocation(allocation_id) ON DELETE CASCADE,
    FOREIGN KEY (batch_id) REFERENCES tbl_batches(batch_id) ON DELETE RESTRICT,
    FOREIGN KEY (class_id) REFERENCES tbl_classes(class_id) ON DELETE RESTRICT,
    FOREIGN KEY (course_id) REFERENCES tbl_courses(course_id) ON DELETE RESTRICT,
    CHECK (end_time > start_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Per-date cancellation: cancel a class for one date only (e.g. one Monday); other weeks unaffected
CREATE TABLE IF NOT EXISTS tbl_timetable_cancelled_dates (
    id INT NOT NULL AUTO_INCREMENT,
    timetable_id INT NOT NULL,
    cancelled_date DATE NOT NULL,
    cancellation_reason VARCHAR(500) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_timetable_date (timetable_id, cancelled_date),
    FOREIGN KEY (timetable_id) REFERENCES tbl_timetable(timetable_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 14: tbl_attendance_sessions
CREATE TABLE IF NOT EXISTS tbl_attendance_sessions (
    session_id INT NOT NULL AUTO_INCREMENT,
    timetable_id INT NOT NULL,
    course_id INT NOT NULL,
    faculty_id INT NOT NULL,
    batch_id INT NOT NULL,
    session_date DATE NOT NULL,
    session_start_time TIME NOT NULL,
    session_end_time TIME NOT NULL,
    session_type ENUM('lecture', 'lab', 'tutorial', 'seminar', 'practical', 'co-curricular') NOT NULL,
    duration_minutes INT GENERATED ALWAYS AS (TIMESTAMPDIFF(MINUTE, CONCAT(session_date, ' ', session_start_time), CONCAT(session_date, ' ', session_end_time))) STORED,
    total_students_present INT DEFAULT 0,
    attendance_marked_at TIMESTAMP NULL,
    status ENUM('scheduled', 'completed', 'cancelled') DEFAULT 'scheduled',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (session_id),
    FOREIGN KEY (timetable_id) REFERENCES tbl_timetable(timetable_id) ON DELETE RESTRICT,
    FOREIGN KEY (course_id) REFERENCES tbl_courses(course_id) ON DELETE RESTRICT,
    FOREIGN KEY (faculty_id) REFERENCES tbl_faculty(faculty_id) ON DELETE RESTRICT,
    FOREIGN KEY (batch_id) REFERENCES tbl_batches(batch_id) ON DELETE RESTRICT,
    CHECK (session_end_time > session_start_time),
    CHECK (total_students_present >= 0),
    INDEX idx_session_date (session_date),
    INDEX idx_course_batch (course_id, batch_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 15: tbl_attendance_records
CREATE TABLE IF NOT EXISTS tbl_attendance_records (
    attendance_id INT NOT NULL AUTO_INCREMENT,
    session_id INT NOT NULL,
    student_id INT NOT NULL,
    attendance_status ENUM('P', 'A', 'L') NOT NULL COMMENT 'P=Present, A=Absent, L=Late',
    marked_by INT NOT NULL,
    marked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    remarks VARCHAR(255) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (attendance_id),
    FOREIGN KEY (session_id) REFERENCES tbl_attendance_sessions(session_id) ON DELETE CASCADE,
    FOREIGN KEY (student_id) REFERENCES tbl_students(student_id) ON DELETE RESTRICT,
    FOREIGN KEY (marked_by) REFERENCES tbl_faculty(faculty_id) ON DELETE RESTRICT,
    UNIQUE KEY unique_session_student (session_id, student_id),
    INDEX idx_student_session (student_id, session_id),
    INDEX idx_session_status (session_id, attendance_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 16: tbl_leave_applications
CREATE TABLE IF NOT EXISTS tbl_leave_applications (
    leave_application_id INT NOT NULL AUTO_INCREMENT,
    student_id INT NOT NULL,
    batch_id INT NULL,
    program_id INT NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    total_days INT GENERATED ALWAYS AS (DATEDIFF(end_date, start_date) + 1) STORED,
    reason TEXT NOT NULL,
    supporting_document VARCHAR(255) NULL,
    application_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    status ENUM('pending', 'approved', 'rejected', 'cancelled') DEFAULT 'pending',
    approved_by INT NULL,
    approval_date TIMESTAMP NULL,
    approval_remarks TEXT NULL,
    leave_type VARCHAR(50) NOT NULL DEFAULT 'Leave',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (leave_application_id),
    FOREIGN KEY (student_id) REFERENCES tbl_students(student_id) ON DELETE RESTRICT,
    FOREIGN KEY (batch_id) REFERENCES tbl_batches(batch_id) ON DELETE SET NULL,
    FOREIGN KEY (program_id) REFERENCES tbl_programs(program_id) ON DELETE SET NULL,
    FOREIGN KEY (approved_by) REFERENCES tbl_faculty(faculty_id) ON DELETE SET NULL,
    CHECK (end_date >= start_date),
    INDEX idx_student_status (student_id, status),
    INDEX idx_course_status (course_id, status),
    INDEX idx_batch_status (batch_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table 17: tbl_notifications
CREATE TABLE IF NOT EXISTS tbl_notifications (
    notification_id INT NOT NULL AUTO_INCREMENT,
    recipient_type ENUM('admin', 'faculty', 'student', 'coordinator', 'hod', 'all') NOT NULL,
    recipient_id INT NOT NULL,
    subject VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    notification_type ENUM('attendance', 'leave', 'shortage', 'system', 'announcement', 'warning') NOT NULL,
    sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    read_at TIMESTAMP NULL,
    is_read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (notification_id),
    INDEX idx_recipient (recipient_type, recipient_id),
    INDEX idx_read_status (is_read, sent_at),
    INDEX idx_notification_type (notification_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Create indexes for better performance
CREATE INDEX idx_login_user_type_status ON tbl_login(user_type, status);
CREATE INDEX idx_academic_year_status ON tbl_academic_years(status);
CREATE INDEX idx_batch_status ON tbl_batches(status);
CREATE INDEX idx_faculty_department_status ON tbl_faculty(department_id, status);
CREATE INDEX idx_student_batch_program ON tbl_students(batch_id, program_id, status);
CREATE INDEX idx_attendance_session_date ON tbl_attendance_sessions(session_date, status);

-- Table: tbl_attendance_unlock_requests (10-day auto-lock: staff request unlock for old attendance)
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE INDEX idx_leave_status_date ON tbl_leave_applications(status, application_date);





