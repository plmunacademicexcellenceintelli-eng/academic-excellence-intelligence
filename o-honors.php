<?php
// Protected page (Office of Student Affairs, read-only). The access check runs on the server before anything is sent.
// Honors and awards screening results (read-only).
require __DIR__ . '/includes/bootstrap.php';
render_portal_page(ROLE_OSA, 'honors');
