<?php
/**
 * AEI configuration TEMPLATE for a SUPABASE database (PostgreSQL). The PHP pages still run on your PHP server
 * (XAMPP or PHP hosting); only the database is on Supabase.
 *
 * Use: save a copy of this file as config/config.php and replace the three CHANGE_ME values with the details from
 *      Supabase: open your project > Connect (top of the page) > Session pooler. Its connection string looks like
 *      postgresql://postgres.PROJECTID:[YOUR-PASSWORD]@aws-0-REGION.pooler.supabase.com:5432/postgres
 *      user = the part before ":" (postgres.PROJECTID), host = the part after "@" (up to ":5432").
 *      Use the Session pooler, not "Direct connection": the direct connection needs IPv6, which many networks lack.
 * Needs the PHP extension pdo_pgsql. XAMPP: open C:\xampp\php\php.ini, remove the ; in front of
 *      extension=pdo_pgsql, save, and restart Apache.
 * Never commit, share or screenshot the filled-in file. This folder is blocked from web access by config/.htaccess.
 */
return [
    'db' => [
       'driver'   => 'pgsql',
'host'     => 'aws-1-ap-northeast-1.pooler.supabase.com',
'port'     => 5432,
'name'     => 'postgres',
'user'     => 'postgres.vlqlxwytkonuknrmhnts',
'password' => 'AeiDemoAdmin2026',
'sslmode'  => 'require',    // always encrypted
'dsn'      => '',
    ],

    'app' => [
        'name'     => 'PLMun Academic Excellence Intelligence',
        'timezone' => 'Asia/Manila',
        'debug'    => false,
        // 'aei_demo' when the online database holds the fictional demonstration data; '' for real data.
        'dataset'  => 'aei_demo',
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

    // First-administrator setup (setup-admin.php). Leave EMPTY: setup is then turned off.
    // Only when the database has no administrator yet: type a long random token of your own (at least 24 characters,
    // e.g. letters and numbers from a password manager), open /setup-admin.php, create the administrator,
    // then delete setup-admin.php and set this back to ''. Never share or screenshot this file.
    'setup' => [
        'token' => '',
    ],
];
