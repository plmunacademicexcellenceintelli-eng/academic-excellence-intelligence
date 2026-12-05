-- =====================================================================================
-- AEI - DATABASE UPDATE (December 2026): students.academic_status   [PostgreSQL / SUPABASE version]
-- MySQL (XAMPP) version: database/migrations/2026_12_academic_status.sql
--
-- STATUS: PROPOSED. NOT applied to the production database. Apply only after the project owner approves.
--
-- WHY
--   "Account status" and "Academic status" were mixed together. This update keeps them apart:
--     * students.status           -> ACCOUNT status (Active / Inactive). Unchanged.
--     * students.academic_status  -> ACADEMIC status = enrollment classification. NEW, optional.
--   Values accepted by the system: Regular, Irregular, UW, AW, or empty (NULL = "Not recorded").
--   The OFFICIAL DEFINITIONS of these values must be confirmed by the PLMun Registrar.
--
-- HOW TO RUN (Supabase)
--   1. Back up first: Supabase Dashboard > Database > Backups (or download a copy with pg_dump).
--   2. Supabase Dashboard > SQL Editor > New query > paste this whole file > Run.
--   3. Check the last result: students_after must equal students_before and academic_status_column must be 1.
--
-- SAFETY
--   * Adds ONE nullable column (ADD COLUMN IF NOT EXISTS). Every existing student gets NULL ("Not recorded").
--   * Nothing is changed, deleted or renamed. No key or relationship is touched.
--   * Runs inside one transaction: if anything fails, nothing is changed.
--   * Safe to run again.
--   * Until it is applied, the application keeps working and shows "Not recorded" for every student.
--
-- TO UNDO (removes only the new column and what was typed into it)
--   ALTER TABLE students DROP COLUMN IF EXISTS academic_status;
--   DELETE FROM schema_migrations WHERE version = '2026_12_academic_status';
-- =====================================================================================
BEGIN;

CREATE TEMP TABLE aei_before ON COMMIT DROP AS SELECT COUNT(*) AS n FROM students;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version     VARCHAR(50)  NOT NULL PRIMARY KEY,
  description VARCHAR(255) NOT NULL,
  applied_at  TIMESTAMP    NOT NULL
);

ALTER TABLE students ADD COLUMN IF NOT EXISTS academic_status VARCHAR(20) NULL DEFAULT NULL;
COMMENT ON COLUMN students.academic_status IS
  'Academic status (enrollment classification): Regular, Irregular, UW, AW or NULL = not recorded. Definitions pending PLMun Registrar confirmation.';

INSERT INTO schema_migrations (version, description, applied_at)
VALUES ('2026_12_academic_status', 'students.academic_status (enrollment classification, separate from account status)', NOW())
ON CONFLICT (version) DO NOTHING;

SELECT (SELECT n FROM aei_before) AS students_before,
       (SELECT COUNT(*) FROM students) AS students_after,
       (SELECT COUNT(*) FROM information_schema.columns
         WHERE table_schema = current_schema() AND table_name = 'students' AND column_name = 'academic_status') AS academic_status_column;

COMMIT;
