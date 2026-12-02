<?php
/**
 * AEI configuration TEMPLATE for ONLINE HOSTING (PHP + MySQL hosting such as InfinityFree).
 *
 * Use: on the hosting server, save a copy of this file as config/config.php and replace the four CHANGE_ME values
 *      with the details shown in your hosting control panel (MySQL Databases page).
 * Never commit, share or screenshot the filled-in file. This folder is blocked from web access by config/.htaccess.
 */
return [
    'db' => [
        'host'     => 'CHANGE_ME_MySQL_Hostname',      // e.g. sql123.infinityfree.com (not "localhost" on InfinityFree)
        'port'     => 3306,
        'name'     => 'CHANGE_ME_MySQL_Database_Name', // e.g. if0_12345678_aei
        'user'     => 'CHANGE_ME_MySQL_Username',      // e.g. if0_12345678
        'password' => 'CHANGE_ME_MySQL_Password',      // from the hosting control panel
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
