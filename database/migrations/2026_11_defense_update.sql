-- =====================================================================================
-- AEI - DATABASE UPDATE (November 2026): NSTP subject type and shared co-curricular records
--
-- HOW TO RUN (phpMyAdmin)
--   1. Back up first: select your database > Export > Quick > SQL > Go.
--   2. Click your database on the left (aei_db, or aei_demo for the demonstration copy).
--   3. Import > choose this file > Go.
--
-- SAFETY
--   * Adds one column and two tables, and sets the default of students.standing to 'Pending Verification'.
--     Nothing is dropped, deleted or renamed.
--   * Existing students, subject records and accounts are not changed.
--   * Safe to import again: every step checks whether it was already applied.
--   * Works on MariaDB 10.4+ (XAMPP) and MySQL 8. It changes only the database you selected.
-- =====================================================================================
SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `schema_migrations` (
  `version`     VARCHAR(50)  NOT NULL,
  `description` VARCHAR(255) NOT NULL,
  `applied_at`  DATETIME     NOT NULL,
  PRIMARY KEY (`version`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------------------------------
-- 1. subject_records.subject_type
--    'Academic' (default, every existing record) or 'NSTP'.
--    NSTP records are kept with the student's grades but are not counted in any GWA
--    (Student Handbook, Grading System: NSTP grades are not included in the computation of
--    semestral/graduation honors; NSTP must be PASSED).
-- -------------------------------------------------------------------------------------
SET @col_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS
                     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'subject_records' AND COLUMN_NAME = 'subject_type');
SET @ddl := IF(@col_exists = 0,
  'ALTER TABLE `subject_records` ADD COLUMN `subject_type` VARCHAR(10) NOT NULL DEFAULT ''Academic'' AFTER `subject_title`',
  'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- -------------------------------------------------------------------------------------
-- 1b. students.standing default -> 'Pending Verification' (the same default as the revised code).
--     Only the DEFAULT for new rows changes; the standing of existing students is NOT changed.
-- -------------------------------------------------------------------------------------
SET @col_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS
                     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'students' AND COLUMN_NAME = 'standing');
SET @ddl := IF(@col_exists = 1,
  'ALTER TABLE `students` ALTER COLUMN `standing` SET DEFAULT ''Pending Verification''',
  'DO 0');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- -------------------------------------------------------------------------------------
-- 2. activity_categories: the list of co-curricular categories (managed by the Admin).
-- -------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `activity_categories` (
  `category_id` SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name`        VARCHAR(40)       NOT NULL,
  `sort_order`  SMALLINT UNSIGNED NOT NULL DEFAULT 100,
  `created_at`  DATETIME          NOT NULL,
  PRIMARY KEY (`category_id`),
  UNIQUE KEY `uq_activity_categories_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `activity_categories` (`name`, `sort_order`, `created_at`) VALUES
  ('Leadership', 1, NOW()), ('Organization Membership', 2, NOW()), ('Community Involvement', 3, NOW()),
  ('Academic Competition', 4, NOW()), ('Technical Competition', 5, NOW()), ('Seminar and Training', 6, NOW()),
  ('Volunteer Activities', 7, NOW()), ('Other', 99, NOW());

-- -------------------------------------------------------------------------------------
-- 3. activities: one co-curricular activity of one student, shared by the Admin and Student portals.
--    status: 'Submitted' (waiting for verification), 'Verified' or 'Rejected'.
--    submitted_by / reviewed_by: the account that entered the activity and the Admin who verified or rejected it.
-- -------------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS `activities` (
  `activity_id`    INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  `student_id`     INT UNSIGNED  NOT NULL,
  `title`          VARCHAR(80)   NOT NULL,
  `category`       VARCHAR(40)   NOT NULL,
  `organization`   VARCHAR(60)   NULL,
  `role`           VARCHAR(40)   NULL,
  `level`          VARCHAR(20)   NOT NULL,
  `academic_year`  CHAR(9)       NOT NULL,
  `recognition`    VARCHAR(60)   NULL,
  `description`    VARCHAR(200)  NULL,
  `status`         VARCHAR(10)   NOT NULL DEFAULT 'Submitted',
  `review_remarks` VARCHAR(200)  NULL,
  `submitted_by`   INT UNSIGNED  NULL,
  `reviewed_by`    INT UNSIGNED  NULL,
  `reviewed_at`    DATETIME      NULL,
  `created_at`     DATETIME      NOT NULL,
  `updated_at`     DATETIME      NOT NULL,
  PRIMARY KEY (`activity_id`),
  KEY `idx_activities_student` (`student_id`),
  KEY `idx_activities_status` (`status`),
  CONSTRAINT `fk_activities_student` FOREIGN KEY (`student_id`) REFERENCES `students` (`student_id`)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT `fk_activities_submitted_by` FOREIGN KEY (`submitted_by`) REFERENCES `users` (`user_id`)
    ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT `fk_activities_reviewed_by` FOREIGN KEY (`reviewed_by`) REFERENCES `users` (`user_id`)
    ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `schema_migrations` (`version`, `description`, `applied_at`)
VALUES ('2026_11_defense_update', 'subject_records.subject_type; activity_categories; activities', NOW());

-- Check: the last result should show subject_type = 1, activity_categories = 1, activities = 1.
SELECT
  (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'subject_records' AND COLUMN_NAME = 'subject_type') AS subject_type,
  (SELECT COUNT(*) FROM information_schema.TABLES  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'activity_categories') AS activity_categories,
  (SELECT COUNT(*) FROM information_schema.TABLES  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'activities') AS activities;
