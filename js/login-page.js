// Sign-in page (index.html). The page is plain HTML, so it asks login.php for what only the server knows:
// the CSRF token, whether the user is already signed in, and the result of the last sign-in attempt.
(function () {
  var form = document.getElementById('loginForm'),
      btn = document.getElementById('loginBtn'),
      notice = document.getElementById('loginNotice'),
      errBox = document.getElementById('loginError'),
      ready = false;

  function showNotice(kind, text) {
    notice.className = 'alert alert-' + kind + ' py-2 small';
    notice.textContent = text;
  }
  function showError(text) {
    errBox.querySelector('span').textContent = text;
    errBox.classList.remove('d-none');
  }

  // Messages from other pages (sign-out, expired session, ...). Fixed texts only.
  var q = new URLSearchParams(location.search);
  if (q.has('logged_out')) showNotice('success', 'You have been signed out.');
  else if (q.has('expired')) showNotice('warning', 'Your session expired because of inactivity. Please sign in again.');
  else if (q.has('revoked')) showNotice('warning', 'Your session ended because your account was changed or deactivated.');
  else if (q.has('password_changed')) showNotice('success', 'Your password was changed. Please sign in with your new password.');
  // Show these messages once: remove the flag from the address bar so a refresh (or going back) does not repeat it.
  if (['logged_out', 'expired', 'revoked', 'password_changed'].some(function (k) { return q.has(k); })
      && window.history && history.replaceState) {
    history.replaceState(null, '', location.pathname + location.hash);
  }

  // Do not send the form before the server has given its token.
  form.addEventListener('submit', function (e) {
    if (!ready) { e.preventDefault(); e.stopImmediatePropagation(); }
  });
  btn.disabled = true;

  fetch('login.php?state=1', { credentials: 'same-origin', cache: 'no-store', headers: { 'Accept': 'application/json' } })
    .then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    })
    .then(function (s) {
      if (s.redirect) { location.replace(s.redirect); return; }
      document.getElementById('csrf_token').value = s.csrf || '';
      if (s.expired && notice.classList.contains('d-none')) {
        showNotice('warning', 'Your session expired because of inactivity. Please sign in again.');
      }
      if (s.error) showError(s.error);
      if (s.identifier) {
        document.getElementById('identifier').value = s.identifier;
        document.getElementById('password').focus();
      }
      ready = true;
      btn.disabled = false;
    })
    .catch(function () {
      // Opened without the PHP server (for example on GitHub Pages or straight from a folder).
      showNotice('info', 'Sign-in is not available here: this page needs the AEI server (PHP and MySQL). '
        + 'Open the system from its server address, for example http://localhost/plmun-ui/.');
    });
})();
