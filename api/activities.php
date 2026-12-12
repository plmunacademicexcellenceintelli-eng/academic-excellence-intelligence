<?php
/**
 * Co-curricular activities.
 *   GET                                                   Admin: every activity. Student: only their own. OSA: verified activities only (read-only). Program Chair: every activity of the seven programs (read-only). Registrar: refused (403).
 *   POST {action:"create", activity:{...}}                Admin (any student) or Student (own record, status Submitted)
 *   POST {action:"update", aid, activity:{...}}           Admin (any) or Student (own, while Submitted or Rejected)
 *   POST {action:"delete", aid}                           Admin (any) or Student (withdraw own, while Submitted or Rejected)
 *   POST {action:"set_status", aid, status, remarks}      Admin only: Verified / Rejected / Submitted
 *   POST {action:"add_category"|"delete_category", name}  Admin only
 * POST requests need the CSRF token in the X-CSRF-Token header. Every successful POST returns the refreshed data.
 */
declare(strict_types=1);
require dirname(__DIR__) . '/includes/bootstrap.php';
require_once dirname(__DIR__) . '/includes/api_helpers.php';

$user = require_api_access(null);
// Co-curricular activities belong to the Admin and Student portals. OSA may only READ the verified activities (GET).
// The read-only Registrar has no access (GET or POST). OSA POST requests are refused below.
$osaRead = in_array($user['role_key'], [ROLE_OSA, ROLE_PROGRAM_CHAIR], true) && $_SERVER['REQUEST_METHOD'] === 'GET';
if ($user['role_key'] !== ROLE_ADMIN && $user['role_key'] !== ROLE_STUDENT && !$osaRead) {
    json_response(['error' => 'Your account does not have permission for this action.'], 403);
}
if (!m4_ready()) {
    json_response(['error' => 'Co-curricular records are not available yet. Please contact the system administrator.'], 503);
}
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    json_response(['co' => m4_page_data($user)]);
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(['error' => 'Method not allowed.'], 405);
}
require_csrf_json();
$in = json_input();
$isAdmin = $user['role_key'] === ROLE_ADMIN;
$adminOnly = function () use ($isAdmin): void {
    if (!$isAdmin) {
        json_response(['error' => 'Only the administrator can do this.'], 403);
    }
};
$act = is_array($in['activity'] ?? null) ? $in['activity'] : [];
$aid = int_param($in['aid'] ?? null) ?? 0;

try {
    switch ($in['action'] ?? '') {
        case 'create':
            $id = m4_create($user, $act);
            $msg = $isAdmin ? 'Activity added.' : 'Activity submitted for review in AEI.';
            break;
        case 'update':
            m4_update($user, $aid, $act);
            $msg = 'Activity updated.';
            break;
        case 'delete':
            m4_delete($user, $aid);
            $msg = $isAdmin ? 'Activity deleted.' : 'Activity withdrawn.';
            break;
        case 'set_status':
            $adminOnly();
            $status = (string)($in['status'] ?? '');
            m4_set_status($user, $aid, $status, (string)($in['remarks'] ?? ''));
            $msg = ['Verified' => 'Activity verified.', 'Rejected' => 'Activity rejected.', 'Submitted' => 'Activity returned to Submitted.'][$status];
            break;
        case 'add_category':
            $adminOnly();
            m4_add_category((string)($in['name'] ?? ''));
            $msg = 'Category added.';
            break;
        case 'delete_category':
            $adminOnly();
            m4_delete_category((string)($in['name'] ?? ''));
            $msg = 'Category removed.';
            break;
        default:
            json_response(['error' => 'Unknown action.'], 400);
    }
    json_response(['ok' => true, 'message' => $msg, 'id' => $id ?? $aid, 'co' => m4_page_data($user)]);
} catch (M1ValidationError $ex) {
    json_validation_error($ex);
}
