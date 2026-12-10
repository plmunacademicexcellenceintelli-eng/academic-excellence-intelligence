<?php
// Protected page (Registrar only, read-only). The access check runs on the server before anything is sent.
require __DIR__ . '/includes/bootstrap.php';
render_portal_page(ROLE_REGISTRAR, 'dashboard');
