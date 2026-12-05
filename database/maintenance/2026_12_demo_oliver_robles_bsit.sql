-- =====================================================================================
-- AEI - DEMO DATA CORRECTION: demo student Oliver A. Robles (DEMO-23-1101) -> BSIT
-- Works on PostgreSQL (Supabase SQL Editor) and MySQL/MariaDB (phpMyAdmin > SQL).
--
-- STATUS: PROPOSED. NOT applied to any online database. Run it only after the project owner approves.
--
-- WHAT IT CHANGES
--   One field of one row: students.program 'BACOM' -> 'BSIT' for the demo student DEMO-23-1101 (student_id 5001).
--   * No new student and no new account: the same row is updated (no duplicate).
--   * The sign-in account (users row, username DEMO-23-1101) and its password are NOT touched.
--   * Subject records, grades, activities and the GWA are NOT changed, added or deleted.
--   * Safe to run twice: the second run matches no row (program is already BSIT).
--
-- IMPORTANT - WHAT IT DOES NOT FIX (read before running)
--   His 33 recorded subjects are BA Communication curriculum subjects (COMM101-COMM198, COMSH01-COMSH03) plus
--   General Education / PE subjects, and his 6 activities are communication-themed (Communication Arts Society,
--   Campus Broadcasting Guild, ...). After this update he is listed as BSIT but his records stay those of a BA
--   Communication student. Replacing them with BSIT subjects would mean inventing grades, which this file does not do.
--   GWA, Major/Minor classification, trends and honors results do not change (they do not depend on the program):
--   Major/Minor is decided by subject code only (js/data.js, classifySubject).
--   What changes on screen: his program (profile, dashboards, filters, Program summary: BACOM -1, BSIT +1, and the
--   program column of reports).
--
-- HOW TO RUN (Supabase): back up first (Dashboard > Database > Backups), then SQL Editor > paste > Run.
-- The last query must show one row with program = BSIT.
-- TO UNDO: UPDATE students SET program = 'BACOM' WHERE student_number = 'DEMO-23-1101' AND student_id = 5001;
-- =====================================================================================

-- Before: what will be updated (expect one row, program BACOM)
SELECT student_id, student_number, last_name, first_name, program, year_level, section
  FROM students
 WHERE student_number = 'DEMO-23-1101';

UPDATE students
   SET program = 'BSIT', updated_at = CURRENT_TIMESTAMP
 WHERE student_number = 'DEMO-23-1101'
   AND student_id = 5001
   AND last_name = 'Robles' AND first_name = 'Oliver'
   AND program = 'BACOM';

-- After: one row, program BSIT; his subject records are unchanged (count stays the same as before)
SELECT s.student_id, s.student_number, s.program,
       (SELECT COUNT(*) FROM subject_records r WHERE r.student_id = s.student_id) AS subject_records
  FROM students s
 WHERE s.student_number = 'DEMO-23-1101';
