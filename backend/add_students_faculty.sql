USE attendance_db;

-- ============================================
-- INSERT FACULTY MEMBERS
-- ============================================
-- Assuming department_ids: 1 = CSE, 2 = BBA, 3 = ECE

INSERT INTO tbl_faculty (
    department_id, employee_id, first_name, last_name, email, phone,
    designation, qualification, specialization, date_of_joining, status
) VALUES
-- Computer Science Department Faculty
(1, 'FAC001', 'Rajesh', 'Kumar', 'rajesh.kumar@college.edu', '+919876543210', 'Professor', 'Ph.D. Computer Science', 'Data Structures', '2020-01-15', 'active'),
(1, 'FAC002', 'Priya', 'Sharma', 'priya.sharma@college.edu', '+919876543211', 'Associate Professor', 'M.Tech. Computer Science', 'Database Systems', '2021-06-01', 'active'),
(1, 'FAC003', 'Amit', 'Patel', 'amit.patel@college.edu', '+919876543212', 'Assistant Professor', 'M.Tech. Software Engineering', 'Web Development', '2022-01-10', 'active'),
(1, 'FAC004', 'Sneha', 'Reddy', 'sneha.reddy@college.edu', '+919876543213', 'Lecturer', 'M.Sc. Computer Science', 'Programming', '2022-07-01', 'active'),
(1, 'FAC005', 'Vikram', 'Singh', 'vikram.singh@college.edu', '+919876543214', 'HOD', 'Ph.D. Computer Science', 'Artificial Intelligence', '2018-01-01', 'active'),

-- Business Administration Department Faculty
(2, 'FAC006', 'Anita', 'Desai', 'anita.desai@college.edu', '+919876543215', 'Professor', 'Ph.D. Management', 'Business Strategy', '2019-03-01', 'active'),
(2, 'FAC007', 'Rahul', 'Mehta', 'rahul.mehta@college.edu', '+919876543216', 'Associate Professor', 'MBA', 'Marketing', '2020-08-15', 'active'),
(2, 'FAC008', 'Kavita', 'Joshi', 'kavita.joshi@college.edu', '+919876543217', 'Assistant Professor', 'MBA Finance', 'Financial Management', '2021-01-20', 'active'),
(2, 'FAC009', 'Manish', 'Gupta', 'manish.gupta@college.edu', '+919876543218', 'Lecturer', 'M.Com', 'Accounting', '2022-06-01', 'active'),

-- Electronics Department Faculty
(3, 'FAC010', 'Deepak', 'Verma', 'deepak.verma@college.edu', '+919876543219', 'Professor', 'Ph.D. Electronics', 'Digital Electronics', '2018-06-01', 'active'),
(3, 'FAC011', 'Sunita', 'Yadav', 'sunita.yadav@college.edu', '+919876543220', 'Associate Professor', 'M.Tech. Electronics', 'Microprocessors', '2020-01-10', 'active'),
(3, 'FAC012', 'Rohit', 'Malhotra', 'rohit.malhotra@college.edu', '+919876543221', 'Assistant Professor', 'M.Tech. VLSI', 'VLSI Design', '2021-07-01', 'active');

-- ============================================
-- INSERT STUDENTS
-- ============================================
-- Assuming batch_ids: 1 = BCA 2023-2026, 2 = BBA 2023-2026, 3 = MCA 2023-2025
-- Assuming program_ids: 1 = BCA, 2 = BBA, 3 = MCA
-- Assuming semester_ids: 1, 2, 3, 4

-- BCA Students (Batch 1, Program 1)
INSERT INTO tbl_students (
    batch_id, program_id, current_semester, enrollment_number, first_name, last_name,
    email, phone, date_of_birth, gender, admission_date, status
) VALUES
(1, 1, 1, 'BCA2023001', 'John', 'Smith', 'john.smith@student.edu', '+919876540001', '2005-03-15', 'Male', '2023-06-01', 'active'),
(1, 1, 1, 'BCA2023002', 'Emily', 'Johnson', 'emily.johnson@student.edu', '+919876540002', '2005-05-20', 'Female', '2023-06-01', 'active'),
(1, 1, 1, 'BCA2023003', 'Samuel', 'Davis', 'samuel.davis@student.edu', '+919876540003', '2005-07-10', 'Male', '2023-06-01', 'active'),
(1, 1, 1, 'BCA2023004', 'Sarah', 'Wilson', 'sarah.wilson@student.edu', '+919876540004', '2005-09-25', 'Female', '2023-06-01', 'active'),
(1, 1, 1, 'BCA2023005', 'James', 'Brown', 'james.brown@student.edu', '+919876540005', '2005-11-12', 'Male', '2023-06-01', 'active'),
(1, 1, 1, 'BCA2023006', 'Lisa', 'Miller', 'lisa.miller@student.edu', '+919876540006', '2005-12-30', 'Female', '2023-06-01', 'active'),
(1, 1, 2, 'BCA2023007', 'Michael', 'Anderson', 'michael.anderson@student.edu', '+919876540007', '2004-02-14', 'Male', '2023-06-01', 'active'),
(1, 1, 2, 'BCA2023008', 'Jessica', 'Taylor', 'jessica.taylor@student.edu', '+919876540008', '2004-04-18', 'Female', '2023-06-01', 'active'),
(1, 1, 2, 'BCA2023009', 'David', 'Martinez', 'david.martinez@student.edu', '+919876540009', '2004-06-22', 'Male', '2023-06-01', 'active'),
(1, 1, 2, 'BCA2023010', 'Ashley', 'Garcia', 'ashley.garcia@student.edu', '+919876540010', '2004-08-05', 'Female', '2023-06-01', 'active'),

-- BBA Students (Batch 2, Program 2)
(2, 2, 1, 'BBA2023001', 'Robert', 'Williams', 'robert.williams@student.edu', '+919876540101', '2005-01-20', 'Male', '2023-06-01', 'active'),
(2, 2, 1, 'BBA2023002', 'Jennifer', 'Jones', 'jennifer.jones@student.edu', '+919876540102', '2005-03-08', 'Female', '2023-06-01', 'active'),
(2, 2, 1, 'BBA2023003', 'William', 'Moore', 'william.moore@student.edu', '+919876540103', '2005-05-15', 'Male', '2023-06-01', 'active'),
(2, 2, 1, 'BBA2023004', 'Amanda', 'Jackson', 'amanda.jackson@student.edu', '+919876540104', '2005-07-22', 'Female', '2023-06-01', 'active'),
(2, 2, 1, 'BBA2023005', 'Christopher', 'White', 'christopher.white@student.edu', '+919876540105', '2005-09-30', 'Male', '2023-06-01', 'active'),
(2, 2, 2, 'BBA2023006', 'Melissa', 'Harris', 'melissa.harris@student.edu', '+919876540106', '2004-11-11', 'Female', '2023-06-01', 'active'),
(2, 2, 2, 'BBA2023007', 'Daniel', 'Clark', 'daniel.clark@student.edu', '+919876540107', '2004-12-25', 'Male', '2023-06-01', 'active'),
(2, 2, 2, 'BBA2023008', 'Nicole', 'Lewis', 'nicole.lewis@student.edu', '+919876540108', '2004-02-14', 'Female', '2023-06-01', 'active'),

-- MCA Students (Batch 3, Program 3)
(3, 3, 1, 'MCA2023001', 'Matthew', 'Walker', 'matthew.walker@student.edu', '+919876540201', '2002-04-10', 'Male', '2023-06-01', 'active'),
(3, 3, 1, 'MCA2023002', 'Stephanie', 'Hall', 'stephanie.hall@student.edu', '+919876540202', '2002-06-18', 'Female', '2023-06-01', 'active'),
(3, 3, 1, 'MCA2023003', 'Andrew', 'Allen', 'andrew.allen@student.edu', '+919876540203', '2002-08-26', 'Male', '2023-06-01', 'active'),
(3, 3, 1, 'MCA2023004', 'Michelle', 'Young', 'michelle.young@student.edu', '+919876540204', '2002-10-03', 'Female', '2023-06-01', 'active'),
(3, 3, 2, 'MCA2023005', 'Kevin', 'King', 'kevin.king@student.edu', '+919876540205', '2001-12-12', 'Male', '2023-06-01', 'active'),
(3, 3, 2, 'MCA2023006', 'Rachel', 'Wright', 'rachel.wright@student.edu', '+919876540206', '2001-01-20', 'Female', '2023-06-01', 'active');

-- ============================================
-- INSERT FACULTY-COURSE ALLOCATIONS
-- ============================================
-- Link faculty to courses and batches
-- Assuming course_ids from dummy_data.sql:
-- BCA101 (course_id 1), BCA102 (course_id 2), BCA201 (course_id 3)
-- BBA101 (course_id 4), BBA201 (course_id 5)
-- MCA101 (course_id 6), MCA201 (course_id 7)

INSERT INTO tbl_faculty_course_allocation (
    faculty_id, course_id, batch_id, allocation_date, role, status
) VALUES
-- BCA Courses
(4, 1, 1, '2024-01-01', 'primary', 'active'),  -- Sneha Reddy teaches Programming in C to BCA Batch 1
(3, 1, 1, '2024-01-01', 'co-teacher', 'active'), -- Amit Patel co-teaches Programming in C
(2, 2, 1, '2024-01-01', 'primary', 'active'),  -- Priya Sharma teaches Computer Fundamentals to BCA Batch 1
(1, 3, 1, '2024-01-01', 'primary', 'active'),  -- Rajesh Kumar teaches Data Structures to BCA Batch 1

-- BBA Courses
(7, 4, 2, '2024-01-01', 'primary', 'active'),  -- Rahul Mehta teaches Principles of Management to BBA Batch 2
(6, 4, 2, '2024-01-01', 'co-teacher', 'active'), -- Anita Desai co-teaches Principles of Management
(8, 5, 2, '2024-01-01', 'primary', 'active'),  -- Kavita Joshi teaches Marketing Management to BBA Batch 2

-- MCA Courses
(3, 6, 3, '2024-01-01', 'primary', 'active'),  -- Amit Patel teaches Advanced Programming to MCA Batch 3
(2, 7, 3, '2024-01-01', 'primary', 'active');  -- Priya Sharma teaches Database Systems to MCA Batch 3





