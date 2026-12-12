-- =====================================================================================
-- AEI - DATABASE UPDATE (December 2026): Program Chair role   [PostgreSQL / SUPABASE version]
-- MySQL (XAMPP) version: database/migrations/2026_12_program_chair_role.sql
--
-- WHAT IT DOES
--   1. Moves the roles id counter (sequence) to the highest existing role_id, so the new role can never reuse a
--      seeded id. Existing role_id values are NOT changed. (Without this step the insert can fail with a
--      duplicate-key error on roles_pkey when the seeded ids were typed in by hand.)
--   2. Adds the 'program_chair' role row (ONE shared, read-only account for the six Program Chairs), only if missing.
--   No table or column is added, changed or removed. No account, password or record is created or touched.
--
-- PREREQUISITE: the existing roles must already exist; the 'osa' and 'registrar' rows come from
--   database/migrations/postgresql/2026_12_osa_role.pgsql.sql (not part of this update).
--
-- HOW TO RUN (Supabase)
--   1. Back up first: Supabase Dashboard > Database > Backups.
--   2. Test on a separate TEST project first (never production first).
--   3. Supabase Dashboard > SQL Editor > New query > paste this whole file > Run.
--   4. Check the last result: program_chair_roles = 1, and roles_after = roles_before + (0 or 1).
--
-- SAFE TO RUN AGAIN: the insert runs only when role_key 'program_chair' is missing; the counter step only moves to MAX(role_id).
-- Runs in one transaction: if anything fails, nothing is changed.
-- UNDO (only if no Program Chair account exists): DELETE FROM roles WHERE role_key = 'program_chair';
--   Then: DELETE FROM schema_migrations WHERE version = '2026_12_program_chair_role';
--   The id counter is not moved back; that is harmless.
-- =====================================================================================
BEGIN;

CREATE TEMP TABLE aei_before ON COMMIT DROP AS SELECT COUNT(*) AS n FROM roles;

-- Step 1: keep the id counter ahead of every existing role_id. Does nothing if role_id is not a serial/identity column.
DO $$
DECLARE
  seq TEXT;
  top_id BIGINT;
BEGIN
  seq := pg_get_serial_sequence('roles', 'role_id');
  SELECT MAX(role_id) INTO top_id FROM roles;
  IF seq IS NOT NULL AND top_id IS NOT NULL THEN
    PERFORM setval(seq, top_id, true);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version     VARCHAR(50)  NOT NULL PRIMARY KEY,
  description VARCHAR(255) NOT NULL,
  applied_at  TIMESTAMP    NOT NULL
);

-- Step 2: no explicit role_id, so the counter assigns it.
INSERT INTO roles (role_key, role_name, description)
SELECT 'program_chair', 'Program Chair', 'Read-only shared account for the six Program Chairs (seven programs): views students, records, GWA, honors screening, analytics, co-curricular activities and reports. Never changes records or accounts.'
WHERE NOT EXISTS (SELECT 1 FROM roles WHERE role_key = 'program_chair');

INSERT INTO schema_migrations (version, description, applied_at)
VALUES ('2026_12_program_chair_role', 'roles: program_chair (shared, read-only)', NOW())
ON CONFLICT (version) DO NOTHING;

-- Check (one row).
SELECT (SELECT n FROM aei_before)                                AS roles_before,
       (SELECT COUNT(*) FROM roles)                              AS roles_after,
       (SELECT COUNT(*) FROM roles WHERE role_key = 'program_chair') AS program_chair_roles,
       (SELECT MAX(role_id) FROM roles)                          AS max_role_id;

COMMIT;
