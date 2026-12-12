<?php
/**
 * Student profiles and academic records (server side).
 *
 * Tables: students (profile), academic_terms, subject_records (one row per subject per term).
 * - All reads/writes use PDO prepared statements.
 * - Every value is validated here, on the server, even when the browser already checked it.
 * - Semester GWA is never stored; it is calculated from subject_records (m1_calc_gwa, same formula as calcGWA() in js/data.js).
 * - Data isolation: m1_page_data() gives an Admin every student, and a Student ONLY their own student row and records
 *   (the student_id comes from the server session, never from the browser).
 */
declare(strict_types=1);

/** The seven programs in the current system scope: stored program code => official name
 *  (2022 curricula in "PLMun Curricula by Program and Year Level"). Keep in step with PROGRAMS in js/data.js. */
const M1_PROGRAM_NAMES = [
    'BSIT'      => 'Bachelor of Science in Information Technology',
    'BSCS'      => 'Bachelor of Science in Computer Science',
    'BSED-PE'   => 'Bachelor of Secondary Education Major in Physical Education',
    'BSED-MATH' => 'Bachelor of Secondary Education Major in Mathematics',
    'BSPSY'     => 'Bachelor of Science in Psychology',
    'BSBA-OM'   => 'Bachelor of Science in Business Administration Major in Operations Management',
    'BACOM'     => 'Bachelor of Arts in Communication',
];
const M1_PROGRAMS = ['BSIT', 'BSCS', 'BSED-PE', 'BSED-MATH', 'BSPSY', 'BSBA-OM', 'BACOM'];
/** Codes stored by earlier versions => current code. Existing rows are read with the current code (nothing is
 *  rewritten); the current code is stored the next time the student is saved. 'BSEd' is not mapped (PE or Math?). */
const M1_PROGRAM_ALIASES = ['BS Psychology' => 'BSPSY', 'BSBA' => 'BSBA-OM'];
function m1_program_code(string $program): string
{
    foreach (M1_PROGRAM_ALIASES as $old => $new) {
        if (strcasecmp($old, $program) === 0) { return $new; }
    }
    return $program;
}
/** Final grades accepted for a subject (Student Handbook, Grading System): 1.00-3.00 in steps of 0.25 (Passed) and
 *  5.00 (Failed). 4.0 (Conditional Failure), INC, AW, unauthorized withdrawal and Dropped are not recorded by the system yet:
 *  how they are counted needs confirmation from the Registrar. */
const M1_GRADES    = ['1.00', '1.25', '1.50', '1.75', '2.00', '2.25', '2.50', '2.75', '3.00', '5.00'];
/** Subject type: NSTP subjects are recorded but never counted in a GWA (Student Handbook, Grading System). */
const M1_SUBJECT_TYPES = ['Academic', 'NSTP'];
/** Academic standing, set by the administrator. New students start as 'Pending Verification' until their standing
 *  is confirmed with the Registrar or the Dean (the Student Handbook places students on probation "upon the
 *  recommendation of the Dean"). Same default as the students.standing column. */
const M1_STANDINGS = ['Pending Verification', 'Good Standing', 'Probation'];
const M1_STANDING_DEFAULT = 'Pending Verification';
/** Account status of the student's AEI record (students.status). Separate from the academic status below and from the
 *  sign-in account (users.is_active, managed in Settings > User accounts). */
const M1_STATUSES  = ['Active', 'Inactive'];
/** Academic status = enrollment classification (students.academic_status, added by
 *  database/migrations/2026_12_academic_status.sql). NULL / empty = "Not recorded".
 *  OFFICIAL DEFINITIONS PENDING PLMun CONFIRMATION: the system stores these labels only and never derives them from
 *  grades. "UW" and "AW" are kept as the abbreviations given by the group; their meaning must be confirmed by the Registrar. */
const M1_ACADEMIC_STATUSES = ['Regular', 'Irregular', 'UW', 'AW'];
const M1_REMARKS   = ['Passed', 'Failed'];
const M1_MAX_IMPORT_ROWS = 500;

/** Validation problem with one message per field: ['field' => 'message']. */
class M1ValidationError extends RuntimeException
{
    public function __construct(public array $errors, string $message = 'Please fix the highlighted fields.')
    {
        parent::__construct($message);
    }
}

// ----------------------------------------------------------------------------------------------------------------
// Reading data
// ----------------------------------------------------------------------------------------------------------------

/** True when subject_records has the given optional column. The same code runs before and after a database update. */
function m1_has_column(string $column): bool
{
    static $has = [];
    if (!isset($has[$column])) {
        try { db()->query('SELECT ' . preg_replace('/[^a-z_]/', '', $column) . ' FROM subject_records LIMIT 0'); $has[$column] = true; }
        catch (PDOException $e) { $has[$column] = false; }
    }
    return $has[$column];
}

/** True when the students table has the given optional column (e.g. academic_status). Checked once per request.
 *  Call it BEFORE a transaction starts: on PostgreSQL a failed query would abort the open transaction. */
function m1_students_has_column(string $column): bool
{
    static $has = [];
    if (!isset($has[$column])) {
        try { db()->query('SELECT ' . preg_replace('/[^a-z_]/', '', $column) . ' FROM students LIMIT 0'); $has[$column] = true; }
        catch (PDOException $e) { $has[$column] = false; }
    }
    return $has[$column];
}

/** Optional students.academic_status column (database/migrations/2026_12_academic_status.sql). */
function m1_has_academic_status(): bool
{
    return m1_students_has_column('academic_status');
}

/** Optional is_test column: a test record is shown but never counted. */
function m1_has_is_test(): bool
{
    return m1_has_column('is_test');
}

/** Optional subject_type column (database/migrations/2026_11_defense_update.sql). Without it every record is Academic. */
function m1_has_subject_type(): bool
{
    return m1_has_column('subject_type');
}

/** True when the database accepts 0-unit NSTP records: it has subject_type and the update
 *  database/migrations/2026_11_nstp_zero_units.sql has been applied (recorded in schema_migrations). */
function m1_zero_unit_nstp_ready(): bool
{
    static $ready = null;
    if ($ready === null) {
        $ready = false;
        if (m1_has_subject_type()) {
            try {
                $st = db()->prepare('SELECT COUNT(*) FROM schema_migrations WHERE version = ?');
                $st->execute(['2026_11_nstp_zero_units']);
                $ready = (int)$st->fetchColumn() > 0;
            } catch (PDOException $e) { $ready = false; }
        }
    }
    return $ready;
}

/** Longest subject description the database accepts: 120 after database/migrations/2026_11_subject_title_120.sql
 *  (some official curriculum titles are 84-119 characters long), otherwise 80 (the original column size). */
function m1_title_max(): int
{
    static $max = null;
    if ($max === null) {
        $max = 80;
        try {
            if (db()->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql') {
                $len = db()->query("SELECT CHARACTER_MAXIMUM_LENGTH FROM information_schema.COLUMNS
                                     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'subject_records' AND COLUMN_NAME = 'subject_title'")->fetchColumn();
                $max = max(80, min(120, (int)$len));
            } else {   // SQLite test copies: TEXT has no length, so follow the recorded update
                $st = db()->prepare('SELECT COUNT(*) FROM schema_migrations WHERE version = ?');
                $st->execute(['2026_11_subject_title_120']);
                $max = (int)$st->fetchColumn() > 0 ? 120 : 80;
            }
        } catch (PDOException $e) { $max = 80; }
    }
    return $max;
}

/** Academic terms in chronological order (sort_order):
 *  [['id' => 'T1', 'name' => 'AY 2023-2024 1st Semester', 'ay' => '2023-2024', 'sem' => '1st Semester', 'termId' => 1, 'loaded' => true], ...] */
function m1_terms(): array
{
    static $terms = null;   // terms do not change during a request
    if ($terms === null) {
        // has_records: the term has at least one COUNTED grade (is_test = 0) for any student. Used only to choose which
        // terms the cohort charts plot; it is a yes/no per term and reveals no student's record.
        // Honors "missing records" is decided per student in js/data.js (gaps between that student's own terms).
        $counted = m1_has_is_test() ? ' AND r.is_test = 0' : '';
        $rows  = db()->query('SELECT t.term_id, t.term_code, t.term_name, t.academic_year, t.semester,
                                     EXISTS (SELECT 1 FROM subject_records r WHERE r.term_id = t.term_id' . $counted . ') AS has_records
                                FROM academic_terms t ORDER BY t.sort_order, t.term_id')->fetchAll();
        $rows  = m1_terms_in_time_order($rows);
        $terms = array_map(fn($t) => ['id' => $t['term_code'], 'name' => $t['term_name'], 'ay' => $t['academic_year'],
                                      'sem' => $t['semester'], 'termId' => (int)$t['term_id'], 'loaded' => (bool)$t['has_records']], $rows);
    }
    return $terms;
}

/**
 * Terms in time order. sort_order is normally already chronological; but when every term has a readable academic
 * year ("2024-2025") and semester (1st, 2nd, Summer/Midyear), that is used instead, so a term added later with a
 * wrong sort_order cannot put the charts' semesters out of order. If any term cannot be read, sort_order is kept.
 * Only the ORDER of the list changes here; nothing in the database is changed.
 */
function m1_terms_in_time_order(array $rows): array
{
    $keyed = [];
    foreach ($rows as $i => $t) {
        $sem = m1_semester_key((string)($t['semester'] ?? ''));
        $rank = ['1st' => 1, '2nd' => 2, 'summer' => 3, 'midyear' => 3, 'mid-year' => 3][$sem] ?? null;
        if (!preg_match('/^(\d{4})\s*[-\x{2013}\x{2014}]\s*\d{4}$/u', trim((string)($t['academic_year'] ?? '')), $m) || $rank === null) {
            return $rows;
        }
        $keyed[] = [(int)$m[1], $rank, $i, $t];
    }
    usort($keyed, fn($a, $b) => [$a[0], $a[1], $a[2]] <=> [$b[0], $b[1], $b[2]]);
    return array_map(fn($k) => $k[3], $keyed);
}

/** "1st Semester", "1st Sem", "1st", "first semester" -> "1st"  (used to match the CSV semester column). */
function m1_semester_key(string $s): string
{
    $s = strtolower(trim($s));
    $s = preg_replace('/\s*(semester|sem\.?)\s*$/', '', $s);
    return strtr(trim($s), ['first' => '1st', 'second' => '2nd']);
}

/** Find a term by academic year ("2024-2025") + semester ("1st Semester"). */
function m1_term_by_year_and_semester(string $year, string $semester): ?array
{
    $y = preg_replace('/\s*[-\x{2013}\x{2014}]\s*/u', '-', trim($year));
    foreach (m1_terms() as $t) {
        if ($y !== '' && $t['ay'] === $y && m1_semester_key($t['sem']) === m1_semester_key($semester) && m1_semester_key($semester) !== '') {
            return $t;
        }
    }
    return null;
}

function m1_term_by_code_or_name(string $value): ?array
{
    $v = strtolower(trim($value));
    foreach (m1_terms() as $t) {
        if ($v !== '' && ($v === strtolower($t['id']) || $v === strtolower($t['name']))) {
            return $t;
        }
    }
    return null;
}

/** "Cruz, Andrea L." - display format used by every screen. */
function m1_display_name(string $last, string $first, ?string $middle): string
{
    return student_display_name($last, $first, $middle);
}

/** Student rows in the shape the screens use (js/data.js S[]). $onlyId = one student only. */
function m1_students(?int $onlyId = null): array
{
    $withArchive = m1_students_has_column('archived_at');
    $sql = 'SELECT student_id, user_id, student_number, last_name, first_name, middle_name, program, year_level, section,
                   standing, status, ' . (m1_has_academic_status() ? 'academic_status' : 'NULL AS academic_status') . ', '
         . ($withArchive ? 'archived_at' : 'NULL AS archived_at') . '
              FROM students' . ($onlyId !== null ? ' WHERE student_id = ?' : '') . ' ORDER BY student_id';
    $st = db()->prepare($sql);
    $st->execute($onlyId !== null ? [$onlyId] : []);
    return array_map(fn($s) => [
        'id'         => (int)$s['student_id'],       // internal database Student ID (links records; not shown as the PLMun number)
        'num'        => $s['student_number'],         // official PLMun Student Number (also the sign-in username)
        'last'       => $s['last_name'],
        'first'      => $s['first_name'],
        'middle'     => $s['middle_name'],
        'name'       => m1_display_name($s['last_name'], $s['first_name'], $s['middle_name']),
        'prog'       => m1_program_code($s['program']),
        'yr'         => (int)$s['year_level'],
        'sec'        => (string)$s['section'],
        'st'         => $s['standing'],               // standing RECORDED by the administrator (the screens also evaluate it from grades)
        'status'     => $s['status'],                 // account status: Active / Inactive
        'acad'       => ($s['academic_status'] ?? '') !== '' ? $s['academic_status'] : null,   // academic status; null = not recorded
        'hasAccount' => $s['user_id'] !== null,
        'archived'   => $s['archived_at'] !== null,
    ], $st->fetchAll());
}

require_once __DIR__ . '/osa_screening.php';

/** Subject records in the shape the screens use (js/data.js R[]). $studentId = one student only.
 *  test = true: a record marked as test data (subject_records.is_test = 1). It is shown, labelled, but never counted
 *  in GWA, honors screening or analytics. Without the is_test column (see m1_has_is_test) no record is a test record. */
function m1_records(?int $studentId = null): array
{
    $sql = 'SELECT r.record_id, r.student_id, t.term_code, r.subject_code, r.subject_title, r.units, r.grade, r.remarks, '
         . (m1_has_is_test() ? 'r.is_test' : '0 AS is_test') . ', '
         . (m1_has_subject_type() ? 'r.subject_type' : "'Academic' AS subject_type") . '
              FROM subject_records r
              JOIN academic_terms t ON t.term_id = r.term_id'
         . ($studentId !== null ? ' WHERE r.student_id = ?' : '') . ' ORDER BY r.record_id';
    $st = db()->prepare($sql);
    $st->execute($studentId !== null ? [$studentId] : []);
    return array_map(fn($r) => [
        'rid'     => (int)$r['record_id'],
        'sid'     => (int)$r['student_id'],
        'tid'     => $r['term_code'],
        'code'    => $r['subject_code'],
        'title'   => $r['subject_title'],
        'units'   => (int)$r['units'],
        'grade'   => round((float)$r['grade'], 2),
        'remarks' => $r['remarks'],
        'test'    => (int)$r['is_test'] === 1,
        'type'    => $r['subject_type'] === 'NSTP' ? 'NSTP' : 'Academic',
    ], $st->fetchAll());
}

/** Students whose program is one of the seven programs (M1_PROGRAMS). Used by the Program Chair scope. */
function m1_students_in_programs(): array
{
    return array_values(array_filter(m1_students(), fn($s) => in_array($s['prog'], M1_PROGRAMS, true)));
}

/**
 * Module 1 data embedded in a page.
 * Admin and Registrar: all students and records. Student: ONLY the signed-in student's own row and records.
 * OSA (read-only): all students, but NO subject records. It receives the honors screening results and academic
 * summaries computed on the server (includes/osa_screening.php), so no raw subject-level grade reaches the browser.
 * Any other role receives no student data.
 */
function m1_page_data(array $user): array
{
    if ($user['role_key'] === ROLE_PROGRAM_CHAIR) {
        // Program Chair (read-only): the students of the seven programs in M1_PROGRAMS and their records.
        $students = m1_students_in_programs();
        $ids = array_flip(array_column($students, 'id'));
        $records = array_values(array_filter(m1_records(), fn($r) => isset($ids[$r['sid']])));
        return ['terms' => m1_terms(), 'students' => $students, 'records' => $records];
    }
    if ($user['role_key'] === ROLE_OSA) {
        $students = m1_students();
        $terms = m1_terms();
        return ['terms' => $terms, 'students' => $students, 'records' => [],
                'osa' => ['screen' => osa_screen_all($students, m1_records(), $terms)]];
    }
    if ($user['role_key'] === ROLE_ADMIN || $user['role_key'] === ROLE_REGISTRAR) {
        return ['terms' => m1_terms(), 'students' => m1_students(), 'records' => m1_records()];
    }
    if ($user['role_key'] !== ROLE_STUDENT || empty($user['student_id'])) {
        return ['terms' => m1_terms(), 'students' => [], 'records' => []];
    }
    $own = (int)$user['student_id'];
    return ['terms' => m1_terms(), 'students' => m1_students($own), 'records' => m1_records($own)];
}

/** Semester GWA = sum(units x grade) / sum(units), rounded to 2 decimals (Student Handbook, Grade Point Average).
 *  Callers pass counted academic records only (no test or NSTP records). Same as calcGWA() in js/data.js. */
function m1_calc_gwa(array $records): ?float
{
    $units = array_sum(array_map(fn($r) => (int)$r['units'], $records));
    if ($units === 0) {
        return null;
    }
    $sum = array_sum(array_map(fn($r) => (int)$r['units'] * (float)$r['grade'], $records));
    return round($sum / $units, 2);
}

/** GWA per term for one student (test and NSTP records not counted):
 *  [['term' => 'T1', 'name' => ..., 'subjects' => n, 'units' => n, 'gwa' => x|null, 'testSubjects' => n], ...] */
function m1_term_summary(array $records): array
{
    $out = [];
    foreach (m1_terms() as $t) {
        $all = array_values(array_filter($records, fn($r) => $r['tid'] === $t['id']));
        $rs  = array_values(array_filter($all, fn($r) => empty($r['test']) && ($r['type'] ?? 'Academic') !== 'NSTP'));
        $out[] = ['term' => $t['id'], 'name' => $t['name'], 'academicYear' => $t['ay'], 'semester' => $t['sem'], 'subjects' => count($rs),
                  'units' => array_sum(array_column($rs, 'units')), 'gwa' => m1_calc_gwa($rs), 'testSubjects' => count($all) - count($rs)];
    }
    return $out;
}

// ----------------------------------------------------------------------------------------------------------------
// Validation (mirrors the browser checks in js/app.js and validateSubject() in js/data.js)
// ----------------------------------------------------------------------------------------------------------------

const M1_NAME_RE = '/^[\p{L}][\p{L} .\'-]{0,59}$/u';

/** Split "Last, First M." into [last, first, middle|null] (CSV "name" column). */
function m1_split_name(string $name): ?array
{
    $name = trim($name);
    if (!preg_match('/^[^<>&"]+,\s*[^<>&"]+$/', $name)) {
        return null;
    }
    [$last, $rest] = array_map('trim', explode(',', $name, 2));
    $parts  = preg_split('/\s+/', $rest);
    $middle = null;
    if (count($parts) > 1 && preg_match('/^[A-Za-z]\.?$/', (string)end($parts))) {
        $middle = array_pop($parts);
    }
    return [$last, implode(' ', $parts), $middle];
}

/** Validate one student profile. Returns clean values or throws M1ValidationError. */
function m1_validate_student(array $in): array
{
    $g = fn(string $k) => trim((string)($in[$k] ?? ''));
    $v = [
        'student_id'     => $g('student_id'),
        'student_number' => $g('student_number'),
        'last_name'      => preg_replace('/\s+/', ' ', $g('last_name')),
        'first_name'     => preg_replace('/\s+/', ' ', $g('first_name')),
        'middle_name'    => preg_replace('/\s+/', ' ', $g('middle_name')),
        'program'        => $g('program'),
        'year_level'     => $g('year_level'),
        'section'        => strtoupper($g('section')),
        'standing'       => $g('standing') === '' ? M1_STANDING_DEFAULT : $g('standing'),
        'status'         => $g('status') === '' ? 'Active' : $g('status'),
        'academic_status' => $g('academic_status'),
    ];
    // Accept values in any letter case ("bsit", "probation") and store the official spelling.
    foreach ([['program', M1_PROGRAMS], ['standing', M1_STANDINGS], ['status', M1_STATUSES], ['academic_status', M1_ACADEMIC_STATUSES]] as [$k, $list]) {
        foreach ($list as $opt) {
            if (strcasecmp($opt, $v[$k]) === 0) { $v[$k] = $opt; }
        }
    }
    // An earlier code (BS Psychology, BSBA) is stored as the current code. The official program name is accepted too
    // (e.g. in a CSV file) and stored as its program code.
    $v['program'] = m1_program_code($v['program']);
    foreach (M1_PROGRAM_NAMES as $code => $name) {
        if (strcasecmp($name, $v['program']) === 0) { $v['program'] = $code; }
    }
    $e = [];
    if (!preg_match('/^[1-9]\d{0,8}$/', $v['student_id']))                 $e['student_id'] = 'Student ID (system) must be a positive whole number (up to 9 digits).';
    if (!preg_match('/^[A-Za-z0-9][A-Za-z0-9-]{3,19}$/', $v['student_number'])) $e['student_number'] = 'Student number must be 4-20 letters, numbers or dashes.';
    if (!preg_match(M1_NAME_RE, $v['last_name']))                          $e['last_name'] = 'Last name is required (letters, spaces, dot, apostrophe or dash; up to 60).';
    if (!preg_match(M1_NAME_RE, $v['first_name']))                         $e['first_name'] = 'First name is required (letters, spaces, dot, apostrophe or dash; up to 60).';
    if ($v['middle_name'] !== '' && !preg_match(M1_NAME_RE, $v['middle_name'])) $e['middle_name'] = 'Middle name contains characters that are not allowed.';
    if (!in_array($v['program'], M1_PROGRAMS, true))                       $e['program'] = 'Choose one of the seven programs: ' . implode(', ', M1_PROGRAMS) . '.';
    if (!preg_match('/^[1-4]$/', $v['year_level']))                        $e['year_level'] = 'Year level must be 1-4.';
    if (!preg_match('/^[A-Z0-9]{1,3}$/', $v['section']))                   $e['section'] = 'Section must be 1-3 letters/numbers.';
    if (!in_array($v['standing'], M1_STANDINGS, true))                     $e['standing'] = 'Standing must be Pending Verification, Good Standing or Probation.';
    if (!in_array($v['status'], M1_STATUSES, true))                        $e['status'] = 'Account status must be Active or Inactive.';
    if ($v['academic_status'] !== '' && !in_array($v['academic_status'], M1_ACADEMIC_STATUSES, true))
        $e['academic_status'] = 'Academic status must be empty (not recorded) or one of: ' . implode(', ', M1_ACADEMIC_STATUSES) . '.';
    if ($e) {
        throw new M1ValidationError($e);
    }
    $v['student_id']  = (int)$v['student_id'];
    $v['year_level']  = (int)$v['year_level'];
    $v['middle_name'] = $v['middle_name'] === '' ? null : $v['middle_name'];
    $v['academic_status'] = $v['academic_status'] === '' ? null : $v['academic_status'];
    return $v;
}

/** Validate one subject record. Returns clean values or throws M1ValidationError (same rules as validateSubject()). */
function m1_validate_record(array $in): array
{
    $v = [
        'code'    => strtoupper(trim((string)($in['code'] ?? ''))),
        'title'   => trim((string)($in['title'] ?? '')),
        'units'   => trim((string)($in['units'] ?? '')),
        'grade'   => trim((string)($in['grade'] ?? '')),
        'remarks' => trim((string)($in['remarks'] ?? '')),
        'type'    => trim((string)($in['type'] ?? '')),
    ];
    if ($v['type'] === '') {
        $v['type'] = 'Academic';
    }
    foreach (M1_SUBJECT_TYPES as $opt) {
        if (strcasecmp($opt, $v['type']) === 0) { $v['type'] = $opt; }
    }
    if (preg_match('/^\d(\.\d{1,2})?$/', $v['grade'])) {
        $v['grade'] = number_format((float)$v['grade'], 2, '.', '');
    }
    if ($v['remarks'] === '' && in_array($v['grade'], M1_GRADES, true)) {
        $v['remarks'] = m1_auto_remark($v['grade']);
    }
    foreach (M1_REMARKS as $opt) {
        if (strcasecmp($opt, $v['remarks']) === 0) { $v['remarks'] = $opt; }
    }
    $e = [];
    if (!preg_match('/^[A-Za-z0-9][A-Za-z0-9 \-]{1,11}$/', $v['code'])) $e['code'] = 'Subject code is required (2-12 letters/numbers).';
    $len = mb_strlen($v['title']);
    $tmax = m1_title_max();
    if ($len < 3 || $len > $tmax || preg_match('/[<>]/', $v['title'])) {
        $e['title'] = "Subject description is required (3-$tmax characters, no < >)."
                    . ($len > $tmax && $tmax < 120 ? ' Official titles of up to 120 characters need the database update 2026_11_subject_title_120.sql.' : '');
    }
    if (!preg_match('/^\d+$/', $v['units']) || (int)$v['units'] > 12) {
        $e['units'] = 'Units must be a whole number from 1 to 12 (0 only for NSTP).';
    } elseif ((int)$v['units'] === 0) {
        // 0 units only for NSTP (curriculum checklists: NSTP001/NSTP002 have 0 units), and only after the database
        // update that allows it (database/migrations/2026_11_nstp_zero_units.sql).
        if ($v['type'] !== 'NSTP')        $e['units'] = 'Units must be from 1 to 12. 0 units is allowed only when the subject type is NSTP.';
        elseif (!m1_zero_unit_nstp_ready()) $e['units'] = '0-unit NSTP subjects need the database update 2026_11_nstp_zero_units.sql. Ask the administrator to import it.';
    }
    $gradeOk = in_array($v['grade'], M1_GRADES, true);
    if (!$gradeOk)                                                      $e['grade'] = 'Enter a grade from the grading scale: 1.00 to 3.00 in steps of 0.25, or 5.00.';
    if (!in_array($v['type'], M1_SUBJECT_TYPES, true))                  $e['type'] = 'Subject type must be Academic or NSTP.';
    if (!in_array($v['remarks'], M1_REMARKS, true))                     $e['remarks'] = 'Remarks must be Passed or Failed.';
    elseif ($gradeOk && $v['remarks'] !== m1_auto_remark($v['grade'])) $e['remarks'] = 'Remarks must match the grade: 1.00-3.00 is Passed and 5.00 is Failed.';
    if ($e) {
        throw new M1ValidationError($e);
    }
    $v['units'] = (int)$v['units'];
    return $v;
}

/** Remarks follow the grade: 1.00-3.00 Passed, 5.00 Failed (same as autoRemark() in js/data.js). */
function m1_auto_remark(string $grade): string
{
    return (float)$grade <= 3 ? 'Passed' : 'Failed';
}

/** Extra INSERT column for subject_type when the database has it: [column SQL, placeholder SQL]. */
function m1_type_sql(): array
{
    return m1_has_subject_type() ? [', subject_type', ', ?'] : ['', ''];
}

// ----------------------------------------------------------------------------------------------------------------
// Students: add / edit / import
// ----------------------------------------------------------------------------------------------------------------

function m1_student_row(int $id): ?array
{
    $st = db()->prepare('SELECT student_id, user_id, student_number, standing, status, '
                       . (m1_has_academic_status() ? 'academic_status' : 'NULL AS academic_status') . ' FROM students WHERE student_id = ?');
    $st->execute([$id]);
    return $st->fetch() ?: null;
}

/** Insert or update one student (inside the caller's transaction when there is one). Returns 'added' or 'updated'. */
function m1_write_student(array $v, bool $isNew): string
{
    $now = now_sql();
    $existing = m1_student_row($v['student_id']);
    if ($isNew && $existing) {
        throw new M1ValidationError(['student_id' => "Student ID {$v['student_id']} already exists."]);
    }
    if (!$isNew && !$existing) {
        throw new M1ValidationError(['student_id' => "Student ID {$v['student_id']} was not found."]);
    }
    // Student number: unique among students, and not used as another account's sign-in name.
    $st = db()->prepare('SELECT student_id FROM students WHERE student_number = ? AND student_id <> ?');
    $st->execute([$v['student_number'], $v['student_id']]);
    if ($other = $st->fetchColumn()) {
        throw new M1ValidationError(['student_number' => "Student number {$v['student_number']} is already used by Student ID $other."]);
    }
    if ($existing && $existing['user_id'] !== null && strcasecmp((string)$existing['student_number'], $v['student_number']) !== 0) {
        throw new M1ValidationError(['student_number' => 'This student has a sign-in account, so the student number (their username) cannot be changed here.']);
    }
    $st = db()->prepare('SELECT user_id FROM users WHERE username = ?');
    $st->execute([$v['student_number']]);
    $uid = $st->fetchColumn();
    if ($uid !== false && (!$existing || (int)$uid !== (int)$existing['user_id'])) {
        throw new M1ValidationError(['student_number' => 'That student number is already used as a sign-in username.']);
    }

    // Academic status is written only when the database has the column (migration 2026_12_academic_status.sql).
    // Without it, a chosen academic status cannot be saved, so say so instead of dropping it silently.
    $withAcad = m1_has_academic_status();
    if (!$withAcad && ($v['academic_status'] ?? null) !== null) {
        throw new M1ValidationError(['academic_status' => 'Academic status needs the database update 2026_12_academic_status.sql. Ask the administrator to apply it.']);
    }
    if ($isNew) {
        db()->prepare(
            'INSERT INTO students (student_id, user_id, student_number, last_name, first_name, middle_name, program, year_level,
                                   section, standing, status, ' . ($withAcad ? 'academic_status, ' : '') . 'prototype_ref, created_at, updated_at)
             VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ' . ($withAcad ? '?, ' : '') . 'NULL, ?, ?)'
        )->execute(array_merge([$v['student_id'], $v['student_number'], $v['last_name'], $v['first_name'], $v['middle_name'],
                    $v['program'], $v['year_level'], $v['section'], $v['standing'], $v['status']],
                    $withAcad ? [$v['academic_status']] : [], [$now, $now]));
        return 'added';
    }
    db()->prepare(
        'UPDATE students SET student_number = ?, last_name = ?, first_name = ?, middle_name = ?, program = ?, year_level = ?,
                             section = ?, standing = ?, status = ?, ' . ($withAcad ? 'academic_status = ?, ' : '') . 'updated_at = ?
          WHERE student_id = ?'
    )->execute(array_merge([$v['student_number'], $v['last_name'], $v['first_name'], $v['middle_name'], $v['program'],
                $v['year_level'], $v['section'], $v['standing'], $v['status']],
                $withAcad ? [$v['academic_status']] : [], [$now, $v['student_id']]));
    // Keep the linked account's display name in step with the profile.
    if ($existing['user_id'] !== null) {
        db()->prepare('UPDATE users SET full_name = ?, updated_at = ? WHERE user_id = ?')
            ->execute([m1_display_name($v['last_name'], $v['first_name'], $v['middle_name']), $now, $existing['user_id']]);
    }
    return 'updated';
}

/** Archive a student profile and soft-delete its linked student login in one transaction. */
function m1_archive_student(int $studentId): void
{
    // Check optional schema before opening the transaction; a failed PostgreSQL probe aborts its transaction.
    if (!m1_students_has_column('archived_at')) {
        throw new AccountError('Student archiving is not available yet. Apply the student archive database migration first.');
    }
    // Probe before the transaction (important for PostgreSQL); this column is required only when a login is linked.
    $hasAccountSoftDelete = users_has_deleted_at();

    $pdo = db();
    $pdo->beginTransaction();
    try {
        $st = $pdo->prepare('SELECT user_id, archived_at FROM students WHERE student_id = ? FOR UPDATE');
        $st->execute([$studentId]);
        $student = $st->fetch();
        if (!$student) {
            throw new AccountError('Student profile not found. Reload the page and try again.');
        }
        if ($student['archived_at'] !== null) {
            throw new AccountError('This student profile has already been archived.');
        }

        $now = now_sql();
        $upStudent = $pdo->prepare('UPDATE students SET archived_at = ?, updated_at = ? WHERE student_id = ? AND archived_at IS NULL');
        $upStudent->execute([$now, $now, $studentId]);
        if ($upStudent->rowCount() !== 1) {
            throw new AccountError('The student profile was changed just now. Reload and try again.');
        }

        // Students without login accounts can still be archived. Existing deleted accounts are left entirely unchanged.
        if ($student['user_id'] !== null) {
            if (!$hasAccountSoftDelete) {
                throw new AccountError('This student has a linked login account, so archiving requires the account soft-delete database update first.');
            }
            $account = $pdo->prepare('SELECT r.role_key, u.deleted_at FROM users u JOIN roles r ON r.role_id = u.role_id WHERE u.user_id = ? FOR UPDATE');
            $account->execute([(int)$student['user_id']]);
            $linked = $account->fetch();
            if (!$linked || $linked['role_key'] !== ROLE_STUDENT) {
                throw new AccountError('The linked login account is missing or is not a student account. No changes were saved.');
            }
            if ($linked['deleted_at'] === null) {
                $upAccount = $pdo->prepare('UPDATE users SET deleted_at = ?, is_active = 0, updated_at = ? WHERE user_id = ? AND deleted_at IS NULL');
                $upAccount->execute([$now, $now, (int)$student['user_id']]);
                if ($upAccount->rowCount() !== 1) {
                    throw new AccountError('The linked account was changed just now. No changes were saved; reload and try again.');
                }
            }
        }
        $pdo->commit();
    } catch (Throwable $ex) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $ex;
    }
}

/** Add Student / Edit Student form. */
function m1_save_student(array $in, bool $isNew): array
{
    $v = m1_validate_student($in);
    m1_has_academic_status();   // optional-column check before the transaction (see m1_students_has_column)
    $pdo = db();
    $pdo->beginTransaction();
    try {
        m1_write_student($v, $isNew);
        $pdo->commit();
    } catch (Throwable $ex) {
        $pdo->rollBack();
        throw $ex;
    }
    return $v;
}

/**
 * Student CSV import (columns: student_id, name, program, year_level, section, student_number
 * [, academic_status, status, standing]; "name" may be replaced by last_name/first_name/middle_name columns).
 * Basic profile import: academic STANDING is not required. It is evaluated on the screens from the academic records
 * (js/data.js standingOf). An optional standing column is still accepted for older files.
 * When an existing student is updated ("Update" ticked), an EMPTY or missing standing / status / academic_status
 * keeps the value already stored - an import never resets a recorded value to the default.
 * $rows: [['line' => n, 'data' => [...], 'overwrite' => bool], ...]. Rows are re-validated here.
 * Valid new rows are added; existing IDs are updated only when overwrite is ticked; everything else is reported.
 */
function m1_import_students(array $rows): array
{
    if (count($rows) > M1_MAX_IMPORT_ROWS) {
        throw new M1ValidationError(['file' => 'At most ' . M1_MAX_IMPORT_ROWS . ' rows can be imported at once.']);
    }
    $results = [];
    $seenId = $seenNum = [];
    m1_has_academic_status();   // optional-column check before the transaction (see m1_students_has_column)
    $pdo = db();
    $pdo->beginTransaction();
    try {
        foreach ($rows as $k => $row) {
            $line = (int)($row['line'] ?? $k + 2);
            $d = is_array($row['data'] ?? null) ? $row['data'] : [];
            // Keep stored values that the file leaves empty (existing students only).
            $old = preg_match('/^[1-9]\d{0,8}$/', trim((string)($d['student_id'] ?? ''))) ? m1_student_row((int)$d['student_id']) : null;
            if ($old) {
                foreach (['standing', 'status', 'academic_status'] as $keep) {
                    if (trim((string)($d[$keep] ?? '')) === '' && ($old[$keep] ?? null) !== null) {
                        $d[$keep] = $old[$keep];
                    }
                }
            }
            try {
                if (trim((string)($d['last_name'] ?? '')) === '' && isset($d['name'])) {
                    $p = m1_split_name((string)$d['name']);
                    if (!$p) {
                        throw new M1ValidationError(['name' => 'Name must look like "Last, First M."']);
                    }
                    [$d['last_name'], $d['first_name'], $d['middle_name']] = $p;
                }
                $v = m1_validate_student($d);
                if (isset($seenId[$v['student_id']]))  throw new M1ValidationError(['student_id' => 'Duplicate student ID earlier in this file']);
                if (isset($seenNum[strtolower($v['student_number'])])) throw new M1ValidationError(['student_number' => 'Duplicate student number earlier in this file']);
                $seenId[$v['student_id']] = $seenNum[strtolower($v['student_number'])] = true;
                $exists = m1_student_row($v['student_id']) !== null;
                if ($exists && empty($row['overwrite'])) {
                    $results[] = ['line' => $line, 'result' => 'skipped', 'message' => 'Already exists (not updated)'];
                    continue;
                }
                $results[] = ['line' => $line, 'result' => m1_write_student($v, !$exists), 'message' => ''];
            } catch (M1ValidationError $ex) {
                $results[] = ['line' => $line, 'result' => 'rejected', 'message' => implode('; ', $ex->errors)];
            }
        }
        $pdo->commit();
    } catch (Throwable $ex) {
        $pdo->rollBack();
        throw $ex;
    }
    return $results;
}

// ----------------------------------------------------------------------------------------------------------------
// Subject records: add / save a term / import
// ----------------------------------------------------------------------------------------------------------------

function m1_require_student_and_term(int $studentId, string $termCode): array
{
    if (!m1_student_row($studentId)) {
        throw new M1ValidationError(['student_id' => 'Student not found.']);
    }
    $t = m1_term_by_code_or_name($termCode);
    if (!$t) {
        throw new M1ValidationError(['term' => 'Academic term not found.']);
    }
    return $t;
}

/** Add Subject (one record). */
function m1_add_record(int $studentId, string $termCode, array $in, int $adminId): void
{
    $t = m1_require_student_and_term($studentId, $termCode);
    $v = m1_validate_record($in);
    $st = db()->prepare('SELECT 1 FROM subject_records WHERE student_id = ? AND term_id = ? AND subject_code = ?');
    $st->execute([$studentId, $t['termId'], $v['code']]);
    if ($st->fetchColumn()) {
        throw new M1ValidationError(['code' => "{$v['code']} already exists for this student and term."]);
    }
    $now = now_sql();
    [$tc, $tp] = m1_type_sql();
    $vals = [$studentId, $t['termId'], $v['code'], $v['title'], $v['units'], $v['grade'], $v['remarks'], $adminId, $adminId, $now, $now];
    if ($tc) { $vals[] = $v['type']; }
    db()->prepare(
        "INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, units, grade, remarks, created_by, updated_by, created_at, updated_at$tc)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?$tp)"
    )->execute($vals);
}

/**
 * Edit Grades -> Save Changes: the complete list of subjects for one student in one term.
 * Rows with "rid" keep their record ID; rows without are new; rows that are missing are deleted. All-or-nothing.
 * Errors: ['rows' => ['Row 2: ...', ...]].
 */
function m1_save_term(int $studentId, string $termCode, array $rows, int $adminId): void
{
    $t = m1_require_student_and_term($studentId, $termCode);
    $st = db()->prepare('SELECT record_id, subject_code, subject_title, units, grade, remarks, ' . (m1_has_is_test() ? 'is_test' : '0 AS is_test') . ', '
                       . (m1_has_subject_type() ? 'subject_type' : "'Academic' AS subject_type") . ', created_by, created_at, updated_by, updated_at
                           FROM subject_records WHERE student_id = ? AND term_id = ?');
    $st->execute([$studentId, $t['termId']]);
    $old = [];
    foreach ($st->fetchAll() as $r) {
        $old[(int)$r['record_id']] = $r;
    }

    $clean = $errors = $seen = [];
    foreach (array_values($rows) as $k => $row) {
        $n = $k + 1;
        try {
            $v = m1_validate_record(is_array($row) ? $row : []);
            if (isset($seen[$v['code']])) {
                throw new M1ValidationError(['code' => "Duplicate subject code \"{$v['code']}\" in this term."]);
            }
            $seen[$v['code']] = true;
            $rid = isset($row['rid']) && $row['rid'] !== '' && $row['rid'] !== null ? (int)$row['rid'] : null;
            if ($rid !== null && !isset($old[$rid])) {
                throw new M1ValidationError(['rid' => 'This record does not belong to the selected student and term. Reload the page.']);
            }
            $v['rid'] = $rid;
            $clean[] = $v;
        } catch (M1ValidationError $ex) {
            foreach ($ex->errors as $m) {
                $errors[] = "Row $n: $m";
            }
        }
    }
    if ($errors) {
        throw new M1ValidationError(['rows' => $errors], 'Please fix the highlighted rows.');
    }

    $now = now_sql();
    $pdo = db();
    $pdo->beginTransaction();
    try {
        // Remove the term's rows, then write the edited list back (existing rows keep their ID, creation details and
        // test flag - so saving a term never turns a test record into a counted one, or the reverse).
        $pdo->prepare('DELETE FROM subject_records WHERE student_id = ? AND term_id = ?')->execute([$studentId, $t['termId']]);
        $withTest = m1_has_is_test();
        [$tc, $tp] = m1_type_sql();
        $ins = $pdo->prepare(
            'INSERT INTO subject_records (record_id, student_id, term_id, subject_code, subject_title, units, grade, remarks, '
            . ($withTest ? 'is_test, ' : '') . "created_by, updated_by, created_at, updated_at$tc)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, " . ($withTest ? '?, ' : '') . "?, ?, ?, ?$tp)"
        );
        foreach ($clean as $v) {
            $o = $v['rid'] !== null ? $old[$v['rid']] : null;
            $same = $o && $o['subject_code'] === $v['code'] && $o['subject_title'] === $v['title'] && (int)$o['units'] === $v['units']
                 && number_format((float)$o['grade'], 2, '.', '') === $v['grade'] && $o['remarks'] === $v['remarks']
                 && $o['subject_type'] === $v['type'];
            $vals = [$v['rid'], $studentId, $t['termId'], $v['code'], $v['title'], $v['units'], $v['grade'], $v['remarks']];
            if ($withTest) { $vals[] = $o ? (int)$o['is_test'] : 0; }
            array_push($vals, $o ? $o['created_by'] : $adminId, $same ? $o['updated_by'] : $adminId,
                       $o ? $o['created_at'] : $now, $same ? $o['updated_at'] : $now);
            if ($tc) { $vals[] = $v['type']; }
            $ins->execute($vals);
        }
        $pdo->commit();
    } catch (Throwable $ex) {
        $pdo->rollBack();
        throw $ex;
    }
}

/**
 * Academic records CSV import. Columns: student_id, subject_code, units, grade [, remarks], plus
 *   the term: "term" (code T1 or the stored term_name) OR "academic_year" + "semester";
 *   the description: "subject_description" (or "subject_title").
 * $rows: [['line' => n, 'data' => [...], 'overwrite' => bool], ...]. Everything is re-validated here.
 */
function m1_import_records(array $rows, int $adminId): array
{
    if (count($rows) > M1_MAX_IMPORT_ROWS) {
        throw new M1ValidationError(['file' => 'At most ' . M1_MAX_IMPORT_ROWS . ' rows can be imported at once.']);
    }
    $results = $seen = [];
    $now = now_sql();
    $pdo = db();
    $find = $pdo->prepare('SELECT record_id FROM subject_records WHERE student_id = ? AND term_id = ? AND subject_code = ?');
    [$tc, $tp] = m1_type_sql();
    $ins  = $pdo->prepare("INSERT INTO subject_records (student_id, term_id, subject_code, subject_title, units, grade, remarks, created_by, updated_by, created_at, updated_at$tc)
                           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?$tp)");
    $upd  = $pdo->prepare('UPDATE subject_records SET subject_title = ?, units = ?, grade = ?, remarks = ?, updated_by = ?, updated_at = ?'
                          . ($tc ? ', subject_type = ?' : '') . ' WHERE record_id = ?');
    $pdo->beginTransaction();
    try {
        foreach ($rows as $k => $row) {
            $line = (int)($row['line'] ?? $k + 2);
            $d = is_array($row['data'] ?? null) ? $row['data'] : [];
            $errs = [];
            // The student can be given by the internal Student ID (system) or by the official Student Number.
            $sidRaw = trim((string)($d['student_id'] ?? ''));
            $numRaw = trim((string)($d['student_number'] ?? ''));
            $sid = preg_match('/^[1-9]\d{0,8}$/', $sidRaw) ? (int)$sidRaw : 0;
            if ($sidRaw === '' && $numRaw !== '') {
                $sid = m1_student_id_by_number($numRaw) ?? 0;
                if (!$sid) $errs[] = "Student number \"$numRaw\" not found";
            } elseif (!$sid || !m1_student_row($sid)) {
                $errs[] = "Student ID \"$sidRaw\" not found";
            } elseif ($numRaw !== '' && m1_student_id_by_number($numRaw) !== $sid) {
                $errs[] = "Student ID $sid and student number \"$numRaw\" belong to different students";
            }
            $byYear = trim((string)($d['term'] ?? '')) === '' && (isset($d['academic_year']) || isset($d['semester']));
            $t = $byYear ? m1_term_by_year_and_semester((string)($d['academic_year'] ?? ''), (string)($d['semester'] ?? ''))
                         : m1_term_by_code_or_name((string)($d['term'] ?? ''));
            if (!$t) $errs[] = $byYear
                ? 'Academic year "' . trim((string)($d['academic_year'] ?? '')) . '" / semester "' . trim((string)($d['semester'] ?? '')) . '" is not a known term'
                : 'Invalid or missing term "' . trim((string)($d['term'] ?? '')) . '"';
            $rec = ['code' => $d['subject_code'] ?? '', 'title' => $d['subject_description'] ?? ($d['subject_title'] ?? ''), 'units' => $d['units'] ?? '',
                    'grade' => $d['grade'] ?? '', 'remarks' => $d['remarks'] ?? '', 'type' => $d['subject_type'] ?? ''];
            $v = null;
            try {
                $v = m1_validate_record($rec);
            } catch (M1ValidationError $ex) {
                $errs = array_merge($errs, array_values($ex->errors));
            }
            if (!$errs) {
                $key = "$sid|{$t['termId']}|{$v['code']}";
                if (isset($seen[$key])) $errs[] = 'Duplicate of an earlier row in this file';
                $seen[$key] = true;
            }
            if ($errs) {
                $results[] = ['line' => $line, 'result' => 'rejected', 'message' => implode('; ', $errs)];
                continue;
            }
            $find->execute([$sid, $t['termId'], $v['code']]);
            $rid = $find->fetchColumn();
            if ($rid !== false) {
                if (empty($row['overwrite'])) {
                    $results[] = ['line' => $line, 'result' => 'skipped', 'message' => 'Already exists (not overwritten)'];
                    continue;
                }
                $upd->execute($tc ? [$v['title'], $v['units'], $v['grade'], $v['remarks'], $adminId, $now, $v['type'], $rid]
                                  : [$v['title'], $v['units'], $v['grade'], $v['remarks'], $adminId, $now, $rid]);
                $results[] = ['line' => $line, 'result' => 'updated', 'message' => ''];
            } else {
                $vals = [$sid, $t['termId'], $v['code'], $v['title'], $v['units'], $v['grade'], $v['remarks'], $adminId, $adminId, $now, $now];
                if ($tc) { $vals[] = $v['type']; }
                $ins->execute($vals);
                $results[] = ['line' => $line, 'result' => 'added', 'message' => ''];
            }
        }
        $pdo->commit();
    } catch (Throwable $ex) {
        $pdo->rollBack();
        throw $ex;
    }
    return $results;
}

/** Internal Student ID of the student with this official Student Number (letter case ignored), or null. */
function m1_student_id_by_number(string $number): ?int
{
    $st = db()->prepare('SELECT student_id FROM students WHERE LOWER(student_number) = LOWER(?)');
    $st->execute([trim($number)]);
    $id = $st->fetchColumn();
    return $id === false ? null : (int)$id;
}

/** Count results by type: ['added' => n, 'updated' => n, 'skipped' => n, 'rejected' => n]. */
function m1_count_results(array $results): array
{
    $c = ['added' => 0, 'updated' => 0, 'skipped' => 0, 'rejected' => 0];
    foreach ($results as $r) {
        $c[$r['result']]++;
    }
    return $c;
}
