-- =====================================================================================
-- AEI - DEMO DATA CORRECTION: make demo student Oliver A. Robles (DEMO-23-1101) a complete BSIT student
-- Works on PostgreSQL (Supabase SQL Editor). Also runs on MySQL/MariaDB (phpMyAdmin > SQL), see the MySQL note.
--
-- STATUS: PROPOSED. NOT applied to any online database. Run it only after the project owner approves.
--         (A fresh demo installation, database/demo/aei_demo_install.sql, already contains this result.)
--
-- WHAT IT DOES (only demo student DEMO-23-1101; fictional demonstration data)
--   1. Saves a copy of his current subject records and activities in two backup tables (for undo).
--   2. Replaces his 33 BA Communication subject records with the 39 subjects of the BSIT curriculum layout used by
--      the other 4th-year BSIT demo students (same codes, titles, units and semesters, T1-T6 = AY 2023-2024 1st
--      Semester to AY 2025-2026 2nd Semester; NSTP is not stored, as for the other students of this group).
--      Grades are fictional demo values that follow his own earlier grade pattern in each semester.
--      Result: overall GWA 1.09 (unchanged), lowest grade 1.50 (unchanged), semester GWAs 1.16, 1.11, 1.10, 1.07,
--      1.08, 1.07 (were 1.14, 1.09, 1.13, 1.08, 1.08, 1.07).
--   3. Changes the five communication-specific activities into the BSIT equivalents already used for the other
--      BSIT demo students (same category group, level, academic year, recognition and status). "Relief Packing
--      Volunteer" is not program-specific and stays. All activities are fictional.
--   4. Changes his program from BACOM to BSIT.
-- NOT CHANGED: his student row (same student_id, student number, name, year level, section, standing, account
--   status), his sign-in account and password, and every other student. No new student or account is created.
-- SAFE TO RUN AGAIN: every step only acts while he is still BACOM; a second run changes nothing.
--
-- HOW TO RUN (Supabase): 1. Back up (Dashboard > Database > Backups). 2. SQL Editor > New query > paste > Run.
--   3. The last two queries must show: program BSIT, 39 subject records, GWA units 113; activities as listed.
-- MySQL note: replace BEGIN; with START TRANSACTION; (MySQL commits the two backup tables on their own).
--
-- TO UNDO (restores his previous records and activities from the backup tables):
--   BEGIN;
--   DELETE FROM subject_records WHERE student_id = (SELECT student_id FROM students WHERE student_number = 'DEMO-23-1101');
--   INSERT INTO subject_records SELECT * FROM aei_bak_202612_oliver_records;
--   UPDATE activities SET title = b.title, category = b.category, organization = b.organization
--     FROM aei_bak_202612_oliver_activities b WHERE activities.activity_id = b.activity_id;   -- PostgreSQL form
--   UPDATE students SET program = 'BACOM' WHERE student_number = 'DEMO-23-1101';
--   COMMIT;
--   Afterwards the two backup tables can be dropped.
-- =====================================================================================
BEGIN;

-- 0. Before: his current program and number of records (expect BACOM, 33)
SELECT s.student_id, s.student_number, s.program,
       (SELECT COUNT(*) FROM subject_records r WHERE r.student_id = s.student_id) AS subject_records
  FROM students s WHERE s.student_number = 'DEMO-23-1101';

-- 1. Backups (copies of his rows only)
CREATE TABLE IF NOT EXISTS aei_bak_202612_oliver_records AS
  SELECT r.* FROM subject_records r JOIN students s ON s.student_id = r.student_id
   WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
CREATE TABLE IF NOT EXISTS aei_bak_202612_oliver_activities AS
  SELECT a.* FROM activities a JOIN students s ON s.student_id = a.student_id
   WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';

-- 2a. Remove his BA Communication subject records (only while he is still BACOM)
DELETE FROM subject_records
 WHERE student_id = (SELECT student_id FROM students WHERE student_number = 'DEMO-23-1101' AND program = 'BACOM');

-- 2b. Add the 39 BSIT subject records (term looked up by its code T1-T6)
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'GENED01', 'Understanding The Self', 'Academic', 3, 1.25, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T1' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'GENED04', 'Mathematics In The Modern World', 'Academic', 3, 1.00, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T1' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'INTCOMP', 'Introduction To Computing', 'Academic', 3, 1.25, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T1' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'FUNPROG', 'Fundamentals Of Programming (lec/lab)', 'Academic', 3, 1.25, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T1' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'PFIT100', 'Movement Competency Training', 'Academic', 2, 1.00, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T1' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'GENED05', 'Purposive Communication', 'Academic', 3, 1.00, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T2' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'IMDPROG', 'Intermediate Programming (lec/lab)', 'Academic', 3, 1.25, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T2' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'WEBTEC1', 'Web Technologies 1 (lec/lab)', 'Academic', 3, 1.00, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T2' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'MULTDSN', 'Multimedia Design (lec/lab)', 'Academic', 3, 1.25, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T2' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'PFIT200', 'Exercise-based Fitness Activities', 'Academic', 2, 1.00, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T2' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'RIZLW01', 'The Life And Works Of Rizal', 'Academic', 3, 1.00, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T3' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'GENED07', 'Science, Technology, And Society', 'Academic', 3, 1.00, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T3' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'GEL1000', 'Interdisciplinary Elective 1', 'Academic', 3, 1.25, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T3' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'DSCMATH', 'Discrete Mathematics', 'Academic', 3, 1.50, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T3' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'NETCOM1', 'Networking And Communication 1 (lec/lab)', 'Academic', 3, 1.00, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T3' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'INFMGMT', 'Information Management (lec/lab)', 'Academic', 3, 1.00, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T3' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'DATASTR', 'Data Structures And Algorithms (lec/lab)', 'Academic', 3, 1.00, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T3' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'PFIT400', 'Menu Of Courses', 'Academic', 2, 1.00, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T3' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'GENED06', 'Art Appreciation', 'Academic', 3, 1.00, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T4' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'GENED02', 'Readings In Philippine History', 'Academic', 3, 1.25, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T4' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'OBJPROG', 'Object - Oriented Programming (lec/lab)', 'Academic', 3, 1.00, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T4' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'NETCOM2', 'Networking And Communication 2 (lec/lab)', 'Academic', 3, 1.00, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T4' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'EVTPROG', 'Event-driven Programming (lec/lab)', 'Academic', 3, 1.25, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T4' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'SOCPROF', 'Social And Professional Issues', 'Academic', 3, 1.00, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T4' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'ADVDBMS', 'Advance Database System (lec/lab)', 'Academic', 3, 1.00, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T4' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'PFIT300', 'Swimming', 'Academic', 2, 1.00, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T4' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'SYSINTG', 'System Integration & Architecture 1 (lec/lab)', 'Academic', 3, 1.25, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T5' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'GEL2000', 'Interdisciplinary Elective 2', 'Academic', 3, 1.25, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T5' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'ITELEC1', 'It Professional Elective 1 (lec/lab)', 'Academic', 3, 1.00, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T5' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'INTPROG', 'Integrative Programming & Technologies 1 (lec/lab)', 'Academic', 3, 1.00, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T5' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'HUMCOMP', 'Human Computer Interaction (lec/lab)', 'Academic', 3, 1.00, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T5' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'QUANMET', 'Quantitative Method', 'Academic', 3, 1.00, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T5' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'ITELEC2', 'It Professional Elective 2 (lec/lab)', 'Academic', 3, 1.00, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T6' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'APPDEVT', 'Application Development And Emerging Technology (lec/lab)', 'Academic', 3, 1.00, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T6' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'PROJMIT', 'Project Management In It', 'Academic', 3, 1.00, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T6' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'ITELEC3', 'It Professional Elective 3 (lec/lab)', 'Academic', 3, 1.25, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T6' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'INFSEC1', 'Information Assurance And Security 1', 'Academic', 3, 1.25, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T6' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'CAPSTR1', 'Capstone Project And Research 1', 'Academic', 3, 1.00, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T6' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, 'GENED03', 'The Contemporary World', 'Academic', 3, 1.00, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM students s JOIN academic_terms t ON t.term_code = 'T6' WHERE s.student_number = 'DEMO-23-1101' AND s.program = 'BACOM';

-- 3. Activities: BSIT equivalents (matched by his student number and the old title)
UPDATE activities SET title = 'President, Information Technology Society', category = 'Leadership', organization = 'Information Technology Society', updated_at = CURRENT_TIMESTAMP
 WHERE title = 'President, Communication Arts Society' AND student_id = (SELECT student_id FROM students WHERE student_number = 'DEMO-23-1101' AND program = 'BACOM');
UPDATE activities SET title = 'Member, Programming Club', category = 'Organization Membership', organization = 'Programming Club', updated_at = CURRENT_TIMESTAMP
 WHERE title = 'Member, Campus Broadcasting Guild' AND student_id = (SELECT student_id FROM students WHERE student_number = 'DEMO-23-1101' AND program = 'BACOM');
UPDATE activities SET title = 'Inter-School Programming Contest', category = 'Technical Competition', organization = 'Inter-School Programming Contest', updated_at = CURRENT_TIMESTAMP
 WHERE title = 'Inter-School Broadcasting Competition' AND student_id = (SELECT student_id FROM students WHERE student_number = 'DEMO-23-1101' AND program = 'BACOM');
UPDATE activities SET title = 'Cybersecurity Awareness Seminar', category = 'Seminar and Training', organization = 'Cybersecurity Awareness Seminar', updated_at = CURRENT_TIMESTAMP
 WHERE title = 'Media Literacy Seminar' AND student_id = (SELECT student_id FROM students WHERE student_number = 'DEMO-23-1101' AND program = 'BACOM');
UPDATE activities SET title = 'Secretary, Web Development Circle', category = 'Leadership', organization = 'Web Development Circle', updated_at = CURRENT_TIMESTAMP
 WHERE title = 'Secretary, College Student Publication' AND student_id = (SELECT student_id FROM students WHERE student_number = 'DEMO-23-1101' AND program = 'BACOM');

-- 4. Program (last, because every step above checks that he is still BACOM)
UPDATE students SET program = 'BSIT', updated_at = CURRENT_TIMESTAMP
 WHERE student_number = 'DEMO-23-1101' AND last_name = 'Robles' AND first_name = 'Oliver' AND program = 'BACOM';

COMMIT;

-- After: expect BSIT, 39 subject records, 113 units, GWA 1.09
SELECT s.student_id, s.student_number, s.program, COUNT(r.record_id) AS subject_records, SUM(r.units) AS units,
       ROUND(SUM(r.units * r.grade) / SUM(r.units), 2) AS gwa
  FROM students s LEFT JOIN subject_records r ON r.student_id = s.student_id
 WHERE s.student_number = 'DEMO-23-1101'
 GROUP BY s.student_id, s.student_number, s.program;
SELECT a.title, a.category, a.organization, a.academic_year, a.status
  FROM activities a JOIN students s ON s.student_id = a.student_id
 WHERE s.student_number = 'DEMO-23-1101' ORDER BY a.activity_id;
