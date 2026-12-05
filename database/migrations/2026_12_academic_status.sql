-- =====================================================================================
-- AEI - DATABASE UPDATE (December 2026): students.academic_status   [MySQL / MariaDB - XAMPP version]
-- PostgreSQL (Supabase) version: database/migrations/postgresql/2026_12_academic_status.pgsql.sql
--
-- WHY
--   "Account status" and "Academic status" were mixed together. This update keeps them apart:
--     * students.status           -> ACCOUNT status (Active / Inactive). Unchanged.
--     * students.academic_status  -> ACADEMIC status = enrollment classification. NEW, optional.
--   Values accepted by the system: Regular, Irregular, UW, AW, or empty (NULL = "Not recorded").
--   The OFFICIAL DEFINITIONS of these values must be confirmed by the PLMun Registrar. The system only stores the
--   label chosen by the administrator; it never calculates it from grades.
--
-- SAFETY
--   * Adds ONE nullable column. Every existing student gets NULL ("Not recorded"). Nothing is changed, deleted or renamed.
--   * No foreign key, primary key or existing column is touched, so every relationship stays the same.
--   * Safe to import again: the column is added only if it is missing.
--   * Until this update is applied, the system keeps working and shows "Not recorded" for every student.
--   * Back up first (Export > Go). Try it on the local demo database (aei_demo) first.
--
-- TO UNDO (removes only the new column and what was typed into it)
--   ALTER TABLE students DROP COLUMN academic_status;
--   DELETE FROM schema_migrations WHERE version = '2026_12_academic_status';
-- =====================================================================================
SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `schema_migrations` (
  `version`     VARCHAR(50)  NOT NULL,
  `description` VARCHAR(255) NOT NULL,
  `applied_at`  DATETIME     NOT NULL,
  PRIMARY KEY (`version`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SELECT 'BEFORE' AS step, COUNT(*) AS students FROM `students`;

SET @col_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS
                     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'students' AND COLUMN_NAME = 'academic_status');
SET @ddl := IF(@col_exists = 0,
  'ALTER TABLE `students` ADD COLUMN `academic_status` VARCHAR(20) NULL DEFAULT NULL AFTER `status`',
  'SELECT ''Already applied. Nothing was changed.'' AS message');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

INSERT IGNORE INTO `schema_migrations` (`version`, `description`, `applied_at`)
VALUES ('2026_12_academic_status', 'students.academic_status (enrollment classification, separate from account status)', NOW());

-- Check: the student count must equal the BEFORE line; academic_status_column must be 1.
SELECT 'AFTER' AS step, COUNT(*) AS students,
  (SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'students' AND COLUMN_NAME = 'academic_status') AS academic_status_column
  FROM `students`;
