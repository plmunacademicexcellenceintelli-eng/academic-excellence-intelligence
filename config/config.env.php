<?php
/**
 * AEI configuration from ENVIRONMENT VARIABLES (used on Render or any host without a config/config.php file).
 * This file contains NO secrets: every credential comes from the server's environment.
 *
 * Database - either one connection URL:
 *   DATABASE_URL     postgresql://USER:PASSWORD@HOST:5432/DBNAME?sslmode=require
 * or separate variables (they take precedence over the URL when both are set):
 *   AEI_DB_HOST      e.g. the Supabase Session pooler host
 *   AEI_DB_PORT      default 5432
 *   AEI_DB_NAME      default postgres
 *   AEI_DB_USER
 *   AEI_DB_PASSWORD
 *   AEI_DB_DRIVER    pgsql (default) or mysql
 *   AEI_DB_SSLMODE   default require (PostgreSQL only)
 * Optional application settings: AEI_APP_DATASET (default aei_demo), AEI_APP_DEBUG (default false),
 *   AEI_APP_TIMEZONE (default Asia/Manila), AEI_SETUP_TOKEN (default empty = setup page turned off).
 *
 * For PostgreSQL a complete 'dsn' is built here, so includes/db.php connects with the DSN plus user and password
 * (the DSN itself never contains the password).
 * php-fpm note: if the server uses php-fpm, set "clear_env = no" in the pool configuration so PHP can read the
 * environment variables (Apache with mod_php reads them without changes).
 */
declare(strict_types=1);

if (!function_exists('aei_env')) {
    /** Value of an environment variable, or null when it is not set or empty. */
    function aei_env(string $name): ?string
    {
        foreach ([getenv($name), $_ENV[$name] ?? null, $_SERVER[$name] ?? null] as $v) {
            if (is_string($v) && $v !== '') {
                return $v;
            }
        }
        return null;
    }
}

$url = aei_env('DATABASE_URL');
$u   = $url !== null ? (parse_url($url) ?: []) : [];
parse_str((string)($u['query'] ?? ''), $q);

$scheme = strtolower((string)($u['scheme'] ?? ''));
$driver = strtolower(aei_env('AEI_DB_DRIVER') ?? (in_array($scheme, ['mysql', 'mariadb'], true) ? 'mysql' : 'pgsql'));
$host   = aei_env('AEI_DB_HOST') ?? (isset($u['host']) ? rawurldecode((string)$u['host']) : '');
$port   = (int)(aei_env('AEI_DB_PORT') ?? ($u['port'] ?? ($driver === 'mysql' ? 3306 : 5432)));
$name   = aei_env('AEI_DB_NAME') ?? (isset($u['path']) && trim((string)$u['path'], '/') !== '' ? rawurldecode(trim((string)$u['path'], '/')) : ($driver === 'mysql' ? 'aei_db' : 'postgres'));
$user   = aei_env('AEI_DB_USER') ?? (isset($u['user']) ? rawurldecode((string)$u['user']) : null);
$pass   = aei_env('AEI_DB_PASSWORD') ?? (isset($u['pass']) ? rawurldecode((string)$u['pass']) : null);
$ssl    = preg_replace('/[^a-z-]/', '', strtolower(aei_env('AEI_DB_SSLMODE') ?? (string)($q['sslmode'] ?? 'require'))) ?: 'require';

return [
    'db' => [
        'driver'   => $driver,
        'host'     => $host,
        'port'     => $port,
        'name'     => $name,
        'user'     => $user,
        'password' => $pass,
        'sslmode'  => $ssl,
        // PostgreSQL: full DSN (works with every version of includes/db.php). MySQL: empty -> db.php builds it.
        'dsn'      => $driver === 'pgsql' ? sprintf('pgsql:host=%s;port=%d;dbname=%s;sslmode=%s', $host, $port, $name, $ssl) : '',
    ],

    'app' => [
        'name'     => 'PLMun Academic Excellence Intelligence',
        'timezone' => aei_env('AEI_APP_TIMEZONE') ?? 'Asia/Manila',
        'debug'    => filter_var(aei_env('AEI_APP_DEBUG') ?? 'false', FILTER_VALIDATE_BOOLEAN),
        // 'aei_demo' when the online database holds the fictional demonstration data; set AEI_APP_DATASET to "none" for real data.
        'dataset'  => ($d = aei_env('AEI_APP_DATASET') ?? 'aei_demo') === 'none' ? '' : $d,
    ],

    'session' => [
        'name'             => 'AEISESSID',
        'idle_timeout'     => 30 * 60,
        'absolute_timeout' => 8 * 60 * 60,
        'secure_cookie'    => 'auto',
    ],

    'login_protection' => [
        'window_seconds'        => 15 * 60,
        'max_failures_per_user' => 5,
        'max_failures_per_ip'   => 60,      // panelists may share one school network address
    ],

    // First-administrator setup (setup-admin.php). Empty = turned off. Set AEI_SETUP_TOKEN only while creating
    // the first administrator, then remove it again.
    'setup' => [
        'token' => aei_env('AEI_SETUP_TOKEN') ?? '',
    ],
];
