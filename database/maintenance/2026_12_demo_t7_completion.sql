-- =====================================================================================
-- AEI - DEMO DATA COMPLETION: 4th Year - 1st Semester (T7), missing T4 records, BSBA-OM curriculum correction
-- FOR: PostgreSQL / Supabase only (Supabase Dashboard > SQL Editor). Uses PL/pgSQL DO blocks; it does NOT run on
--      MySQL/MariaDB. Fictional demonstration data only (student numbers DEMO-...).
--
-- STATUS: PROPOSED. NOT applied to any online database. Run it only after the project owner approves.
--
-- SOURCE: "PLMun Curricula by Program and Year Level" (2022 curricula of BSIT, BSCS, BSED-PE, BSED-MATH, BSPSY,
--   BSBA-OM and BACOM; compiled 28 Nov 2026). Subject codes, titles and units below are copied from it exactly.
--   Terms: T1 = AY 2023-2024 1st Semester ... T6 = AY 2025-2026 2nd Semester, T7 = AY 2026-2027 1st Semester.
--
-- WHAT IT DOES (36 demo students; nothing else)
--   1. BSBA-OM: the 10 BSBA-OM students who have Marketing subjects (7 in 4th year, 3 in 3rd year) get the
--      Operations Management subject of the same curriculum position instead (77 records). Only the subject code
--      and subject title change: the record keeps its id, term, units (3), grade and remarks.
--        BAPRMM1 Professional Salesmanship  -> BAPROM1 Environmental Management System
--        BAPRMM3 Marketing Management       -> BAPROM2 Inventory Management and Control
--        BAPRMM4 Distribution Management    -> BAPROM3 Project Management
--        BAPRMM2 Marketing Research         -> BAPROM4 Costing and Pricing
--        BAPRMM8 Pricing Strategy           -> BAPROM5 Logistics Management
--        BAEL105 Environmental Marketing    -> BAEL108 Management Information System
--        BAPRMM6 Product Management         -> BAPROM6 Productivity and Quality Tools
--        BAPRMM7 Retail Management          -> BAPROM7 Facilities Management
--        BAEL106 Services Marketing         -> BAEL109 Enterprise Resource Planning
--        BAEL107 Franchising                -> BAEL110 Marketing Management
--   2. Adds the missing T4 (AY 2024-2025 2nd Semester) records of DEMO-23-1207 Lorenzo Manalo (BSIT, 8 subjects,
--      23 units), DEMO-23-1307 Vanessa Natividad (BSBA-OM, 7 subjects, 20 units) and DEMO-23-1107 Oliver Gatchalian
--      (BACOM, 7 subjects, 20 units): 22 records.
--   3. Adds the T7 subjects of all 33 4th-year demo students (152 records):
--        BSIT 8 x 5 (15 units), BSCS 3 x 5 (15), BSED-PE 3 x 4 (15), BSED-MATH 3 x 3 (12), BSPSY 3 x 4 (14),
--        BSBA-OM 7 x 4 (12), BACOM 6 x 6 (18).
--   Afterwards T1-T7 of every 4th-year demo student hold exactly the curriculum subjects of their program
--   (T1-T7 = completed terms). T8 (4th Year - 2nd Semester) gets NO records: it stays forecast-only.
--   Record totals: + 174 subject records (22 + 152); 77 records corrected in place; nothing deleted.
--
-- FICTIONAL GRADES (new records only; derived ONLY from the student's own existing grades, never another student's)
--   T7 subjects: the student's own unit-weighted average grade in their T6 (AY 2025-2026 2nd Semester) subjects of the
--     SAME classification as the new subject (Major or Minor, as typed in the curriculum), so T7 continues the
--     student's most recent semester. Where T6 has no subject of that classification (BSCS: no Minor subject in T6),
--     the student's own most recent earlier semester that has one is used (BSCS Minor: T5).
--   Missing T4 subjects: the student's own unit-weighted average grade over all their existing counted records of the
--     same classification.
--   NSTP and test records are never used. Averages are rounded to the nearest grade step of 0.25 (1.00, 1.25, ... 3.00);
--   every resulting grade is between 1.00 and 3.00 (in this plan 1.00-2.75), so every new record is 'Passed'. The BSBA-OM
--   history is taken after the correction in step 1. The corrected BSBA-OM records keep their own existing grades.
--   Known limitation (accepted): in BSIT and BSBA-OM, T6 contains only one Minor subject (GENED03), so those students'
--   T7 Minor grades follow that single grade.
--   Forecasts: the application's "estimated next GWA" (T8, 4th Year - 2nd Semester) is calculated from the trend and is
--   an estimate only; it is not a grade and no T8 record is created. Some estimates are above 3.00 (declining students);
--   they do not mean that a subject was failed.
--
-- NOT CHANGED: students (no column of any student row), accounts and passwords, activities, academic terms, every
--   record of every other student, and every record of the 36 students except the 77 corrected ones. NSTP records are
--   neither added nor removed. Existing subject titles are not restyled.
--
-- SAFETY
--   * One transaction. A PREFLIGHT check stops the script before anything is changed unless ALL of these hold:
--     no backup table from an earlier run exists; terms T1-T7 exist; the needed columns exist; the plan has
--     36 students, 77 corrections and 174 new records (152 in T7, 22 in T4), no key twice; each of the 36 students
--     exists once with the expected program, year level and name, and has exactly the expected number of records,
--     units and sum of units x grade (the values the planned grades were derived from); no record has an empty
--     units/grade/type/test flag; no other DEMO- student is in 4th year; none of them has any T7 record or any
--     record outside T1-T7; every record to correct exists exactly once with the expected term, title, units and
--     grade; none of the new subject codes exists for that student in any term.
--   * A FINAL CHECK before COMMIT stops the script (everything is rolled back) unless: the 36 students' records equal
--     the backup with exactly the 77 corrections applied plus exactly the 174 planned records (two-way EXCEPT ALL:
--     nothing missing, extra or duplicated); every backed-up record keeps its id, and only the 77 corrected ones
--     differ, only in code, title and updated_at; every 4th-year student's T1-T7 subjects equal the curriculum of
--     their program (code, term and units, two-way); no Marketing code is left in BSBA-OM and the 3rd-year BSBA-OM
--     students' subjects follow the OM curriculum; all new grades are valid steps, 'Passed', not test; every
--     student row, every activity, every account, every term and every other subject record is unchanged and every
--     table keeps its row count (md5 fingerprints and counts taken at the start by the same function).
--   * NULL-safe checks (IS DISTINCT FROM, NOT EXISTS): an empty value can never make a check pass by accident.
--   * Running it a second time stops at the preflight ("backup table already exists"); nothing changes.
--   * Supabase: the backup table gets Row Level Security with no policy and no anon/authenticated access.
--   * The undo restores only subject records: grades edited in the application after this script are reverted as well.
--   * Prerequisite on Supabase: database/maintenance/2026_12_demo_oliver_robles_bsit.sql must already have been
--     applied (DEMO-23-1101 is expected as BSIT with 39 records). If not, the preflight stops with a message.
--
-- HOW TO RUN (Supabase)
--   1. Back up first: Dashboard > Database > Backups (or pg_dump).
--   2. Run the read-only PRE-EXECUTION CHECKS A-F at the end of this file and compare the results; stop if any differs.
--   3. SQL Editor > New query > paste this whole file > Run.
--   4. Success = the last result shows 7 rows (one per program):
--        BACOM 6 | 36 | 18 | 0 | 7     BSBA-OM 7 | 28 | 12 | 77 | 7    BSCS 3 | 15 | 15 | 0 | 0
--        BSED-MATH 3 | 9 | 12 | 0 | 0  BSED-PE 3 | 12 | 15 | 0 | 0     BSIT 8 | 40 | 15 | 0 | 8    BSPSY 3 | 12 | 14 | 0 | 0
--      (4th-year students | T7 records | T7 units per student | corrected records | T4 records added)
--      If a check fails, the editor shows "ERROR: STOP: ..." with the reason and NOTHING is changed.
--
-- TO UNDO (restores the 36 students' records exactly as they were, with their original ids, from the backup;
--          run only while the backup table exists; one transaction, checked before COMMIT):
/*
BEGIN;
DO $$
BEGIN
  IF to_regclass('aei_bak_202612_t7_records') IS NULL OR to_regclass('aei_bak_202612_t7_students') IS NULL THEN
    RAISE EXCEPTION 'STOP: a backup table is missing; cannot undo.';
  END IF;
  IF (SELECT count(*) FROM aei_bak_202612_t7_students) <> 36 OR (SELECT count(*) FROM aei_bak_202612_t7_records) <> 1296 THEN
    RAISE EXCEPTION 'STOP: the backup tables do not hold 36 students and 1296 records.';
  END IF;
END $$;
DELETE FROM subject_records WHERE student_id IN (SELECT student_id FROM aei_bak_202612_t7_students);
INSERT INTO subject_records OVERRIDING SYSTEM VALUE                               -- original rows, original ids (also
  SELECT * FROM aei_bak_202612_t7_records;                                         -- when record_id is an identity column)
DO $$
BEGIN
  IF (SELECT count(*) FROM subject_records r JOIN aei_bak_202612_t7_records b ON to_jsonb(r) = to_jsonb(b)) <> 1296
     OR (SELECT count(*) FROM subject_records WHERE student_id IN (SELECT student_id FROM aei_bak_202612_t7_students)) <> 1296 THEN
    RAISE EXCEPTION 'STOP: undo result differs from the backup; rolled back.';
  END IF;
END $$;
COMMIT;
-- Afterwards (separately, once you are satisfied):
-- DROP TABLE aei_bak_202612_t7_records, aei_bak_202612_t7_students;
*/
-- =====================================================================================
BEGIN;

-- 0a. Students this script may change (36): every 4th-year demo student and the three 3rd-year BSBA-OM students.
--     n_records / units / points (= sum of units x grade) are their values BEFORE the change, so the script stops if
--     their records differ from the ones the planned grades were derived from.
CREATE TEMP TABLE aei_t7_students (student_number VARCHAR(20) PRIMARY KEY, program VARCHAR(20), year_level SMALLINT,
  last_name VARCHAR(60), first_name VARCHAR(60), n_records INTEGER, units INTEGER, points NUMERIC(8,2)) ON COMMIT DROP;
INSERT INTO aei_t7_students VALUES
  ('DEMO-23-1101', 'BSIT', 4, 'Robles', 'Oliver', 39, 113, 123.50),
  ('DEMO-23-1102', 'BACOM', 4, 'Abad', 'Ysabel', 33, 95, 116.00),
  ('DEMO-23-1103', 'BACOM', 4, 'Villareal', 'Adrian', 33, 95, 140.75),
  ('DEMO-23-1104', 'BACOM', 4, 'Domingo', 'Joshua', 33, 95, 142.75),
  ('DEMO-23-1105', 'BACOM', 4, 'Evangelista', 'Samantha', 33, 95, 194.75),
  ('DEMO-23-1106', 'BACOM', 4, 'Jimenez', 'Elijah', 33, 95, 199.50),
  ('DEMO-23-1107', 'BACOM', 4, 'Gatchalian', 'Oliver', 26, 75, 96.75),
  ('DEMO-23-1201', 'BSIT', 4, 'Galang', 'Kristine', 39, 113, 127.25),
  ('DEMO-23-1202', 'BSIT', 4, 'Perez', 'Rhea', 39, 113, 152.75),
  ('DEMO-23-1203', 'BSIT', 4, 'De Guzman', 'Dominic', 39, 113, 182.50),
  ('DEMO-23-1204', 'BSIT', 4, 'Torres', 'Rafael', 39, 113, 170.75),
  ('DEMO-23-1205', 'BSIT', 4, 'Ramirez', 'Joshua', 39, 113, 242.00),
  ('DEMO-23-1206', 'BSIT', 4, 'Flores', 'Rhea', 39, 113, 240.00),
  ('DEMO-23-1207', 'BSIT', 4, 'Manalo', 'Lorenzo', 31, 90, 130.00),
  ('DEMO-23-1301', 'BSBA-OM', 4, 'Umali', 'Samantha', 34, 98, 116.75),
  ('DEMO-23-1302', 'BSBA-OM', 4, 'Espiritu', 'Patricia', 34, 98, 130.00),
  ('DEMO-23-1303', 'BSBA-OM', 4, 'Buenaventura', 'Mikaela', 34, 98, 152.00),
  ('DEMO-23-1304', 'BSBA-OM', 4, 'Salazar', 'Jasmine', 34, 98, 155.75),
  ('DEMO-23-1305', 'BSBA-OM', 4, 'Castillo', 'Dominic', 34, 98, 208.00),
  ('DEMO-23-1306', 'BSBA-OM', 4, 'Francisco', 'Lorraine', 34, 98, 212.25),
  ('DEMO-23-1307', 'BSBA-OM', 4, 'Natividad', 'Vanessa', 27, 78, 113.25),
  ('DEMO-23-1401', 'BSCS', 4, 'Panganiban', 'Tristan', 42, 122, 140.75),
  ('DEMO-23-1402', 'BSCS', 4, 'Alvarez', 'Jasmine', 42, 122, 188.50),
  ('DEMO-23-1403', 'BSCS', 4, 'Cordero', 'Danica', 42, 122, 256.50),
  ('DEMO-23-1501', 'BSED-PE', 4, 'Yumul', 'Bryan', 48, 140, 179.00),
  ('DEMO-23-1502', 'BSED-PE', 4, 'Vergara', 'Samantha', 48, 140, 276.50),
  ('DEMO-23-1503', 'BSED-PE', 4, 'Hidalgo', 'Paolo', 48, 140, 293.75),
  ('DEMO-23-1601', 'BSED-MATH', 4, 'Olivares', 'Lorraine', 46, 137, 163.25),
  ('DEMO-23-1602', 'BSED-MATH', 4, 'Ignacio', 'Kristine', 46, 137, 216.25),
  ('DEMO-23-1603', 'BSED-MATH', 4, 'Sison', 'Bianca', 46, 137, 293.25),
  ('DEMO-23-1701', 'BSPSY', 4, 'Baltazar', 'Erica', 34, 112, 173.75),
  ('DEMO-23-1702', 'BSPSY', 4, 'Lualhati', 'Samantha', 34, 112, 225.75),
  ('DEMO-23-1703', 'BSPSY', 4, 'Zaragoza', 'Tristan', 34, 112, 234.50),
  ('DEMO-24-1308', 'BSBA-OM', 3, 'Mercado', 'Carlo', 20, 56, 117.75),
  ('DEMO-24-1309', 'BSBA-OM', 3, 'Yap', 'Gabriel', 20, 56, 69.25),
  ('DEMO-24-1310', 'BSBA-OM', 3, 'Valdez', 'Bryan', 20, 56, 145.75);

-- 0b. BSBA-OM corrections (77): Marketing subject -> Operations Management subject of the same term (official 2022 OM
--     curriculum). Only subject_code and subject_title change; the record keeps its id, term, units, grade and remarks.
CREATE TEMP TABLE aei_t7_rename (student_number VARCHAR(20), term_code VARCHAR(10), old_code VARCHAR(12), old_title VARCHAR(120),
  new_code VARCHAR(12), new_title VARCHAR(120), units SMALLINT, grade NUMERIC(3,2), PRIMARY KEY (student_number, old_code)) ON COMMIT DROP;
INSERT INTO aei_t7_rename VALUES
  ('DEMO-23-1301', 'T3', 'BAPRMM1', 'Professional Salesmanship', 'BAPROM1', 'Environmental Management System', 3, 1.25),
  ('DEMO-23-1301', 'T4', 'BAPRMM3', 'Marketing Management', 'BAPROM2', 'Inventory Management and Control', 3, 1.50),
  ('DEMO-23-1301', 'T4', 'BAPRMM4', 'Distribution Management', 'BAPROM3', 'Project Management', 3, 1.00),
  ('DEMO-23-1301', 'T5', 'BAPRMM2', 'Marketing Research', 'BAPROM4', 'Costing and Pricing', 3, 1.25),
  ('DEMO-23-1301', 'T5', 'BAPRMM8', 'Pricing Strategy', 'BAPROM5', 'Logistics Management', 3, 1.25),
  ('DEMO-23-1301', 'T5', 'BAEL105', 'Environmental Marketing', 'BAEL108', 'Management Information System', 3, 1.25),
  ('DEMO-23-1301', 'T6', 'BAPRMM6', 'Product Management', 'BAPROM6', 'Productivity and Quality Tools', 3, 1.25),
  ('DEMO-23-1301', 'T6', 'BAPRMM7', 'Retail Management', 'BAPROM7', 'Facilities Management', 3, 1.25),
  ('DEMO-23-1301', 'T6', 'BAEL106', 'Services Marketing', 'BAEL109', 'Enterprise Resource Planning', 3, 1.00),
  ('DEMO-23-1301', 'T6', 'BAEL107', 'Franchising', 'BAEL110', 'Marketing Management', 3, 1.00),
  ('DEMO-23-1302', 'T3', 'BAPRMM1', 'Professional Salesmanship', 'BAPROM1', 'Environmental Management System', 3, 1.50),
  ('DEMO-23-1302', 'T4', 'BAPRMM3', 'Marketing Management', 'BAPROM2', 'Inventory Management and Control', 3, 1.50),
  ('DEMO-23-1302', 'T4', 'BAPRMM4', 'Distribution Management', 'BAPROM3', 'Project Management', 3, 1.50),
  ('DEMO-23-1302', 'T5', 'BAPRMM2', 'Marketing Research', 'BAPROM4', 'Costing and Pricing', 3, 1.50),
  ('DEMO-23-1302', 'T5', 'BAPRMM8', 'Pricing Strategy', 'BAPROM5', 'Logistics Management', 3, 1.25),
  ('DEMO-23-1302', 'T5', 'BAEL105', 'Environmental Marketing', 'BAEL108', 'Management Information System', 3, 1.25),
  ('DEMO-23-1302', 'T6', 'BAPRMM6', 'Product Management', 'BAPROM6', 'Productivity and Quality Tools', 3, 1.25),
  ('DEMO-23-1302', 'T6', 'BAPRMM7', 'Retail Management', 'BAPROM7', 'Facilities Management', 3, 1.50),
  ('DEMO-23-1302', 'T6', 'BAEL106', 'Services Marketing', 'BAEL109', 'Enterprise Resource Planning', 3, 1.50),
  ('DEMO-23-1302', 'T6', 'BAEL107', 'Franchising', 'BAEL110', 'Marketing Management', 3, 1.25),
  ('DEMO-23-1303', 'T3', 'BAPRMM1', 'Professional Salesmanship', 'BAPROM1', 'Environmental Management System', 3, 1.50),
  ('DEMO-23-1303', 'T4', 'BAPRMM3', 'Marketing Management', 'BAPROM2', 'Inventory Management and Control', 3, 2.00),
  ('DEMO-23-1303', 'T4', 'BAPRMM4', 'Distribution Management', 'BAPROM3', 'Project Management', 3, 1.50),
  ('DEMO-23-1303', 'T5', 'BAPRMM2', 'Marketing Research', 'BAPROM4', 'Costing and Pricing', 3, 1.50),
  ('DEMO-23-1303', 'T5', 'BAPRMM8', 'Pricing Strategy', 'BAPROM5', 'Logistics Management', 3, 1.50),
  ('DEMO-23-1303', 'T5', 'BAEL105', 'Environmental Marketing', 'BAEL108', 'Management Information System', 3, 1.50),
  ('DEMO-23-1303', 'T6', 'BAPRMM6', 'Product Management', 'BAPROM6', 'Productivity and Quality Tools', 3, 1.25),
  ('DEMO-23-1303', 'T6', 'BAPRMM7', 'Retail Management', 'BAPROM7', 'Facilities Management', 3, 1.75),
  ('DEMO-23-1303', 'T6', 'BAEL106', 'Services Marketing', 'BAEL109', 'Enterprise Resource Planning', 3, 1.50),
  ('DEMO-23-1303', 'T6', 'BAEL107', 'Franchising', 'BAEL110', 'Marketing Management', 3, 1.50),
  ('DEMO-23-1304', 'T3', 'BAPRMM1', 'Professional Salesmanship', 'BAPROM1', 'Environmental Management System', 3, 1.50),
  ('DEMO-23-1304', 'T4', 'BAPRMM3', 'Marketing Management', 'BAPROM2', 'Inventory Management and Control', 3, 1.75),
  ('DEMO-23-1304', 'T4', 'BAPRMM4', 'Distribution Management', 'BAPROM3', 'Project Management', 3, 1.75),
  ('DEMO-23-1304', 'T5', 'BAPRMM2', 'Marketing Research', 'BAPROM4', 'Costing and Pricing', 3, 1.50),
  ('DEMO-23-1304', 'T5', 'BAPRMM8', 'Pricing Strategy', 'BAPROM5', 'Logistics Management', 3, 1.50),
  ('DEMO-23-1304', 'T5', 'BAEL105', 'Environmental Marketing', 'BAEL108', 'Management Information System', 3, 1.50),
  ('DEMO-23-1304', 'T6', 'BAPRMM6', 'Product Management', 'BAPROM6', 'Productivity and Quality Tools', 3, 1.75),
  ('DEMO-23-1304', 'T6', 'BAPRMM7', 'Retail Management', 'BAPROM7', 'Facilities Management', 3, 1.50),
  ('DEMO-23-1304', 'T6', 'BAEL106', 'Services Marketing', 'BAEL109', 'Enterprise Resource Planning', 3, 1.50),
  ('DEMO-23-1304', 'T6', 'BAEL107', 'Franchising', 'BAEL110', 'Marketing Management', 3, 1.50),
  ('DEMO-23-1305', 'T3', 'BAPRMM1', 'Professional Salesmanship', 'BAPROM1', 'Environmental Management System', 3, 2.00),
  ('DEMO-23-1305', 'T4', 'BAPRMM3', 'Marketing Management', 'BAPROM2', 'Inventory Management and Control', 3, 2.25),
  ('DEMO-23-1305', 'T4', 'BAPRMM4', 'Distribution Management', 'BAPROM3', 'Project Management', 3, 1.75),
  ('DEMO-23-1305', 'T5', 'BAPRMM2', 'Marketing Research', 'BAPROM4', 'Costing and Pricing', 3, 2.25),
  ('DEMO-23-1305', 'T5', 'BAPRMM8', 'Pricing Strategy', 'BAPROM5', 'Logistics Management', 3, 2.50),
  ('DEMO-23-1305', 'T5', 'BAEL105', 'Environmental Marketing', 'BAEL108', 'Management Information System', 3, 2.50),
  ('DEMO-23-1305', 'T6', 'BAPRMM6', 'Product Management', 'BAPROM6', 'Productivity and Quality Tools', 3, 2.75),
  ('DEMO-23-1305', 'T6', 'BAPRMM7', 'Retail Management', 'BAPROM7', 'Facilities Management', 3, 2.25),
  ('DEMO-23-1305', 'T6', 'BAEL106', 'Services Marketing', 'BAEL109', 'Enterprise Resource Planning', 3, 1.75),
  ('DEMO-23-1305', 'T6', 'BAEL107', 'Franchising', 'BAEL110', 'Marketing Management', 3, 2.00),
  ('DEMO-23-1306', 'T3', 'BAPRMM1', 'Professional Salesmanship', 'BAPROM1', 'Environmental Management System', 3, 1.75),
  ('DEMO-23-1306', 'T4', 'BAPRMM3', 'Marketing Management', 'BAPROM2', 'Inventory Management and Control', 3, 2.25),
  ('DEMO-23-1306', 'T4', 'BAPRMM4', 'Distribution Management', 'BAPROM3', 'Project Management', 3, 2.25),
  ('DEMO-23-1306', 'T5', 'BAPRMM2', 'Marketing Research', 'BAPROM4', 'Costing and Pricing', 3, 2.25),
  ('DEMO-23-1306', 'T5', 'BAPRMM8', 'Pricing Strategy', 'BAPROM5', 'Logistics Management', 3, 2.50),
  ('DEMO-23-1306', 'T5', 'BAEL105', 'Environmental Marketing', 'BAEL108', 'Management Information System', 3, 2.50),
  ('DEMO-23-1306', 'T6', 'BAPRMM6', 'Product Management', 'BAPROM6', 'Productivity and Quality Tools', 3, 2.75),
  ('DEMO-23-1306', 'T6', 'BAPRMM7', 'Retail Management', 'BAPROM7', 'Facilities Management', 3, 2.75),
  ('DEMO-23-1306', 'T6', 'BAEL106', 'Services Marketing', 'BAEL109', 'Enterprise Resource Planning', 3, 2.25),
  ('DEMO-23-1306', 'T6', 'BAEL107', 'Franchising', 'BAEL110', 'Marketing Management', 3, 2.50),
  ('DEMO-23-1307', 'T3', 'BAPRMM1', 'Professional Salesmanship', 'BAPROM1', 'Environmental Management System', 3, 1.25),
  ('DEMO-23-1307', 'T5', 'BAPRMM2', 'Marketing Research', 'BAPROM4', 'Costing and Pricing', 3, 1.50),
  ('DEMO-23-1307', 'T5', 'BAPRMM8', 'Pricing Strategy', 'BAPROM5', 'Logistics Management', 3, 1.50),
  ('DEMO-23-1307', 'T5', 'BAEL105', 'Environmental Marketing', 'BAEL108', 'Management Information System', 3, 1.50),
  ('DEMO-23-1307', 'T6', 'BAPRMM6', 'Product Management', 'BAPROM6', 'Productivity and Quality Tools', 3, 1.50),
  ('DEMO-23-1307', 'T6', 'BAPRMM7', 'Retail Management', 'BAPROM7', 'Facilities Management', 3, 1.50),
  ('DEMO-23-1307', 'T6', 'BAEL106', 'Services Marketing', 'BAEL109', 'Enterprise Resource Planning', 3, 1.25),
  ('DEMO-23-1307', 'T6', 'BAEL107', 'Franchising', 'BAEL110', 'Marketing Management', 3, 1.50),
  ('DEMO-24-1308', 'T5', 'BAPRMM1', 'Professional Salesmanship', 'BAPROM1', 'Environmental Management System', 3, 2.00),
  ('DEMO-24-1308', 'T6', 'BAPRMM3', 'Marketing Management', 'BAPROM2', 'Inventory Management and Control', 3, 1.75),
  ('DEMO-24-1308', 'T6', 'BAPRMM4', 'Distribution Management', 'BAPROM3', 'Project Management', 3, 1.50),
  ('DEMO-24-1309', 'T5', 'BAPRMM1', 'Professional Salesmanship', 'BAPROM1', 'Environmental Management System', 3, 1.25),
  ('DEMO-24-1309', 'T6', 'BAPRMM3', 'Marketing Management', 'BAPROM2', 'Inventory Management and Control', 3, 1.25),
  ('DEMO-24-1309', 'T6', 'BAPRMM4', 'Distribution Management', 'BAPROM3', 'Project Management', 3, 1.00),
  ('DEMO-24-1310', 'T5', 'BAPRMM1', 'Professional Salesmanship', 'BAPROM1', 'Environmental Management System', 3, 2.75),
  ('DEMO-24-1310', 'T6', 'BAPRMM3', 'Marketing Management', 'BAPROM2', 'Inventory Management and Control', 3, 5.00),
  ('DEMO-24-1310', 'T6', 'BAPRMM4', 'Distribution Management', 'BAPROM3', 'Project Management', 3, 2.50);

-- 0c. New subject records (174): 22 missing T4 records (3 students) and 152 T7 records (33 students). Codes, titles and units
--     exactly as in the 2022 curriculum; grades fictional (rule in the header); all 'Academic', not test, remarks Passed.
CREATE TEMP TABLE aei_t7_insert (student_number VARCHAR(20), term_code VARCHAR(10), subject_code VARCHAR(12), subject_title VARCHAR(120),
  units SMALLINT, grade NUMERIC(3,2), PRIMARY KEY (student_number, subject_code)) ON COMMIT DROP;
INSERT INTO aei_t7_insert VALUES
  ('DEMO-23-1101', 'T7', 'CAPSTR2', 'Capstone Project and Research 2', 3, 1.00),
  ('DEMO-23-1101', 'T7', 'GEL3000', 'Interdisciplinary Elective 3', 3, 1.00),
  ('DEMO-23-1101', 'T7', 'GENED08', 'Ethics', 3, 1.00),
  ('DEMO-23-1101', 'T7', 'INFSEC2', 'Information Assurance and Security 2', 3, 1.00),
  ('DEMO-23-1101', 'T7', 'ITELEC4', 'IT Professional Elective 4', 3, 1.00),
  ('DEMO-23-1102', 'T7', 'COMM107', 'Communication Management', 3, 1.25),
  ('DEMO-23-1102', 'T7', 'COMM113', 'Knowledge Management', 3, 1.25),
  ('DEMO-23-1102', 'T7', 'COMM134', 'Communication in the ASEAN Setting', 3, 1.25),
  ('DEMO-23-1102', 'T7', 'COMM199', 'Thesis 2', 3, 1.25),
  ('DEMO-23-1102', 'T7', 'COMSH04', 'SocSci/Humanities Elective 4', 3, 1.25),
  ('DEMO-23-1102', 'T7', 'COMSH05', 'SocSci/Humanities Elective 5', 3, 1.25),
  ('DEMO-23-1103', 'T7', 'COMM107', 'Communication Management', 3, 1.25),
  ('DEMO-23-1103', 'T7', 'COMM113', 'Knowledge Management', 3, 1.25),
  ('DEMO-23-1103', 'T7', 'COMM134', 'Communication in the ASEAN Setting', 3, 1.25),
  ('DEMO-23-1103', 'T7', 'COMM199', 'Thesis 2', 3, 1.25),
  ('DEMO-23-1103', 'T7', 'COMSH04', 'SocSci/Humanities Elective 4', 3, 1.50),
  ('DEMO-23-1103', 'T7', 'COMSH05', 'SocSci/Humanities Elective 5', 3, 1.50),
  ('DEMO-23-1104', 'T7', 'COMM107', 'Communication Management', 3, 1.50),
  ('DEMO-23-1104', 'T7', 'COMM113', 'Knowledge Management', 3, 1.50),
  ('DEMO-23-1104', 'T7', 'COMM134', 'Communication in the ASEAN Setting', 3, 1.50),
  ('DEMO-23-1104', 'T7', 'COMM199', 'Thesis 2', 3, 1.50),
  ('DEMO-23-1104', 'T7', 'COMSH04', 'SocSci/Humanities Elective 4', 3, 1.50),
  ('DEMO-23-1104', 'T7', 'COMSH05', 'SocSci/Humanities Elective 5', 3, 1.50),
  ('DEMO-23-1105', 'T7', 'COMM107', 'Communication Management', 3, 2.00),
  ('DEMO-23-1105', 'T7', 'COMM113', 'Knowledge Management', 3, 2.00),
  ('DEMO-23-1105', 'T7', 'COMM134', 'Communication in the ASEAN Setting', 3, 2.00),
  ('DEMO-23-1105', 'T7', 'COMM199', 'Thesis 2', 3, 2.00),
  ('DEMO-23-1105', 'T7', 'COMSH04', 'SocSci/Humanities Elective 4', 3, 2.00),
  ('DEMO-23-1105', 'T7', 'COMSH05', 'SocSci/Humanities Elective 5', 3, 2.00),
  ('DEMO-23-1106', 'T7', 'COMM107', 'Communication Management', 3, 2.50),
  ('DEMO-23-1106', 'T7', 'COMM113', 'Knowledge Management', 3, 2.50),
  ('DEMO-23-1106', 'T7', 'COMM134', 'Communication in the ASEAN Setting', 3, 2.50),
  ('DEMO-23-1106', 'T7', 'COMM199', 'Thesis 2', 3, 2.50),
  ('DEMO-23-1106', 'T7', 'COMSH04', 'SocSci/Humanities Elective 4', 3, 2.75),
  ('DEMO-23-1106', 'T7', 'COMSH05', 'SocSci/Humanities Elective 5', 3, 2.75),
  ('DEMO-23-1107', 'T4', 'COMM105', 'Communication Media Laws and Ethics', 3, 1.25),
  ('DEMO-23-1107', 'T4', 'COMM111', 'Development Communication', 3, 1.25),
  ('DEMO-23-1107', 'T4', 'COMM121', 'Journalism Principles and Practices', 3, 1.25),
  ('DEMO-23-1107', 'T4', 'COMM132', 'Political Economy of Communication', 3, 1.25),
  ('DEMO-23-1107', 'T4', 'GENED02', 'Readings in Philippine History', 3, 1.25),
  ('DEMO-23-1107', 'T4', 'GENED06', 'Art Appreciation', 3, 1.25),
  ('DEMO-23-1107', 'T4', 'PFIT300', 'Swimming', 2, 1.25),
  ('DEMO-23-1107', 'T7', 'COMM107', 'Communication Management', 3, 1.25),
  ('DEMO-23-1107', 'T7', 'COMM113', 'Knowledge Management', 3, 1.25),
  ('DEMO-23-1107', 'T7', 'COMM134', 'Communication in the ASEAN Setting', 3, 1.25),
  ('DEMO-23-1107', 'T7', 'COMM199', 'Thesis 2', 3, 1.25),
  ('DEMO-23-1107', 'T7', 'COMSH04', 'SocSci/Humanities Elective 4', 3, 1.25),
  ('DEMO-23-1107', 'T7', 'COMSH05', 'SocSci/Humanities Elective 5', 3, 1.25),
  ('DEMO-23-1201', 'T7', 'CAPSTR2', 'Capstone Project and Research 2', 3, 1.00),
  ('DEMO-23-1201', 'T7', 'GEL3000', 'Interdisciplinary Elective 3', 3, 1.00),
  ('DEMO-23-1201', 'T7', 'GENED08', 'Ethics', 3, 1.00),
  ('DEMO-23-1201', 'T7', 'INFSEC2', 'Information Assurance and Security 2', 3, 1.00),
  ('DEMO-23-1201', 'T7', 'ITELEC4', 'IT Professional Elective 4', 3, 1.00),
  ('DEMO-23-1202', 'T7', 'CAPSTR2', 'Capstone Project and Research 2', 3, 1.25),
  ('DEMO-23-1202', 'T7', 'GEL3000', 'Interdisciplinary Elective 3', 3, 1.50),
  ('DEMO-23-1202', 'T7', 'GENED08', 'Ethics', 3, 1.50),
  ('DEMO-23-1202', 'T7', 'INFSEC2', 'Information Assurance and Security 2', 3, 1.25),
  ('DEMO-23-1202', 'T7', 'ITELEC4', 'IT Professional Elective 4', 3, 1.25),
  ('DEMO-23-1203', 'T7', 'CAPSTR2', 'Capstone Project and Research 2', 3, 1.50),
  ('DEMO-23-1203', 'T7', 'GEL3000', 'Interdisciplinary Elective 3', 3, 1.25),
  ('DEMO-23-1203', 'T7', 'GENED08', 'Ethics', 3, 1.25),
  ('DEMO-23-1203', 'T7', 'INFSEC2', 'Information Assurance and Security 2', 3, 1.50),
  ('DEMO-23-1203', 'T7', 'ITELEC4', 'IT Professional Elective 4', 3, 1.50),
  ('DEMO-23-1204', 'T7', 'CAPSTR2', 'Capstone Project and Research 2', 3, 1.50),
  ('DEMO-23-1204', 'T7', 'GEL3000', 'Interdisciplinary Elective 3', 3, 1.50),
  ('DEMO-23-1204', 'T7', 'GENED08', 'Ethics', 3, 1.50),
  ('DEMO-23-1204', 'T7', 'INFSEC2', 'Information Assurance and Security 2', 3, 1.50),
  ('DEMO-23-1204', 'T7', 'ITELEC4', 'IT Professional Elective 4', 3, 1.50),
  ('DEMO-23-1205', 'T7', 'CAPSTR2', 'Capstone Project and Research 2', 3, 2.00),
  ('DEMO-23-1205', 'T7', 'GEL3000', 'Interdisciplinary Elective 3', 3, 2.50),
  ('DEMO-23-1205', 'T7', 'GENED08', 'Ethics', 3, 2.50),
  ('DEMO-23-1205', 'T7', 'INFSEC2', 'Information Assurance and Security 2', 3, 2.00),
  ('DEMO-23-1205', 'T7', 'ITELEC4', 'IT Professional Elective 4', 3, 2.00),
  ('DEMO-23-1206', 'T7', 'CAPSTR2', 'Capstone Project and Research 2', 3, 2.50),
  ('DEMO-23-1206', 'T7', 'GEL3000', 'Interdisciplinary Elective 3', 3, 2.50),
  ('DEMO-23-1206', 'T7', 'GENED08', 'Ethics', 3, 2.50),
  ('DEMO-23-1206', 'T7', 'INFSEC2', 'Information Assurance and Security 2', 3, 2.50),
  ('DEMO-23-1206', 'T7', 'ITELEC4', 'IT Professional Elective 4', 3, 2.50),
  ('DEMO-23-1207', 'T4', 'ADVDBMS', 'Advance Database System', 3, 1.50),
  ('DEMO-23-1207', 'T4', 'EVTPROG', 'Event-driven Programming', 3, 1.50),
  ('DEMO-23-1207', 'T4', 'GENED02', 'Readings in Philippine History', 3, 1.25),
  ('DEMO-23-1207', 'T4', 'GENED06', 'Art Appreciation', 3, 1.25),
  ('DEMO-23-1207', 'T4', 'NETCOM2', 'Networking and Communication 2', 3, 1.50),
  ('DEMO-23-1207', 'T4', 'OBJPROG', 'Object-Oriented Programming', 3, 1.50),
  ('DEMO-23-1207', 'T4', 'PFIT300', 'Swimming', 2, 1.25),
  ('DEMO-23-1207', 'T4', 'SOCPROF', 'Social and Professional Issues', 3, 1.50),
  ('DEMO-23-1207', 'T7', 'CAPSTR2', 'Capstone Project and Research 2', 3, 1.50),
  ('DEMO-23-1207', 'T7', 'GEL3000', 'Interdisciplinary Elective 3', 3, 1.50),
  ('DEMO-23-1207', 'T7', 'GENED08', 'Ethics', 3, 1.50),
  ('DEMO-23-1207', 'T7', 'INFSEC2', 'Information Assurance and Security 2', 3, 1.50),
  ('DEMO-23-1207', 'T7', 'ITELEC4', 'IT Professional Elective 4', 3, 1.50),
  ('DEMO-23-1301', 'T7', 'BACORE4', 'Good Governance and Social Responsibilities', 3, 1.25),
  ('DEMO-23-1301', 'T7', 'BACORE8', 'Thesis or Feasibility Study', 3, 1.25),
  ('DEMO-23-1301', 'T7', 'BAPROM8', 'Special Topics in Operations Management', 3, 1.25),
  ('DEMO-23-1301', 'T7', 'GENED08', 'Ethics', 3, 1.50),
  ('DEMO-23-1302', 'T7', 'BACORE4', 'Good Governance and Social Responsibilities', 3, 1.25),
  ('DEMO-23-1302', 'T7', 'BACORE8', 'Thesis or Feasibility Study', 3, 1.25),
  ('DEMO-23-1302', 'T7', 'BAPROM8', 'Special Topics in Operations Management', 3, 1.25),
  ('DEMO-23-1302', 'T7', 'GENED08', 'Ethics', 3, 1.00),
  ('DEMO-23-1303', 'T7', 'BACORE4', 'Good Governance and Social Responsibilities', 3, 1.50),
  ('DEMO-23-1303', 'T7', 'BACORE8', 'Thesis or Feasibility Study', 3, 1.50),
  ('DEMO-23-1303', 'T7', 'BAPROM8', 'Special Topics in Operations Management', 3, 1.50),
  ('DEMO-23-1303', 'T7', 'GENED08', 'Ethics', 3, 1.50),
  ('DEMO-23-1304', 'T7', 'BACORE4', 'Good Governance and Social Responsibilities', 3, 1.50),
  ('DEMO-23-1304', 'T7', 'BACORE8', 'Thesis or Feasibility Study', 3, 1.50),
  ('DEMO-23-1304', 'T7', 'BAPROM8', 'Special Topics in Operations Management', 3, 1.50),
  ('DEMO-23-1304', 'T7', 'GENED08', 'Ethics', 3, 1.75),
  ('DEMO-23-1305', 'T7', 'BACORE4', 'Good Governance and Social Responsibilities', 3, 2.25),
  ('DEMO-23-1305', 'T7', 'BACORE8', 'Thesis or Feasibility Study', 3, 2.25),
  ('DEMO-23-1305', 'T7', 'BAPROM8', 'Special Topics in Operations Management', 3, 2.25),
  ('DEMO-23-1305', 'T7', 'GENED08', 'Ethics', 3, 2.00),
  ('DEMO-23-1306', 'T7', 'BACORE4', 'Good Governance and Social Responsibilities', 3, 2.50),
  ('DEMO-23-1306', 'T7', 'BACORE8', 'Thesis or Feasibility Study', 3, 2.50),
  ('DEMO-23-1306', 'T7', 'BAPROM8', 'Special Topics in Operations Management', 3, 2.50),
  ('DEMO-23-1306', 'T7', 'GENED08', 'Ethics', 3, 2.75),
  ('DEMO-23-1307', 'T4', 'BACORE5', 'Human Resource Management', 3, 1.50),
  ('DEMO-23-1307', 'T4', 'BAPROM2', 'Inventory Management and Control', 3, 1.50),
  ('DEMO-23-1307', 'T4', 'BAPROM3', 'Project Management', 3, 1.50),
  ('DEMO-23-1307', 'T4', 'GEL2000', 'Interdisciplinary Elective 2', 3, 1.50),
  ('DEMO-23-1307', 'T4', 'GENED02', 'Readings in Philippine History', 3, 1.50),
  ('DEMO-23-1307', 'T4', 'GENED07', 'Science, Technology, and Society', 3, 1.50),
  ('DEMO-23-1307', 'T4', 'PFIT400', 'Menu of Courses', 2, 1.50),
  ('DEMO-23-1307', 'T7', 'BACORE4', 'Good Governance and Social Responsibilities', 3, 1.50),
  ('DEMO-23-1307', 'T7', 'BACORE8', 'Thesis or Feasibility Study', 3, 1.50),
  ('DEMO-23-1307', 'T7', 'BAPROM8', 'Special Topics in Operations Management', 3, 1.50),
  ('DEMO-23-1307', 'T7', 'GENED08', 'Ethics', 3, 1.50),
  ('DEMO-23-1401', 'T7', 'CMPLDSN', 'Principles of Compiler Design', 3, 1.25),
  ('DEMO-23-1401', 'T7', 'CSELEC3', 'CS Professional Elective 3', 3, 1.25),
  ('DEMO-23-1401', 'T7', 'CSTHES2', 'CS Thesis Writing 2', 3, 1.25),
  ('DEMO-23-1401', 'T7', 'GEL3000', 'Interdisciplinary Elective 3', 3, 1.00),
  ('DEMO-23-1401', 'T7', 'GENED08', 'Ethics', 3, 1.00),
  ('DEMO-23-1402', 'T7', 'CMPLDSN', 'Principles of Compiler Design', 3, 1.50),
  ('DEMO-23-1402', 'T7', 'CSELEC3', 'CS Professional Elective 3', 3, 1.50),
  ('DEMO-23-1402', 'T7', 'CSTHES2', 'CS Thesis Writing 2', 3, 1.50),
  ('DEMO-23-1402', 'T7', 'GEL3000', 'Interdisciplinary Elective 3', 3, 1.25),
  ('DEMO-23-1402', 'T7', 'GENED08', 'Ethics', 3, 1.25),
  ('DEMO-23-1403', 'T7', 'CMPLDSN', 'Principles of Compiler Design', 3, 2.75),
  ('DEMO-23-1403', 'T7', 'CSELEC3', 'CS Professional Elective 3', 3, 2.75),
  ('DEMO-23-1403', 'T7', 'CSTHES2', 'CS Thesis Writing 2', 3, 2.75),
  ('DEMO-23-1403', 'T7', 'GEL3000', 'Interdisciplinary Elective 3', 3, 2.25),
  ('DEMO-23-1403', 'T7', 'GENED08', 'Ethics', 3, 2.25),
  ('DEMO-23-1501', 'T7', 'GENED08', 'Ethics', 3, 1.50),
  ('DEMO-23-1501', 'T7', 'PHED122', 'Swimming and Aquatics', 3, 1.25),
  ('DEMO-23-1501', 'T7', 'PHED123', 'Major Elective 2: Arts in the K to 12 Curriculum', 3, 1.25),
  ('DEMO-23-1501', 'T7', 'PROFED11', 'Field Study 1 & 2', 6, 1.50),
  ('DEMO-23-1502', 'T7', 'GENED08', 'Ethics', 3, 2.00),
  ('DEMO-23-1502', 'T7', 'PHED122', 'Swimming and Aquatics', 3, 2.00),
  ('DEMO-23-1502', 'T7', 'PHED123', 'Major Elective 2: Arts in the K to 12 Curriculum', 3, 2.00),
  ('DEMO-23-1502', 'T7', 'PROFED11', 'Field Study 1 & 2', 6, 2.00),
  ('DEMO-23-1503', 'T7', 'GENED08', 'Ethics', 3, 2.75),
  ('DEMO-23-1503', 'T7', 'PHED122', 'Swimming and Aquatics', 3, 2.75),
  ('DEMO-23-1503', 'T7', 'PHED123', 'Major Elective 2: Arts in the K to 12 Curriculum', 3, 2.75),
  ('DEMO-23-1503', 'T7', 'PROFED11', 'Field Study 1 & 2', 6, 2.75),
  ('DEMO-23-1601', 'T7', 'GENED08', 'Ethics', 3, 1.25),
  ('DEMO-23-1601', 'T7', 'MATH120', 'Assessment and Evaluation in Mathematics', 3, 1.25),
  ('DEMO-23-1601', 'T7', 'PROFED11', 'Field Study 1 & 2', 6, 1.25),
  ('DEMO-23-1602', 'T7', 'GENED08', 'Ethics', 3, 1.50),
  ('DEMO-23-1602', 'T7', 'MATH120', 'Assessment and Evaluation in Mathematics', 3, 1.50),
  ('DEMO-23-1602', 'T7', 'PROFED11', 'Field Study 1 & 2', 6, 1.50),
  ('DEMO-23-1603', 'T7', 'GENED08', 'Ethics', 3, 2.50),
  ('DEMO-23-1603', 'T7', 'MATH120', 'Assessment and Evaluation in Mathematics', 3, 2.50),
  ('DEMO-23-1603', 'T7', 'PROFED11', 'Field Study 1 & 2', 6, 2.50),
  ('DEMO-23-1701', 'T7', 'GEL3000', 'Interdisciplinary Elective 3', 3, 1.50),
  ('DEMO-23-1701', 'T7', 'PHYSI11', 'General Physics', 5, 1.50),
  ('DEMO-23-1701', 'T7', 'PSYC114', 'Research Methods in Psychology II', 3, 1.25),
  ('DEMO-23-1701', 'T7', 'PSYC115', 'Cognitive Psychology', 3, 1.25),
  ('DEMO-23-1702', 'T7', 'GEL3000', 'Interdisciplinary Elective 3', 3, 1.75),
  ('DEMO-23-1702', 'T7', 'PHYSI11', 'General Physics', 5, 1.75),
  ('DEMO-23-1702', 'T7', 'PSYC114', 'Research Methods in Psychology II', 3, 2.00),
  ('DEMO-23-1702', 'T7', 'PSYC115', 'Cognitive Psychology', 3, 2.00),
  ('DEMO-23-1703', 'T7', 'GEL3000', 'Interdisciplinary Elective 3', 3, 2.75),
  ('DEMO-23-1703', 'T7', 'PHYSI11', 'General Physics', 5, 2.75),
  ('DEMO-23-1703', 'T7', 'PSYC114', 'Research Methods in Psychology II', 3, 2.50),
  ('DEMO-23-1703', 'T7', 'PSYC115', 'Cognitive Psychology', 3, 2.50);

-- 0d. 2022 curriculum layout T1-T7 of the seven programs (NSTP left out: BSIT, BSBA-OM and BACOM demo students have no NSTP
--     records). Used only by the final check: afterwards every 4th-year student must have exactly these subjects.
CREATE TEMP TABLE aei_t7_curriculum (program VARCHAR(20), term_code VARCHAR(10), subject_code VARCHAR(12), units SMALLINT,
  classification VARCHAR(5), PRIMARY KEY (program, subject_code)) ON COMMIT DROP;
INSERT INTO aei_t7_curriculum VALUES
  ('BACOM', 'T1', 'COMM101', 3, 'Major'),
  ('BACOM', 'T1', 'GENED01', 3, 'Minor'),
  ('BACOM', 'T1', 'GENED05', 3, 'Minor'),
  ('BACOM', 'T1', 'PFIT100', 2, 'Minor'),
  ('BACOM', 'T2', 'COMM102', 3, 'Major'),
  ('BACOM', 'T2', 'GENED04', 3, 'Minor'),
  ('BACOM', 'T2', 'PFIT200', 2, 'Minor'),
  ('BACOM', 'T3', 'COMM104', 3, 'Major'),
  ('BACOM', 'T3', 'COMM131', 3, 'Major'),
  ('BACOM', 'T3', 'GEL1000', 3, 'Minor'),
  ('BACOM', 'T3', 'GENED07', 3, 'Minor'),
  ('BACOM', 'T3', 'PFIT400', 2, 'Minor'),
  ('BACOM', 'T3', 'RIZLW01', 3, 'Minor'),
  ('BACOM', 'T4', 'COMM105', 3, 'Major'),
  ('BACOM', 'T4', 'COMM111', 3, 'Major'),
  ('BACOM', 'T4', 'COMM121', 3, 'Major'),
  ('BACOM', 'T4', 'COMM132', 3, 'Major'),
  ('BACOM', 'T4', 'GENED02', 3, 'Minor'),
  ('BACOM', 'T4', 'GENED06', 3, 'Minor'),
  ('BACOM', 'T4', 'PFIT300', 2, 'Minor'),
  ('BACOM', 'T5', 'COMM103', 3, 'Major'),
  ('BACOM', 'T5', 'COMM112', 3, 'Major'),
  ('BACOM', 'T5', 'COMM122', 3, 'Major'),
  ('BACOM', 'T5', 'COMSH01', 3, 'Minor'),
  ('BACOM', 'T5', 'COMSH02', 3, 'Minor'),
  ('BACOM', 'T5', 'GEL2000', 3, 'Minor'),
  ('BACOM', 'T6', 'COMM106', 3, 'Major'),
  ('BACOM', 'T6', 'COMM123', 3, 'Major'),
  ('BACOM', 'T6', 'COMM133', 3, 'Major'),
  ('BACOM', 'T6', 'COMM198', 3, 'Major'),
  ('BACOM', 'T6', 'COMSH03', 3, 'Minor'),
  ('BACOM', 'T6', 'GEL3000', 3, 'Minor'),
  ('BACOM', 'T6', 'GENED03', 3, 'Minor'),
  ('BACOM', 'T7', 'COMM107', 3, 'Major'),
  ('BACOM', 'T7', 'COMM113', 3, 'Major'),
  ('BACOM', 'T7', 'COMM134', 3, 'Major'),
  ('BACOM', 'T7', 'COMM199', 3, 'Major'),
  ('BACOM', 'T7', 'COMSH04', 3, 'Minor'),
  ('BACOM', 'T7', 'COMSH05', 3, 'Minor'),
  ('BSBA-OM', 'T1', 'GENED04', 3, 'Minor'),
  ('BSBA-OM', 'T1', 'GENED05', 3, 'Minor'),
  ('BSBA-OM', 'T1', 'PFIT100', 2, 'Minor'),
  ('BSBA-OM', 'T2', 'BACORE1', 3, 'Major'),
  ('BSBA-OM', 'T2', 'GENED01', 3, 'Minor'),
  ('BSBA-OM', 'T2', 'PFIT200', 2, 'Minor'),
  ('BSBA-OM', 'T3', 'BACORE2', 3, 'Major'),
  ('BSBA-OM', 'T3', 'BACORE3', 3, 'Major'),
  ('BSBA-OM', 'T3', 'BAPROM1', 3, 'Major'),
  ('BSBA-OM', 'T3', 'GEL1000', 3, 'Minor'),
  ('BSBA-OM', 'T3', 'GENED06', 3, 'Minor'),
  ('BSBA-OM', 'T3', 'PFIT300', 2, 'Minor'),
  ('BSBA-OM', 'T3', 'RIZLW01', 3, 'Minor'),
  ('BSBA-OM', 'T4', 'BACORE5', 3, 'Major'),
  ('BSBA-OM', 'T4', 'BAPROM2', 3, 'Major'),
  ('BSBA-OM', 'T4', 'BAPROM3', 3, 'Major'),
  ('BSBA-OM', 'T4', 'GEL2000', 3, 'Minor'),
  ('BSBA-OM', 'T4', 'GENED02', 3, 'Minor'),
  ('BSBA-OM', 'T4', 'GENED07', 3, 'Minor'),
  ('BSBA-OM', 'T4', 'PFIT400', 2, 'Minor'),
  ('BSBA-OM', 'T5', 'BACORE6', 3, 'Major'),
  ('BSBA-OM', 'T5', 'BAEL101', 3, 'Major'),
  ('BSBA-OM', 'T5', 'BAEL108', 3, 'Major'),
  ('BSBA-OM', 'T5', 'BAPROM4', 3, 'Major'),
  ('BSBA-OM', 'T5', 'BAPROM5', 3, 'Major'),
  ('BSBA-OM', 'T5', 'CBMEC10', 3, 'Major'),
  ('BSBA-OM', 'T5', 'GENED03', 3, 'Minor'),
  ('BSBA-OM', 'T6', 'BACORE7', 3, 'Major'),
  ('BSBA-OM', 'T6', 'BAEL109', 3, 'Major'),
  ('BSBA-OM', 'T6', 'BAEL110', 3, 'Major'),
  ('BSBA-OM', 'T6', 'BAPROM6', 3, 'Major'),
  ('BSBA-OM', 'T6', 'BAPROM7', 3, 'Major'),
  ('BSBA-OM', 'T6', 'CBMEC20', 3, 'Major'),
  ('BSBA-OM', 'T6', 'GEL3000', 3, 'Minor'),
  ('BSBA-OM', 'T7', 'BACORE4', 3, 'Major'),
  ('BSBA-OM', 'T7', 'BACORE8', 3, 'Major'),
  ('BSBA-OM', 'T7', 'BAPROM8', 3, 'Major'),
  ('BSBA-OM', 'T7', 'GENED08', 3, 'Minor'),
  ('BSCS', 'T1', 'FUNPROG', 3, 'Major'),
  ('BSCS', 'T1', 'GENED01', 3, 'Minor'),
  ('BSCS', 'T1', 'GENED04', 3, 'Minor'),
  ('BSCS', 'T1', 'INTCOMP', 3, 'Major'),
  ('BSCS', 'T1', 'PFIT100', 2, 'Minor'),
  ('BSCS', 'T2', 'GENED05', 3, 'Minor'),
  ('BSCS', 'T2', 'IMDPROG', 3, 'Major'),
  ('BSCS', 'T2', 'NETCOM1', 3, 'Major'),
  ('BSCS', 'T2', 'PFIT200', 2, 'Minor'),
  ('BSCS', 'T2', 'WEBTEC1', 3, 'Major'),
  ('BSCS', 'T3', 'DATASTR', 3, 'Major'),
  ('BSCS', 'T3', 'DSCSTR1', 3, 'Major'),
  ('BSCS', 'T3', 'GEL1000', 3, 'Minor'),
  ('BSCS', 'T3', 'GENED06', 3, 'Minor'),
  ('BSCS', 'T3', 'GENED07', 3, 'Minor'),
  ('BSCS', 'T3', 'INFMGMT', 3, 'Major'),
  ('BSCS', 'T3', 'PFIT400', 2, 'Minor'),
  ('BSCS', 'T3', 'RIZLW01', 3, 'Minor'),
  ('BSCS', 'T4', 'COMPARC', 3, 'Major'),
  ('BSCS', 'T4', 'DSCSTR2', 3, 'Major'),
  ('BSCS', 'T4', 'GENED02', 3, 'Minor'),
  ('BSCS', 'T4', 'HUMCOMP', 3, 'Major'),
  ('BSCS', 'T4', 'OBJPROG', 3, 'Major'),
  ('BSCS', 'T4', 'PFIT300', 2, 'Minor'),
  ('BSCS', 'T4', 'SANDSGN', 3, 'Major'),
  ('BSCS', 'T4', 'SOCPROF', 3, 'Major'),
  ('BSCS', 'T5', 'ALGCPLX', 3, 'Major'),
  ('BSCS', 'T5', 'APPDEVT', 3, 'Major'),
  ('BSCS', 'T5', 'CSELEC1', 3, 'Major'),
  ('BSCS', 'T5', 'GEL2000', 3, 'Minor'),
  ('BSCS', 'T5', 'GENED03', 3, 'Minor'),
  ('BSCS', 'T5', 'PROGLAN', 3, 'Major'),
  ('BSCS', 'T5', 'SOFTEN1', 3, 'Major'),
  ('BSCS', 'T6', 'ATMTLAN', 3, 'Major'),
  ('BSCS', 'T6', 'CSELEC2', 3, 'Major'),
  ('BSCS', 'T6', 'CSTHES1', 3, 'Major'),
  ('BSCS', 'T6', 'INFSEC1', 3, 'Major'),
  ('BSCS', 'T6', 'MATSTAT', 3, 'Major'),
  ('BSCS', 'T6', 'OPRSYST', 3, 'Major'),
  ('BSCS', 'T6', 'SOFTEN2', 3, 'Major'),
  ('BSCS', 'T7', 'CMPLDSN', 3, 'Major'),
  ('BSCS', 'T7', 'CSELEC3', 3, 'Major'),
  ('BSCS', 'T7', 'CSTHES2', 3, 'Major'),
  ('BSCS', 'T7', 'GEL3000', 3, 'Minor'),
  ('BSCS', 'T7', 'GENED08', 3, 'Minor'),
  ('BSED-MATH', 'T1', 'GENED01', 3, 'Minor'),
  ('BSED-MATH', 'T1', 'GENED05', 3, 'Minor'),
  ('BSED-MATH', 'T1', 'PFIT100', 2, 'Minor'),
  ('BSED-MATH', 'T1', 'PROFED01', 3, 'Minor'),
  ('BSED-MATH', 'T1', 'PROFED02', 3, 'Minor'),
  ('BSED-MATH', 'T2', 'GENED04', 3, 'Minor'),
  ('BSED-MATH', 'T2', 'PFIT200', 2, 'Minor'),
  ('BSED-MATH', 'T2', 'PROFED03', 3, 'Minor'),
  ('BSED-MATH', 'T2', 'PROFED04', 3, 'Minor'),
  ('BSED-MATH', 'T2', 'PROFED05', 3, 'Minor'),
  ('BSED-MATH', 'T3', 'GEL1000', 3, 'Minor'),
  ('BSED-MATH', 'T3', 'GENED07', 3, 'Minor'),
  ('BSED-MATH', 'T3', 'MATH101', 3, 'Major'),
  ('BSED-MATH', 'T3', 'MATH102', 3, 'Major'),
  ('BSED-MATH', 'T3', 'MATH103', 3, 'Major'),
  ('BSED-MATH', 'T3', 'MATH104', 3, 'Major'),
  ('BSED-MATH', 'T3', 'PFIT300', 2, 'Minor'),
  ('BSED-MATH', 'T3', 'PROFED06', 3, 'Minor'),
  ('BSED-MATH', 'T3', 'RIZLW01', 3, 'Minor'),
  ('BSED-MATH', 'T4', 'GENED02', 3, 'Minor'),
  ('BSED-MATH', 'T4', 'GENED06', 3, 'Minor'),
  ('BSED-MATH', 'T4', 'MATH105', 4, 'Major'),
  ('BSED-MATH', 'T4', 'MATH106', 3, 'Major'),
  ('BSED-MATH', 'T4', 'MATH107', 3, 'Major'),
  ('BSED-MATH', 'T4', 'MATH108', 3, 'Major'),
  ('BSED-MATH', 'T4', 'MATH109', 3, 'Major'),
  ('BSED-MATH', 'T4', 'PFIT400', 2, 'Minor'),
  ('BSED-MATH', 'T4', 'PROFED07', 3, 'Minor'),
  ('BSED-MATH', 'T5', 'GEL2000', 3, 'Minor'),
  ('BSED-MATH', 'T5', 'GENED03', 3, 'Minor'),
  ('BSED-MATH', 'T5', 'MATH110', 4, 'Major'),
  ('BSED-MATH', 'T5', 'MATH111', 3, 'Major'),
  ('BSED-MATH', 'T5', 'MATH112', 3, 'Major'),
  ('BSED-MATH', 'T5', 'MATH113', 3, 'Major'),
  ('BSED-MATH', 'T5', 'MATH114', 3, 'Major'),
  ('BSED-MATH', 'T5', 'PROFED08', 3, 'Minor'),
  ('BSED-MATH', 'T6', 'GEL3000', 3, 'Minor'),
  ('BSED-MATH', 'T6', 'MATH115', 3, 'Major'),
  ('BSED-MATH', 'T6', 'MATH116', 3, 'Major'),
  ('BSED-MATH', 'T6', 'MATH117', 4, 'Major'),
  ('BSED-MATH', 'T6', 'MATH118', 3, 'Major'),
  ('BSED-MATH', 'T6', 'MATH119', 3, 'Major'),
  ('BSED-MATH', 'T6', 'PROFED09', 3, 'Minor'),
  ('BSED-MATH', 'T6', 'PROFED10', 3, 'Minor'),
  ('BSED-MATH', 'T7', 'GENED08', 3, 'Minor'),
  ('BSED-MATH', 'T7', 'MATH120', 3, 'Major'),
  ('BSED-MATH', 'T7', 'PROFED11', 6, 'Minor'),
  ('BSED-PE', 'T1', 'GENED01', 3, 'Minor'),
  ('BSED-PE', 'T1', 'GENED05', 3, 'Minor'),
  ('BSED-PE', 'T1', 'PFIT100', 2, 'Minor'),
  ('BSED-PE', 'T1', 'PROFED01', 3, 'Minor'),
  ('BSED-PE', 'T1', 'PROFED02', 3, 'Minor'),
  ('BSED-PE', 'T2', 'GENED04', 3, 'Minor'),
  ('BSED-PE', 'T2', 'PFIT200', 2, 'Minor'),
  ('BSED-PE', 'T2', 'PROFED03', 3, 'Minor'),
  ('BSED-PE', 'T2', 'PROFED04', 3, 'Minor'),
  ('BSED-PE', 'T2', 'PROFED05', 3, 'Minor'),
  ('BSED-PE', 'T3', 'GEL1000', 3, 'Minor'),
  ('BSED-PE', 'T3', 'GENED07', 3, 'Minor'),
  ('BSED-PE', 'T3', 'PFIT300', 2, 'Minor'),
  ('BSED-PE', 'T3', 'PHED101', 3, 'Major'),
  ('BSED-PE', 'T3', 'PHED102', 3, 'Major'),
  ('BSED-PE', 'T3', 'PHED103', 3, 'Major'),
  ('BSED-PE', 'T3', 'PHED104', 3, 'Major'),
  ('BSED-PE', 'T3', 'PROFED06', 3, 'Minor'),
  ('BSED-PE', 'T3', 'RIZLW01', 3, 'Minor'),
  ('BSED-PE', 'T4', 'GENED02', 3, 'Minor'),
  ('BSED-PE', 'T4', 'GENED06', 3, 'Minor'),
  ('BSED-PE', 'T4', 'PFIT400', 2, 'Minor'),
  ('BSED-PE', 'T4', 'PHED105', 3, 'Major'),
  ('BSED-PE', 'T4', 'PHED106', 3, 'Major'),
  ('BSED-PE', 'T4', 'PHED107', 3, 'Major'),
  ('BSED-PE', 'T4', 'PHED108', 3, 'Major'),
  ('BSED-PE', 'T4', 'PHED109', 3, 'Major'),
  ('BSED-PE', 'T4', 'PROFED07', 3, 'Minor'),
  ('BSED-PE', 'T5', 'GEL2000', 3, 'Minor'),
  ('BSED-PE', 'T5', 'GENED03', 3, 'Minor'),
  ('BSED-PE', 'T5', 'PHED110', 3, 'Major'),
  ('BSED-PE', 'T5', 'PHED111', 3, 'Major'),
  ('BSED-PE', 'T5', 'PHED112', 3, 'Major'),
  ('BSED-PE', 'T5', 'PHED113', 3, 'Major'),
  ('BSED-PE', 'T5', 'PHED114', 3, 'Major'),
  ('BSED-PE', 'T5', 'PHED115', 3, 'Major'),
  ('BSED-PE', 'T5', 'PROFED08', 3, 'Minor'),
  ('BSED-PE', 'T6', 'GEL3000', 3, 'Minor'),
  ('BSED-PE', 'T6', 'PHED116', 3, 'Major'),
  ('BSED-PE', 'T6', 'PHED117', 3, 'Major'),
  ('BSED-PE', 'T6', 'PHED118', 3, 'Major'),
  ('BSED-PE', 'T6', 'PHED119', 3, 'Major'),
  ('BSED-PE', 'T6', 'PHED120', 3, 'Major'),
  ('BSED-PE', 'T6', 'PHED121', 3, 'Major'),
  ('BSED-PE', 'T6', 'PROFED09', 3, 'Minor'),
  ('BSED-PE', 'T6', 'PROFED10', 3, 'Minor'),
  ('BSED-PE', 'T7', 'GENED08', 3, 'Minor'),
  ('BSED-PE', 'T7', 'PHED122', 3, 'Major'),
  ('BSED-PE', 'T7', 'PHED123', 3, 'Major'),
  ('BSED-PE', 'T7', 'PROFED11', 6, 'Minor'),
  ('BSIT', 'T1', 'FUNPROG', 3, 'Major'),
  ('BSIT', 'T1', 'GENED01', 3, 'Minor'),
  ('BSIT', 'T1', 'GENED04', 3, 'Minor'),
  ('BSIT', 'T1', 'INTCOMP', 3, 'Major'),
  ('BSIT', 'T1', 'PFIT100', 2, 'Minor'),
  ('BSIT', 'T2', 'GENED05', 3, 'Minor'),
  ('BSIT', 'T2', 'IMDPROG', 3, 'Major'),
  ('BSIT', 'T2', 'MULTDSN', 3, 'Major'),
  ('BSIT', 'T2', 'PFIT200', 2, 'Minor'),
  ('BSIT', 'T2', 'WEBTEC1', 3, 'Major'),
  ('BSIT', 'T3', 'DATASTR', 3, 'Major'),
  ('BSIT', 'T3', 'DSCMATH', 3, 'Major'),
  ('BSIT', 'T3', 'GEL1000', 3, 'Minor'),
  ('BSIT', 'T3', 'GENED07', 3, 'Minor'),
  ('BSIT', 'T3', 'INFMGMT', 3, 'Major'),
  ('BSIT', 'T3', 'NETCOM1', 3, 'Major'),
  ('BSIT', 'T3', 'PFIT400', 2, 'Minor'),
  ('BSIT', 'T3', 'RIZLW01', 3, 'Minor'),
  ('BSIT', 'T4', 'ADVDBMS', 3, 'Major'),
  ('BSIT', 'T4', 'EVTPROG', 3, 'Major'),
  ('BSIT', 'T4', 'GENED02', 3, 'Minor'),
  ('BSIT', 'T4', 'GENED06', 3, 'Minor'),
  ('BSIT', 'T4', 'NETCOM2', 3, 'Major'),
  ('BSIT', 'T4', 'OBJPROG', 3, 'Major'),
  ('BSIT', 'T4', 'PFIT300', 2, 'Minor'),
  ('BSIT', 'T4', 'SOCPROF', 3, 'Major'),
  ('BSIT', 'T5', 'GEL2000', 3, 'Minor'),
  ('BSIT', 'T5', 'HUMCOMP', 3, 'Major'),
  ('BSIT', 'T5', 'INTPROG', 3, 'Major'),
  ('BSIT', 'T5', 'ITELEC1', 3, 'Major'),
  ('BSIT', 'T5', 'QUANMET', 3, 'Major'),
  ('BSIT', 'T5', 'SYSINTG', 3, 'Major'),
  ('BSIT', 'T6', 'APPDEVT', 3, 'Major'),
  ('BSIT', 'T6', 'CAPSTR1', 3, 'Major'),
  ('BSIT', 'T6', 'GENED03', 3, 'Minor'),
  ('BSIT', 'T6', 'INFSEC1', 3, 'Major'),
  ('BSIT', 'T6', 'ITELEC2', 3, 'Major'),
  ('BSIT', 'T6', 'ITELEC3', 3, 'Major'),
  ('BSIT', 'T6', 'PROJMIT', 3, 'Major'),
  ('BSIT', 'T7', 'CAPSTR2', 3, 'Major'),
  ('BSIT', 'T7', 'GEL3000', 3, 'Minor'),
  ('BSIT', 'T7', 'GENED08', 3, 'Minor'),
  ('BSIT', 'T7', 'INFSEC2', 3, 'Major'),
  ('BSIT', 'T7', 'ITELEC4', 3, 'Major'),
  ('BSPSY', 'T1', 'GENED01', 3, 'Minor'),
  ('BSPSY', 'T1', 'GENED05', 3, 'Minor'),
  ('BSPSY', 'T1', 'PFIT100', 2, 'Minor'),
  ('BSPSY', 'T1', 'PSYC101', 3, 'Major'),
  ('BSPSY', 'T2', 'GENED04', 3, 'Minor'),
  ('BSPSY', 'T2', 'PFIT200', 2, 'Minor'),
  ('BSPSY', 'T2', 'PSYC102', 5, 'Major'),
  ('BSPSY', 'T2', 'PSYC103', 3, 'Major'),
  ('BSPSY', 'T3', 'CHEMI11', 5, 'Minor'),
  ('BSPSY', 'T3', 'PFIT400', 2, 'Minor'),
  ('BSPSY', 'T3', 'PSYC104', 3, 'Major'),
  ('BSPSY', 'T3', 'PSYC105', 3, 'Major'),
  ('BSPSY', 'T3', 'PSYC106', 3, 'Major'),
  ('BSPSY', 'T3', 'RIZLW01', 3, 'Minor'),
  ('BSPSY', 'T4', 'GENED02', 3, 'Minor'),
  ('BSPSY', 'T4', 'GENED06', 3, 'Minor'),
  ('BSPSY', 'T4', 'GENED07', 3, 'Minor'),
  ('BSPSY', 'T4', 'PFIT300', 2, 'Minor'),
  ('BSPSY', 'T4', 'PSYC107', 5, 'Major'),
  ('BSPSY', 'T4', 'PSYC108', 3, 'Major'),
  ('BSPSY', 'T4', 'PSYC109', 3, 'Major'),
  ('BSPSY', 'T5', 'GEL1000', 3, 'Minor'),
  ('BSPSY', 'T5', 'PSYC110', 5, 'Major'),
  ('BSPSY', 'T5', 'PSYC111', 5, 'Major'),
  ('BSPSY', 'T5', 'PSYCEL1', 3, 'Major'),
  ('BSPSY', 'T5', 'ZOOLO11', 5, 'Minor'),
  ('BSPSY', 'T6', 'GEL2000', 3, 'Minor'),
  ('BSPSY', 'T6', 'GENED03', 3, 'Minor'),
  ('BSPSY', 'T6', 'HUMPA11', 5, 'Minor'),
  ('BSPSY', 'T6', 'PSYC112', 3, 'Major'),
  ('BSPSY', 'T6', 'PSYC113', 3, 'Major'),
  ('BSPSY', 'T6', 'PSYCEL2', 3, 'Major'),
  ('BSPSY', 'T7', 'GEL3000', 3, 'Minor'),
  ('BSPSY', 'T7', 'PHYSI11', 5, 'Minor'),
  ('BSPSY', 'T7', 'PSYC114', 3, 'Major'),
  ('BSPSY', 'T7', 'PSYC115', 3, 'Major');

-- 0e. Fingerprints of everything this script must NOT change, taken by one temporary function so the start and the
--     final check use exactly the same rules. Records are excluded only when they belong to one of the 36 students
--     (rows with an empty student_id are always included). Whole-table row counts are kept as well.
CREATE FUNCTION pg_temp.aei_t7_fingerprint(p_ids INTEGER[])
RETURNS TABLE (other_records TEXT, all_students TEXT, all_activities TEXT, all_users TEXT, all_terms TEXT,
               n_students BIGINT, n_records BIGINT, n_activities BIGINT, n_users BIGINT, n_terms BIGINT)
LANGUAGE sql STABLE AS $f$
  SELECT (SELECT md5(coalesce(string_agg(to_jsonb(r)::text, '|' ORDER BY r.record_id, to_jsonb(r)::text), ''))
            FROM subject_records r WHERE r.student_id IS NULL OR NOT (r.student_id = ANY (p_ids))),
         (SELECT md5(coalesce(string_agg(to_jsonb(s)::text, '|' ORDER BY s.student_id, to_jsonb(s)::text), '')) FROM students s),
         (SELECT md5(coalesce(string_agg(to_jsonb(a)::text, '|' ORDER BY a.activity_id, to_jsonb(a)::text), '')) FROM activities a),
         (SELECT md5(coalesce(string_agg(to_jsonb(u)::text, '|' ORDER BY u.user_id, to_jsonb(u)::text), '')) FROM users u),
         (SELECT md5(coalesce(string_agg(to_jsonb(t)::text, '|' ORDER BY t.term_id, to_jsonb(t)::text), '')) FROM academic_terms t),
         (SELECT count(*) FROM students), (SELECT count(*) FROM subject_records), (SELECT count(*) FROM activities),
         (SELECT count(*) FROM users), (SELECT count(*) FROM academic_terms)
$f$;
CREATE TEMP TABLE aei_t7_guard ON COMMIT DROP AS
SELECT ids.ids, f.*
  FROM (SELECT array_agg(s.student_id ORDER BY s.student_id) AS ids
          FROM students s JOIN aei_t7_students p ON p.student_number = s.student_number) ids
 CROSS JOIN LATERAL pg_temp.aei_t7_fingerprint(ids.ids) f;

-- 1. PREFLIGHT: stop (nothing changed) unless the database is exactly in the expected state
DO $$
DECLARE v_cnt INTEGER; v_list TEXT;
BEGIN
  IF to_regclass('aei_bak_202612_t7_records') IS NOT NULL OR to_regclass('aei_bak_202612_t7_students') IS NOT NULL THEN
    RAISE EXCEPTION 'STOP: a backup table aei_bak_202612_t7_* already exists (earlier run?). Check whether the completion was already done; if a backup is stale, rename or drop it deliberately, then run again.';
  END IF;

  -- the plan itself
  IF (SELECT count(*) FROM aei_t7_students) <> 36 OR (SELECT count(*) FROM aei_t7_students WHERE year_level = 4) <> 33
     OR (SELECT count(*) FROM aei_t7_rename) <> 77 OR (SELECT count(DISTINCT student_number) FROM aei_t7_rename) <> 10
     OR (SELECT count(*) FROM aei_t7_insert) <> 174 OR (SELECT count(*) FROM aei_t7_insert WHERE term_code = 'T7') <> 152
     OR (SELECT count(*) FROM aei_t7_insert WHERE term_code = 'T4') <> 22
     OR (SELECT count(DISTINCT student_number) FROM aei_t7_insert WHERE term_code = 'T7') <> 33
     OR EXISTS (SELECT 1 FROM aei_t7_rename GROUP BY student_number, new_code HAVING count(*) > 1)
     OR EXISTS (SELECT 1 FROM aei_t7_insert WHERE grade IS NULL OR grade NOT IN (1.00,1.25,1.50,1.75,2.00,2.25,2.50,2.75,3.00)
                 OR units IS NULL OR units < 1 OR units > 12) THEN
    RAISE EXCEPTION 'STOP: the planned lists are not 36 students / 77 corrections / 174 new records (152 T7, 22 T4) with valid grades.';
  END IF;

  SELECT count(DISTINCT term_code) INTO v_cnt FROM academic_terms WHERE term_code IN ('T1','T2','T3','T4','T5','T6','T7');
  IF v_cnt <> 7 THEN RAISE EXCEPTION 'STOP: terms T1-T7 not all found (found %).', v_cnt; END IF;

  SELECT count(*) INTO v_cnt FROM information_schema.columns
   WHERE table_schema = current_schema() AND table_name = 'subject_records'
     AND column_name IN ('subject_type', 'is_test', 'remarks', 'created_at', 'updated_at');
  IF v_cnt <> 5 THEN RAISE EXCEPTION 'STOP: subject_records lacks subject_type / is_test / remarks / created_at / updated_at.'; END IF;

  -- the 36 students: each exactly once, expected program / year level / name
  SELECT string_agg(p.student_number, ', ') INTO v_list FROM aei_t7_students p
   WHERE (SELECT count(*) FROM students s WHERE s.student_number = p.student_number) <> 1
      OR NOT EXISTS (SELECT 1 FROM students s WHERE s.student_number = p.student_number AND s.program = p.program
                       AND s.year_level = p.year_level AND s.last_name = p.last_name AND s.first_name = p.first_name);
  IF v_list IS NOT NULL THEN
    RAISE EXCEPTION 'STOP: these students are missing, duplicated or have another program / year level / name: % (DEMO-23-1101 must already be BSIT: apply 2026_12_demo_oliver_robles_bsit.sql first).', v_list;
  END IF;
  IF (SELECT count(*) FROM aei_t7_guard) <> 1 OR (SELECT cardinality(ids) FROM aei_t7_guard) IS DISTINCT FROM 36 THEN
    RAISE EXCEPTION 'STOP: could not take the integrity fingerprints.';
  END IF;
  SELECT string_agg(s.student_number, ', ') INTO v_list FROM students s
   WHERE s.year_level = 4 AND left(s.student_number COLLATE "C", 5) = 'DEMO-'   -- = LIKE 'DEMO-%'; COLLATE "C": works with a
                                                                             -- nondeterministic collation (Supabase aei_ci)
     AND NOT EXISTS (SELECT 1 FROM aei_t7_students p WHERE p.student_number = s.student_number);
  IF v_list IS NOT NULL THEN RAISE EXCEPTION 'STOP: 4th-year demo students not in this plan: %', v_list; END IF;

  -- their records: no empty values, exactly the expected counts / units / points, nothing in T7 or outside T1-T7
  IF EXISTS (SELECT 1 FROM subject_records r JOIN students s ON s.student_id = r.student_id
               JOIN aei_t7_students p ON p.student_number = s.student_number
              WHERE r.units IS NULL OR r.grade IS NULL OR r.subject_type IS NULL OR r.is_test IS NULL OR r.term_id IS NULL) THEN
    RAISE EXCEPTION 'STOP: some of their records have an empty units / grade / type / test flag / term.';
  END IF;
  SELECT string_agg(p.student_number || ' (' || coalesce(x.n, 0) || '/' || coalesce(x.u, 0) || '/' || coalesce(x.pts, 0) || ' expected '
                    || p.n_records || '/' || p.units || '/' || p.points || ')', ', ') INTO v_list
    FROM aei_t7_students p JOIN students s ON s.student_number = p.student_number
    LEFT JOIN LATERAL (SELECT count(*) AS n, sum(r.units) AS u, sum(r.units * r.grade) AS pts
                         FROM subject_records r WHERE r.student_id = s.student_id) x ON true
   WHERE x.n IS DISTINCT FROM p.n_records::bigint OR x.u IS DISTINCT FROM p.units::bigint OR x.pts IS DISTINCT FROM p.points;
  IF v_list IS NOT NULL THEN
    RAISE EXCEPTION 'STOP: these students'' records differ from the expected records / units / units x grade: %', v_list;
  END IF;
  IF EXISTS (SELECT 1 FROM subject_records r JOIN students s ON s.student_id = r.student_id
               JOIN aei_t7_students p ON p.student_number = s.student_number
               JOIN academic_terms t ON t.term_id = r.term_id
              WHERE t.term_code NOT IN ('T1','T2','T3','T4','T5','T6')) THEN
    RAISE EXCEPTION 'STOP: one of the 36 students already has a T7 record or a record outside T1-T6 (already done?). Nothing changed.';
  END IF;

  -- every record to correct exists exactly once, as expected
  SELECT string_agg(n.student_number || ' ' || n.old_code, ', ') INTO v_list FROM aei_t7_rename n
   WHERE (SELECT count(*) FROM subject_records r JOIN students s ON s.student_id = r.student_id
            JOIN academic_terms t ON t.term_id = r.term_id
           WHERE s.student_number = n.student_number AND r.subject_code = n.old_code AND t.term_code = n.term_code
             AND r.subject_title = n.old_title AND r.units = n.units AND r.grade = n.grade) <> 1
      OR (SELECT count(*) FROM subject_records r JOIN students s ON s.student_id = r.student_id
           WHERE s.student_number = n.student_number AND r.subject_code = n.old_code) <> 1;
  IF v_list IS NOT NULL THEN RAISE EXCEPTION 'STOP: these records to correct are missing, duplicated or differ: %', v_list; END IF;

  -- no new subject code exists yet for that student (in any term)
  SELECT string_agg(DISTINCT x.student_number || ' ' || x.code, ', ') INTO v_list FROM (
      SELECT student_number, new_code AS code FROM aei_t7_rename
      UNION ALL SELECT student_number, subject_code FROM aei_t7_insert) x
   WHERE EXISTS (SELECT 1 FROM subject_records r JOIN students s ON s.student_id = r.student_id
                  WHERE s.student_number = x.student_number AND r.subject_code = x.code);
  IF v_list IS NOT NULL THEN RAISE EXCEPTION 'STOP: these subjects already exist for the student: %', v_list; END IF;
END $$;

-- 2. Backups (new tables; CREATE TABLE fails as well if one exists, so old backups are never reused)
CREATE TABLE aei_bak_202612_t7_students AS
  SELECT s.* FROM students s JOIN aei_t7_students p ON p.student_number = s.student_number;
CREATE TABLE aei_bak_202612_t7_records AS
  SELECT r.* FROM subject_records r WHERE r.student_id IN (SELECT student_id FROM aei_bak_202612_t7_students);
ALTER TABLE aei_bak_202612_t7_students ENABLE ROW LEVEL SECURITY;
ALTER TABLE aei_bak_202612_t7_records  ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN   -- Supabase API roles (they exist only on Supabase)
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON aei_bak_202612_t7_students, aei_bak_202612_t7_records FROM anon, authenticated;
  END IF;
END $$;

-- 3. BSBA-OM: Marketing subject -> Operations Management subject (code and title only)
UPDATE subject_records r
   SET subject_code = n.new_code, subject_title = n.new_title, updated_at = CURRENT_TIMESTAMP
  FROM aei_t7_rename n, students s, academic_terms t
 WHERE s.student_number = n.student_number AND r.student_id = s.student_id
   AND t.term_code = n.term_code AND r.term_id = t.term_id AND r.subject_code = n.old_code;

-- 4. New records: missing T4 subjects and the T7 subjects
INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, subject_type, units, grade, remarks, is_test, created_at, updated_at)
SELECT s.student_id, t.term_id, i.subject_code, i.subject_title, 'Academic', i.units, i.grade, 'Passed', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
  FROM aei_t7_insert i
  JOIN students s ON s.student_number = i.student_number
  JOIN academic_terms t ON t.term_code = i.term_code;

-- 5. FINAL CHECK: any failure raises an error, so COMMIT below becomes a rollback and nothing is saved
DO $$
DECLARE v_cnt BIGINT; v_extra BIGINT; v_missing BIGINT; g aei_t7_guard%ROWTYPE; f RECORD;
BEGIN
  SELECT * INTO g FROM aei_t7_guard;

  IF (SELECT count(*) FROM aei_bak_202612_t7_students) <> 36
     OR (SELECT count(*) FROM aei_bak_202612_t7_records) <> (SELECT sum(n_records) FROM aei_t7_students) THEN
    RAISE EXCEPTION 'STOP (rolled back): the backups do not hold 36 students and their % records.', (SELECT sum(n_records) FROM aei_t7_students);
  END IF;

  -- (a) the 36 students' records = backup with the 77 corrections + the 174 planned records (both directions, duplicates counted)
  CREATE TEMP TABLE aei_t7_expected ON COMMIT DROP AS
    SELECT b.student_id, t.term_code::text AS term_code, coalesce(n.new_code, b.subject_code)::text AS subject_code,
           coalesce(n.new_title, b.subject_title)::text AS subject_title, b.subject_type::text AS subject_type,
           b.units::int AS units, b.grade::numeric AS grade, b.remarks::text AS remarks, b.is_test::int AS is_test
      FROM aei_bak_202612_t7_records b
      JOIN academic_terms t ON t.term_id = b.term_id
      JOIN students s ON s.student_id = b.student_id
      LEFT JOIN aei_t7_rename n ON n.student_number = s.student_number AND n.old_code = b.subject_code AND n.term_code = t.term_code
    UNION ALL
    SELECT s.student_id, i.term_code::text, i.subject_code::text, i.subject_title::text, 'Academic', i.units::int, i.grade::numeric, 'Passed', 0
      FROM aei_t7_insert i JOIN students s ON s.student_number = i.student_number;
  SELECT count(*) INTO v_extra FROM (
    SELECT r.student_id, t.term_code::text, r.subject_code::text, r.subject_title::text, r.subject_type::text, r.units::int, r.grade::numeric, r.remarks::text, r.is_test::int
      FROM subject_records r LEFT JOIN academic_terms t ON t.term_id = r.term_id
     WHERE r.student_id IN (SELECT student_id FROM aei_bak_202612_t7_students)
    EXCEPT ALL SELECT * FROM aei_t7_expected) x;
  SELECT count(*) INTO v_missing FROM (
    SELECT * FROM aei_t7_expected
    EXCEPT ALL
    SELECT r.student_id, t.term_code::text, r.subject_code::text, r.subject_title::text, r.subject_type::text, r.units::int, r.grade::numeric, r.remarks::text, r.is_test::int
      FROM subject_records r LEFT JOIN academic_terms t ON t.term_id = r.term_id
     WHERE r.student_id IN (SELECT student_id FROM aei_bak_202612_t7_students)) y;
  IF v_extra <> 0 OR v_missing <> 0 OR (SELECT count(*) FROM aei_t7_expected) <> (SELECT sum(n_records) FROM aei_t7_students) + 174 THEN
    RAISE EXCEPTION 'STOP (rolled back): the 36 students'' records differ from the plan (% unexpected or duplicate, % missing).', v_extra, v_missing;
  END IF;

  -- (b) every backed-up record keeps its id; only the 77 corrected ones differ, and only in code, title and updated_at
  SELECT count(*) INTO v_cnt FROM aei_bak_202612_t7_records b JOIN subject_records r ON r.record_id = b.record_id
   WHERE to_jsonb(r) = to_jsonb(b);
  IF v_cnt <> (SELECT count(*) FROM aei_bak_202612_t7_records) - 77 THEN
    RAISE EXCEPTION 'STOP (rolled back): % backed-up records are fully unchanged (expected all but the 77 corrected).', v_cnt;
  END IF;
  SELECT count(*) INTO v_cnt FROM aei_bak_202612_t7_records b JOIN subject_records r ON r.record_id = b.record_id
    JOIN students s ON s.student_id = b.student_id JOIN academic_terms t ON t.term_id = b.term_id
    JOIN aei_t7_rename n ON n.student_number = s.student_number AND n.old_code = b.subject_code AND n.term_code = t.term_code
   WHERE (to_jsonb(r) - 'subject_code' - 'subject_title' - 'updated_at') = (to_jsonb(b) - 'subject_code' - 'subject_title' - 'updated_at')
     AND r.subject_code = n.new_code AND r.subject_title = n.new_title;
  IF v_cnt <> 77 THEN RAISE EXCEPTION 'STOP (rolled back): % of the 77 corrections found as intended.', v_cnt; END IF;

  -- (c) every 4th-year student: T1-T7 subjects (NSTP left out) = the curriculum of their program, code + term + units, both ways
  SELECT count(*) INTO v_extra FROM (
    SELECT s.student_number::text, t.term_code::text, r.subject_code::text, r.units::int
      FROM subject_records r JOIN students s ON s.student_id = r.student_id JOIN academic_terms t ON t.term_id = r.term_id
      JOIN aei_t7_students p ON p.student_number = s.student_number
     WHERE p.year_level = 4 AND r.subject_type IS DISTINCT FROM 'NSTP'
    EXCEPT ALL
    SELECT p.student_number::text, c.term_code::text, c.subject_code::text, c.units::int
      FROM aei_t7_students p JOIN aei_t7_curriculum c ON c.program = p.program WHERE p.year_level = 4) x;
  SELECT count(*) INTO v_missing FROM (
    SELECT p.student_number::text, c.term_code::text, c.subject_code::text, c.units::int
      FROM aei_t7_students p JOIN aei_t7_curriculum c ON c.program = p.program WHERE p.year_level = 4
    EXCEPT ALL
    SELECT s.student_number::text, t.term_code::text, r.subject_code::text, r.units::int
      FROM subject_records r JOIN students s ON s.student_id = r.student_id JOIN academic_terms t ON t.term_id = r.term_id
      JOIN aei_t7_students p ON p.student_number = s.student_number
     WHERE p.year_level = 4 AND r.subject_type IS DISTINCT FROM 'NSTP') y;
  IF v_extra <> 0 OR v_missing <> 0 THEN
    RAISE EXCEPTION 'STOP (rolled back): 4th-year T1-T7 records differ from the curriculum (% not in it, % missing).', v_extra, v_missing;
  END IF;

  -- (d) BSBA-OM: no Marketing code left; the 3rd-year students' subjects sit in the OM curriculum term (+2: they started in T3)
  IF EXISTS (SELECT 1 FROM subject_records r JOIN students s ON s.student_id = r.student_id
              WHERE s.program = 'BSBA-OM' AND r.subject_code IN (SELECT old_code FROM aei_t7_rename)) THEN
    RAISE EXCEPTION 'STOP (rolled back): a Marketing subject code is still present in BSBA-OM.';
  END IF;
  IF EXISTS (SELECT 1 FROM subject_records r JOIN students s ON s.student_id = r.student_id JOIN academic_terms t ON t.term_id = r.term_id
               JOIN aei_t7_students p ON p.student_number = s.student_number
              WHERE p.year_level = 3 AND r.subject_type IS DISTINCT FROM 'NSTP'
                AND NOT EXISTS (SELECT 1 FROM aei_t7_curriculum c WHERE c.program = 'BSBA-OM' AND c.subject_code = r.subject_code
                                  AND c.units = r.units AND 'T' || (substr(c.term_code, 2)::int + 2) = t.term_code)) THEN
    RAISE EXCEPTION 'STOP (rolled back): a 3rd-year BSBA-OM record is not in the OM curriculum position.';
  END IF;

  -- (e) new records: valid grades, Passed, Academic, not test; no record outside T1-T7 for the 36 students
  IF EXISTS (SELECT 1 FROM subject_records r WHERE r.student_id IN (SELECT student_id FROM aei_bak_202612_t7_students)
                AND r.record_id NOT IN (SELECT record_id FROM aei_bak_202612_t7_records)
                AND (r.grade NOT IN (1.00,1.25,1.50,1.75,2.00,2.25,2.50,2.75,3.00) OR r.remarks IS DISTINCT FROM 'Passed'
                     OR r.subject_type IS DISTINCT FROM 'Academic' OR r.is_test IS DISTINCT FROM 0)) THEN
    RAISE EXCEPTION 'STOP (rolled back): a new record has an invalid grade, remark, type or test flag.';
  END IF;
  IF EXISTS (SELECT 1 FROM subject_records r JOIN academic_terms t ON t.term_id = r.term_id
              WHERE r.student_id IN (SELECT student_id FROM aei_bak_202612_t7_students)
                AND t.term_code NOT IN ('T1','T2','T3','T4','T5','T6','T7')) THEN
    RAISE EXCEPTION 'STOP (rolled back): a record outside T1-T7 (T8 must stay forecast-only).';
  END IF;

  -- (f) nothing else changed: same function as at the start; records +174, all other counts equal
  SELECT * INTO f FROM pg_temp.aei_t7_fingerprint(g.ids);
  IF f.other_records IS DISTINCT FROM g.other_records OR f.all_students IS DISTINCT FROM g.all_students
     OR f.all_activities IS DISTINCT FROM g.all_activities OR f.all_users IS DISTINCT FROM g.all_users
     OR f.all_terms IS DISTINCT FROM g.all_terms
     OR f.n_students IS DISTINCT FROM g.n_students OR f.n_records IS DISTINCT FROM g.n_records + 174
     OR f.n_activities IS DISTINCT FROM g.n_activities OR f.n_users IS DISTINCT FROM g.n_users
     OR f.n_terms IS DISTINCT FROM g.n_terms THEN
    RAISE EXCEPTION 'STOP (rolled back): data outside the intended change differs.';
  END IF;
END $$;

DROP FUNCTION pg_temp.aei_t7_fingerprint(INTEGER[]);

COMMIT;

-- 6. Result (7 rows). Expected:
--    BACOM 6|36|18|0|7  BSBA-OM 7|28|12|77|7  BSCS 3|15|15|0|0  BSED-MATH 3|9|12|0|0  BSED-PE 3|12|15|0|0  BSIT 8|40|15|0|8  BSPSY 3|12|14|0|0
SELECT s.program,
       count(DISTINCT s.student_id) FILTER (WHERE s.year_level = 4)                                    AS fourth_year_students,
       count(r.record_id) FILTER (WHERE t.term_code = 'T7')                                             AS t7_records,
       (sum(r.units) FILTER (WHERE t.term_code = 'T7')) / nullif(count(DISTINCT s.student_id) FILTER (WHERE s.year_level = 4), 0) AS t7_units_per_student,
       count(r.record_id) FILTER (WHERE b.record_id IS NOT NULL AND r.subject_code IS DISTINCT FROM b.subject_code) AS corrected_records,
       count(r.record_id) FILTER (WHERE t.term_code = 'T4' AND b.record_id IS NULL)                     AS t4_records_added
  FROM aei_bak_202612_t7_students s
  JOIN subject_records r ON r.student_id = s.student_id
  JOIN academic_terms t ON t.term_id = r.term_id
  LEFT JOIN aei_bak_202612_t7_records b ON b.record_id = r.record_id
 GROUP BY s.program ORDER BY s.program;

-- =====================================================================================
-- PRE-EXECUTION CHECKS (read-only; run them one by one in the SQL Editor BEFORE the script)
-- A. Backup tables must NOT exist yet. Expected: null | null
--    SELECT to_regclass('aei_bak_202612_t7_students'), to_regclass('aei_bak_202612_t7_records');
-- B. Terms. Expected 7 rows: T1 AY 2023-2024 1st Semester ... T7 AY 2026-2027 1st Semester (and no T8 records)
--    SELECT term_code, term_name, (SELECT count(*) FROM subject_records r WHERE r.term_id = t.term_id) AS records
--      FROM academic_terms t ORDER BY sort_order;
-- C. 4th-year demo students. Expected 33 rows (BSIT 8, BSCS 3, BSED-PE 3, BSED-MATH 3, BSPSY 3, BSBA-OM 7, BACOM 6),
--    DEMO-23-1101 as BSIT with 39 records, no T7 records anywhere:
--    SELECT s.program, s.student_number, s.last_name, count(r.record_id) AS records, sum(r.units) AS units,
--           count(r.record_id) FILTER (WHERE t.term_code = 'T7') AS t7
--      FROM students s LEFT JOIN subject_records r ON r.student_id = s.student_id LEFT JOIN academic_terms t ON t.term_id = r.term_id
--     WHERE s.year_level = 4 AND left(s.student_number COLLATE "C", 5) = 'DEMO-' GROUP BY 1, 2, 3 ORDER BY 1, 2;
-- D. Marketing subjects in BSBA-OM. Expected 77
--    SELECT count(*) FROM subject_records r JOIN students s ON s.student_id = r.student_id
--     WHERE s.program = 'BSBA-OM' AND r.subject_code IN ('BAPRMM1','BAPRMM2','BAPRMM3','BAPRMM4','BAPRMM6','BAPRMM7','BAPRMM8','BAEL105','BAEL106','BAEL107');
-- E. Totals for later comparison. Afterwards: same students, activities, accounts and terms; records + 174.
--    SELECT (SELECT count(*) FROM students) AS students, (SELECT count(*) FROM subject_records) AS records,
--           (SELECT count(*) FROM activities) AS activities, (SELECT count(*) FROM users) AS accounts,
--           (SELECT count(*) FROM academic_terms) AS terms;
-- F. Column types of subject_records. Expected: record_id integer/bigint (default nextval(...) or an identity column);
--    units smallint/integer; grade numeric; is_test smallint/integer (NOT boolean); subject_type, subject_code,
--    subject_title, remarks character varying; created_at/updated_at timestamp. If is_test is boolean, do not run:
--    the script compares it with 0 and would stop with an error (nothing changed).
--    SELECT column_name, data_type, column_default, is_identity, identity_generation FROM information_schema.columns
--     WHERE table_schema = current_schema() AND table_name = 'subject_records' ORDER BY ordinal_position;
-- =====================================================================================
