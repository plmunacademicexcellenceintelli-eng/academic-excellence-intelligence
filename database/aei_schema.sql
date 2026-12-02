-- =====================================================================================
-- Academic Excellence Intelligence (AEI) - PLMun
-- PHASE 2 database foundation: user accounts, roles, student accounts, login protection.
--
-- Target: MySQL 8 / MariaDB 10.4+ (XAMPP).  Import in phpMyAdmin: Import tab -> choose this file -> Go.
-- This script creates the database `aei_db` itself. It contains NO user accounts and NO passwords:
-- create the first Admin with  scripts/create_admin.php  (see PHASE2_NOTES.md).
--
-- Not in this phase: subject records, terms, activities, honors results. Those still live in the
-- browser (localStorage) and will be migrated in later phases; the `students` table below is the
-- anchor they will reference (students.student_id).
-- =====================================================================================

CREATE DATABASE IF NOT EXISTS `aei_db`
  DEFAULT CHARACTER SET utf8mb4
  DEFAULT COLLATE utf8mb4_unicode_ci;

USE `aei_db`;

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS `login_attempts`;
DROP TABLE IF EXISTS `students`;
DROP TABLE IF EXISTS `users`;
DROP TABLE IF EXISTS `roles`;
SET FOREIGN_KEY_CHECKS = 1;

-- -------------------------------------------------------------------------------------
-- roles: the two roles of the system. The application checks role_key ('admin' / 'student').
-- -------------------------------------------------------------------------------------
CREATE TABLE `roles` (
  `role_id`     TINYINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `role_key`    VARCHAR(20)  NOT NULL,
  `role_name`   VARCHAR(50)  NOT NULL,
  `description` VARCHAR(255) NULL,
  PRIMARY KEY (`role_id`),
  UNIQUE KEY `uq_roles_key` (`role_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO `roles` (`role_id`, `role_key`, `role_name`, `description`) VALUES
  (1, 'admin',   'Administrator', 'Manages student academic information, modules and student accounts.'),
  (2, 'student', 'Student',       'Views only their own records in the Student Portal.');

-- -------------------------------------------------------------------------------------
-- users: one row per login account.
--   username  = the sign-in name. Admin: chosen username. Student: the student number.
--   password_hash = output of PHP password_hash() (never a plaintext password).
--   must_change_password = 1 for accounts created/reset with a temporary password.
-- -------------------------------------------------------------------------------------
CREATE TABLE `users` (
  `user_id`              INT UNSIGNED     NOT NULL AUTO_INCREMENT,
  `role_id`              TINYINT UNSIGNED NOT NULL,
  `username`             VARCHAR(50)      NOT NULL,
  `password_hash`        VARCHAR(255)     NOT NULL,
  `full_name`            VARCHAR(120)     NOT NULL,
  `email`                VARCHAR(120)     NULL,
  `is_active`            TINYINT(1)       NOT NULL DEFAULT 1,
  `must_change_password` TINYINT(1)       NOT NULL DEFAULT 0,
  `last_login_at`        DATETIME         NULL,
  `password_changed_at`  DATETIME         NULL,
  `created_at`           DATETIME         NOT NULL,
  `updated_at`           DATETIME         NOT NULL,
  PRIMARY KEY (`user_id`),
  UNIQUE KEY `uq_users_username` (`username`),
  UNIQUE KEY `uq_users_email` (`email`),
  KEY `idx_users_role` (`role_id`),
  CONSTRAINT `fk_users_role` FOREIGN KEY (`role_id`) REFERENCES `roles` (`role_id`)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------------------------------
-- students: student information (one row per student), linked 1:1 to a user account.
--   user_id is NULL for a student who has no login account yet; UNIQUE so one account = one student.
--   prototype_ref = TEMPORARY bridge to the Phase 1 browser demo data (the demo "Student ID",
--   e.g. 105). The Student Portal uses it to show the matching demo records until the academic
--   modules are migrated to MySQL. Drop this column after migration.
-- -------------------------------------------------------------------------------------
CREATE TABLE `students` (
  `student_id`     INT UNSIGNED     NOT NULL AUTO_INCREMENT,
  `user_id`        INT UNSIGNED     NULL,
  `student_number` VARCHAR(20)      NOT NULL,
  `last_name`      VARCHAR(60)      NOT NULL,
  `first_name`     VARCHAR(60)      NOT NULL,
  `middle_name`    VARCHAR(60)      NULL,
  `program`        VARCHAR(20)      NOT NULL,
  `year_level`     TINYINT UNSIGNED NOT NULL,
  `section`        VARCHAR(10)      NULL,
  `status`         VARCHAR(20)      NOT NULL DEFAULT 'Active',
  `prototype_ref`  INT UNSIGNED     NULL,
  `created_at`     DATETIME         NOT NULL,
  `updated_at`     DATETIME         NOT NULL,
  PRIMARY KEY (`student_id`),
  UNIQUE KEY `uq_students_number` (`student_number`),
  UNIQUE KEY `uq_students_user` (`user_id`),
  UNIQUE KEY `uq_students_prototype` (`prototype_ref`),
  KEY `idx_students_program_year` (`program`, `year_level`),
  CONSTRAINT `fk_students_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`)
    ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------------------------------
-- login_attempts: every sign-in attempt (successful or not). Used for rate limiting /
-- temporary lockout and as a simple sign-in audit trail. Rows older than 30 days are
-- deleted automatically by the application.
--   username = what was typed (may not exist), so no foreign key on purpose.
-- -------------------------------------------------------------------------------------
CREATE TABLE `login_attempts` (
  `attempt_id`     BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `username`       VARCHAR(50)     NOT NULL,
  `ip_address`     VARCHAR(45)     NOT NULL,
  `was_successful` TINYINT(1)      NOT NULL DEFAULT 0,
  `attempted_at`   DATETIME        NOT NULL,
  PRIMARY KEY (`attempt_id`),
  KEY `idx_attempts_user_time` (`username`, `attempted_at`),
  KEY `idx_attempts_ip_time` (`ip_address`, `attempted_at`),
  KEY `idx_attempts_time` (`attempted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -------------------------------------------------------------------------------------
-- Future phases (not created yet) will add, for example:
--   terms(term_id, academic_year, semester, ...)
--   subject_records(record_id, student_id FK -> students, term_id FK -> terms, code, title, units, grade, remarks, ...)
--   activities(activity_id, student_id FK -> students, ..., verified_by FK -> users)
--   grade_audit_log(..., changed_by FK -> users)
-- Every student-facing query in those phases must filter by the logged-in student's student_id.
-- -------------------------------------------------------------------------------------
