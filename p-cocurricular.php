<?php
// Protected page (Program Chair, shared read-only account for the seven programs). The access check runs on the server
// before anything is sent: any other role (or a signed-out visitor) is refused here.
require __DIR__ . '/includes/bootstrap.php';
render_portal_page(ROLE_PROGRAM_CHAIR, 'cocurricular');
