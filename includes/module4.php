<?php
/**
 * Co-curricular activities (server side). Tables: activities, activity_categories
 * (database/migrations/2026_11_defense_update.sql).
 *
 * Workflow: Submitted -> Verified or Rejected.
 * This is AEI prototype functionality, NOT the official PLMun procedure. The documented process: students keep their
 * certificates and submit a certificate portfolio to OSA once a year (2nd-semester final examinations); OSA records and
 * finalizes the points; the Director may recommend students for recognition. AEI computes no points.
 *   - A student may submit activities for their own record, and edit or withdraw them while they are Submitted
 *     or Rejected (editing a rejected activity submits it again).
 *   - The Admin may add, edit, verify, reject and delete any activity, and manage the category list.
 * Only Verified activities are counted in summaries and reports. No co-curricular score is calculated.
 * All queries use PDO prepared statements; the student of a Student account always comes from the session.
 */
declare(strict_types=1);

const M4_STATUSES = ['Submitted', 'Verified', 'Rejected'];
/** Participation levels, taken from the award tables in the Student Handbook (Honors and Awards). */
const M4_LEVELS   = ['College', 'University', 'Barangay', 'City', 'Regional', 'National', 'International'];

/** True when the activities tables exist (after the database update). */
function m4_ready(): bool
{
    static $ready = null;
    if ($ready === null) {
        try { db()->query('SELECT 1 FROM activities LIMIT 0'); db()->query('SELECT 1 FROM activity_categories LIMIT 0'); $ready = true; }
        catch (PDOException $e) { $ready = false; }
    }
    return $ready;
}

function m4_categories(): array
{
    return array_map('strval', db()->query('SELECT name FROM activity_categories ORDER BY sort_order, name')->fetchAll(PDO::FETCH_COLUMN));
}

/** Activities in the shape the screens use. $studentId = one student only. */
function m4_activities(?int $studentId = null): array
{
    $sql = 'SELECT a.*, s.user_id AS student_user_id, r.full_name AS reviewer
              FROM activities a
              JOIN students s ON s.student_id = a.student_id
              LEFT JOIN users r ON r.user_id = a.reviewed_by'
         . ($studentId !== null ? ' WHERE a.student_id = ?' : '') . ' ORDER BY a.activity_id';
    $st = db()->prepare($sql);
    $st->execute($studentId !== null ? [$studentId] : []);
    return array_map(fn($a) => [
        'aid'        => (int)$a['activity_id'],
        'sid'        => (int)$a['student_id'],
        'title'      => $a['title'],
        'cat'        => $a['category'],
        'org'        => (string)$a['organization'],
        'role'       => (string)$a['role'],
        'level'      => $a['level'],
        'year'       => $a['academic_year'],
        'achv'       => (string)$a['recognition'],
        'desc'       => (string)$a['description'],
        'ver'        => $a['status'],
        'remarks'    => (string)$a['review_remarks'],
        'reviewer'   => (string)($a['reviewer'] ?? ''),
        'reviewedAt' => (string)$a['reviewed_at'],
        'bySelf'     => $a['submitted_by'] !== null && $a['student_user_id'] !== null && (int)$a['submitted_by'] === (int)$a['student_user_id'],
        'updatedAt'  => (string)$a['updated_at'],
    ], $st->fetchAll());
}

/** Co-curricular data embedded in a page. Admin: every activity. Student: only their own. */
function m4_page_data(array $user): array
{
    if (!m4_ready()) {
        return ['ready' => false, 'categories' => [], 'levels' => M4_LEVELS, 'activities' => []];
    }
    // Program Chair (read-only): every activity of the students in the seven programs, in every status.
    if ($user['role_key'] === ROLE_PROGRAM_CHAIR) {
        $inScope = array_flip(array_column(m1_students_in_programs(), 'id'));
        $acts = array_values(array_filter(m4_activities(null), fn($a) => isset($inScope[$a['sid']])));
        return ['ready' => true, 'categories' => m4_categories(), 'levels' => M4_LEVELS, 'activities' => $acts];
    }
    // OSA (read-only): the VERIFIED activities of every student. Submitted and Rejected entries are not sent to OSA.
    if ($user['role_key'] === ROLE_OSA) {
        $verified = array_values(array_filter(m4_activities(null), fn($a) => $a['ver'] === 'Verified'));
        return ['ready' => true, 'categories' => m4_categories(), 'levels' => M4_LEVELS, 'activities' => $verified];
    }
    // Registrar (and any other role) has no access to co-curricular activities: nothing is sent to the page.
    if ($user['role_key'] !== ROLE_ADMIN && $user['role_key'] !== ROLE_STUDENT) {
        return ['ready' => false, 'categories' => [], 'levels' => M4_LEVELS, 'activities' => []];
    }
    $own = $user['role_key'] === ROLE_ADMIN ? null : (int)$user['student_id'];
    return ['ready' => true, 'categories' => m4_categories(), 'levels' => M4_LEVELS, 'activities' => m4_activities($own)];
}

function m4_find(int $aid): ?array
{
    $st = db()->prepare('SELECT * FROM activities WHERE activity_id = ?');
    $st->execute([$aid]);
    return $st->fetch() ?: null;
}

/** Validate an activity. Returns clean values or throws M1ValidationError (one message per field). */
function m4_validate(array $in, ?int $selfId = null): array
{
    $g = fn(string $k) => preg_replace('/\s+/', ' ', trim((string)($in[$k] ?? '')));
    $v = ['sid' => $g('sid'), 'title' => $g('title'), 'cat' => $g('cat'), 'org' => $g('org'), 'role' => $g('role'),
          'level' => $g('level'), 'year' => $g('year'), 'achv' => $g('achv'), 'desc' => $g('desc')];
    $bad = fn(string $s) => (bool)preg_match('/[<>]/', $s);
    $e = [];
    if (!preg_match('/^[1-9]\d{0,8}$/', $v['sid']) || !m1_student_row((int)$v['sid'])) $e['sid'] = 'Choose an existing student.';
    $n = mb_strlen($v['title']);
    if ($n < 3 || $n > 80 || $bad($v['title']))          $e['title'] = 'Activity title is required (3-80 characters).';
    if (!in_array($v['cat'], m4_categories(), true))      $e['cat']   = 'Choose a category from the list.';
    if (mb_strlen($v['org']) > 60 || $bad($v['org']))     $e['org']   = 'Organization or event: up to 60 characters.';
    if (mb_strlen($v['role']) > 40 || $bad($v['role']))   $e['role']  = 'Position or role: up to 40 characters.';
    if (!in_array($v['level'], M4_LEVELS, true))          $e['level'] = 'Choose a participation level.';
    if (!preg_match('/^(\d{4})-(\d{4})$/', $v['year'], $m) || (int)$m[2] !== (int)$m[1] + 1 || (int)$m[1] < 2000 || (int)$m[1] > 2100)
                                                          $e['year']  = 'Academic year must look like 2025-2026.';
    if (mb_strlen($v['achv']) > 60 || $bad($v['achv']))   $e['achv']  = 'Recognition: up to 60 characters.';
    if (mb_strlen($v['desc']) > 200 || $bad($v['desc']))  $e['desc']  = 'Description: up to 200 characters.';
    if (!$e) {
        $st = db()->prepare('SELECT activity_id FROM activities WHERE student_id = ? AND category = ? AND academic_year = ? AND LOWER(title) = LOWER(?)'
                          . ($selfId !== null ? ' AND activity_id <> ?' : ''));
        $st->execute($selfId !== null ? [(int)$v['sid'], $v['cat'], $v['year'], $v['title'], $selfId] : [(int)$v['sid'], $v['cat'], $v['year'], $v['title']]);
        if ($st->fetchColumn()) $e['title'] = 'This activity is already recorded for this student (same title, category and academic year).';
    }
    if ($e) {
        throw new M1ValidationError($e);
    }
    $v['sid'] = (int)$v['sid'];
    foreach (['org', 'role', 'achv', 'desc'] as $k) {
        $v[$k] = $v[$k] === '' ? null : $v[$k];
    }
    return $v;
}

/**
 * Defence in depth for every activity write: only an Admin or a Student may add, change or remove activities.
 * (Any other role, such as the read-only Registrar, is refused here even if an endpoint check were ever missed.)
 */
function m4_require_writer(array $user): void
{
    if ($user['role_key'] !== ROLE_ADMIN && $user['role_key'] !== ROLE_STUDENT) {
        throw new M1ValidationError(['aid' => 'Your account does not have permission to change activities.']);
    }
}

/** May this account change (edit or withdraw) this activity? */
function m4_can_change(array $user, array $row): bool
{
    if ($user['role_key'] === ROLE_ADMIN) {
        return true;
    }
    return (int)$row['student_id'] === (int)$user['student_id'] && in_array($row['status'], ['Submitted', 'Rejected'], true);
}

/** Add an activity. A Student always submits for their own record (status Submitted). Returns the new activity ID. */
function m4_create(array $user, array $in): int
{
    m4_require_writer($user);
    $isAdmin = $user['role_key'] === ROLE_ADMIN;
    if (!$isAdmin) {
        $in['sid'] = (string)(int)$user['student_id'];
    }
    $v = m4_validate($in);
    $status = $isAdmin && in_array((string)($in['ver'] ?? ''), M4_STATUSES, true) ? (string)$in['ver'] : 'Submitted';
    $now = now_sql();
    $reviewed = $status !== 'Submitted';
    db()->prepare('INSERT INTO activities (student_id, title, category, organization, role, level, academic_year, recognition, description,
                                           status, review_remarks, submitted_by, reviewed_by, reviewed_at, created_at, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?)')
        ->execute([$v['sid'], $v['title'], $v['cat'], $v['org'], $v['role'], $v['level'], $v['year'], $v['achv'], $v['desc'],
                   $status, (int)$user['user_id'], $reviewed ? (int)$user['user_id'] : null, $reviewed ? $now : null, $now, $now]);
    return (int)db()->lastInsertId();
}

/** Edit an activity. A Student's edit of a rejected activity submits it again. The Admin's edit keeps the status. */
function m4_update(array $user, int $aid, array $in): void
{
    m4_require_writer($user);
    $row = m4_find($aid);
    if (!$row || ($user['role_key'] !== ROLE_ADMIN && (int)$row['student_id'] !== (int)$user['student_id'])) {
        throw new M1ValidationError(['aid' => 'Activity not found.']);
    }
    if (!m4_can_change($user, $row)) {
        throw new M1ValidationError(['aid' => 'A verified activity can only be changed by the administrator.']);
    }
    if ($user['role_key'] !== ROLE_ADMIN) {
        $in['sid'] = (string)(int)$user['student_id'];
    }
    $v = m4_validate($in, $aid);
    $resubmit = $user['role_key'] !== ROLE_ADMIN && $row['status'] === 'Rejected';
    db()->prepare('UPDATE activities SET student_id = ?, title = ?, category = ?, organization = ?, role = ?, level = ?, academic_year = ?,
                          recognition = ?, description = ?, updated_at = ?'
                . ($resubmit ? ", status = 'Submitted', review_remarks = NULL, reviewed_by = NULL, reviewed_at = NULL" : '')
                . ' WHERE activity_id = ?')
        ->execute([$v['sid'], $v['title'], $v['cat'], $v['org'], $v['role'], $v['level'], $v['year'], $v['achv'], $v['desc'], now_sql(), $aid]);
}

/** Admin: verify, reject (with optional remarks) or return an activity to Submitted. */
function m4_set_status(array $admin, int $aid, string $status, string $remarks): void
{
    if ($admin['role_key'] !== ROLE_ADMIN) {
        throw new M1ValidationError(['aid' => 'Only the administrator can review activities.']);
    }
    if (!m4_find($aid)) {
        throw new M1ValidationError(['aid' => 'Activity not found.']);
    }
    $remarks = preg_replace('/\s+/', ' ', trim($remarks));
    if (!in_array($status, M4_STATUSES, true)) {
        throw new M1ValidationError(['ver' => 'Choose Verified, Rejected or Submitted.']);
    }
    if (mb_strlen($remarks) > 200 || preg_match('/[<>]/', $remarks)) {
        throw new M1ValidationError(['remarks' => 'Remarks: up to 200 characters.']);
    }
    $now = now_sql();
    $reviewed = $status !== 'Submitted';
    db()->prepare('UPDATE activities SET status = ?, review_remarks = ?, reviewed_by = ?, reviewed_at = ?, updated_at = ? WHERE activity_id = ?')
        ->execute([$status, $remarks === '' ? null : $remarks, $reviewed ? (int)$admin['user_id'] : null, $reviewed ? $now : null, $now, $aid]);
}

/** Delete (Admin) or withdraw (Student, own Submitted/Rejected activity only). */
function m4_delete(array $user, int $aid): void
{
    m4_require_writer($user);
    $row = m4_find($aid);
    if (!$row || ($user['role_key'] !== ROLE_ADMIN && (int)$row['student_id'] !== (int)$user['student_id'])) {
        throw new M1ValidationError(['aid' => 'Activity not found.']);
    }
    if (!m4_can_change($user, $row)) {
        throw new M1ValidationError(['aid' => 'A verified activity can only be removed by the administrator.']);
    }
    db()->prepare('DELETE FROM activities WHERE activity_id = ?')->execute([$aid]);
}

function m4_add_category(string $name): void
{
    $name = preg_replace('/\s+/', ' ', trim($name));
    if (mb_strlen($name) < 3 || mb_strlen($name) > 40 || preg_match('/[<>]/', $name)) {
        throw new M1ValidationError(['name' => 'Category name must be 3-40 characters.']);
    }
    foreach (m4_categories() as $c) {
        if (strcasecmp($c, $name) === 0) throw new M1ValidationError(['name' => 'That category already exists.']);
    }
    db()->prepare('INSERT INTO activity_categories (name, sort_order, created_at) VALUES (?, 50, ?)')->execute([$name, now_sql()]);
}

function m4_delete_category(string $name): void
{
    $st = db()->prepare('SELECT COUNT(*) FROM activities WHERE category = ?');
    $st->execute([$name]);
    if ($name === 'Other' || (int)$st->fetchColumn() > 0) {
        throw new M1ValidationError(['name' => 'A category that is in use (or "Other") cannot be removed.']);
    }
    db()->prepare('DELETE FROM activity_categories WHERE name = ?')->execute([$name]);
}
