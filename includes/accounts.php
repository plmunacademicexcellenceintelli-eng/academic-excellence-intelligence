<?php
/**
 * Account management used by the CLI scripts (scripts/*.php) and the Admin "User Accounts" panel (api/accounts.php).
 * All passwords are stored with password_hash(); plaintext passwords are never stored or logged.
 */
declare(strict_types=1);

class AccountError extends RuntimeException {}

const PASSWORD_MIN_LENGTH = 10;

/** Returns an error message, or null when the password is acceptable. */
function password_problem(string $password, string $username = ''): ?string
{
    if (strlen($password) < PASSWORD_MIN_LENGTH) {
        return 'Password must be at least ' . PASSWORD_MIN_LENGTH . ' characters.';
    }
    if (strlen($password) > 72) {
        return 'Password must be at most 72 characters.';   // bcrypt only uses the first 72 bytes
    }
    if (!preg_match('/[A-Za-z]/', $password) || !preg_match('/\d/', $password)) {
        return 'Password must contain at least one letter and one number.';
    }
    if ($username !== '' && stripos($password, $username) !== false) {
        return 'Password must not contain the username or student number.';
    }
    return null;
}

/** Random temporary password (12 characters, letters + digits, no look-alike characters). */
function generate_temp_password(): string
{
    $letters = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
    $digits  = '23456789';
    $all     = $letters . $digits;
    do {
        $p = '';
        for ($i = 0; $i < 12; $i++) {
            $p .= $all[random_int(0, strlen($all) - 1)];
        }
    } while (!preg_match('/[A-Za-z]/', $p) || !preg_match('/\d/', $p));
    return $p;
}

function role_id(string $roleKey): int
{
    $st = db()->prepare('SELECT role_id FROM roles WHERE role_key = ?');
    $st->execute([$roleKey]);
    $id = $st->fetchColumn();
    if (!$id) {
        throw new AccountError("The '$roleKey' role is missing in the database. Import the database migration first (see the installation instructions).");
    }
    return (int)$id;
}

function username_taken(string $username): bool
{
    $st = db()->prepare('SELECT 1 FROM users WHERE username = ?');
    $st->execute([$username]);
    return (bool)$st->fetchColumn();
}

function email_taken(string $email): bool
{
    $st = db()->prepare('SELECT 1 FROM users WHERE email = ?');
    $st->execute([$email]);
    return (bool)$st->fetchColumn();
}

function count_admins(): int
{
    return (int)db()->query("SELECT COUNT(*) FROM users u JOIN roles r ON r.role_id = u.role_id WHERE r.role_key = 'admin'")->fetchColumn();
}

/** Create an Admin account. Returns the new user_id. */
function create_admin_account(string $username, string $fullName, ?string $email, string $password): int
{
    $username = trim($username);
    $fullName = trim($fullName);
    $email    = ($email !== null && trim($email) !== '') ? trim($email) : null;

    if (!preg_match('/^[A-Za-z][A-Za-z0-9._-]{3,29}$/', $username)) {
        throw new AccountError('Username must be 4-30 characters, start with a letter, and use only letters, numbers, dot, dash or underscore.');
    }
    if ($fullName === '' || mb_strlen($fullName) > 120) {
        throw new AccountError('Full name is required (up to 120 characters).');
    }
    if ($email !== null && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        throw new AccountError('Email address is not valid.');
    }
    if ($p = password_problem($password, $username)) {
        throw new AccountError($p);
    }
    if (username_taken($username)) {
        throw new AccountError('That username is already in use.');
    }
    if ($email !== null && email_taken($email)) {
        throw new AccountError('That email address is already in use.');
    }

    $now = now_sql();
    db()->prepare(
        'INSERT INTO users (role_id, username, password_hash, full_name, email, is_active, must_change_password, password_changed_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 1, 0, ?, ?, ?)'
    )->execute([role_id(ROLE_ADMIN), $username, password_hash($password, PASSWORD_DEFAULT), $fullName, $email, $now, $now, $now]);
    return (int)db()->lastInsertId();
}

/**
 * Create a REGISTRAR account (read-only staff role). Called only from api/accounts.php, which requires the Admin role.
 * Same username, name, email and password rules as every other account. The password is NOT chosen by the Admin:
 * a secure random temporary password is generated here, only its hash is stored, and the plaintext is returned
 * once to be shown to the Admin. must_change_password = 1, so the Registrar must choose a new password at first
 * sign-in (enforced for every page and API by require_page_access / require_api_access in auth.php).
 * Returns ['user_id', 'username', 'temp_password'].
 */
function create_registrar_account(string $username, string $fullName, ?string $email): array
{
    return create_staff_account(ROLE_REGISTRAR, $username, $fullName, $email);
}

/**
 * Create an OSA account (read-only Office of Student Affairs role). Same mechanism as the Registrar: the Admin enters
 * the username and name, the server generates the temporary password, stores only its hash and returns it once, and the
 * account must change the password at first sign-in. Called only from api/accounts.php (Admin only).
 */
function create_osa_account(string $username, string $fullName, ?string $email): array
{
    return create_staff_account(ROLE_OSA, $username, $fullName, $email);
}

/** Shared creation of a read-only staff account (Registrar or OSA). $roleKey is ROLE_REGISTRAR or ROLE_OSA. */
/** True when the Program Chair account exists (active or deactivated). The role uses ONE shared account. */
function program_chair_account_exists(): bool
{
    $sql = 'SELECT COUNT(*) FROM users u JOIN roles r ON r.role_id = u.role_id WHERE r.role_key = ?'
         . (users_has_deleted_at() ? ' AND u.deleted_at IS NULL' : '');
    $st = db()->prepare($sql);
    $st->execute([ROLE_PROGRAM_CHAIR]);
    return (int)$st->fetchColumn() > 0;
}

/**
 * Creates THE shared Program Chair account (one account for all six Program Chairs and the seven programs).
 * Refused when it already exists: reset its password or deactivate it instead. Same secure workflow as Registrar/OSA.
 */
function create_program_chair_account(string $username, string $fullName, ?string $email): array
{
    if (program_chair_account_exists()) {
        throw new AccountError('The Program Chair account already exists. The six Program Chairs share one account: reset its password or deactivate it instead.');
    }
    return create_staff_account(ROLE_PROGRAM_CHAIR, $username, $fullName, $email);
}

function create_staff_account(string $roleKey, string $username, string $fullName, ?string $email): array
{
    $username = trim($username);
    $fullName = trim($fullName);
    $email    = ($email !== null && trim($email) !== '') ? trim($email) : null;

    if (!preg_match('/^[A-Za-z][A-Za-z0-9._-]{3,29}$/', $username)) {
        throw new AccountError('Username must be 4-30 characters, start with a letter, and use only letters, numbers, dot, dash or underscore.');
    }
    if ($fullName === '' || mb_strlen($fullName) > 120) {
        throw new AccountError('Full name is required (up to 120 characters).');
    }
    if ($email !== null && (mb_strlen($email) > 120 || !filter_var($email, FILTER_VALIDATE_EMAIL))) {
        throw new AccountError('Email address is not valid.');
    }
    if (username_taken($username)) {
        throw new AccountError('That username is already in use.');
    }
    if ($email !== null && email_taken($email)) {
        throw new AccountError('That email address is already in use.');
    }

    // Random temporary password; draw again in the (very unlikely) case it would contain the username.
    $temp = generate_temp_password();
    for ($i = 0; $i < 20 && password_problem($temp, $username) !== null; $i++) {
        $temp = generate_temp_password();
    }
    if ($p = password_problem($temp, $username)) {
        throw new AccountError($p);
    }

    $roleId = role_id($roleKey);   // clear error if the role's database migration has not been applied
    $now = now_sql();
    try {
        db()->prepare(
            'INSERT INTO users (role_id, username, password_hash, full_name, email, is_active, must_change_password, password_changed_at, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, 1, 1, NULL, ?, ?)'
        )->execute([$roleId, $username, password_hash($temp, PASSWORD_DEFAULT), $fullName, $email, $now, $now]);
    } catch (PDOException $ex) {
        // 23000 (MySQL) / 23505 (PostgreSQL): another Admin created the same username or email at the same moment.
        if (in_array((string)$ex->getCode(), ['23000', '23505'], true)) {
            throw new AccountError('That username or email address is already in use.');
        }
        throw $ex;
    }
    return ['user_id' => (int)db()->lastInsertId(), 'username' => $username, 'temp_password' => $temp];
}

/** "Cruz, Andrea L." - display format used by every screen (middle name shown as its initial). */
function student_display_name(string $last, string $first, ?string $middle): string
{
    return $last . ', ' . $first . ($middle ? ' ' . mb_strtoupper(mb_substr($middle, 0, 1)) . '.' : '');
}

/**
 * Create the sign-in account for an EXISTING student record (Module 1). Username = the student's number.
 * $password null -> a temporary password is generated; the student must change it at first sign-in.
 * Returns ['user_id', 'student_id', 'username', 'temp_password'].
 */
function create_student_login(int $studentId, ?string $password = null): array
{
    $st = db()->prepare('SELECT student_id, user_id, student_number, last_name, first_name, middle_name FROM students WHERE student_id = ?');
    $st->execute([$studentId]);
    $s = $st->fetch();
    if (!$s) {
        throw new AccountError('Student record not found. Add the student in Student Management first.');
    }
    if ($s['user_id'] !== null) {
        throw new AccountError("Student {$s['student_number']} already has a sign-in account.");
    }
    if (username_taken($s['student_number'])) {
        throw new AccountError("The username {$s['student_number']} is already in use by another account.");
    }
    $temp = $password === null;
    $password ??= generate_temp_password();
    if ($p = password_problem($password, $s['student_number'])) {
        throw new AccountError($p);
    }

    $now = now_sql();
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $pdo->prepare(
            'INSERT INTO users (role_id, username, password_hash, full_name, email, is_active, must_change_password, password_changed_at, created_at, updated_at)
             VALUES (?, ?, ?, ?, NULL, 1, 1, NULL, ?, ?)'
        )->execute([role_id(ROLE_STUDENT), $s['student_number'], password_hash($password, PASSWORD_DEFAULT),
                    student_display_name($s['last_name'], $s['first_name'], $s['middle_name']), $now, $now]);
        $userId = (int)$pdo->lastInsertId();
        // "AND user_id IS NULL" protects against two Admins linking the same student at the same moment.
        $up = $pdo->prepare('UPDATE students SET user_id = ?, updated_at = ? WHERE student_id = ? AND user_id IS NULL');
        $up->execute([$userId, $now, $studentId]);
        if ($up->rowCount() !== 1) {
            throw new AccountError('This student was linked to another account just now. Reload and try again.');
        }
        $pdo->commit();
    } catch (Throwable $ex) {
        $pdo->rollBack();
        throw $ex;
    }
    return ['user_id' => $userId, 'student_id' => $studentId, 'username' => $s['student_number'],
            'temp_password' => $temp ? $password : null];
}

/** Most accounts created by one bulk request (bcrypt hashing takes time; the rest is created by running it again). */
const BULK_ACCOUNT_LIMIT = 200;

/**
 * Programs for a bulk request: a comma-separated list (or array) of program codes. Only the seven supported programs
 * (M1_PROGRAMS) are accepted; duplicates are removed and the official order is kept.
 */
function bulk_parse_programs(string|array $programs): array
{
    $list = is_array($programs) ? $programs : explode(',', $programs);
    $list = array_values(array_filter(array_map(fn($p) => trim((string)$p), $list), fn($p) => $p !== ''));
    if (!$list) {
        throw new AccountError('Select at least one program.');
    }
    foreach ($list as $p) {
        if (!in_array($p, M1_PROGRAMS, true)) {
            throw new AccountError('Unknown program: ' . mb_substr($p, 0, 30) . '.');
        }
    }
    return array_values(array_filter(M1_PROGRAMS, fn($p) => in_array($p, $list, true)));
}

/**
 * READ-ONLY preview of a bulk account creation for the selected programs (no database change).
 * Every student record of those programs falls into exactly one group:
 *   eligible - no sign-in account yet and nothing prevents creating one (same checks as create_student_login)
 *   existing - already has a sign-in account (skipped)
 *   blocked  - cannot be processed, with the reason (record Inactive, student number unusable as a username,
 *              or the username is already used by another account)
 * 'token' identifies the exact set of eligible students; bulk creation refuses to run if it has changed since.
 */
function bulk_student_login_preview(string|array $programs): array
{
    $programs = bulk_parse_programs($programs);
    $rows = db()->query(
        'SELECT s.student_id, s.user_id, s.student_number, s.last_name, s.first_name, s.middle_name, s.program, s.status,
                u.user_id AS username_owner
           FROM students s
      LEFT JOIN users u ON u.username = s.student_number
       ORDER BY s.student_number, s.student_id'
    )->fetchAll();

    $per = [];
    foreach ($programs as $p) {
        $per[$p] = ['program' => $p, 'eligible' => 0, 'existing' => 0, 'blocked' => 0];
    }
    $eligible = $blocked = [];
    $existing = 0;
    foreach ($rows as $r) {
        $prog = m1_program_code((string)$r['program']);
        if (!isset($per[$prog])) {
            continue;
        }
        $item = ['studentId' => (int)$r['student_id'], 'studentNumber' => (string)$r['student_number'],
                 'name' => student_display_name($r['last_name'], $r['first_name'], $r['middle_name']), 'program' => $prog];
        $reason = null;
        if ($r['user_id'] !== null) {
            $per[$prog]['existing']++;
            $existing++;
            continue;
        }
        if ((string)$r['status'] !== 'Active') {
            $reason = 'Student record is ' . ($r['status'] === null || $r['status'] === '' ? 'without a status' : $r['status'])
                    . ' (only Active records receive accounts).';
        } elseif (strlen((string)$r['student_number']) > 50 || !preg_match('/^[A-Za-z0-9._@-]+$/', (string)$r['student_number'])) {
            $reason = 'The student number cannot be used as a sign-in username (only letters, numbers, dot, dash, underscore or @).';
        } elseif ($r['username_owner'] !== null) {
            $reason = 'The username ' . $r['student_number'] . ' is already used by another account.';
        }
        if ($reason !== null) {
            $per[$prog]['blocked']++;
            $blocked[] = $item + ['reason' => $reason];
        } else {
            $per[$prog]['eligible']++;
            $eligible[] = $item;
        }
    }
    $ids = array_column($eligible, 'studentId');
    sort($ids);
    return [
        'programs' => array_values($per),
        'eligible' => $eligible,
        'blocked'  => $blocked,
        'existing' => $existing,
        'total'    => count($eligible),
        'limit'    => BULK_ACCOUNT_LIMIT,
        'token'    => hash('sha256', implode(',', $programs) . '|' . implode(',', $ids)),
    ];
}

/**
 * Create sign-in accounts for the eligible students of the selected programs, ONE BY ONE with create_student_login()
 * (same username rule, temporary password generator, bcrypt hashing, forced password change, transaction and
 * duplicate protection as a single account). One student's failure does not stop the others.
 * $token must be the one from the preview the administrator confirmed; if the eligible students changed in the
 * meantime nothing is created. At most BULK_ACCOUNT_LIMIT accounts per call ('remaining' = still eligible).
 * The temporary passwords exist only in the returned array: they are never stored, written to a file or logged.
 */
function create_student_logins_bulk(string|array $programs, string $token): array
{
    $preview = bulk_student_login_preview($programs);
    if (!hash_equals($preview['token'], $token)) {
        throw new AccountError('The list of eligible students changed since the preview (another administrator may have created accounts). Nothing was created. Preview again.');
    }
    if (function_exists('set_time_limit')) {
        @set_time_limit(300);
    }
    $created = $failed = [];
    foreach (array_slice($preview['eligible'], 0, BULK_ACCOUNT_LIMIT) as $s) {
        try {
            $r = create_student_login($s['studentId']);
            $created[] = ['studentNumber' => $r['username'], 'name' => $s['name'], 'program' => $s['program'],
                          'tempPassword' => $r['temp_password']];
        } catch (AccountError $ex) {
            $failed[] = ['studentNumber' => $s['studentNumber'], 'name' => $s['name'], 'program' => $s['program'],
                         'reason' => $ex->getMessage()];
        } catch (Throwable $ex) {
            // e.g. a unique-key violation when another administrator created the same account at the same moment.
            // Caught for every error so the passwords of the accounts already created are still returned.
            // The error text is not shown or logged with values; create_student_login already rolled back this student.
            $chk = db()->prepare('SELECT user_id FROM students WHERE student_id = ?');
            $chk->execute([$s['studentId']]);
            if ($chk->fetchColumn()) {
                $reason = 'Skipped: another administrator created this account at the same time.';
            } else {
                $reason = 'Not created: the database refused it. Try again later or create this account individually.';
                error_log('AEI bulk account creation: student_id ' . $s['studentId'] . ' not created (' . get_class($ex) . ')');
            }
            $failed[] = ['studentNumber' => $s['studentNumber'], 'name' => $s['name'], 'program' => $s['program'], 'reason' => $reason];
        }
    }
    return [
        'created'   => $created,
        'failed'    => $failed,
        'blocked'   => $preview['blocked'],
        'existing'  => $preview['existing'],
        'remaining' => max(0, $preview['total'] - BULK_ACCOUNT_LIMIT),
    ];
}

/**
 * True when users.deleted_at exists (database/migrations/2026_12_account_soft_delete.sql). Until that update is
 * applied the application keeps working and Delete Account is refused. Checked once per request.
 * Call it BEFORE a transaction starts: on PostgreSQL a failed query would abort the open transaction.
 */
function users_has_deleted_at(): bool
{
    static $has = null;
    if ($has === null) {
        try { db()->query('SELECT deleted_at FROM users LIMIT 0'); $has = true; }
        catch (PDOException $e) { $has = false; }
    }
    return $has;
}

/** Deleted accounts are permanent: they cannot be reset, activated or deactivated. */
function refuse_deleted_account(int $userId): void
{
    if (!users_has_deleted_at()) {
        return;
    }
    $st = db()->prepare('SELECT 1 FROM users WHERE user_id = ? AND deleted_at IS NOT NULL');
    $st->execute([$userId]);
    if ($st->fetchColumn()) {
        throw new AccountError('This account has been deleted and can no longer be changed.');
    }
}

/**
 * Soft delete of a STUDENT sign-in account: sets users.deleted_at and is_active = 0. No row is removed, so the
 * student profile, academic records, activities and honors history stay as they are. Admin accounts are refused.
 */
function delete_student_account(int $userId, int $actingUserId): void
{
    if (!users_has_deleted_at()) {
        throw new AccountError('Delete Account is not available yet: apply the account soft-delete database update first.');
    }
    if ($userId === $actingUserId) {
        throw new AccountError('You cannot delete your own account.');
    }
    $st = db()->prepare('SELECT r.role_key, u.deleted_at FROM users u JOIN roles r ON r.role_id = u.role_id WHERE u.user_id = ?');
    $st->execute([$userId]);
    $row = $st->fetch();
    if (!$row) {
        throw new AccountError('Account not found.');
    }
    if ($row['role_key'] !== ROLE_STUDENT) {
        throw new AccountError('Administrator accounts cannot be deleted.');
    }
    if ($row['deleted_at'] !== null) {
        throw new AccountError('This account has already been deleted.');
    }
    $now = now_sql();
    // The role is checked again inside the UPDATE, so only a student account can ever be marked.
    $up = db()->prepare('UPDATE users SET deleted_at = ?, is_active = 0, updated_at = ?
                          WHERE user_id = ? AND role_id = ? AND deleted_at IS NULL');
    $up->execute([$now, $now, $userId, role_id(ROLE_STUDENT)]);
    if ($up->rowCount() !== 1) {
        throw new AccountError('The account was changed just now. Reload and try again.');
    }
}

/** All accounts for the Admin panel (no password hashes). */
function list_accounts(): array
{
    $deleted = users_has_deleted_at() ? 'u.deleted_at' : 'NULL AS deleted_at';
    return db()->query(
        'SELECT u.user_id, u.username, u.full_name, u.email, u.is_active, u.must_change_password, u.last_login_at, u.created_at,
                ' . $deleted . ',
                r.role_key, s.student_id, s.student_number, s.last_name, s.first_name, s.middle_name, s.program, s.year_level, s.section
           FROM users u
           JOIN roles r ON r.role_id = u.role_id
      LEFT JOIN students s ON s.user_id = u.user_id
       ORDER BY r.role_id, u.username'
    )->fetchAll();
}

/** Set a new temporary password (generated). The user must change it at next sign-in. */
function reset_account_password(int $userId, ?string $newPassword = null): string
{
    $st = db()->prepare('SELECT username FROM users WHERE user_id = ?');
    $st->execute([$userId]);
    $username = $st->fetchColumn();
    if ($username === false) {
        throw new AccountError('Account not found.');
    }
    refuse_deleted_account($userId);
    $temp = $newPassword ?? generate_temp_password();
    if ($p = password_problem($temp, (string)$username)) {
        throw new AccountError($p);
    }
    db()->prepare('UPDATE users SET password_hash = ?, must_change_password = 1, updated_at = ? WHERE user_id = ?')
        ->execute([password_hash($temp, PASSWORD_DEFAULT), now_sql(), $userId]);
    // Clear failed attempts so a locked-out user can sign in with the new password.
    db()->prepare('DELETE FROM login_attempts WHERE username = ? AND was_successful = 0')->execute([normalize_login_name((string)$username)]);
    return $temp;
}

function set_account_active(int $userId, bool $active, int $actingUserId): void
{
    if ($userId === $actingUserId && !$active) {
        throw new AccountError('You cannot deactivate your own account.');
    }
    refuse_deleted_account($userId);
    // The extra condition stops an Activate that arrives at the same moment as a deletion.
    $notDeleted = users_has_deleted_at() ? ' AND deleted_at IS NULL' : '';
    $st = db()->prepare('UPDATE users SET is_active = ?, updated_at = ? WHERE user_id = ?' . $notDeleted);
    $st->execute([$active ? 1 : 0, now_sql(), $userId]);
    if ($st->rowCount() === 0) {
        $chk = db()->prepare('SELECT 1 FROM users WHERE user_id = ?');
        $chk->execute([$userId]);
        if (!$chk->fetchColumn()) {
            throw new AccountError('Account not found.');
        }
    }
}

/** A signed-in user changes their own password (current password required). */
function change_own_password(int $userId, string $current, string $new, string $confirm): void
{
    $st = db()->prepare('SELECT username, password_hash FROM users WHERE user_id = ?');
    $st->execute([$userId]);
    $row = $st->fetch();
    if (!$row || !password_verify($current, $row['password_hash'])) {
        throw new AccountError('Your current password is incorrect.');
    }
    if ($new !== $confirm) {
        throw new AccountError('The new passwords do not match.');
    }
    if (hash_equals($current, $new)) {
        throw new AccountError('The new password must be different from the current password.');
    }
    if ($p = password_problem($new, (string)$row['username'])) {
        throw new AccountError($p);
    }
    $now = now_sql();
    db()->prepare('UPDATE users SET password_hash = ?, must_change_password = 0, password_changed_at = ?, updated_at = ? WHERE user_id = ?')
        ->execute([password_hash($new, PASSWORD_DEFAULT), $now, $now, $userId]);
}

/**
 * First-administrator setup (setup-admin.php): run $work while holding a lock, so only ONE request at a time can
 * check whether an administrator exists and create one.
 *   MariaDB/MySQL: a named advisory lock, GET_LOCK(name, timeout). Named locks are shared by every database on the
 *   same server (shared hosting), so the name includes this database's name. The lock is released in `finally`,
 *   which also runs when $work throws an error; MariaDB also releases it by itself if the connection closes.
 *   SQLite (used only by the automated tests): BEGIN IMMEDIATE, which also lets only one writer in at a time.
 * Returns what $work returns, or 'busy' if the lock could not be obtained within $timeoutSeconds.
 */
function with_first_admin_lock(callable $work, int $timeoutSeconds = 5, ?PDO $pdo = null): string
{
    $pdo = $pdo ?? db();   // a connection can be passed in by the automated tests
    if ($pdo->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql') {
        $name = "LEFT(CONCAT('aei_first_admin:', DATABASE()), 64)";   // lock names are limited to 64 characters
        $st = $pdo->prepare("SELECT GET_LOCK($name, ?)");
        $st->execute([$timeoutSeconds]);
        if ((string)$st->fetchColumn() !== '1') {                    // 0 = timed out, NULL = error
            return 'busy';
        }
        try {
            return $work();
        } finally {
            $pdo->query("SELECT RELEASE_LOCK($name)");
        }
    }
    $pdo->exec('BEGIN IMMEDIATE');
    try {
        $result = $work();
        $pdo->exec('COMMIT');
        return $result;
    } catch (Throwable $ex) {
        $pdo->exec('ROLLBACK');
        throw $ex;
    }
}
