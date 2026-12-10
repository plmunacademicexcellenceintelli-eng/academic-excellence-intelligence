-- =====================================================================================
-- AEI - DATABASE UPDATE (December 2026): users.deleted_at   [PostgreSQL / SUPABASE version]
-- MySQL (XAMPP) version: database/migrations/2026_12_account_soft_delete.sql
--
-- WHY
--   Settings > User accounts > Delete Account marks a student account as deleted. No row is removed.
--
-- HOW TO RUN (Supabase)
--   1. Back up first: Supabase Dashboard > Database > Backups (or download a copy with pg_dump).
--   2. Supabase Dashboard > SQL Editor > New query > paste this whole file > Run.
--   3. Check the last result: users_after must equal users_before and deleted_at_column must be 1.
--
-- SAFETY
--   * Adds ONE nullable column. Every existing account gets NULL ("not deleted").
--   * Nothing is changed, deleted or renamed. No key or relationship is touched.
--   * Runs inside one transaction. Safe to run again.
--
-- TO UNDO: not recommended once accounts have been deleted. Deleted accounts also have is_active = 0, so
-- without this column they would look "Inactive" and could be activated again.
--   ALTER TABLE users DROP COLUMN IF EXISTS deleted_at;
--   DELETE FROM schema_migrations WHERE version = '2026_12_account_soft_delete';
-- =====================================================================================
BEGIN;

CREATE TEMP TABLE aei_before ON COMMIT DROP AS SELECT COUNT(*) AS n FROM users;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version     VARCHAR(50)  NOT NULL PRIMARY KEY,
  description VARCHAR(255) NOT NULL,
  applied_at  TIMESTAMP    NOT NULL
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP NULL DEFAULT NULL;
COMMENT ON COLUMN users.deleted_at IS 'Soft delete: when the sign-in account was deleted. NULL = not deleted.';

INSERT INTO schema_migrations (version, description, applied_at)
VALUES ('2026_12_account_soft_delete', 'users.deleted_at (soft delete of student sign-in accounts)', NOW())
ON CONFLICT (version) DO NOTHING;

SELECT (SELECT n FROM aei_before) AS users_before,
       (SELECT COUNT(*) FROM users) AS users_after,
       (SELECT COUNT(*) FROM information_schema.columns
         WHERE table_schema = current_schema() AND table_name = 'users' AND column_name = 'deleted_at') AS deleted_at_column;

COMMIT;
