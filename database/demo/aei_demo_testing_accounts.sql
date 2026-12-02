-- =====================================================================================
-- AEI - DESIGNATED DEMO ACCOUNTS (aei_demo ONLY)
--   admin.testing    administrator (in addition to demo.admin, which is not changed)
--   student.testing  student, linked to the demo student DEMO-23-1201 (Kristine G. Galang, BSIT, 4th year)
-- The passwords are in database/demo/DEMO_ACCOUNTS.md. This file stores only their bcrypt hashes
-- (PHP password_hash, the same method the system uses for every account).
--
-- SAFETY
--   * Works ONLY when the selected database is aei_demo. On any other database (aei_db, the online/InfinityFree
--     database, ...) it changes nothing and says so. Never import it on a hosted server.
--   * Adds the two accounts only if those usernames do not exist yet (safe to import again).
--   * The one change to an existing row: students.user_id of DEMO-23-1201 is set, ONLY if that student has no
--     account yet. No other student, grade, activity or account is changed. Nothing is deleted.
-- HOW: phpMyAdmin > click aei_demo on the left > Import > choose this file > Go.
-- =====================================================================================
SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

SET @ok_db        := (DATABASE() = 'aei_demo');
SET @admin_role   := (SELECT role_id FROM roles WHERE role_key = 'admin');
SET @student_role := (SELECT role_id FROM roles WHERE role_key = 'student');
SET @free_student := (SELECT COUNT(*) FROM students WHERE student_number = 'DEMO-23-1201' AND user_id IS NULL);

SELECT CASE
  WHEN @ok_db IS NULL OR @ok_db = 0 THEN CONCAT('STOPPED: the selected database is ', IFNULL(DATABASE(), '(none)'), ', not aei_demo. Nothing was changed.')
  ELSE 'OK: aei_demo selected.' END AS message;

-- 1. admin.testing (administrator)
INSERT INTO users (role_id, username, password_hash, full_name, email, is_active, must_change_password, password_changed_at, created_at, updated_at)
SELECT @admin_role, 'admin.testing', '$2y$10$6s/wFN3dxqyQi2trSbjAtOTURaNccn/lwDrKMkg1eoSlpjQSmoJey', 'Admin Testing', NULL, 1, 0, NOW(), NOW(), NOW()
  FROM DUAL
 WHERE @ok_db = 1 AND @admin_role IS NOT NULL
   AND NOT EXISTS (SELECT 1 FROM users WHERE username = 'admin.testing');

-- 2. student.testing (student) - only while DEMO-23-1201 has no account
INSERT INTO users (role_id, username, password_hash, full_name, email, is_active, must_change_password, password_changed_at, created_at, updated_at)
SELECT @student_role, 'student.testing', '$2y$10$sfaIS2Rs0doMpWzZEcGRIee0GRd6gOrUD1j5iTzLOm166cvnrDtIO', 'Kristine G. Galang', NULL, 1, 0, NOW(), NOW(), NOW()
  FROM DUAL
 WHERE @ok_db = 1 AND @student_role IS NOT NULL AND @free_student = 1
   AND NOT EXISTS (SELECT 1 FROM users WHERE username = 'student.testing');

-- 3. link student.testing to DEMO-23-1201 (only if the student has no account and student.testing is not linked yet)
SET @st_user := (SELECT user_id FROM users WHERE username = 'student.testing' AND role_id = @student_role);
UPDATE students
   SET user_id = @st_user
 WHERE @ok_db = 1 AND @st_user IS NOT NULL
   AND student_number = 'DEMO-23-1201' AND user_id IS NULL
   AND @st_user NOT IN (SELECT user_id FROM (SELECT user_id FROM students WHERE user_id IS NOT NULL) AS linked);

-- Check: expect admin.testing (admin, not linked) and student.testing (student, DEMO-23-1201).
SELECT u.username, r.role_key, u.is_active, u.must_change_password, s.student_number
  FROM users u JOIN roles r ON r.role_id = u.role_id LEFT JOIN students s ON s.user_id = u.user_id
 WHERE u.username IN ('admin.testing', 'student.testing');
