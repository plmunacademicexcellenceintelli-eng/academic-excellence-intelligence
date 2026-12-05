<?php
/**
 * ONE-TIME SETUP: create the first administrator account on a server without a command line (e.g. InfinityFree).
 *
 * The page works only while BOTH conditions are true:
 *   1. the database has NO administrator account yet, and
 *   2. config/config.php contains a setup token (at least 24 characters) that the installer chose and typed there.
 * As soon as an administrator exists, the page closes itself permanently (it shows "Page not available").
 *
 * Security:
 *   - The password is chosen on this page and stored only as a password_hash() bcrypt hash; it is never shown,
 *     logged or written to a file. Nothing is hardcoded.
 *   - The token is compared with hash_equals(). Wrong tokens are recorded in login_attempts and lock the page
 *     with the same limits as the sign-in page (5 failures in 15 minutes).
 *   - The form needs the CSRF token of the session.
 *   - Concurrency: "is there an administrator yet?" and "create the administrator" run together under one
 *     database lock (with_first_admin_lock), so two simultaneous requests can never create two first administrators.
 * After use: delete this file from the server and remove the token from config/config.php.
 * On a computer with XAMPP, scripts/create_admin.php (command line) does the same job.
 */
declare(strict_types=1);
require __DIR__ . '/includes/bootstrap.php';
session_boot();

const SETUP_ATTEMPT_NAME = '#first-admin-setup';   // name used in login_attempts (no real username starts with #)


if (count_admins() > 0) {
    http_response_code(404);
    render_message_page('Page not available',
        "An administrator account already exists, so first-administrator setup is closed.\nPlease delete setup-admin.php from the server.",
        'forbidden');
    exit;
}
$token = (string)(cfg('setup')['token'] ?? '');
if (strlen($token) < 24) {
    http_response_code(403);
    render_message_page('Setup is not enabled',
        "First-administrator setup is turned off.\nTo turn it on, follow the setup step in the installation instructions.",
        'forbidden');
    exit;
}

$error = null;
$form  = ['username' => '', 'full_name' => '', 'email' => ''];
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $form = ['username'  => trim((string)($_POST['username'] ?? '')),
             'full_name' => trim((string)($_POST['full_name'] ?? '')),
             'email'     => trim((string)($_POST['email'] ?? ''))];
    $ip   = client_ip();
    $wait = login_lock_seconds(SETUP_ATTEMPT_NAME, $ip);
    if (!csrf_valid(csrf_from_request())) {
        $error = 'Security check failed. Please try again.';
    } elseif ($wait > 0) {
        $error = 'Too many incorrect setup tokens. Please try again in ' . max(1, (int)ceil($wait / 60)) . ' minute(s).';
    } elseif (!hash_equals($token, (string)($_POST['setup_token'] ?? ''))) {
        record_login_attempt(SETUP_ATTEMPT_NAME, $ip, false);
        $error = 'The setup token is incorrect.';
    } elseif ((string)($_POST['password'] ?? '') !== (string)($_POST['confirm_password'] ?? '')) {
        $error = 'The passwords do not match.';
    } else {
        try {
            // The check and the creation happen together while the lock is held.
            $result = with_first_admin_lock(function () use ($form): string {
                if (count_admins() > 0) {
                    return 'exists';   // another request created the administrator first
                }
                create_admin_account($form['username'], $form['full_name'], $form['email'], (string)$_POST['password']);
                return 'created';
            });
            if ($result === 'exists') {
                redirect('setup-admin.php');   // the page now shows "Page not available"
            }
            if ($result === 'busy') {
                throw new AccountError('Another setup request is being processed. Please wait a moment and try again.');
            }
            record_login_attempt(SETUP_ATTEMPT_NAME, $ip, true);
            csrf_rotate();
            render_message_page('Administrator account created',
                "The account \"{$form['username']}\" was created. You can now sign in.\n\n"
                . "Next, for security:\n1. Delete setup-admin.php from the server.\n2. Remove the setup token from config/config.php.",
                'info', ['href' => app_url('index.html'), 'label' => 'Go to sign-in page']);
            exit;
        } catch (AccountError $ex) {
            $error = $ex->getMessage();
        }
    }
}

auth_page_start('First administrator setup');
?>
      <h2 class="auth-title">Create the first administrator</h2>
      <p class="auth-text">This page works only once, while the system has no administrator account.</p>
      <?php if ($error): ?>
      <div class="alert alert-danger py-2 small" role="alert"><i class="bi bi-exclamation-circle"></i> <?= e($error) ?></div>
      <?php endif; ?>
      <form method="post" action="<?= e(app_url('setup-admin.php')) ?>" novalidate>
        <?= csrf_field() ?>
        <div class="mb-3">
          <label for="setup_token" class="form-label">Setup token</label>
          <input type="password" class="form-control" id="setup_token" name="setup_token" maxlength="200" autocomplete="off" required autofocus aria-describedby="tokHelp">
          <div id="tokHelp" class="form-text">The token you typed in config/config.php.</div>
        </div>
        <div class="mb-3">
          <label for="username" class="form-label">Username</label>
          <input type="text" class="form-control" id="username" name="username" value="<?= e($form['username']) ?>" maxlength="30"
                 pattern="[A-Za-z][A-Za-z0-9._\-]{3,29}" autocomplete="username" required aria-describedby="unHelp">
          <div id="unHelp" class="form-text">4–30 characters, starting with a letter (letters, numbers, dot, dash, underscore).</div>
        </div>
        <div class="mb-3">
          <label for="full_name" class="form-label">Full name</label>
          <input type="text" class="form-control" id="full_name" name="full_name" value="<?= e($form['full_name']) ?>" maxlength="120" autocomplete="name" required>
        </div>
        <div class="mb-3">
          <label for="email" class="form-label">Email <small class="text-muted">(optional)</small></label>
          <input type="email" class="form-control" id="email" name="email" value="<?= e($form['email']) ?>" maxlength="120" autocomplete="email">
        </div>
        <div class="mb-3">
          <label for="password" class="form-label">Password</label>
          <div class="input-group">
            <input type="password" class="form-control" id="password" name="password" minlength="<?= PASSWORD_MIN_LENGTH ?>" maxlength="72" autocomplete="new-password" required aria-describedby="pwHelp">
            <button class="btn btn-o pw-toggle" type="button" data-target="password" aria-label="Show password">Show</button>
          </div>
          <div id="pwHelp" class="form-text">At least <?= PASSWORD_MIN_LENGTH ?> characters, with at least one letter and one number. Do not use the username.</div>
        </div>
        <div class="mb-3">
          <label for="confirm_password" class="form-label">Confirm password</label>
          <input type="password" class="form-control" id="confirm_password" name="confirm_password" maxlength="72" autocomplete="new-password" required>
        </div>
        <button type="submit" class="btn btn-p w-100" data-busy="Creating account...">Create administrator</button>
      </form>
<?php
auth_page_end(['js/auth-pages.js']);
