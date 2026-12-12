// Admin > Settings > User Accounts. Talks to api/accounts.php (Admin only; checked on the server).
// Uses the shared helpers of js/app.js: $, esc, tbl, pill, modal, S.
(function () {
  var B = window.AEI_BOOT, body = document.getElementById('accBody');
  if (!B || !body) return;
  var accounts = [], me = 0;

  // busyBtn/busyText: LDRS spinner + "Saving..." on the clicked button; given back if the request fails.
  function api(method, data, busyBtn, busyText) {
    var opt = { method: method, credentials: 'same-origin', headers: { 'X-CSRF-Token': B.csrf } };
    if (data) { var fd = new FormData(); Object.keys(data).forEach(function (k) { fd.append(k, data[k]); }); opt.body = fd; }
    var done = busyBtn && window.AEI_LOAD ? window.AEI_LOAD.busy(busyBtn, busyText) : function () {};
    return fetch(B.urls.accounts, opt).catch(function () {
      throw new Error('The server could not be reached. Check your connection and try again.');
    }).then(function (r) {
      return r.json().catch(function () { return { error: 'Unexpected server response (' + r.status + ').' }; }).then(function (j) {
        if (r.status === 401) { location.href = B.urls.login + '?expired=1'; }
        if (!r.ok) throw new Error(j.error || ('Request failed (' + r.status + ').'));
        return j;
      });
    }).then(function (j) { done(true); return j; }, function (e) { done(false); throw e; });
  }
  function note(type, html) { var m = document.getElementById('accMsg'); if (m) m.innerHTML = '<div class="alert alert-' + type + ' py-2 small mb-2">' + html + '</div>'; }
  function tempBox(user, pw) {
    return 'Temporary password for <b>' + esc(user) + '</b>: <span class=temp-pw>' + esc(pw) + '</span><br>' +
      '<span class=small>Shown only once. Give it to the user privately; they must choose a new password at first sign-in.</span>';
  }

  function draw() {
    var rows = accounts.map(function (a) {
      var linked = a.role === 'student' ? (a.studentId ? 'ID ' + a.studentId : '<span class="pill y">not linked</span>') : '—';
      var status = a.deleted ? pill('Deleted', 'r') :
        (a.active ? pill('Active', 'g') : pill('Inactive', 'r')) + (a.mustChange ? ' ' + pill('Temporary password', 'y') : '');
      var acts = (a.userId === me ? '' : '<button class="btn btn-o btn-sm acc-reset" data-u="' + a.userId + '">Reset password</button> ') +
        (a.userId === me ? '<small class=text-muted>(you: use Change password)</small>' :
          '<button class="btn btn-o btn-sm acc-act ' + (a.active ? 'text-danger' : '') + '" data-u="' + a.userId + '" data-a="' + (a.active ? 0 : 1) + '">' + (a.active ? 'Deactivate' : 'Activate') + '</button>');
      // Delete is offered for student accounts only (the server refuses Admin accounts too). Deleted accounts have no actions.
      if (a.role === 'student' && a.userId !== me) acts += ' <button class="btn btn-o btn-sm acc-del text-danger" data-u="' + a.userId + '">Delete Account</button>';
      if (a.deleted) acts = '<small class=text-muted>No actions</small>';
      return [esc(a.username), esc(a.name), a.role === 'admin' ? 'Admin' : a.role === 'registrar' ? 'Registrar' : a.role === 'osa' ? 'OSA' : a.role === 'program_chair' ? 'Program Chair (shared)' : 'Student', linked, status, esc(a.lastLogin || 'Never'), acts];
    });
    var pcAcc = accounts.filter(function (a) { return a.role === 'program_chair' && !a.deleted; })[0];
    body.innerHTML = '<div id=accMsg></div>' +
      '<div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2"><span class=text-muted>' + accounts.length + ' sign-in account' + (accounts.length === 1 ? '' : 's') + '. Student, Registrar, OSA and the shared Program Chair accounts are created here; administrator accounts are created by the system administrator.</span>' +
      '<span class="d-flex flex-wrap gap-2"><button class="btn btn-o btn-sm" id=accBulk><i class="bi bi-people"></i> Create accounts in bulk</button>' +
      '<button class="btn btn-o btn-sm" id=accReg><i class="bi bi-person-badge"></i> Create Registrar account</button>' +
      '<button class="btn btn-o btn-sm" id=accOsa><i class="bi bi-person-vcard"></i> Create OSA account</button>' +
      '<button class="btn btn-o btn-sm" id=accPc' + (pcAcc ? ' disabled title="The shared Program Chair account already exists"' : '') + '><i class="bi bi-person-workspace"></i> Create Program Chair account</button>' +
      '<button class="btn btn-p btn-sm" id=accNew><i class="bi bi-person-plus"></i> Create student account</button></span></div>' +
      (pcAcc ? '<p class="small text-muted mb-2">The six Program Chairs share one account (<b>' + esc(pcAcc.username) + '</b>). Reset its password or deactivate it; a second account cannot be created.</p>' : '') +
      tbl(['Username', 'Name', 'Role', 'Student record', 'Status', 'Last sign-in', 'Actions'], rows, 'accTable');
    document.getElementById('accNew').onclick = createForm;
    document.getElementById('accBulk').onclick = bulkForm;
    document.getElementById('accReg').onclick = registrarForm;
    document.getElementById('accOsa').onclick = osaForm;
    if (!pcAcc) document.getElementById('accPc').onclick = pcForm;
    body.querySelectorAll('.acc-reset').forEach(function (b) { b.onclick = function () { reset(+b.dataset.u, b); }; });
    body.querySelectorAll('.acc-act').forEach(function (b) { b.onclick = function () { setActive(+b.dataset.u, b.dataset.a, b); }; });
    body.querySelectorAll('.acc-del').forEach(function (b) { b.onclick = function () { remove(+b.dataset.u, b); }; });
  }
  function load() {
    if (!accounts.length && window.AEI_LOAD)
      body.innerHTML = '<span class="d-inline-flex align-items-center gap-2 text-muted" role=status aria-live=polite>' +
        window.AEI_LOAD.spinner(18, '#14213D') + 'Loading accounts...</span>';
    return api('GET').then(function (j) { accounts = j.accounts; me = j.me; draw(); })
      .catch(function (e) { body.innerHTML = '<div class="alert alert-danger py-2 small">' + esc(e.message) + '</div>'; });
  }
  function find(id) { return accounts.find(function (a) { return a.userId === id; }); }

  function reset(id, btn) {
    var a = find(id); if (!a) return;
    if (!confirm('Set a new temporary password for ' + a.username + '? The current password will stop working.')) return;
    api('POST', { action: 'reset_password', user_id: id }, btn, 'Resetting...').then(function (j) { return load().then(function () { note('warning', tempBox(a.username, j.tempPassword)); }); })
      .catch(function (e) { note('danger', esc(e.message)); });
  }
  function setActive(id, val, btn) {
    var a = find(id); if (!a) return;
    if (val === '0' && !confirm('Deactivate ' + a.username + '? They will be signed out and cannot sign in until the account is activated again.')) return;
    api('POST', { action: 'set_active', user_id: id, active: val }, btn, 'Saving...').then(function (j) { return load().then(function () { note('success', esc(j.message)); }); })
      .catch(function (e) { note('danger', esc(e.message)); });
  }

  function remove(id, btn) {
    var a = find(id); if (!a) return;
    if (!confirm('Delete the account of ' + a.name + ' (' + a.username + ')?\n\nThey will be signed out and permanently unable to sign in. This cannot be undone here.\n\nTheir profile, grades, academic records, activities and honors history are kept.')) return;
    api('POST', { action: 'delete_account', user_id: id }, btn, 'Deleting...').then(function (j) { return load().then(function () { note('success', esc(j.message)); }); })
      .catch(function (e) { note('danger', esc(e.message)); });
  }

  // The student record is created first in Student Management (Module 1); here the Admin only
  // creates its sign-in account. Username = the student number; the server generates a temporary password.
  function createForm() {
    var free = S.filter(function (s) { return !s.hasAccount; });
    if (!free.length) {
      modal('Create student account', '<p class=mb-0>Every student record already has a sign-in account. Add the student in <a href="profile.php">Student Management</a> first.</p>');
      return;
    }
    var opts = free.map(function (s) { return '<option value="' + s.id + '">' + s.id + ' · ' + esc(s.name) + ' · ' + esc(s.num) + '</option>'; }).join('');
    modal('Create student account',
      '<form id=accForm novalidate><div id=accErr></div>' +
      '<label for=acc_student class=form-label>Student record (from Student Management)</label><select id=acc_student class=form-select required>' + opts + '</select>' +
      '<p class="small text-muted mt-2 mb-3">The sign-in username is the student number. A temporary password is generated by the server and shown once; the student must change it at first sign-in.</p>' +
      '<button class="btn btn-p" type=submit>Create account</button> <button class="btn btn-o" type=button data-bs-dismiss=modal>Cancel</button></form>');
    var form = document.getElementById('accForm');
    form.onsubmit = function (e) {
      e.preventDefault();
      var sb = form.querySelector('button[type=submit]');
      var sid = +document.getElementById('acc_student').value;
      api('POST', { action: 'create_student', student_id: sid }, sb, 'Creating account...').then(function (j) {
        var st = S.find(function (x) { return x.id === sid; }); if (st) st.hasAccount = true;
        bootstrap.Modal.getInstance(document.getElementById('m')).hide();
        return load().then(function () { note('success', 'Student account created. ' + tempBox(j.username, j.tempPassword)); });
      }).catch(function (er) { sb.disabled = false; document.getElementById('accErr').innerHTML = '<div class="alert alert-danger py-2 small">' + esc(er.message) + '</div>'; });
    };
  }
  // Program Chair account: ONE shared account for the six Program Chairs and the seven programs (read-only). The server
  // refuses a second one. Same secure workflow: temporary password shown once, hash only, change at first sign-in.
  function pcForm() {
    modal('Create Program Chair account',
      '<form id=pcForm novalidate><div id=pcErr></div>' +
      '<div class=mb-3><label for=pc_user class=form-label>Username</label><input id=pc_user class=form-control maxlength=30 required autocomplete=off>' +
      '<div class=form-text>4-30 characters, starts with a letter; letters, numbers, dot, dash or underscore.</div></div>' +
      '<div class=mb-3><label for=pc_name class=form-label>Full name</label><input id=pc_name class=form-control maxlength=120 required autocomplete=off></div>' +
      '<div class=mb-3><label for=pc_mail class=form-label>Email <small class=text-muted>(optional)</small></label><input id=pc_mail type=email class=form-control maxlength=120 autocomplete=off></div>' +
      '<p class="small text-muted mb-3">One shared account is used by all six Program Chairs. It covers the seven programs (BSIT, BSCS, BSED-PE, BSED-MATH, BSPSY, BSBA-OM, BACOM) and is read-only. Sign-ins to a shared account cannot be attributed to one person. A temporary password is generated by the server and shown once; it must be changed at first sign-in.</p>' +
      '<button class="btn btn-p" type=submit>Create account</button> <button class="btn btn-o" type=button data-bs-dismiss=modal>Cancel</button></form>');
    var form = document.getElementById('pcForm');
    form.onsubmit = function (e) {
      e.preventDefault();
      var sb = form.querySelector('button[type=submit]');
      api('POST', { action: 'create_program_chair', username: document.getElementById('pc_user').value.trim(),
        full_name: document.getElementById('pc_name').value.trim(), email: document.getElementById('pc_mail').value.trim() },
        sb, 'Creating account...').then(function (j) {
        bootstrap.Modal.getInstance(document.getElementById('m')).hide();
        return load().then(function () { note('success', 'Program Chair account created. ' + tempBox(j.username, j.tempPassword)); });
      }).catch(function (er) { sb.disabled = false; document.getElementById('pcErr').innerHTML = '<div class="alert alert-danger py-2 small">' + esc(er.message) + '</div>'; });
    };
  }

  // Registrar account (read-only staff role). The Admin enters the username and name; the server generates the temporary
  // password, stores only its hash and returns it once. The Registrar must change it at first sign-in.
  function registrarForm() {
    modal('Create Registrar account',
      '<form id=regForm novalidate><div id=regErr></div>' +
      '<div class=mb-3><label for=reg_user class=form-label>Username</label><input id=reg_user class=form-control maxlength=30 required autocomplete=off>' +
      '<div class=form-text>4-30 characters, starts with a letter; letters, numbers, dot, dash or underscore.</div></div>' +
      '<div class=mb-3><label for=reg_name class=form-label>Full name</label><input id=reg_name class=form-control maxlength=120 required autocomplete=off></div>' +
      '<div class=mb-3><label for=reg_mail class=form-label>Email <small class=text-muted>(optional)</small></label><input id=reg_mail type=email class=form-control maxlength=120 autocomplete=off></div>' +
      '<p class="small text-muted mb-3">The Registrar can view student information but cannot change it. A temporary password is generated by the server and shown once; it is not sent by email, and the Registrar must change it at first sign-in.</p>' +
      '<button class="btn btn-p" type=submit>Create account</button> <button class="btn btn-o" type=button data-bs-dismiss=modal>Cancel</button></form>');
    var form = document.getElementById('regForm');
    form.onsubmit = function (e) {
      e.preventDefault();
      var sb = form.querySelector('button[type=submit]');
      api('POST', { action: 'create_registrar', username: document.getElementById('reg_user').value.trim(),
        full_name: document.getElementById('reg_name').value.trim(), email: document.getElementById('reg_mail').value.trim() },
        sb, 'Creating account...').then(function (j) {
        bootstrap.Modal.getInstance(document.getElementById('m')).hide();
        return load().then(function () { note('success', 'Registrar account created. ' + tempBox(j.username, j.tempPassword)); });
      }).catch(function (er) { sb.disabled = false; document.getElementById('regErr').innerHTML = '<div class="alert alert-danger py-2 small">' + esc(er.message) + '</div>'; });
    };
  }
  // OSA account (read-only Office of Student Affairs role). Same mechanism as the Registrar account: the Admin enters
  // the username and name; the server generates the temporary password, stores only its hash and returns it once.
  function osaForm() {
    modal('Create OSA account',
      '<form id=osaForm novalidate><div id=osaErr></div>' +
      '<div class=mb-3><label for=osa_user class=form-label>Username</label><input id=osa_user class=form-control maxlength=30 required autocomplete=off>' +
      '<div class=form-text>4-30 characters, starts with a letter; letters, numbers, dot, dash or underscore.</div></div>' +
      '<div class=mb-3><label for=osa_name class=form-label>Full name</label><input id=osa_name class=form-control maxlength=120 required autocomplete=off></div>' +
      '<div class=mb-3><label for=osa_mail class=form-label>Email <small class=text-muted>(optional)</small></label><input id=osa_mail type=email class=form-control maxlength=120 autocomplete=off></div>' +
      '<p class="small text-muted mb-3">The OSA account can view student profiles, honors screening and verified co-curricular activities. It cannot change any record. A temporary password is generated by the server and shown once; it is not sent by email, and the OSA user must change it at first sign-in.</p>' +
      '<button class="btn btn-p" type=submit>Create account</button> <button class="btn btn-o" type=button data-bs-dismiss=modal>Cancel</button></form>');
    var form = document.getElementById('osaForm');
    form.onsubmit = function (e) {
      e.preventDefault();
      var sb = form.querySelector('button[type=submit]');
      api('POST', { action: 'create_osa', username: document.getElementById('osa_user').value.trim(),
        full_name: document.getElementById('osa_name').value.trim(), email: document.getElementById('osa_mail').value.trim() },
        sb, 'Creating account...').then(function (j) {
        bootstrap.Modal.getInstance(document.getElementById('m')).hide();
        return load().then(function () { note('success', 'OSA account created. ' + tempBox(j.username, j.tempPassword)); });
      }).catch(function (er) { sb.disabled = false; document.getElementById('osaErr').innerHTML = '<div class="alert alert-danger py-2 small">' + esc(er.message) + '</div>'; });
    };
  }
  // Bulk creation: the same server function as one account (create_student_login), run for every eligible student of
  // the selected programs. Preview first (read-only), then an explicit confirmation. The temporary passwords are
  // returned once and kept only in this page's memory until the one-time CSV download (or until the dialog closes).
  function bulkForm() {
    var m = document.getElementById('m'), pending = null, last = null;
    var boxes = PROGRAMS.map(function (p) {
      return '<div class="form-check form-check-inline"><input class="form-check-input bk-prog" type=checkbox id="bk_' + p.code + '" value="' + p.code + '">' +
        '<label class=form-check-label for="bk_' + p.code + '">' + esc(p.code) + '</label></div>';
    }).join('');
    modal('Create accounts in bulk',
      '<p class="small text-muted">Creates sign-in accounts for existing student records that do not have one yet. Username = student number; ' +
      'each student gets a different temporary password and must change it at first sign-in.</p>' +
      '<fieldset><legend class="form-label fs-6 mb-1">Programs</legend>' + boxes +
      '<div class="mt-1"><button type=button class="btn btn-link btn-sm p-0" id=bkAll>Select all</button> · ' +
      '<button type=button class="btn btn-link btn-sm p-0" id=bkNone>Clear</button></div></fieldset>' +
      '<button type=button class="btn btn-o btn-sm mt-2" id=bkPreview><i class="bi bi-search"></i> Preview</button>' +
      '<div id=bkOut class="mt-3 small"></div>');
    var out = document.getElementById('bkOut');
    function selected() { return Array.prototype.slice.call(m.querySelectorAll('.bk-prog:checked')).map(function (c) { return c.value; }); }
    function err(e) { out.innerHTML = '<div class="alert alert-danger py-2 small">' + esc(e.message) + '</div>'; }
    function setAll(v) { m.querySelectorAll('.bk-prog').forEach(function (c) { c.checked = v; }); out.innerHTML = ''; last = null; }
    document.getElementById('bkAll').onclick = function () { setAll(true); };
    document.getElementById('bkNone').onclick = function () { setAll(false); };
    // a changed selection makes an earlier preview invalid
    m.querySelectorAll('.bk-prog').forEach(function (c) { c.onchange = function () { if (!pending) { out.innerHTML = ''; last = null; } }; });

    function reasons(list, title) {
      if (!list.length) return '';
      return '<details class=mt-2><summary>' + esc(title) + ' (' + list.length + ')</summary>' +
        tbl(['Student number', 'Name', 'Program', 'Reason'], list.map(function (b) {
          return [esc(b.studentNumber), esc(b.name), esc(b.program), esc(b.reason)];
        })) + '</details>';
    }
    document.getElementById('bkPreview').onclick = function () {
      var progs = selected(), btn = this;
      if (pending) return;
      if (!progs.length) { err(new Error('Select at least one program.')); return; }
      api('POST', { action: 'bulk_preview', programs: progs.join(',') }, btn, 'Checking...').then(function (j) {
        last = { programs: progs.join(','), token: j.token, total: j.total };
        var rows = j.programs.map(function (p) { return [esc(p.program), p.eligible, p.existing, p.blocked]; });
        rows.push(['<b>Total</b>', '<b>' + j.total + '</b>', j.existing, j.blocked.length]);
        var h = tbl(['Program', 'Eligible (accounts to create)', 'Already have an account', 'Cannot be processed'], rows) +
          reasons(j.blocked, 'Students that cannot be processed');
        if (!j.total) {
          h += '<p class="mt-2 mb-0">No account would be created for the selected programs.</p>';
        } else {
          if (j.total > j.limit) h += '<div class="alert alert-warning py-2 small mt-2">' + j.total + ' students are eligible; ' + j.limit +
            ' accounts are created per run. Preview and create again for the rest.</div>';
          var n = Math.min(j.total, j.limit);
          h += '<div class="form-check mt-2"><input class=form-check-input type=checkbox id=bkAck><label class=form-check-label for=bkAck>' +
            'I will download the temporary passwords (shown only once) and give each student their own password privately.</label></div>' +
            '<button type=button class="btn btn-p btn-sm mt-2" id=bkGo disabled><i class="bi bi-people"></i> Create ' + n + ' account' + (n === 1 ? '' : 's') + '</button>';
        }
        out.innerHTML = h;
        var go = document.getElementById('bkGo');
        if (go) {
          document.getElementById('bkAck').onchange = function () { go.disabled = !this.checked; };
          go.onclick = function () { create(go, n); };
        }
      }).catch(err);
    };

    function create(btn, n) {
      if (!last || !confirm('Create ' + n + ' student account' + (n === 1 ? '' : 's') + ' for ' + last.programs.split(',').join(', ') + '?')) return;
      api('POST', { action: 'bulk_create', programs: last.programs, token: last.token }, btn, 'Creating accounts...').then(function (j) {
        pending = j.created.length ? j.created : null;
        last = null;
        j.created.forEach(function (c) { var st = S.find(function (x) { return x.num === c.studentNumber; }); if (st) st.hasAccount = true; });
        m.querySelectorAll('.bk-prog, #bkAll, #bkNone, #bkPreview').forEach(function (e) { e.disabled = true; });
        var h = '<div class="alert alert-' + (j.failed.length ? 'warning' : 'success') + ' py-2 small">' + esc(j.message) +
          (j.failed.length ? ' ' + j.failed.length + ' could not be created (see below).' : '') + '</div>' +
          tbl(['Result', 'Students'], [['Accounts created', j.created.length], ['Failed', j.failed.length],
            ['Skipped: already had an account', j.existing], ['Skipped: cannot be processed', j.blocked.length]]) +
          (j.remaining ? '<div class="alert alert-info py-2 small mt-2">' + j.remaining + ' more students are eligible. Open the bulk option again to create them.</div>' : '') +
          reasons(j.failed, 'Failed') + reasons(j.blocked, 'Cannot be processed');
        if (pending) {
          h += '<div class="alert alert-warning py-2 small mt-2"><b>Download the temporary passwords now.</b> The file can be downloaded once; ' +
            'the passwords are not stored anywhere and cannot be shown again (a lost password must be reset per account).</div>' +
            '<button type=button class="btn btn-p btn-sm" id=bkCsv><i class="bi bi-download"></i> Download CSV (' + pending.length + ' accounts)</button>';
        }
        out.innerHTML = h;
        var csvBtn = document.getElementById('bkCsv');
        if (csvBtn) csvBtn.onclick = function () {
          downloadCsv(pending);
          pending = null;
          csvBtn.disabled = true;
          csvBtn.innerHTML = '<i class="bi bi-check2"></i> Downloaded (passwords removed from this page)';
        };
        load();
      }).catch(err);
    }

    function onHide(e) {
      if (pending && !confirm('The temporary passwords have not been downloaded. Close anyway? They cannot be shown again.')) { e.preventDefault(); return; }
    }
    function onHidden() { pending = null; last = null; m.removeEventListener('hide.bs.modal', onHide); m.removeEventListener('hidden.bs.modal', onHidden); }
    m.addEventListener('hide.bs.modal', onHide);
    m.addEventListener('hidden.bs.modal', onHidden);
  }

  // CSV of the accounts just created. Every value is quoted; a value starting with = + - @ (spreadsheet formula) is
  // prefixed with ' so a spreadsheet shows it as text.
  function csvCell(v) {
    v = String(v == null ? '' : v);
    if (/^[=+\-@\t\r]/.test(v)) v = "'" + v;
    return '"' + v.replace(/"/g, '""') + '"';
  }
  function downloadCsv(rows) {
    var lines = [['Student Number', 'Name', 'Program', 'Temporary Password']].concat(rows.map(function (r) {
      return [r.studentNumber, r.name, r.program, r.tempPassword];
    })).map(function (r) { return r.map(csvCell).join(','); });
    var d = new Date(), pad = function (x) { return (x < 10 ? '0' : '') + x; };
    var url = URL.createObjectURL(new Blob(['﻿' + lines.join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8' }));
    var a = document.createElement('a');
    a.href = url;
    a.download = 'aei_student_accounts_' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '_' + pad(d.getHours()) + pad(d.getMinutes()) + '.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }
  load();
})();
