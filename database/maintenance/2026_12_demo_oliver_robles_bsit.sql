-- =====================================================================================
-- AEI - DEMO DATA CORRECTION: demo student Oliver A. Robles (DEMO-23-1101) becomes a complete BSIT student
-- FOR: PostgreSQL / Supabase only (Supabase Dashboard > SQL Editor). Uses PL/pgSQL DO blocks; it does NOT run on
--      MySQL/MariaDB. (A fresh demo installation, database/demo/aei_demo_install.sql, already contains this result.)
--
-- STATUS: PROPOSED. NOT applied to any online database. Run it only after the project owner approves.
--
-- WHAT IT DOES (only the student with student number DEMO-23-1101; fictional demonstration data)
--   1. Saves his student row, his subject records and his activities in three NEW backup tables (for undo).
--   2. Replaces his 33 BA Communication subject records (95 units) with the 39 subjects (113 units) of the BSIT
--      curriculum layout used by the other 4th-year BSIT demo students (same codes, titles, units and semesters,
--      T1-T6 = AY 2023-2024 1st Semester to AY 2025-2026 2nd Semester; NSTP is not stored, as for those students).
--      Grades are fictional demo values that follow his own earlier grade pattern in each semester.
--      GWA (application rule: sum(units x grade) / sum(units), test and NSTP records not counted, 2 decimals):
--      overall 123.50 / 113 = 1.0929 -> 1.09 (before: 1.09); lowest grade 1.50 (before: 1.50);
--      semester GWAs 1.16, 1.11, 1.10, 1.07, 1.08, 1.07 (before: 1.14, 1.09, 1.13, 1.08, 1.08, 1.07).
--   3. Changes exactly five of his six activities (title, category, organization) into the BSIT equivalents used
--      for the other BSIT demo students. Level, role, academic year, recognition, description, status and review
--      data stay the same. "Relief Packing Volunteer" is not program-specific and is not touched.
--      Note: "Inter-School Broadcasting Competition" was 'Academic Competition'; its BSIT equivalent
--      "Inter-School Programming Contest" is 'Technical Competition' (as for the other BSIT students).
--   4. Sets his program to BSIT (also correct if an earlier program-only update already made it BSIT).
-- NOT CHANGED: his student_id, student number, name, year level, section, standing, account status, his sign-in
--   account and password, every other student, every other student's records and activities, and all accounts.
--
-- SAFETY
--   * One transaction. A PREFLIGHT check stops the script before anything is changed unless ALL of these hold:
--     no backup table from an earlier run exists; exactly one student DEMO-23-1101 (Robles, Oliver), program BACOM
--     or BSIT; exactly 33 subject records totalling 95 units with GWA 1.09, all Academic, not test, no empty
--     type / test flag / units / grade; exactly 6 activities, each of the five old titles exactly once and
--     "Relief Packing Volunteer" once, none of the new titles yet; the five categories exist in
--     activity_categories; terms T1-T6 exist; the needed columns exist; the planned list is 39 distinct subjects.
--   * A FINAL CHECK before COMMIT stops the script (everything is rolled back) unless: his records equal the 39
--     planned BSIT records exactly (two-way EXCEPT ALL: none missing, none extra or duplicated), 113 units,
--     GWA 1.09; program BSIT; the same 6 activities with only the intended changes; the backups hold 33 records
--     and 6 activities; every other student, every other subject record, every other activity and every account
--     is byte-for-byte unchanged and every table keeps its row count (md5 fingerprints and counts taken at the
--     start by the same function; rows with an empty student_id or student_number are included, never skipped).
--   * NULL-safe: every check treats an empty (NULL) value as a failure (IS DISTINCT FROM, NOT EXISTS), so a NULL
--     can never let a check pass by accident.
--   * Running it a second time stops at the preflight ("backup table already exists"); nothing changes.
--   * Supabase: the backup tables get Row Level Security turned on with no policy, and anon/authenticated access
--     revoked, so they are not readable through the Supabase Data API.
--
-- HOW TO RUN (Supabase)
--   1. Back up first: Dashboard > Database > Backups (or pg_dump).
--   2. Run the read-only PRE-EXECUTION CHECKS (at the end of this file, commented out) and compare the results.
--   3. SQL Editor > New query > paste this whole file > Run.
--   4. Success = the last result shows one row: program BSIT, subject_records 39, units 113, gwa 1.09,
--      activities 6, activities_changed 5, backup_records 33, backup_activities 6.
--      If a check fails, the editor shows "ERROR: STOP: ..." with the reason and NOTHING is changed.
--
-- TO UNDO (restores his program, his original 33 subject records and his original 6 activities from the backups;
--          run only while the three backup tables exist; one transaction, checked before COMMIT):
/*
BEGIN;
DO $$
BEGIN
  IF to_regclass('aei_bak_202612_oliver_student') IS NULL OR to_regclass('aei_bak_202612_oliver_records') IS NULL
     OR to_regclass('aei_bak_202612_oliver_activities') IS NULL THEN
    RAISE EXCEPTION 'STOP: a backup table is missing; cannot undo.';
  END IF;
  IF (SELECT count(*) FROM aei_bak_202612_oliver_records) <> 33 OR (SELECT count(*) FROM aei_bak_202612_oliver_activities) <> 6
     OR (SELECT count(*) FROM aei_bak_202612_oliver_student) <> 1 THEN
    RAISE EXCEPTION 'STOP: the backup tables do not hold 1 student row, 33 records and 6 activities.';
  END IF;
END $$;
DELETE FROM subject_records WHERE student_id = (SELECT student_id FROM aei_bak_202612_oliver_student);
INSERT INTO subject_records SELECT * FROM aei_bak_202612_oliver_records;            -- original rows, original ids
UPDATE activities a SET title = b.title, category = b.category, organization = b.organization, updated_at = b.updated_at
  FROM aei_bak_202612_oliver_activities b WHERE a.activity_id = b.activity_id;
UPDATE students s SET program = b.program, updated_at = b.updated_at
  FROM aei_bak_202612_oliver_student b WHERE s.student_id = b.student_id;
DO $$
BEGIN
  IF (SELECT count(*) FROM subject_records r JOIN aei_bak_202612_oliver_records b ON to_jsonb(r) = to_jsonb(b)) <> 33
     OR (SELECT count(*) FROM subject_records WHERE student_id = (SELECT student_id FROM aei_bak_202612_oliver_student)) <> 33
     OR (SELECT count(*) FROM activities a JOIN aei_bak_202612_oliver_activities b ON to_jsonb(a) = to_jsonb(b)) <> 6
     OR (SELECT count(*) FROM activities WHERE student_id = (SELECT student_id FROM aei_bak_202612_oliver_student)) <> 6
     OR (SELECT count(*) FROM students s JOIN aei_bak_202612_oliver_student b ON to_jsonb(s) = to_jsonb(b)) <> 1 THEN
    RAISE EXCEPTION 'STOP: undo result differs from the backups; rolled back.';
  END IF;
END $$;
COMMIT;
-- Afterwards (separately, once you are satisfied):
-- DROP TABLE aei_bak_202612_oliver_student, aei_bak_202612_oliver_records, aei_bak_202612_oliver_activities;
*/
-- =====================================================================================
BEGIN;

-- 0a. The planned 39 BSIT subject records (term code, subject code, title, units, grade)
CREATE TEMP TABLE aei_oliver_bsit (term_code VARCHAR(10), subject_code VARCHAR(12), subject_title VARCHAR(120),
                                   units SMALLINT, grade NUMERIC(3,2)) ON COMMIT DROP;
INSERT INTO aei_oliver_bsit VALUES
  ('T1', 'GENED01', 'Understanding The Self', 3, 1.25),
  ('T1', 'GENED04', 'Mathematics In The Modern World', 3, 1.00),
  ('T1', 'INTCOMP', 'Introduction To Computing', 3, 1.25),
  ('T1', 'FUNPROG', 'Fundamentals Of Programming (lec/lab)', 3, 1.25),
  ('T1', 'PFIT100', 'Movement Competency Training', 2, 1.00),
  ('T2', 'GENED05', 'Purposive Communication', 3, 1.00),
  ('T2', 'IMDPROG', 'Intermediate Programming (lec/lab)', 3, 1.25),
  ('T2', 'WEBTEC1', 'Web Technologies 1 (lec/lab)', 3, 1.00),
  ('T2', 'MULTDSN', 'Multimedia Design (lec/lab)', 3, 1.25),
  ('T2', 'PFIT200', 'Exercise-based Fitness Activities', 2, 1.00),
  ('T3', 'RIZLW01', 'The Life And Works Of Rizal', 3, 1.00),
  ('T3', 'GENED07', 'Science, Technology, And Society', 3, 1.00),
  ('T3', 'GEL1000', 'Interdisciplinary Elective 1', 3, 1.25),
  ('T3', 'DSCMATH', 'Discrete Mathematics', 3, 1.50),
  ('T3', 'NETCOM1', 'Networking And Communication 1 (lec/lab)', 3, 1.00),
  ('T3', 'INFMGMT', 'Information Management (lec/lab)', 3, 1.00),
  ('T3', 'DATASTR', 'Data Structures And Algorithms (lec/lab)', 3, 1.00),
  ('T3', 'PFIT400', 'Menu Of Courses', 2, 1.00),
  ('T4', 'GENED06', 'Art Appreciation', 3, 1.00),
  ('T4', 'GENED02', 'Readings In Philippine History', 3, 1.25),
  ('T4', 'OBJPROG', 'Object - Oriented Programming (lec/lab)', 3, 1.00),
  ('T4', 'NETCOM2', 'Networking And Communication 2 (lec/lab)', 3, 1.00),
  ('T4', 'EVTPROG', 'Event-driven Programming (lec/lab)', 3, 1.25),
  ('T4', 'SOCPROF', 'Social And Professional Issues', 3, 1.00),
  ('T4', 'ADVDBMS', 'Advance Database System (lec/lab)', 3, 1.00),
  ('T4', 'PFIT300', 'Swimming', 2, 1.00),
  ('T5', 'SYSINTG', 'System Integration & Architecture 1 (lec/lab)', 3, 1.25),
  ('T5', 'GEL2000', 'Interdisciplinary Elective 2', 3, 1.25),
  ('T5', 'ITELEC1', 'It Professional Elective 1 (lec/lab)', 3, 1.00),
  ('T5', 'INTPROG', 'Integrative Programming & Technologies 1 (lec/lab)', 3, 1.00),
  ('T5', 'HUMCOMP', 'Human Computer Interaction (lec/lab)', 3, 1.00),
  ('T5', 'QUANMET', 'Quantitative Method', 3, 1.00),
  ('T6', 'ITELEC2', 'It Professional Elective 2 (lec/lab)', 3, 1.00),
  ('T6', 'APPDEVT', 'Application Development And Emerging Technology (lec/lab)', 3, 1.00),
  ('T6', 'PROJMIT', 'Project Management In It', 3, 1.00),
  ('T6', 'ITELEC3', 'It Professional Elective 3 (lec/lab)', 3, 1.25),
  ('T6', 'INFSEC1', 'Information Assurance And Security 1', 3, 1.25),
  ('T6', 'CAPSTR1', 'Capstone Project And Research 1', 3, 1.00),
  ('T6', 'GENED03', 'The Contemporary World', 3, 1.00);

-- 0b. The five activity changes (old title -> new title, category, organization)
CREATE TEMP TABLE aei_oliver_acts (old_title VARCHAR(80), new_title VARCHAR(80), new_category VARCHAR(40),
                                   new_org VARCHAR(60)) ON COMMIT DROP;
INSERT INTO aei_oliver_acts VALUES
  ('President, Communication Arts Society',  'President, Information Technology Society', 'Leadership',              'Information Technology Society'),
  ('Member, Campus Broadcasting Guild',      'Member, Programming Club',                  'Organization Membership', 'Programming Club'),
  ('Inter-School Broadcasting Competition',  'Inter-School Programming Contest',          'Technical Competition',   'Inter-School Programming Contest'),
  ('Media Literacy Seminar',                 'Cybersecurity Awareness Seminar',           'Seminar and Training',    'Cybersecurity Awareness Seminar'),
  ('Secretary, College Student Publication', 'Secretary, Web Development Circle',         'Leadership',              'Web Development Circle');

-- 0c. Fingerprints of everything this script must NOT change. One temporary function computes them, so the start
--     and the final check use exactly the same rules. Rows are excluded only by Oliver's student_id, with
--     IS DISTINCT FROM: rows with an empty (NULL) student_id or student_number are always included. Row counts
--     of the whole tables are kept as well, so no row can disappear or appear unnoticed.
CREATE FUNCTION pg_temp.aei_oliver_fingerprint(p_oliver INTEGER)
RETURNS TABLE (other_students TEXT, other_records TEXT, other_activities TEXT, all_users TEXT,
               n_students BIGINT, n_records BIGINT, n_activities BIGINT, n_users BIGINT)
LANGUAGE sql STABLE AS $f$
  SELECT (SELECT md5(coalesce(string_agg(to_jsonb(s)::text, '|' ORDER BY s.student_id, to_jsonb(s)::text), ''))
            FROM students s WHERE s.student_id IS DISTINCT FROM p_oliver),
         (SELECT md5(coalesce(string_agg(to_jsonb(r)::text, '|' ORDER BY r.record_id, to_jsonb(r)::text), ''))
            FROM subject_records r WHERE r.student_id IS DISTINCT FROM p_oliver),
         (SELECT md5(coalesce(string_agg(to_jsonb(a)::text, '|' ORDER BY a.activity_id, to_jsonb(a)::text), ''))
            FROM activities a WHERE a.student_id IS DISTINCT FROM p_oliver),
         (SELECT md5(coalesce(string_agg(to_jsonb(u)::text, '|' ORDER BY u.user_id, to_jsonb(u)::text), '')) FROM users u),
         (SELECT count(*) FROM students), (SELECT count(*) FROM subject_records),
         (SELECT count(*) FROM activities), (SELECT count(*) FROM users)
$f$;
CREATE TEMP TABLE aei_oliver_guard ON COMMIT DROP AS
SELECT o.student_id AS oliver_id, to_jsonb(o) - 'program' - 'updated_at' AS oliver_row, f.*
  FROM students o CROSS JOIN LATERAL pg_temp.aei_oliver_fingerprint(o.student_id) f
 WHERE o.student_number = 'DEMO-23-1101';

-- 1. PREFLIGHT: stop (nothing changed) unless the database is exactly in the expected state
DO $$
DECLARE
  v_sid INTEGER; v_prog TEXT; v_n INTEGER; v_units INTEGER; v_gwa NUMERIC; v_cnt INTEGER; v_missing TEXT;
BEGIN
  IF to_regclass('aei_bak_202612_oliver_student') IS NOT NULL OR to_regclass('aei_bak_202612_oliver_records') IS NOT NULL
     OR to_regclass('aei_bak_202612_oliver_activities') IS NOT NULL THEN
    RAISE EXCEPTION 'STOP: a backup table aei_bak_202612_oliver_* already exists (earlier run?). Check whether the conversion was already done; if a backup is stale, rename or drop it deliberately, then run again.';
  END IF;

  SELECT count(*) INTO v_cnt FROM students WHERE student_number = 'DEMO-23-1101';
  IF v_cnt <> 1 THEN RAISE EXCEPTION 'STOP: expected exactly 1 student DEMO-23-1101, found %.', v_cnt; END IF;
  SELECT student_id, program INTO v_sid, v_prog FROM students
   WHERE student_number = 'DEMO-23-1101' AND last_name = 'Robles' AND first_name = 'Oliver';
  IF v_sid IS NULL THEN RAISE EXCEPTION 'STOP: DEMO-23-1101 is not Robles, Oliver.'; END IF;
  IF (SELECT count(*) FROM aei_oliver_guard) <> 1 OR (SELECT oliver_id FROM aei_oliver_guard) IS DISTINCT FROM v_sid THEN
    RAISE EXCEPTION 'STOP: could not take the integrity fingerprints for DEMO-23-1101.';
  END IF;
  IF (SELECT count(*) FROM aei_oliver_bsit) <> 39 OR (SELECT count(DISTINCT subject_code) FROM aei_oliver_bsit) <> 39
     OR (SELECT sum(units) FROM aei_oliver_bsit) <> 113 THEN
    RAISE EXCEPTION 'STOP: the planned BSIT list is not 39 distinct subjects / 113 units.';
  END IF;
  IF v_prog IS NULL OR v_prog NOT IN ('BACOM', 'BSIT') THEN RAISE EXCEPTION 'STOP: unexpected program % (expected BACOM, or BSIT after the earlier program-only update).', v_prog; END IF;

  IF EXISTS (SELECT 1 FROM subject_records WHERE student_id = v_sid
              AND (is_test IS DISTINCT FROM 0 OR subject_type IS DISTINCT FROM 'Academic' OR units IS NULL OR grade IS NULL)) THEN
    RAISE EXCEPTION 'STOP: some of his records are test or NSTP records, or have an empty type, test flag, units or grade; review them first.';
  END IF;
  SELECT count(*), coalesce(sum(units), 0), round(sum(units * grade) / nullif(sum(units), 0), 2)
    INTO v_n, v_units, v_gwa FROM subject_records WHERE student_id = v_sid;
  IF v_n = 39 AND v_units = 113 THEN
    RAISE EXCEPTION 'STOP: he already has 39 records / 113 units: the conversion seems to be done already. Nothing changed.';
  END IF;
  IF v_n <> 33 OR v_units <> 95 OR v_gwa IS DISTINCT FROM 1.09 THEN
    RAISE EXCEPTION 'STOP: expected his original 33 records / 95 units / GWA 1.09, found % / % / %.', v_n, v_units, v_gwa;
  END IF;

  SELECT count(*) INTO v_cnt FROM activities WHERE student_id = v_sid;
  IF v_cnt <> 6 THEN RAISE EXCEPTION 'STOP: expected 6 activities, found %.', v_cnt; END IF;
  SELECT string_agg(m.old_title, '; ') INTO v_missing FROM aei_oliver_acts m
   WHERE (SELECT count(*) FROM activities a WHERE a.student_id = v_sid AND a.title = m.old_title) <> 1;
  IF v_missing IS NOT NULL THEN RAISE EXCEPTION 'STOP: these activities are not present exactly once: %', v_missing; END IF;
  IF (SELECT count(*) FROM activities WHERE student_id = v_sid AND title = 'Relief Packing Volunteer') <> 1 THEN
    RAISE EXCEPTION 'STOP: "Relief Packing Volunteer" is not present exactly once.';
  END IF;
  IF EXISTS (SELECT 1 FROM activities a JOIN aei_oliver_acts m ON a.title = m.new_title WHERE a.student_id = v_sid) THEN
    RAISE EXCEPTION 'STOP: one of the new BSIT activity titles already exists for him.';
  END IF;

  IF to_regclass('activity_categories') IS NULL THEN RAISE EXCEPTION 'STOP: table activity_categories not found.'; END IF;
  SELECT string_agg(DISTINCT m.new_category, '; ') INTO v_missing FROM aei_oliver_acts m
   WHERE NOT EXISTS (SELECT 1 FROM activity_categories c WHERE c.name = m.new_category);
  IF v_missing IS NOT NULL THEN RAISE EXCEPTION 'STOP: categories missing from activity_categories: %', v_missing; END IF;

  SELECT count(DISTINCT term_code) INTO v_cnt FROM academic_terms WHERE term_code IN ('T1','T2','T3','T4','T5','T6');
  IF v_cnt <> 6 THEN RAISE EXCEPTION 'STOP: terms T1-T6 not all found (found %).', v_cnt; END IF;

  SELECT count(*) INTO v_cnt FROM information_schema.columns
   WHERE table_schema = current_schema() AND table_name = 'subject_records'
     AND column_name IN ('subject_type', 'is_test', 'remarks', 'created_at', 'updated_at');
  IF v_cnt <> 5 THEN RAISE EXCEPTION 'STOP: subject_records lacks subject_type / is_test / remarks / created_at / updated_at.'; END IF;
END $$;

-- 2. Backups (new tables; CREATE TABLE fails as well if one exists, so old backups are never reused)
CREATE TABLE aei_bak_202612_oliver_student AS
  SELECT s.* FROM students s WHERE s.student_number = 'DEMO-23-1101';
CREATE TABLE aei_bak_202612_oliver_records AS
  SELECT r.* FROM subject_records r JOIN students s ON s.student_id = r.student_id WHERE s.student_number = 'DEMO-23-1101';
CREATE TABLE aei_bak_202612_oliver_activities AS
  SELECT a.* FROM activities a JOIN students s ON s.student_id = a.student_id WHERE s.student_number = 'DEMO-23-1101';
ALTER TABLE aei_bak_202612_oliver_student    ENABLE ROW LEVEL SECURITY;
ALTER TABLE aei_bak_202612_oliver_records    ENABLE ROW LEVEL SECURITY;
ALTER TABLE aei_bak_202612_oliver_activities ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN   -- Supabase API roles (they exist only on Supabase)
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON aei_bak_202612_oliver_student, aei_bak_202612_oliver_records, aei_bak_202612_oliver_activities FROM anon, authenticated;
  END IF;
END $$;

-- 3. Subject records: remove his BA Communication records, add the 39 BSIT records
DELETE FROM subject_records
 WHERE student_id = (SELECT student_id FROM students WHERE student_number = 'DEMO-23-1101');
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, b.subject_code, b.subject_title, 'Academic', b.units, b.grade, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM aei_oliver_bsit b
  JOIN academic_terms t ON t.term_code = b.term_code
  JOIN students s ON s.student_number = 'DEMO-23-1101';

-- 4. Activities: exactly the five listed above (matched by his student_id and the old title)
UPDATE activities a
   SET title = m.new_title, category = m.new_category, organization = m.new_org, updated_at = CURRENT_TIMESTAMP
  FROM aei_oliver_acts m
 WHERE a.title = m.old_title
   AND a.student_id = (SELECT student_id FROM students WHERE student_number = 'DEMO-23-1101');

-- 5. Program
UPDATE students SET program = 'BSIT', updated_at = CURRENT_TIMESTAMP WHERE student_number = 'DEMO-23-1101';

-- 6. FINAL CHECK: any failure raises an error, so COMMIT below becomes a rollback and nothing is saved
DO $$
DECLARE
  v_sid INTEGER; v_n INTEGER; v_units INTEGER; v_gwa NUMERIC; v_cnt INTEGER; v_extra BIGINT; v_missing BIGINT;
  g aei_oliver_guard%ROWTYPE; f RECORD;
BEGIN
  SELECT student_id INTO v_sid FROM students WHERE student_number = 'DEMO-23-1101' AND program = 'BSIT';
  IF v_sid IS NULL THEN RAISE EXCEPTION 'STOP (rolled back): program is not BSIT.'; END IF;

  SELECT count(*), coalesce(sum(units), 0) INTO v_n, v_units FROM subject_records WHERE student_id = v_sid;
  SELECT round(sum(units * grade) / nullif(sum(units), 0), 2) INTO v_gwa
    FROM subject_records WHERE student_id = v_sid AND coalesce(is_test, 0) = 0 AND coalesce(subject_type, 'Academic') <> 'NSTP';
  IF v_n <> 39 OR v_units <> 113 OR v_gwa IS DISTINCT FROM 1.09 THEN
    RAISE EXCEPTION 'STOP (rolled back): expected 39 records / 113 units / GWA 1.09, got % / % / %.', v_n, v_units, v_gwa;
  END IF;
  -- exact comparison, both directions, counting duplicates (EXCEPT ALL; NULLs compare as equal here, so a NULL
  -- anywhere shows up as a difference against the planned non-NULL values)
  SELECT count(*) INTO v_extra FROM (
    SELECT t.term_code::text, r.subject_code::text, r.subject_title::text, r.subject_type::text, r.units::int, r.grade::numeric, r.remarks::text, r.is_test::int
      FROM subject_records r LEFT JOIN academic_terms t ON t.term_id = r.term_id WHERE r.student_id = v_sid
    EXCEPT ALL
    SELECT b.term_code::text, b.subject_code::text, b.subject_title::text, 'Academic', b.units::int, b.grade::numeric, 'Passed', 0
      FROM aei_oliver_bsit b) x;
  SELECT count(*) INTO v_missing FROM (
    SELECT b.term_code::text, b.subject_code::text, b.subject_title::text, 'Academic', b.units::int, b.grade::numeric, 'Passed', 0
      FROM aei_oliver_bsit b
    EXCEPT ALL
    SELECT t.term_code::text, r.subject_code::text, r.subject_title::text, r.subject_type::text, r.units::int, r.grade::numeric, r.remarks::text, r.is_test::int
      FROM subject_records r LEFT JOIN academic_terms t ON t.term_id = r.term_id WHERE r.student_id = v_sid) y;
  IF v_extra <> 0 OR v_missing <> 0 THEN
    RAISE EXCEPTION 'STOP (rolled back): his records differ from the 39 planned BSIT records (% unexpected or duplicate, % missing).', v_extra, v_missing;
  END IF;

  IF (SELECT count(*) FROM aei_bak_202612_oliver_records) <> 33 OR (SELECT coalesce(sum(units), 0) FROM aei_bak_202612_oliver_records) <> 95
     OR (SELECT count(*) FROM aei_bak_202612_oliver_activities) <> 6 OR (SELECT count(*) FROM aei_bak_202612_oliver_student) <> 1 THEN
    RAISE EXCEPTION 'STOP (rolled back): backups do not hold 1 student row, 33 records / 95 units and 6 activities.';
  END IF;

  -- activities: same 6 ids; apart from title/category/organization/updated_at every column unchanged;
  -- exactly the 5 mapped rows changed (to the mapped values); Relief Packing Volunteer fully unchanged
  SELECT count(*) INTO v_cnt FROM activities a JOIN aei_bak_202612_oliver_activities b ON b.activity_id = a.activity_id
   WHERE a.student_id = v_sid
     AND (to_jsonb(a) - 'title' - 'category' - 'organization' - 'updated_at') = (to_jsonb(b) - 'title' - 'category' - 'organization' - 'updated_at');
  IF v_cnt <> 6 OR (SELECT count(*) FROM activities WHERE student_id = v_sid) <> 6 THEN
    RAISE EXCEPTION 'STOP (rolled back): activities changed beyond title/category/organization (% of 6 intact).', v_cnt;
  END IF;
  SELECT count(*) INTO v_cnt FROM activities a JOIN aei_bak_202612_oliver_activities b ON b.activity_id = a.activity_id
    JOIN aei_oliver_acts m ON m.old_title = b.title AND m.new_title = a.title AND m.new_category = a.category AND m.new_org IS NOT DISTINCT FROM a.organization;
  IF v_cnt <> 5 THEN RAISE EXCEPTION 'STOP (rolled back): % of the 5 intended activity changes found.', v_cnt; END IF;
  SELECT count(*) INTO v_cnt FROM activities a JOIN aei_bak_202612_oliver_activities b ON b.activity_id = a.activity_id
   WHERE to_jsonb(a) = to_jsonb(b) AND a.title = 'Relief Packing Volunteer';
  IF v_cnt <> 1 THEN RAISE EXCEPTION 'STOP (rolled back): "Relief Packing Volunteer" was changed.'; END IF;

  -- nothing else changed (same function as at the start; totals: records +6 = 33 removed, 39 added)
  SELECT * INTO g FROM aei_oliver_guard;
  SELECT * INTO f FROM pg_temp.aei_oliver_fingerprint(g.oliver_id);
  IF v_sid IS DISTINCT FROM g.oliver_id
     OR f.other_students IS DISTINCT FROM g.other_students OR f.other_records IS DISTINCT FROM g.other_records
     OR f.other_activities IS DISTINCT FROM g.other_activities OR f.all_users IS DISTINCT FROM g.all_users
     OR f.n_students IS DISTINCT FROM g.n_students OR f.n_records IS DISTINCT FROM g.n_records + 6
     OR f.n_activities IS DISTINCT FROM g.n_activities OR f.n_users IS DISTINCT FROM g.n_users
     OR g.oliver_row IS DISTINCT FROM (SELECT to_jsonb(s) - 'program' - 'updated_at' FROM students s WHERE s.student_id = v_sid) THEN
    RAISE EXCEPTION 'STOP (rolled back): data outside the intended change differs.';
  END IF;
END $$;

DROP FUNCTION pg_temp.aei_oliver_fingerprint(INTEGER);

COMMIT;

-- 7. Result (one row). Expected: BSIT | 39 | 113 | 1.09 | 6 | 5 | 33 | 6
SELECT s.student_number, s.program,
       (SELECT count(*) FROM subject_records r WHERE r.student_id = s.student_id) AS subject_records,
       (SELECT sum(units) FROM subject_records r WHERE r.student_id = s.student_id) AS units,
       (SELECT round(sum(units * grade) / sum(units), 2) FROM subject_records r
         WHERE r.student_id = s.student_id AND coalesce(r.is_test, 0) = 0 AND coalesce(r.subject_type, 'Academic') <> 'NSTP') AS gwa,
       (SELECT count(*) FROM activities a WHERE a.student_id = s.student_id) AS activities,
       (SELECT count(*) FROM activities a JOIN aei_bak_202612_oliver_activities b ON b.activity_id = a.activity_id
         WHERE a.title IS DISTINCT FROM b.title) AS activities_changed,
       (SELECT count(*) FROM aei_bak_202612_oliver_records) AS backup_records,
       (SELECT count(*) FROM aei_bak_202612_oliver_activities) AS backup_activities
  FROM students s WHERE s.student_number = 'DEMO-23-1101';

-- =====================================================================================
-- PRE-EXECUTION CHECKS (read-only; run them one by one in the SQL Editor BEFORE the script)
-- A. Backup tables must NOT exist yet. Expected: null | null | null
--    SELECT to_regclass('aei_bak_202612_oliver_student'), to_regclass('aei_bak_202612_oliver_records'),
--           to_regclass('aei_bak_202612_oliver_activities');
-- B. The student. Expected: one row, Robles | Oliver | BACOM (or BSIT if the earlier program-only update ran) |
--    year 4 | 33 records | 95 units | GWA 1.09 | 6 activities
--    SELECT s.student_id, s.last_name, s.first_name, s.program, s.year_level,
--           (SELECT count(*) FROM subject_records r WHERE r.student_id = s.student_id) AS records,
--           (SELECT sum(units) FROM subject_records r WHERE r.student_id = s.student_id) AS units,
--           (SELECT round(sum(units * grade) / sum(units), 2) FROM subject_records r WHERE r.student_id = s.student_id) AS gwa,
--           (SELECT count(*) FROM activities a WHERE a.student_id = s.student_id) AS activities
--      FROM students s WHERE s.student_number = 'DEMO-23-1101';
-- C. His activities. Expected 6 rows: the five old titles listed in step 0b plus "Relief Packing Volunteer".
--    SELECT a.activity_id, a.title, a.category, a.organization, a.academic_year, a.status
--      FROM activities a JOIN students s ON s.student_id = a.student_id
--     WHERE s.student_number = 'DEMO-23-1101' ORDER BY a.activity_id;
-- D. Categories. Expected 4 rows: Leadership, Organization Membership, Seminar and Training, Technical Competition
--    SELECT name FROM activity_categories
--     WHERE name IN ('Leadership', 'Organization Membership', 'Technical Competition', 'Seminar and Training') ORDER BY name;
-- E. Terms. Expected T1-T6 = AY 2023-2024 1st Semester ... AY 2025-2026 2nd Semester
--    SELECT term_code, term_name FROM academic_terms WHERE term_code IN ('T1','T2','T3','T4','T5','T6') ORDER BY sort_order;
-- F. Columns. Expected 5 rows: created_at, is_test, remarks, subject_type, updated_at
--    SELECT column_name FROM information_schema.columns
--     WHERE table_schema = current_schema() AND table_name = 'subject_records'
--       AND column_name IN ('subject_type', 'is_test', 'remarks', 'created_at', 'updated_at') ORDER BY 1;
-- G. Totals for later comparison (other students must be unchanged afterwards):
--    SELECT count(*) AS students, (SELECT count(*) FROM subject_records) AS records, (SELECT count(*) FROM activities) AS activities,
--           (SELECT count(*) FROM users) AS accounts FROM students;
--    Expected afterwards: same students, activities and accounts; records + 6 (33 removed, 39 added).
-- =====================================================================================
