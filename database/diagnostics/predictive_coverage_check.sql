-- =====================================================================================
-- AEI - READ-ONLY DIAGNOSTIC: which year levels and semesters have academic records?
--
-- Use it to see why a year level shows no trend in Predictive Analysis.
-- * Only SELECT statements: nothing is changed, added or deleted. Safe on the production database.
-- * Works on PostgreSQL (Supabase SQL Editor) and MySQL/MariaDB (phpMyAdmin > SQL).
-- * Shows counts only, no names or grades.
--
-- How to read the results
--   A trend needs at least 3 graded semesters per student (ANALYTICS.minTerms in js/data.js, a system setting).
--   * Query 1: terms that exist. Grades for a semester that is NOT in this list cannot be imported
--     ("... is not set up as an academic term yet").
--   * Query 2: per year level, how many students have 0, 1, 2 or 3+ graded semesters.
--     Students with 0-2 graded semesters appear as "Not enough data" (no trend), but their actual GWAs are still shown.
--   * Query 3: records per year level and term (which semesters were actually loaded for each year level).
-- =====================================================================================

-- 1. Academic terms in the system, oldest first, with their number of counted records.
SELECT t.term_code, t.academic_year, t.semester, t.sort_order,
       (SELECT COUNT(*) FROM subject_records r WHERE r.term_id = t.term_id) AS records
  FROM academic_terms t
 ORDER BY t.sort_order;

-- 2. Students per year level by number of graded semesters (a trend needs 3 or more).
SELECT x.year_level,
       COUNT(*)                                          AS students,
       SUM(CASE WHEN x.graded_terms = 0 THEN 1 ELSE 0 END) AS no_grades,
       SUM(CASE WHEN x.graded_terms IN (1, 2) THEN 1 ELSE 0 END) AS one_or_two_semesters,
       SUM(CASE WHEN x.graded_terms >= 3 THEN 1 ELSE 0 END) AS three_or_more_semesters
  FROM (SELECT s.student_id, s.year_level,
               (SELECT COUNT(DISTINCT r.term_id) FROM subject_records r WHERE r.student_id = s.student_id) AS graded_terms
          FROM students s) x
 GROUP BY x.year_level
 ORDER BY x.year_level;

-- 3. Number of subject records per year level and term.
SELECT s.year_level, t.term_code, t.academic_year, t.semester, COUNT(*) AS records, COUNT(DISTINCT s.student_id) AS students
  FROM subject_records r
  JOIN students s       ON s.student_id = r.student_id
  JOIN academic_terms t ON t.term_id = r.term_id
 GROUP BY s.year_level, t.term_code, t.academic_year, t.semester, t.sort_order
 ORDER BY s.year_level, t.sort_order;
