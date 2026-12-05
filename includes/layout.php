<?php
/** HTML output: the protected portal page shell and the small sign-in style pages. */
declare(strict_types=1);

const CDN_BOOTSTRAP_CSS = 'https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css';
const CDN_ICONS_CSS     = 'https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css';
const CDN_BOOTSTRAP_JS  = 'https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js';
const CDN_CHART_JS      = 'https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js';
// Typefaces of the design system (UI redesign). Without internet the pages fall back to Georgia / system fonts.
const CDN_FONTS_CSS     = 'https://fonts.googleapis.com/css2?family=Public+Sans:wght@400;500;600;700&family=Source+Serif+4:opsz,wght@8..60,500;8..60,600&display=swap';

/**
 * Output one protected portal page (Admin or Student). Used by every page file, e.g. dashboard.php.
 * The page body is drawn by js/app.js; PHP checks access and passes the signed-in account and that
 * account's data (from the database) to the page.
 */
function render_portal_page(string $role, string $page): void
{
    $user = require_page_access($role);
    try {
        // Admin: all students, records and activities. Student: ONLY their own row, records and activities.
        $data = m1_page_data($user);
    } catch (PDOException $ex) {
        error_log('AEI Module 1 data could not be loaded: ' . $ex->getMessage());
        http_response_code(503);
        render_message_page('Records unavailable',
            "The academic records could not be loaded.\nPlease contact the system administrator.",
            'database');
        exit;
    }
    $boot = [
        'data'        => $data,
        'co'          => m4_page_data($user),
        'title'       => ['full' => AEI_TITLE_FULL, 'main' => AEI_TITLE_MAIN, 'sub' => AEI_TITLE_SUB, 'short' => AEI_TITLE_SHORT],
        'demo'        => is_demo_data(),   // shows the "Demonstration data" label
        'user'        => public_user($user),
        'csrf'        => csrf_token(),
        'idleTimeout' => (int)(cfg('session')['idle_timeout'] ?? 1800),
        'titleMax'    => m1_title_max(),   // longest subject description the database accepts (80 or 120)
        'urls'        => [
            'login'          => app_url('index.html'),
            'logout'         => app_url('logout.php'),
            'keepalive'      => app_url('api/keepalive.php'),
            'accounts'       => app_url('api/accounts.php'),
            'students'       => app_url('api/students.php'),
            'records'        => app_url('api/records.php'),
            'activities'     => app_url('api/activities.php'),
            'changePassword' => app_url('change-password.php'),
        ],
    ];
    ?>
<!DOCTYPE html><html lang=en><head><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><title><?= e(AEI_TITLE_MAIN) ?></title><link href='<?= CDN_BOOTSTRAP_CSS ?>' rel=stylesheet><link href='<?= CDN_ICONS_CSS ?>' rel=stylesheet><link rel=preconnect href=https://fonts.googleapis.com><link rel=preconnect href=https://fonts.gstatic.com crossorigin><link href='<?= CDN_FONTS_CSS ?>' rel=stylesheet><link href=css/style.css rel=stylesheet></head><body data-role=<?= e($role) ?> data-page=<?= e($page) ?>><div id=app><div class=aei-boot role=status aria-live=polite aria-busy=true><div class=aei-brand><div class=aei-brand-mark><l-ring-2 class=aei-brand-ring size=132 stroke=2.5 stroke-length=0.2 bg-opacity=0.16 speed=1.5 color=#B39661 aria-hidden=true></l-ring-2><img src=assets/plmun-logo.png alt="PLMun seal" width=96 height=96></div><p class=aei-brand-text>Loading Academic Excellence Intelligence...</p><p class=aei-brand-school>Pamantasan ng Lungsod ng Muntinlupa</p></div></div></div><script>window.AEI_BOOT=<?= js_json($boot) ?>;</script><script src=js/loader.js></script><script type=module src=js/vendor/ldrs/register.js></script><script src='<?= CDN_BOOTSTRAP_JS ?>'></script><script src='<?= CDN_CHART_JS ?>'></script><script src=js/data.js></script><script src=js/app.js></script><script src=js/session.js></script><?php if ($role === ROLE_ADMIN && $page === 'settings'): ?><script src=js/accounts.js></script><?php endif; ?></body></html>
<?php
}

/** True when the fictional demonstration data set is in use: config app.dataset, otherwise the database name. */
function is_demo_data(): bool
{
    $set = (string)(cfg('app')['dataset'] ?? '');
    return str_starts_with(strtolower($set !== '' ? $set : (string)(cfg('db')['name'] ?? '')), 'aei_demo');
}

/**
 * Start a sign-in style page (login, change password, sign out, messages):
 * a navy brand panel beside the form on wide screens; a compact brand line above the form on phones.
 */
function auth_page_start(string $title): void
{
    $logo = e(app_url('assets/plmun-logo.png'));
    ?>
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title><?= e($title) ?> · <?= e(AEI_TITLE_MAIN) ?></title>
<link href="<?= CDN_BOOTSTRAP_CSS ?>" rel="stylesheet">
<link href="<?= CDN_ICONS_CSS ?>" rel="stylesheet">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="<?= CDN_FONTS_CSS ?>" rel="stylesheet">
<link href="<?= e(app_url('css/style.css')) ?>" rel="stylesheet">
</head>
<body>
<div class="auth-split">
  <aside class="auth-brand" aria-label="About this system">
    <div class="auth-seal">
      <img src="<?= $logo ?>" alt="PLMun seal" onerror="this.style.visibility='hidden'">
      <span>Pamantasan ng Lungsod<br>ng Muntinlupa</span>
    </div>
    <div class="auth-lede">
      <h1><?= e(AEI_TITLE_MAIN) ?>:</h1>
      <p class="auth-subtitle"><?= e(AEI_TITLE_SUB) ?></p>
      <p>Academic records, honors screening, performance trends and co-curricular achievements in one place.</p>
    </div>
    <p class="auth-small mb-0">For authorized PLMun administrators and students.</p>
  </aside>
  <main class="auth-main">
    <div class="auth-mobile-brand">
      <img src="<?= $logo ?>" alt="" onerror="this.style.visibility='hidden'">
      <div><b><?= e(AEI_TITLE_MAIN) ?></b><small><?= e(AEI_TITLE_SUB) ?></small></div>
    </div>
    <div class="auth-card">
<?php
}

function auth_page_end(array $scripts = []): void
{
    ?>
    </div>
    <p class="auth-foot"><?= e(AEI_TITLE_SHORT) ?> · Pamantasan ng Lungsod ng Muntinlupa · Authorized users only</p>
  </main>
</div>
<script src="<?= e(app_url('js/loader.js')) ?>"></script>
<script type="module" src="<?= e(app_url('js/vendor/ldrs/register.js')) ?>"></script>
<?php foreach ($scripts as $src): ?>
<script src="<?= e(app_url($src)) ?>"></script>
<?php endforeach; ?>
</body>
</html>
<?php
}

/** Simple message page (access denied, database unavailable, ...). */
function render_message_page(string $title, string $message, string $kind = 'info', ?array $action = null): void
{
    $icon = ['forbidden' => 'shield-lock', 'database' => 'database-exclamation'][$kind] ?? 'info-circle';
    auth_page_start($title);
    ?>
      <h2 class="auth-title"><i class="bi bi-<?= e($icon) ?>"></i> <?= e($title) ?></h2>
      <p class="auth-text"><?= nl2br(e($message)) ?></p>
      <?php if ($action): ?>
      <a class="btn btn-p" href="<?= e($action['href']) ?>"><?= e($action['label']) ?></a>
      <?php else: ?>
      <a class="btn btn-o" href="<?= e(app_url('index.html')) ?>">Go to sign-in page</a>
      <?php endif; ?>
<?php
    auth_page_end();
}
