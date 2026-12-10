<?php
/**
 * OSA screening summaries (server side).
 *
 * The Office of Student Affairs (OSA) may see honors screening results and academic summaries, but NOT raw
 * subject-level grades. The browser screening rules (js/data.js) need the subject records, so this file runs the
 * SAME rules on the server and returns only the results: check statuses, the GWA of each semester, and the standing.
 * Subject records are never sent to OSA. Admin and Registrar keep the browser-side screening unchanged.
 *
 * Every rule here mirrors a function in js/data.js, named in its comment. If a rule changes there, change it here too.
 * The Node.js equivalence check in OSA_NOTES.md compares both versions.
 */

// js/data.js: HONORS_RULES (Latin Honors, Student Handbook "Graduation Requirements, Honors and Awards").
const OSA_HONORS_SCREEN_YEAR = 4;
const OSA_HONORS_BANDS = [
    ['Summa Cum Laude', 1.0, 1.2],
    ['Magna Cum Laude', 1.21, 1.44],
    ['Cum Laude', 1.45, 1.75],
];
const OSA_HONORS_MAINTAIN = [
    'Summa Cum Laude' => 1.5,
    'Magna Cum Laude' => 1.75,
    'Cum Laude' => 2.0,
];
const OSA_HONORS_PENDING = [
    'Complete Certificate of Grades, 1st to 4th year',
    'No major violation from 1st to 4th year',
    "Dean's recommendation and University Council deliberation",
];

// js/data.js: DEANS_RULES (Dean's List, screened per semester).
const OSA_DEANS_YEARS = [2, 3, 4];
const OSA_DEANS_MAX_MAJOR_GRADE = 1.75;

// js/data.js: STANDING_RULE, STANDING_EVAL, STANDING_RECORDED (Student Handbook, "Retention Policies").
const OSA_STANDING_FAIL_GRADE = 5.0;
const OSA_STANDING_FAIL_COUNT = 2;
const OSA_STANDING_EVAL = [
    'insufficient' => ['Insufficient Records', 'p'],
    'review' => ['For Probation Review', 'y'],
    'pending' => ['Pending Verification', 'o'],
];
const OSA_STANDING_RECORDED = ['Good Standing', 'Probation'];

/** One requirement line, same shape as check() in js/data.js. */
function osa_check(string $name, string $status, string $note = '', string $basis = 'auto'): array
{
    return ['name' => $name, 'status' => $status, 'note' => $note, 'basis' => $basis];
}

/** Manual requirement (cannot be shown by the records): always "pending", same as manual() in js/data.js. */
function osa_manual(string $name, string $note = ''): array
{
    return osa_check($name, 'pending', $note, 'manual');
}

/** Math.round(x * 100) / 100 as in calcGWA() in js/data.js (not PHP round(), so the results match the browser). */
function osa_round2(float $value): float
{
    return floor($value * 100 + 0.5) / 100;
}

/** calcGWA() in js/data.js: sum(units x grade) / sum(units). Null when there are no units. */
function osa_gwa(array $records): ?float
{
    $units = 0;
    $points = 0.0;
    foreach ($records as $r) {
        $units += $r['units'];
        $points += $r['units'] * $r['grade'];
    }
    return $units === 0 ? null : osa_round2($points / $units);
}

/** Term name as the browser shows it: "AY 2025–2026, 2nd Semester" (js/data.js ALL_TERMS). */
function osa_term_name(array $t): string
{
    $ay = (string)($t['ay'] ?? '');
    $sem = (string)($t['sem'] ?? '');
    if ($ay !== '' && $sem !== '') {
        return 'AY ' . preg_replace('/-/', "\u{2013}", $ay, 1) . ', ' . $sem;
    }
    return (string)$t['name'];
}

/** A counted record: not test data and not NSTP (js/data.js counted()). */
function osa_is_counted(array $r): bool
{
    return empty($r['test']) && ($r['type'] ?? 'Academic') !== 'NSTP';
}

/** Honors category of a GWA (honorsBand() in js/data.js). */
function osa_honors_band(?float $gwa): ?string
{
    if ($gwa === null) {
        return null;
    }
    foreach (OSA_HONORS_BANDS as [$name, $low, $high]) {
        if ($gwa >= $low && $gwa <= $high) {
            return $name;
        }
    }
    return null;
}

/** Number of terms without records between the student's first and latest term (termGaps() in js/data.js). */
function osa_gap_count(array $academic, array $terms): int
{
    $present = [];
    foreach ($academic as $r) {
        $present[$r['tid']] = true;
    }
    $first = null;
    $last = null;
    foreach ($terms as $k => $t) {
        if (isset($present[$t['id']])) {
            $first ??= $k;
            $last = $k;
        }
    }
    if ($first === null) {
        return 0;
    }
    $gaps = 0;
    for ($k = $first; $k <= $last; $k++) {
        if (!isset($present[$terms[$k]['id']])) {
            $gaps++;
        }
    }
    return $gaps;
}

/** NSTP status: 'none', 'passed' or 'failed' (nstpStatus() in js/data.js). */
function osa_nstp_status(array $records, array $tIndex): string
{
    $rows = array_values(array_filter($records, fn($r) => empty($r['test']) && $r['type'] === 'NSTP'));
    if (!$rows) {
        return 'none';
    }
    $latest = [];
    foreach ($rows as $r) {
        $k = $tIndex[$r['tid']] ?? -1;
        if (!isset($latest[$r['code']]) || $k > $latest[$r['code']][0]) {
            $latest[$r['code']] = [$k, $r];
        }
    }
    foreach ($latest as [, $r]) {
        if ($r['remarks'] !== 'Passed') {
            return 'failed';
        }
    }
    return 'passed';
}

/** The highest (worst) grade of the records; 1.00 is the best grade (lowestGradeRecord() in js/data.js). */
function osa_lowest_grade(array $academic): ?float
{
    $worst = null;
    foreach ($academic as $r) {
        if ($worst === null || $r['grade'] > $worst) {
            $worst = $r['grade'];
        }
    }
    return $worst;
}

/** Latin Honors result (evaluateHonors() in js/data.js). Only summaries and check results; no grade values. */
function osa_honors(int $yr, array $academic, int $gaps, string $nstp): array
{
    $pending = array_map(fn($n) => osa_manual($n), OSA_HONORS_PENDING);
    $out = ['key' => 'review', 'category' => null, 'gwa' => null, 'summary' => '', 'checks' => []];

    // Step 1: scope - only graduating (4th-year) students are screened.
    if ($yr !== OSA_HONORS_SCREEN_YEAR) {
        $out['key'] = 'scope';
        $out['summary'] = 'Screening applies to graduating (4th-year) students.';
        $out['checks'] = [osa_check('Graduating (4th-year) student', 'notmet')];
        return $out;
    }
    if (!$academic) {
        $out['summary'] = 'No academic records yet.';
        $out['checks'] = array_merge([
            osa_check('GWA within a Latin Honors range', 'pending'),
            osa_check('Minimum grade requirement', 'pending'),
            osa_check('Records complete between first and latest term', 'pending'),
            osa_check('NSTP passed', 'pending'),
        ], $pending);
        return $out;
    }

    // Steps 2 and 3: GWA -> category, then the lowest grade against the category minimum.
    $gwa = osa_gwa($academic);
    $category = osa_honors_band($gwa);
    $low = osa_lowest_grade($academic);
    $limit = $category !== null ? OSA_HONORS_MAINTAIN[$category] : null;
    $gradeFails = $category !== null ? !($low <= $limit) : $low > 2.0;

    // Step 4: checklist.
    $checks = [
        osa_check('GWA within a Latin Honors range', $category === null ? 'notmet' : ($gaps > 0 ? 'pending' : 'passed')),
        osa_check(
            'Minimum grade requirement',
            $gradeFails ? 'notmet' : (($limit !== null && $gaps === 0) ? 'passed' : 'pending'),
            $limit !== null ? 'No grade lower than ' . sprintf('%.2f', $limit) : ''
        ),
        osa_check('Records complete between first and latest term', $gaps > 0 ? 'pending' : 'passed'),
        osa_check('NSTP passed', $nstp === 'passed' ? 'passed' : ($nstp === 'failed' ? 'notmet' : 'pending')),
    ];
    $out['gwa'] = $gwa;
    $out['category'] = $category;
    $out['checks'] = array_merge($checks, $pending);

    // Step 5: result.
    if ($category === null || $gradeFails) {
        $out['key'] = 'notmet';
        $out['summary'] = $category === null
            ? 'Based on the recorded grades, the GWA is outside the Latin Honors ranges.'
            : 'Based on the recorded grades, a grade is lower than the minimum for the category.';
    } elseif ($gaps > 0 || $nstp === 'failed') {
        $out['key'] = 'review';
        $out['summary'] = $gaps > 0 ? 'Missing term records need verification.' : 'NSTP is not yet recorded as Passed.';
    } else {
        $out['key'] = 'candidate';
        $out['summary'] = 'Meets the GWA and grade requirements in the recorded terms.';
    }
    return $out;
}

/** Dean's List result for one semester (evaluateDeansList() in js/data.js). $counted = counted records of that term. */
function osa_deans(int $yr, array $term, array $counted): array
{
    $out = [
        'key' => 'review',
        'term' => ['id' => $term['id'], 'name' => osa_term_name($term)],
        'gwa' => null,
        'units' => 0,
        'summary' => '',
        'checks' => [],
    ];
    // The browser computes the semester GWA and units before the scope checks; do the same here.
    $out['gwa'] = osa_gwa($counted);
    $out['units'] = array_sum(array_column($counted, 'units'));
    if (!in_array($yr, OSA_DEANS_YEARS, true)) {
        $out['key'] = 'scope';
        $out['summary'] = "The Dean's List covers 2nd- to 4th-year students.";
        $out['checks'] = [osa_check('2nd- to 4th-year student', 'notmet')];
        return $out;
    }
    if (!$counted) {
        $out['key'] = 'scope';
        $out['summary'] = 'No grades recorded for this semester.';
        $out['checks'] = [osa_check('Grades recorded for the semester', 'notmet')];
        return $out;
    }
    $above = count(array_filter($counted, fn($r) => $r['grade'] > OSA_DEANS_MAX_MAJOR_GRADE));
    $out['checks'] = [
        osa_check('2nd- to 4th-year student', 'passed'),
        osa_check('No grade lower than 1.75 in major subjects', $above ? 'pending' : 'passed', $above ? 'Confirm major subjects' : ''),
        osa_manual('No Incomplete (INC) grades', 'INC grades are not recorded in AEI'),
        osa_manual("Required GPA for the Dean's List", 'Not stated in the Student Handbook'),
        osa_manual('Full academic load for the semester', 'Official full load not confirmed'),
        osa_manual('One-year residency; full-time student'),
        osa_manual('No derogatory record (Guidance Office)'),
        osa_manual('Recommendation letter and Certificate of Good Moral Character'),
    ];
    $out['key'] = $above ? 'review' : 'candidate';
    $out['summary'] = $above
        ? 'Grades lower than 1.75 recorded; major subjects to be confirmed.'
        : 'Meets the recorded grade requirement; other requirements pending.';
    return $out;
}

/** Academic standing (standingOf() and probationCheck() in js/data.js). $latest = latest term with counted grades. */
function osa_standing(?array $latest, array $latestCounted, ?string $recorded): array
{
    $fails = $latest === null ? 0 : count(array_filter($latestCounted, fn($r) => $r['grade'] >= OSA_STANDING_FAIL_GRADE));
    $met = $latest !== null && $fails >= OSA_STANDING_FAIL_COUNT;
    $key = $latest === null ? 'insufficient' : ($met ? 'review' : 'pending');
    if ($key === 'insufficient') {
        $note = 'No counted grades are recorded yet, so the academic standing cannot be evaluated.';
    } elseif ($key === 'review') {
        $note = $fails . ' grades of 5.00 in ' . osa_term_name($latest) . ': this meets the probation criterion in the Student Handbook. Placement on probation is upon the Dean\'s recommendation.';
    } else {
        $note = 'The probation criterion is not met in the latest semester. Good Standing is not assigned automatically because its official criteria are not yet confirmed by PLMun.';
    }
    return [
        'key' => $key,
        'label' => OSA_STANDING_EVAL[$key][0],
        'color' => OSA_STANDING_EVAL[$key][1],
        'note' => $note,
        'recorded' => in_array($recorded, OSA_STANDING_RECORDED, true) ? $recorded : null,
        'term' => $latest === null ? null : osa_term_name($latest),
    ];
}

/**
 * Screening summaries for every student, keyed by student id. Built from the same records the browser would use,
 * but only results leave the server.
 *
 * @param array $students rows from m1_students() (id, yr, st, ...)
 * @param array $records  rows from m1_records() in record order
 */
function osa_screen_all(array $students, array $records, array $terms): array
{
    $tIndex = [];
    foreach ($terms as $k => $t) {
        $tIndex[$t['id']] = $k;
    }
    // js/data.js TERMS = the terms that have counted grades (any student). Its last entry is the last loaded term.
    $lastLoaded = null;
    foreach ($terms as $k => $t) {
        if (!empty($t['loaded'])) {
            $lastLoaded = $k;
        }
    }
    if ($lastLoaded === null) {
        $lastLoaded = count($terms) - 1;
    }

    $byStudent = [];
    foreach ($records as $r) {
        $byStudent[$r['sid']][] = $r;
    }
    $out = [];
    foreach ($students as $s) {
        $out[$s['id']] = osa_screen_student($s, $byStudent[$s['id']] ?? [], $terms, $tIndex, $lastLoaded);
    }
    return $out;
}

/** Summaries for one student. $recs = that student's records in record order. */
function osa_screen_student(array $s, array $recs, array $terms, array $tIndex, int $lastLoaded): array
{
    // Records grouped by term, in record order (same order as the browser's R array).
    $academic = [];   // counted records of known terms (academicOf)
    $counted = [];    // term id -> counted records (countedOf)
    $any = [];        // term id -> true when the student has any record in that term (firstTermOf, historyTerms)
    foreach ($recs as $r) {
        if (!isset($tIndex[$r['tid']])) {
            continue;
        }
        $any[$r['tid']] = true;
        if (osa_is_counted($r)) {
            $academic[] = $r;
            $counted[$r['tid']][] = $r;
        }
    }

    // Latest term with counted grades (latestTermOf()).
    $latestK = null;
    for ($k = count($terms) - 1; $k >= 0; $k--) {
        if (!empty($counted[$terms[$k]['id']])) {
            $latestK = $k;
            break;
        }
    }
    $latest = $latestK === null ? null : $terms[$latestK];
    $latestCounted = $latest === null ? [] : $counted[$latest['id']];

    $yr = (int)$s['yr'];
    $gaps = osa_gap_count($academic, $terms);
    $nstp = osa_nstp_status($recs, $tIndex);

    // Current GWA = GWA of the latest term that has a GWA (curGWA()).
    $current = null;
    foreach ($terms as $t) {
        if (!empty($counted[$t['id']])) {
            $g = osa_gwa($counted[$t['id']]);
            if ($g !== null) {
                $current = $g;
            }
        }
    }

    // GWA history: from the first term with any record to the later of the last loaded term and the student's last term.
    $history = [];
    $first = null;
    $lastOwn = -1;
    foreach ($terms as $k => $t) {
        if (isset($any[$t['id']])) {
            $first ??= $k;
            $lastOwn = $k;
        }
    }
    if ($first !== null) {
        for ($k = $first; $k <= max($lastLoaded, $lastOwn); $k++) {
            $tid = $terms[$k]['id'];
            $history[] = [
                'tid' => $tid,
                'name' => osa_term_name($terms[$k]),
                'gwa' => osa_gwa($counted[$tid] ?? []),
            ];
        }
    }

    $recorded = $s['st'] ?? null;
    return [
        'lat' => osa_honors($yr, $academic, $gaps, $nstp),
        'dean' => $latest === null ? null : osa_deans($yr, $latest, $latestCounted),
        'latestTerm' => $latest === null ? null : ['id' => $latest['id'], 'name' => osa_term_name($latest)],
        'gwa' => $current,
        'standing' => osa_standing($latest, $latestCounted, $recorded === null ? null : (string)$recorded),
        'history' => $history,
    ];
}
