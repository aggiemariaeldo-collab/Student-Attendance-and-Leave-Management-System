USE attendance_db;

-- Departments
INSERT INTO tbl_departments (department_name, department_code, contact_email, contact_phone, status) VALUES
  ('Computer Science', 'CSE', 'cse@college.edu', '+910000000001', 'active'),
  ('Business Administration', 'BBA', 'bba@college.edu', '+910000000002', 'active'),
  ('Electronics', 'ECE', 'ece@college.edu', '+910000000003', 'active');

-- Academic Years
INSERT INTO tbl_academic_years (year_name, start_date, end_date, status) VALUES
  ('2023-2024', '2023-06-01', '2024-05-31', 'active'),
  ('2024-2025', '2024-06-01', '2025-05-31', 'upcoming');

-- Semesters
INSERT INTO tbl_semesters (semester_number, semester_name, start_date, end_date) VALUES
  (1, 'Semester 1', '2023-06-01', '2023-10-31'),
  (2, 'Semester 2', '2023-11-01', '2024-03-31'),
  (3, 'Semester 3', '2024-06-01', '2024-10-31'),
  (4, 'Semester 4', '2024-11-01', '2025-03-31');

-- Programs
-- Assuming department_ids: 1 = CSE, 2 = BBA, 3 = ECE
INSERT INTO tbl_programs (department_id, program_name, program_code, degree_type, duration_years, total_semesters, description, status) VALUES
  (1, 'BCA', 'BCA2023', 'UG', 3.0, 6, 'Bachelor of Computer Applications', 'active'),
  (2, 'BBA', 'BBA2023', 'UG', 3.0, 6, 'Bachelor of Business Administration', 'active'),
  (1, 'MCA', 'MCA2023', 'PG', 2.0, 4, 'Master of Computer Applications', 'active');

-- Batches
INSERT INTO tbl_batches (batch_name, start_year, expected_end_year, total_students, current_semester, status, department_id, program_id) VALUES
  ('BCA 2023 - 2026', 2023, 2026, 120, 1, 'active', 1, 1),
  ('BBA 2023 - 2026', 2023, 2026, 95, 2, 'active', 2, 2),
  ('MCA 2023 - 2025', 2023, 2025, 60, 3, 'active', 1, 3);

-- Classes
INSERT INTO tbl_classes (class_name, batch_id, status) VALUES
  ('BCA 2023 - Section A', 1, 'active'),
  ('BBA 2023 - Section A', 2, 'active'),
  ('MCA 2023 - Section A', 3, 'active');

-- Batch ↔ Academic Year mapping
-- Assuming academic_year_id: 1 = 2023-2024, 2 = 2024-2025
INSERT INTO tbl_batches_academic (batch_id, academic_id, year) VALUES
  (1, 1, 'First Year'),
  (1, 2, 'Second Year'),
  (2, 1, 'First Year'),
  (3, 1, 'First Year');

-- Courses
-- Assuming semester_ids: 1,2,3,4 and program_ids: 1=BCA,2=BBA,3=MCA
INSERT INTO tbl_courses (
    program_id, semester_id, department_id,
    course_code, course_title, course_type,
    theory_hours, practical_hours, description, status
) VALUES
  (1, 1, 1, 'BCA101', 'Programming in C',      'Theory', 4, 2, 'Intro to programming',            'active'),
  (1, 1, 1, 'BCA102', 'Computer Fundamentals', 'Theory', 3, 0, 'Basics of computers',            'active'),
  (1, 2, 1, 'BCA201', 'Data Structures',       'Theory', 4, 2, 'Data structures and algorithms', 'active'),

  (2, 1, 2, 'BBA101', 'Principles of Management', 'Theory', 4, 0, 'Basics of management',       'active'),
  (2, 2, 2, 'BBA201', 'Marketing Management',     'Theory', 4, 0, 'Marketing concepts',         'active'),

  (3, 1, 1, 'MCA101', 'Advanced Programming',     'Theory', 4, 2, 'Advanced programming',       'active'),
  (3, 2, 1, 'MCA201', 'Database Systems',         'Theory', 4, 2, 'Relational databases & SQL', 'active');






