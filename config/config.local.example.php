<?php
/**
 * AEI configuration TEMPLATE for a LOCAL XAMPP computer.
 *
 * Use: copy this file in the same folder and name the copy  config.php  (config/config.php).
 *      While config/config.php does not exist, the system uses this template as it is.
 *
 * The database values are the standard XAMPP settings (user "root" with no password), which only work
 * on your own computer. Never use them on a shared or online server: use config.online.example.php there.
 * This folder is blocked from web access by config/.htaccess.
 */
return [
    'db' => [
        'host'     => '127.0.0.1',
        'port'     => 3306,
        'name' => 'aei_demo',      // your working database; use 'aei_demo' for the demonstration database
        'user'     => 'root',
        'password' => '',
        'dsn'      => '',            // leave empty
    ],

    'app' => [
        'name'     => 'PLMun Academic Excellence Intelligence',
        'timezone' => 'Asia/Manila',
        'debug'    => false,         // keep false: error details are never shown to users
        // Data set label. Leave empty: the database name decides (aei_demo shows the "Demonstration data" label).
        'dataset'  => '',
    ],

    'session' => [
        'name'             => 'AEISESSID',
        'idle_timeout'     => 30 * 60,      // sign out after 30 minutes without activity
        'absolute_timeout' => 8 * 60 * 60,  // maximum session length (8 hours)
        'secure_cookie'    => 'auto',       // Secure cookie automatically when the site is opened over https://
    ],

    'login_protection' => [
        'window_seconds'        => 15 * 60,
        'max_failures_per_user' => 5,
        'max_failures_per_ip'   => 20,
    ],

    // First-administrator setup (setup-admin.php). Leave EMPTY: setup is then turned off.
    // Only when the database has no administrator yet: type a long random token of your own (at least 24 characters,
    // e.g. letters and numbers from a password manager), open /setup-admin.php, create the administrator,
    // then delete setup-admin.php and set this back to ''. Never share or screenshot this file.
    'setup' => [
        'token' => '',
    ],
];
