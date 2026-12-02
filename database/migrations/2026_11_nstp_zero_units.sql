-- =====================================================================================
-- AEI - DATABASE UPDATE (November 2026): allow 0 units for NSTP subjects
--
-- WHY
--   The PLMun curriculum checklists list NSTP001 and NSTP002 with LEC 0, LAB 0, TOTAL 0 units.
--   The original table rule (CHECK chk_records_units: units BETWEEN 1 AND 12) refused these records.
--   This update replaces that rule with:
--       units BETWEEN 1 AND 12   OR   (units = 0 AND subject_type = 'NSTP')
--   so 0 units is accepted ONLY for NSTP records. Every Academic record still needs 1-12 units.
--   NSTP records are still excluded from every GWA (that is decided by the program, not by this rule).
--
-- BEFORE YOU RUN IT
--   1. Back up first: select your database > Export > Quick > SQL > Go.
--   2. 2026_11_defense_update.sql must already be imported (it adds subject_records.subject_type).
--      If it is not, this file changes nothing and shows a message.
--   3. Recommended: run it on your LOCAL demo database (aei_demo) first. Do not run it on the online database
--      unless the group has decided to.
--
-- HOW TO RUN (phpMyAdmin)
--   Click your database on the left > Import > choose this file > Go.
--
-- SAFETY
--   * No row is changed, deleted or moved. No column type changes. Only the CHECK rule on units is replaced.
--   * The replacement is one ALTER TABLE statement (old rule dropped and new rule added together).
--   * Every existing record already has 1-12 units, so every existing record satisfies the new rule.
--   * Safe to import again: if the new rule already exists, nothing is changed.
--   * Requires MariaDB 10.4+ (XAMPP) or MySQL 8.0.19+ (ALTER TABLE ... DROP CONSTRAINT).
--
-- TO UNDO (only while NO record has 0 units)
--   SELECT COUNT(*) FROM subject_records WHERE units = 0;      -- must be 0
--   ALTER TABLE subject_records DROP CONSTRAINT chk_records_units_nstp,
--     ADD CONSTRAINT chk_records_units CHECK (units BETWEEN 1 AND 12);
--   DELETE FROM schema_migrations WHERE version = '2026_11_nstp_zero_units';
-- =====================================================================================
SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `schema_migrations` (
  `version`     VARCHAR(50)  NOT NULL,
  `description` VARCHAR(255) NOT NULL,
  `applied_at`  DATETIME     NOT NULL,
  PRIMARY KEY (`version`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Read-only: the state before the change (record count and a grade checksum; compare with the end of this file).
SELECT 'BEFORE' AS step, COUNT(*) AS subject_records, COALESCE(SUM(grade * units), 0) AS grade_checksum FROM `subject_records`;

SET @has_type := (SELECT COUNT(*) FROM information_schema.COLUMNS
                   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'subject_records' AND COLUMN_NAME = 'subject_type');
SET @has_old  := (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
                   WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'subject_records'
                     AND CONSTRAINT_NAME = 'chk_records_units' AND CONSTRAINT_TYPE = 'CHECK');
SET @has_new  := (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
                   WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'subject_records'
                     AND CONSTRAINT_NAME = 'chk_records_units_nstp' AND CONSTRAINT_TYPE = 'CHECK');

SET @rule := 'CHECK ((`units` BETWEEN 1 AND 12) OR (`units` = 0 AND `subject_type` = ''NSTP''))';
SET @ddl := CASE
  WHEN @has_type = 0 THEN 'SELECT ''NOT APPLIED: import 2026_11_defense_update.sql first (subject_type is missing). Nothing was changed.'' AS message'
  WHEN @has_new  = 1 THEN 'SELECT ''Already applied. Nothing was changed.'' AS message'
  WHEN @has_old  = 1 THEN CONCAT('ALTER TABLE `subject_records` DROP CONSTRAINT `chk_records_units`, ADD CONSTRAINT `chk_records_units_nstp` ', @rule)
  ELSE CONCAT('ALTER TABLE `subject_records` ADD CONSTRAINT `chk_records_units_nstp` ', @rule)
END;
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Recorded only when the new rule is in place (the system checks this row before it accepts 0-unit NSTP records).
INSERT IGNORE INTO `schema_migrations` (`version`, `description`, `applied_at`)
SELECT '2026_11_nstp_zero_units', 'Allow 0 units for NSTP subject records (curriculum checklists: NSTP001/NSTP002 = 0 units)', NOW()
  FROM DUAL
 WHERE (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
         WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'subject_records'
           AND CONSTRAINT_NAME = 'chk_records_units_nstp' AND CONSTRAINT_TYPE = 'CHECK') = 1;

-- Read-only: the state after the change. subject_records and grade_checksum must equal the BEFORE line.
SELECT 'AFTER' AS step, COUNT(*) AS subject_records, COALESCE(SUM(grade * units), 0) AS grade_checksum FROM `subject_records`;
SELECT CONSTRAINT_NAME AS units_rule FROM information_schema.TABLE_CONSTRAINTS
 WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'subject_records' AND CONSTRAINT_NAME LIKE 'chk_records_units%';
SELECT version, applied_at FROM `schema_migrations` WHERE version = '2026_11_nstp_zero_units';
