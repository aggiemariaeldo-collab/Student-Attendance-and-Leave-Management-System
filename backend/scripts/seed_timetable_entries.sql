-- Seed timetable entries and allocations for existing courses and batches
-- This script will:
-- 1) Create faculty_course_allocation rows for courses/batches missing allocation (assigns any faculty from same dept if present)
-- 2) Create timetable entries for Monday-Friday for these allocations if missing
-- Run in MySQL client: mysql -u root -p attendance_db < seed_timetable_entries.sql

-- 1) Create allocations when missing (assign any faculty from same department)
INSERT INTO tbl_faculty_course_allocation (faculty_id, course_id, batch_id, allocation_date, role, status)
SELECT
  (SELECT faculty_id FROM tbl_faculty f WHERE f.department_id = c.department_id LIMIT 1) AS faculty_id,
  c.course_id,
  c.batch_id,
  CURDATE(),
  'primary',
  'active'
FROM tbl_courses c
LEFT JOIN tbl_faculty_course_allocation fca ON fca.course_id = c.course_id AND fca.batch_id = c.batch_id
WHERE fca.allocation_id IS NULL;

-- 2) Insert timetable entries for Monday-Friday for allocations without timetable entries
-- Define five time slots and period names
-- Monday
INSERT INTO tbl_timetable (allocation_id, day_of_week, start_time, end_time, room_number, building, session_type, status, batch_id, class_id, course_id, period_name)
SELECT fca.allocation_id, 'Monday', '09:00:00', '09:50:00', '101', 'Main', 'lecture', 'active', fca.batch_id,
  (SELECT class_id FROM tbl_classes cl WHERE cl.batch_id = fca.batch_id LIMIT 1),
  fca.course_id, 'P1'
FROM tbl_faculty_course_allocation fca
LEFT JOIN tbl_timetable tt ON tt.allocation_id = fca.allocation_id AND tt.day_of_week='Monday' AND tt.start_time='09:00:00'
WHERE tt.timetable_id IS NULL;

-- Tuesday
INSERT INTO tbl_timetable (allocation_id, day_of_week, start_time, end_time, room_number, building, session_type, status, batch_id, class_id, course_id, period_name)
SELECT fca.allocation_id, 'Tuesday', '10:00:00', '10:50:00', '102', 'Main', 'lecture', 'active', fca.batch_id,
  (SELECT class_id FROM tbl_classes cl WHERE cl.batch_id = fca.batch_id LIMIT 1),
  fca.course_id, 'P2'
FROM tbl_faculty_course_allocation fca
LEFT JOIN tbl_timetable tt ON tt.allocation_id = fca.allocation_id AND tt.day_of_week='Tuesday' AND tt.start_time='10:00:00'
WHERE tt.timetable_id IS NULL;

-- Wednesday
INSERT INTO tbl_timetable (allocation_id, day_of_week, start_time, end_time, room_number, building, session_type, status, batch_id, class_id, course_id, period_name)
SELECT fca.allocation_id, 'Wednesday', '11:00:00', '11:50:00', '103', 'Main', 'lecture', 'active', fca.batch_id,
  (SELECT class_id FROM tbl_classes cl WHERE cl.batch_id = fca.batch_id LIMIT 1),
  fca.course_id, 'P3'
FROM tbl_faculty_course_allocation fca
LEFT JOIN tbl_timetable tt ON tt.allocation_id = fca.allocation_id AND tt.day_of_week='Wednesday' AND tt.start_time='11:00:00'
WHERE tt.timetable_id IS NULL;

-- Thursday
INSERT INTO tbl_timetable (allocation_id, day_of_week, start_time, end_time, room_number, building, session_type, status, batch_id, class_id, course_id, period_name)
SELECT fca.allocation_id, 'Thursday', '12:00:00', '12:50:00', '201', 'Science', 'lecture', 'active', fca.batch_id,
  (SELECT class_id FROM tbl_classes cl WHERE cl.batch_id = fca.batch_id LIMIT 1),
  fca.course_id, 'P4'
FROM tbl_faculty_course_allocation fca
LEFT JOIN tbl_timetable tt ON tt.allocation_id = fca.allocation_id AND tt.day_of_week='Thursday' AND tt.start_time='12:00:00'
WHERE tt.timetable_id IS NULL;

-- Friday
INSERT INTO tbl_timetable (allocation_id, day_of_week, start_time, end_time, room_number, building, session_type, status, batch_id, class_id, course_id, period_name)
SELECT fca.allocation_id, 'Friday', '14:00:00', '14:50:00', '202', 'Science', 'lecture', 'active', fca.batch_id,
  (SELECT class_id FROM tbl_classes cl WHERE cl.batch_id = fca.batch_id LIMIT 1),
  fca.course_id, 'P5'
FROM tbl_faculty_course_allocation fca
LEFT JOIN tbl_timetable tt ON tt.allocation_id = fca.allocation_id AND tt.day_of_week='Friday' AND tt.start_time='14:00:00'
WHERE tt.timetable_id IS NULL;

-- Done
SELECT 'Seed complete' AS status;


