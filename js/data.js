// =====================================================================================
// AEI - data and screening rules (js/data.js)
//
// This file holds NO page layout. It does three things:
//   1. Reads the data that PHP put in the page (window.AEI_BOOT), taken from the MySQL database.
//      Admin pages receive every student; Student pages receive ONLY the signed-in student's own data.
//   2. Calculates the GWA, the trends and the dashboard figures.
//   3. Applies the screening rules for Latin Honors, the Dean's List and the President's Award.
//
// The rules follow the PLMun Student Handbook. A requirement that the records cannot show is
// "Pending verification" and is never treated as met. No result is an official university decision.
// The server (includes/module1.php, includes/module4.php) checks every change again before saving.
// =====================================================================================

const BOOT = window.AEI_BOOT || {};
const M1 = BOOT.data || { terms: [], students: [], records: [] };

// -------------------------------------------------------------------------------------
// 1. PROGRAMS - the seven programs in the current system scope (2022 curricula in "PLMun Curricula by Program and
//    Year Level"). code = value stored in students.program; name = official name; short = label for tables and charts.
// -------------------------------------------------------------------------------------
const PROGRAMS = [
  { code: 'BSIT', name: 'Bachelor of Science in Information Technology', short: 'BS Information Technology' },
  { code: 'BSCS', name: 'Bachelor of Science in Computer Science', short: 'BS Computer Science' },
  { code: 'BSED-PE', name: 'Bachelor of Secondary Education Major in Physical Education', short: 'BSEd Physical Education' },
  { code: 'BSED-MATH', name: 'Bachelor of Secondary Education Major in Mathematics', short: 'BSEd Mathematics' },
  { code: 'BSPSY', name: 'Bachelor of Science in Psychology', short: 'BS Psychology' },
  { code: 'BSBA-OM', name: 'Bachelor of Science in Business Administration Major in Operations Management', short: 'BSBA Operations Management' },
  { code: 'BACOM', name: 'Bachelor of Arts in Communication', short: 'BA Communication' },
];
// Codes stored by earlier versions, read as the current code (existing records stay valid; the new code is stored
// the next time the student is saved). Same list as M1_PROGRAM_ALIASES in includes/module1.php.
// 'BSEd' is NOT mapped: it cannot be split into PE or Mathematics automatically.
const PROGRAM_ALIASES = { 'BS Psychology': 'BSPSY', BSBA: 'BSBA-OM' };
const progCode = code => PROGRAM_ALIASES[code] || code;
const inScope = code => PROGRAMS.some(p => p.code == progCode(code));
function progOf(code) {
  const c = progCode(code);
  return PROGRAMS.find(p => p.code == c) || { code: code, name: `${code} (not in the current program list)`, short: `${code} (not in list)` };
}
const progName = code => progOf(code).name;
const progShort = code => progOf(code).short;
const yearLabel = y => ({ 1: '1st Year', 2: '2nd Year', 3: '3rd Year', 4: '4th Year' })[y] || 'Year ' + y;

// -------------------------------------------------------------------------------------
// 2. STUDENTS AND ACADEMIC TERMS
//    S[] = students: {id, num, name, last, first, middle, prog, yr, sec, st (standing), status, hasAccount}
// -------------------------------------------------------------------------------------
const S = M1.students.map(x => ({ ...x }));

// ALL_TERMS = every academic term in time order (table academic_terms, column sort_order).
const ALL_TERMS = M1.terms.map(t => ({
  id: t.id, // term code, e.g. "T6"
  name: t.ay && t.sem ? `AY ${t.ay.replace('-', '–')}, ${t.sem}` : t.name, // "AY 2025–2026, 2nd Semester"
  short:
    /^\d{4}-\d{4}$/.test(t.ay || '') && t.sem
      ? `${t.sem.replace(/ Semester$/, ' Sem')} ${t.ay.slice(0, 4)}–${t.ay.slice(7, 9)}` // "2nd Sem 2025–26" (chart labels)
      : t.name,
  legacy: t.name,
  ay: t.ay || '',
  sem: t.sem || '',
  loaded: !!t.loaded, // true when any student has a counted grade in this term
}));
// TERMS = terms that already have grades (used for chart axes). SEM = their short labels.
const TERMS = [],
  SEM = [];
function refreshTerms() {
  const graded = ALL_TERMS.filter(t => t.loaded);
  TERMS.length = 0;
  TERMS.push(...(graded.length ? graded : ALL_TERMS));
  SEM.length = 0;
  SEM.push(...TERMS.map(t => t.short));
}
refreshTerms();
const termName = id => (ALL_TERMS.find(t => t.id == id) || {}).name || String(id);

// Find a term from a CSV row's academic year ("2025-2026") and semester ("2nd Semester", "2nd", "second").
function termByYearSem(year, semester) {
  const key = s =>
    String(s || '')
      .trim()
      .toLowerCase()
      .replace(/\s*(semester|sem\.?)\s*$/, '')
      .trim()
      .replace(/^first$/, '1st')
      .replace(/^second$/, '2nd');
  year = String(year || '')
    .trim()
    .replace(/\s*[-–—]\s*/g, '-');
  if (!year || !key(semester)) return undefined;
  return ALL_TERMS.find(t => t.ay === year && key(t.sem) === key(semester));
}

// -------------------------------------------------------------------------------------
// 3. SUBJECT RECORDS AND GWA
//    R[] = rows of subject_records: {rid, sid, tid, code, title, units, grade, remarks, type, test}
//    type 'NSTP' : recorded and shown, but never counted in a GWA (Handbook, Grading System).
//    test true   : marked as a test record in the database; shown, never counted.
// -------------------------------------------------------------------------------------
// Grading scale (Student Handbook): 1.00-3.00 in steps of 0.25 = Passed, 5.00 = Failed.
// 4.0, INC, AW, unauthorized withdrawal and Dropped are not recorded yet (to be confirmed with the Registrar).
const GRADE_SCALE = ['1.00', '1.25', '1.50', '1.75', '2.00', '2.25', '2.50', '2.75', '3.00', '5.00'];
const SUBJECT_TYPES = ['Academic', 'NSTP'];
// Longest subject description: 120 after the database update 2026_11_subject_title_120.sql, otherwise 80.
const TITLE_MAX = +BOOT.titleMax || 80;
let R = M1.records.map(r => ({ ...r, type: r.type || 'Academic' }));

const isNstp = r => r.type == 'NSTP';
const counted = r => !r.test && !isNstp(r); // counted in every GWA
const recOf = (sid, tid) => R.filter(r => r.sid == sid && r.tid == tid); // all rows of one student in one term
const countedOf = (sid, tid) => recOf(sid, tid).filter(counted);
const nstpOf = sid => R.filter(r => r.sid == sid && !r.test && isNstp(r));
// Counted academic records of one student, all terms, with numbers converted.
const academicOf = sid =>
  R.filter(r => r.sid == sid && counted(r) && ALL_TERMS.some(t => t.id == r.tid)).map(r => ({
    ...r,
    grade: +r.grade,
    units: +r.units,
  }));

function latestTermOf(sid) {
  // latest term in which the student has counted grades
  for (let i = ALL_TERMS.length - 1; i >= 0; i--) if (countedOf(sid, ALL_TERMS[i].id).length) return ALL_TERMS[i];
  return null;
}
const firstTermOf = sid => ALL_TERMS.find(t => R.some(r => r.sid == sid && r.tid == t.id)) || null;

// -------------------------------------------------------------------------------------
// 3a. MAJOR / MINOR SUBJECT CLASSIFICATION - the ONLY place where it is decided (all pages call classifySubject).
//     TEMPORARY prototype rules given by the adviser for the demo data. They are NOT an official PLMun classification;
//     replace them when the official program subject lists are available.
//       Minor: GENED.., GEL 1000 / GEL 2000 / GEL 3000, PFIT.., RIZAL.. (in the checklists: RIZLW01), NSTP.. (or type NSTP)
//       GEL 1001-1004: the curriculum checklist (BSIT, ELECTIVE list) gives these as the choices for "Interdisciplinary
//       Elective 1" (CODE GEL1000 -> ACTUAL CODE e.g. GEL1004 "Gender and Society"), so they are in the GEL 1000 group.
//       Other GEL codes (e.g. choices for GEL 2000 / GEL 3000) are NOT listed in the available checklists: they stay
//       Major until the official list is received (pending verification).
//       Also Minor (exact codes, from the compiled 2022 curriculum summary): PROFED01-12, CHEMI11, ZOOLO11, HUMPA11,
//       PHYSI11, COMSH01-05.
//       Major: every other subject (default for program-specific professional subjects).
//     Codes are compared without spaces, dots, dashes or underscores, so "GEL 1000", "GEL-1000" and "GEL1000" match.
//     Each rule matches the WHOLE code, so e.g. "GEL10001" or "XGENED1" are not matched by accident.
// -------------------------------------------------------------------------------------
const MINOR_CODE_RULES = [
  { label: 'GENED', pattern: /^GENED\d*$/ },
  { label: 'GEL 1000 (and its elective choices GEL 1001-1004) / GEL 2000 / GEL 3000', pattern: /^GEL(1000|1001|1002|1003|1004|2000|3000)$/ },
  { label: 'PFIT', pattern: /^PFIT\d*$/ },
  { label: 'RIZAL', pattern: /^(RIZAL|RIZLW)\d*$/ },
  { label: 'NSTP', pattern: /^NSTP\d*$/ },
  // Subjects typed MINOR in "PLMun Curricula by Program and Year Level" (2022 curricula of 7 programs; a compiled
  // summary, NOT a Registrar-issued checklist: Registrar confirmation is still pending). Exact codes only:
  //   PROFED01-PROFED12 (professional education, BSEd PE and BSEd Math);
  //   CHEMI11, ZOOLO11, HUMPA11, PHYSI11 (General Chemistry, General Zoology, Human Physiology and Anatomy,
  //   General Physics - BS Psychology); COMSH01-COMSH05 (SocSci/Humanities Electives - BA Communication).
  { label: 'Curriculum Minor subjects (PROFED01-12, CHEMI11, ZOOLO11, HUMPA11, PHYSI11, COMSH01-05)',
    pattern: /^(PROFED(0[1-9]|1[0-2])|CHEMI11|ZOOLO11|HUMPA11|PHYSI11|COMSH0[1-5])$/ },
];
// Corrections for individual subject codes, e.g. { DSCMATH: 'Minor' }. Empty for now (no official list yet).
const SUBJECT_CLASS_OVERRIDES = {};
const normCode = code => String(code || '').toUpperCase().replace(/[\s.\-_]/g, '');
function classifySubject(r) {   // r = a subject record (or {code, type}); returns 'Major' or 'Minor'
  const code = normCode(r.code);
  if (SUBJECT_CLASS_OVERRIDES[code]) return SUBJECT_CLASS_OVERRIDES[code];
  if (r.type == 'NSTP') return 'Minor';
  return MINOR_CODE_RULES.some(rule => rule.pattern.test(code)) ? 'Minor' : 'Major';
}
const SUBJECT_CLASSES = ['Major', 'Minor'];

// GWA (Student Handbook, Grade Point Average):
//   multiply each subject's units by its grade, add the results, divide by the total units, round to 2 decimals.
//   Example: (3 x 1.25 + 3 x 2.00) / 6 = 9.75 / 6 = 1.625 -> 1.63
// The same formula is in PHP: m1_calc_gwa() in includes/module1.php.
function calcGWA(records) {
  let totalUnits = 0,
    totalPoints = 0;
  for (const r of records) {
    totalUnits += r.units;
    totalPoints += r.units * r.grade;
  }
  if (totalUnits === 0) return null;
  return Math.round((totalPoints / totalUnits) * 100) / 100;
}

// Major GWA / Minor GWA: the same unit-weighted formula, using only the Major (or Minor) subjects of `records`.
// `records` are already counted records (NSTP and test records excluded), so NSTP is never part of the Minor GWA.
const classGWA = (records, cls) => calcGWA(records.filter(r => classifySubject(r) == cls));

const autoRemark = g => (+g <= 3 ? 'Passed' : 'Failed'); // remarks always follow the grade
const normGrade = g => (/^\d(\.\d{1,2})?$/.test(String(g).trim()) ? (+g).toFixed(2) : String(g).trim()); // "1.5" -> "1.50"

// Checks used by Add subject, Edit grades and CSV import. Returns {field: message}; empty = valid.
function validateSubject(o) {
  const e = {},
    code = String(o.code || '').trim(),
    title = String(o.title || '').trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9 \-]{1,11}$/.test(code)) e.code = 'Subject code is required (2-12 letters or numbers).';
  if (title.length < 3 || title.length > TITLE_MAX || /[<>]/.test(title))
    e.title = `Subject description is required (3-${TITLE_MAX} characters).`;
  // Units: 1-12. 0 is accepted ONLY for subject type NSTP (curriculum checklists: NSTP001/NSTP002 have 0 units).
  if (!/^\d+$/.test(String(o.units).trim()) || +o.units > 12 || (+o.units < 1 && !(+o.units === 0 && o.type === 'NSTP')))
    e.units = +o.units === 0 && /^\d+$/.test(String(o.units).trim())
      ? 'Units must be from 1 to 12. 0 units is allowed only when the subject type is NSTP.'
      : 'Units must be a whole number from 1 to 12 (0 only for NSTP).';
  if (!GRADE_SCALE.includes(normGrade(o.grade)))
    e.grade = 'Enter a grade from the grading scale: 1.00 to 3.00 in steps of 0.25, or 5.00.';
  if (o.type && !SUBJECT_TYPES.includes(o.type)) e.type = 'Subject type must be Academic or NSTP.';
  return e;
}

// Small CSV reader for the import screens (handles quoted fields).
function parseCSV(text) {
  text = text.replace(/^﻿/, '');
  const rows = [];
  let row = [],
    field = '',
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c == '"' && text[i + 1] == '"') {
        field += '"';
        i++;
      } else if (c == '"') quoted = false;
      else field += c;
    } else if (c == '"') quoted = true;
    else if (c == ',') {
      row.push(field);
      field = '';
    } else if (c == '\n' || c == '\r') {
      if (c == '\r' && text[i + 1] == '\n') i++;
      row.push(field);
      field = '';
      if (row.some(x => x.trim())) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some(x => x.trim())) rows.push(row);
  return rows;
}

// After a change the server sends back the refreshed students and records; replace the copies here.
function m1Apply(d) {
  if (!d) return;
  S.length = 0;
  (d.students || []).forEach(x => S.push({ ...x }));
  R = (d.records || []).map(r => ({ ...r, type: r.type || 'Academic' }));
  R.filter(counted).forEach(r => {
    const t = ALL_TERMS.find(x => x.id == r.tid);
    if (t) t.loaded = true;
  });
  refreshTerms();
}

// -------------------------------------------------------------------------------------
// 4. SHARED PIECES OF THE THREE SCREENINGS
// -------------------------------------------------------------------------------------
// Result of a screening (key -> [label, colour]).
const STATUS = {
  candidate: ['Preliminary candidate', 'g'],
  review: ['Needs review', 'y'],
  notmet: ['Does not meet criteria', 'r'],
  scope: ['Not in screening scope', 'o'],
};
// The Dean's List and President's Award still have important pending requirements,
// so a positive result is worded more carefully: "Meets recorded criteria".
const statusOf = e => (e.award != 'latin' && e.key == 'candidate' ? ['Meets recorded criteria', 'g'] : STATUS[e.key]);
// Result of one requirement in a checklist.
const CHK = { passed: ['Met', 'g'], notmet: ['Not met', 'r'], pending: ['Pending verification', 'y'] };
// basis 'auto'   = evaluated automatically from the recorded grades (a verified Student Handbook rule);
// basis 'manual' = cannot be shown by the records; an office must verify it (always "Pending verification").
const check = (name, status, note = '', basis = 'auto') => ({ name, status, note, basis });
const manual = (name, note = '') => check(name, 'pending', note, 'manual');
const two = n => (n == null ? '—' : Number(n).toFixed(2));

// Terms WITHOUT records between a student's first and latest term with records.
// It may be a leave of absence or missing grades, so it is only flagged for verification.
function termGaps(recs) {
  const idx = ALL_TERMS.map((t, k) => (recs.some(r => r.tid == t.id) ? k : -1)).filter(k => k >= 0);
  if (!idx.length) return [];
  return ALL_TERMS.slice(idx[0], idx[idx.length - 1] + 1)
    .filter(t => !recs.some(r => r.tid == t.id))
    .map(t => t.name);
}
// NSTP status: 'none' (nothing recorded), 'passed' (latest attempt of every NSTP subject Passed) or 'failed'.
function nstpStatus(sid) {
  const rows = nstpOf(sid);
  if (!rows.length) return 'none';
  const latest = {}; // subject code -> its latest record
  for (const r of rows) {
    const k = ALL_TERMS.findIndex(t => t.id == r.tid);
    if (!latest[r.code] || k > latest[r.code].k) latest[r.code] = { k, r };
  }
  return Object.values(latest).every(x => x.r.remarks == 'Passed') ? 'passed' : 'failed';
}
// The record with the lowest grade (= the highest number, because 1.00 is the best grade).
const lowestGradeRecord = recs => recs.reduce((worst, r) => (!worst || r.grade > worst.grade ? r : worst), null);

// =====================================================================================
// 5. LATIN HONORS (Student Handbook, "Graduation Requirements, Honors and Awards")
//    GWA: Summa Cum Laude 1.00-1.20, Magna Cum Laude 1.21-1.44, Cum Laude 1.45-1.75
//    Grades not lower than: Summa 1.50, Magna 1.75, Cum Laude 2.00
//    Also: NSTP passed; no major violation; Certificate of Grades 1st-4th year; Dean and University Council.
// =====================================================================================
const HONORS_RULES = {
  screenYear: 4, // graduating students
  bands: [
    ['Summa Cum Laude', 1.0, 1.2],
    ['Magna Cum Laude', 1.21, 1.44],
    ['Cum Laude', 1.45, 1.75],
  ],
  maintain: { 'Summa Cum Laude': 1.5, 'Magna Cum Laude': 1.75, 'Cum Laude': 2.0 },
  pending: [
    'Complete Certificate of Grades, 1st to 4th year',
    'No major violation from 1st to 4th year',
    "Dean's recommendation and University Council deliberation",
  ],
};
// Honors category of a GWA, or null when it is outside every range.
function honorsBand(gwa) {
  if (gwa == null) return null;
  const band = HONORS_RULES.bands.find(b => gwa >= b[1] && gwa <= b[2]);
  return band ? band[0] : null;
}
// Is the lowest grade within the minimum for the category?
function checkLowestGrade(category, lowest) {
  const limit = HONORS_RULES.maintain[category];
  return { limit, ok: lowest <= limit };
}

function evaluateHonors(s) {
  const recs = academicOf(s.id),
    gaps = termGaps(recs),
    nstp = nstpStatus(s.id);
  const o = {
    s,
    award: 'latin',
    key: 'review',
    gwa: null,
    low: null,
    lowRec: null,
    category: null,
    good: recs,
    gaps,
    checks: [],
    reasons: [],
    summary: '',
  };
  const pending = HONORS_RULES.pending.map(n => manual(n));

  // Step 1: scope - only graduating (4th-year) students are screened.
  if (s.yr != HONORS_RULES.screenYear) {
    o.key = 'scope';
    o.summary = 'Screening applies to graduating (4th-year) students.';
    o.checks = [check('Graduating (4th-year) student', 'notmet')];
    return o;
  }
  if (!recs.length) {
    o.summary = 'No academic records yet.';
    o.checks = [
      check('GWA within a Latin Honors range', 'pending'),
      check('Minimum grade requirement', 'pending'),
      check('Records complete between first and latest term', 'pending'),
      check('NSTP passed', 'pending'),
      ...pending,
    ];
    return o;
  }
  // Step 2: GWA of all recorded semesters (NSTP not counted) -> honors category.
  o.gwa = calcGWA(recs);
  o.category = honorsBand(o.gwa);
  // Step 3: lowest grade against the minimum of that category.
  o.lowRec = lowestGradeRecord(recs);
  o.low = o.lowRec.grade;
  const grade = o.category ? checkLowestGrade(o.category, o.low) : null;
  const gradeFails = grade ? !grade.ok : o.low > 2.0; // without a category, 2.00 (the most lenient minimum) is shown

  // Explanations shown in the details window
  const where = `${o.lowRec.code}, ${termName(o.lowRec.tid)}`;
  o.reasons.push(
    o.category
      ? {
          t: 'ok',
          m: `GWA ${two(o.gwa)} (${recs.length} subjects, NSTP not counted) is within the ${o.category} range.`,
        }
      : { t: 'fail', m: `GWA ${two(o.gwa)} is outside the Latin Honors ranges (1.00–1.75).` }
  );
  if (grade)
    o.reasons.push({
      t: grade.ok ? 'ok' : 'fail',
      m: `Lowest grade ${two(o.low)} (${where}) ${grade.ok ? 'meets' : 'is lower than'} the ${two(grade.limit)} minimum for ${o.category}.`,
    });
  if (gaps.length)
    o.reasons.push({ t: 'warn', m: 'No records for ' + gaps.join('; ') + '. Verify enrollment and grades.' });
  if (nstp == 'none')
    o.reasons.push({ t: 'info', m: 'No NSTP record is entered; NSTP completion is verified with the Registrar.' });
  else
    o.reasons.push(
      nstp == 'passed'
        ? { t: 'ok', m: 'NSTP subjects recorded as Passed.' }
        : { t: 'warn', m: 'An NSTP subject is recorded as Failed; NSTP must be Passed.' }
    );

  // Step 4: checklist (anything the records cannot show stays Pending verification)
  o.checks = [
    check('GWA within a Latin Honors range', !o.category ? 'notmet' : gaps.length ? 'pending' : 'passed'),
    check(
      'Minimum grade requirement',
      gradeFails ? 'notmet' : grade && !gaps.length ? 'passed' : 'pending',
      grade ? `No grade lower than ${two(grade.limit)}` : ''
    ),
    check('Records complete between first and latest term', gaps.length ? 'pending' : 'passed'),
    check('NSTP passed', nstp == 'passed' ? 'passed' : nstp == 'failed' ? 'notmet' : 'pending'),
    ...pending,
  ];
  // Step 5: result
  if (!o.category || gradeFails) {
    o.key = 'notmet';
    o.summary = !o.category
      ? 'Based on the recorded grades, the GWA is outside the Latin Honors ranges.'
      : 'Based on the recorded grades, a grade is lower than the minimum for the category.';
  } else if (gaps.length || nstp == 'failed') {
    o.key = 'review';
    o.summary = gaps.length ? 'Missing term records need verification.' : 'NSTP is not yet recorded as Passed.';
  } else {
    o.key = 'candidate';
    o.summary = 'Meets the GWA and grade requirements in the recorded terms.';
  }
  return o;
}

// =====================================================================================
// 6. DEAN'S LIST (Student Handbook, "Honors and Awards") - screened per semester
//    2nd to 4th year; no grade lower than 1.75 in MAJOR subjects; no INC; full load; one-year residency;
//    full-time; no derogatory record; recommendation letter; "the required GPA"; Good Moral certificate.
//    The handbook does not give the required GPA, and the system does not record which subjects are
//    major subjects, so those items stay Pending verification.
// =====================================================================================
const DEANS_RULES = { years: [2, 3, 4], maxMajorGrade: 1.75 };

function evaluateDeansList(s, tid) {
  const recs = countedOf(s.id, tid).map(r => ({ ...r, grade: +r.grade, units: +r.units }));
  const o = {
    s,
    award: 'deans',
    key: 'review',
    term: ALL_TERMS.find(t => t.id == tid),
    recs,
    gwa: calcGWA(recs),
    units: recs.reduce((sum, r) => sum + r.units, 0),
    above: [],
    checks: [],
    reasons: [],
    summary: '',
  };

  if (!DEANS_RULES.years.includes(+s.yr)) {
    o.key = 'scope';
    o.summary = "The Dean's List covers 2nd- to 4th-year students.";
    o.checks = [check('2nd- to 4th-year student', 'notmet')];
    return o;
  }
  if (!recs.length) {
    o.key = 'scope';
    o.summary = 'No grades recorded for this semester.';
    o.checks = [check('Grades recorded for the semester', 'notmet')];
    return o;
  }
  // Grades lower than 1.75. If there are none, the major-subject requirement is surely met.
  // If there are some, only the Dean can say whether they are major subjects -> Needs review (never "Not met").
  o.above = recs.filter(r => r.grade > DEANS_RULES.maxMajorGrade);
  o.reasons.push({
    t: 'info',
    m: `Semester GWA ${two(o.gwa)} from ${recs.length} subjects (${o.units} units). NSTP is not counted.`,
  });
  o.reasons.push(
    o.above.length
      ? {
          t: 'warn',
          m:
            'Grades lower than 1.75: ' +
            o.above.map(r => `${r.code} (${two(r.grade)})`).join(', ') +
            '. The Dean confirms whether these are major subjects.',
        }
      : {
          t: 'ok',
          m: 'Every subject this semester has a grade of 1.75 or better, so the major-subject grade requirement is met.',
        }
  );
  o.checks = [
    check('2nd- to 4th-year student', 'passed'),
    check(
      'No grade lower than 1.75 in major subjects',
      o.above.length ? 'pending' : 'passed',
      o.above.length ? 'Confirm major subjects' : ''
    ),
    manual('No Incomplete (INC) grades', 'INC grades are not recorded in AEI'),
    manual("Required GPA for the Dean's List", 'Not stated in the Student Handbook'),
    manual('Full academic load for the semester', 'Official full load not confirmed'),
    manual('One-year residency; full-time student'),
    manual('No derogatory record (Guidance Office)'),
    manual('Recommendation letter and Certificate of Good Moral Character'),
  ];
  o.key = o.above.length ? 'review' : 'candidate';
  o.summary = o.above.length
    ? 'Grades lower than 1.75 recorded; major subjects to be confirmed.'
    : 'Meets the recorded grade requirement; other requirements pending.';
  return o;
}

// =====================================================================================
// 7. PRESIDENT'S AWARD (Student Handbook, "Honors and Awards")
//    Academic 50%: four-year residency; no grade lower than 2.0 in any subject; at least 18 academic units
//    per semester. Performance 30% (co-curricular), Verbal Communication 10%, Personality Projection 10%,
//    good moral character, final interview by the University President.
//    Only the grade requirement can be checked from the records. No score is calculated.
// =====================================================================================
const PRES_RULES = { screenYear: 4, minGrade: 2.0, minUnits: 18 };

function evaluatePresidents(s) {
  const recs = academicOf(s.id),
    gaps = termGaps(recs),
    co = coSummary(s.id);
  const terms = ALL_TERMS.filter(t => recs.some(r => r.tid == t.id));
  const unitsPerTerm = terms.map(t => recs.filter(r => r.tid == t.id).reduce((sum, r) => sum + r.units, 0));
  const lowestLoad = unitsPerTerm.length ? Math.min(...unitsPerTerm) : null;
  const o = {
    s,
    award: 'pres',
    key: 'review',
    good: recs,
    terms: terms.length,
    low: null,
    lowRec: null,
    co,
    checks: [],
    reasons: [],
    summary: '',
  };
  // 18-unit load (Student Handbook): automatic, but only ever "Met" (every recorded semester has 18+ academic units
  // and no semester is missing) or "Pending". Never "Not met": a missing subject record would lower a semester's units.
  const loadOk = lowestLoad != null && lowestLoad >= PRES_RULES.minUnits && !gaps.length;
  const load = check(
    'At least 18 academic units every semester',
    loadOk ? 'passed' : 'pending',
    lowestLoad == null ? '' : `Lowest recorded load: ${lowestLoad} units${loadOk ? '' : '; verify with the Registrar'}`
  );
  const pending = [
    manual('Four-year residency', `${terms.length} semester${terms.length == 1 ? '' : 's'} recorded`),
    manual('Co-curricular performance (30%)', `${co.verified} verified activit${co.verified == 1 ? 'y' : 'ies'}`),
    manual('Verbal communication (10%) and personality projection (10%)'),
    manual('Good moral character and final interview by the University President'),
  ];
  if (s.yr != PRES_RULES.screenYear) {
    o.key = 'scope';
    o.summary = 'Screening applies to graduating (4th-year) students.';
    o.checks = [check('Graduating (4th-year) student', 'notmet')];
    return o;
  }
  if (!recs.length) {
    o.summary = 'No academic records yet.';
    o.checks = [check('No grade lower than 2.00 in any subject', 'pending'), load, ...pending];
    return o;
  }
  o.lowRec = lowestGradeRecord(recs);
  o.low = o.lowRec.grade;
  const gradeFails = o.low > PRES_RULES.minGrade;
  o.reasons.push({
    t: gradeFails ? 'fail' : 'ok',
    m: `Lowest grade ${two(o.low)} (${o.lowRec.code}, ${termName(o.lowRec.tid)}) ${gradeFails ? 'is lower than' : 'meets'} the 2.00 requirement.`,
  });
  if (gaps.length)
    o.reasons.push({ t: 'warn', m: 'No records for ' + gaps.join('; ') + '. Verify enrollment and grades.' });
  o.reasons.push({
    t: 'info',
    m: `Supporting information: ${co.verified} verified co-curricular activities; the selection committee evaluates performance, communication and personality.`,
  });
  o.checks = [
    check(
      'No grade lower than 2.00 in any subject',
      gradeFails ? 'notmet' : gaps.length ? 'pending' : 'passed',
      'Recorded semesters only'
    ),
    load,
    ...pending,
  ];
  o.key = gradeFails ? 'notmet' : gaps.length ? 'review' : 'candidate';
  o.summary = gradeFails
    ? 'Based on the recorded grades, a grade is lower than 2.00.'
    : gaps.length
      ? 'Missing term records need verification.'
      : 'Meets the grade requirement in the recorded semesters; other criteria pending.';
  return o;
}

// =====================================================================================
// 8. PREDICTIVE ANALYTICS - basic statistics, no AI or machine learning.
//    Trend = slope of a straight line fitted through the student's semester GWAs (least squares).
//    The numbers below are monitoring settings of the system, not university policy.
// =====================================================================================
const ANALYTICS = { minTerms: 3, flat: 0.03, watchGwa: 2.0, failGrade: 5.0, scaleMin: 1.0, scaleMax: 5.0 };
const A_ORDER = { Improving: 0, Stable: 1, Declining: 2 };
const r2 = n => Math.round(n * 100) / 100;
const fx = n => (n == null ? '—' : Number(n).toFixed(2));

// One entry per graded term: {tid, name, pos (position in time), gwa, n (subjects), recs}.
function semesterSeries(sid) {
  return TERMS.map(t => {
    const recs = countedOf(sid, t.id).map(r => ({ ...r, grade: +r.grade, units: +r.units }));
    return {
      tid: t.id,
      name: t.name,
      pos: ALL_TERMS.findIndex(x => x.id == t.id),
      gwa: calcGWA(recs),
      majorGwa: classGWA(recs, 'Major'),
      minorGwa: classGWA(recs, 'Minor'),
      n: recs.length,
      recs,
    };
  });
}

// Straight-line (least-squares) trend through points {pos, gwa}; pos = semester position in time.
//   slope b = sum((x - avgX)(y - avgY)) / sum((x - avgX)^2)      intercept a = avgY - b x avgX
// A falling GWA means better grades, so a negative slope is "Improving" (1.75 -> 1.50 = improving).
function fitTrend(pts) {
  if (pts.length < ANALYTICS.minTerms) return { slope: null, intercept: null, trend: 'Insufficient Data' };
  const n = pts.length;
  const avgX = pts.reduce((t, p) => t + p.pos, 0) / n;
  const avgY = pts.reduce((t, p) => t + p.gwa, 0) / n;
  let top = 0,
    bottom = 0;
  for (const p of pts) {
    top += (p.pos - avgX) * (p.gwa - avgY);
    bottom += (p.pos - avgX) ** 2;
  }
  const slope = top / bottom;
  const slope4 = Math.round(slope * 10000) / 10000;
  return {
    slope,
    intercept: avgY - slope * avgX,
    trend: slope4 < -ANALYTICS.flat ? 'Improving' : slope4 > ANALYTICS.flat ? 'Declining' : 'Stable',
  };
}

// Trend of one category ('gwa' = Overall, 'majorGwa', 'minorGwa') over the semesters that have that category.
function categoryTrend(series, key) {
  const pts = series.filter(x => x[key] != null).map(x => ({ pos: x.pos, gwa: x[key], name: x.name }));
  const fit = fitTrend(pts);
  return { terms: pts.length, latest: pts.length ? pts[pts.length - 1] : null, slope: fit.slope, trend: fit.trend };
}

function analyzeStudent(s) {
  const C = ANALYTICS,
    series = semesterSeries(s.id),
    pts = series.filter(x => x.gwa != null);
  const latest = pts.length ? pts[pts.length - 1] : null;
  const o = {
    s,
    series,
    terms: pts.length,
    latest,
    slope: null,
    trend: 'Insufficient Data',
    forecast: null,
    clamped: false,
    direction: null,
    status: 'insufficient',
    flags: [],
    reason: '',
    nextName: null,
    rs: '',
    ss: '',
    major: categoryTrend(series, 'majorGwa'),   // {terms, latest {name, gwa}, slope, trend}
    minor: categoryTrend(series, 'minorGwa'),
  };
  if (pts.length < C.minTerms) {
    o.reason = `${pts.length} graded semester${pts.length == 1 ? '' : 's'} on record; a trend needs at least ${C.minTerms}.`;
    o.rs = 'Not enough semesters for a trend.';
    o.ss = 'No action needed.';
    return o;
  }
  // Overall trend: straight line through the semester GWAs (fitTrend above).
  const fit = fitTrend(pts);
  o.slope = fit.slope;
  o.trend = fit.trend;
  const a = fit.intercept;

  // Estimate = the same line one semester after the latest graded semester, kept within 1.00-5.00.
  o.nextPos = latest.pos + 1;
  o.nextName = o.nextPos < ALL_TERMS.length ? ALL_TERMS[o.nextPos].name : 'the next semester';
  const raw = a + o.slope * o.nextPos;
  o.forecast = r2(Math.min(C.scaleMax, Math.max(C.scaleMin, raw)));
  o.clamped = o.forecast !== r2(raw);
  const change = r2(o.forecast - latest.gwa);
  o.direction = change < -C.flat ? 'improvement' : change > C.flat ? 'a decline' : 'stable performance';

  // Support indicator (a monitoring aid, not a judgment)
  const aboveWatch = latest.gwa > C.watchGwa,
    failed = latest.recs.some(r => r.grade >= C.failGrade);
  if (o.trend == 'Declining')
    o.flags.push(`The GWA has risen by about ${o.slope.toFixed(2)} per semester (declining performance).`);
  if (aboveWatch)
    o.flags.push(`The latest semester GWA (${fx(latest.gwa)}) is above the ${fx(C.watchGwa)} monitoring level.`);
  if (failed) o.flags.push('A failing grade (5.00) was recorded in the latest semester.');
  o.status = o.flags.length ? 'needs' : 'ok';
  o.reason = o.flags.length ? o.flags.join(' ') : 'No monitoring flags.';

  // Short reason and suggested action shown in the table
  const parts = [];
  if (failed) parts.push('Failing grade in the latest semester.');
  if (o.trend == 'Declining') parts.push('GWA is rising.');
  if (aboveWatch) parts.push(`GWA above ${fx(C.watchGwa)}.`);
  if (!parts.length) parts.push(o.trend == 'Improving' ? 'GWA is falling (improving).' : 'GWA is consistent.');
  o.rs = parts.join(' ');
  o.ss = failed
    ? 'Review recent subject grades with the student.'
    : o.trend == 'Declining'
      ? 'Consider academic advising.'
      : aboveWatch
        ? 'Consider tutoring or advising.'
        : o.trend == 'Improving'
          ? 'Continue monitoring.'
          : 'Maintain performance.';
  return o;
}

// Major / Minor summary of one student (dashboards):
//   subject counts = recorded subjects of each kind (NSTP counted as a Minor subject, test records not counted);
//   latest = GWA of the latest semester that has subjects of that kind (NSTP not included in any GWA).
function classSummary(sid) {
  const recs = R.filter(r => r.sid == sid && !r.test), series = semesterSeries(sid);
  const latestOf = key => { const x = series.filter(e => e[key] != null).pop(); return x ? { gwa: x[key], name: x.name } : null; };
  return {
    majorCount: recs.filter(r => classifySubject(r) == 'Major').length,
    minorCount: recs.filter(r => classifySubject(r) == 'Minor').length,
    major: latestOf('majorGwa'),
    minor: latestOf('minorGwa'),
  };
}

// Recommended Academic Focus: which subject category may need attention, from the Major and Minor trends
// (categoryTrend above; the same straight-line rule as the overall trend; lower GWA = better).
// It is a suggestion for monitoring, not a diagnosis. Without enough semesters in BOTH categories there is
// no category-specific recommendation.
const FOCUS = {
  insufficient: ['Insufficient Data', 'Not enough graded semesters in Major and Minor subjects for a reliable category-specific recommendation.'],
  both: ['Major and Minor Subjects', 'Student may need academic support in both Major and Minor subjects due to declining performance in both categories.'],
  major: ['Major Subjects', 'Student should prioritize Major subjects because the program-related performance trend is declining.'],
  minor: ['Minor Subjects', 'Student should primarily focus on improving Minor subjects because the Minor subject performance trend is declining.'],
  improving: ['Maintain Performance', 'Maintain current academic practices and continue monitoring performance.'],
  stable: ['Maintain Performance', 'Maintain consistent academic performance and continue monitoring.'],
  overall: ['Monitor Overall GWA', 'The overall GWA trend is declining, but neither the Major nor the Minor trend is declining on its own. Continue monitoring; no single subject category stands out.'],
};
function academicFocus(a) {
  const mj = a.major.trend, mn = a.minor.trend;
  const pick = key => ({ key, focus: FOCUS[key][0], text: FOCUS[key][1] });
  if (mj == 'Insufficient Data' || mn == 'Insufficient Data') {
    const which = mj == 'Insufficient Data' && mn == 'Insufficient Data' ? 'Major and Minor' : mj == 'Insufficient Data' ? 'Major' : 'Minor';
    return { ...pick('insufficient'), text: `Not enough graded semesters in ${which} subjects (at least ${ANALYTICS.minTerms} are needed) for a reliable category-specific recommendation.` };
  }
  if (mj == 'Declining' && mn == 'Declining') return pick('both');
  if (mj == 'Declining') return pick('major');
  if (mn == 'Declining') return pick('minor');
  if (a.trend == 'Declining') return pick('overall');
  if (mj == 'Stable' && mn == 'Stable') return pick('stable');
  return pick('improving');   // both improving, or one improving and one stable
}

// Latest semester GWA of a student (null when no grades yet).
function curGWA(s) {
  const pts = semesterSeries(s.id).filter(x => x.gwa != null);
  return pts.length ? pts[pts.length - 1].gwa : null;
}

// Chart data for one student: every term from the student's first graded term to the latest graded term
// (a term without grades stays an empty point), plus the estimate when there is one.
function trendChartData(a) {
  const graded = a.series.filter(x => x.gwa != null);
  const lastIdx = ALL_TERMS.findIndex(t => t.id == (TERMS[TERMS.length - 1] || {}).id);
  if (!graded.length) return { labels: [], titles: [], actual: [], major: [], minor: [], estimate: null };
  const span = ALL_TERMS.slice(graded[0].pos, lastIdx + 1);
  const labels = span.map(t => t.short);
  const titles = span.map(t => t.name);   // full term names, for the chart tooltip
  const valueOf = key => span.map(t => {
    const x = a.series.find(e => e.tid == t.id);
    return x ? x[key] : null;   // null = no subjects of this kind in that term (shown as a gap, never invented)
  });
  const actual = valueOf('gwa'), major = valueOf('majorGwa'), minor = valueOf('minorGwa');
  let estimate = null;
  if (a.forecast != null) {
    estimate = labels.map(() => null);
    estimate[a.latest.pos - graded[0].pos] = a.latest.gwa; // the dashed line starts at the latest GWA
    let i = a.nextPos - graded[0].pos;
    if (i >= labels.length) {
      // the next term is not on the axis yet: add it
      labels.push((a.nextPos < ALL_TERMS.length ? ALL_TERMS[a.nextPos].short : 'Next semester') + ' (estimate)');
      titles.push((a.nextPos < ALL_TERMS.length ? ALL_TERMS[a.nextPos].name : 'Next semester') + ' (estimate)');
      actual.push(null);
      major.push(null);
      minor.push(null);
      estimate.push(null);
      i = labels.length - 1;
    }
    estimate[i] = a.forecast;
  }
  return { labels, titles, actual, major, minor, estimate };
}
// Student dashboard chart: the same axis, without the estimate.
function studentSeriesChart(sid) {
  const d = trendChartData({ ...analyzeStudent({ id: sid }), forecast: null });
  return { labels: d.labels, data: d.actual, major: d.major, minor: d.minor };
}

// =====================================================================================
// 9. CO-CURRICULAR ACTIVITIES (tables activities and activity_categories)
//    Status: Submitted -> Verified or Rejected. Only Verified activities are counted.
// =====================================================================================
const CO = BOOT.co || { ready: false, categories: [], levels: [], activities: [] };
let CATS = (CO.categories || []).slice();
// Display of manually typed activity titles in Proper Case: "COMMUNITY CLEANUP" / "community cleanup" -> "Community Cleanup".
// DISPLAY ONLY: the stored title is never changed, and the edit form shows it exactly as typed.
//   - A word written ALL IN CAPITALS or all in small letters is rewritten; a word that already starts with a capital
//     (for example "Clean-up", "Inter-School") is kept exactly as typed.
//   - Known acronyms and official names keep their official form (list below; add to it when needed).
//   - Roman numerals (II, IV) and words with digits (COVID-19, 3x3) are kept.
//   - A two-letter word in capitals (e.g. "IT" in "IT Week") is kept when the rest of the title is not in capitals,
//     because it is most likely an acronym. "it" is also an English word, so IT is not in the fixed list.
//   - Small words (and, of, the, ...) stay lowercase unless they are the first word.
const TITLE_KEEP = ['PLMun', 'PLM', 'BSIT', 'BSBA', 'BACOM', 'BSPS', 'BAPS', 'BSA', 'BSE', 'NSTP', 'ROTC', 'CWTS', 'LTS',
  'SSG', 'CSG', 'OSA', 'CHED', 'DepEd', 'DOST', 'DICT', 'DOH', 'DSWD', 'LGU', 'NGO', 'UN', 'ICT', 'AI', 'IoT', 'PE',
  'CPR', 'HR', 'PR', 'TV', 'QC', 'PH', 'CCS', 'CBA', 'CAS', 'COE', 'CTE', 'COVID', 'STEM', 'UI', 'UX', 'PC', 'AWS', 'SQL', 'PHP'];
const TITLE_SMALL = ['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'in', 'of', 'on', 'or', 'the', 'to', 'with', 'sa', 'ng'];
const TITLE_KEEP_MAP = Object.fromEntries(TITLE_KEEP.map(w => [w.toLowerCase(), w]));
function properTitle(text) {
  const fix = (part, isFirst) => {
    const lower = part.toLowerCase(),
      base = lower.replace(/(['’]s)?[.'’]*$/, ''),   // "plmun's" -> "plmun"
      keep = TITLE_KEEP_MAP[base];
    if (keep) return keep + lower.slice(base.length);
    if (/\d/.test(part) || /^(I|II|III|IV|V|VI|VII|VIII|IX|X)$/.test(part)) return part;
    if (!isFirst && TITLE_SMALL.includes(lower)) return lower;
    return lower.charAt(0).toUpperCase() + lower.slice(1);
  };
  const s = String(text || ''),
    shouting = s === s.toUpperCase();   // the whole title typed in capitals
  let first = true;
  // a "word" includes hyphens, so "Clean-up" or "Inter-School" stays one word
  return s.replace(/[A-Za-z0-9][A-Za-z0-9'’.&-]*/g, word => {
    const isFirst = first;
    first = false;
    const allCaps = word === word.toUpperCase(),
      allSmall = word === word.toLowerCase();
    if (!allCaps && !allSmall && !TITLE_KEEP_MAP[word.toLowerCase()]) return word;   // typed in mixed case: keep as typed
    if (allCaps && !shouting && /^[A-Z]{2}$/.test(word) && !TITLE_SMALL.includes(word.toLowerCase())) return word;   // likely an acronym
    return word
      .split('-')
      .map((p, k) => (p ? fix(p, isFirst && k == 0) : p))
      .join('-');
  });
}
const actTitle = a => properTitle(a && a.title);

let ACTS = (CO.activities || []).slice(); // {aid, sid, title, cat, org, role, level, year, achv, desc, ver, remarks, ...}
const LEVELS =
  CO.levels && CO.levels.length
    ? CO.levels
    : ['College', 'University', 'Barangay', 'City', 'Regional', 'National', 'International'];
const VERIFY = { Submitted: 'y', Verified: 'g', Rejected: 'r' }; // status -> colour
// Summary groups shown on the co-curricular pages.
const CO_GROUPS = {
  Leadership: ['Leadership'],
  Organization: ['Organization Membership'],
  Community: ['Community Involvement', 'Volunteer Activities'],
  Competitions: ['Academic Competition', 'Technical Competition'],
  Training: ['Seminar and Training'],
};
function m4Apply(co) {
  if (co) {
    CATS = (co.categories || []).slice();
    ACTS = (co.activities || []).slice();
  }
}
const studentName = sid => (S.find(s => s.id == sid) || { name: 'Unknown student' }).name;
const actsOf = sid => ACTS.filter(a => a.sid == sid);
const actId = a => 'ACT-' + String(a.aid).padStart(4, '0');

// Form checks (the server repeats them in m4_validate()). Returns {field: message}.
function validateActivity(o) {
  const e = {},
    title = String(o.title || '').trim(),
    bad = v => /[<>]/.test(v || '');
  if (!S.some(s => s.id == o.sid)) e.sid = 'Choose an existing student.';
  if (title.length < 3 || title.length > 80 || bad(title)) e.title = 'Activity title is required (3-80 characters).';
  if (!CATS.includes(o.cat)) e.cat = 'Choose a category.';
  if (String(o.org || '').length > 60 || bad(o.org)) e.org = 'Organization or event: up to 60 characters.';
  if (String(o.role || '').length > 40 || bad(o.role)) e.role = 'Position or role: up to 40 characters.';
  if (!LEVELS.includes(o.level)) e.level = 'Choose a participation level.';
  const y = String(o.year || '').match(/^(\d{4})-(\d{4})$/);
  if (!y || +y[2] != +y[1] + 1) e.year = 'Academic year must look like 2025-2026.';
  if (String(o.desc || '').length > 200 || bad(o.desc)) e.desc = 'Description: up to 200 characters.';
  if (String(o.achv || '').length > 60 || bad(o.achv)) e.achv = 'Recognition: up to 60 characters.';
  return e;
}

// Counts for one student. Only Verified activities go into the groups and the highest level.
function coSummary(sid) {
  const all = actsOf(sid),
    verified = all.filter(a => a.ver == 'Verified'),
    groups = {};
  for (const [g, cats] of Object.entries(CO_GROUPS)) groups[g] = verified.filter(a => cats.includes(a.cat)).length;
  const levels = verified.map(a => LEVELS.indexOf(a.level)).filter(i => i >= 0);
  return {
    total: all.length,
    verified: verified.length,
    submitted: all.filter(a => a.ver == 'Submitted').length,
    rejected: all.filter(a => a.ver == 'Rejected').length,
    groups,
    highest: levels.length ? LEVELS[Math.max(...levels)] : null,
  };
}

// =====================================================================================
// 10. DASHBOARD FIGURES - counts and averages of the results above (no extra rules).
//     Every figure comes from students, subject_records and activities (see documentation/SYSTEM_GUIDE.md).
// =====================================================================================
// Average per semester of a group of students' semester GWAs: Overall, Major and Minor. Each average is taken
// only over the students who have such subjects in that semester (n = number of students with a semester GWA).
// Used by the Dashboard chart "Average GWA per semester" and the Predictive Analytics group graph.
function termAverages(list) {
  const avg = arr => (arr.length ? arr.reduce((t, x) => t + x, 0) / arr.length : null);
  return TERMS.map(t => {
    const recsOf = s => countedOf(s.id, t.id).map(r => ({ ...r, grade: +r.grade, units: +r.units }));
    const g = list.map(s => calcGWA(recsOf(s))).filter(x => x != null);
    const gMajor = list.map(s => classGWA(recsOf(s), 'Major')).filter(x => x != null);
    const gMinor = list.map(s => classGWA(recsOf(s), 'Minor')).filter(x => x != null);
    return { short: t.short, name: t.name, n: g.length, avg: avg(g), major: avg(gMajor), minor: avg(gMinor) };
  });
}

// Predictive analytics by YEAR LEVEL (1st to 4th year). Every year level is always listed, even one without
// students or grades, so the screen shows WHY a year level has no trend (e.g. fewer than ANALYTICS.minTerms graded
// semesters) instead of leaving it out. Nothing is estimated for missing semesters.
const YEAR_LEVELS = [1, 2, 3, 4];
function yearLevelCoverage(analyses) {
  return YEAR_LEVELS.map(y => {
    const L = analyses.filter(a => +a.s.yr == y),
      graded = L.filter(a => a.terms > 0),
      n = graded.map(a => a.terms);
    return {
      yr: y,
      students: L.length,
      withGrades: graded.length,
      withTrend: L.filter(a => a.trend != 'Insufficient Data').length,
      minTerms: n.length ? Math.min(...n) : null,
      maxTerms: n.length ? Math.max(...n) : null,
    };
  });
}
// Average semester GWAs per year level (termAverages of each year level's students). Year levels without any
// graded semester are left out of the chart (they are still listed by yearLevelCoverage).
function yearLevelAverages(list) {
  return YEAR_LEVELS.map(y => ({ yr: y, terms: termAverages(list.filter(s => +s.yr == y)) })).filter(x => x.terms.some(t => t.n));
}

function executiveStats(list) {
  const avg = arr => (arr.length ? arr.reduce((t, x) => t + x, 0) / arr.length : null);
  const analyses = list.map(analyzeStudent);
  const graduating = list.filter(s => s.yr == HONORS_RULES.screenYear).map(evaluateHonors);
  const ids = new Set(list.map(s => s.id)),
    acts = ACTS.filter(a => ids.has(a.sid));
  const countKey = (arr, key) => arr.filter(e => e.key == key).length;
  const candidatesIn = cat => graduating.filter(e => e.key == 'candidate' && e.category == cat).length;
  const trend = t => analyses.filter(a => a.trend == t).length;
  const verifiedBy = cat => acts.filter(a => a.ver == 'Verified' && a.cat == cat).length;

  const programs = [...new Set(list.map(s => s.prog))]
    .sort((a, b) => progShort(a).localeCompare(progShort(b)))
    .map(p => {
      const members = list.filter(s => s.prog == p),
        memberIds = new Set(members.map(s => s.id));
      return {
        prog: p,
        students: members.length,
        avgGwa: avg(members.map(curGWA).filter(x => x != null)),
        honors: countKey(members.filter(s => s.yr == HONORS_RULES.screenYear).map(evaluateHonors), 'candidate'),
        support: members.map(analyzeStudent).filter(a => a.status == 'needs').length,
        verified: ACTS.filter(a => memberIds.has(a.sid) && a.ver == 'Verified').length,
      };
    });
  return {
    n: list.length,
    active: list.filter(s => s.status == 'Active').length,
    avgGwa: avg(list.map(curGWA).filter(x => x != null)), // average of each student's latest semester GWA
    // average of each student's latest Major GWA and latest Minor GWA (students without such subjects are skipped)
    avgMajor: avg(list.map(s => classSummary(s.id).major).filter(Boolean).map(x => x.gwa)),
    avgMinor: avg(list.map(s => classSummary(s.id).minor).filter(Boolean).map(x => x.gwa)),
    autoProbation: list.filter(s => probationCheck(s.id).met).length,
    // Average per semester of the students' semester GWAs: Overall, Major and Minor (each only over students who
    // have subjects of that kind in that semester).
    termAvg: termAverages(list),
    honors: {
      scope: graduating.length,
      candidate: countKey(graduating, 'candidate'),
      review: countKey(graduating, 'review'),
      notmet: countKey(graduating, 'notmet'),
      summa: candidatesIn('Summa Cum Laude'),
      magna: candidatesIn('Magna Cum Laude'),
      cum: candidatesIn('Cum Laude'),
    },
    trends: {
      Improving: trend('Improving'),
      Stable: trend('Stable'),
      Declining: trend('Declining'),
      'Insufficient Data': trend('Insufficient Data'),
    },
    support: analyses.filter(a => a.status == 'needs').length,
    co: {
      total: acts.length,
      verified: acts.filter(a => a.ver == 'Verified').length,
      submitted: acts.filter(a => a.ver == 'Submitted').length,
      rejected: acts.filter(a => a.ver == 'Rejected').length,
      byCategory: Object.fromEntries(CATS.map(c => [c, verifiedBy(c)])),
    },
    programs,
  };
}
const pl = (n, one, many) => (n == 1 ? one : many);
// Items for the "Needs attention" list and the notification bell.
function actionItems(st) {
  st = st || executiveStats(S);
  return [
    {
      n: st.co.submitted,
      text: pl(st.co.submitted, 'co-curricular activity to verify', 'co-curricular activities to verify'),
      href: 'cocurricular.php?status=Submitted',
      go: 'Review',
    },
    {
      n: st.honors.review,
      text: pl(st.honors.review, 'Latin Honors case needs review', 'Latin Honors cases need review'),
      href: 'honors.php',
      go: 'View',
    },
    {
      n: st.autoProbation,
      text: pl(
        st.autoProbation,
        'student for probation review (two 5.00 grades in the latest semester)',
        'students for probation review (two 5.00 grades in the latest semester)'
      ),
      href: 'profile.php',
      go: 'View',
    },
    {
      n: st.support,
      text: pl(st.support, 'student may need academic support', 'students may need academic support'),
      href: 'analytics.php',
      go: 'View',
    },
  ].filter(x => x.n > 0);
}

// =====================================================================================
// 11. PROBATION INDICATOR (Student Handbook, "Retention Policies")
//     Final grades of 5.00 in two subjects in a semester -> probation "upon the recommendation of the Dean".
//     Shown as an indicator only; the Standing field is set by the administrator.
// =====================================================================================
const STANDING_RULE = { failGrade: 5.0, failCount: 2 };
function probationCheck(sid) {
  const latest = latestTermOf(sid);
  if (!latest) return { met: false, count: 0, term: null };
  const fails = countedOf(sid, latest.id).filter(r => +r.grade >= STANDING_RULE.failGrade).length;
  return { met: fails >= STANDING_RULE.failCount, count: fails, term: latest.name };
}

// =====================================================================================
// 12. ACADEMIC STANDING - EVALUATED FROM THE RECORDS (never typed in during a profile import)
//     Only officially documented criteria are applied automatically:
//       * Probation criterion (Student Handbook, "Retention Policies"): two final grades of 5.00 in one semester.
//         Placement on probation is "upon the recommendation of the Dean", so the result is "For Probation Review",
//         not "Probation".
//     "Good Standing" has NO verified PLMun criterion in the available documents, so it is NEVER assigned
//     automatically: a student without the probation criterion stays "Pending Verification".
//     No counted grades at all -> "Insufficient Records" (nothing can be evaluated).
//     `recorded` = the standing an administrator recorded after confirmation (students.standing), shown beside the
//     evaluation, never mixed into it. Nothing here changes the database.
// =====================================================================================
const STANDING_EVAL = {
  insufficient: ['Insufficient Records', 'p'],
  review: ['For Probation Review', 'y'],
  pending: ['Pending Verification', 'o'],
};
const STANDING_RECORDED = ['Good Standing', 'Probation'];
function standingOf(s) {
  const pc = probationCheck(s.id);
  const key = !latestTermOf(s.id) ? 'insufficient' : pc.met ? 'review' : 'pending';
  const note = {
    insufficient: 'No counted grades are recorded yet, so the academic standing cannot be evaluated.',
    review: `${pc.count} grades of 5.00 in ${pc.term}: this meets the probation criterion in the Student Handbook. Placement on probation is upon the Dean's recommendation.`,
    pending: 'The probation criterion is not met in the latest semester. Good Standing is not assigned automatically because its official criteria are not yet confirmed by PLMun.',
  }[key];
  const recorded = STANDING_RECORDED.includes(s.st) ? s.st : null;
  return { key, label: STANDING_EVAL[key][0], color: STANDING_EVAL[key][1], note, recorded, term: pc.term };
}

// =====================================================================================
// 13. ACADEMIC STATUS (enrollment classification) - separate from the ACCOUNT status (Active / Inactive).
//     Stored as typed by the administrator (students.academic_status); never calculated.
//     The official definitions of these values are PENDING PLMun Registrar confirmation.
// =====================================================================================
const ACADEMIC_STATUSES = ['Regular', 'Irregular', 'UW', 'AW'];
const acadStatusText = s => (s && s.acad) || 'Not recorded';
