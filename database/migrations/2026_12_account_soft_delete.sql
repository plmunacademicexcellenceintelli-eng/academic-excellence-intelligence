-- =====================================================================================
-- AEI - DATABASE UPDATE (December 2026): users.deleted_at   [MySQL / MariaDB - XAMPP version]
-- PostgreSQL (Supabase) version: database/migrations/postgresql/2026_12_account_soft_delete.pgsql.sql
-- Run only on a local MySQL/MariaDB copy (phpMyAdmin > select the database > Import). Back up first.
--
-- Adds ONE nullable column; no row is changed or removed. Safe to import again.
-- =====================================================================================
SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `schema_migrations` (
  `version`     VARCHAR(50)  NOT NULL,
  `description` VARCHAR(255) NOT NULL,
  `applied_at`  DATETIME     NOT NULL,
  PRIMARY KEY (`version`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET @col_exists := (SELECT COUNT(*) FROM information_schema.COLUMNS
                     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'deleted_at');
SET @ddl := IF(@col_exists = 0,
  'ALTER TABLE `users` ADD COLUMN `deleted_at` DATETIME NULL DEFAULT NULL AFTER `is_active`',
  'SELECT ''Already applied. Nothing was changed.'' AS message');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

INSERT IGNORE INTO `schema_migrations` (`version`, `description`, `applied_at`)
VALUES ('2026_12_account_soft_delete', 'users.deleted_at (soft delete of student sign-in accounts)', NOW());

-- Check: deleted_at_column must be 1.
SELECT (SELECT COUNT(*) FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'deleted_at') AS deleted_at_column;
