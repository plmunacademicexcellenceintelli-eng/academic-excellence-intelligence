<?php
/**
 * Loaded first by every PHP entry point (pages, API endpoints, login/logout).
 * Loads configuration, sets error handling and pulls in the shared backend files.
 */
declare(strict_types=1);

define('AEI_ROOT', dirname(__DIR__));

// Settings, in this order (secrets are never stored in Git):
//   1. config/config.php            - this installation's own file (local XAMPP; excluded from Git by .gitignore)
//   2. config/config.env.php        - environment variables (Render and other hosts): used when DATABASE_URL or
//                                     AEI_DB_HOST is set
//   3. config/config.local.example.php - the local XAMPP template (no password)
$hasEnvDb = static function (): bool {
    foreach (['DATABASE_URL', 'AEI_DB_HOST'] as $k) {
        if ((is_string(getenv($k)) && getenv($k) !== '') || !empty($_ENV[$k]) || !empty($_SERVER[$k])) {
            return true;
        }
    }
    return false;
};
$GLOBALS['AEI_CONFIG'] = require (is_file(AEI_ROOT . '/config/config.php')
    ? AEI_ROOT . '/config/config.php'
    : ($hasEnvDb() ? AEI_ROOT . '/config/config.env.php' : AEI_ROOT . '/config/config.local.example.php'));
unset($hasEnvDb);

date_default_timezone_set($GLOBALS['AEI_CONFIG']['app']['timezone'] ?? 'Asia/Manila');

// Never print PHP errors to visitors; they go to the PHP/Apache error log instead.
ini_set('display_errors', !empty($GLOBALS['AEI_CONFIG']['app']['debug']) ? '1' : '0');
ini_set('log_errors', '1');
error_reporting(E_ALL);

require_once __DIR__ . '/helpers.php';
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/session.php';
require_once __DIR__ . '/csrf.php';
require_once __DIR__ . '/rate_limit.php';
require_once __DIR__ . '/auth.php';
require_once __DIR__ . '/accounts.php';
require_once __DIR__ . '/module1.php';
require_once __DIR__ . '/module4.php';
require_once __DIR__ . '/layout.php';
