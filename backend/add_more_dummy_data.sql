USE attendance_db;

-- ============================================
-- ADD MORE FACULTY MEMBERS
-- ============================================
-- Assuming department_ids: 1 = CSE, 2 = BBA, 3 = ECE

INSERT INTO tbl_faculty (
    department_id, employee_id, first_name, last_name, email, phone,
    designation, qualification, specialization, date_of_joining, status
) VALUES
-- Computer Science Department - Additional Faculty
(1, 'FAC013', 'Neha', 'Verma', 'neha.verma@college.edu', '+919876543222', 'Assistant Professor', 'M.Tech. Computer Science', 'Machine Learning', '2022-02-15', 'active'),
(1, 'FAC014', 'Ravi', 'Kumar', 'ravi.kumar@college.edu', '+919876543223', 'Lecturer', 'M.Sc. Computer Science', 'Python Programming', '2023-01-10', 'active'),
(1, 'FAC015', 'Anjali', 'Nair', 'anjali.nair@college.edu', '+919876543224', 'Associate Professor', 'Ph.D. Computer Science', 'Cloud Computing', '2020-03-20', 'active'),

-- Business Administration Department - Additional Faculty
(2, 'FAC016', 'Suresh', 'Iyer', 'suresh.iyer@college.edu', '+919876543225', 'Assistant Professor', 'MBA', 'Operations Management', '2021-08-01', 'active'),
(2, 'FAC017', 'Meera', 'Krishnan', 'meera.krishnan@college.edu', '+919876543226', 'Lecturer', 'M.Com', 'Business Economics', '2023-02-15', 'active'),

-- Electronics Department - Additional Faculty
(3, 'FAC018', 'Arjun', 'Menon', 'arjun.menon@college.edu', '+919876543227', 'Assistant Professor', 'M.Tech. Electronics', 'Embedded Systems', '2022-05-10', 'active'),
(3, 'FAC019', 'Divya', 'Pillai', 'divya.pillai@college.edu', '+919876543228', 'Lecturer', 'M.Sc. Electronics', 'Circuit Design', '2023-03-01', 'active');

-- ============================================
-- ADD MORE STUDENTS
-- ============================================
-- Assuming batch_ids: 1 = BCA 2023-2026, 2 = BBA 2023-2026, 3 = MCA 2023-2025
-- Assuming program_ids: 1 = BCA, 2 = BBA, 3 = MCA
-- Assuming semester_ids: 1, 2, 3, 4

-- More BCA Students (Batch 1, Program 1) - Semester 1
INSERT INTO tbl_students (
    batch_id, program_id, current_semester, enrollment_number, first_name, last_name,
    email, phone, date_of_birth, gender, admission_date, status
) VALUES
(1, 1, 1, 'BCA2023011', 'Alex', 'Thompson', 'alex.thompson@student.edu', '+919876540011', '2005-01-10', 'Male', '2023-06-01', 'active'),
(1, 1, 1, 'BCA2023012', 'Sophia', 'Martinez', 'sophia.martinez@student.edu', '+919876540012', '2005-02-15', 'Female', '2023-06-01', 'active'),
(1, 1, 1, 'BCA2023013', 'Ryan', 'Lee', 'ryan.lee@student.edu', '+919876540013', '2005-04-20', 'Male', '2023-06-01', 'active'),
(1, 1, 1, 'BCA2023014', 'Emma', 'Chen', 'emma.chen@student.edu', '+919876540014', '2005-06-25', 'Female', '2023-06-01', 'active'),
(1, 1, 1, 'BCA2023015', 'Noah', 'Kim', 'noah.kim@student.edu', '+919876540015', '2005-08-30', 'Male', '2023-06-01', 'active'),

-- More BCA Students - Semester 2
(1, 1, 2, 'BCA2023016', 'Olivia', 'Rodriguez', 'olivia.rodriguez@student.edu', '+919876540016', '2004-03-12', 'Female', '2023-06-01', 'active'),
(1, 1, 2, 'BCA2023017', 'Lucas', 'Wang', 'lucas.wang@student.edu', '+919876540017', '2004-05-18', 'Male', '2023-06-01', 'active'),
(1, 1, 2, 'BCA2023018', 'Ava', 'Singh', 'ava.singh@student.edu', '+919876540018', '2004-07-22', 'Female', '2023-06-01', 'active'),
(1, 1, 2, 'BCA2023019', 'Mason', 'Patel', 'mason.patel@student.edu', '+919876540019', '2004-09-28', 'Male', '2023-06-01', 'active'),
(1, 1, 2, 'BCA2023020', 'Isabella', 'Kumar', 'isabella.kumar@student.edu', '+919876540020', '2004-11-05', 'Female', '2023-06-01', 'active'),

-- More BCA Students - Semester 3
(1, 1, 3, 'BCA2023021', 'Ethan', 'Sharma', 'ethan.sharma@student.edu', '+919876540021', '2003-01-15', 'Male', '2023-06-01', 'active'),
(1, 1, 3, 'BCA2023022', 'Mia', 'Reddy', 'mia.reddy@student.edu', '+919876540022', '2003-03-20', 'Female', '2023-06-01', 'active'),
(1, 1, 3, 'BCA2023023', 'Aiden', 'Nair', 'aiden.nair@student.edu', '+919876540023', '2003-05-25', 'Male', '2023-06-01', 'active'),
(1, 1, 3, 'BCA2023024', 'Charlotte', 'Menon', 'charlotte.menon@student.edu', '+919876540024', '2003-07-30', 'Female', '2023-06-01', 'active'),

-- More BBA Students (Batch 2, Program 2) - Semester 1
(2, 2, 1, 'BBA2023009', 'Benjamin', 'Foster', 'benjamin.foster@student.edu', '+919876540109', '2005-02-10', 'Male', '2023-06-01', 'active'),
(2, 2, 1, 'BBA2023010', 'Harper', 'Butler', 'harper.butler@student.edu', '+919876540110', '2005-04-15', 'Female', '2023-06-01', 'active'),
(2, 2, 1, 'BBA2023011', 'Henry', 'Simmons', 'henry.simmons@student.edu', '+919876540111', '2005-06-20', 'Male', '2023-06-01', 'active'),
(2, 2, 1, 'BBA2023012', 'Amelia', 'Foster', 'amelia.foster@student.edu', '+919876540112', '2005-08-25', 'Female', '2023-06-01', 'active'),
(2, 2, 1, 'BBA2023013', 'Liam', 'Parker', 'liam.parker@student.edu', '+919876540113', '2005-10-30', 'Male', '2023-06-01', 'active'),

-- More BBA Students - Semester 2
(2, 2, 2, 'BBA2023009', 'Evelyn', 'Turner', 'evelyn.turner@student.edu', '+919876540109', '2004-01-12', 'Female', '2023-06-01', 'active'),
(2, 2, 2, 'BBA2023010', 'Alexander', 'Phillips', 'alexander.phillips@student.edu', '+919876540110', '2004-03-18', 'Male', '2023-06-01', 'active'),
(2, 2, 2, 'BBA2023011', 'Abigail', 'Campbell', 'abigail.campbell@student.edu', '+919876540111', '2004-05-22', 'Female', '2023-06-01', 'active'),
(2, 2, 2, 'BBA2023012', 'Sebastian', 'Mitchell', 'sebastian.mitchell@student.edu', '+919876540112', '2004-07-28', 'Male', '2023-06-01', 'active'),

-- More MCA Students (Batch 3, Program 3) - Semester 1
(3, 3, 1, 'MCA2023007', 'Grace', 'Roberts', 'grace.roberts@student.edu', '+919876540207', '2002-01-15', 'Female', '2023-06-01', 'active'),
(3, 3, 1, 'MCA2023008', 'Logan', 'Carter', 'logan.carter@student.edu', '+919876540208', '2002-03-20', 'Male', '2023-06-01', 'active'),
(3, 3, 1, 'MCA2023009', 'Chloe', 'Evans', 'chloe.evans@student.edu', '+919876540209', '2002-05-25', 'Female', '2023-06-01', 'active'),
(3, 3, 1, 'MCA2023010', 'Jackson', 'Morris', 'jackson.morris@student.edu', '+919876540210', '2002-07-30', 'Male', '2023-06-01', 'active'),

-- More MCA Students - Semester 2
(3, 3, 2, 'MCA2023007', 'Zoe', 'Rogers', 'zoe.rogers@student.edu', '+919876540207', '2001-02-10', 'Female', '2023-06-01', 'active'),
(3, 3, 2, 'MCA2023008', 'Carter', 'Reed', 'carter.reed@student.edu', '+919876540208', '2001-04-15', 'Male', '2023-06-01', 'active'),
(3, 3, 2, 'MCA2023009', 'Lily', 'Cook', 'lily.cook@student.edu', '+919876540209', '2001-06-20', 'Female', '2023-06-01', 'active'),
(3, 3, 2, 'MCA2023010', 'Wyatt', 'Bailey', 'wyatt.bailey@student.edu', '+919876540210', '2001-08-25', 'Male', '2023-06-01', 'active');

-- ============================================
-- ADD MORE FACULTY-COURSE ALLOCATIONS
-- ============================================
-- Link additional faculty to courses and batches
-- Assuming course_ids from dummy_data.sql:
-- BCA101 (course_id 1), BCA102 (course_id 2), BCA201 (course_id 3)
-- BBA101 (course_id 4), BBA201 (course_id 5)
-- MCA101 (course_id 6), MCA201 (course_id 7)

INSERT INTO tbl_faculty_course_allocation (
    faculty_id, course_id, batch_id, allocation_date, role, status
) VALUES
-- Additional BCA Course Allocations
(13, 1, 1, '2024-01-01', 'co-teacher', 'active'),  -- Neha Verma co-teaches Programming in C
(14, 2, 1, '2024-01-01', 'co-teacher', 'active'),  -- Ravi Kumar co-teaches Computer Fundamentals
(15, 3, 1, '2024-01-01', 'co-teacher', 'active'),  -- Anjali Nair co-teaches Data Structures

-- Additional BBA Course Allocations
(16, 4, 2, '2024-01-01', 'co-teacher', 'active'),  -- Suresh Iyer co-teaches Principles of Management
(17, 5, 2, '2024-01-01', 'co-teacher', 'active'),  -- Meera Krishnan co-teaches Marketing Management

-- Additional MCA Course Allocations
(18, 6, 3, '2024-01-01', 'co-teacher', 'active'),  -- Arjun Menon co-teaches Advanced Programming
(19, 7, 3, '2024-01-01', 'co-teacher', 'active');  -- Divya Pillai co-teaches Database Systems





