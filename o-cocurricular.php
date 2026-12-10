<?php
// Protected page (Office of Student Affairs, read-only). The access check runs on the server before anything is sent.
// Verified co-curricular activities (read-only).
require __DIR__ . '/includes/bootstrap.php';
render_portal_page(ROLE_OSA, 'cocurricular');
