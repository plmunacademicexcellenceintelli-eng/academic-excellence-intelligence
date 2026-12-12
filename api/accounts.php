<?php
/**
 * Admin-only user account management (used by Admin > Settings > User Accounts).
 *   GET                      -> list of accounts
 *   POST action=create_student   student_id           -> creates the sign-in account for an existing Module 1 student
 *                                                       record (username = student number); temporary password returned once
 *   POST action=create_registrar username, full_name, email(optional) -> creates a read-only Registrar account;
 *   POST action=create_osa       username, full_name, email(optional) -> creates a read-only OSA account;
 *   POST action=create_program_chair username, full_name, email(optional) -> creates THE single shared Program Chair
 *                                                       account (refused if it already exists);
 *                                                       temporary password returned once (must be changed at first sign-in)
 *   POST action=reset_password   user_id               -> new temporary password, returned once (any account, incl. Registrar)
 *   POST action=set_active       user_id, active=0|1
 *   POST action=delete_account   user_id               -> soft delete of a student account (permanent sign-in block;
 *                                                       records are kept). Admin accounts are refused.
 *   POST action=bulk_preview     programs (comma-separated codes) -> READ-ONLY: eligible / existing / blocked per program
 *   POST action=bulk_create      programs, token (from the preview) -> creates the eligible students' accounts one by one;
 *                                temporary passwords returned once (never stored or logged)
 * Every POST needs the CSRF token (X-CSRF-Token header). Students receive 403 for every request.
 * Admin accounts are NOT created here: use scripts/create_admin.php on the server (no web page can create an Admin).
 * Registrar accounts ARE created here, by an Admin only (this whole file requires ROLE_ADMIN).
 */
declare(strict_types=1);
require dirname(__DIR__) . '/includes/bootstrap.php';

$admin = require_api_access(ROLE_ADMIN);

function account_row(array $r): array
{
    return [
        'userId'        => (int)$r['user_id'],
        'username'      => $r['username'],
        'name'          => $r['full_name'],
        'email'         => $r['email'],
        'role'          => $r['role_key'],
        'active'        => (int)$r['is_active'] === 1,
        'deleted'       => $r['deleted_at'] !== null,
        'mustChange'    => (int)$r['must_change_password'] === 1,
        'lastLogin'     => $r['last_login_at'],
        'program'       => $r['program'],
        'yearLevel'     => $r['year_level'] !== null ? (int)$r['year_level'] : null,
        'section'       => $r['section'],
        'studentId'     => $r['student_id'] !== null ? (int)$r['student_id'] : null,
        'studentNumber' => $r['student_number'],
    ];
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    json_response(['accounts' => array_map('account_row', list_accounts()), 'me' => (int)$admin['user_id']]);
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(['error' => 'Method not allowed.'], 405);
}
require_csrf_json();

$action = (string)($_POST['action'] ?? '');
$userId = (int)($_POST['user_id'] ?? 0);

try {
    switch ($action) {
        case 'create_student':
            $r = create_student_login((int)($_POST['student_id'] ?? 0));
            json_response(['ok' => true, 'username' => $r['username'], 'tempPassword' => $r['temp_password'],
                           'message' => 'Student account created.']);
        case 'create_registrar':
            $r = create_registrar_account((string)($_POST['username'] ?? ''), (string)($_POST['full_name'] ?? ''),
                                          isset($_POST['email']) ? (string)$_POST['email'] : null);
            json_response(['ok' => true, 'username' => $r['username'], 'tempPassword' => $r['temp_password'],
                           'message' => 'Registrar account created.']);
        case 'create_osa':
            $r = create_osa_account((string)($_POST['username'] ?? ''), (string)($_POST['full_name'] ?? ''),
                                    isset($_POST['email']) ? (string)$_POST['email'] : null);
            json_response(['ok' => true, 'username' => $r['username'], 'tempPassword' => $r['temp_password'],
                           'message' => 'OSA account created.']);
        case 'create_program_chair':
            $r = create_program_chair_account((string)($_POST['username'] ?? ''), (string)($_POST['full_name'] ?? ''),
                                              isset($_POST['email']) ? (string)$_POST['email'] : null);
            json_response(['ok' => true, 'username' => $r['username'], 'tempPassword' => $r['temp_password'],
                           'message' => 'Program Chair account created.']);
        case 'reset_password':
            if ($userId === (int)$admin['user_id']) {
                // A reset ends every session of the account (auth.php), so a self-reset would sign this Admin out
                // before the temporary password could be read.
                throw new AccountError('To change your own password, use Change password in your account menu.');
            }
            $temp = reset_account_password($userId);
            json_response(['ok' => true, 'tempPassword' => $temp, 'message' => 'Temporary password set.']);
        case 'bulk_preview':
            json_response(['ok' => true] + bulk_student_login_preview((string)($_POST['programs'] ?? '')));
        case 'bulk_create':
            $r = create_student_logins_bulk((string)($_POST['programs'] ?? ''), (string)($_POST['token'] ?? ''));
            json_response(['ok' => true] + $r + ['message' => count($r['created']) . ' student account'
                           . (count($r['created']) === 1 ? '' : 's') . ' created.']);
        case 'set_active':
            set_account_active($userId, ($_POST['active'] ?? '') === '1', (int)$admin['user_id']);
            json_response(['ok' => true, 'message' => ($_POST['active'] ?? '') === '1' ? 'Account activated.' : 'Account deactivated.']);
        case 'delete_account':
            delete_student_account($userId, (int)$admin['user_id']);
            json_response(['ok' => true, 'message' => 'Account deleted. The student profile and records were kept.']);
        default:
            json_response(['error' => 'Unknown action.'], 400);
    }
} catch (AccountError $ex) {
    json_response(['error' => $ex->getMessage()], 422);
}
