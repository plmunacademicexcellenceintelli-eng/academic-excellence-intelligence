<?php
/**
 * Sign-in handler. The sign-in page itself is index.html; this file does the server side:
 *   GET  login.php?state=1  -> JSON for index.html: CSRF token, where a signed-in user belongs,
 *                              and the message to show (error from the last attempt, session expired, ...).
 *   GET  login.php          -> sends the browser to index.html (old links keep working).
 *   POST login.php          -> checks the username/student number and password. One form for everyone:
 *                              the role is NOT chosen by the user, it is read from the database after
 *                              the password is verified.
 */
declare(strict_types=1);
require __DIR__ . '/includes/bootstrap.php';

send_security_headers();
session_boot();

// Already signed in -> go to the correct portal.
$existing = current_user($reason);
$home = $existing === null ? null
    : ((int)$existing['must_change_password'] === 1 ? 'change-password.php' : home_path_for($existing));

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if ($home !== null) {
        redirect($home);
    }
    $identifier = trim((string)($_POST['identifier'] ?? ''));
    $password   = (string)($_POST['password'] ?? '');
    $error      = null;

    if (!csrf_valid(csrf_from_request())) {
        $error = 'Your sign-in form expired. Please try again.';
    } elseif ($identifier === '' && $password === '') {
        $error = 'Enter your username or student number and your password.';
    } elseif ($identifier === '') {
        $error = 'Enter your username or student number.';
    } elseif ($password === '') {
        $error = 'Enter your password.';
    } else {
        $result = attempt_login($identifier, $password);
        if ($result['ok']) {
            $u = $result['user'];
            redirect((int)$u['must_change_password'] === 1 ? 'change-password.php' : home_path_for($u));
        }
        $error = $result['error'];
    }
    // Shown once by index.html (never put in the address bar).
    $_SESSION['login_flash'] = ['error' => (string)$error, 'identifier' => substr($identifier, 0, 50)];
    redirect('index.html');
}

if (isset($_GET['state'])) {
    $flash = $_SESSION['login_flash'] ?? null;
    unset($_SESSION['login_flash']);
    json_response([
        'csrf'       => csrf_token(),
        'redirect'   => $home !== null ? app_url($home) : null,
        'error'      => is_array($flash) ? ($flash['error'] ?? null) : null,
        'identifier' => is_array($flash) ? ($flash['identifier'] ?? '') : '',
        'expired'    => $reason === 'expired',
    ]);
}

// Plain visit: the sign-in page is index.html. Keep the message flags of old links.
$keep = array_intersect_key($_GET, array_flip(['logged_out', 'expired', 'revoked', 'password_changed']));
redirect($home ?? ('index.html' . ($keep ? '?' . http_build_query(array_map(fn() => '1', $keep)) : '')));
