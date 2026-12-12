// =====================================================================================
// AEI - page rendering for the Admin and Student portals (js/app.js)
//
// How a page works:
//   1. The PHP page (e.g. honors.php) checks the sign-in and role, then sends the data from MySQL
//      in window.AEI_BOOT (see includes/layout.php).
//   2. js/data.js turns that data into students, records, GWAs and screening results.
//   3. This file draws the page: P[pageName]() returns the HTML (h) and a function (i) that
//      fills tables and charts and connects the buttons.
//   4. Changes (add, edit, verify ...) are sent with post() to the PHP files in api/. The server checks
//      the role, the CSRF token and every value, saves to MySQL and returns the refreshed data.
//
// Contents: helpers - charts - Admin pages (dashboard, profile, academic-records, honors, analytics,
// cocurricular, reports, settings) - Student pages (s-...) - shared pieces - page shell (sidebar, header).
// =====================================================================================
const $ = s => document.querySelector(s),
  $$ = s => [...document.querySelectorAll(s)],
  D = document.body.dataset;
const esc = t =>
  String(t == null ? '' : t).replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
const pill = (t, c) => `<span class="pill ${c}">${t}</span>`,
  f2 = n => Number(n).toFixed(2);
// Official title (defined once in includes/helpers.php and sent by the server in AEI_BOOT.title).
const TITLE = (window.AEI_BOOT && window.AEI_BOOT.title) || {
  full: 'PLMun Academic Excellence Intelligence: An Automated Student Performance Analytics and Achiever Identification System',
  main: 'PLMun Academic Excellence Intelligence', sub: 'An Automated Student Performance Analytics and Achiever Identification System', short: 'PLMun AEI',
};
const AUTH = window.AEI_BOOT || { user: {}, urls: {} },
  A = D.role == 'admin',
  RG = D.role == 'registrar', // Registrar: read-only staff portal (the server enforces the read-only rule)
  O = D.role == 'osa', // Office of Student Affairs: read-only portal (the server enforces the read-only rule)
  PC = D.role == 'program_chair', // Program Chair: read-only academic oversight of the seven programs (one shared account)
  DEMO = !!AUTH.demo;
const ME = A ? null : S.find(x => AUTH.user.student && x.id === AUTH.user.student.studentId) || null;

// ---- Server requests: JSON POST with the CSRF token; the reply carries the refreshed data. ----
// busy = optional [button, 'Saving...']: the button shows an LDRS spinner and the text while the request runs
// (disabled, so it cannot be sent twice) and is always given back when the request fails.
// A request that gets no answer is stopped after `timeout` ms with a clear message (no endless loading).
function post(url, body, busy, timeout = 90000) {
  const done = busy && busy[0] && window.AEI_LOAD ? AEI_LOAD.busy(busy[0], busy[1]) : () => {};
  const ctl = window.AbortController ? new AbortController() : null,
    timer = ctl && setTimeout(() => ctl.abort(), timeout);
  return fetch(url, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': AUTH.csrf },
    body: JSON.stringify(body),
    signal: ctl ? ctl.signal : undefined,
  })
    .catch(x => {
      throw Object.assign(
        new Error(
          x && x.name == 'AbortError'
            ? 'The server took too long to answer. The change may or may not have been saved: reload the page to check before trying again.'
            : 'The server could not be reached. Check your connection and try again.'
        ),
        { errors: {} }
      );
    })
    .then(r =>
      r
        .json()
        .catch(() => ({ error: 'The server sent an unexpected response.' }))
        .then(j => {
          if (r.status === 401) {
            location.href = AUTH.urls.login + '?expired=1';
            throw Object.assign(new Error(j.error || 'Your session has expired.'), { errors: {} });
          }
          if (!r.ok)
            throw Object.assign(new Error(j.error || 'The request could not be completed.'), {
              errors: j.errors || {},
            });
          if (j.data) m1Apply(j.data);
          if (j.co) m4Apply(j.co);
          return j;
        })
    )
    .then(
      j => {
        clearTimeout(timer);
        done(true);
        return j;
      },
      x => {
        clearTimeout(timer);
        done(false);
        if (window.AEI_LOAD) AEI_LOAD.announce(x.message);
        throw x;
      }
    );
}
const markErrors = (x, map) =>
  Object.keys(x.errors || {}).forEach(k => {
    const el = map[k] && document.getElementById(map[k]);
    if (el) el.classList.add('is-invalid');
  });
const errList = x =>
  esc(x.message) +
  (x.errors && Object.keys(x.errors).length ? '<br>' + Object.values(x.errors).flat().map(esc).join('<br>') : '');
const flash = (t, c = 'success') => {
  const m = $('#msg');
  if (!m) return;
  m.innerHTML = `<div class="alert alert-${c} alert-dismissible py-2" role=status>${t}<button class=btn-close data-bs-dismiss=alert aria-label=Close></button></div>`;
  setTimeout(() => {
    const a = $('#msg .alert');
    a && a.remove();
  }, 5000);
};
const hideModal = () => {
  const m = bootstrap.Modal.getInstance($('#m'));
  m && m.hide();
};
const DISC =
  '<div class=note><i class="bi bi-info-circle"></i> Screening results are preliminary and based on the records in the system. Official honors and awards are decided through the University\'s approval process.</div>';

// ---- Navigation ----
const NAV = A
  ? [
      ['dashboard', 'Dashboard', 'house-door'],
      ['profile', 'Student Management', 'people'],
      ['academic-records', 'Academic Records', 'journal-text'],
      ['honors', 'Honors & Awards', 'trophy'],
      ['analytics', 'Predictive Analytics', 'graph-up'],
      ['cocurricular', 'Co-Curricular Activities', 'person-badge'],
      ['reports', 'Reports', 'file-earmark-text'],
      ['settings', 'Settings', 'gear'],
    ]
  : O
  ? [
      ['o-dashboard', 'Dashboard', 'house-door'],
      ['o-students', 'Student profiles', 'people'],
      ['o-honors', 'Honors & Awards', 'trophy'],
      ['o-cocurricular', 'Co-Curricular Activities', 'person-badge'],
    ]
  : PC
  ? [
      ['p-dashboard', 'Dashboard', 'house-door'],
      ['p-students', 'Student profiles', 'people'],
      ['p-records', 'Academic Records', 'journal-text'],
      ['p-honors', 'Honors & Awards', 'trophy'],
      ['p-analytics', 'Predictive Analytics', 'graph-up'],
      ['p-cocurricular', 'Co-Curricular Activities', 'person-badge'],
      ['p-reports', 'Reports', 'file-earmark-text'],
    ]
  : RG
  ? [
      ['r-dashboard', 'Dashboard', 'house-door'],
      ['r-students', 'Students', 'people'],
      ['r-records', 'Academic Records', 'journal-text'],
      ['r-reports', 'Reports', 'file-earmark-text'],
    ]
  : [
      ['s-dashboard', 'Dashboard', 'house-door'],
      ['s-profile', 'Profile', 'person'],
      ['s-records', 'Academic Records', 'journal-text'],
      ['s-honors', 'Honors & Awards', 'trophy'],
      ['s-insights', 'Academic Insights', 'graph-up'],
      ['s-cocurricular', 'Co-Curricular Activities', 'person-badge'],
      ['s-notifications', 'Notifications', 'bell'],
      ['s-settings', 'Settings', 'gear'],
    ];
const NAV_GROUPS = A
  ? {
      dashboard: 'Overview',
      profile: 'Student records',
      honors: 'Achievement and analytics',
      reports: 'Administration',
    }
  : O
  ? { 'o-dashboard': 'Overview', 'o-students': 'Student records', 'o-honors': 'Achievement', 'o-cocurricular': 'Activities' }
  : PC
  ? {
      'p-dashboard': 'Overview',
      'p-students': 'Student records',
      'p-honors': 'Achievement and analytics',
      'p-reports': 'Reports',
    }
  : RG
  ? { 'r-dashboard': 'Overview', 'r-students': 'Student records', 'r-reports': 'Reports' }
  : { 's-dashboard': 'Overview', 's-profile': 'My records', 's-honors': 'Achievement', 's-notifications': 'Account' };
const DESC = {
  dashboard: 'Academic performance, honors screening and co-curricular activity at a glance.',
  profile: 'Add, update and search student profiles.',
  'academic-records': 'Subject grades, units and semester GWA for each academic term.',
  honors: "Preliminary screening for Latin Honors and the Dean's List.",
  analytics: 'Semester GWA trends and next-semester estimates.',
  cocurricular: 'Record and review student activities in AEI. The official evaluation is done by OSA.',
  reports: 'Printable summaries and CSV exports.',
  settings: 'Your account, user accounts and the screening criteria.',
  'p-dashboard': 'Student population, academic performance and preliminary honors screening of the seven programs. Read-only.',
  'p-students': 'Student profiles of the seven programs. Read-only.',
  'p-records': 'Subject grades, units and semester GWA of the seven programs. Read-only.',
  'p-honors': 'Preliminary Latin Honors and Dean\'s List screening of the seven programs. Read-only.',
  'p-analytics': 'Semester GWA trends and next-semester estimates of the seven programs. Read-only.',
  'p-cocurricular': 'Co-curricular activities of the seven programs, in every status. Read-only.',
  'p-reports': 'Program-specific semester reports and CSV export. Read-only.',
  'r-dashboard': 'Student population and academic performance at a glance (read-only).',
  'r-students': 'View student profiles. Read-only.',
  'r-records': 'View subject grades, units and semester GWA for each academic term. Read-only.',
  'r-reports': 'Historical semester reports and CSV export.',
  'o-dashboard': 'Honors screening and verified activities at a glance (read-only).',
  'o-students': 'View student profiles and honors screening. Read-only.',
  'o-honors': 'Preliminary Latin Honors and Dean\'s List screening results. Read-only.',
  'o-cocurricular': 'Verified co-curricular activities of students. Read-only.',
  's-dashboard': 'Your academic summary.',
  's-profile': 'Your student information.',
  's-records': 'Your subject grades and semester GWA.',
  's-honors': 'Your preliminary screening results.',
  's-insights': 'Your GWA trend and next-semester estimate.',
  's-cocurricular': 'Record your activities in AEI. The official evaluation is your certificate portfolio to OSA.',
  's-notifications': 'Updates based on your records.',
  's-settings': 'Your account and display preferences.',
};
const UKEY = A ? 'aei_user_admin' : RG ? 'aei_user_registrar' : O ? 'aei_user_osa' : PC ? 'aei_user_pc' : 'aei_user_student',
  getUser = () => {
    try {
      return JSON.parse(localStorage.getItem(UKEY) || '{}') || {};
    } catch (e) {
      return {};
    }
  };
const KEY = (A ? '' : RG ? 'r-' : O ? 'o-' : PC ? 'p-' : 's-') + D.page,
  PAGE = (NAV.find(n => n[0] == KEY) || [0, 'AEI'])[1];

// ---- Small building blocks ----
const tbl = (h, r, id = '', empty = 'No records found.') =>
  `<div class=tw><table class=t id="${id}"><thead><tr>${h.map((x, i) => `<th class=s data-i=${i} scope=col>${x}</th>`).join('')}</tr></thead><tbody>${r.map(x => '<tr>' + x.map(c => `<td>${c}</td>`).join('') + '</tr>').join('') || `<tr><td colspan=${h.length} class="text-center text-muted py-3">${empty}</td></tr>`}</tbody></table></div>`;
const optList = (pairs, all) =>
  (all != null ? `<option value="">${all}</option>` : '') +
  pairs.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('');
// Program filters: always the seven programs in scope (in the official order), plus any other code still found in the
// records (shown as "not in list") so such students can be found and corrected.
const progPairs = list =>
  PROGRAMS.map(p => [p.code, p.short]).concat(
    [...new Set(list.map(s => s.prog))].filter(c => !inScope(c)).sort().map(c => [c, progShort(c)])
  );
const yearPairs = list => [...new Set(list.map(s => s.yr))].sort().map(y => [y, yearLabel(y)]);
const fillSelect = (id, pairs, all) => {
  const e = $('#' + id);
  if (!e) return;
  const v = e.value;
  e.innerHTML = optList(pairs, all);
  e.value = pairs.some(p => String(p[0]) == v) ? v : '';
};
const kpi = (icon, label, value, sub = '') =>
  `<div class="col-6 col-lg"><div class=stat><i class="bi bi-${icon}" aria-hidden=true></i><div>${label}<b>${value}</b>${sub ? `<small>${sub}</small>` : ''}</div></div></div>`;
const statusPill = k => pill(STATUS[k][0], STATUS[k][1]),
  ePill = e => {
    const x = statusOf(e);
    return pill(x[0], x[1]);
  };
const trendText = t => (t == 'Insufficient Data' ? 'Not enough data' : t);
const TREND_PILL = { Improving: 'g', Stable: 'b', Declining: 'y', 'Insufficient Data': 'p' };
const trendPill = t => pill(trendText(t), TREND_PILL[t]);
const SUPPORT = { needs: ['May need support', 'o'], ok: ['No flags', 'g'], insufficient: ['Not enough data', 'p'] };
const vpill = v => pill(v, VERIFY[v] || 'b');
// ---- Student identifiers and statuses (one wording everywhere) ----
// Student Number = the official PLMun student number (shown to people, also the sign-in username).
// Student ID (system) = the internal database number that links a student's records.
const ID_LABEL = 'Student ID (system)',
  ID_HELP = "Internal database number that links this student's records. It is not the PLMun student number.";
// Academic standing: evaluated from the records (standingOf in data.js); a standing recorded by the admin is shown under it.
const standingCell = s => {
  const x = standingOf(s);
  return `<span title="${esc(x.note)}">${pill(x.label, x.color)}</span>${x.recorded ? `<br><small class=text-muted>Recorded: ${esc(x.recorded)}</small>` : ''}`;
};
const acadCell = s => (s.acad ? esc(s.acad) : '<span class=text-muted>Not recorded</span>');
const acctPill = s => pill(esc(s.status), s.status == 'Active' ? 'g' : 'o');
// Co-curricular: the documented PLMun process (as provided by the group from OSA) versus what AEI does.
// AEI keeps a prototype record for preliminary screening only. It does not compute or finalize points.
const CO_OFFICIAL_PROCESS =
  '<b>Official PLMun process:</b> students keep the certificates they receive from projects and seminars and submit a certificate portfolio to the Office of Student Affairs (OSA) once a year, during the final examinations of the 2nd semester. OSA records and finalizes the points, and the Director may recommend students for recognition.';
const CO_AEI_RECORD =
  '<b>In AEI:</b> activities are recorded here for preliminary screening only. The statuses Submitted, Verified and Rejected belong to AEI, not to the official OSA evaluation. AEI does not compute or finalize points.';
const modal = (t, h, size = 'lg') => {
  $('#mt').textContent = t;
  $('#mb').innerHTML = h;
  $('#m .modal-dialog').className = 'modal-dialog modal-dialog-scrollable modal-' + size;
  bootstrap.Modal.getOrCreateInstance($('#m')).show();
};
const dl = (name, txt) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + txt], { type: 'text/csv;charset=utf-8' }));
  a.download = name;
  a.click();
};
// Requirements in two groups: evaluated automatically from the records, and verified manually by an office.
const checklist = e => {
  const rows = list =>
    list.map(c => [esc(c.name), pill(CHK[c.status][0], CHK[c.status][1]), `<small class=text-muted>${esc(c.note || '')}</small>`]);
  const auto = e.checks.filter(c => c.basis != 'manual'),
    man = e.checks.filter(c => c.basis == 'manual');
  return (
    (auto.length ? `<p class="small fw-semibold mt-2 mb-1">Evaluated automatically from the records</p><div class=chk>${tbl(['Requirement', 'Result', 'Note'], rows(auto))}</div>` : '') +
    (man.length ? `<p class="small fw-semibold mt-3 mb-1">Requires manual verification</p><div class=chk>${tbl(['Requirement', 'Result', 'Note'], rows(man))}</div><p class="small text-muted mb-0">These cannot be shown by the grade records and are verified by the responsible office.</p>` : '')
  );
};
const reasonIcon = {
  ok: '<i class="bi bi-check-circle ico-ok"></i>',
  fail: '<i class="bi bi-x-circle ico-fail"></i>',
  warn: '<i class="bi bi-exclamation-circle ico-warn"></i>',
  info: '<i class="bi bi-info-circle ico-info"></i>',
};
const reasons = e =>
  e.reasons.length
    ? `<ul class="list-unstyled small mt-2 mb-0 reasons">${e.reasons.map(r => `<li>${reasonIcon[r.t]} ${esc(r.m)}</li>`).join('')}</ul>`
    : '';
const termBadge = lt =>
  `<div class=tb-term><small>Latest graded term</small><b>${esc(lt.sem || lt.name)}</b><small>${lt.ay ? 'AY ' + esc(lt.ay.replace('-', '–')) : ''}</small></div>`;
const empty = (icon, text, btn = '') =>
  `<div class="text-center text-muted py-5"><i class="bi bi-${icon} fs-1" aria-hidden=true></i><p class="mb-2 mt-2">${text}</p>${btn}</div>`;
// ---- Pagination: one design and one behaviour for every paginated list ----
// Usage: const pg = pagerState();  rows = pageRows(list, pg);  box.innerHTML = pagerHtml(pg, list.length, 'students');
//        bindPager(box, pg, redraw);  and set pg.page = 1 whenever the search or a filter changes.
const PAGE_SIZES = [10, 25, 50, 100],
  PAGE_DEFAULT = 50;
const pagerState = () => ({ page: 1, size: PAGE_DEFAULT });
// Rows of the current page. The page number is kept between 1 and the last page.
const pageRows = (list, st) => {
  const last = Math.max(1, Math.ceil(list.length / st.size));
  st.page = Math.min(Math.max(1, st.page), last);
  return list.slice((st.page - 1) * st.size, st.page * st.size);
};
// Page numbers to show: first, last, current and its neighbours; '…' where numbers are skipped.
const pageList = (page, last) => {
  const keep = new Set([1, last, page - 1, page, page + 1].filter(p => p >= 1 && p <= last));
  if (page <= 3) [2, 3, 4].forEach(p => p <= last && keep.add(p));
  if (page >= last - 2) [last - 1, last - 2, last - 3].forEach(p => p >= 1 && keep.add(p));
  const nums = [...keep].sort((a, b) => a - b),
    out = [];
  nums.forEach((p, k) => {
    if (k && p - nums[k - 1] > 1) out.push('…');
    out.push(p);
  });
  return out;
};
const fmtInt = n => Number(n).toLocaleString('en-US');
function pagerHtml(st, total, noun = 'records') {
  if (!total) return '';
  const last = Math.max(1, Math.ceil(total / st.size)),
    from = (st.page - 1) * st.size + 1,
    to = Math.min(st.page * st.size, total);
  const btn = (p, label, aria, dis, cur) =>
    `<button type=button class="pg-btn${cur ? ' on' : ''}" data-pg=${p} ${dis ? 'disabled' : ''} ${cur ? 'aria-current=page' : ''} aria-label="${aria}">${label}</button>`;
  return `<nav class=pager aria-label="${esc(noun)} pages"><div class=pager-info><span class=pager-count>${fmtInt(from)}–${fmtInt(to)} of ${fmtInt(total)}</span><label class=pager-size>Rows per page <select class="form-select form-select-sm" aria-label="Rows per page">${PAGE_SIZES.map(n => `<option ${n == st.size ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div><div class=pager-pages>${btn(st.page - 1, '‹<span class=pg-word> Previous</span>', 'Previous page', st.page <= 1)}${pageList(st.page, last)
    .map(p => (p == '…' ? '<span class=pg-gap aria-hidden=true>…</span>' : btn(p, fmtInt(p), 'Page ' + p, false, p == st.page)))
    .join('')}${btn(st.page + 1, '<span class=pg-word>Next </span>›', 'Next page', st.page >= last)}</div></nav>`;
}
function bindPager(box, st, redraw) {
  if (!box) return;
  box.querySelectorAll('[data-pg]').forEach(
    b =>
      (b.onclick = () => {
        st.page = +b.dataset.pg;
        redraw();
      })
  );
  const sel = box.querySelector('.pager-size select');
  if (sel)
    sel.onchange = () => {
      st.size = +sel.value;
      st.page = 1;   // a new page size starts again at the first page
      redraw();
    };
}

// Terms shown in a student's history: from the first term with records to the latest graded term.
const historyTerms = sid => {
  const f = firstTermOf(sid);
  if (!f) return [];
  const i0 = ALL_TERMS.findIndex(t => t.id == f.id),
    lastLoaded = ALL_TERMS.findIndex(t => t.id == (TERMS[TERMS.length - 1] || {}).id),
    lastOwn = ALL_TERMS.reduce((m, t, k) => (R.some(r => r.sid == sid && r.tid == t.id) ? k : m), -1);
  return ALL_TERMS.slice(i0, Math.max(lastLoaded, lastOwn) + 1);
};
const typePill = r => (isNstp(r) ? ' ' + pill('NSTP · not in GWA', 'o') : '');

// ---- Academic Records (Admin and Student): student information, semester history, one semester's grades ----
const recordInfo = s =>
  `<dl class="kv rec-info">${[
    ['Student', `<b>${esc(s.name)}</b>`],
    ['Student number', esc(s.num || '—')],
    [ID_LABEL, s.id],
    ['Program', esc(progName(s.prog))],
    ['Year level and section', `${yearLabel(s.yr)}, Section ${esc(s.sec)}`],
    ['Academic standing', standingCell(s)],
    ['Academic status', acadCell(s)],
  ]
    .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`)
    .join('')}</dl>`;
// Every term from the student's first record to the latest graded term, oldest first.
function historyTable(sid, sel, locked) {
  const hist = historyTerms(sid);
  if (!hist.length) return '<p class="small text-muted mt-2 mb-0">No grades recorded yet.</p>';
  return tbl(
    ['Academic year', 'Semester', 'Subjects', 'Units', 'GWA', 'Action'],
    hist.map(t => {
      const a = countedOf(sid, t.id),
        n = nstpOf(sid).filter(r => r.tid == t.id).length,
        on = t.id == sel;
      return [
        esc(t.ay ? t.ay.replace('-', '–') : t.name),
        esc(t.sem || '—'),
        a.length + (n ? ` <small class=text-muted>+${n} NSTP</small>` : ''),
        a.reduce((m, x) => m + x.units, 0),
        fx(calcGWA(a)),
        `<button type=button class="btn btn-sm ${on ? 'btn-p' : 'btn-o'} vg" data-t=${t.id} aria-pressed=${on} ${locked ? 'disabled' : ''}><i class="bi bi-${on ? 'eye-fill' : 'eye'}"></i> ${on ? 'Viewing' : 'View grades'}</button>`,
      ];
    }),
    'hist'
  );
}
// Makes the View grades buttons open that term on the same page (no page change).
function bindHistory(pick) {
  $$('#hist .vg').forEach(b => {
    if (b.getAttribute('aria-pressed') == 'true') b.closest('tr').classList.add('term-row', 'active');
    b.onclick = () => {
      pick(b.dataset.t);
      const g = $('#grades');
      if (g) g.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
  });
}
// Semester GWA, Major GWA, Minor GWA and units for one term's records.
function termStats(rs, extra = '') {
  const rc = rs.filter(counted),
    box = (label, v) => `<div class="col-6 col-md"><div class=stat>${label}<b>${v}</b></div></div>`;
  return `<div class="row g-2 my-2">${
    box('Semester GWA', fx(calcGWA(rc))) +
    box('Major GWA', fx(classGWA(rc, 'Major'))) +
    box('Minor GWA', fx(classGWA(rc, 'Minor'))) +
    box('Units counted', rc.reduce((t, x) => t + x.units, 0)) +
    extra
  }</div>`;
}
// One term's subjects (read-only). The subject code carries the Major / Minor colour (clsCode).
const gradeTable = (rs, testLabel = 'Test record · not counted') =>
  tbl(
    ['Code', 'Description', 'Units', 'Final grade', 'Remarks'],
    rs.map(x => [
      clsCode(x),
      esc(x.title) + typePill(x) + (x.test ? ' ' + pill(testLabel, 'y') : ''),
      x.units,
      f2(x.grade),
      pill(x.remarks, x.remarks == 'Passed' ? 'g' : 'r'),
    ])
  );
const CLS_NOTE =
  'Minor subjects include General Education (GENED) and other non-major subjects. The Major / Minor split follows a temporary rule: GENED, GEL 1000/2000/3000 (and the GEL 1000 elective choices GEL 1001–1004), PFIT, Rizal and NSTP subjects, plus the subjects typed Minor in the 2022 curriculum summary (PROFED01–12, CHEMI11, ZOOLO11, HUMPA11, PHYSI11, COMSH01–05), are Minor subjects; all other subjects are Major. Registrar confirmation of this list is pending.';

// "All semesters" view (Academic Records, Admin and Student): read-only, one section per recorded term, oldest first.
const ALL_SEM = 'all';
const semTitle = t => (t.ay && t.sem ? `${t.sem} — AY ${t.ay.replace('-', '–')}` : t.name);
function allSemesters(sid, testLabel) {
  const terms = ALL_TERMS.filter(t => R.some(r => r.sid == sid && r.tid == t.id));
  if (!terms.length) return empty('journal', 'No subjects recorded for this student yet.');
  const all = R.filter(r => r.sid == sid && ALL_TERMS.some(t => t.id == r.tid)),
    rc = academicOf(sid),   // counted records of all semesters (no NSTP, no test records): the cumulative GWA basis
    fg = rc.filter(x => x.grade >= STANDING_RULE.failGrade - 1e-9).length,
    box = (label, v, sub = '') =>
      `<div class="col-6 col-md-4"><div class=stat>${label}<b>${v}</b>${sub ? `<small>${sub}</small>` : ''}</div></div>`;
  const summary = `<div class="row g-2 my-2">${
    box('Cumulative GWA', fx(calcGWA(rc)), 'All recorded semesters') +
    box('Major GWA', fx(classGWA(rc, 'Major')), 'All semesters') +
    box('Minor GWA', fx(classGWA(rc, 'Minor')), 'All semesters') +
    box('Subjects recorded', all.length, `${terms.length} semester${terms.length == 1 ? '' : 's'}`) +
    box('Units counted', rc.reduce((t, x) => t + x.units, 0), `${all.reduce((t, x) => t + +x.units, 0)} units recorded`) +
    box('Grades of 5.00', fg)
  }</div>`;
  const sections = terms
    .map(t => {
      const rs = recOf(sid, t.id),
        c = rs.filter(counted);
      return `<section class=sem-block aria-label="${esc(semTitle(t))}"><div class=sem-head><h6>${esc(semTitle(t))}</h6><small>Semester GWA <b>${fx(calcGWA(c))}</b> · ${rs.length} subject${rs.length == 1 ? '' : 's'} · ${c.reduce((m, x) => m + x.units, 0)} units counted</small></div>${gradeTable(rs, testLabel)}</section>`;
    })
    .join('');
  return `${summary}<p class="small text-muted mb-2">Cumulative GWA = total of (units × grade) ÷ total units over all recorded semesters, rounded to two decimals. This is the same calculation the Latin Honors screening uses. NSTP and test records are not counted, and every recorded grade is included (repeated subjects are counted each time they are recorded). The system records only grades on the handbook scale (1.00–3.00 and 5.00).</p>${clsLegend()}${sections}`;
}

// ---- Charts: one palette and one style for the whole system ----
const PAL = {
  navy: '#1F3157',
  steel: '#7189AD',
  gold: '#B39661',
  stone: '#B9B2A5',
  wine: '#9A4A42',
  green: '#2F6B4F',
  ink: '#14213D',
  muted: '#6C6A64',
  grid: '#ECE8E0',
};
// Subject classification colours, used the same way in Academic Records and Predictive Analytics.
//   line/dot = chart lines and the small dot beside a subject code; text = subject code text (readable on white)
const CLS_COLOR = {
  Major: { line: '#2F5A96', text: '#2F5A96' }, // AEI blue
  Minor: { line: '#A0834A', text: '#866728' }, // muted gold
};
// Prints the value at the end of each bar (and above line points when asked), so charts can be read without hovering.
const valueLabels = {
  id: 'aeiValues',
  afterDatasetsDraw(c) {
    const o = c.options.plugins.aeiValues || {},
      type = c.config.type;
    if (o.off || (type == 'line' && !o.line)) return;
    const ctx = c.ctx;
    ctx.save();
    ctx.font = '600 11px "Public Sans",Arial,sans-serif';
    ctx.fillStyle = PAL.ink;
    c.data.datasets.forEach((d, i) => {
      const m = c.getDatasetMeta(i);
      if (m.hidden || d.noLabels) return;
      m.data.forEach((el, j) => {
        const v = d.data[j];
        if (v == null || (type == 'bar' && v === 0 && o.hideZero)) return;
        const horiz = c.options.indexAxis === 'y',
          txt = type == 'line' || o.decimals ? Number(v).toFixed(2) : String(v);
        ctx.textAlign = horiz ? 'left' : 'center';
        ctx.textBaseline = horiz ? 'middle' : 'bottom';
        // keep line-chart labels inside the plot area (a label on the first or last point never covers the axis)
        const w = ctx.measureText(txt).width / 2 + 2,
          a = c.chartArea,
          x = horiz ? el.x + 6 : Math.min(Math.max(el.x, a.left + w), a.right - w);
        ctx.fillText(txt, x, horiz ? el.y : el.y - 6);
      });
    });
    ctx.restore();
  },
};
function setupCharts() {
  if (!window.Chart || Chart.__aei || !Chart.defaults || !Chart.register) {
    if (window.Chart) Chart.__aei = 1;
    return;
  }
  const d = Chart.defaults;
  d.font.family = '"Public Sans",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif';
  d.font.size = 12;
  d.color = PAL.muted;
  d.borderColor = PAL.grid;
  d.plugins.legend.labels.boxWidth = 10;
  d.plugins.legend.labels.boxHeight = 10;
  d.plugins.legend.labels.usePointStyle = true;
  d.plugins.tooltip.backgroundColor = PAL.ink;
  d.plugins.tooltip.padding = 10;
  d.plugins.tooltip.cornerRadius = 4;
  d.elements.bar.borderRadius = 3;
  d.elements.line.borderWidth = 2.5;
  d.elements.point.radius = 3.5;
  d.elements.point.hoverRadius = 5;
  d.animation.duration = 400;
  Chart.register(valueLabels);
  Chart.__aei = 1;
}
const charts = [];
function chart(id, cfg) {
  const e = document.getElementById(id);
  if (!e || !window.Chart) return;
  // If an empty-state message was shown here before, hide it and show the canvas again.
  e.hidden = false;
  const msg = e.parentElement.querySelector('.chart-empty');
  if (msg) msg.hidden = true;
  setupCharts();
  cfg.options = Object.assign({ responsive: true, maintainAspectRatio: false }, cfg.options || {});
  charts.push(new Chart(e, cfg));
}
const clearCharts = () => charts.splice(0).forEach(c => c.destroy());
const chartPanel = (id, title, sub, h = 250) =>
  `<div class=panel><div class=chart-head><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</div><div class=chart-box style="height:${h}px"><canvas id=${id} role=img aria-label="${esc(title)}"></canvas></div></div>`;
// Empty state. The canvas is only HIDDEN (never removed), so the next chart() call on the same id can draw again
// when a later filter selection has data. (Removing the canvas made charts disappear for good after one empty result.)
const noData = (id, msg) => {
  const c = document.getElementById(id);
  if (!c) return;
  charts.splice(0).forEach(x => (x.canvas === c ? x.destroy() : charts.push(x)));   // drop an old chart on this canvas
  c.hidden = true;
  let m = c.parentElement.querySelector('.chart-empty');
  if (!m) {
    m = document.createElement('div');
    m.className = 'chart-empty';
    c.parentElement.appendChild(m);
  }
  m.innerHTML = `<i class="bi bi-bar-chart" aria-hidden=true></i>${esc(msg)}`;
  m.hidden = false;
};
const gwaScale = vals => {
  const v = vals.filter(x => x != null),
    mx = v.length ? Math.max(...v) : 3;
  return {
    min: 1,
    max: Math.min(5, Math.max(2.5, Math.ceil((mx + 0.15) * 4) / 4)),
    title: { display: true, text: 'GWA (lower is better)' },
    ticks: { stepSize: 0.25, callback: x => Number(x).toFixed(2) },
    grid: { color: PAL.grid },
  };
};
// Splits a long category name into lines of about `max` characters (whole words), so axis labels are never cut off.
function wrapLabel(text, max) {
  const words = String(text).split(/\s+/),
    lines = [];
  for (const w of words) {
    const last = lines[lines.length - 1];
    if (last != null && (last + ' ' + w).length <= max) lines[lines.length - 1] = last + ' ' + w;
    else lines.push(w);
  }
  return lines.length > 1 ? lines : String(text);
}
// Horizontal bars. Long labels wrap onto 2-3 lines (narrower on small screens); the full name stays in the tooltip.
// With many categories the chart grows taller instead of squeezing the bars and labels together.
const hbar = (id, labels, data, colors) => {
  const box = (document.getElementById(id) || {}).parentElement;
  if (box && box.classList.contains('chart-box')) {
    box.dataset.h = box.dataset.h || parseInt(box.style.height, 10) || 230;
    box.style.height = Math.max(+box.dataset.h, labels.length * 28 + 40) + 'px';   // 28 px per category (room for 2 lines)
  }
  return chart(id, {
    type: 'bar',
    data: { labels, datasets: [{ data, backgroundColor: colors || PAL.navy, maxBarThickness: 18 }] },
    options: {
      indexAxis: 'y',
      layout: { padding: { right: 30 } },
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { title: items => (items.length ? String(labels[items[0].dataIndex]) : '') } },
      },
      scales: {
        x: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: PAL.grid } },
        y: {
          grid: { display: false },
          ticks: {
            color: PAL.ink,
            autoSkip: false,
            font: c => ({ size: c.chart.width < 360 ? 10 : 11, lineHeight: 1.15 }),
            callback(v) {
              return wrapLabel(this.getLabelForValue(v), this.chart.width < 360 ? 12 : 16);
            },
          },
          afterFit: a => (a.width = Math.min(a.width, Math.max(84, a.chart.width * 0.45))),
        },
      },
    },
  });
};
const vbar = (id, labels, data, colors) =>
  chart(id, {
    type: 'bar',
    data: { labels, datasets: [{ data, backgroundColor: colors || PAL.navy, maxBarThickness: 48 }] },
    options: {
      layout: { padding: { top: 20 } },
      plugins: { legend: { display: false } },
      scales: {
        y: { beginAtZero: true, ticks: { precision: 0 }, grid: { color: PAL.grid } },
        x: { grid: { display: false }, ticks: { color: PAL.ink } },
      },
    },
  });
// Legend click: show/hide a line; a dataset with linkTo (the dashed estimate) follows the line it belongs to.
const legendToggle = (e, item, legend) => {
  const c = legend.chart,
    i = item.datasetIndex,
    show = !c.isDatasetVisible(i);
  c.setDatasetVisibility(i, show);
  c.data.datasets.forEach((d, j) => d.linkTo === i && c.setDatasetVisibility(j, show));
  c.update();
};
const gwaLine = (id, labels, datasets, opts = {}) =>
  chart(id, {
    type: 'line',
    data: { labels, datasets },
    options: {
      layout: { padding: { top: 16, right: 12 } },
      plugins: {
        legend: {
          display: datasets.length > 1,
          position: 'bottom',
          onClick: legendToggle,
          labels: { filter: item => datasets[item.datasetIndex].linkTo == null },   // the estimate has no own legend item
        },
        aeiValues: { line: !!opts.values },
        tooltip: Object.assign(
          {
            callbacks: {
              title: items => (items.length && opts.titles ? opts.titles[items[0].dataIndex] : items.length ? items[0].label : ''),
              label: c => `${c.dataset.label}: ${c.parsed.y == null ? 'no data' : c.parsed.y.toFixed(2)}`,
              // group graph: how many students the averages of this semester are based on
              footer: items => (opts.counts && items.length ? `Average of ${opts.counts[items[0].dataIndex]} student${opts.counts[items[0].dataIndex] == 1 ? '' : 's'} with grades` : ''),
              // index mode skips empty points, so name the series without a value for this term
              afterBody: items => {
                if (!opts.byTerm || !items.length) return '';
                const c = items[0].chart,
                  k = items[0].dataIndex,
                  main = c.data.datasets.map((d, j) => [d, j]).filter(([d]) => d.linkTo == null);
                if (main.every(([d]) => d.data[k] == null)) return '';   // the estimate-only slot
                return main
                  .filter(([d, j]) => d.data[k] == null && c.isDatasetVisible(j))
                  .map(([d]) => `${d.label}: no data`);
              },
            },
            // the estimate is shown only on its own (next-semester) point, not repeated on the latest real point
            filter: item => {
              const d = item.dataset;
              return d.linkTo == null || item.chart.data.datasets[d.linkTo].data[item.dataIndex] == null;
            },
          },
          opts.byTerm ? { mode: 'index', intersect: false } : {}
        ),
      },
      scales: { y: gwaScale(datasets.flatMap(d => d.data)), x: termAxis() },
    },
  });
// Semester axis: EVERY semester gets its label (Chart.js would otherwise silently skip labels on narrow screens),
// written on two lines ("2nd Sem" / "2025–26") so nothing is cut off or overlaps; shorter on very narrow charts.
function termTickLabel(label, slot) {
  const m = /^(.*?) (\d{4}–\d{2})( \(estimate\))?$/.exec(String(label));
  if (!m) {
    if (String(label).length <= 14 || slot >= 90) return label;
    const w = String(label).split(' ');   // e.g. "Next semester (estimate)"
    return slot < 52 ? w.map(x => ({ semester: 'sem.', '(estimate)': 'est.' })[x] || x) : w;
  }
  const sem = slot < 52 ? m[1].replace(/ Sem(ester)?$/, '') : m[1];   // "1st Sem" -> "1st" when space is tight
  const ay = slot < 46 ? m[2].slice(2) : m[2];   // phones: "2023–24" -> "23–24" so neighbouring labels do not overlap
  return m[3] ? [sem, ay, slot < 52 ? 'est.' : '(estimate)'] : [sem, ay];
}
const termAxis = () => ({
  grid: { display: false },
  ticks: {
    autoSkip: false,
    maxRotation: 0,
    minRotation: 0,
    color: PAL.ink,
    font: c => ({ size: c.chart.width < 480 ? 10 : 11 }),
    callback(v) {
      const n = this.chart.data.labels.length || 1;
      return termTickLabel(this.getLabelForValue(v), this.chart.chartArea ? this.chart.chartArea.width / n : this.chart.width / n);
    },
  },
});

// ---- Major / Minor subjects (classification rule: classifySubject in data.js) ----
// Subject code with a small coloured dot: blue = Major, muted gold = Minor (no separate column).
const clsName = k => (k == 'Minor' ? 'Minor subject' : 'Major subject');
const clsDot = r => {
  const k = classifySubject(r);
  return `<span class="cls-dot dot-${k.toLowerCase()}" title="${clsName(k)}" aria-hidden=true></span>`;
};
const clsCode = r => {
  const k = classifySubject(r);
  return `<span class="code-cls code-${k.toLowerCase()}" title="${clsName(k)}">${clsDot(r)}${esc(r.code)}<span class=visually-hidden> (${clsName(k)})</span></span>`;
};
const clsLegend = () =>
  `<div class=cls-legend><span><span class="cls-dot dot-major" aria-hidden=true></span>Major subject</span><span><span class="cls-dot dot-minor" aria-hidden=true></span>Minor subject</span><small>Minor subjects include General Education. Temporary rule until PLMun confirms the official subject lists.</small></div>`;
// Three GWA lines for one student: Overall, Major, Minor (+ the dashed Overall estimate).
// A term with no Major (or Minor) subjects is left as a gap; nothing is filled in.
function trioDatasets(cd) {
  const line = (label, data, color, extra = {}) =>
    Object.assign({ label, data, borderColor: color, backgroundColor: color, tension: 0, spanGaps: false }, extra);
  const ds = [
    line('Overall GWA', cd.actual, PAL.ink, { borderWidth: 3 }),
    line('Major GWA', cd.major, CLS_COLOR.Major.line, { pointStyle: 'rectRot', noLabels: true }),
    line('Minor GWA', cd.minor, CLS_COLOR.Minor.line, { pointStyle: 'triangle', borderDash: [3, 3], noLabels: true }),
  ];
  // dashed continuation of the Overall line to the next-semester estimate (shown/hidden together with Overall)
  if (cd.estimate)
    ds.push(
      line('Estimated next GWA', cd.estimate, PAL.ink, { borderDash: [6, 5], spanGaps: true, noLabels: true, linkTo: 0 })
    );
  return ds;
}
// Draws the three-line chart into canvas `id`; returns false (and shows a message) when there are no grades.
function trioChart(id, a) {
  const cd = trendChartData(a);
  if (!cd.actual.some(x => x != null)) {
    noData(id, 'No grades recorded yet.');
    return false;
  }
  gwaLine(id, cd.labels, trioDatasets(cd), { values: true, byTerm: true, titles: cd.titles });
  return true;
}
// The exact values behind the chart, as a small table (also readable without a mouse).
function trioValues(a) {
  const rows = a.series.filter(x => x.gwa != null || x.majorGwa != null || x.minorGwa != null);
  return rows.length
    ? `<details class=mt-2><summary class=small>Show the values</summary>${tbl(
        ['Semester', 'Overall GWA', 'Major GWA', 'Minor GWA'],
        rows.map(x => [esc(x.name), fx(x.gwa), fx(x.majorGwa), fx(x.minorGwa)])
      )}</details>`
    : '';
}
// Summary cards above the chart: latest Overall / Major / Minor GWA and the overall trend.
function trioCards(a) {
  // Each card shows the LATEST semester's value (the term is named under it); the cumulative GWA of all
  // semesters is in Academic Records > All semesters.
  const card = (icon, label, x, trend, what) =>
    kpi(
      icon,
      label,
      x ? fx(x.gwa) : '—',
      x ? `${what} · ${esc(x.name)}<br>Trend: ${trendText(trend)}` : 'No subjects of this kind yet'
    );
  return (
    card('mortarboard', 'Latest semester GWA', a.latest, a.trend, 'All subjects') +
    card('journal-bookmark', '<span class="cls-dot dot-major" aria-hidden=true></span>Latest Major GWA', a.major.latest, a.major.trend, 'Major subjects') +
    card('journal', '<span class="cls-dot dot-minor" aria-hidden=true></span>Latest Minor GWA', a.minor.latest, a.minor.trend, 'Minor subjects') +
    kpi(
      a.trend == 'Declining' ? 'graph-up-arrow' : 'graph-down-arrow',
      'Overall trend',
      trendText(a.trend),
      `Major: ${trendText(a.major.trend)} · Minor: ${trendText(a.minor.trend)}`
    )
  );
}

// Recommended Academic Focus (academicFocus in data.js): a short label for the table and a box with the full sentence.
const FOCUS_PILL = { insufficient: 'p', both: 'o', major: 'o', minor: 'o', improving: 'g', stable: 'g', overall: 'b' };
const focusPill = f =>
  `<span class=focus title="${esc(f.text)}">${f.key == 'major' || f.key == 'both' ? '<span class="cls-dot dot-major" aria-hidden=true></span>' : ''}${f.key == 'minor' || f.key == 'both' ? '<span class="cls-dot dot-minor" aria-hidden=true></span>' : ''}${pill(esc(f.focus), FOCUS_PILL[f.key])}</span>`;
function focusBox(a) {
  const f = academicFocus(a);
  return `<div class="focus-box focus-${f.key}"><div><small>Recommended academic focus</small>${focusPill(f)}</div><p class=mb-0>${esc(f.text)}</p><small class=text-muted>Based on the Major trend (${trendText(a.major.trend)}) and the Minor trend (${trendText(a.minor.trend)}). A suggestion for monitoring, not a diagnosis.</small></div>`;
}

// ---- Student notifications: generated from the signed-in student's own records ----
const studentNotes = () => {
  if (A || !ME) return [];
  const o = [],
    lt = latestTermOf(ME.id),
    a = analyzeStudent(ME),
    mine = actsOf(ME.id);
  const sd = standingOf(ME);
  if (sd.key == 'review')
    o.push(`Two or more grades of 5.00 are recorded for ${esc(sd.term)}. Please talk to your adviser or the Dean's Office about academic support.`);
  if (lt) o.push(`Your semester GWA for ${esc(lt.name)} is <b>${fx(calcGWA(countedOf(ME.id, lt.id)))}</b>.`);
  else o.push('No graded subjects are recorded for you yet.');
  if (a.trend != 'Insufficient Data')
    o.push(`Your GWA trend over ${a.terms} graded semesters: <b>${esc(a.trend)}</b>${a.trend == 'Improving' ? ' (GWA falling)' : a.trend == 'Declining' ? ' (GWA rising)' : ''}.`);
  else if (lt) o.push(`Your GWA trend will appear after ${ANALYTICS.minTerms} graded semesters.`);
  if (lt && ME.yr >= 2) {
    const d = evaluateDeansList(ME, lt.id);
    if (d.key != 'scope') o.push(`Dean's List (preliminary), ${esc(lt.name)}: <b>${statusOf(d)[0]}</b>.`);
  }
  if (ME.yr == HONORS_RULES.screenYear) {
    const e = evaluateHonors(ME);
    o.push(`Latin Honors screening: <b>${STATUS[e.key][0]}</b>${e.category ? ' · ' + esc(e.category) : ''}.`);
  }
  mine
    .filter(x => x.ver != 'Submitted')
    .sort((x, y) => String(y.reviewedAt).localeCompare(String(x.reviewedAt)))
    .slice(0, 5)
    .forEach(x =>
      o.push(
        `Your activity “${esc(actTitle(x))}” was <b>${x.ver.toLowerCase()}</b>.${x.remarks ? ' Remarks: ' + esc(x.remarks) : ''}`
      )
    );
  const sub = mine.filter(x => x.ver == 'Submitted').length;
  if (sub) o.push(`${sub} of your ${pl(sub, 'activity is', 'activities are')} waiting for verification.`);
  return o;
};

// =====================================================================================
// Pages
// =====================================================================================
// ---- Office of Student Affairs (OSA) portal: READ-ONLY ----
// The OSA pages only read the datasets the server sent (S, R, TERMS, verified activities) and show summaries.
// They contain no form, no Save/Edit/Archive/Delete button and never call a write endpoint. The server refuses
// every write for OSA (api/accounts.php, api/students.php, api/records.php, api/activities.php).
const OSA_ACTIVE = () => S.filter(s => !s.archived);
// OSA receives NO raw subject grades. The server computed the honors screening and academic summaries of every
// student (includes/osa_screening.php, same rules as js/data.js) and sent only those results in M1.osa.screen.
// The OSA pages read these results; they never run the screening rules on subject records.
const OSA_SCREEN = (M1.osa && M1.osa.screen) || {};
const osaOf = s => OSA_SCREEN[s.id] || null;
// Honors screening of one student: Latin Honors (all recorded terms) and Dean's List (latest semester with grades).
const osaHonors = s => {
  const o = osaOf(s);
  return { lat: o ? o.lat : { key: 'review', summary: '', checks: [] }, dean: o ? o.dean : null, term: o ? o.latestTerm : null };
};
// Latest semester GWA (null when there are no grades yet), academic standing and GWA history from the server summaries.
const osaGwa = s => (osaOf(s) ? osaOf(s).gwa : null);
const osaStanding = s =>
  (osaOf(s) && osaOf(s).standing) || { key: 'insufficient', label: STANDING_EVAL.insufficient[0], color: STANDING_EVAL.insufficient[1], note: '', recorded: null, term: null };
const osaHistory = s => (osaOf(s) ? osaOf(s).history : []);
// Preliminary Latin Honors candidate and Dean's List candidate are counted SEPARATELY (never combined).
const osaLatinCandidate = h => h.lat.key == 'candidate';
const osaDeansCandidate = h => !!h.dean && h.dean.key == 'candidate';
// Verified co-curricular activities of one student (the server sends only verified activities to OSA).
const osaVerified = sid => ACTS.filter(a => a.sid == sid && a.ver == 'Verified');
const osaPill = st => pill(st[0], st[1]);
// Standing cell for the OSA student table (same look as standingCell(), but from the server summary).
const osaStandingCell = s => {
  const x = osaStanding(s);
  return `<span title="${esc(x.note)}">${pill(x.label, x.color)}</span>${x.recorded ? `<br><small class=text-muted>Recorded: ${esc(x.recorded)}</small>` : ''}`;
};

const P = {
  // ---------------------------------------------------------------- Admin: Dashboard
  dashboard() {
    const lt = TERMS[TERMS.length - 1];
    return {
      h: `<section class=term-band aria-label="Selection"><div><h2>Overview</h2><p>Filter the figures by program and year level.</p></div>
<div class=tb-filters><label class=visually-hidden for=fd>Program</label><select id=fd class=form-select></select><label class=visually-hidden for=fy>Year level</label><select id=fy class=form-select></select><button id=clr class="btn btn-o btn-sm">Clear filters</button><span class="small text-muted" id=sc></span></div>
${lt && R.some(counted) ? termBadge(lt) : ''}</section>
<div id=kp class="row kpi-ledger"></div>
<div class="row g-3 dash-row"><div class=col-lg-5><div class=panel><b>Needs attention</b><div id=act class=mt-2></div></div></div><div class=col-lg-7 id=w1></div></div>
<div class=panel><b>Program summary</b><div id=pt class=mt-2></div></div>
<div class="row g-3 dash-row"><div class=col-lg-4 id=w2></div><div class=col-lg-4 id=w3></div><div class=col-lg-4 id=w4></div></div>
<p class="small text-muted mb-0">A lower GWA means better performance. Honors figures are preliminary screening results, not official decisions.</p>`,
      i() {
        $('#w1').innerHTML = chartPanel('c1', 'Average GWA per semester', 'Overall, Major and Minor GWA · lower is better', 230);
        $('#w2').innerHTML = chartPanel('c2', 'Performance trends', 'Number of students by GWA trend', 260);
        $('#w3').innerHTML = chartPanel('c3', 'Latin Honors screening', 'Graduating students · preliminary', 260);
        $('#w4').innerHTML = chartPanel('c4', 'Verified activities', 'Co-curricular activities by category', 260);
        const draw = () => {
          fillSelect('fd', progPairs(S), 'All programs');
          fillSelect('fy', yearPairs(S), 'All year levels');
          const fd = $('#fd').value,
            fy = $('#fy').value,
            list = S.filter(s => (!fd || s.prog == fd) && (!fy || s.yr == fy)),
            st = executiveStats(list),
            h = st.honors,
            t = st.trends,
            c = st.co;
          clearCharts();
          $('#sc').textContent = `Showing ${st.n} of ${S.length} students`;
          $('#kp').innerHTML =
            kpi('people', 'Students', st.n, `${st.active} with an active account`) +
            kpi(
              'journal-text',
              'Average latest GWA',
              fx(st.avgGwa),
              `Major ${fx(st.avgMajor)} · Minor ${fx(st.avgMinor)}`
            ) +
            kpi(
              'award',
              'Latin Honors candidates',
              h.candidate,
              h.scope ? `Preliminary · of ${h.scope} graduating ${pl(h.scope, 'student', 'students')}` : 'No graduating students'
            ) +
            kpi('hourglass-split', 'Activities to verify', c.submitted, `${c.verified} already verified`);
          const ai = actionItems(st);
          $('#act').innerHTML = ai.length
            ? ai
                .map(
                  x =>
                    `<div class="attn"><span><b>${x.n}</b> ${x.text}</span><a class="btn btn-sm btn-o" href="${x.href}">${x.go}</a></div>`
                )
                .join('')
            : '<p class="small text-muted mb-0">Nothing needs attention right now.</p>';
          $('#pt').innerHTML = st.programs.length
            ? tbl(
                [
                  'Program',
                  'Students',
                  'Average latest GWA',
                  'Latin Honors candidates',
                  'May need support',
                  'Verified activities',
                ],
                st.programs.map(r => [`<span title="${esc(progName(r.prog))}">${esc(progShort(r.prog))}</span>`, r.students, fx(r.avgGwa), r.honors, r.support, r.verified])
              )
            : '<p class="small text-muted mb-0">No students match the selection.</p>';
          if (!st.n) {
            ['c1', 'c2', 'c3', 'c4'].forEach(id => noData(id, 'No students match the selection.'));
            return;
          }
          const ta = st.termAvg;
          if (ta.some(x => x.avg != null))
            gwaLine(
              'c1',
              ta.map(x => x.short),
              [
                {
                  label: 'Overall GWA',
                  data: ta.map(x => (x.avg == null ? null : r2(x.avg))),
                  borderColor: PAL.navy,
                  backgroundColor: PAL.navy,
                  borderWidth: 3,
                  spanGaps: false,
                  tension: 0,
                },
                {
                  label: 'Major GWA',
                  data: ta.map(x => (x.major == null ? null : r2(x.major))),
                  borderColor: CLS_COLOR.Major.line,
                  backgroundColor: CLS_COLOR.Major.line,
                  pointStyle: 'rectRot',
                  spanGaps: false,
                  tension: 0,
                  noLabels: true,
                },
                {
                  label: 'Minor GWA',
                  data: ta.map(x => (x.minor == null ? null : r2(x.minor))),
                  borderColor: CLS_COLOR.Minor.line,
                  backgroundColor: CLS_COLOR.Minor.line,
                  pointStyle: 'triangle',
                  borderDash: [2, 3],
                  spanGaps: false,
                  tension: 0,
                  noLabels: true,
                },
              ],
              { values: true, byTerm: true, titles: ta.map(x => x.name), counts: ta.map(x => x.n) }
            );
          else noData('c1', 'No grades recorded yet.');
          hbar(
            'c2',
            ['Improving', 'Stable', 'Declining', 'Not enough data'],
            [t.Improving, t.Stable, t.Declining, t['Insufficient Data']],
            [PAL.green, PAL.steel, PAL.gold, PAL.stone]
          );
          if (h.scope)
            hbar(
              'c3',
              ['Summa Cum Laude', 'Magna Cum Laude', 'Cum Laude', 'Needs review', 'Does not meet criteria'],
              [h.summa, h.magna, h.cum, h.review, h.notmet],
              [PAL.ink, PAL.navy, PAL.steel, PAL.gold, PAL.stone]
            );
          else noData('c3', 'No graduating students in this selection.');
          const cats = Object.entries(c.byCategory).filter(([, v]) => v > 0);
          if (cats.length)
            hbar(
              'c4',
              cats.map(x => x[0]),
              cats.map(x => x[1])
            );
          else noData('c4', 'No verified activities in this selection.');
        };
        ['fd', 'fy'].forEach(x => ($('#' + x).oninput = draw));
        $('#clr').onclick = () => {
          $('#fd').value = '';
          $('#fy').value = '';
          draw();
        };
        draw();
      },
    };
  },

  // ---------------------------------------------------------------- Admin: Student Management
  profile() {
    return {
      h: `<div id=msg></div><div class=panel>
<div class="row g-2 mb-2"><div class=col-md><label class=visually-hidden for=q>Search</label><input id=q class=form-control placeholder="Search by name or student number" title="Search by name, student number or system ID"></div>
<div class=col-auto><button id=imp class="btn btn-o"><i class="bi bi-upload"></i> Import CSV</button></div><div class=col-auto><button id=add class="btn btn-p"><i class="bi bi-plus-lg"></i> Add student</button></div></div>
<div class="row g-2 mb-3"><div class="col-6 col-md-auto"><select id=fd class=form-select aria-label=Program></select></div><div class="col-6 col-md-auto"><select id=fy class=form-select aria-label="Year level"></select></div><div class="col-6 col-md-auto"><select id=fs class=form-select aria-label=Section></select></div><div class="col-12 col-sm-6 col-md-auto"><select id=fas class=form-select aria-label="Academic status"><option value="">All academic statuses</option>${ACADEMIC_STATUSES.map(x => `<option>${x}</option>`).join('')}<option value=none>Not recorded</option></select></div><div class="col-12 col-sm-6 col-md-auto"><select id=fst class=form-select aria-label="Account status"><option value="">All account statuses</option><option>Active</option><option>Inactive</option></select></div>
<div class=col-auto><button id=clr class="btn btn-o"><i class="bi bi-x-circle"></i> Clear</button></div></div>
<div id=tb></div><div id=pgr></div></div>`,
      i() {
        const KEYS = ['num', 'name', 'prog', 'yr', 'gwa', 'stand', 'acad', 'status'],
          pg = pagerState();
        let sk = 'id',
          sd = 1;
        // Keep archived students in the shared S dataset for historical analytics; hide them only in this active list.
        const activeStudents = () => S.filter(s => !s.archived);
        const fill = () => {
          const active = activeStudents();
          fillSelect('fd', progPairs(active), 'All programs');
          fillSelect('fy', yearPairs(active), 'All year levels');
          fillSelect(
            'fs',
            [...new Set(active.map(s => s.sec))].sort().map(x => [x, 'Section ' + x]),
            'All sections'
          );
        };
        const draw = () => {
          const q = $('#q').value.trim().toLowerCase(),
            d = $('#fd').value,
            y = $('#fy').value,
            c = $('#fs').value,
            fa = $('#fas').value,
            stt = $('#fst').value;
          const r = activeStudents().filter(
            s =>
              (!q ||
                s.name.toLowerCase().includes(q) ||
                String(s.id).includes(q) ||
                String(s.num || '')
                  .toLowerCase()
                  .includes(q)) &&
              (!d || s.prog == d) &&
              (!y || s.yr == y) &&
              (!c || s.sec == c) &&
              (!fa || (fa == 'none' ? !s.acad : s.acad == fa)) &&
              (!stt || s.status == stt)
          ).map(s => ({ ...s, gwa: curGWA(s), stand: standingOf(s).label }));
          r.sort((a, b) => {
            const x = a[sk],
              z = b[sk];
            return (x == null ? 1 : z == null ? -1 : x > z ? 1 : x < z ? -1 : 0) * sd;
          });
          const rows = pageRows(r, pg).map(s => [
              `<span class=text-nowrap>${esc(s.num || '—')}</span><br><small class=text-muted title="${esc(ID_HELP)}">ID ${s.id}</small>`,
              `<b>${esc(s.name)}</b>`,
              `<span title="${esc(progName(s.prog))}">${esc(progShort(s.prog))}</span>`,
              yearLabel(s.yr),
              fx(s.gwa),
              standingCell(s),
              acadCell(s),
              acctPill(s),
              `<button class="btn btn-sm btn-o" data-v=${s.id} title="View" aria-label="View ${esc(s.name)}"><i class="bi bi-eye"></i></button> <button class="btn btn-sm btn-o" data-e=${s.id} title="Edit" aria-label="Edit ${esc(s.name)}"><i class="bi bi-pencil"></i></button> <button class="btn btn-sm btn-o text-danger" data-archive=${s.id} title="Archive" aria-label="Archive ${esc(s.name)}"><i class="bi bi-archive"></i></button>`,
            ]);
          $('#tb').innerHTML = r.length
            ? tbl(
                [
                  'Student number',
                  'Name',
                  'Program',
                  'Year level',
                  'Latest GWA',
                  'Academic standing',
                  'Academic status',
                  'Account status',
                  'Actions',
                ],
                rows
              )
            : empty(
                'search',
                'No students match your search or filters.',
                '<button class="btn btn-o" id=clr2>Clear filters</button>'
              );
          $('#pgr').innerHTML = pagerHtml(pg, r.length, 'Students');
          bindPager($('#pgr'), pg, draw);
          $$('th.s').forEach(h => {
            const k = KEYS[h.dataset.i];
            if (k) {
              h.classList.toggle('sorted', k == sk);
              h.onclick = () => {
                sd = sk == k ? -sd : 1;
                sk = k;
                pg.page = 1;
                draw();
              };
            }
          });
          $$('[data-v]').forEach(b => (b.onclick = () => view(+b.dataset.v)));
          $$('[data-e]').forEach(b => (b.onclick = () => form(S.find(x => x.id == +b.dataset.e))));
          $('#tb').querySelectorAll('[data-archive]').forEach(b => (b.onclick = () => archive(+b.dataset.archive)));
          const c2 = $('#clr2');
          if (c2) c2.onclick = clear;
        };
        const clear = () => {
          ['q', 'fd', 'fy', 'fs', 'fas', 'fst'].forEach(x => ($('#' + x).value = ''));
          pg.page = 1;
          draw();
        };
        const archive = id => {
          const s = S.find(x => x.id == id && !x.archived);
          if (!s) return;
          const warning = `Archive ${s.name} (${s.num || 'Student ID ' + s.id})?

This removes the profile from the active Student Management list. If a login account is linked, it will be blocked from signing in. Grades, GWA history, academic records, activities, and historical analytics will be preserved. This action has no Restore button.`;
          if (!confirm(warning)) return;
          post(AUTH.urls.students, { action: 'archive', student_id: id })
            .then(j => {
              fill();
              pg.page = 1;
              draw();
              hideModal();
              flash(esc(j.message));
            })
            .catch(x => {
              if ($('#m').classList.contains('show')) {
                $('#mb').insertAdjacentHTML('afterbegin', `<div class="alert alert-danger py-2" role=alert>${errList(x)}</div>`);
              } else {
                flash(errList(x), 'danger');
              }
            });
        };
        const view = id => {
          const s = S.find(x => x.id == id),
            hist = historyTerms(s.id),
            sd = standingOf(s);
          modal(
            'Student profile',
            `<div class=row><div class="col-md-6"><h5 class=mb-1>${esc(s.name)}</h5><p class="text-muted mb-2">${esc(progName(s.prog))}<br>${yearLabel(s.yr)} · Section ${esc(s.sec)}</p>
  <dl class="kv kv-1"><div><dt>Student number</dt><dd>${esc(s.num || '—')}</dd></div><div><dt>${ID_LABEL}</dt><dd>${s.id}</dd></div><div><dt>Academic standing</dt><dd>${pill(sd.label, sd.color)}</dd></div><div><dt>Recorded standing</dt><dd>${sd.recorded ? esc(sd.recorded) : '<span class=text-muted>None recorded</span>'}</dd></div><div><dt>Academic status</dt><dd>${acadCell(s)}</dd></div><div><dt>Account status</dt><dd>${acctPill(s)}</dd></div><div><dt>Sign-in account</dt><dd>${s.hasAccount ? 'Created' : 'Not yet created'}</dd></div><div><dt>Latest GWA</dt><dd>${fx(curGWA(s))}</dd></div></dl>
  <div class="alert ${sd.key == 'review' ? 'alert-warning' : 'alert-light border'} py-2 small">${esc(sd.note)}</div></div>
  <div class="col-md-6"><b>GWA history</b>${
    hist.length
      ? tbl(
          ['Academic term', 'GWA'],
          hist.map(t => [esc(t.name), fx(calcGWA(countedOf(s.id, t.id)))])
        )
      : '<p class="small text-muted mt-2">No grades recorded yet.</p>'
  }</div></div>
  <div class="d-flex flex-wrap justify-content-end gap-2 mt-3"><a class="btn btn-o" href="academic-records.php?id=${s.id}">Academic records</a><a class="btn btn-o" href="cocurricular.php?id=${s.id}">Co-curricular activities</a>${s.archived ? '<span class="badge text-bg-secondary align-self-center">Archived</span>' : '<button class="btn btn-o text-danger" id=va><i class="bi bi-archive"></i> Archive</button>'}<button class="btn btn-p" id=ve><i class="bi bi-pencil"></i> Edit</button></div>`
          );
          $('#ve').onclick = () => form(s);
          const archiveButton = $('#va');
          if (archiveButton) archiveButton.onclick = () => archive(id);
        };
        const sel = (id, pairs, v) =>
          `<select id=${id} class=form-select required>${pairs.map(([k, l]) => `<option value="${esc(k)}" ${String(k) == String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
        const form = s => {
          const e = !!s;
          s = s || {
            id: Math.max(0, ...S.map(x => x.id)) + 1,
            num: '',
            last: '',
            first: '',
            middle: '',
            prog: 'BSIT',
            yr: 1,
            sec: '',
            st: 'Pending Verification',
            status: 'Active',
            acad: null,
          };
          const lock = e && s.hasAccount;
          modal(
            e ? 'Edit student' : 'Add student',
            `<form id=sf novalidate><div id=fe></div><div class="row g-3">
  <div class="col-md-6"><label class=form-label for=fnum>Student number</label><input id=fnum class=form-control required maxlength=20 pattern="[A-Za-z0-9][A-Za-z0-9\\-]{3,19}" value="${esc(s.num || '')}" ${lock ? 'readonly' : ''}><div class=form-text>Official PLMun student number. ${lock ? "It is the student's sign-in username, so it cannot be changed here." : "Also used as the student's sign-in username."}</div><div class=invalid-feedback>4–20 letters, numbers or dashes.</div></div>
  <div class="col-md-6"><label class=form-label for=fid>${ID_LABEL}</label><input id=fid type=number min=1 max=999999999 class=form-control required value="${s.id}" ${e ? 'readonly' : ''}><div class=form-text>${ID_HELP}${e ? ' It cannot be changed.' : ''}</div><div class=invalid-feedback>Enter a whole number.</div></div>
  <div class="col-md-4"><label class=form-label for=fln>Last name</label><input id=fln class=form-control required maxlength=60 value="${esc(s.last || '')}"><div class=invalid-feedback>Last name is required.</div></div>
  <div class="col-md-4"><label class=form-label for=ffn>First name</label><input id=ffn class=form-control required maxlength=60 value="${esc(s.first || '')}"><div class=invalid-feedback>First name is required.</div></div>
  <div class="col-md-4"><label class=form-label for=fmn>Middle name <small class=text-muted>(optional)</small></label><input id=fmn class=form-control maxlength=60 value="${esc(s.middle || '')}"></div>
  <div class="col-md-8"><label class=form-label for=fp>Program</label>${sel(
    'fp',
    (inScope(s.prog) || !e ? [] : [['', `${s.prog}: not in the current program list. Choose a program`]]).concat(PROGRAMS.map(p => [p.code, p.name])),
    progCode(s.prog)
  )}</div>
  <div class="col-md-2"><label class=form-label for=fyl>Year level</label>${sel(
    'fyl',
    [1, 2, 3, 4].map(y => [y, yearLabel(y)]),
    s.yr
  )}</div>
  <div class="col-md-2"><label class=form-label for=fsec>Section</label><input id=fsec class=form-control required maxlength=3 pattern="[A-Za-z0-9]{1,3}" value="${esc(s.sec)}"><div class=invalid-feedback>1–3 letters or numbers.</div></div>
  <div class="col-md-6"><label class=form-label for=fas2>Academic status</label>${sel(
    'fas2',
    [['', 'Not recorded']].concat(ACADEMIC_STATUSES.map(x => [x, x])),
    s.acad || ''
  ).replace(' required', '')}<div class=form-text>Enrollment classification. Official definitions are pending PLMun confirmation.</div></div>
  <div class="col-md-6"><label class=form-label for=fss>Account status</label>${sel(
    'fss',
    [
      ['Active', 'Active'],
      ['Inactive', 'Inactive'],
    ],
    s.status
  )}<div class=form-text>Whether this student's AEI record is active. Sign-in access is managed in Settings › User accounts.</div></div>
  ${
    e
      ? `<div class="col-md-6"><label class=form-label for=fst2>Recorded academic standing</label>${sel(
          'fst2',
          [
            ['Pending Verification', 'None recorded (Pending Verification)'],
            ['Good Standing', 'Good Standing'],
            ['Probation', 'Probation'],
          ],
          s.st
        )}<div class=form-text>Record a standing only after the Registrar or the Dean confirms it. The system also evaluates the standing from the academic records.</div></div>`
      : ''
  }</div>
  <p class="small text-muted mt-3 mb-0">The GWA and the evaluated academic standing are calculated from Academic Records.</p>
  <div class="text-end mt-3"><button type=button class="btn btn-o" data-bs-dismiss=modal>Cancel</button> <button class="btn btn-p" id=sfb>${e ? 'Save changes' : 'Add student'}</button></div></form>`
          );
          $('#sf').onsubmit = ev => {
            ev.preventDefault();
            const f = ev.target;
            f.classList.add('was-validated');
            $$('#sf .is-invalid').forEach(x => x.classList.remove('is-invalid'));
            const err = t => ($('#fe').innerHTML = `<div class="alert alert-danger py-2">${t}</div>`);
            if (!f.checkValidity()) return err('Please correct the highlighted fields.');
            const id = +$('#fid').value;
            if (!e && S.some(x => x.id == id)) return err(`${ID_LABEL} ${id} already exists.`);
            const d = {
              student_id: $('#fid').value.trim(),
              student_number: $('#fnum').value.trim(),
              last_name: $('#fln').value.trim(),
              first_name: $('#ffn').value.trim(),
              middle_name: $('#fmn').value.trim(),
              program: $('#fp').value,
              year_level: $('#fyl').value,
              section: $('#fsec').value.trim().toUpperCase(),
              standing: e ? $('#fst2').value : 'Pending Verification',
              status: $('#fss').value,
              academic_status: $('#fas2').value,
            };
            $('#sfb').disabled = true;
            post(AUTH.urls.students, { action: e ? 'update' : 'create', student: d }, [$('#sfb'), e ? 'Saving...' : 'Adding student...'])
              .then(j => {
                fill();
                draw();
                hideModal();
                flash(esc(j.message));
              })
              .catch(x => {
                $('#sfb').disabled = false;
                markErrors(x, {
                  student_id: 'fid',
                  student_number: 'fnum',
                  last_name: 'fln',
                  first_name: 'ffn',
                  middle_name: 'fmn',
                  program: 'fp',
                  year_level: 'fyl',
                  section: 'fsec',
                  standing: 'fst2',
                  status: 'fss',
                  academic_status: 'fas2',
                });
                err(errList(x));
              });
          };
        };
        const importer = () => {
          const NEED = ['student_id', 'student_number', 'program', 'year_level', 'section'];
          modal(
            'Import students (CSV)',
            `<p class=small>Choose a <b>.csv</b> file with the columns <code>${NEED.join(', ')}</code> and either <code>name</code> (“Last, First M.”) or <code>last_name</code> and <code>first_name</code>. Optional: <code>middle_name</code>, <code>academic_status</code> (${ACADEMIC_STATUSES.join(', ')}; empty = not recorded), <code>status</code> (account status: Active or Inactive; Active if empty). <code>student_id</code> is the internal system ID; <code>student_number</code> is the official PLMun number. The program can be the program code or its official name.</p><p class=small>Academic standing is <b>not</b> entered here: it is evaluated from the academic records. When you tick “Update”, empty optional columns keep the values already saved. Grades are imported in Academic Records. Nothing is saved until you confirm.</p>
  <details class="small mb-2"><summary>Program codes</summary>${tbl(
    ['Code', 'Program'],
    PROGRAMS.map(p => [esc(p.code), esc(p.name)])
  )}</details><input type=file id=fi accept=".csv" class=form-control aria-label="CSV file"><button id=tp class="btn btn-sm btn-o mt-2">Download template</button><div id=pvw class=mt-3></div>`
          );
          $('#tp').onclick = () =>
            dl(
              'students_template.csv',
              'student_id,student_number,last_name,first_name,middle_name,program,year_level,section,academic_status,status\n'
            );
          $('#fi').onchange = ev => {
            const f = ev.target.files[0],
              out = $('#pvw');
            if (!f) return;
            if (!/\.csv$/i.test(f.name))
              return (out.innerHTML = '<div class="alert alert-danger">Please choose a .csv file.</div>');
            if (f.size > 1048576)
              return (out.innerHTML = '<div class="alert alert-danger">The file is larger than 1 MB.</div>');
            const rd = new FileReader();
            rd.onload = () => {
              const L = parseCSV(rd.result);
              if (L.length < 2)
                return (out.innerHTML = '<div class="alert alert-danger">The file has no data rows.</div>');
              const H = L[0].map(h => h.trim().toLowerCase().replace(/\s+/g, '_')),
                miss = NEED.filter(x => !H.includes(x));
              if (!H.includes('name') && !(H.includes('last_name') && H.includes('first_name')))
                miss.push('name (or last_name and first_name)');
              if (miss.length)
                return (out.innerHTML = `<div class="alert alert-danger">Missing column(s): ${esc(miss.join(', '))}</div>`);
              const col = n => H.indexOf(n),
                seen = {},
                seenN = {},
                STD = ['Pending Verification', 'Good Standing', 'Probation'],
                STA = ['Active', 'Inactive'],
                NM = /^[\p{L}][\p{L} .'-]{0,59}$/u;
              const res = L.slice(1, 501).map((c, n) => {
                  const g = k => (col(k) < 0 ? '' : (c[col(k)] || '').trim()),
                    err = [],
                    idr = g('student_id'),
                    pr = PROGRAMS.find(p => [p.code, p.name, p.short].some(x => x.toLowerCase() == progCode(g('program')).toLowerCase() || x.toLowerCase() == g('program').toLowerCase())),
                    // Empty optional values stay empty: the server uses the default for a new student and keeps the
                    // saved value for an existing one.
                    std = g('standing') ? STD.find(x => x.toLowerCase() == g('standing').toLowerCase()) : '',
                    sta = g('status') ? STA.find(x => x.toLowerCase() == g('status').toLowerCase()) : '',
                    aca = g('academic_status') ? ACADEMIC_STATUSES.find(x => x.toLowerCase() == g('academic_status').toLowerCase()) : '',
                    sep = !!g('last_name'),
                    o = {
                      id: +idr,
                      num: g('student_number'),
                      name: sep ? `${g('last_name')}, ${g('first_name')}` : g('name'),
                      prog: pr && pr.code,
                      yr: +g('year_level'),
                      sec: g('section').toUpperCase(),
                    },
                    data = {
                      student_id: idr,
                      student_number: o.num,
                      program: pr ? pr.code : g('program'),
                      year_level: g('year_level'),
                      section: o.sec,
                      standing: std == null ? g('standing') : std,
                      status: sta == null ? g('status') : sta,
                      academic_status: aca == null ? g('academic_status') : aca,
                    };
                  if (sep)
                    Object.assign(data, {
                      last_name: g('last_name'),
                      first_name: g('first_name'),
                      middle_name: g('middle_name'),
                    });
                  else data.name = g('name');
                  if (!/^\d+$/.test(idr) || o.id < 1) err.push('Student ID (system) must be a positive whole number');
                  if (!/^[A-Za-z0-9][A-Za-z0-9-]{3,19}$/.test(o.num))
                    err.push('Student number must be 4–20 letters, numbers or dashes');
                  if (sep) {
                    if (
                      !NM.test(g('last_name')) ||
                      !NM.test(g('first_name')) ||
                      (g('middle_name') && !NM.test(g('middle_name')))
                    )
                      err.push('Names contain characters that are not allowed');
                  } else if (!/^[^<>&"]+,\s*[^<>&"]+$/.test(o.name)) err.push('Name must look like “Last, First M.”');
                  if (!pr) err.push(`Unknown program “${g('program')}”`);
                  if (!/^[1-4]$/.test(g('year_level'))) err.push('Year level must be 1–4');
                  if (!/^[A-Za-z0-9]{1,3}$/.test(o.sec)) err.push('Section must be 1–3 letters or numbers');
                  if (std == null) err.push('Standing (optional) must be Pending Verification, Good Standing or Probation');
                  if (sta == null) err.push('Account status must be Active or Inactive');
                  if (aca == null) err.push(`Academic status must be empty or one of: ${ACADEMIC_STATUSES.join(', ')}`);
                  const other = S.find(s => String(s.num || '').toLowerCase() == o.num.toLowerCase() && s.id != o.id);
                  if (other) err.push(`Student number already used by ${other.name}`);
                  let st = 'ok';
                  if (err.length) st = 'err';
                  else if (seen[o.id]) {
                    st = 'err';
                    err.push('Duplicate Student ID (system) in this file');
                  } else if (seenN[o.num.toLowerCase()]) {
                    st = 'err';
                    err.push('Duplicate student number in this file');
                  } else if (S.some(s => s.id == o.id)) st = 'dup';
                  if (!err.length) {
                    seen[o.id] = 1;
                    seenN[o.num.toLowerCase()] = 1;
                  }
                  return { line: n + 2, o, data, st, err };
                }),
                cnt = s => res.filter(x => x.st == s).length;
              out.innerHTML =
                `<div class="alert alert-info py-2 small"><b>${cnt('ok')}</b> new · <b>${cnt('dup')}</b> already exist (tick “Update” to replace the profile) · <b>${cnt('err')}</b> with errors${L.length > 501 ? ' · only the first 500 rows were read' : ''}</div>` +
                tbl(
                  ['Line', 'Student number', ID_LABEL, 'Name', 'Program', 'Result'],
                  res.map((x, n) => [
                    x.line,
                    esc(x.o.num || '?'),
                    esc(x.o.id || '?'),
                    esc(x.o.name),
                    esc(x.o.prog ? progShort(x.o.prog) : '?'),
                    x.st == 'ok'
                      ? pill('Ready', 'g')
                      : x.st == 'dup'
                        ? `${pill('Exists', 'y')} <label class=small><input type=checkbox data-ow=${n}> Update</label>`
                        : `${pill('Error', 'r')} <small>${esc(x.err.join('; '))}</small>`,
                  ])
                ) +
                `<div id=ie></div><div class="text-end mt-3"><button class="btn btn-p" id=ci ${cnt('ok') || cnt('dup') ? '' : 'disabled'}>Confirm import</button></div>`;
              $('#ci').onclick = () => {
                const rows = res
                  .map((x, n) => ({ x, n }))
                  .filter(({ x }) => x.st == 'ok' || x.st == 'dup')
                  .map(({ x, n }) => ({
                    line: x.line,
                    data: x.data,
                    overwrite: x.st == 'dup' && document.querySelector(`[data-ow="${n}"]`).checked,
                  }));
                $('#ci').disabled = true;
                post(AUTH.urls.students, { action: 'import', rows }, [$('#ci'), 'Importing students...'], 180000)
                  .then(j => {
                    const c = j.counts,
                      bad = j.results.filter(r => r.result == 'rejected');
                    fill();
                    draw();
                    hideModal();
                    flash(
                      `Import complete: ${c.added} added, ${c.updated} updated, ${res.length - c.added - c.updated} skipped.` +
                        (bad.length
                          ? `<br><small>Not saved: ${bad.map(r => `line ${r.line} (${esc(r.message)})`).join('; ')}</small>`
                          : ''),
                      bad.length ? 'warning' : 'success'
                    );
                  })
                  .catch(x => {
                    $('#ci').disabled = false;
                    $('#ie').innerHTML = `<div class="alert alert-danger py-2 small mt-2">${errList(x)}</div>`;
                  });
              };
            };
            rd.readAsText(f);
          };
        };
        fill();
        ['q', 'fd', 'fy', 'fs', 'fas', 'fst'].forEach(
          x =>
            ($('#' + x).oninput = () => {
              pg.page = 1;   // new search or filter: back to the first page
              draw();
            })
        );
        $('#clr').onclick = clear;
        $('#add').onclick = () => form();
        $('#imp').onclick = importer;
        draw();
      },
    };
  },

  // ---------------------------------------------------------------- Admin: Academic Records
  'academic-records'() {
    return {
      h: `<div id=msg></div><div class=panel><div class="row g-2 mb-2"><div class=col-md><label class=visually-hidden for=q>Search</label><input id=q class=form-control placeholder="Search by name or student number" title="Search by name, student number or system ID"></div><div class=col-auto><button id=imp class="btn btn-o"><i class="bi bi-upload"></i> Import CSV</button></div></div>
<div class="row g-2 mb-3"><div class="col-6 col-md-auto"><select id=fd class=form-select aria-label=Program></select></div><div class="col-6 col-md-auto"><select id=fy class=form-select aria-label="Year level"></select></div><div class="col-12 col-md-auto"><select id=ft class=form-select aria-label="Academic term"></select></div><div class=col-auto><button id=clr class="btn btn-o"><i class="bi bi-x-circle"></i> Clear</button></div></div>
<div id=body></div></div>`,
      i() {
        let cur = +new URLSearchParams(location.search).get('id') || (S[0] ? S[0].id : 0),
          draft = null,
          orig = '';
        fillSelect('fd', progPairs(S), 'All programs');
        fillSelect('fy', yearPairs(S), 'All year levels');
        $('#ft').innerHTML =
          `<option value=${ALL_SEM}>All semesters</option>` +
          ALL_TERMS.map(t => `<option value=${t.id}>${esc(t.name)}</option>`).join('');
        const defTerm = () => (TERMS.length ? TERMS[TERMS.length - 1].id : (ALL_TERMS[0] || {}).id);
        $('#ft').value = defTerm();
        const gradeSel = (k, v) =>
          `<select class="form-select form-select-sm" data-k=${k} data-f=grade aria-label=Grade><option value="">—</option>${GRADE_SCALE.map(g => `<option ${g == normGrade(v) ? 'selected' : ''}>${g}</option>`).join('')}</select>`;
        const typeSel = (k, v) =>
          `<select class="form-select form-select-sm" data-k=${k} data-f=type aria-label="Subject type">${SUBJECT_TYPES.map(t => `<option ${t == v ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
        const inp = (k, f, v, ex = '') =>
          `<input class="form-control form-control-sm" data-k=${k} data-f=${f} value="${esc(v)}" ${ex}>`;
        const draw = () => {
          const q = $('#q').value.trim().toLowerCase(),
            d = $('#fd').value,
            y = $('#fy').value,
            tid = $('#ft').value,
            isAll = tid == ALL_SEM,   // "All semesters": read-only combined history
            term = ALL_TERMS.find(t => t.id == tid) || { name: '' };
          if (isAll) draft = null;
          ['q', 'fd', 'fy', 'ft', 'clr', 'imp'].forEach(x => ($('#' + x).disabled = !!draft));
          const list = S.filter(
            s =>
              (!q ||
                s.name.toLowerCase().includes(q) ||
                String(s.id).includes(q) ||
                String(s.num || '')
                  .toLowerCase()
                  .includes(q)) &&
              (!d || s.prog == d) &&
              (!y || s.yr == y)
          );
          if (!list.length) {
            $('#body').innerHTML = empty(
              'journal-x',
              'No students match your search or filters.',
              '<button class="btn btn-o" id=clr2>Clear filters</button>'
            );
            $('#clr2').onclick = clear;
            return;
          }
          if (!list.some(s => s.id == cur)) cur = list[0].id;
          const s = S.find(x => x.id == cur),
            rs = isAll ? [] : recOf(cur, tid),
            rc = rs.filter(counted),
            fg = rc.filter(x => x.grade >= STANDING_RULE.failGrade - 1e-9).length;
          const grid = draft
            ? tbl(
                ['Code', 'Description', 'Type', 'Units', 'Final grade', 'Remarks', ''],
                draft.map((x, k) => [
                  `<div class=code-edit><span data-cl=${k}>${clsDot(x)}</span>${inp(k, 'code', x.code, 'maxlength=12 aria-label="Subject code"')}</div>`,
                  inp(k, 'title', x.title, `maxlength=${TITLE_MAX} aria-label=Description`),
                  typeSel(k, x.type),
                  inp(k, 'units', x.units, 'type=number min=0 max=12 aria-label=Units'),
                  gradeSel(k, x.grade),
                  `<span data-rm-l=${k}>${GRADE_SCALE.includes(normGrade(x.grade)) ? autoRemark(x.grade) : '—'}</span>`,
                  `<button class="btn btn-sm btn-o" data-rm=${k} title="Remove subject" aria-label="Remove subject"><i class="bi bi-trash"></i></button>${x.test ? ' ' + pill('Test', 'y') : ''}`,
                ]),
                'grid'
              )
            : rs.length
              ? gradeTable(rs)
              : empty(
                  'journal',
                  'No subjects recorded for this term.',
                  '<small>Use Add subject or Import CSV.</small>'
                );
          $('#body').innerHTML =
            `<div class=rec-layout><div class="rec-side mb-3"><b>Students</b> <small class=text-muted>(${list.length})</small><div class="list-group scroll mt-2" role=listbox aria-label=Students>${list.map(x => `<button type=button class="list-group-item pick ${x.id == cur ? 'sel' : ''}" data-s=${x.id} role=option aria-selected=${x.id == cur}><b>${esc(x.name)}</b><br><small class=text-muted>${x.id} · ${esc(progShort(x.prog))} · ${yearLabel(x.yr)}</small></button>`).join('')}</div></div>
  <div class=rec-main><b>Student information</b>${recordInfo(s)}
  <div class=mt-3><b>Semester history</b> <small class=text-muted>Oldest first. Use View grades to open a semester.</small>${historyTable(cur, tid, !!draft)}</div>
  <div id=grades class="rec-term mt-4">${
    isAll
      ? `<div class=rec-head><div><small class=text-muted>Subject grades for</small><h5 class=mb-0>All semesters</h5></div><span><button class="btn btn-o btn-sm" id=ad><i class="bi bi-plus-lg"></i> Add subject</button> <button class="btn btn-p btn-sm" id=ed><i class="bi bi-pencil"></i> Edit grades</button></span></div>
  <div id=guide></div><p class="small text-muted mt-2 mb-0"><i class="bi bi-eye"></i> Read-only view of every recorded semester. To add or edit grades, choose one semester in <b>Academic term</b> or click <b>View grades</b> in the Semester history.</p>
  ${allSemesters(cur)}`
      : `<div class=rec-head><div><small class=text-muted>Subject grades for</small><h5 class=mb-0>${esc(term.name)}</h5></div></div>
  ${termStats(rs, `<div class="col-6 col-md"><div class=stat>Grades of 5.00<b>${fg}</b></div></div>`)}
  <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-1 mt-3"><b>Subjects</b><span>${draft ? `<button class="btn btn-p btn-sm" id=sv><i class="bi bi-check-lg"></i> Save changes</button> <button class="btn btn-o btn-sm" id=cn>Cancel</button>` : `<button class="btn btn-o btn-sm" id=ad><i class="bi bi-plus-lg"></i> Add subject</button> <button class="btn btn-p btn-sm" id=ed ${rs.length ? '' : 'disabled'}><i class="bi bi-pencil"></i> Edit grades</button>`}</span></div>
  ${draft ? '<div id=ve></div><p class="small text-muted mb-2">Editing: the student and term are locked until you save or cancel. Remarks follow the grade; the colour beside the code follows the subject code.</p>' : ''}${grid}${clsLegend()}
  <p class="small text-muted mt-2 mb-0">Semester GWA = total of (units × grade) ÷ total units, rounded to two decimals; Major and Minor GWA use the same formula with only those subjects. NSTP subjects are recorded but not counted.${fg >= STANDING_RULE.failCount ? " <b>Two or more 5.00 grades this term: meets the probation criterion</b> (placement on probation is upon the Dean's recommendation)." : ''}</p>`
  }
  <p class="small text-muted mt-1 mb-0">${CLS_NOTE}</p>
  </div></div></div>`;
          $$('[data-s]').forEach(
            e =>
              (e.onclick = () => {
                cur = +e.dataset.s;
                draw();
              })
          );
          bindHistory(t => {
            $('#ft').value = t;
            draw();
          });
          const ad = $('#ad'),
            ed = $('#ed'),
            sv = $('#sv'),
            cn = $('#cn');
          // All semesters is read-only: Add subject / Edit grades explain how to pick one semester instead.
          const guide = what => {
            $('#guide').innerHTML =
              `<div class="alert alert-info py-2 small mt-2 mb-0" role=status><i class="bi bi-info-circle"></i> To ${what}, first choose a specific semester in <b>Academic term</b> (or click <b>View grades</b> in the Semester history). The All semesters view cannot be edited.</div>`;
            $('#ft').focus();
          };
          if (isAll) {
            if (ad) ad.onclick = () => guide('add a subject');
            if (ed) ed.onclick = () => guide('edit grades');
          } else if (ad) ad.onclick = addSubject;
          if (ed && !isAll)
            ed.onclick = () => {
              draft = rs.map(x => ({
                rid: x.rid,
                code: x.code,
                title: x.title,
                type: x.type || 'Academic',
                units: String(x.units),
                grade: normGrade(x.grade),
                test: !!x.test,
              }));
              orig = JSON.stringify(draft);
              draw();
            };
          if (cn)
            cn.onclick = () => {
              if (JSON.stringify(draft) != orig && !confirm('Discard your unsaved changes?')) return;
              draft = null;
              draw();
            };
          if (sv) sv.onclick = () => save(tid);
          $$('#grid [data-f]').forEach(e => {
            e.oninput = e.onchange = () => {
              const x = draft && draft[e.dataset.k];
              if (!x) return;
              x[e.dataset.f] = e.value;
              e.classList.remove('is-invalid');
              if (e.dataset.f == 'grade') {
                const l = document.querySelector(`[data-rm-l="${e.dataset.k}"]`);
                if (l) l.textContent = e.value ? autoRemark(e.value) : '—';
              }
              if (e.dataset.f == 'code' || e.dataset.f == 'type') {
                const c = document.querySelector(`[data-cl="${e.dataset.k}"]`);
                if (c) c.innerHTML = clsDot(x);
              }
            };
          });
          $$('[data-rm]').forEach(
            b =>
              (b.onclick = () => {
                if (confirm('Remove this subject? It is deleted when you save the changes.')) {
                  draft.splice(+b.dataset.rm, 1);
                  draw();
                }
              })
          );
        };
        const clear = () => {
          ['q', 'fd', 'fy'].forEach(x => ($('#' + x).value = ''));
          $('#ft').value = defTerm();
          draw();
        };
        const save = tid => {
          if (tid == ALL_SEM) return;   // safety: grades are saved per term only
          const seen = {},
            bad = [];
          $$('#grid .is-invalid').forEach(e => e.classList.remove('is-invalid'));
          draft.forEach((x, k) => {
            const e = validateSubject(x),
              c = x.code.trim().toUpperCase();
            if (c && seen[c] != null) e.code = `Subject code ${c} appears twice in this term.`;
            seen[c] = k;
            Object.entries(e).forEach(([f, m]) => {
              bad.push(`Row ${k + 1}: ${m}`);
              const el = document.querySelector(`#grid [data-k="${k}"][data-f=${f}]`);
              el && el.classList.add('is-invalid');
            });
          });
          if (bad.length) {
            $('#ve').innerHTML = `<div class="alert alert-danger py-2 small mb-2">${bad.map(esc).join('<br>')}</div>`;
            return;
          }
          $('#sv').disabled = true;
          post(AUTH.urls.records, {
            action: 'save_term',
            student_id: cur,
            term: tid,
            rows: draft.map(x => ({
              rid: x.rid || null,
              code: x.code.trim().toUpperCase(),
              title: x.title.trim(),
              type: x.type,
              units: x.units,
              grade: x.grade,
              remarks: autoRemark(x.grade),
            })),
          }, [$('#sv'), 'Saving grades...'])
            .then(() => {
              draft = null;
              draw();
              flash('Grades saved.');
            })
            .catch(x => {
              $('#sv').disabled = false;
              $('#ve').innerHTML = `<div class="alert alert-danger py-2 small mb-2">${errList(x)}</div>`;
            });
        };
        const addSubject = () => {
          if ($('#ft').value == ALL_SEM) return;   // safety: never add a subject without one specific term
          const tid = $('#ft').value,
            tn = termName(tid),
            s = S.find(x => x.id == cur);
          modal(
            'Add subject',
            `<p class="small text-muted">${esc(s.name)} · ${esc(tn)}</p><form id=af novalidate><div id=ae></div><div class="row g-3"><div class=col-md-4><label class=form-label for=ac>Subject code</label><input id=ac class=form-control maxlength=12 required></div><div class=col-md-8><label class=form-label for=at>Subject description</label><input id=at class=form-control maxlength=${TITLE_MAX} required></div>
  <div class=col-md-4><label class=form-label for=aty>Subject type</label><select id=aty class=form-select>${SUBJECT_TYPES.map(t => `<option>${t}</option>`).join('')}</select></div><div class=col-md-4><label class=form-label for=au>Units</label><input id=au type=number min=0 max=12 class=form-control required></div>
  <div class=col-md-4><label class=form-label for=ag>Final grade</label><select id=ag class=form-select required><option value="">Choose…</option>${GRADE_SCALE.map(g => `<option>${g}</option>`).join('')}</select><div class=form-text>Remarks: <span id=ar>—</span></div></div></div>
  <p class="small text-muted mt-3 mb-0">Grades follow the Student Handbook grading scale. NSTP subjects are recorded but not counted in the GWA.</p><div class="text-end mt-3"><button type=button class="btn btn-o" data-bs-dismiss=modal>Cancel</button> <button class="btn btn-p">Add subject</button></div></form>`
          );
          $('#ag').onchange = e => ($('#ar').textContent = e.target.value ? autoRemark(e.target.value) : '—');
          $('#af').onsubmit = ev => {
            ev.preventDefault();
            const o = {
                code: $('#ac').value.trim().toUpperCase(),
                title: $('#at').value.trim(),
                type: $('#aty').value,
                units: $('#au').value,
                grade: $('#ag').value,
              },
              e = validateSubject(o);
            if (!e.code && recOf(cur, tid).some(x => x.code == o.code))
              e.code = `${o.code} is already recorded for this term.`;
            if (Object.keys(e).length)
              return ($('#ae').innerHTML =
                `<div class="alert alert-danger py-2 small">${Object.values(e).map(esc).join('<br>')}</div>`);
            o.remarks = autoRemark(o.grade);
            const b = $('#af button.btn-p');
            b.disabled = true;
            post(AUTH.urls.records, { action: 'add', student_id: cur, term: tid, record: o }, [b, 'Saving...'])
              .then(() => {
                hideModal();
                draw();
                flash(`${esc(o.code)} added to ${esc(tn)}.`);
              })
              .catch(x => {
                b.disabled = false;
                markErrors(x, { code: 'ac', title: 'at', units: 'au', grade: 'ag', type: 'aty' });
                $('#ae').innerHTML = `<div class="alert alert-danger py-2 small">${errList(x)}</div>`;
              });
          };
        };
        const importer = () => {
          const NEED = ['subject_code', 'units', 'grade'];
          modal(
            'Import academic records (CSV)',
            `<p class=small>Choose a <b>.csv</b> file with the columns <code>student_number</code> (official PLMun number) or <code>student_id</code> (internal system ID), <code>${NEED.join(', ')}</code>, <code>subject_description</code>, and the term as <code>academic_year</code> and <code>semester</code> (for example 2025-2026 and 1st Semester). Optional: <code>subject_type</code> (Academic or NSTP; Academic if empty) and <code>remarks</code>. Grades must follow the grading scale (1.00–3.00 in steps of 0.25, or 5.00). Nothing is saved until you confirm.</p><input type=file id=fi accept=".csv" class=form-control aria-label="CSV file"><button id=tp class="btn btn-sm btn-o mt-2">Download template</button><div id=pvw class=mt-3></div>`
          );
          $('#tp').onclick = () =>
            dl(
              'academic_records_template.csv',
              'student_number,academic_year,semester,subject_code,subject_description,subject_type,units,grade\n'
            );
          $('#fi').onchange = ev => {
            const f = ev.target.files[0],
              out = $('#pvw');
            if (!f) return;
            if (!/\.csv$/i.test(f.name))
              return (out.innerHTML = '<div class="alert alert-danger">Please choose a .csv file.</div>');
            if (f.size > 1048576)
              return (out.innerHTML = '<div class="alert alert-danger">The file is larger than 1 MB.</div>');
            const rd = new FileReader();
            rd.onload = () => {
              const L = parseCSV(rd.result);
              if (L.length < 2)
                return (out.innerHTML = '<div class="alert alert-danger">The file has no data rows.</div>');
              const H = L[0].map(h => h.trim().toLowerCase().replace(/\s+/g, '_')),
                miss = NEED.filter(x => !H.includes(x));
              if (!H.includes('term') && !(H.includes('academic_year') && H.includes('semester')))
                miss.push('academic_year and semester');
              if (!H.includes('subject_description') && !H.includes('subject_title')) miss.push('subject_description');
              if (!H.includes('student_id') && !H.includes('student_number')) miss.push('student_number (or student_id)');
              if (miss.length)
                return (out.innerHTML = `<div class="alert alert-danger">Missing column(s): ${esc(miss.join(', '))}</div>`);
              const col = n => H.indexOf(n),
                seen = {},
                res = L.slice(1, 501).map((c, n) => {
                  const g = n2 => (col(n2) < 0 ? '' : (c[col(n2)] || '').trim()),
                    numr = g('student_number'),
                    byNum = !g('student_id') && !!numr,
                    who = byNum ? S.find(s => String(s.num || '').toLowerCase() == numr.toLowerCase()) : S.find(s => String(s.id) == g('student_id')),
                    sidr = byNum ? (who ? String(who.id) : '') : g('student_id'),
                    byYear = !g('term'),
                    term = byYear
                      ? termByYearSem(g('academic_year'), g('semester'))
                      : ALL_TERMS.find(t =>
                          [t.id, t.name, t.legacy].map(x => String(x).toLowerCase()).includes(g('term').toLowerCase())
                        ),
                    err = [];
                  const typ =
                    SUBJECT_TYPES.find(t => t.toLowerCase() == g('subject_type').toLowerCase()) ||
                    (g('subject_type') ? g('subject_type') : 'Academic');
                  const o = {
                    sid: +sidr,
                    tid: term && term.id,
                    code: g('subject_code').toUpperCase(),
                    title: g('subject_description') || g('subject_title'),
                    type: typ,
                    units: g('units'),
                    grade: normGrade(g('grade')),
                  };
                  if (byNum && !who) err.push(`Student number “${numr}” not found`);
                  else if (!/^\d+$/.test(sidr) || !who) err.push(`Student ID (system) “${sidr}” not found`);
                  else if (numr && String(who.num || '').toLowerCase() != numr.toLowerCase())
                    err.push('Student ID (system) and student number belong to different students');
                  if (!term)
                    err.push(
                      `${g('academic_year') || g('term') || 'This term'} ${g('semester')} is not set up as an academic term yet (ask the system administrator to add it)`
                    );
                  err.push(...Object.values(validateSubject(o)));
                  o.remarks = GRADE_SCALE.includes(o.grade) ? autoRemark(o.grade) : '';
                  const rm = g('remarks');
                  if (rm && o.remarks && rm.toLowerCase() != o.remarks.toLowerCase())
                    err.push('Remarks do not match the grade');
                  const key = [o.sid, o.tid, o.code].join('|');
                  let st = 'ok';
                  if (err.length) st = 'err';
                  else if (seen[key]) {
                    st = 'err';
                    err.push('Duplicate row in this file');
                  } else if (R.some(r => r.sid == o.sid && r.tid == o.tid && r.code == o.code)) st = 'dup';
                  seen[key] = 1;
                  return {
                    line: n + 2,
                    o,
                    who,
                    raw: {
                      student_id: sidr,
                      student_number: numr,
                      term: o.tid || '',
                      academic_year: g('academic_year'),
                      semester: g('semester'),
                      subject_code: o.code,
                      subject_description: o.title,
                      subject_type: o.type,
                      units: o.units,
                      grade: o.grade,
                      remarks: o.remarks,
                    },
                    st,
                    err,
                  };
                }),
                cnt = s => res.filter(x => x.st == s).length;
              out.innerHTML =
                `<div class="alert alert-info py-2 small"><b>${cnt('ok')}</b> ready · <b>${cnt('dup')}</b> already recorded (tick “Overwrite” to replace) · <b>${cnt('err')}</b> with errors${L.length > 501 ? ' · only the first 500 rows were read' : ''}</div>` +
                tbl(
                  ['Line', 'Student', 'Term', 'Code', 'Type', 'Units', 'Grade', 'Result'],
                  res.map((x, n) => [
                    x.line,
                    x.who ? `${esc(x.who.num)}<br><small class=text-muted>${esc(x.who.name)}</small>` : '?',
                    x.o.tid ? esc(termName(x.o.tid)) : '?',
                    esc(x.o.code),
                    esc(x.o.type),
                    esc(x.o.units),
                    esc(x.o.grade),
                    x.st == 'ok'
                      ? pill('Ready', 'g')
                      : x.st == 'dup'
                        ? `${pill('Recorded', 'y')} <label class=small><input type=checkbox data-ow=${n}> Overwrite</label>`
                        : `${pill('Error', 'r')} <small>${esc(x.err.join('; '))}</small>`,
                  ])
                ) +
                `<div id=ie></div><div class="text-end mt-3"><button class="btn btn-p" id=ci ${cnt('ok') || cnt('dup') ? '' : 'disabled'}>Confirm import</button></div>`;
              $('#ci').onclick = () => {
                const rows = res
                  .map((x, n) => ({ x, n }))
                  .filter(({ x }) => x.st == 'ok' || x.st == 'dup')
                  .map(({ x, n }) => ({
                    line: x.line,
                    data: x.raw,
                    overwrite: x.st == 'dup' && document.querySelector(`[data-ow="${n}"]`).checked,
                  }));
                $('#ci').disabled = true;
                post(AUTH.urls.records, { action: 'import', rows }, [$('#ci'), 'Importing grades...'], 180000)
                  .then(j => {
                    const c = j.counts,
                      bad = j.results.filter(r => r.result == 'rejected');
                    hideModal();
                    draw();
                    flash(
                      `Import complete: ${c.added} added, ${c.updated} overwritten, ${res.length - c.added - c.updated} skipped.` +
                        (bad.length
                          ? `<br><small>Not saved: ${bad.map(r => `line ${r.line} (${esc(r.message)})`).join('; ')}</small>`
                          : ''),
                      bad.length ? 'warning' : 'success'
                    );
                  })
                  .catch(x => {
                    $('#ci').disabled = false;
                    $('#ie').innerHTML = `<div class="alert alert-danger py-2 small mt-2">${errList(x)}</div>`;
                  });
              };
            };
            rd.readAsText(f);
          };
        };
        ['q', 'fd', 'fy', 'ft'].forEach(x => ($('#' + x).oninput = draw));
        $('#clr').onclick = clear;
        $('#imp').onclick = importer;
        draw();
      },
    };
  },

  // ---------------------------------------------------------------- Admin: Honors & Awards
  honors() {
    return {
      h: `<div class=note><i class="bi bi-info-circle"></i> Preliminary screening based on the records in the system. Requirements that the records cannot show are marked <b>Pending verification</b>. No student is declared an awardee here: official lists are decided through the University's approval process.</div>
<ul class="nav nav-tabs mb-3" role=tablist><li class=nav-item role=presentation><a href=#latin class=nav-link data-t=latin role=tab>Latin Honors</a></li><li class=nav-item role=presentation><a href=#deans class=nav-link data-t=deans role=tab>Dean's List</a></li></ul>
<div id=hc class="row kpi-ledger"></div>
<div class=panel><div class="row g-2 mb-2"><div class=col-12><label class=visually-hidden for=q>Search</label><input id=q class=form-control placeholder="Search name or student number" title="Search by student name or student number"></div></div><div class="row g-2 mb-3"><div class="col-6 col-md-auto" id=ftw><select id=ft class=form-select aria-label=Semester></select></div><div class="col-6 col-md-auto"><select id=fd class=form-select aria-label=Program></select></div><div class="col-6 col-md-auto"><select id=fs class=form-select aria-label=Result></select></div><div class="col-6 col-md-auto" id=fcw><select id=fc class=form-select aria-label="Honors category"></select></div><div class=col-auto><button id=clr class="btn btn-o"><i class="bi bi-x-circle"></i> Clear</button></div></div>
<div id=cnt class="small text-muted mb-2"></div><div id=tb></div><div id=pgr></div></div>
<div class=panel><details><summary><b>Screening criteria</b> <small class=text-muted>Student Handbook, Honors and Awards</small></summary><div id=rules class="small mt-2"></div></details></div>`,
      i() {
        const pg = pagerState();
        let tab = (location.hash || '#latin').slice(1);
        if (!['latin', 'deans'].includes(tab)) tab = 'latin';
        $('#ft').innerHTML = TERMS.slice()
          .reverse()
          .map(t => `<option value=${t.id}>${esc(t.name)}</option>`)
          .join('');
        const RULES = {
          latin: `<p class=mb-1><b>GWA</b> (all recorded semesters; NSTP not counted): ${HONORS_RULES.bands.map(b => `${b[0]} ${f2(b[1])}–${f2(b[2])}`).join(' · ')}.</p><p class=mb-1><b>Minimum grade</b> (no grade lower than): ${Object.entries(
            HONORS_RULES.maintain
          )
            .map(([k, v]) => `${k} ${f2(v)}`)
            .join(
              ' · '
            )}.</p><p class=mb-1><b>Also required:</b> NSTP passed; no major violation from 1st to 4th year; complete Certificate of Grades, 1st to 4th year.</p><p class=mb-0><b>Approval:</b> the Registrar lists the candidates, the College Dean recommends, the Registrar and the Deans deliberate, and the University Council conducts the final deliberation.</p>`,
          deans: `<p class=mb-1><b>Qualifications:</b> resident of PLMun for one year; 2nd- to 4th-year student; no grade lower than 1.75 in major subjects and no Incomplete grades; full load; full-time student with no derogatory record in the Guidance Office.</p><p class=mb-1><b>Requirements:</b> recommendation letter from former professors, the required GPA, and a Certificate of Good Moral Character.</p><p class=mb-0>The required GPA is not stated in the Student Handbook, and the system does not record major subjects, INC grades or Guidance records, so these stay <b>Pending verification</b>. Screened per semester from the grades recorded for that semester.</p>`,
        };
        const CFG = {
          latin: {
            pop: s => s.yr == HONORS_RULES.screenYear,
            ev: s => evaluateHonors(s),
            scope: 'graduating (4th-year) students',
          },
          deans: {
            pop: s => DEANS_RULES.years.includes(+s.yr),
            ev: s => evaluateDeansList(s, $('#ft').value),
            scope: '2nd- to 4th-year students',
          },
        };
        const draw = () => {
          const C = CFG[tab];
          $$('[data-t]').forEach(a => {
            a.classList.toggle('active', a.dataset.t == tab);
            a.setAttribute('aria-selected', a.dataset.t == tab);
          });
          $('#ftw').style.display = tab == 'deans' ? '' : 'none';
          $('#fcw').style.display = tab == 'latin' ? '' : 'none';
          $('#rules').innerHTML = RULES[tab];
          const pop = S.filter(C.pop),
            all = pop.map(C.ev),
            inScope = all.filter(e => e.key != 'scope'),
            k = x => all.filter(e => e.key == x).length;
          fillSelect('fd', progPairs(pop), 'All programs');
          fillSelect(
            'fs',
            Object.keys(STATUS)
              .filter(x => x != 'scope' || tab == 'deans')
              .map(x => [x, statusOf({ award: tab == 'latin' ? 'latin' : 'other', key: x })[0]]),
            'All results'
          );
          fillSelect(
            'fc',
            HONORS_RULES.bands.map(b => [b[0], b[0]]),
            'All categories'
          );
          const cand = all.filter(e => e.key == 'candidate');
          $('#hc').innerHTML =
            tab == 'latin'
              ? kpi('people', 'Graduating students screened', all.length) +
                kpi(
                  'award',
                  'Preliminary candidates',
                  k('candidate'),
                  `Summa ${cand.filter(e => e.category == 'Summa Cum Laude').length} · Magna ${cand.filter(e => e.category == 'Magna Cum Laude').length} · Cum Laude ${cand.filter(e => e.category == 'Cum Laude').length}`
                ) +
                kpi('exclamation-circle', 'Needs review', k('review'), 'Missing terms or NSTP') +
                kpi('dash-circle', 'Does not meet criteria', k('notmet'))
              : kpi('people', 'Students screened', inScope.length, esc(termName($('#ft').value))) +
                kpi('award', 'Meet recorded criteria', k('candidate'), 'All grades 1.75 or better') +
                kpi('exclamation-circle', 'Needs review', k('review'), 'Major subjects to confirm') +
                kpi('calendar-x', 'No grades this semester', all.filter(e => e.key == 'scope').length);
          const q = $('#q').value.trim().toLowerCase(),
            fd = $('#fd').value,
            fs = $('#fs').value,
            fc = $('#fc').value;
          const r = all.filter(
            e =>
              (!q || e.s.name.toLowerCase().includes(q) || String(e.s.num || '').toLowerCase().includes(q) || String(e.s.id).includes(q)) &&
              (!fd || e.s.prog == fd) &&
              (!fs || e.key == fs) &&
              (tab != 'latin' || !fc || e.category == fc)
          );
          const ORD = { candidate: 0, review: 1, notmet: 2, scope: 3 },
            val = e => e.gwa ?? 9;
          r.sort((a, b) => ORD[a.key] - ORD[b.key] || val(a) - val(b) || a.s.name.localeCompare(b.s.name));
          $('#cnt').textContent = pop.length ? `${r.length} of ${pop.length} ${C.scope}` : '';
          const rows = pageRows(r, pg);   // only the current page is drawn
          const det = e =>
              `<button class="btn btn-sm btn-o v" data-id=${e.s.id}><i class="bi bi-list-check"></i> Details</button>`,
            reason = e => `<div class=reason>${esc(e.summary)}</div>`;
          $('#tb').innerHTML = !pop.length
            ? empty('people', `No ${C.scope} are recorded.`)
            : !r.length
              ? empty(
                  'search',
                  'No students match your search or filters.',
                  '<button class="btn btn-o" id=clr2>Clear filters</button>'
                )
              : tab == 'latin'
                ? tbl(
                    ['Student number', 'Name', 'Program', 'GWA', 'Possible category', 'Result', 'Reason', ''],
                    rows.map(e => [
                      `<span class=text-nowrap>${esc(e.s.num)}</span>`,
                      `<b>${esc(e.s.name)}</b>`,
                      esc(progShort(e.s.prog)),
                      fx(e.gwa),
                      e.category ? esc(e.category) : '—',
                      ePill(e),
                      reason(e),
                      det(e),
                    ])
                  )
                : tbl(
                    ['Student number', 'Name', 'Program', 'Year level', 'Semester GWA', 'Units', 'Result', 'Reason', ''],
                    rows.map(e => [
                      `<span class=text-nowrap>${esc(e.s.num)}</span>`,
                      `<b>${esc(e.s.name)}</b>`,
                      esc(progShort(e.s.prog)),
                      yearLabel(e.s.yr),
                      fx(e.gwa),
                      e.units || '—',
                      ePill(e),
                      reason(e),
                      det(e),
                    ])
                  );
          $('#pgr').innerHTML = r.length ? pagerHtml(pg, r.length, 'Students') : '';
          bindPager($('#pgr'), pg, draw);
          $$('.v').forEach(b => (b.onclick = () => awardDetail(CFG[tab].ev(S.find(x => x.id == +b.dataset.id)))));
          const c2 = $('#clr2');
          if (c2) c2.onclick = clear;
        };
        const clear = () => {
          ['q', 'fd', 'fs', 'fc'].forEach(x => ($('#' + x).value = ''));
          pg.page = 1;
          draw();
        };
        $$('[data-t]').forEach(
          a =>
            (a.onclick = ev => {
              ev.preventDefault();
              tab = a.dataset.t;
              history.replaceState(null, '', '#' + tab);
              clear();
            })
        );
        ['q', 'fd', 'fs', 'fc', 'ft'].forEach(
          x =>
            ($('#' + x).oninput = () => {
              pg.page = 1;   // new search or filter: back to the first page
              draw();
            })
        );
        $('#clr').onclick = clear;
        draw();
      },
    };
  },

  // ---------------------------------------------------------------- Admin: Predictive Analytics
  analytics() {
    return {
      h: `<div class=note><i class="bi bi-info-circle"></i> Trends and estimates are calculated from the recorded semester GWAs with a straight-line fit. Estimates are not guaranteed outcomes, and the support indicator is a monitoring aid, not a judgment.</div>
<div class="row kpi-ledger" id=ac></div>
<div class="panel filter-panel"><div class="row g-2 align-items-center"><div class="col-12 col-sm"><label class=visually-hidden for=q>Search students</label><div class=search-box><svg class=search-ico viewBox="0 0 24 24" aria-hidden=true><circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/></svg><input id=q type=search class=form-control placeholder="Search name or student number" title="Search by student name or student number" autocomplete=off></div></div><div class=col-auto><button id=clr class="btn btn-o"><i class="bi bi-x-circle"></i> Clear</button></div></div><div class="row g-2 mt-0"><div class="col-6 col-md-4 col-xl"><select id=fd class=form-select aria-label=Program></select></div><div class="col-6 col-md-4 col-xl"><select id=fy class=form-select aria-label="Year level"></select></div><div class="col-6 col-md-4 col-xl"><div class="dropdown trend-pick"><button id=ft class="form-select text-start" type=button data-bs-toggle=dropdown data-bs-auto-close=outside aria-expanded=false aria-haspopup=true aria-label="Trend filter">All trends</button><div class="dropdown-menu trend-menu" role=group aria-label="Trends to include">${['Improving', 'Stable', 'Declining', ['Insufficient Data', 'Not enough data']]
          .map(t => (Array.isArray(t) ? t : [t, t]))
          .map(([v, l]) => `<label class="dropdown-item form-check"><input class=form-check-input type=checkbox name=ftc value="${v}"> ${l}</label>`)
          .join('')}<div class=dropdown-divider></div><button type=button class="btn btn-sm btn-o w-100" id=ftall>All trends</button></div></div></div><div class="col-6 col-md-4 col-xl"><select id=fr class=form-select aria-label="Support indicator"><option value="">All indicators</option><option value=needs>May need support</option><option value=ok>No flags</option><option value=insufficient>Not enough data</option></select></div><div class="col-12 col-md-8 col-xl-3"><select id=so class=form-select aria-label=Sort><option value=lb>Sort: latest GWA, best first</option><option value=lw>Sort: latest GWA, lowest first</option><option value=tw>Sort: declining first</option><option value=na>Sort: name</option></select></div></div></div>
<div class="row kpi-ledger" id=sc hidden></div>
<div class="row g-3"><div class="col-lg-8 col-xl-9"><div class=panel><div class="chart-head d-flex justify-content-between flex-wrap gap-2"><div><b id=ct>Average GWA by trend group</b><small id=cst>Filtered students</small></div><div class="d-flex flex-wrap gap-2"><label class=visually-hidden for=cg>Chart view</label><select id=cg class="form-select form-select-sm w-auto"><option value="">Overall, Major and Minor</option><option value=yr>Compare year levels</option></select><label class=visually-hidden for=cs>Student</label><select id=cs class="form-select form-select-sm w-auto" style="max-width:260px"></select></div></div><div class=chart-box style="height:360px"><canvas id=c1 role=img aria-label="GWA trend chart"></canvas></div><div id=cn class="small text-muted mt-2"></div><div id=cf></div><div id=cv></div></div></div>
<div class="col-lg-4 col-xl-3" id=w2></div></div>
<div class=panel><b>Records by year level</b><small class="d-block text-muted">Filtered students. A trend needs at least ${ANALYTICS.minTerms} graded semesters; students with fewer still show their actual GWAs.</small><div id=yc class="mt-2 dense"></div></div>
<div class=panel><b>Student analysis</b><div id=tb class="mt-2 dense"></div></div>
<div class=panel><details><summary><b>How trends and estimates are calculated</b></summary><div id=rules class="small mt-2"></div></details></div>`,
      i() {
        const C = ANALYTICS;
        // Trend filter: several trends can be ticked; none ticked = all trends. The button shows the choice.
        const pickedTrends = () => {
          const v = $$('input[name=ftc]:checked').map(c => c.value);
          $('#ft').textContent = v.length ? v.map(trendText).join(', ') : 'All trends';
          return v;
        };
        const setTrends = list => $$('input[name=ftc]').forEach(c => (c.checked = list.includes(c.value)));
        $('#w2').innerHTML = chartPanel('c2', 'Trend summary', 'Filtered students (overall GWA)', 360);
        $('#rules').innerHTML =
          `<p class=mb-1><b>Semester GWA</b>: the units-weighted average of the semester's counted subjects (NSTP not counted). A lower GWA means better performance.</p><p class=mb-1><b>Major and Minor GWA</b>: the same units-weighted average, using only the semester's Major subjects or only its Minor subjects. A semester without subjects of that kind has no value (a gap in the chart). Each has its own trend, calculated the same way.</p><p class=mb-1><b>Graph</b>: with no student chosen, each point is the average of the semester GWAs of the students who match <i>all</i> the filters (search, program, year level, trend, indicator) and have grades in that semester. The Trend filter decides which students are included; the legend only shows or hides the Overall, Major and Minor lines.</p><p class=mb-1><b>Compare year levels</b>: one line per year level (1st to 4th year), each point the average semester GWA of that year level's filtered students with grades in that semester. A year level without graded semesters has no line; the table <i>Records by year level</i> shows why.</p><p class=mb-1><b>Recommended academic focus</b> (from the Major and Minor trends):</p><ul class=mb-1><li>Both declining: <i>Major and Minor</i>.</li><li>Only Major declining: <i>Major Subjects</i>.</li><li>Only Minor declining: <i>Minor Subjects</i>.</li><li>Neither declining: <i>Maintain Performance</i>. If the overall trend still declines, the label is <i>Monitor Overall GWA</i>.</li><li>Fewer than ${C.minTerms} graded semesters in either category: <i>Insufficient Data</i>, with no category-specific recommendation.</li></ul><p class=mb-1>It is a suggestion for monitoring, not a diagnosis.</p><p class=mb-1><b>Trend</b>: a straight line is fitted through the semester GWAs. A change of more than ${C.flat.toFixed(2)} per semester is <i>Improving</i> (GWA falling) or <i>Declining</i> (GWA rising); otherwise <i>Stable</i>. At least ${C.minTerms} graded semesters are needed.</p><p class=mb-1><b>Estimate</b>: the same line extended one semester, kept within 1.00–5.00. It is an estimate, not a guaranteed result.</p><p class=mb-0><b>May need support</b> when the trend is declining, the latest GWA is above ${C.watchGwa.toFixed(2)}, or a 5.00 grade was recorded in the latest semester. These monitoring settings are set in the system and are not university policy.</p>`;
        const cmp = (f, d) => (a, b) => {
          const x = f(a),
            y = f(b);
          return x == null && y == null ? 0 : x == null ? 1 : y == null ? -1 : (x - y) * d;
        };
        const SORT = {
          lb: cmp(a => a.latest && a.latest.gwa, 1),
          lw: cmp(a => a.latest && a.latest.gwa, -1),
          tw: (a, b) => (A_ORDER[b.trend] ?? -1) - (A_ORDER[a.trend] ?? -1) || a.s.name.localeCompare(b.s.name),
          na: (a, b) => a.s.name.localeCompare(b.s.name),
        };
        const draw = () => {
          fillSelect('fd', progPairs(S), 'All programs');
          fillSelect('fy', yearPairs(S), 'All year levels');
          const all = S.map(analyzeStudent),
            q = $('#q').value.trim().toLowerCase(),
            fd = $('#fd').value,
            fy = $('#fy').value,
            ft = pickedTrends(),   // [] = all trends
            fr = $('#fr').value;
          const r = all
            .filter(
              a =>
                (!q || a.s.name.toLowerCase().includes(q) || String(a.s.num || '').toLowerCase().includes(q) || String(a.s.id) == q) &&
                (!fd || a.s.prog == fd) &&
                (!fy || a.s.yr == fy) &&
                (!ft.length || ft.includes(a.trend)) &&
                (!fr || a.status == fr)
            )
            .sort(SORT[$('#so').value]);
          const n = t => r.filter(a => a.trend == t).length,
            need = r.filter(a => a.status == 'needs').length;
          $('#ac').innerHTML =
            kpi('people', 'Students analyzed', r.length, `${n('Insufficient Data')} without enough data`) +
            kpi('graph-down-arrow', 'Improving', n('Improving'), 'GWA falling') +
            kpi('dash-lg', 'Stable', n('Stable')) +
            kpi('graph-up-arrow', 'Declining', n('Declining'), 'GWA rising') +
            kpi('life-preserver', 'May need support', need);
          const cs = $('#cs'),
            keep = cs.value;
          cs.innerHTML =
            '<option value="">All filtered students</option>' +
            r
              .filter(a => a.terms)
              .map(a => `<option value=${a.s.id}>${esc(a.s.name)} (${esc(a.s.num)})</option>`)
              .join('');
          cs.value = r.some(a => a.s.id == keep) ? keep : '';
          clearCharts();
          const one = cs.value ? all.find(a => a.s.id == cs.value) : null;
          $('#cg').disabled = !!one;   // the year-level comparison is a group view
          $('#yc').innerHTML = tbl(
            ['Year level', 'Students', 'With grades', 'Graded semesters', 'With a trend', 'Note'],
            yearLevelCoverage(r).map(c => [
              yearLabel(c.yr),
              c.students,
              c.withGrades,
              c.minTerms == null ? '—' : c.minTerms == c.maxTerms ? c.minTerms : `${c.minTerms}–${c.maxTerms}`,
              c.withTrend,
              `<small class=text-muted>${
                !c.students
                  ? 'No students in this selection.'
                  : !c.withGrades
                    ? 'No graded semesters recorded yet.'
                    : c.withTrend < c.withGrades
                      ? `${c.withGrades - c.withTrend} with fewer than ${ANALYTICS.minTerms} graded semesters (no trend yet).`
                      : 'All students with grades have a trend.'
              }</small>`,
            ])
          );
          $('#sc').hidden = !one;
          $('#sc').innerHTML = one ? trioCards(one) : '';
          $('#cv').innerHTML = one ? trioValues(one) : '';
          $('#cf').innerHTML = one ? focusBox(one) : '';
          if (one) {
            $('#ct').textContent = 'Academic performance trend: ' + one.s.name;
            $('#cst').textContent = `Overall, Major and Minor GWA · ${one.terms} graded semester${one.terms == 1 ? '' : 's'} · lower is better`;
            trioChart('c1', one);
            $('#cn').textContent =
              one.forecast == null
                ? 'Not enough graded semesters for an overall estimate. Click a legend item to show or hide a line.'
                : `Dashed navy line: estimated overall GWA for ${one.nextName} (${fx(one.forecast)}); estimates are not guaranteed results. Click a legend item to show or hide a line.`;
          } else if ($('#cg').value == 'yr') {
            // Year-level comparison: one Overall GWA line per year level (only year levels with graded semesters).
            const yl = yearLevelAverages(r.map(a => a.s)),
              YC = { 1: PAL.steel, 2: PAL.gold, 3: PAL.green, 4: PAL.navy },
              base = termAverages([]);
            $('#ct').textContent = 'Average GWA by year level';
            $('#cst').textContent = 'Overall GWA per semester for each year level · filtered students · lower is better';
            if (yl.length) {
              gwaLine(
                'c1',
                base.map(x => x.short),
                yl.map(y => ({
                  label: yearLabel(y.yr),
                  data: y.terms.map(x => (x.avg == null ? null : r2(x.avg))),
                  borderColor: YC[y.yr],
                  backgroundColor: YC[y.yr],
                  tension: 0,
                  spanGaps: false,
                })),
                { byTerm: true, titles: base.map(x => x.name) }
              );
              $('#cn').textContent = `Lines shown: ${yl.map(y => yearLabel(y.yr)).join(', ')}. A year level without graded semesters has no line (see Records by year level). Click a legend item to show or hide a line.`;
            } else {
              noData('c1', r.length ? 'The students in this selection have no graded semesters yet.' : 'No students match this selection.');
              $('#cn').textContent = '';
            }
          } else {
            // Group graph: the filtered students only (search, program, year level, TREND and indicator filters),
            // averaged per semester for Overall, Major and Minor (termAverages, the same averaging as the Dashboard).
            const ta = termAverages(r.map(a => a.s)),
              val = k => ta.map(x => (x[k] == null ? null : r2(x[k]))),
              cd = { labels: ta.map(x => x.short), titles: ta.map(x => x.name), actual: val('avg'), major: val('major'), minor: val('minor'), estimate: null };
            const withGrades = r.filter(a => a.terms).length,
              tl = ft.length ? ft.map(trendText).join(', ') : 'all trends';
            $('#ct').textContent = 'Academic performance trend: filtered students';
            $('#cst').textContent = `Average Overall, Major and Minor GWA per semester · ${withGrades} student${withGrades == 1 ? '' : 's'} with grades (${tl}) · lower is better`;
            if (cd.actual.some(x => x != null)) {
              gwaLine('c1', cd.labels, trioDatasets(cd), { values: true, byTerm: true, titles: cd.titles, counts: ta.map(x => x.n) });
              $('#cn').textContent = 'Each point is the average of the semester GWAs of the filtered students with grades in that semester. Choose a student above to see one student. Click a legend item to show or hide a line.';
            } else {
              noData('c1', r.length ? 'The students in this selection have no graded semesters yet.' : 'No students match this selection.');
              $('#cn').textContent = '';
            }
          }
          if (r.length)
            hbar(
              'c2',
              ['Improving', 'Stable', 'Declining', 'Not enough data'],
              [n('Improving'), n('Stable'), n('Declining'), n('Insufficient Data')],
              [PAL.green, PAL.steel, PAL.gold, PAL.stone]
            );
          else noData('c2', 'No students in this selection.');
          $('#tb').innerHTML = !S.length
            ? empty('people', 'No students recorded yet.')
            : !r.length
              ? empty(
                  'search',
                  'No students match your search or filters.',
                  '<button class="btn btn-o" id=clr2>Clear filters</button>'
                )
              : tbl(
                  [
                    'Student',
                    'Program',
                    'Year level',
                    'Latest overall GWA',
                    'Overall trend',
                    'Estimated next GWA',
                    'Support indicator',
                    'Reason',
                    'Recommended academic focus',
                    '',
                  ],
                  r.map(a => [
                    `<b>${esc(a.s.name)}</b><br><small class=text-muted>${esc(a.s.num)}</small>`,
                    esc(progShort(a.s.prog)),
                    yearLabel(a.s.yr),
                    fx(a.latest && a.latest.gwa),
                    trendPill(a.trend),
                    a.forecast == null ? '<span class=text-muted>—</span>' : fx(a.forecast),
                    pill(SUPPORT[a.status][0], SUPPORT[a.status][1]),
                    `<div class=reason>${esc(a.rs)}</div>`,
                    focusPill(academicFocus(a)),
                    `<button class="btn btn-sm btn-o v" data-id=${a.s.id}><i class="bi bi-eye"></i> View</button>`,
                  ])
                );
          $$('.v').forEach(b => (b.onclick = () => detail(+b.dataset.id)));
          const c2 = $('#clr2');
          if (c2) c2.onclick = clear;
        };
        const clear = () => {
          ['q', 'fd', 'fy', 'fr', 'cs', 'cg'].forEach(x => ($('#' + x).value = ''));
          setTrends([]);
          $('#so').value = 'lb';
          draw();
        };
        const detail = id => {
          const s = S.find(x => x.id == id),
            a = analyzeStudent(s),
            hist = a.series.filter(x => x.gwa != null);
          modal(
            `Academic trend: ${s.name}`,
            `<div class=row><div class=col-md-6><p class=mb-1><b>${esc(s.name)}</b> (${esc(s.num)})<br>${esc(progName(s.prog))} · ${yearLabel(s.yr)}</p></div><div class=col-md-6><p class=mb-1>Trend: ${trendPill(a.trend)} <small class=text-muted>Major ${trendText(a.major.trend)} · Minor ${trendText(a.minor.trend)}</small><br>Support indicator: ${pill(SUPPORT[a.status][0], SUPPORT[a.status][1])}</p></div></div>
  <b>Semester GWAs</b>${
    hist.length
      ? tbl(
          ['Semester', 'Subjects', 'GWA', 'Change', 'Major GWA', 'Minor GWA'],
          hist.map((x, k) => [
            esc(x.name),
            x.n,
            fx(x.gwa),
            k ? (x.gwa - hist[k - 1].gwa >= 0 ? '+' : '') + (x.gwa - hist[k - 1].gwa).toFixed(2) : '—',
            fx(x.majorGwa),
            fx(x.minorGwa),
          ])
        )
      : '<p class="small text-muted">No graded semesters yet.</p>'
  }
  <p class="small mt-2 mb-1"><b>Estimate:</b> ${a.forecast == null ? esc(a.reason) : `${fx(a.forecast)} for ${esc(a.nextName)}, which suggests ${a.direction} compared with the latest GWA (${fx(a.latest.gwa)}). The slope is ${a.slope >= 0 ? '+' : ''}${a.slope.toFixed(3)} per semester.${a.clamped ? ' The estimate was limited to the grading scale.' : ''}`}</p>
  ${focusBox(a)}
  ${a.flags.length ? `<p class="small mb-1"><b>Why support may be needed:</b></p><ul class=small>${a.flags.map(f => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}<p class="small mb-0"><b>Suggested action:</b> ${esc(a.ss)}</p>
  <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mt-3"><small class=text-muted>Estimates are not guaranteed results.</small><span><button class="btn btn-o btn-sm" id=sh ${a.terms ? '' : 'disabled'}>Show in chart</button> <a class="btn btn-p btn-sm" href="academic-records.php?id=${s.id}">Academic records</a></span></div>`
          );
          $('#sh').onclick = () => {
            clear();
            $('#cs').value = String(id);
            draw();
            hideModal();
            $('#c1').scrollIntoView({ behavior: 'smooth', block: 'center' });
          };
        };
        ['q', 'fd', 'fy', 'fr', 'so', 'cs', 'cg'].forEach(x => ($('#' + x).oninput = draw));
        $$('input[name=ftc]').forEach(c => (c.onchange = draw));
        $('#ftall').onclick = () => {
          setTrends([]);
          draw();
        };
        $('#clr').onclick = clear;
        draw();
      },
    };
  },

  // ---------------------------------------------------------------- Admin: Co-Curricular Activities
  cocurricular() {
    if (!CO.ready) return { h: coUnavailable() };
    return {
      h: `<div class=note><i class="bi bi-info-circle"></i> ${CO_OFFICIAL_PROCESS}<br>${CO_AEI_RECORD}</div><ul class="nav nav-tabs mb-3" role=tablist><li class=nav-item role=presentation><a href=# id=t1 class="nav-link active" role=tab>All activities</a></li><li class=nav-item role=presentation><a href=# id=t2 class=nav-link role=tab>By student</a></li></ul><div id=msg></div><div id=v1></div><div id=v2 hidden></div>`,
      i() {
        const pg = pagerState(),
          qs = new URLSearchParams(location.search);
        let cur = +qs.get('id') || (S[0] ? S[0].id : 0);
        $('#v1').innerHTML =
          `<div class="row kpi-ledger" id=cc></div><div class=panel><div class="row g-2 mb-2"><div class=col-md><label class=visually-hidden for=q>Search</label><input id=q class=form-control placeholder="Search student, activity or organization" title="Search by student name, student number, activity or organization"></div><div class=col-auto><button id=cats class="btn btn-o"><i class="bi bi-tags"></i> Categories</button></div><div class=col-auto><button id=add class="btn btn-p"><i class="bi bi-plus-lg"></i> Add activity</button></div></div>
 <div class="row g-2 mb-3"><div class="col-6 col-md-auto"><select id=fv class=form-select aria-label=Status></select></div><div class="col-6 col-md-auto"><select id=fc class=form-select aria-label=Category></select></div><div class="col-12 col-sm-6 col-md-auto"><select id=fy class=form-select aria-label="Academic year"></select></div><div class="col-6 col-md-auto"><select id=fp class=form-select aria-label=Program></select></div><div class=col-auto><button id=clr class="btn btn-o"><i class="bi bi-x-circle"></i> Clear</button></div></div>
 <div id=tb class=dense></div><div id=pgr></div></div>`;
        const bind = () => {
          $$('.av').forEach(b => (b.onclick = () => view(+b.dataset.a)));
          $$('.ae').forEach(
            b =>
              (b.onclick = () =>
                activityForm(
                  ACTS.find(a => a.aid == +b.dataset.a),
                  null,
                  done
                ))
          );
          $$('.ad').forEach(b => (b.onclick = () => del(+b.dataset.a)));
        };
        const drawList = () => {
          fillSelect(
            'fv',
            Object.keys(VERIFY).map(v => [v, v == 'Submitted' ? 'Submitted (awaiting verification)' : v]),
            'All statuses'
          );
          fillSelect(
            'fc',
            CATS.map(c => [c, c]),
            'All categories'
          );
          fillSelect(
            'fy',
            [...new Set(ACTS.map(a => a.year))]
              .sort()
              .reverse()
              .map(y => [y, 'AY ' + y]),
            'All academic years'
          );
          fillSelect('fp', progPairs(S), 'All programs');
          const q = $('#q').value.trim().toLowerCase(),
            fv = $('#fv').value,
            fc = $('#fc').value,
            fy = $('#fy').value,
            fp = $('#fp').value,
            prog = sid => (S.find(s => s.id == sid) || {}).prog;
          const r = ACTS.filter(
            a =>
              (!q ||
                String(a.sid).includes(q) ||
                studentName(a.sid).toLowerCase().includes(q) ||
                String((S.find(s => s.id == a.sid) || {}).num || '').toLowerCase().includes(q) ||
                a.title.toLowerCase().includes(q) ||
                (a.org || '').toLowerCase().includes(q)) &&
              (!fv || a.ver == fv) &&
              (!fc || a.cat == fc) &&
              (!fy || a.year == fy) &&
              (!fp || prog(a.sid) == fp)
          );
          r.sort(
            (a, b) =>
              (a.ver == 'Submitted' ? 0 : 1) - (b.ver == 'Submitted' ? 0 : 1) ||
              b.year.localeCompare(a.year) ||
              b.aid - a.aid
          );
          const n = v => r.filter(a => a.ver == v).length;
          $('#cc').innerHTML =
            kpi('list-check', 'Activities', r.length) +
            kpi('patch-check', 'Verified', n('Verified'), 'Counted in summaries') +
            kpi('hourglass-split', 'Submitted', n('Submitted'), 'Awaiting verification') +
            kpi('x-octagon', 'Rejected', n('Rejected'));
          $('#tb').innerHTML = !ACTS.length
            ? empty(
                'person-badge',
                'No activities recorded yet.',
                '<small>Use Add activity, or ask students to submit their activities.</small>'
              )
            : !r.length
              ? empty(
                  'search',
                  'No activities match your search or filters.',
                  '<button class="btn btn-o" id=clr2>Clear filters</button>'
                )
              : actTable(pageRows(r, pg), { student: true, admin: true });
          $('#pgr').innerHTML = pagerHtml(pg, r.length, 'Activities');
          bindPager($('#pgr'), pg, drawList);
          const c2 = $('#clr2');
          if (c2) c2.onclick = clear;
          bind();
        };
        // By student: a compact student directory (each row is one button). With an empty search box every student is listed (sorted by
        // name, one page at a time); typing filters the same list by student name or student number. Choosing a student
        // (click or tap anywhere on the row; Enter or Space on the keyboard) redraws only the profile below (#sp), which is the same profile as before.
        const pickLabel = x => `${esc(x.name)} · ${esc(x.num || '—')} · ${esc(progShort(x.prog))}`;
        const norm = t => String(t || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        const spg = { page: 1, size: PAGE_SIZES[0] };   // directory pages (10 rows by default; 25, 50 or 100 can be chosen)
        const drawPicker = () => {
          $('#v2').innerHTML = `<section class="panel stu-dir" aria-labelledby=sdh><div class=stu-dir-head><h2 id=sdh class=stu-dir-title>Student records</h2><span id=ssn class=stu-dir-count aria-live=polite></span></div><div class=stu-find><label class=visually-hidden for=ss>Search students by name or student number</label><div class=search-box><svg class=search-ico viewBox="0 0 24 24" aria-hidden=true><circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/></svg><input id=ss type=search class=form-control placeholder="Search name or student number" autocomplete=off aria-controls=ssl aria-describedby=ssn></div></div><div class=stu-list><div class=stu-head aria-hidden=true><span>Student name</span><span>Student number</span><span>Program</span><span>Year level</span><span></span></div><div id=ssl role=list aria-label=Students></div></div><div id=sspg></div></section><div class=stu-cur><span id=sscur></span><button id=add2 class="btn btn-p btn-sm"><i class="bi bi-plus-lg"></i> Add activity for this student</button></div><div id=sp></div>`;
          const inp = $('#ss');
          // open on the page that contains the current student (when the list is not filtered)
          const at = [...S].sort((a, b) => a.name.localeCompare(b.name)).findIndex(x => x.id == cur);
          if (at >= 0) spg.page = Math.floor(at / spg.size) + 1;
          inp.oninput = () => {
            spg.page = 1;
            drawList2();
          };
          inp.onkeydown = e => {
            if (e.key == 'ArrowDown') {
              const o = $('#ssl [data-s]');
              if (o) {
                e.preventDefault();
                o.focus();
              }
            } else if (e.key == 'Enter') {
              e.preventDefault();
              const all = $$('#ssl [data-s]');
              if (all.length == 1) all[0].click();   // a single match: Enter chooses it
            } else if (e.key == 'Escape' && inp.value) {
              e.preventDefault();
              inp.value = '';
              spg.page = 1;
              drawList2();
            }
          };
          // Up/Down (and Home/End) move between the rows of the current page; Enter or Space chooses (each row is a native button)
          $('#ssl').onkeydown = e => {
            const all = $$('#ssl [data-s]'),
              k = all.indexOf(document.activeElement);
            if (k < 0) return;
            const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
            if (e.key == 'Home' || e.key == 'End') {
              e.preventDefault();
              all[e.key == 'Home' ? 0 : all.length - 1].focus();
            } else if (step) {
              e.preventDefault();
              if (k + step < 0) inp.focus();
              else if (all[k + step]) all[k + step].focus();
            }
          };
          $('#ssl').onclick = e => {
            const o = e.target.closest('[data-s]');
            if (!o) return;
            cur = +o.dataset.s;
            drawList2();
            drawProfile();
            const again = $(`#ssl [data-s="${cur}"]`);
            if (again) again.focus({ preventScroll: true });   // keyboard users keep their place in the list
          };
          $('#add2').onclick = () => activityForm(null, cur, done);
        };
        const drawList2 = () => {
          const raw = $('#ss').value.trim(),
            q = raw.toLowerCase(),
            nq = norm(raw);
          const list = [...S]
            .filter(
              x =>
                !q ||
                x.name.toLowerCase().includes(q) ||
                `${x.first || ''} ${x.middle || ''} ${x.last || ''}`.toLowerCase().replace(/\s+/g, ' ').includes(q) ||
                `${x.first || ''} ${x.last || ''}`.toLowerCase().includes(q) ||
                (nq !== '' && norm(x.num).includes(nq))
            )
            .sort((a, b) => a.name.localeCompare(b.name));
          const rows = pageRows(list, spg);
          $('#ssn').textContent = q
            ? `${fmtInt(list.length)} of ${fmtInt(S.length)} students match “${raw}”`
            : `${fmtInt(S.length)} students`;
          $('#ssl').innerHTML = list.length
            ? rows
                .map(x => {
                  const on = x.id == cur;
                  return `<div role=listitem><button type=button class="stu-row${on ? ' sel' : ''}" data-s=${x.id}${on ? ' aria-current=true' : ''} aria-label="${esc(x.name)}, ${esc(x.num || 'no student number')}, ${esc(progShort(x.prog))}, ${yearLabel(x.yr)}${on ? ', selected' : ''}"><span class=stu-n>${esc(x.name)}</span><span class=stu-no>${esc(x.num || '—')}</span><span class=stu-pg>${esc(progShort(x.prog))}</span><span class=stu-yr>${yearLabel(x.yr)}</span><span class=stu-end aria-hidden=true>${on ? '<span class=stu-tag>Selected</span>' : ''}<svg class=stu-chev viewBox="0 0 16 16"><path d="M6 3.5 10.5 8 6 12.5"/></svg></span></button></div>`;
                })
                .join('')
            : `<div class="stu-none text-muted">No students match “${esc(raw)}”. Check the spelling or the student number. <button type=button class="btn btn-link btn-sm p-0 align-baseline" id=ssclr>Show all students</button></div>`;
          const c = $('#ssclr');
          if (c)
            c.onclick = () => {
              $('#ss').value = '';
              spg.page = 1;
              drawList2();
              $('#ss').focus();
            };
          $('#sspg').innerHTML = pagerHtml(spg, list.length, 'Students');
          bindPager($('#sspg'), spg, drawList2);
        };
        const drawProfile = () => {
          const s = S.find(x => x.id == cur) || S[0];
          cur = s.id;
          $('#sscur').innerHTML = `Showing: <b>${pickLabel(s)}</b>`;
          const sm = coSummary(s.id);
          $('#sp').innerHTML = `<div class="row g-3"><div class=col-lg-4><div class="panel h-100">${profileCard(s)}${coFacts(s, sm)}</div></div><div class=col-lg-8>${groupCards(sm)}<div class=panel><b>Activities</b><div class="dense mt-2">${actTable(
            actsOf(s.id).sort((a, b) => b.year.localeCompare(a.year)),
            { admin: true }
          )}</div></div></div></div>`;
          bind();
        };
        const drawStudent = () => {
          if (!S.length) {
            $('#v2').innerHTML = '<div class="panel text-muted">No students recorded yet.</div>';
            return;
          }
          if (!$('#ss')) drawPicker();
          drawList2();
          drawProfile();
        };
        const done = m => {
          drawList();
          drawStudent();
          flash(esc(m));
        };
        const clear = () => {
          ['q', 'fc', 'fy', 'fv', 'fp'].forEach(x => ($('#' + x).value = ''));
          pg.page = 1;
          drawList();
        };
        const view = aid => {
          const a = ACTS.find(x => x.aid == aid);
          if (!a) return;
          modal(
            'Activity details',
            actDetail(a) +
              `<hr><form id=rf><label class=form-label for=rr>Review remarks <small class=text-muted>(optional; shown to the student)</small></label><textarea id=rr class=form-control rows=2 maxlength=200>${esc(a.remarks || '')}</textarea><div id=re></div>
  <div class="d-flex flex-wrap gap-2 mt-3">${a.ver != 'Verified' ? '<button type=button class="btn btn-p btn-sm sv" data-v=Verified><i class="bi bi-patch-check"></i> Verify</button>' : ''}${a.ver != 'Rejected' ? '<button type=button class="btn btn-o btn-sm sv text-danger" data-v=Rejected><i class="bi bi-x-octagon"></i> Reject</button>' : ''}${a.ver != 'Submitted' ? '<button type=button class="btn btn-o btn-sm sv" data-v=Submitted>Return to Submitted</button>' : ''}<span class=ms-auto><button type=button class="btn btn-o btn-sm" id=ve><i class="bi bi-pencil"></i> Edit</button></span></div></form>`
          );
          $$('.sv').forEach(
            b =>
              (b.onclick = () => {
                b.disabled = true;
                post(AUTH.urls.activities, { action: 'set_status', aid, status: b.dataset.v, remarks: $('#rr').value }, [b, 'Saving...'])
                  .then(j => {
                    hideModal();
                    done(j.message);
                  })
                  .catch(x => {
                    b.disabled = false;
                    $('#re').innerHTML = `<div class="alert alert-danger py-2 small mt-2">${errList(x)}</div>`;
                  });
              })
          );
          $('#ve').onclick = () => activityForm(a, null, done);
        };
        const del = aid => {
          const a = ACTS.find(x => x.aid == aid);
          if (a && confirm(`Delete “${actTitle(a)}” for ${studentName(a.sid)}? This cannot be undone.`))
            post(AUTH.urls.activities, { action: 'delete', aid })
              .then(j => done(j.message))
              .catch(x => flash(errList(x), 'danger'));
        };
        const cats = () => {
          const use = c => ACTS.filter(a => a.cat == c).length;
          modal(
            'Activity categories',
            `<p class=small>Categories are used by the activity form, the filters and the reports. A category in use, and “Other”, cannot be removed.</p><div id=ce></div>${tbl(
              ['Category', 'Activities', ''],
              CATS.map(c => [
                esc(c),
                use(c),
                c == 'Other' || use(c)
                  ? ''
                  : `<button class="btn btn-sm btn-o dc" data-c="${esc(c)}" aria-label="Remove ${esc(c)}"><i class="bi bi-trash"></i></button>`,
              ])
            )}
  <div class="input-group mt-3"><label class=visually-hidden for=nc>New category</label><input id=nc class=form-control placeholder="New category name" maxlength=40><button class="btn btn-p" id=acb>Add category</button></div>`,
            'md'
          );
          const run = (body, btn) =>
            post(AUTH.urls.activities, body, [btn, 'Saving...'])
              .then(() => {
                drawList();
                cats();
              })
              .catch(x => ($('#ce').innerHTML = `<div class="alert alert-danger py-2 small">${errList(x)}</div>`));
          $$('.dc').forEach(b => (b.onclick = () => run({ action: 'delete_category', name: b.dataset.c }, b)));
          $('#acb').onclick = () => run({ action: 'add_category', name: $('#nc').value }, $('#acb'));
        };
        const tab = n => {
          $('#v1').hidden = n != 1;
          $('#v2').hidden = n != 2;
          $('#t1').classList.toggle('active', n == 1);
          $('#t2').classList.toggle('active', n == 2);
        };
        $('#t1').onclick = e => {
          e.preventDefault();
          tab(1);
        };
        $('#t2').onclick = e => {
          e.preventDefault();
          tab(2);
        };
        ['q', 'fc', 'fy', 'fv', 'fp'].forEach(
          x =>
            ($('#' + x).oninput = () => {
              pg.page = 1;   // new search or filter: back to the first page
              drawList();
            })
        );
        $('#clr').onclick = clear;
        $('#add').onclick = () => activityForm(null, null, done);
        $('#cats').onclick = cats;
        drawList();
        if (qs.get('status') && VERIFY[qs.get('status')]) {
          $('#fv').value = qs.get('status');
          drawList();
        }
        drawStudent();
        if (qs.has('id')) tab(2);
      },
    };
  },

  // ---------------------------------------------------------------- Admin: Reports
  reports() {
    const SC = {
        candidate: 'Preliminary candidate / meets recorded criteria',
        review: 'Needs review',
        notmet: 'Does not meet criteria',
        scope: 'Not in screening scope',
      },
      yes = x => x,
      lab = e => statusOf(e)[0];
    const REP = {
      latin: {
        title: 'Latin Honors Screening (preliminary)',
        screen: true,
        cols: ['Student number', 'Name', 'Program', 'GWA', 'Possible category', 'Lowest grade', 'Result', 'Reason'],
        rows: (l, f) =>
          l
            .filter(s => s.yr == HONORS_RULES.screenYear)
            .map(evaluateHonors)
            .filter(e => !f || e.key == f)
            .map(e => [
              e.s.num,
              e.s.name,
              progShort(e.s.prog),
              fx(e.gwa),
              e.category || '—',
              fx(e.low),
              lab(e),
              e.summary,
            ]),
      },
      deans: {
        title: "Dean's List Screening (preliminary)",
        screen: true,
        term: true,
        cols: ['Student number', 'Name', 'Program', 'Year level', 'Semester GWA', 'Units', 'Result', 'Reason'],
        rows: (l, f, t) =>
          l
            .filter(s => DEANS_RULES.years.includes(+s.yr))
            .map(s => evaluateDeansList(s, t))
            .filter(e => e.key != 'scope' && (!f || e.key == f))
            .map(e => [
              e.s.num,
              e.s.name,
              progShort(e.s.prog),
              yearLabel(e.s.yr),
              fx(e.gwa),
              e.units,
              lab(e),
              e.summary,
            ]),
      },
      academic: {
        title: 'Student Academic Summary',
        cols: [
          'Student number',
          'Name',
          'Program',
          'Year level',
          'Latest GWA',
          'Trend',
          'Estimated next GWA',
          'Support indicator',
        ],
        rows: l =>
          l.map(s => {
            const a = analyzeStudent(s);
            return [
              s.num,
              s.name,
              progShort(s.prog),
              yearLabel(s.yr),
              fx(curGWA(s)),
              trendText(a.trend),
              a.forecast == null ? '—' : fx(a.forecast),
              SUPPORT[a.status][0],
            ];
          }),
      },
      cocurricular: {
        title: 'Co-Curricular Summary (verified activities)',
        cols: [
          'Student number',
          'Name',
          'Program',
          'Verified',
          'Leadership',
          'Organization',
          'Community',
          'Competitions',
          'Training',
          'Highest level',
        ],
        rows: l =>
          l.map(s => {
            const c = coSummary(s.id),
              g = c.groups;
            return [
              s.num,
              s.name,
              progShort(s.prog),
              c.verified,
              g.Leadership,
              g.Organization,
              g.Community,
              g.Competitions,
              g.Training,
              c.highest || '—',
            ];
          }),
      },
      activities: {
        title: 'Activity Verification List',
        cols: ['Activity ID', 'Student number', 'Student', 'Activity', 'Category', 'Level', 'Academic year', 'Status'],
        rows: l => {
          const ids = new Set(l.map(s => s.id));
          return ACTS.filter(a => ids.has(a.sid))
            .sort((a, b) => a.sid - b.sid || a.aid - b.aid)
            .map(a => [actId(a), (S.find(x => x.id == a.sid) || {}).num || '', studentName(a.sid), actTitle(a), a.cat, a.level, a.year, a.ver]);
        },
      },
    };
    const opts = [
      ['latin', 'Latin Honors screening'],
      ['deans', "Dean's List screening"],
      ['academic', 'Student academic summary'],
      ...(CO.ready
        ? [
            ['cocurricular', 'Co-curricular summary'],
            ['activities', 'Activity verification list'],
          ]
        : []),
    ];
    return {
      h: `<div class=panel><div class="row g-2 mb-3 noprint"><div class="col-12 col-md-auto"><label class=visually-hidden for=rtype>Report</label><select id=rtype class=form-select>${optList(opts)}</select></div><div class="col-6 col-md-auto" id=ftw><select id=ft class=form-select aria-label=Semester>${TERMS.slice()
        .reverse()
        .map(t => `<option value=${t.id}>${esc(t.name)}</option>`)
        .join(
          ''
        )}</select></div><div class="col-6 col-md-auto"><select id=fd class=form-select aria-label=Program></select></div><div class="col-6 col-md-auto"><select id=fy class=form-select aria-label="Year level"></select></div><div class="col-6 col-md-auto" id=fhw><select id=fh class=form-select aria-label=Result>${optList(
        Object.entries(SC).filter(([k]) => k != 'scope'),
        'All results'
      )}</select></div><div class="col-md text-md-end"><button id=ex class="btn btn-o"><i class="bi bi-filetype-csv"></i> Export CSV</button> <button id=pr class="btn btn-p"><i class="bi bi-printer"></i> Print</button></div></div>
 <div class=report-head><img src=assets/plmun-logo.png alt="" class=report-seal><div><small>Pamantasan ng Lungsod ng Muntinlupa · ${esc(TITLE.main)}</small><h5 id=rtitle class=mb-0></h5><small id=rsub class=text-muted></small></div></div><div id=rt class="dense mt-2"></div><p id=rfoot class="small text-muted mt-2 mb-0"></p></div>`,
      i() {
        const get = () => {
          const k = $('#rtype').value,
            R0 = REP[k],
            fd = $('#fd').value,
            fy = $('#fy').value,
            l = S.filter(s => (!fd || s.prog == fd) && (!fy || s.yr == fy));
          return { k, R0, rows: R0.rows(l, R0.screen ? $('#fh').value : '', $('#ft').value) };
        };
        const draw = () => {
          fillSelect('fd', progPairs(S), 'All programs');
          fillSelect('fy', yearPairs(S), 'All year levels');
          const { k, R0, rows } = get();
          $('#fhw').style.display = R0.screen ? '' : 'none';
          $('#ftw').style.display = R0.term ? '' : 'none';
          const fd = $('#fd').value,
            fy = $('#fy').value,
            scope = [
              fd ? progName(fd) : 'All programs',
              fy ? yearLabel(fy) : 'All year levels',
              R0.term ? termName($('#ft').value) : '',
            ]
              .filter(yes)
              .join(' · ');
          $('#rtitle').textContent = R0.title;
          $('#rsub').textContent =
            `${scope} · ${rows.length} ${k == 'activities' ? 'activities' : 'students'} · Generated ${new Date().toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' })}${DEMO ? ' · Demonstration data' : ''}`;
          $('#rt').innerHTML = rows.length
            ? tbl(
                R0.cols,
                // student numbers and activity IDs stay on one line (they would otherwise break at the hyphens)
                rows.map(r => r.map((c, i) => (/^(Student number|Activity ID)$/.test(R0.cols[i]) ? `<span class=text-nowrap>${esc(c)}</span>` : esc(c))))
              )
            : empty('file-earmark', 'No records match the selected report and filters.');
          $('#rfoot').textContent = R0.screen
            ? "Preliminary screening based on the records in the system. This is not an official list of awardees; requirements marked pending must be verified through the University's process."
            : k == 'cocurricular'
              ? 'Only activities verified in AEI are counted. This is not the official OSA evaluation (certificate portfolio and points).'
              : k == 'academic'
                ? 'Trends and estimates are calculated from the recorded semester GWAs and are not guaranteed outcomes.'
                : k == 'activities'
                  ? 'Statuses are AEI review statuses only. The official evaluation is the certificate portfolio submitted to OSA.'
                  : '';
        };
        ['rtype', 'fd', 'fy', 'fh', 'ft'].forEach(x => ($('#' + x).onchange = draw));
        $('#pr').onclick = () => window.print();
        $('#ex').onclick = () => {
          const { R0, rows } = get();
          if (!rows.length) return modal('Export CSV', 'There are no rows to export for this selection.', 'md');
          const q = v => '"' + String(v).replace(/"/g, '""') + '"';
          dl(
            R0.title
              .replace(/[^a-z0-9]+/gi, '_')
              .replace(/_+$/, '')
              .toLowerCase() + '.csv',
            [R0.cols, ...rows].map(r => r.map(q).join(',')).join('\r\n')
          );
        };
        draw();
      },
    };
  },

  // ---------------------------------------------------------------- Settings (Admin and Student)
  // ---------------------------------------------------------------- Registrar portal (READ-ONLY)
  // The Registrar pages only read the datasets the server sent (S, R, TERMS) and show them. They contain no form,
  // no Save/Edit/Archive button and never call a write endpoint. The server enforces this independently:
  // every write API requires the Admin role (includes/auth.php, require_api_access(ROLE_ADMIN)).
  // Archived students stay in S/R, so their academic history remains in the historical figures; the active student
  // counts and the student lists simply leave them out (or show them only when "Archived" is chosen).
  'p-students'() {
    return P['r-students']();   // same read-only profile view (the seven programs only are sent)
  },
  'p-records'() {
    return P['r-records']();   // same read-only subject records view, with a program filter
  },
  'p-reports'() {
    return P['r-reports']();   // same read-only semester reports and CSV export, with a program filter
  },
  'p-honors'() {
    return P.honors();         // preliminary screening (program filter; no actions)
  },
  'p-analytics'() {
    return P.analytics();      // predictive analytics (program filter; no actions)
  },
  'p-dashboard'() {
    return {
      h: `<section class=term-band aria-label="Overview"><div><h2>Overview</h2><p>Student population, academic performance and preliminary honors screening of the seven programs. Read-only.</p></div></section>
<div class="panel filter-panel"><div class="row g-2 align-items-center"><div class="col-12 col-md-auto"><select id=fd class=form-select aria-label=Program></select></div><div class=col-12 col-md><small class=text-muted id=scope></small></div></div></div>
<div id=kp class="row kpi-ledger"></div>
<div class="row g-3 dash-row"><div class=col-lg-6 id=w1></div><div class=col-lg-6 id=w2></div></div>
<div class="row g-3 dash-row"><div class=col-lg-7 id=w3></div><div class=col-lg-5 id=w4></div></div>
<div class=panel><div class=chart-head><b>Preliminary honors screening</b><small>Latest semester with grades · preliminary, not official awards</small></div><div id=hon></div></div>
<div class=panel><b>Program summary</b><div id=pt class=mt-2></div></div>
<p class="small text-muted mb-0">Lower GWA is better. Counts cover active (non-archived) students. Candidate counts are preliminary: they come from the recorded grades and the Student Handbook criteria, and the requirements AEI cannot verify stay pending. They are not official awards.</p>`,
      i() {
        fillSelect('fd', progPairs(S), 'All seven programs');
        const draw = () => {
          clearCharts();
          const prog = $('#fd').value,
            scoped = S.filter(x => !prog || x.prog == prog),
            active = scoped.filter(x => !x.archived),
            ids = new Set(scoped.map(x => x.id)),
            cnt = R.filter(r => ids.has(r.sid) && ALL_TERMS.some(t => t.id == r.tid) && counted(r)),
            st = executiveStats(active),
            gwas = active.map(curGWA).filter(x => x != null),
            withGrades = active.filter(x => latestTermOf(x.id)).length,
            hon = active.map(x => {
              const lt = latestTermOf(x.id);
              return { s: x, lat: evaluateHonors(x), dean: lt ? evaluateDeansList(x, lt.id) : null };
            }),
            latin = hon.filter(h => h.lat.key == 'candidate').length,
            deans = hon.filter(h => h.dean && h.dean.key == 'candidate').length,
            archived = scoped.length - active.length;
        $('#scope').textContent = prog ? `Showing ${progName(prog)} only` : 'Showing all seven programs';
        $('#kp').innerHTML =
          kpi('people', 'Active students', fmtInt(active.length), `${fmtInt(archived)} archived not included`) +
          kpi('journal-text', 'Average latest GWA', fx(st.avgGwa), `Major ${fx(st.avgMajor)} · Minor ${fx(st.avgMinor)}`) +
          kpi('trophy', "Dean's List candidates", fmtInt(deans), 'Latest semester with grades · preliminary') +
          kpi('award', 'Preliminary Latin Honors candidates', fmtInt(latin), 'From recorded grades · not an official award');
        $('#w1').innerHTML = chartPanel('c1', 'Student population by academic program', 'Active students per program', 250);
        const BANDS = [['1.00–1.50', x => x <= 1.5], ['1.51–2.00', x => x > 1.5 && x <= 2], ['2.01–2.50', x => x > 2 && x <= 2.5], ['2.51–3.00', x => x > 2.5 && x <= 3], ['Above 3.00', x => x > 3]];
        $('#w2').innerHTML = `<div class=panel><div class=chart-head><b>GWA summary</b><small>Latest semester GWA of active students · lower is better</small></div>
<div class="row g-2 mb-2"><div class="col-4"><div class=stat>Best (lowest) GWA<b>${fx(gwas.length ? Math.min(...gwas) : null)}</b></div></div><div class="col-4"><div class=stat>Highest GWA<b>${fx(gwas.length ? Math.max(...gwas) : null)}</b></div></div><div class="col-4"><div class=stat>Students with a GWA<b>${fmtInt(gwas.length)}</b></div></div></div>
<div class=chart-box style="height:180px"><canvas id=c2 role=img aria-label="Active students by latest GWA range"></canvas></div></div>`;
        $('#w3').innerHTML = chartPanel('c3', 'Academic performance trends', 'Average GWA per semester · lower is better', 260);
        $('#w4').innerHTML = `<div class=panel><div class=chart-head><b>Academic performance overview</b><small>Active students by GWA trend (needs ${ANALYTICS.minTerms} graded semesters)</small></div>
<div class=chart-box style="height:190px"><canvas id=c4 role=img aria-label="Active students by GWA trend"></canvas></div>
<dl class="kv kv-1 mt-3 mb-0"><div><dt>May need support</dt><dd>${fmtInt(st.support)}</dd></div><div><dt>For probation review</dt><dd>${fmtInt(st.autoProbation)}</dd></div><div><dt>Students with grades</dt><dd>${fmtInt(withGrades)} of ${fmtInt(active.length)}</dd></div></dl></div>`;
        const pairs = progPairs(active);
        $('#hon').innerHTML = tbl(
          ['Program', "Dean's List candidates", 'Preliminary Latin Honors candidates'],
          progPairs(S).filter(p => !prog || p[0] == prog).map(([code, short]) => {
            const hs = hon.filter(h => h.s.prog == code);
            return [`<span title="${esc(progName(code))}">${esc(short)}</span>`, hs.filter(h => h.dean && h.dean.key == 'candidate').length, hs.filter(h => h.lat.key == 'candidate').length];
          })
        );
        const all = executiveStats(S.filter(x => !x.archived));
        $('#pt').innerHTML = tbl(
          ['Program', 'Active students', 'Archived students', 'Average latest GWA', 'May need support'],
          progPairs(S).map(([code, short]) => {
            const a = all.programs.find(p => p.prog == code);
            return [`<span title="${esc(progName(code))}">${esc(short)}</span>`, a ? a.students : 0, S.filter(x => x.archived && x.prog == code).length, a ? fx(a.avgGwa) : '—', a ? a.support : 0];
          })
        );
        if (active.length) hbar('c1', pairs.map(p => p[1]), pairs.map(p => active.filter(x => x.prog == p[0]).length));
        else noData('c1', 'No active students.');
        if (gwas.length) vbar('c2', BANDS.map(b => b[0]), BANDS.map(b => gwas.filter(b[1]).length));
        else noData('c2', 'No grades recorded yet.');
        const ta = termAverages(scoped);
        if (ta.some(x => x.avg != null))
          gwaLine('c3', ta.map(x => x.short), [
            { label: 'Overall GWA', data: ta.map(x => (x.avg == null ? null : r2(x.avg))), borderColor: PAL.navy, backgroundColor: PAL.navy, borderWidth: 3, spanGaps: false, tension: 0 },
            { label: 'Major GWA', data: ta.map(x => (x.major == null ? null : r2(x.major))), borderColor: CLS_COLOR.Major.line, backgroundColor: CLS_COLOR.Major.line, pointStyle: 'rectRot', spanGaps: false, tension: 0, noLabels: true },
            { label: 'Minor GWA', data: ta.map(x => (x.minor == null ? null : r2(x.minor))), borderColor: CLS_COLOR.Minor.line, backgroundColor: CLS_COLOR.Minor.line, pointStyle: 'triangle', borderDash: [2, 3], spanGaps: false, tension: 0, noLabels: true },
          ], { values: true, byTerm: true, titles: ta.map(x => x.name), counts: ta.map(x => x.n) });
        else noData('c3', 'No grades recorded yet.');
        const t = st.trends;
        if (active.length) hbar('c4', ['Improving', 'Stable', 'Declining', 'Not enough data'], [t.Improving, t.Stable, t.Declining, t['Insufficient Data']], [PAL.green, PAL.steel, PAL.gold, PAL.stone]);
        else noData('c4', 'No active students.');
        };
        $('#fd').oninput = draw;
        draw();
      },
    };
  },

  'r-dashboard'() {
    const lt = TERMS[TERMS.length - 1];
    return {
      h: `<section class=term-band aria-label="Overview"><div><h2>Overview</h2><p>Student population and academic performance from the records in the system. Read-only.</p></div>
${lt && R.some(counted) ? termBadge(lt) : ''}</section>
<div id=kp class="row kpi-ledger"></div>
<div class="row g-3 dash-row"><div class=col-lg-6 id=w1></div><div class=col-lg-6 id=w2></div></div>
<div class="row g-3 dash-row"><div class=col-lg-7 id=w3></div><div class=col-lg-5 id=w4></div></div>
<div class=panel><div class=chart-head><b>Academic records overview</b><small>All recorded semesters, including the history of archived students</small></div><div id=ro></div></div>
<div class=panel><b>Program summary</b><div id=pt class=mt-2></div></div>
<p class="small text-muted mb-0">A lower GWA means better performance. Student counts, GWA figures and performance groups cover active (non-archived) students; the semester trend and the records overview keep archived students' academic history. Indicators are monitoring aids from the existing analytics rules, not official decisions.</p>`,
      i() {
        const active = S.filter(s => !s.archived),
          archived = S.length - active.length,
          st = executiveStats(active),
          recs = R.filter(r => ALL_TERMS.some(t => t.id == r.tid)),
          cnt = recs.filter(counted),
          gwas = active.map(curGWA).filter(x => x != null),
          withGrades = active.filter(s => latestTermOf(s.id)).length;
        const box = (label, v, sub = '', cols = 'col-6 col-md-4') =>
          `<div class="${cols}"><div class=stat>${label}<b>${v}</b>${sub ? `<small>${sub}</small>` : ''}</div></div>`;

        $('#kp').innerHTML =
          kpi('people', 'Total active students', fmtInt(active.length), 'Archived profiles not included') +
          kpi('archive', 'Archived students', fmtInt(archived), 'Shown separately · records kept') +
          kpi('journal-text', 'Average latest GWA', fx(st.avgGwa), `Major ${fx(st.avgMajor)} · Minor ${fx(st.avgMinor)}`) +
          kpi('collection', 'Subject records', fmtInt(cnt.length), `${fmtInt(withGrades)} active ${pl(withGrades, 'student has', 'students have')} grades`);

        // 1. Student population by academic program (active students)
        $('#w1').innerHTML = chartPanel('c1', 'Student population by academic program', 'Active students per program', 250);
        // 2. GWA summary
        const BANDS = [
          ['1.00–1.50', x => x <= 1.5],
          ['1.51–2.00', x => x > 1.5 && x <= 2],
          ['2.01–2.50', x => x > 2 && x <= 2.5],
          ['2.51–3.00', x => x > 2.5 && x <= 3],
          ['Above 3.00', x => x > 3],
        ];
        $('#w2').innerHTML = `<div class=panel><div class=chart-head><b>GWA summary</b><small>Latest semester GWA of active students · lower is better</small></div>
<div class="row g-2 mb-2">${box('Best (lowest) GWA', fx(gwas.length ? Math.min(...gwas) : null), '', 'col-4') + box('Highest GWA', fx(gwas.length ? Math.max(...gwas) : null), '', 'col-4') + box('Students with a GWA', fmtInt(gwas.length), '', 'col-4')}</div>
<div class=chart-box style="height:180px"><canvas id=c2 role=img aria-label="Active students by latest GWA range"></canvas></div></div>`;
        // 3. Academic performance trends (history of every student with grades, archived included)
        $('#w3').innerHTML = chartPanel('c3', 'Academic performance trends', 'Average GWA per semester · includes archived students’ history · lower is better', 260);
        // 4. Academic performance overview (active students)
        $('#w4').innerHTML = `<div class=panel><div class=chart-head><b>Academic performance overview</b><small>Active students by GWA trend (needs ${ANALYTICS.minTerms} graded semesters)</small></div>
<div class=chart-box style="height:190px"><canvas id=c4 role=img aria-label="Active students by GWA trend"></canvas></div>
<dl class="kv kv-1 mt-3 mb-0"><div><dt>May need support</dt><dd>${fmtInt(st.support)}</dd></div><div><dt>For probation review</dt><dd>${fmtInt(st.autoProbation)}</dd></div><div><dt>Students with grades</dt><dd>${fmtInt(withGrades)} of ${fmtInt(active.length)}</dd></div></dl></div>`;

        // 5. Academic records overview
        const units = cnt.reduce((t, r) => t + +r.units, 0),
          fails = cnt.filter(r => +r.grade >= STANDING_RULE.failGrade - 1e-9).length,
          nstp = recs.filter(r => !r.test && isNstp(r)).length,
          tests = recs.filter(r => r.test).length,
          gradedTerms = ALL_TERMS.filter(t => t.loaded).length;
        $('#ro').innerHTML = `<div class="row g-2 mt-1">${
          box('Semesters with grades', fmtInt(gradedTerms)) +
          box('Subject records counted', fmtInt(cnt.length), 'Used in GWA') +
          box('Units counted', fmtInt(units)) +
          box('Failing grades (5.00)', fmtInt(fails)) +
          box('NSTP records', fmtInt(nstp), 'Recorded, not in GWA') +
          box('Test records', fmtInt(tests), 'Not counted anywhere')
        }</div>`;

        // 6. Program summary (active students per program, archived shown separately)
        $('#pt').innerHTML = tbl(
          ['Program', 'Active students', 'Archived students', 'Average latest GWA', 'May need support'],
          progPairs(S).map(([code, short]) => {
            const a = st.programs.find(p => p.prog == code);
            return [
              `<span title="${esc(progName(code))}">${esc(short)}</span>`,
              a ? a.students : 0,
              S.filter(s => s.archived && s.prog == code).length,
              a ? fx(a.avgGwa) : '—',
              a ? a.support : 0,
            ];
          })
        );

        // Charts
        const pairs = progPairs(active);
        if (active.length)
          hbar('c1', pairs.map(p => p[1]), pairs.map(p => active.filter(s => s.prog == p[0]).length));
        else noData('c1', 'No active students.');
        if (gwas.length) vbar('c2', BANDS.map(b => b[0]), BANDS.map(b => gwas.filter(b[1]).length));
        else noData('c2', 'No grades recorded yet.');
        const ta = termAverages(S);   // every student with grades in a term, archived included (history is preserved)
        if (ta.some(x => x.avg != null))
          gwaLine(
            'c3',
            ta.map(x => x.short),
            [
              { label: 'Overall GWA', data: ta.map(x => (x.avg == null ? null : r2(x.avg))), borderColor: PAL.navy, backgroundColor: PAL.navy, borderWidth: 3, spanGaps: false, tension: 0 },
              { label: 'Major GWA', data: ta.map(x => (x.major == null ? null : r2(x.major))), borderColor: CLS_COLOR.Major.line, backgroundColor: CLS_COLOR.Major.line, pointStyle: 'rectRot', spanGaps: false, tension: 0, noLabels: true },
              { label: 'Minor GWA', data: ta.map(x => (x.minor == null ? null : r2(x.minor))), borderColor: CLS_COLOR.Minor.line, backgroundColor: CLS_COLOR.Minor.line, pointStyle: 'triangle', borderDash: [2, 3], spanGaps: false, tension: 0, noLabels: true },
            ],
            { values: true, byTerm: true, titles: ta.map(x => x.name), counts: ta.map(x => x.n) }
          );
        else noData('c3', 'No grades recorded yet.');
        const t = st.trends;
        if (active.length)
          hbar('c4', ['Improving', 'Stable', 'Declining', 'Not enough data'], [t.Improving, t.Stable, t.Declining, t['Insufficient Data']], [PAL.green, PAL.steel, PAL.gold, PAL.stone]);
        else noData('c4', 'No active students.');
      },
    };
  },

  'r-students'() {
    return {
      h: `<div class=panel>
<div class="row g-2 mb-2"><div class=col-md><label class=visually-hidden for=q>Search</label><input id=q class=form-control placeholder="Search by name or student number" title="Search by name, student number or system ID"></div></div>
<div class="row g-2 mb-3"><div class="col-6 col-md-auto"><select id=fd class=form-select aria-label=Program></select></div><div class="col-6 col-md-auto"><select id=fy class=form-select aria-label="Year level"></select></div><div class="col-6 col-md-auto"><select id=fs class=form-select aria-label=Section></select></div><div class="col-6 col-md-auto"><select id=fa class=form-select aria-label="Student list"><option value="">Active students</option><option value=archived>Archived students</option><option value=all>Active and archived</option></select></div>
<div class=col-auto><button id=clr class="btn btn-o"><i class="bi bi-x-circle"></i> Clear</button></div></div>
<div id=tb></div><div id=pgr></div></div>`,
      i() {
        const KEYS = ['num', 'name', 'prog', 'yr', 'gwa', 'stand', 'acad', 'status'],
          pg = pagerState();
        let sk = 'id',
          sd = 1;
        const arch = s => (s.archived ? ' <span class="badge text-bg-secondary align-middle">Archived</span>' : '');
        fillSelect('fd', progPairs(S), 'All programs');
        fillSelect('fy', yearPairs(S), 'All year levels');
        fillSelect('fs', [...new Set(S.map(s => s.sec))].sort().map(x => [x, 'Section ' + x]), 'All sections');
        const draw = () => {
          const q = $('#q').value.trim().toLowerCase(),
            d = $('#fd').value,
            y = $('#fy').value,
            c = $('#fs').value,
            fa = $('#fa').value;
          const r = S.filter(
            s =>
              (fa == 'all' || (fa == 'archived' ? s.archived : !s.archived)) &&
              (!q || s.name.toLowerCase().includes(q) || String(s.id).includes(q) || String(s.num || '').toLowerCase().includes(q)) &&
              (!d || s.prog == d) &&
              (!y || s.yr == y) &&
              (!c || s.sec == c)
          ).map(s => ({ ...s, gwa: curGWA(s), stand: standingOf(s).label }));
          r.sort((a, b) => {
            const x = a[sk],
              z = b[sk];
            return (x == null ? 1 : z == null ? -1 : x > z ? 1 : x < z ? -1 : 0) * sd;
          });
          const rows = pageRows(r, pg).map(s => [
            `<span class=text-nowrap>${esc(s.num || '—')}</span><br><small class=text-muted title="${esc(ID_HELP)}">ID ${s.id}</small>`,
            `<b>${esc(s.name)}</b>${arch(s)}`,
            `<span title="${esc(progName(s.prog))}">${esc(progShort(s.prog))}</span>`,
            yearLabel(s.yr),
            fx(s.gwa),
            standingCell(s),
            acadCell(s),
            acctPill(s),
            `<button class="btn btn-sm btn-o" data-v=${s.id} title="View" aria-label="View ${esc(s.name)}"><i class="bi bi-eye"></i></button> <a class="btn btn-sm btn-o" href="r-records.php?id=${s.id}" title="Academic records" aria-label="Academic records of ${esc(s.name)}"><i class="bi bi-journal-text"></i></a>`,
          ]);
          $('#tb').innerHTML = r.length
            ? tbl(['Student number', 'Name', 'Program', 'Year level', 'Latest GWA', 'Academic standing', 'Academic status', 'Account status', 'Actions'], rows)
            : empty('search', 'No students match your search or filters.', '<button class="btn btn-o" id=clr2>Clear filters</button>');
          $('#pgr').innerHTML = pagerHtml(pg, r.length, 'Students');
          bindPager($('#pgr'), pg, draw);
          $$('th.s').forEach(h => {
            const k = KEYS[h.dataset.i];
            if (k) {
              h.classList.toggle('sorted', k == sk);
              h.onclick = () => {
                sd = sk == k ? -sd : 1;
                sk = k;
                pg.page = 1;
                draw();
              };
            }
          });
          $$('[data-v]').forEach(b => (b.onclick = () => view(+b.dataset.v)));
          const c2 = $('#clr2');
          if (c2) c2.onclick = clear;
        };
        const clear = () => {
          ['q', 'fd', 'fy', 'fs', 'fa'].forEach(x => ($('#' + x).value = ''));
          pg.page = 1;
          draw();
        };
        // Read-only profile: information and GWA history only (no Edit, Archive or activity buttons).
        const view = id => {
          const s = S.find(x => x.id == id),
            hist = historyTerms(s.id),
            sd = standingOf(s);
          modal(
            'Student profile',
            `<div class=row><div class="col-md-6"><h5 class=mb-1>${esc(s.name)}${arch(s)}</h5><p class="text-muted mb-2">${esc(progName(s.prog))}<br>${yearLabel(s.yr)} · Section ${esc(s.sec)}</p>
  <dl class="kv kv-1"><div><dt>Student number</dt><dd>${esc(s.num || '—')}</dd></div><div><dt>${ID_LABEL}</dt><dd>${s.id}</dd></div><div><dt>Academic standing</dt><dd>${pill(sd.label, sd.color)}</dd></div><div><dt>Recorded standing</dt><dd>${sd.recorded ? esc(sd.recorded) : '<span class=text-muted>None recorded</span>'}</dd></div><div><dt>Academic status</dt><dd>${acadCell(s)}</dd></div><div><dt>Account status</dt><dd>${acctPill(s)}</dd></div><div><dt>Latest GWA</dt><dd>${fx(curGWA(s))}</dd></div></dl>
  <div class="alert ${sd.key == 'review' ? 'alert-warning' : 'alert-light border'} py-2 small">${esc(sd.note)}</div></div>
  <div class="col-md-6"><b>GWA history</b>${
    hist.length
      ? tbl(['Academic term', 'GWA'], hist.map(t => [esc(t.name), fx(calcGWA(countedOf(s.id, t.id)))]))
      : '<p class="small text-muted mt-2">No grades recorded yet.</p>'
  }</div></div>
  <div class="d-flex flex-wrap justify-content-end gap-2 mt-3"><a class="btn btn-p" href="r-records.php?id=${s.id}">Academic records</a></div>`
          );
        };
        ['q', 'fd', 'fy', 'fs', 'fa'].forEach(
          x =>
            ($('#' + x).oninput = () => {
              pg.page = 1;
              draw();
            })
        );
        $('#clr').onclick = clear;
        draw();
      },
    };
  },

  'r-records'() {
    return {
      h: `<div class=panel><div class="row g-2 mb-2"><div class=col-md><label class=visually-hidden for=q>Search</label><input id=q class=form-control placeholder="Search by name or student number" title="Search by name, student number or system ID"></div></div>
<div class="row g-2 mb-3"><div class="col-6 col-md-auto"><select id=fd class=form-select aria-label=Program></select></div><div class="col-6 col-md-auto"><select id=fy class=form-select aria-label="Year level"></select></div><div class="col-6 col-md-auto"><select id=fa class=form-select aria-label="Student list"><option value="">Active students</option><option value=archived>Archived students</option><option value=all>Active and archived</option></select></div><div class="col-12 col-md-auto"><select id=ft class=form-select aria-label="Academic term"></select></div><div class=col-auto><button id=clr class="btn btn-o"><i class="bi bi-x-circle"></i> Clear</button></div></div>
<div class="small text-muted mb-3"><i class="bi bi-eye"></i> Read-only view. Grades are maintained by the system administrator.</div>
<div id=body></div></div>`,
      i() {
        const want = +new URLSearchParams(location.search).get('id'),
          wanted = S.find(s => s.id == want);
        let cur = wanted ? wanted.id : (S.find(s => !s.archived) || S[0] || {}).id || 0;
        fillSelect('fd', progPairs(S), 'All programs');
        fillSelect('fy', yearPairs(S), 'All year levels');
        if (wanted && wanted.archived) $('#fa').value = 'all';   // opened from an archived student's profile
        $('#ft').innerHTML =
          `<option value=${ALL_SEM}>All semesters</option>` + ALL_TERMS.map(t => `<option value=${t.id}>${esc(t.name)}</option>`).join('');
        $('#ft').value = TERMS.length ? TERMS[TERMS.length - 1].id : (ALL_TERMS[0] || {}).id;
        const draw = () => {
          const q = $('#q').value.trim().toLowerCase(),
            d = $('#fd').value,
            y = $('#fy').value,
            fa = $('#fa').value,
            tid = $('#ft').value,
            isAll = tid == ALL_SEM,
            term = ALL_TERMS.find(t => t.id == tid) || { name: '' };
          const list = S.filter(
            s =>
              (fa == 'all' || (fa == 'archived' ? s.archived : !s.archived)) &&
              (!q || s.name.toLowerCase().includes(q) || String(s.id).includes(q) || String(s.num || '').toLowerCase().includes(q)) &&
              (!d || s.prog == d) &&
              (!y || s.yr == y)
          );
          if (!list.length) {
            $('#body').innerHTML = empty('journal-x', 'No students match your search or filters.', '<button class="btn btn-o" id=clr2>Clear filters</button>');
            $('#clr2').onclick = clear;
            return;
          }
          if (!list.some(s => s.id == cur)) cur = list[0].id;
          const s = S.find(x => x.id == cur),
            rs = isAll ? [] : recOf(cur, tid),
            rc = rs.filter(counted),
            fg = rc.filter(x => x.grade >= STANDING_RULE.failGrade - 1e-9).length;
          $('#body').innerHTML =
            `<div class=rec-layout><div class="rec-side mb-3"><b>Students</b> <small class=text-muted>(${list.length})</small><div class="list-group scroll mt-2" role=listbox aria-label=Students>${list.map(x => `<button type=button class="list-group-item pick ${x.id == cur ? 'sel' : ''}" data-s=${x.id} role=option aria-selected=${x.id == cur}><b>${esc(x.name)}</b>${x.archived ? ' <span class="badge text-bg-secondary">Archived</span>' : ''}<br><small class=text-muted>${x.id} · ${esc(progShort(x.prog))} · ${yearLabel(x.yr)}</small></button>`).join('')}</div></div>
  <div class=rec-main><b>Student information</b>${s.archived ? ' <span class="badge text-bg-secondary">Archived profile</span>' : ''}${recordInfo(s)}
  <div class=mt-3><b>Semester history</b> <small class=text-muted>Oldest first. Use View grades to open a semester.</small>${historyTable(cur, tid, false)}</div>
  <div id=grades class="rec-term mt-4">${
    isAll
      ? `<div class=rec-head><div><small class=text-muted>Subject grades for</small><h5 class=mb-0>All semesters</h5></div></div>${allSemesters(cur)}`
      : `<div class=rec-head><div><small class=text-muted>Subject grades for</small><h5 class=mb-0>${esc(term.name)}</h5></div></div>
  ${termStats(rs, `<div class="col-6 col-md"><div class=stat>Grades of 5.00<b>${fg}</b></div></div>`)}
  <div class="mb-1 mt-3"><b>Subjects</b></div>
  ${rs.length ? gradeTable(rs) : empty('journal', 'No subjects recorded for this term.')}${clsLegend()}
  <p class="small text-muted mt-2 mb-0">Semester GWA = total of (units × grade) ÷ total units, rounded to two decimals; Major and Minor GWA use the same formula with only those subjects. NSTP subjects are recorded but not counted.${fg >= STANDING_RULE.failCount ? " <b>Two or more 5.00 grades this term: meets the probation criterion</b> (placement on probation is upon the Dean's recommendation)." : ''}</p>`
  }
  <p class="small text-muted mt-1 mb-0">${CLS_NOTE}</p>
  </div></div></div>`;
          $$('[data-s]').forEach(
            e =>
              (e.onclick = () => {
                cur = +e.dataset.s;
                draw();
              })
          );
          bindHistory(t => {
            $('#ft').value = t;
            draw();
          });
        };
        const clear = () => {
          ['q', 'fd', 'fy', 'fa'].forEach(x => ($('#' + x).value = ''));
          $('#ft').value = TERMS.length ? TERMS[TERMS.length - 1].id : (ALL_TERMS[0] || {}).id;
          draw();
        };
        ['q', 'fd', 'fy', 'fa', 'ft'].forEach(x => ($('#' + x).oninput = draw));
        $('#clr').onclick = clear;
        draw();
      },
    };
  },

  'r-reports'() {
    return {
      h: `<div class=note><i class="bi bi-info-circle"></i> Historical semester report from the grade records. Archived students stay in the report because their academic history is preserved. Program and year level are each student's current profile values.</div>
<div class="panel filter-panel"><div class="row g-2 align-items-center"><div class="col-12 col-md"><select id=ft class=form-select aria-label="Academic term"></select></div><div class="col-6 col-md-auto"><select id=fd class=form-select aria-label=Program></select></div><div class="col-6 col-md-auto"><select id=fy class=form-select aria-label="Year level"></select></div><div class=col-auto><button id=ex class="btn btn-o"><i class="bi bi-download"></i> Export CSV</button></div></div></div>
<div id=kp class="row kpi-ledger"></div>
<div class=panel><b>By program</b><div id=bp class=mt-2></div></div>
<div class=panel><b>Students</b><div id=tb class=mt-2></div><div id=pgr></div></div>`,
      i() {
        const pg = pagerState(),
          avg = a => (a.length ? a.reduce((t, x) => t + x, 0) / a.length : null),
          termsWithRecords = ALL_TERMS.filter(t => R.some(r => r.tid == t.id)).reverse();   // newest first
        $('#ft').innerHTML = termsWithRecords.length ? termsWithRecords.map(t => `<option value=${t.id}>${esc(t.name)}</option>`).join('') : '<option value="">No terms with records</option>';
        if (TERMS.length) $('#ft').value = TERMS[TERMS.length - 1].id;
        fillSelect('fd', progPairs(S), 'All programs');
        fillSelect('fy', yearPairs(S), 'All year levels');
        const get = () => {
          const tid = $('#ft').value,
            d = $('#fd').value,
            y = $('#fy').value;
          return S.filter(s => (!d || s.prog == d) && (!y || s.yr == y))
            .map(s => {
              const rc = countedOf(s.id, tid).map(r => ({ ...r, grade: +r.grade, units: +r.units }));
              return rc.length
                ? {
                    s,
                    n: rc.length,
                    units: rc.reduce((t, x) => t + x.units, 0),
                    gwa: calcGWA(rc),
                    major: classGWA(rc, 'Major'),
                    minor: classGWA(rc, 'Minor'),
                    fails: rc.filter(x => x.grade >= STANDING_RULE.failGrade - 1e-9).length,
                  }
                : null;
            })
            .filter(Boolean)
            .sort((a, b) => a.s.name.localeCompare(b.s.name));
        };
        const draw = () => {
          const rows = get();
          $('#kp').innerHTML =
            kpi('people', 'Students with grades', fmtInt(rows.length), 'In the selected term') +
            kpi('journal-text', 'Average semester GWA', fx(avg(rows.map(x => x.gwa).filter(v => v != null))), 'Lower is better') +
            kpi('collection', 'Subjects counted', fmtInt(rows.reduce((t, x) => t + x.n, 0))) +
            kpi('exclamation-triangle', 'Failing grades (5.00)', fmtInt(rows.reduce((t, x) => t + x.fails, 0)));
          const progs = [...new Set(rows.map(x => x.s.prog))].sort((a, b) => progShort(a).localeCompare(progShort(b)));
          $('#bp').innerHTML = progs.length
            ? tbl(
                ['Program', 'Students with grades', 'Average semester GWA', 'Failing grades (5.00)'],
                progs.map(p => {
                  const m = rows.filter(x => x.s.prog == p);
                  return [`<span title="${esc(progName(p))}">${esc(progShort(p))}</span>`, m.length, fx(avg(m.map(x => x.gwa).filter(v => v != null))), m.reduce((t, x) => t + x.fails, 0)];
                })
              )
            : '<p class="small text-muted mb-0">No grades recorded for this selection.</p>';
          $('#tb').innerHTML = rows.length
            ? tbl(
                ['Student number', 'Name', 'Program', 'Year level', 'Subjects', 'Units', 'Semester GWA', 'Major GWA', 'Minor GWA', 'Grades of 5.00', ''],
                pageRows(rows, pg).map(x => [
                  esc(x.s.num || '—'),
                  `<b>${esc(x.s.name)}</b>${x.s.archived ? ' <span class="badge text-bg-secondary align-middle">Archived</span>' : ''}`,
                  esc(progShort(x.s.prog)),
                  yearLabel(x.s.yr),
                  x.n,
                  x.units,
                  fx(x.gwa),
                  fx(x.major),
                  fx(x.minor),
                  x.fails,
                  `<a class="btn btn-sm btn-o" href="r-records.php?id=${x.s.id}" aria-label="Academic records of ${esc(x.s.name)}"><i class="bi bi-journal-text"></i></a>`,
                ])
              )
            : empty('file-earmark-x', 'No grades are recorded for this selection.');
          $('#pgr').innerHTML = pagerHtml(pg, rows.length, 'Students');
          bindPager($('#pgr'), pg, draw);
        };
        ['ft', 'fd', 'fy'].forEach(
          x =>
            ($('#' + x).onchange = () => {
              pg.page = 1;
              draw();
            })
        );
        $('#ex').onclick = () => {
          const rows = get();
          if (!rows.length) return modal('Export CSV', 'There are no rows to export for this selection.', 'md');
          // Every value is quoted; a value starting with = + - @ (spreadsheet formula) is prefixed with ' so it stays text.
          const q = v => {
            v = String(v == null ? '' : v);
            return '"' + (/^[=+\-@\t\r]/.test(v) ? "'" : '') + v.replace(/"/g, '""') + '"';
          };
          const head = ['Student number', 'Name', 'Program', 'Year level', 'Profile', 'Subjects', 'Units', 'Semester GWA', 'Major GWA', 'Minor GWA', 'Grades of 5.00'];
          dl(
            'registrar_' + termName($('#ft').value).replace(/[^a-z0-9]+/gi, '_').replace(/^_+|_+$/g, '').toLowerCase() + '.csv',
            [head, ...rows.map(x => [x.s.num, x.s.name, progShort(x.s.prog), yearLabel(x.s.yr), x.s.archived ? 'Archived' : 'Active', x.n, x.units, fx(x.gwa), fx(x.major), fx(x.minor), x.fails])]
              .map(r => r.map(q).join(','))
              .join('\r\n')
          );
        };
        draw();
      },
    };
  },

  // ---------------------------------------------------------------- Office of Student Affairs (READ-ONLY)
  // Read-only pages: they show the datasets the server sent and contain no form and no write button.
  'o-dashboard'() {
    return {
      h: `<section class=term-band aria-label="Overview"><div><h2>Overview</h2><p>Honors screening and verified co-curricular activities from the records in the system. Read-only.</p></div></section>
<div id=kp class="row kpi-ledger"></div>
<div class="row g-3 dash-row"><div class=col-lg-6 id=w1></div><div class=col-lg-6 id=w2></div></div>
<div class="row g-3 dash-row"><div class=col-lg-6 id=w3></div><div class=col-lg-6 id=w4></div></div>
<div class=panel><div class=chart-head><b>Holistic evaluation</b><small>Not available</small></div><p class="small mb-0">Holistic evaluation data is not currently available in AEI, so no holistic figures are shown. Verified co-curricular activities are listed on the Co-Curricular Activities page.</p></div>
${DISC}
<p class="small text-muted mb-0">Counts cover active (non-archived) students. Honors results are preliminary screening results from the existing honors rules, not official decisions.</p>`,
      i() {
        const act = OSA_ACTIVE(),
          hon = act.map(s => osaHonors(s)),
          latin = hon.filter(osaLatinCandidate).length,
          deans = hon.filter(osaDeansCandidate).length,
          ids = new Set(act.map(s => s.id)),
          verified = ACTS.filter(a => a.ver == 'Verified' && ids.has(a.sid)),
          withVerified = act.filter(s => osaVerified(s.id).length).length,
          groups = Object.keys(CO_GROUPS).map(g => [g, verified.filter(a => CO_GROUPS[g].includes(a.cat)).length]);
        $('#kp').innerHTML =
          kpi('people', 'Active students', fmtInt(act.length), 'Archived profiles not included') +
          kpi('trophy', "Dean's List candidates", fmtInt(deans), 'Latest semester with grades · preliminary') +
          kpi('award', 'Preliminary Latin Honors candidates', fmtInt(latin), 'From recorded grades · not an official award') +
          kpi('patch-check', 'Verified activities', fmtInt(verified.length), `${fmtInt(withVerified)} ${pl(withVerified, 'student has', 'students have')} at least one`);

        $('#w1').innerHTML = chartPanel('c1', 'Latin Honors screening', 'Preliminary results · active students', 240);
        $('#w2').innerHTML = chartPanel('c2', "Dean's List screening", 'Latest semester with grades · active students', 240);
        $('#w3').innerHTML = chartPanel('c3', 'Verified activities by group', 'Verified activities of active students', 240);
        $('#w4').innerHTML = `<div class=panel><div class=chart-head><b>Student participation summary</b><small>Verified co-curricular activities only</small></div>
<dl class="kv kv-1 mt-2 mb-0"><div><dt>Students with a verified activity</dt><dd>${fmtInt(withVerified)} of ${fmtInt(act.length)}</dd></div><div><dt>Students with no verified activity yet</dt><dd>${fmtInt(act.length - withVerified)}</dd></div><div><dt>Verified activities</dt><dd>${fmtInt(verified.length)}</dd></div></dl>${CO.ready ? '' : '<p class="small text-muted mt-2 mb-0">Co-curricular records are not available yet.</p>'}</div>`;

        const LK = ['candidate', 'review', 'notmet', 'scope'],
          DK = ['candidate', 'review', 'scope'];
        if (act.length) hbar('c1', LK.map(k => STATUS[k][0]), LK.map(k => hon.filter(h => h.lat.key == k).length), [PAL.green, PAL.gold, PAL.stone, PAL.steel]);
        else noData('c1', 'No active students.');
        if (act.length) hbar('c2', DK.map(k => STATUS[k][0]), DK.map(k => hon.filter(h => h.dean && h.dean.key == k).length), [PAL.green, PAL.gold, PAL.steel]);
        else noData('c2', 'No active students.');
        if (verified.length) hbar('c3', groups.map(g => g[0]), groups.map(g => g[1]), [PAL.navy, PAL.steel, PAL.green, PAL.gold, PAL.stone]);
        else noData('c3', 'No verified activities yet.');
      },
    };
  },

  'o-students'() {
    return {
      h: `<div class=panel>
<div class="row g-2 mb-2"><div class=col-md><label class=visually-hidden for=q>Search</label><input id=q class=form-control placeholder="Search by name or student number" title="Search by name, student number or system ID"></div></div>
<div class="row g-2 mb-3"><div class="col-6 col-md-auto"><select id=fd class=form-select aria-label=Program></select></div><div class="col-6 col-md-auto"><select id=fy class=form-select aria-label="Year level"></select></div><div class="col-6 col-md-auto"><select id=fh class=form-select aria-label="Latin Honors screening"></select></div>
<div class=col-auto><button id=clr class="btn btn-o"><i class="bi bi-x-circle"></i> Clear</button></div></div>
<div id=tb></div><div id=pgr></div></div>`,
      i() {
        const KEYS = ['num', 'name', 'prog', 'yr', 'gwa', 'stand', 'hon', 'acts'],
          pg = pagerState(),
          cache = new Map(),
          honOf = s => {
            if (!cache.has(s.id)) cache.set(s.id, osaHonors(s));
            return cache.get(s.id);
          };
        let sk = 'id',
          sd = 1;
        fillSelect('fd', progPairs(S), 'All programs');
        fillSelect('fy', yearPairs(S), 'All year levels');
        fillSelect('fh', [['candidate', STATUS.candidate[0]], ['review', STATUS.review[0]], ['notmet', STATUS.notmet[0]], ['scope', STATUS.scope[0]]], 'All Latin Honors results');
        const draw = () => {
          const q = $('#q').value.trim().toLowerCase(),
            d = $('#fd').value,
            y = $('#fy').value,
            h = $('#fh').value;
          const r = OSA_ACTIVE()
            .filter(
              s =>
                (!q || s.name.toLowerCase().includes(q) || String(s.id).includes(q) || String(s.num || '').toLowerCase().includes(q)) &&
                (!d || s.prog == d) &&
                (!y || s.yr == y) &&
                (!h || honOf(s).lat.key == h)
            )
            .map(s => ({ ...s, gwa: osaGwa(s), stand: osaStanding(s).label, hon: honOf(s).lat.key, acts: osaVerified(s.id).length }));
          r.sort((a, b) => {
            const x = a[sk],
              z = b[sk];
            return (x == null ? 1 : z == null ? -1 : x > z ? 1 : x < z ? -1 : 0) * sd;
          });
          const rows = pageRows(r, pg).map(s => [
            `<span class=text-nowrap>${esc(s.num || '—')}</span><br><small class=text-muted title="${esc(ID_HELP)}">ID ${s.id}</small>`,
            `<b>${esc(s.name)}</b>`,
            `<span title="${esc(progName(s.prog))}">${esc(progShort(s.prog))}</span>`,
            yearLabel(s.yr),
            fx(s.gwa),
            osaStandingCell(s),
            osaPill(statusOf(honOf(s).lat)),
            s.acts,
            `<button class="btn btn-sm btn-o" data-v=${s.id} title="View" aria-label="View ${esc(s.name)}"><i class="bi bi-eye"></i></button>`,
          ]);
          $('#tb').innerHTML = r.length
            ? tbl(['Student number', 'Name', 'Program', 'Year level', 'Latest GWA', 'Academic standing', 'Latin Honors screening', 'Verified activities', 'Actions'], rows)
            : empty('search', 'No students match your search or filters.', '<button class="btn btn-o" id=clr2>Clear filters</button>');
          $('#pgr').innerHTML = pagerHtml(pg, r.length, 'Students');
          bindPager($('#pgr'), pg, draw);
          $$('th.s').forEach(th => {
            const k = KEYS[th.dataset.i];
            if (k) {
              th.classList.toggle('sorted', k == sk);
              th.onclick = () => {
                sd = sk == k ? -sd : 1;
                sk = k;
                pg.page = 1;
                draw();
              };
            }
          });
          $$('[data-v]').forEach(b => (b.onclick = () => view(+b.dataset.v)));
          const c2 = $('#clr2');
          if (c2) c2.onclick = clear;
        };
        const clear = () => {
          ['q', 'fd', 'fy', 'fh'].forEach(x => ($('#' + x).value = ''));
          pg.page = 1;
          draw();
        };
        // Read-only profile summary: information, GWA history, Latin Honors checklist and verified activities.
        const view = id => {
          const s = S.find(x => x.id == id),
            h = honOf(s),
            sg = osaStanding(s),
            hist = osaHistory(s),
            acts = osaVerified(s.id),
            checks = h.lat.checks || [];
          modal(
            'Student profile',
            `<div class=row><div class="col-md-6"><h5 class=mb-1>${esc(s.name)}</h5><p class="text-muted mb-2">${esc(progName(s.prog))}<br>${yearLabel(s.yr)} · Section ${esc(s.sec)}</p>
<dl class="kv kv-1"><div><dt>Student number</dt><dd>${esc(s.num || '—')}</dd></div><div><dt>${ID_LABEL}</dt><dd>${s.id}</dd></div><div><dt>Academic standing</dt><dd>${pill(sg.label, sg.color)}</dd></div><div><dt>Latin Honors screening</dt><dd>${osaPill(statusOf(h.lat))}</dd></div></dl>
<p class="small mb-2">${esc(h.lat.summary || '')}</p>
${checks.length ? tbl(['Latin Honors requirement', 'Result'], checks.map(c => [esc(c.name), pill(CHK[c.status][0], CHK[c.status][1])])) : ''}</div>
<div class="col-md-6"><b>GWA history</b>${
              hist.length
                ? tbl(['Academic term', 'GWA'], hist.map(t => [esc(t.name), fx(t.gwa)]))
                : '<p class="small text-muted mt-2">No grades recorded yet.</p>'
            }<b class="d-block mt-3">Verified co-curricular activities</b>${
              acts.length
                ? tbl(['Activity', 'Category', 'Level'], acts.map(a => [esc(actTitle(a)), esc(a.cat), esc(a.level)]))
                : '<p class="small text-muted mt-2">No verified activities yet.</p>'
            }</div></div>`
          );
        };
        ['q', 'fd', 'fy', 'fh'].forEach(
          x =>
            ($('#' + x).oninput = () => {
              pg.page = 1;
              draw();
            })
        );
        $('#clr').onclick = clear;
        draw();
      },
    };
  },

  'o-honors'() {
    return {
      h: `<div class=panel>${DISC}
<div class="row g-2 mb-2"><div class=col-md><label class=visually-hidden for=q>Search</label><input id=q class=form-control placeholder="Search by name or student number"></div></div>
<div class="row g-2 mb-3"><div class="col-6 col-md-auto"><select id=fd class=form-select aria-label=Program></select></div><div class="col-6 col-md-auto"><select id=fh class=form-select aria-label="Latin Honors result"></select></div><div class="col-6 col-md-auto"><select id=fn class=form-select aria-label="Dean's List result"></select></div>
<div class=col-auto><button id=clr class="btn btn-o"><i class="bi bi-x-circle"></i> Clear</button></div></div>
<div id=sum class="row g-2 mb-3"></div>
<div id=tb></div><div id=pgr></div></div>`,
      i() {
        const pg = pagerState(),
          cache = new Map(),
          honOf = s => {
            if (!cache.has(s.id)) cache.set(s.id, osaHonors(s));
            return cache.get(s.id);
          };
        fillSelect('fd', progPairs(S), 'All programs');
        fillSelect('fh', [['candidate', STATUS.candidate[0]], ['review', STATUS.review[0]], ['notmet', STATUS.notmet[0]], ['scope', STATUS.scope[0]]], 'All Latin Honors results');
        fillSelect('fn', [['candidate', 'Meets recorded criteria'], ['review', STATUS.review[0]], ['scope', STATUS.scope[0]]], "All Dean's List results");
        const draw = () => {
          const q = $('#q').value.trim().toLowerCase(),
            d = $('#fd').value,
            h = $('#fh').value,
            n = $('#fn').value;
          const act = OSA_ACTIVE(),
            all = act.map(s => ({ s, ...honOf(s) }));
          const r = all.filter(
            x =>
              (!q || x.s.name.toLowerCase().includes(q) || String(x.s.num || '').toLowerCase().includes(q)) &&
              (!d || x.s.prog == d) &&
              (!h || x.lat.key == h) &&
              (!n || (x.dean && x.dean.key == n))
          );
          const lat = all.filter(osaLatinCandidate).length,
            dean = all.filter(osaDeansCandidate).length;
          const box = (label, v) => `<div class="col-6 col-md-3"><div class=stat>${label}<b>${fmtInt(v)}</b></div></div>`;
          $('#sum').innerHTML =
            box('Preliminary Latin Honors candidates', lat) + box("Dean's List candidates", dean) + box('Active students', act.length);
          $('#tb').innerHTML = r.length
            ? tbl(
                ['Student number', 'Name', 'Program', 'Latest GWA', 'Latin Honors screening', "Dean's List (latest semester)"],
                pageRows(r, pg).map(x => [
                  `<span class=text-nowrap>${esc(x.s.num || '—')}</span>`,
                  `<b>${esc(x.s.name)}</b>`,
                  `<span title="${esc(progName(x.s.prog))}">${esc(progShort(x.s.prog))}</span>`,
                  fx(osaGwa(x.s)),
                  osaPill(statusOf(x.lat)),
                  x.dean ? osaPill(statusOf(x.dean)) : '<span class=text-muted>No semester with grades</span>',
                ])
              )
            : empty('search', 'No students match your search or filters.', '<button class="btn btn-o" id=clr2>Clear filters</button>');
          $('#pgr').innerHTML = pagerHtml(pg, r.length, 'Students');
          bindPager($('#pgr'), pg, draw);
          const c2 = $('#clr2');
          if (c2) c2.onclick = clear;
        };
        const clear = () => {
          ['q', 'fd', 'fh', 'fn'].forEach(x => ($('#' + x).value = ''));
          pg.page = 1;
          draw();
        };
        ['q', 'fd', 'fh', 'fn'].forEach(
          x =>
            ($('#' + x).oninput = () => {
              pg.page = 1;
              draw();
            })
        );
        $('#clr').onclick = clear;
        draw();
      },
    };
  },

  'o-cocurricular'() {
    return {
      h: `<div class=panel>
<div class="row g-2 mb-2"><div class=col-md><label class=visually-hidden for=q>Search</label><input id=q class=form-control placeholder="Search by student name or activity title"></div></div>
<div class="row g-2 mb-3"><div class="col-6 col-md-auto"><select id=fc class=form-select aria-label=Category></select></div><div class="col-6 col-md-auto"><select id=fl class=form-select aria-label=Level></select></div>
<div class=col-auto><button id=clr class="btn btn-o"><i class="bi bi-x-circle"></i> Clear</button></div></div>
<div id=sum class="row g-2 mb-3"></div>
<div id=tb></div><div id=pgr></div></div>
<p class="small text-muted mb-0">Only verified activities of active students are shown. Submitted and rejected activities are not part of this view.</p>`,
      i() {
        const pg = pagerState(),
          ids = new Set(OSA_ACTIVE().map(s => s.id)),
          list = ACTS.filter(a => a.ver == 'Verified' && ids.has(a.sid));
        fillSelect('fc', (CO.categories || []).map(c => [c, c]), 'All categories');
        fillSelect('fl', LEVELS.map(l => [l, l]), 'All levels');
        const box = (label, v) => `<div class="col-6 col-md"><div class=stat>${label}<b>${fmtInt(v)}</b></div></div>`;
        $('#sum').innerHTML =
          box('Verified activities', list.length) +
          box('Students with a verified activity', new Set(list.map(a => a.sid)).size) +
          Object.keys(CO_GROUPS)
            .map(g => box(g, list.filter(a => CO_GROUPS[g].includes(a.cat)).length))
            .join('');
        const draw = () => {
          const q = $('#q').value.trim().toLowerCase(),
            c = $('#fc').value,
            l = $('#fl').value;
          const r = list.filter(
            a =>
              (!q || studentName(a.sid).toLowerCase().includes(q) || actTitle(a).toLowerCase().includes(q)) &&
              (!c || a.cat == c) &&
              (!l || a.level == l)
          );
          $('#tb').innerHTML = r.length
            ? tbl(
                ['Student', 'Activity', 'Category', 'Level', 'Academic year', 'Recognition'],
                pageRows(r, pg).map(a => [esc(studentName(a.sid)), esc(actTitle(a)), esc(a.cat), esc(a.level), esc(a.year), esc(a.achv || '—')])
              )
            : empty('search', 'No verified activities match your search or filters.', '<button class="btn btn-o" id=clr2>Clear filters</button>');
          $('#pgr').innerHTML = pagerHtml(pg, r.length, 'Activities');
          bindPager($('#pgr'), pg, draw);
          const c2 = $('#clr2');
          if (c2) c2.onclick = clear;
        };
        const clear = () => {
          ['q', 'fc', 'fl'].forEach(x => ($('#' + x).value = ''));
          pg.page = 1;
          draw();
        };
        ['q', 'fc', 'fl'].forEach(
          x =>
            ($('#' + x).oninput = () => {
              pg.page = 1;
              draw();
            })
        );
        $('#clr').onclick = clear;
        draw();
      },
    };
  },

  'p-cocurricular'() {
    if (!CO.ready) return { h: coUnavailable() };
    return {
      h: `<div class=panel>
<div class="row g-2 mb-2"><div class=col-md><label class=visually-hidden for=q>Search</label><input id=q class=form-control placeholder="Search by student name or activity title"></div></div>
<div class="row g-2 mb-3"><div class="col-6 col-md-auto"><select id=fd class=form-select aria-label=Program></select></div><div class="col-6 col-md-auto"><select id=fc class=form-select aria-label=Category></select></div><div class="col-6 col-md-auto"><select id=fs class=form-select aria-label=Status></select></div><div class="col-6 col-md-auto"><select id=fl class=form-select aria-label=Level></select></div>
<div class=col-auto><button id=clr class="btn btn-o"><i class="bi bi-x-circle"></i> Clear</button></div></div>
<div id=sum class="row g-2 mb-3"></div>
<div id=tb></div><div id=pgr></div></div>
<p class="small text-muted mb-0">Read-only. Shows the co-curricular activities of the students in the seven programs in every status. Activities are verified by OSA; this view cannot change them.</p>`,
      i() {
        const pg = pagerState(),
          progOf = new Map(S.map(x => [x.id, x.prog])),
          list = ACTS.filter(a => progOf.has(a.sid));
        fillSelect('fd', progPairs(S), 'All seven programs');
        fillSelect('fc', (CO.categories || []).map(c => [c, c]), 'All categories');
        fillSelect('fs', [['Submitted', 'Submitted'], ['Verified', 'Verified'], ['Rejected', 'Rejected']], 'All statuses');
        fillSelect('fl', LEVELS.map(l => [l, l]), 'All levels');
        const box = (label, v) => `<div class="col-6 col-md"><div class=stat>${label}<b>${fmtInt(v)}</b></div></div>`;
        const draw = () => {
          const q = $('#q').value.trim().toLowerCase(),
            d = $('#fd').value,
            c = $('#fc').value,
            st = $('#fs').value,
            l = $('#fl').value;
          const scoped = list.filter(a => !d || progOf.get(a.sid) == d),
            r = scoped.filter(
              a =>
                (!q || studentName(a.sid).toLowerCase().includes(q) || actTitle(a).toLowerCase().includes(q)) &&
                (!c || a.cat == c) &&
                (!st || a.ver == st) &&
                (!l || a.level == l)
            );
          $('#sum').innerHTML =
            box('Activities', scoped.length) +
            box('Verified', scoped.filter(a => a.ver == 'Verified').length) +
            box('Submitted', scoped.filter(a => a.ver == 'Submitted').length) +
            box('Rejected', scoped.filter(a => a.ver == 'Rejected').length);
          $('#tb').innerHTML = r.length
            ? tbl(
                ['Student', 'Activity', 'Category', 'Level', 'Academic year', 'Status'],
                pageRows(r, pg).map(a => [esc(studentName(a.sid)), esc(actTitle(a)), esc(a.cat), esc(a.level), esc(a.year), esc(a.ver)])
              )
            : empty('search', 'No activities match your search or filters.', '<button class="btn btn-o" id=clr2>Clear filters</button>');
          $('#pgr').innerHTML = pagerHtml(pg, r.length, 'Activities');
          bindPager($('#pgr'), pg, draw);
          const c2 = $('#clr2');
          if (c2) c2.onclick = clear;
        };
        const clear = () => {
          ['q', 'fd', 'fc', 'fs', 'fl'].forEach(x => ($('#' + x).value = ''));
          pg.page = 1;
          draw();
        };
        ['q', 'fd', 'fc', 'fs', 'fl'].forEach(
          x =>
            ($('#' + x).oninput = () => {
              pg.page = 1;
              draw();
            })
        );
        $('#clr').onclick = clear;
        draw();
      },
    };
  },

  unlinked() {
    const st = AUTH.user.student || {};
    return {
      h: `<div class=panel><h5><i class="bi bi-link-45deg"></i> No student profile to show</h5><p class=mb-1>Your account (student number <b>${esc(st.studentNumber || '')}</b>) is not linked to a student profile.</p><p class="small text-muted mb-0">Please contact the system administrator.</p></div>`,
    };
  },
  settingsBasic() {
    const u = getUser(),
      au = AUTH.user || {};
    return {
      h: `<div class=panel><b>Account</b><div class="row g-3 mt-1"><div class="col-md-6"><label class=form-label for=un>Full name</label><input id=un class=form-control value="${esc(au.name || '')}" readonly></div><div class="col-md-6"><label class=form-label for=uu>${A ? 'Username' : 'Student number'}</label><input id=uu class=form-control value="${esc(A ? au.username || '' : (ME && ME.num) || (au.student && au.student.studentNumber) || au.username || '')}" readonly></div></div><div class="d-flex flex-wrap align-items-center gap-2 mt-3"><a class="btn btn-o btn-sm" href="${AUTH.urls.changePassword || 'change-password.php'}"><i class="bi bi-key"></i> Change password</a>${A ? '' : '<small class=text-muted>Contact the administrator to correct your name or student number.</small>'}</div></div>
 <div class=panel><form id=sf novalidate><b>Display</b><div class="mt-2 mb-3"><div class=form-check><input class=form-check-input type=checkbox id=nt ${u.nt == 0 ? '' : 'checked'}><label class=form-check-label for=nt>Show the notification indicator</label></div><div class=form-check><input class=form-check-input type=checkbox id=cm ${u.cm ? 'checked' : ''}><label class=form-check-label for=cm>Compact tables</label></div></div><button class="btn btn-p btn-sm">Save</button> <span id=ok class="text-success ms-2 small" role=status></span></form><small class="text-muted d-block mt-2">Display settings apply only to the device you are using.</small></div>`,
      i() {
        $('#sf').onsubmit = e => {
          e.preventDefault();
          try {
            localStorage.setItem(UKEY, JSON.stringify({ nt: +$('#nt').checked, cm: +$('#cm').checked }));
          } catch (x) {}
          document.body.classList.toggle('small', $('#cm').checked);
          $('#ok').textContent = 'Saved.';
        };
      },
    };
  },
  settings() {
    const b = P.settingsBasic(),
      C = HONORS_RULES,
      A2 = ANALYTICS;
    return {
      h:
        b.h +
        `<div class=panel id=accPanel><b>User accounts</b><div id=accBody class="small mt-2">Loading accounts…</div></div>
 <div class=panel><b>Screening criteria</b> <small class=text-muted>Student Handbook</small><div class="small mt-2 criteria">
 <p><b>GWA.</b> Total of (units × grade) ÷ total units, rounded to two decimals. NSTP subjects are recorded but not counted. Accepted grades: 1.00–3.00 in steps of 0.25 (Passed) and 5.00 (Failed).</p>
 <p><b>Latin Honors.</b> ${C.bands.map(x => `${x[0]} ${f2(x[1])}–${f2(x[2])}`).join(' · ')}; no grade lower than ${Object.entries(
   C.maintain
 )
   .map(([k, v]) => `${f2(v)} (${k})`)
   .join(
     ', '
   )}. Also: NSTP passed, no major violation, complete Certificate of Grades. Screened for 4th-year students.</p>
 <p><b>Dean's List.</b> 2nd- to 4th-year students; no grade lower than 1.75 in major subjects; no INC; full load; one-year residency; required GPA (not stated in the handbook). Screened per semester.</p>
 <p><b>President's Award.</b> Not screened by the system, because its official criteria have not yet been verified for this project.</p>
 <p><b>Probation indicator.</b> Final grades of 5.00 in two subjects in a semester (placement on probation is upon the Dean's recommendation).</p>
 <p class=mb-0><b>Analytics monitoring settings</b> (set in the system, not university policy): trend threshold ±${A2.flat.toFixed(2)} per semester; at least ${A2.minTerms} graded semesters; support indicator above GWA ${A2.watchGwa.toFixed(2)} or with a 5.00 grade.</p></div></div>
 <div class=panel><b>About</b><p class="small mb-1 mt-2"><b>${esc(TITLE.full)}</b><br>Pamantasan ng Lungsod ng Muntinlupa.</p><p class="small mb-0">${DEMO ? 'This installation contains <b>fictional demonstration data</b>. ' : ''}Screening results are preliminary and support, but do not replace, the University's official evaluation. Trends and estimates are basic statistics.</p></div>`,
      i() {
        b.i();
      },
    };
  },

  // ---------------------------------------------------------------- Student portal
  's-dashboard'() {
    const lt = latestTermOf(ME.id),
      t = analyzeStudent(ME),
      sm = coSummary(ME.id),
      cs = classSummary(ME.id),
      ltRecs = lt ? countedOf(ME.id, lt.id) : [],
      screens = myScreens();
    // Latest term summary. Major and Minor GWA are already in the cards above, so this box compares the latest
    // semester with the previous graded semester instead.
    const graded = t.series.filter(x => x.gwa != null),
      prev = graded.length > 1 ? graded[graded.length - 2] : null,
      curG = calcGWA(ltRecs),
      diff = prev && curG != null ? r2(curG - prev.gwa) : null,
      change =
        diff == null
          ? '—'
          : diff == 0
            ? 'No change'
            : `${diff > 0 ? '+' : '−'}${Math.abs(diff).toFixed(2)} <small class=text-muted>(${diff > 0 ? 'higher GWA: performance declined' : 'lower GWA: performance improved'})</small>`;
    const latestBox = lt
      ? `<dl class="kv kv-1 mb-0"><div><dt>Semester</dt><dd>${esc(lt.name)}</dd></div><div><dt>Semester GWA</dt><dd>${fx(curG)}</dd></div><div><dt>Previous semester GWA</dt><dd>${prev ? `${fx(prev.gwa)} <small class=text-muted>${esc(prev.name)}</small>` : '—'}</dd></div><div><dt>Change from previous</dt><dd>${change}</dd></div><div><dt>Subjects counted</dt><dd>${ltRecs.length}</dd></div><div><dt>Units counted</dt><dd>${ltRecs.reduce((m, r) => m + r.units, 0)}</dd></div><div><dt>Academic standing</dt><dd>${standingCell(ME)}</dd></div></dl>`
      : '<p class="small text-muted mb-0">No grades recorded yet.</p>';
    const classBox = `<div class="row g-2 mt-1"><div class=col-6><div class=stat>Major subjects<b>${cs.majorCount}</b><small>Latest Major GWA: ${cs.major ? fx(cs.major.gwa) : '—'}</small></div></div><div class=col-6><div class=stat>Minor subjects<b>${cs.minorCount}</b><small>Latest Minor GWA: ${cs.minor ? fx(cs.minor.gwa) : '—'}</small></div></div></div><a href=s-records.php class="btn btn-o btn-sm mt-3"><i class="bi bi-journal-text"></i> View Academic Records</a>`;
    return {
      h: `<section class=term-band aria-label="Your enrolment"><div><h2>Welcome, ${esc(ME.first || ME.name)}</h2><p>${esc(progName(ME.prog))} · ${yearLabel(ME.yr)}, Section ${esc(ME.sec)}</p></div>${lt ? termBadge(lt) : ''}</section>
<div class="row kpi-ledger">${trioCards(t)}</div>
<div class="row g-3 dash-row"><div class=col-lg-8><div class=panel><div class=chart-head><b>Your GWA per semester</b><small>Overall, Major and Minor GWA · lower is better · click a legend item to show or hide a line</small></div><div class=chart-box style="height:340px"><canvas id=c1 role=img aria-label="Your Overall, Major and Minor GWA"></canvas></div><a href=s-insights.php class="small d-inline-block mt-2">View trend details and estimate</a></div></div>
<div class=col-lg-4><div class="panel h-100"><b>Latest semester</b>${latestBox}</div></div></div>
<div class="row g-3 dash-row"><div class=col-lg-5><div class="panel h-100"><b>Major and Minor Subjects</b><small class="d-block text-muted">Subjects recorded so far (NSTP is listed as a Minor subject but not counted in any GWA)</small>${classBox}</div></div>
<div class=col-lg-7><div class="panel h-100"><b>Honors and awards screening</b><small class="d-block text-muted">Preliminary results, not official decisions</small><div class=mt-2>${screens.map(x => `<div class=attn><span>${x[0]}<br><small class=text-muted>${x[2]}</small></span>${x[1]}</div>`).join('')}</div><p class="small mb-0 mt-2">Verified activities: <b>${sm.verified}</b>${sm.rejected ? ` · <a href=s-cocurricular.php>${sm.rejected} rejected</a> (you can edit and resubmit)` : ''}${sm.submitted ? ` · ${sm.submitted} awaiting verification` : ''}</p><a href=s-honors.php class="btn btn-o btn-sm mt-3">View screening details</a></div></div></div>`,
      i() {
        trioChart('c1', { ...t, forecast: null, series: t.series });
      },
    };
  },
  's-profile'() {
    const ini = [ME.first, ME.last]
      .filter(Boolean)
      .map(x => x[0])
      .join('')
      .toUpperCase();
    return {
      h: `<div class="row g-3"><div class=col-lg-4><div class="panel profile-card h-100"><span class="avatar avatar-xl">${esc(ini)}</span><h5>${esc(ME.name)}</h5><p>${esc(progShort(ME.prog))} · ${yearLabel(ME.yr)}</p><small class=text-muted>Student number ${esc(ME.num)}</small></div></div>
<div class=col-lg-8><div class="panel h-100"><b>Student information</b><dl class=kv><div><dt>Student number</dt><dd>${esc(ME.num)}</dd></div><div><dt>${ID_LABEL}</dt><dd>${ME.id}</dd></div><div><dt>Last name</dt><dd>${esc(ME.last || '')}</dd></div><div><dt>First name</dt><dd>${esc(ME.first || '')}</dd></div><div><dt>Middle name</dt><dd>${esc(ME.middle || '—')}</dd></div><div><dt>Program</dt><dd>${esc(progName(ME.prog))}</dd></div><div><dt>Year level</dt><dd>${yearLabel(ME.yr)}</dd></div><div><dt>Section</dt><dd>${esc(ME.sec)}</dd></div><div><dt>Academic standing</dt><dd>${standingCell(ME)}</dd></div><div><dt>Academic status</dt><dd>${acadCell(ME)}</dd></div><div><dt>Account status</dt><dd>${acctPill(ME)}</dd></div></dl>
<small class=text-muted>Your profile is maintained by the administrator. Please report any incorrect detail to the administrator.</small></div></div></div>`,
    };
  },
  's-records'() {
    return {
      h: `<div class=panel><b>Student information</b>${recordInfo(ME)}</div>
<div class=panel><b>Semester history</b> <small class=text-muted>Oldest first. Use View grades to open a semester.</small><div id=gh></div></div>
<div class=panel id=grades><div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-2"><b>Subject grades</b><label class=visually-hidden for=ft>Academic term</label><select id=ft class="form-select w-auto"></select></div><div id=sg></div></div>`,
      i() {
        const hist = historyTerms(ME.id),
          terms = hist.length ? hist : ALL_TERMS.slice(-1);
        $('#ft').innerHTML =
          `<option value=${ALL_SEM}>All semesters</option>` +
          terms
            .slice()
            .reverse()
            .map(t => `<option value=${t.id}>${esc(t.name)}</option>`)
            .join('');
        $('#ft').value = (latestTermOf(ME.id) || terms[terms.length - 1] || {}).id || '';
        const draw = () => {
          const tid = $('#ft').value,
            rs = tid == ALL_SEM ? [] : recOf(ME.id, tid);
          $('#gh').innerHTML = historyTable(ME.id, tid);
          bindHistory(t => {
            $('#ft').value = t;
            draw();
          });
          $('#sg').innerHTML =
            tid == ALL_SEM
              ? allSemesters(ME.id, 'Not counted') + `<small class=text-muted>${CLS_NOTE}</small>`
              : rs.length
                ? termStats(rs) +
                  gradeTable(rs, 'Not counted') +
                  clsLegend() +
                  `<small class=text-muted>GWA = total of (units × grade) ÷ total units; Major and Minor GWA use only those subjects. NSTP is not counted.<br>${CLS_NOTE}</small>`
                : empty('journal', 'No subjects recorded for this term.');
        };
        $('#ft').onchange = draw;
        draw();
      },
    };
  },
  's-honors'() {
    const lt = latestTermOf(ME.id),
      L = evaluateHonors(ME),
      Dl = lt ? evaluateDeansList(ME, lt.id) : null;
    const card = (title, e, extra = '') =>
      `<div class=panel><div class="d-flex justify-content-between align-items-start flex-wrap gap-2"><div><b>${title}</b>${extra ? `<small class="d-block text-muted">${extra}</small>` : ''}</div>${ePill(e)}</div><p class="mt-2 mb-2">${esc(e.summary)}</p>${e.key == 'scope' ? '' : checklist(e) + reasons(e)}</div>`;
    return {
      h:
        DISC +
        card(
          'Latin Honors',
          L,
          L.gwa != null ? `GWA ${fx(L.gwa)}${L.category ? ' · ' + esc(L.category) + ' range' : ''}` : ''
        ) +
        (Dl
          ? card("Dean's List", Dl, `${esc(lt.name)}${Dl.gwa != null ? ' · Semester GWA ' + fx(Dl.gwa) : ''}`)
          : `<div class=panel><b>Dean's List</b><p class="mt-2 mb-0 text-muted">No grades recorded yet.</p></div>`),
    };
  },
  's-insights'() {
    const t = analyzeStudent(ME);
    return {
      h: `<div class="row kpi-ledger">${trioCards(t)}</div><div class="row kpi-ledger">${kpi('stars', 'Estimated next-semester GWA', t.forecast == null ? '—' : fx(t.forecast), t.forecast == null ? 'Needs 3 graded semesters' : 'Estimate only')}${kpi('lightbulb', 'Suggested action', `<span class=kpi-text>${esc(t.ss)}</span>`)}</div>
<div class=panel><div class=chart-head><b>Your Overall, Major and Minor GWA</b><small>Lower is better. The gold dashed line is an overall estimate, not a guaranteed result.</small></div><div class=chart-box style="height:300px"><canvas id=c1 role=img aria-label="Your Overall, Major and Minor GWA trends"></canvas></div>${trioValues(t)}<p class="small mt-3 mb-0"><b>Reason:</b> ${esc(t.status == 'insufficient' ? t.reason : t.rs)}</p>${t.flags.length ? `<ul class="small mt-1 mb-0">${t.flags.map(f => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}</div>`,
      i() {
        trioChart('c1', t);
      },
    };
  },
  's-cocurricular'() {
    if (!CO.ready) return { h: coUnavailable() };
    return {
      h: `<div class=note><i class="bi bi-info-circle"></i> ${CO_OFFICIAL_PROCESS}<br>${CO_AEI_RECORD} Only activities marked <b>Verified</b> in AEI are counted in your AEI summaries. You can edit or withdraw an activity while it is Submitted or Rejected; editing a rejected activity sends it back for review in AEI.</div><div id=msg></div>
<div class="row g-3"><div class=col-lg-4><div class="panel h-100">${profileCard(ME)}<div id=facts></div></div></div><div class=col-lg-8><div id=groups></div><div class=panel><div class="d-flex justify-content-between align-items-center flex-wrap gap-2"><b>My activities</b><button id=add class="btn btn-p btn-sm"><i class="bi bi-plus-lg"></i> Submit activity</button></div><div id=tb class="dense mt-2"></div></div></div></div>`,
      i() {
        const draw = () => {
          const sm = coSummary(ME.id);
          $('#facts').innerHTML = coFacts(ME, sm);
          $('#groups').innerHTML = groupCards(sm);
          $('#tb').innerHTML = actTable(
            actsOf(ME.id).sort((a, b) => b.year.localeCompare(a.year) || b.aid - a.aid),
            { self: true }
          );
          $$('.av').forEach(
            b =>
              (b.onclick = () => {
                const a = actsOf(ME.id).find(x => x.aid == +b.dataset.a);
                if (a) modal('Activity details', actDetail(a));
              })
          );
          $$('.ae').forEach(
            b =>
              (b.onclick = () =>
                activityForm(
                  actsOf(ME.id).find(x => x.aid == +b.dataset.a),
                  ME.id,
                  done
                ))
          );
          $$('.ad').forEach(
            b =>
              (b.onclick = () => {
                const a = actsOf(ME.id).find(x => x.aid == +b.dataset.a);
                if (a && confirm(`Withdraw “${actTitle(a)}”?`))
                  post(AUTH.urls.activities, { action: 'delete', aid: a.aid }, [b, 'Withdrawing...'])
                    .then(j => done(j.message))
                    .catch(x => flash(errList(x), 'danger'));
              })
          );
        };
        const done = m => {
          draw();
          flash(esc(m));
        };
        $('#add').onclick = () => activityForm(null, ME.id, done);
        draw();
      },
    };
  },
  's-notifications'() {
    const n = studentNotes();
    return {
      h: `<div class=panel>${n.length ? n.map(x => `<div class=note-row><i class="bi bi-bell" aria-hidden=true></i><span>${x}</span></div>`).join('') : '<p class="text-muted mb-0">No notifications.</p>'}</div>`,
    };
  },
  's-settings'() {
    return P.settingsBasic();
  },
};

// =====================================================================================
// Shared pieces: award details, co-curricular tables and forms
// =====================================================================================
const AWARD_TITLE = {
  latin: 'Latin Honors screening',
  deans: "Dean's List screening",
};
function awardDetail(e) {
  const s = e.s,
    good = e.good || e.recs || [],
    byTerm = ALL_TERMS.filter(t => good.some(r => r.tid == t.id));
  const facts =
    e.award == 'latin'
      ? `GWA used for screening: <b>${fx(e.gwa)}</b>${e.category ? ` (${esc(e.category)} range)` : ''}<br>Lowest grade: <b>${fx(e.low)}</b>${e.lowRec ? ` <small class=text-muted>${esc(e.lowRec.code)}, ${esc(termName(e.lowRec.tid))}</small>` : ''}`
      : e.award == 'deans'
        ? `Semester: <b>${esc(e.term ? e.term.name : '—')}</b><br>Semester GWA: <b>${fx(e.gwa)}</b> · Units: ${e.units}`
        : `Lowest grade: <b>${fx(e.low)}</b>${e.lowRec ? ` <small class=text-muted>${esc(e.lowRec.code)}, ${esc(termName(e.lowRec.tid))}</small>` : ''}<br>Verified co-curricular activities: <b>${e.co.verified}</b>`;
  const recTable =
    e.award == 'deans'
      ? e.recs.length
        ? tbl(
            ['Code', 'Description', 'Units', 'Grade'],
            e.recs.map(r => [
              esc(r.code),
              esc(r.title),
              r.units,
              r.grade > DEANS_RULES.maxMajorGrade + 1e-9 ? `<b>${f2(r.grade)}</b>` : f2(r.grade),
            ])
          )
        : ''
      : byTerm.length
        ? tbl(
            ['Academic term', 'Subjects', 'Units', 'GWA'],
            byTerm.map(t => {
              const a = good.filter(r => r.tid == t.id);
              return [esc(t.name), a.length, a.reduce((x, r) => x + r.units, 0), fx(calcGWA(a))];
            })
          )
        : '';
  modal(
    `${AWARD_TITLE[e.award]}: ${s.name}`,
    `<div class=row><div class=col-md-6><p class=mb-2><b>${esc(s.name)}</b> (${esc(s.num)})<br>${esc(progName(s.prog))}<br>${yearLabel(s.yr)}, Section ${esc(s.sec)}</p></div><div class=col-md-6><p class=mb-1>${ePill(e)}</p><p class=mb-2>${facts}</p></div></div>
 <p class=mb-2>${esc(e.summary)}</p>${e.key == 'scope' ? '' : `<b>Requirements</b>${checklist(e)}${reasons(e)}`}${recTable ? `<div class=mt-3><b>${e.award == 'deans' ? 'Subjects this semester' : 'Grades by term'}</b>${recTable}</div>` : ''}
 <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mt-3"><small class=text-muted>Preliminary screening, not an official decision.</small><a class="btn btn-o btn-sm" href="academic-records.php?id=${s.id}">Academic records</a></div>`
  );
}
// The signed-in student's screening results (status pill + short line), for the dashboard.
function myScreens() {
  const lt = latestTermOf(ME.id),
    L = evaluateHonors(ME),
    Dl = lt ? evaluateDeansList(ME, lt.id) : null;
  return [
    ['Latin Honors', ePill(L), esc(L.summary)],
    ["Dean's List", Dl ? ePill(Dl) : statusPill('scope'), Dl ? esc(lt.name) : 'No grades yet'],
  ];
}
const coUnavailable = () =>
  `<div class=panel>${empty('database-exclamation', 'Co-curricular records are not available yet.', A ? '<small>The database update for co-curricular activities has not been applied. See the installation guide.</small>' : '<small>Please contact the system administrator.</small>')}</div>`;
// Activity table. o.student = show the Student column; o.admin = Edit/Delete; o.self = student's own edit/withdraw
function actTable(list, o = {}) {
  if (!list.length) return '<p class="text-center text-muted py-4 mb-0">No activities recorded.</p>';
  const btn = a =>
    `<button class="btn btn-sm btn-o av" data-a=${a.aid} title="View" aria-label="View ${esc(actTitle(a))}"><i class="bi bi-eye"></i></button>` +
    (o.admin
      ? ` <button class="btn btn-sm btn-o ae" data-a=${a.aid} title="Edit" aria-label="Edit ${esc(actTitle(a))}"><i class="bi bi-pencil"></i></button> <button class="btn btn-sm btn-o ad" data-a=${a.aid} title="Delete" aria-label="Delete ${esc(actTitle(a))}"><i class="bi bi-trash"></i></button>`
      : o.self && a.ver != 'Verified'
        ? ` <button class="btn btn-sm btn-o ae" data-a=${a.aid} title="Edit" aria-label="Edit ${esc(actTitle(a))}"><i class="bi bi-pencil"></i></button> <button class="btn btn-sm btn-o ad" data-a=${a.aid} title="Withdraw" aria-label="Withdraw ${esc(actTitle(a))}"><i class="bi bi-x-lg"></i></button>`
        : '');
  return tbl(
    [...(o.student ? ['ID', 'Student'] : []), 'Activity', 'Category', 'Level', 'Academic year', 'Status', ''],
    list.map(a => [
      ...(o.student ? [`<span class=text-nowrap>${actId(a)}</span>`, `${esc(studentName(a.sid))}<br><small class=text-muted>${a.sid}</small>`] : []),
      `<b>${esc(actTitle(a))}</b>${a.org || a.role ? `<br><small class=text-muted>${esc([a.org, a.role].filter(Boolean).join(' · '))}</small>` : ''}`,
      esc(a.cat),
      esc(a.level),
      esc(a.year),
      vpill(a.ver) +
        (a.ver == 'Rejected' && a.remarks && o.self ? `<br><small class=text-muted>${esc(a.remarks)}</small>` : ''),
      btn(a),
    ])
  );
}
const actDetail =
  a => `<div class=row><div class="col-md-7"><h5 class=mb-1>${esc(actTitle(a))}</h5><p class="small text-muted mb-2">${actId(a)} · ${esc(studentName(a.sid))} (${a.sid})</p><p class=mb-2>${vpill(a.ver)}${a.bySelf ? ' <small class=text-muted>Submitted by the student</small>' : ''}</p></div><div class="col-md-5"><dl class="kv kv-1 mb-0"><div><dt>Category</dt><dd>${esc(a.cat)}</dd></div><div><dt>Level</dt><dd>${esc(a.level)}</dd></div><div><dt>Academic year</dt><dd>${esc(a.year)}</dd></div></dl></div></div>
<dl class="kv mt-2"><div><dt>Organization or event</dt><dd>${esc(a.org || '—')}</dd></div><div><dt>Position or role</dt><dd>${esc(a.role || '—')}</dd></div><div><dt>Recognition</dt><dd>${esc(a.achv || '—')}</dd></div></dl><p class="small mb-0"><b>Description:</b> ${esc(a.desc || '—')}</p>
${a.ver != 'Submitted' ? `<p class="small mt-2 mb-0"><b>${a.ver} by</b> ${esc(a.reviewer || 'the administrator')}${a.reviewedAt ? ' on ' + esc(a.reviewedAt.slice(0, 10)) : ''}${a.remarks ? `. Remarks: ${esc(a.remarks)}` : ''}</p>` : ''}`;
function activityForm(a, presetSid, done) {
  const e = !!a,
    self = !A;
  a = a || {
    sid: presetSid || (S[0] ? S[0].id : ''),
    title: '',
    cat: CATS[0],
    org: '',
    role: '',
    level: LEVELS[0],
    year: '',
    desc: '',
    achv: '',
    ver: 'Submitted',
  };
  const sel = (id, arr, v) =>
      `<select id=a_${id} class=form-select>${arr.map(x => `<option value="${esc(x)}" ${x == v ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`,
    fld = (id, l, v, ex = '') =>
      `<label class=form-label for=a_${id}>${l}</label><input id=a_${id} class=form-control value="${esc(v)}" ${ex}>`;
  const years = (() => {
    const ys = ALL_TERMS.map(t => t.ay).filter(Boolean);
    return [...new Set(ys)].reverse();
  })();
  const resubmit = e && self && a.ver == 'Rejected';   // a student correcting a rejected activity sends it back for verification
  modal(
    resubmit ? 'Correct and resubmit activity' : e ? 'Edit activity' : self ? 'Submit an activity' : 'Add activity',
    `<form id=af novalidate><div id=fe></div><div class="row g-3">
 ${self ? '' : `<div class=col-md-6><label class=form-label for=a_sid>Student</label><select id=a_sid class=form-select>${S.map(s => `<option value=${s.id} ${s.id == a.sid ? 'selected' : ''}>${esc(s.name)} (${esc(s.num)})</option>`).join('')}</select></div>`}
 <div class=col-md-6>${fld('title', 'Activity title', a.title, 'maxlength=80 required')}</div><div class=col-md-6><label class=form-label for=a_cat>Category</label>${sel('cat', CATS, a.cat)}</div>
 <div class=col-md-6>${fld('org', 'Organization or event', a.org, 'maxlength=60')}</div><div class=col-md-6>${fld('role', 'Position or role', a.role, 'maxlength=40 placeholder="e.g. Member, President, Participant"')}</div>
 <div class=col-md-6><label class=form-label for=a_level>Participation level</label>${sel('level', LEVELS, a.level)}</div><div class=col-md-6>${fld('year', 'Academic year', a.year, 'placeholder="2025-2026" list=ayl required')}<datalist id=ayl>${years.map(y => `<option value=${y}>`).join('')}</datalist></div>
 <div class=col-md-6>${fld('achv', 'Recognition', a.achv, 'maxlength=60 placeholder="e.g. 1st Place, Certificate"')}</div>${!self && !e ? `<div class=col-md-6><label class=form-label for=a_ver>Status</label>${sel('ver', Object.keys(VERIFY), a.ver)}</div>` : ''}
 <div class=col-12><label class=form-label for=a_desc>Description <small class=text-muted>(optional)</small></label><textarea id=a_desc class=form-control rows=2 maxlength=200>${esc(a.desc)}</textarea></div></div>
 ${resubmit && a.remarks ? `<div class="alert alert-warning py-2 small mt-3 mb-0"><b>Reason for rejection:</b> ${esc(a.remarks)}</div>` : ''}${self ? `<p class="small text-muted mt-3 mb-0">${resubmit ? 'Saving sends the activity back for review in AEI. ' : ''}This is an AEI record only. Keep your certificate: the official evaluation is the certificate portfolio you submit to OSA during the final examinations of the 2nd semester.</p>` : ''}
 <div class="text-end mt-3"><button type=button class="btn btn-o" data-bs-dismiss=modal>Cancel</button> <button class="btn btn-p">${resubmit ? 'Save and resubmit' : e ? 'Save changes' : self ? 'Submit for AEI review' : 'Add activity'}</button></div></form>`
  );
  $('#af').onsubmit = ev => {
    ev.preventDefault();
    $$('#af .is-invalid').forEach(x => x.classList.remove('is-invalid'));
    const o = {
      sid: self ? ME.id : +$('#a_sid').value,
      title: $('#a_title').value.trim(),
      cat: $('#a_cat').value,
      org: $('#a_org').value.trim(),
      role: $('#a_role').value.trim(),
      level: $('#a_level').value,
      year: $('#a_year').value.trim(),
      achv: $('#a_achv').value.trim(),
      desc: $('#a_desc').value.trim(),
    };
    if ($('#a_ver')) o.ver = $('#a_ver').value;
    const er = validateActivity(o);
    if (Object.keys(er).length) {
      Object.keys(er).forEach(k => {
        const x = $('#a_' + k);
        x && x.classList.add('is-invalid');
      });
      return ($('#fe').innerHTML =
        `<div class="alert alert-danger py-2 small">${Object.values(er).map(esc).join('<br>')}</div>`);
    }
    const b = $('#af button.btn-p');
    b.disabled = true;
    post(AUTH.urls.activities, e ? { action: 'update', aid: a.aid, activity: o } : { action: 'create', activity: o }, [b, 'Saving...'])
      .then(j => {
        hideModal();
        done(j.message);
      })
      .catch(x => {
        b.disabled = false;
        markErrors(x, {
          sid: 'a_sid',
          title: 'a_title',
          cat: 'a_cat',
          org: 'a_org',
          role: 'a_role',
          level: 'a_level',
          year: 'a_year',
          achv: 'a_achv',
          desc: 'a_desc',
        });
        $('#fe').innerHTML = `<div class="alert alert-danger py-2 small">${errList(x)}</div>`;
      });
  };
}
const GROUP_ICONS = [
  ['Leadership', 'people'],
  ['Organization', 'diagram-3'],
  ['Community', 'heart'],
  ['Competitions', 'trophy'],
  ['Training', 'award'],
];
const groupCards = sm =>
  `<div class="panel"><div class="d-flex flex-wrap gap-2">${GROUP_ICONS.map(g => `<div class=cat><i class="bi bi-${g[1]} pill" aria-hidden=true></i><br>${g[0]}<b>${sm.groups[g[0]]}</b></div>`).join('')}</div><small class="text-muted d-block mt-2">Verified activities by group. Submitted: ${sm.submitted} · Rejected: ${sm.rejected}</small></div>`;
const profileCard = s =>
  `<div class="text-center"><span class="avatar avatar-xl">${esc(
    [s.first, s.last]
      .filter(Boolean)
      .map(x => x[0])
      .join('')
      .toUpperCase()
  )}</span><h5 class="mt-3 mb-0">${esc(s.name)}</h5><p class="small text-muted mb-0">${esc(progShort(s.prog))} · ${yearLabel(s.yr)}, Section ${esc(s.sec)}<br>Student number ${esc(s.num)}</p></div>`;
const coFacts = (s, sm) =>
  `<dl class="kv kv-1 mt-3 mb-0"><div><dt>Verified activities</dt><dd>${sm.verified} of ${sm.total}</dd></div><div><dt>Highest verified level</dt><dd>${esc(sm.highest || '—')}</dd></div><div><dt>Latest GWA</dt><dd>${fx(curGWA(s))}</dd></div></dl>`;

// =====================================================================================
// Page shell: sidebar, header, notifications
// =====================================================================================
function shell() {
  const pg = !A && !RG && !O && !PC && !ME && KEY != 's-settings' ? P.unlinked() : P[KEY]();
  const nm = [
      AUTH.user.name || (A ? 'Administrator' : RG ? 'Registrar' : O ? 'Office of Student Affairs' : PC ? 'Program Chair' : ME ? ME.name : 'Student'),
      A ? 'Administrator' : RG ? 'Registrar' : O ? 'OSA' : PC ? 'Program Chair' : 'Student',
    ],
    ini = nm[0]
      .split(/[ ,]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map(x => x[0])
      .join('')
      .toUpperCase();
  const MQ = window.matchMedia('(max-width: 991.98px)'),
    SBK = 'aei_sidebar';
  try {
    if (localStorage.getItem(SBK) == 'collapsed') document.body.classList.add('sb-collapsed');
  } catch (e) {}
  document.title = PAGE + ' · ' + TITLE.main;
  const lt = A || RG || O || PC ? (R.some(counted) ? TERMS[TERMS.length - 1] : null) : ME && latestTermOf(ME.id);
  $('#app').innerHTML =
    `<a href=#content class="visually-hidden-focusable skip">Skip to content</a><aside id=side aria-label="Main navigation"><div class=brand><img src=assets/plmun-logo.png alt="PLMun seal" onerror="this.style.visibility='hidden'"><div class=brand-text><b>${esc(TITLE.short)}</b><small>Academic Excellence Intelligence</small></div></div><nav>${NAV.map(n => (NAV_GROUPS[n[0]] ? `<div class=ng>${NAV_GROUPS[n[0]]}</div>` : '') + `<a href=${n[0]}.php class="nl ${n[0] == KEY ? 'on' : ''}" title="${n[1]}" ${n[0] == KEY ? 'aria-current=page' : ''}><i class="bi bi-${n[2]}" aria-hidden=true></i><span class=lbl>${n[1]}</span></a>`).join('')}</nav><div class=side-foot><b>${A ? 'Admin Portal' : RG ? 'Registrar Portal' : 'Student Portal'}</b>${lt ? `Latest graded term: ${esc(lt.name)}` : 'Pamantasan ng Lungsod ng Muntinlupa'}</div></aside><div id=sbBackdrop></div>
 <div id=main><header id=top><div class="d-flex align-items-center gap-3"><button id=tg type=button aria-label="Toggle navigation menu" aria-controls=side aria-expanded=true title="Menu"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg></button><div class=top-title title="${esc(TITLE.full)}"><h6>${esc(TITLE.main)} ${DEMO ? '<span class=tag-demo title="All students and records in this installation are fictional">Demonstration data</span>' : ''}</h6><small class="d-none d-md-block">${esc(TITLE.sub)}</small></div></div>
 <div class="d-flex align-items-center gap-3">${RG || O || PC ? '' : `<div class=dropdown><a href=# id=bell data-bs-toggle=dropdown title="Notifications" aria-label="Notifications"><i class="bi bi-bell fs-5" aria-hidden=true></i><span id=dot></span></a><div class="dropdown-menu dropdown-menu-end p-2" style="min-width:280px"><b class=small>Notifications</b><div id=nl></div>${A ? '' : '<a href=s-notifications.php class="small d-block mt-1">View all</a>'}</div></div>`}
 <div class=dropdown><a href=# data-bs-toggle=dropdown class=user-btn aria-label="Account menu"><span class=avatar>${esc(ini)}</span><span class="d-none d-sm-block"><span class=u-name id=hn>${esc(nm[0])}</span><span class=u-role>${nm[1]}</span></span><i class="bi bi-chevron-down small d-none d-sm-inline" aria-hidden=true></i></a><ul class="dropdown-menu dropdown-menu-end"><li><span class="dropdown-item-text small text-muted" id=acctId>${esc(AUTH.user.username || '')}</span></li>${RG || O || PC ? '' : `<li><a class=dropdown-item href=${A ? 'settings' : 's-settings'}.php><i class="bi bi-gear"></i> Settings</a></li>`}<li><a class=dropdown-item href="${AUTH.urls.changePassword || 'change-password.php'}"><i class="bi bi-key"></i> Change password</a></li><li><hr class=dropdown-divider></li><li><button type=button class=dropdown-item id=logoutBtn><i class="bi bi-box-arrow-right"></i> Log out</button></li></ul></div></div></header>
 <main class=page id=content><div class=page-head><h1>${PAGE}</h1><p>${DESC[KEY] || ''}</p></div>${pg.h}</main></div>
 <div class="modal fade" id=m tabindex=-1 aria-labelledby=mt aria-hidden=true><div class="modal-dialog modal-lg modal-dialog-scrollable"><div class=modal-content><div class=modal-header><h6 id=mt class=m-0></h6><button class=btn-close data-bs-dismiss=modal aria-label=Close></button></div><div class=modal-body id=mb></div></div></div></div>`;
  const sync = () =>
    $('#tg').setAttribute(
      'aria-expanded',
      MQ.matches ? document.body.classList.contains('sb-open') : !document.body.classList.contains('sb-collapsed')
    );
  const closeDrawer = () => {
    document.body.classList.remove('sb-open');
    sync();
  };
  $('#tg').onclick = () => {
    if (MQ.matches) document.body.classList.toggle('sb-open');
    else {
      const c = document.body.classList.toggle('sb-collapsed');
      try {
        localStorage.setItem(SBK, c ? 'collapsed' : 'expanded');
      } catch (e) {}
    }
    sync();
  };
  $('#sbBackdrop').onclick = closeDrawer;
  document.addEventListener('keydown', e => {
    if (e.key == 'Escape' && document.body.classList.contains('sb-open')) closeDrawer();
  });
  $$('#side a').forEach(l =>
    l.addEventListener('click', () => {
      if (MQ.matches) closeDrawer();
    })
  );
  MQ.addEventListener('change', () => {
    closeDrawer();
    sync();
  });
  sync();
  const refreshNotes = () => {
    if (RG || O || PC) return;
    const it = A ? actionItems() : null,
      sn = A ? [] : studentNotes();
    $('#nl').innerHTML = A
      ? it.length
        ? it
            .map(
              x =>
                `<a href="${x.href}" class="small border-top py-1 d-block text-decoration-none text-dark"><b>${x.n}</b> ${x.text}</a>`
            )
            .join('')
        : '<div class="small border-top py-1">Nothing needs attention.</div>'
      : sn
          .slice(0, 5)
          .map(n => `<div class="small border-top py-1">${n}</div>`)
          .join('');
    const d = $('#dot');
    if (d) d.style.display = (A ? it.length : sn.length) ? '' : 'none';
  };
  refreshNotes();
  if (!RG && !O && !PC)
    $('#bell').addEventListener('show.bs.dropdown', () => {
      refreshNotes();
      const d = $('#dot');
      if (d) d.style.display = 'none';
    });
  const u = getUser();
  if (u.nt == 0 && $('#dot')) $('#dot').remove();
  if (u.cm) document.body.classList.add('small');
  pg.i && pg.i();
}
shell();
