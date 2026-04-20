-- SQL seed: insert a sample attendance session and attendance records
-- Run this with: mysql -u root -p attendance_db < backend/scripts/seed_attendance.sql
-- Adjust database name, user/password as needed.

SET @today = CURDATE();

-- pick sample ids (falls back to NULL if not found)
SET @course_id = (SELECT course_id FROM tbl_courses LIMIT 1);
SET @faculty_id = (SELECT faculty_id FROM tbl_faculty LIMIT 1);
SET @batch_id = (SELECT batch_id FROM tbl_batches LIMIT 1);
SET @class_id = (SELECT class_id FROM tbl_classes LIMIT 1);
SET @allocation_id = (SELECT allocation_id FROM tbl_faculty_course_allocation LIMIT 1);

-- If any of the required base values are NULL, the inserts below may fail; ensure base data exists first.

-- Insert one attendance session (timetable_id = 0 indicates compensatory-like)
INSERT INTO tbl_attendance_sessions
  (timetable_id, allocation_id, course_id, faculty_id, batch_id, class_id, session_date, session_start_time, session_end_time, session_type, status, created_at)
VALUES
  (0, @allocation_id, @course_id, @faculty_id, @batch_id, @class_id, @today, '09:00:00', '09:45:00', 'lecture', 'completed', NOW());

-- Capture the session id of the row we just inserted
SET @session_id = LAST_INSERT_ID();

-- Insert attendance records for up to 30 students from the selected batch.
-- Attendance status randomized: ~80% P, ~5% L, ~15% A
INSERT INTO tbl_attendance_records (session_id, student_id, attendance_status, marked_by, marked_at, created_at)
SELECT
  @session_id AS session_id,
  s.student_id AS student_id,
  CASE
    WHEN RAND() < 0.80 THEN 'P'
    WHEN RAND() < 0.95 THEN 'L'
    ELSE 'A'
  END AS attendance_status,
  @faculty_id AS marked_by,
  NOW() AS marked_at,
  NOW() AS created_at
FROM tbl_students s
WHERE s.batch_id = @batch_id
LIMIT 30;

-- Update session present count based on inserted records
UPDATE tbl_attendance_sessions
SET total_students_present = (
    SELECT COUNT(*) FROM tbl_attendance_records WHERE session_id = @session_id AND attendance_status = 'P'
), attendance_marked_at = NOW()
WHERE session_id = @session_id;

SELECT CONCAT('Inserted session_id=', @session_id) AS info;


