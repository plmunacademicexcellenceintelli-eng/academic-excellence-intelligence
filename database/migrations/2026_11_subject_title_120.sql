-- =====================================================================================
-- AEI - DATABASE UPDATE (November 2026): longer subject descriptions (80 -> 120 characters)
--
-- WHY
--   Some official subject titles in the 2022 curricula are longer than the original 80-character column, e.g.
--     PHED101 (84)  Philosophical and Socio-Anthropological Foundations of Physical Education and Sports
--     MATH118 (86)  Technology for Teaching and Learning 2 (Instrumentation and Technology in Mathematics)
--     PHED118 (119) Technology for Teaching and Learning 2 (Teaching P.E. & Health Education including
--                   Instructional Materials Development)
--   This update widens subject_records.subject_title from VARCHAR(80) to VARCHAR(120), so these titles can be
--   recorded in full instead of being shortened.
--
-- SAFETY
--   * Widening only: no row is changed, deleted or shortened. The column keeps its character set and collation.
--   * Shows the row count and the total length of all titles before and after (they must be equal).
--   * Safe to import again: if the column is already 120 or longer, nothing is changed.
--   * Back up first (Export > Go). Try it on your local demo database (aei_demo) first.
--   * Without this update the system keeps the 80-character limit and says which update is needed.
--
-- TO UNDO (only while NO title is longer than 80 characters)
--   SELECT COUNT(*) FROM subject_records WHERE CHAR_LENGTH(subject_title) > 80;   -- must be 0
--   ALTER TABLE subject_records MODIFY subject_title VARCHAR(80) NOT NULL;
--   DELETE FROM schema_migrations WHERE version = '2026_11_subject_title_120';
-- =====================================================================================
SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `schema_migrations` (
  `version`     VARCHAR(50)  NOT NULL,
  `description` VARCHAR(255) NOT NULL,
  `applied_at`  DATETIME     NOT NULL,
  PRIMARY KEY (`version`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SELECT 'BEFORE' AS step, COUNT(*) AS subject_records, COALESCE(SUM(CHAR_LENGTH(subject_title)), 0) AS title_characters
  FROM `subject_records`;

SELECT CHARACTER_MAXIMUM_LENGTH, CHARACTER_SET_NAME, COLLATION_NAME
  INTO @len, @cs, @coll
  FROM information_schema.COLUMNS
 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'subject_records' AND COLUMN_NAME = 'subject_title';

SET @ddl := IF(@len IS NOT NULL AND @len < 120,
  CONCAT('ALTER TABLE `subject_records` MODIFY `subject_title` VARCHAR(120) CHARACTER SET ', @cs, ' COLLATE ', @coll, ' NOT NULL'),
  'SELECT ''Already 120 characters or longer. Nothing was changed.'' AS message');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

INSERT IGNORE INTO `schema_migrations` (`version`, `description`, `applied_at`)
SELECT '2026_11_subject_title_120', 'Subject descriptions up to 120 characters (official curriculum titles)', NOW()
  FROM DUAL
 WHERE (SELECT CHARACTER_MAXIMUM_LENGTH FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'subject_records' AND COLUMN_NAME = 'subject_title') >= 120;

SELECT 'AFTER' AS step, COUNT(*) AS subject_records, COALESCE(SUM(CHAR_LENGTH(subject_title)), 0) AS title_characters
  FROM `subject_records`;
SELECT CHARACTER_MAXIMUM_LENGTH AS subject_title_length, CHARACTER_SET_NAME, COLLATION_NAME
  FROM information_schema.COLUMNS
 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'subject_records' AND COLUMN_NAME = 'subject_title';
