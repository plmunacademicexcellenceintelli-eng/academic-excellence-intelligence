<?php
/**
 * Reset any account's password (command line) - for example if the only Admin forgot their password.
 *
 *   C:\xampp\php\php.exe scripts\reset_password.php USERNAME
 *
 * Generates a temporary password (shown once). The user must change it at next sign-in.
 * Failed sign-in attempts for that account are cleared, which also lifts a lockout.
 */
declare(strict_types=1);
require __DIR__ . '/cli.php';

$username = $argv[1] ?? ask('Username or student number');
$st = db()->prepare('SELECT user_id, username, is_active FROM users WHERE username = ?');
$st->execute([$username]);
$u = $st->fetch();
if (!$u) {
    fail("No account with username \"$username\".");
}
try {
    $temp = reset_account_password((int)$u['user_id']);
} catch (AccountError $ex) {
    fail($ex->getMessage());
}
echo "Temporary password for {$u['username']}: $temp" . PHP_EOL
   . ((int)$u['is_active'] === 1 ? '' : "Note: this account is INACTIVE and cannot sign in until it is activated." . PHP_EOL)
   . "The user must choose a new password at next sign-in." . PHP_EOL;
