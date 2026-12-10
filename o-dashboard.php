<?php
// Protected page (Office of Student Affairs, read-only). The access check runs on the server before anything is sent.
// Overview: honors screening, achievers, verified co-curricular activities and participation (read-only).
require __DIR__ . '/includes/bootstrap.php';
render_portal_page(ROLE_OSA, 'dashboard');
