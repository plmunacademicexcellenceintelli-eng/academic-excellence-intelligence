<?php
/**
 * AEI configuration TEMPLATE for a SUPABASE database (PostgreSQL). Placeholders only - no real values.
 *
 * Use: save a copy as config/config.php on the server and replace the CHANGE_ME values with the details from
 *      Supabase > your project > Connect > Session pooler:
 *      postgresql://postgres.PROJECTID:[YOUR-PASSWORD]@aws-0-REGION.pooler.supabase.com:5432/postgres
 *      user = postgres.PROJECTID, host = aws-0-REGION.pooler.supabase.com
 * 'driver' => 'pgsql' makes includes/db.php build a PostgreSQL connection (needs the PHP extension pdo_pgsql).
 * Never commit, share or screenshot the filled-in file.
 */
return [
    'db' => [
        'driver'   => 'pgsql',
        'host'     => 'CHANGE_ME_pooler_host',
        'port'     => 5432,
        'name'     => 'postgres',
        'user'     => 'CHANGE_ME_postgres.PROJECTID',
        'password' => 'CHANGE_ME_database_password',
        'sslmode'  => 'require',   // always encrypted
        'dsn'      => '',          // leave empty; a full DSN here overrides the values above
    ],

    'app' => [
        'name'     => 'PLMun Academic Excellence Intelligence',
        'timezone' => 'Asia/Manila',
        'debug'    => false,
        // 'aei_demo' when the online database holds the fictional demonstration data; '' for real data.
        'dataset'  => '',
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
        'max_failures_per_ip'   => 60,
    ],

    'setup' => [
        'token' => '',
    ],
];
