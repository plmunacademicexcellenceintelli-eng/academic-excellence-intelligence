<?php
/**
 * MODULE 1 - student profiles.
 *   GET                         Admin: all students.  Student: only their own profile (from the session).
 *   POST {action:"create"|"update", student:{...}}            Admin only
 *   POST {action:"archive", student_id:n}                    Admin only
 *   POST {action:"import", rows:[{line, data:{...}, overwrite}]}  Admin only (CSV rows, re-validated here)
 * POST requests need the CSRF token in the X-CSRF-Token header.
 * Every successful POST returns the refreshed Module 1 data so the page shows exactly what the database holds.
 */
declare(strict_types=1);
require dirname(__DIR__) . '/includes/bootstrap.php';
require_once dirname(__DIR__) . '/includes/api_helpers.php';

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $user = require_api_access(null);
    $data = m1_page_data($user);
    json_response(['students' => $data['students']]);
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(['error' => 'Method not allowed.'], 405);
}

$admin = require_api_access(ROLE_ADMIN);
require_csrf_json();
$in = json_input();

try {
    switch ($in['action'] ?? '') {
        case 'create':
        case 'update':
            $isNew = $in['action'] === 'create';
            $v = m1_save_student(is_array($in['student'] ?? null) ? $in['student'] : [], $isNew);
            json_response(['ok' => true, 'message' => "Student {$v['student_id']} " . ($isNew ? 'added' : 'updated') . ' successfully.',
                           'id' => $v['student_id'], 'data' => m1_page_data($admin)]);
        case 'archive':
            $studentId = int_param($in['student_id'] ?? null);
            if ($studentId === null) {
                json_response(['error' => 'A valid student ID is required.'], 422);
            }
            m1_archive_student($studentId);
            json_response(['ok' => true, 'message' => 'Student profile archived. Historical academic records and activities were preserved.',
                           'data' => m1_page_data($admin)]);
        case 'import':
            $results = m1_import_students(is_array($in['rows'] ?? null) ? $in['rows'] : []);
            json_response(['ok' => true, 'results' => $results, 'counts' => m1_count_results($results), 'data' => m1_page_data($admin)]);
        default:
            json_response(['error' => 'Unknown action.'], 400);
    }
} catch (M1ValidationError $ex) {
    json_validation_error($ex);
} catch (AccountError $ex) {
    json_response(['error' => $ex->getMessage()], 422);
} catch (Throwable $ex) {
    error_log('Student archive/update API failed: ' . $ex->getMessage());
    json_response(['error' => 'The request could not be completed because of a server or database error. No partial changes were saved.'], 500);
}
