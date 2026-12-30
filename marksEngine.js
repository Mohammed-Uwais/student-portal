/**
 * SheetJS Matrix Excel/CSV Marks Ingestion Engine & Progressive Table Renderer
 * Supports: ct1, cat1, as1, ct2, cat2, as2, total
 */

// Supported Test Types Metadata & Formatting Labels
export const TEST_TYPES = {
    ct1: { label: 'CT 1', fullName: 'Concept Test I', cssClass: 'phase-ct1' },
    cat1: { label: 'CAT 1', fullName: 'Continuous Assessment Test I', cssClass: 'phase-cat1' },
    as1: { label: 'AS 1', fullName: 'Assignment I', cssClass: 'phase-as1' },
    ct2: { label: 'CT 2', fullName: 'Concept Test II', cssClass: 'phase-ct2' },
    cat2: { label: 'CAT 2', fullName: 'Continuous Assessment Test II', cssClass: 'phase-cat2' },
    as2: { label: 'AS 2', fullName: 'Assignment II', cssClass: 'phase-as2' },
    total: { label: 'Total', fullName: 'Overall Total Marks', cssClass: 'phase-total' },
};

// Metadata column names to exclude when identifying subject columns
const METADATA_HEADERS = new Set([
    'regno', 'registerno', 'reg_no', 'register_no', 'reg no',
    'rollno', 'roll_no', 'roll no',
    'fullname', 'full_name', 'name', 'studentname', 'student_name',
    'department', 'dept', 'batch', 'batchyear', 'batch_year',
    'dob', 'dateofbirth', 'date_of_birth',
    'cgpa', 'attendance', 'accommodation', 'address',
    'parentname', 'parentnumber', 'phonenumber', 'photourl',
    'sno', 'slno', 's_no', 'sl_no', 'id'
]);

/**
 * Reads an Excel/CSV file using SheetJS (XLSX), extracts subject scores,
 * and writes/upserts them directly into Firebase Firestore and localStorage.
 */
export async function parseAndUpsertMatrixExcel(file, testType, db, buildRegNoMap, formatRegNoFn, setDocFn, docFn, injectionMode = 'override', updateDocFn = null) {
    if (!file) throw new Error('No file provided.');
    if (!testType) throw new Error('Please select a test type (e.g. CT1, CAT1, AS1).');
    if (typeof XLSX === 'undefined') throw new Error('SheetJS library (XLSX) is not loaded.');

    const data = await file.arrayBuffer();
    const workbook = XLSX.read(data, { type: 'array' });
    const firstSheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[firstSheetName];
    
    // Parse sheet to JSON rows with header array
    const rawJson = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });
    if (!rawJson || rawJson.length < 2) {
        throw new Error('The uploaded sheet is empty or missing data rows.');
    }

    const headers = rawJson[0].map(h => String(h).trim());
    
    // Locate student key header (regNo, rollNo, etc.)
    const keyHeader = headers.find(h => {
        const norm = h.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
        return norm === 'regno' || norm === 'registerno' || norm === 'rollno';
    });

    if (!keyHeader) {
        throw new Error('CSV/Excel must contain a "regNo" or "rollNo" column header.');
    }

    // Identify Subject columns (every non-empty header that isn't a metadata column)
    const subjects = headers.filter(h => {
        const norm = h.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
        return h.trim() !== '' && !METADATA_HEADERS.has(norm);
    });

    if (subjects.length === 0) {
        throw new Error('No subject columns found in sheet (e.g. MATHS, PHYSICS, CS).');
    }

    // Build key index from Firestore
    const regNoMap = await buildRegNoMap();

    const stats = { ok: 0, skipped: 0, errors: 0, total: rawJson.length - 1 };
    const rejectedList = [];
    const promises = [];

    // Parse data rows
    for (let i = 1; i < rawJson.length; i++) {
        const rowArray = rawJson[i];
        if (!rowArray || rowArray.every(cell => String(cell).trim() === '')) continue;

        // Build row object
        const row = {};
        headers.forEach((h, idx) => { row[h] = rowArray[idx] ?? ''; });

        const rawVal = String(row[keyHeader] || '').trim();
        if (!rawVal) {
            stats.skipped++;
            rejectedList.push(`Row ${i + 1}: Missing student identifier (${keyHeader})`);
            continue;
        }

        const rawUpper = rawVal.toUpperCase();
        const fmtVal = formatRegNoFn ? formatRegNoFn(rawVal) : rawVal;
        const resolvedId = regNoMap[rawVal] || regNoMap[rawUpper] || regNoMap[fmtVal];

        const rollNo = resolvedId || (rawVal.length <= 10 && !/^\d{12}$/.test(rawVal) ? rawUpper : null);

        if (!rollNo) {
            const reason = `Student ID "${rawVal}" not found in database. Ensure student profile exists.`;
            stats.skipped++;
            rejectedList.push(`Row ${i + 1}: ${reason}`);
            continue;
        }

        // Build subject -> score map for this testType
        const phaseScores = {};
        for (const subj of subjects) {
            const valStr = String(row[subj] ?? '').trim();
            if (valStr !== '') {
                const num = parseFloat(valStr);
                if (!isNaN(num)) {
                    phaseScores[subj] = num;
                }
            }
        }

        if (Object.keys(phaseScores).length === 0) {
            stats.skipped++;
            rejectedList.push(`Row ${i + 1} (${rollNo}): No score entries found for subjects`);
            continue;
        }

        // 1. Write to Firestore based on selected injection strategy mode
        if (injectionMode === 'insert' && updateDocFn) {
            // INSERT Mode (Destructive Replace): Complete phase map replacement
            // Wipes unmentioned past marks for this phase; only uploaded columns persist.
            promises.push(
                updateDocFn(docFn(db, 'students', rollNo), {
                    [`marks.${testType}`]: phaseScores
                }).catch(async () => {
                    // Fallback to setDoc with merge if document or marks map does not exist yet
                    return setDocFn(docFn(db, 'students', rollNo), {
                        marks: { [testType]: phaseScores }
                    }, { merge: true });
                }).then(() => {
                    stats.ok++;
                    // Sync to localStorage as complete phase overwrite
                    syncToLocalStorage(rollNo, testType, phaseScores, 'insert');
                }).catch(err => {
                    console.error(`[Matrix Engine] Row ${i + 1} (${rollNo}) INSERT write failed:`, err);
                    stats.errors++;
                    rejectedList.push(`Row ${i + 1} (${rollNo}): Firestore write error (${err.message})`);
                })
            );
        } else {
            // OVERRIDE Mode (Differential Merge): Column-level patch; untouched subjects persist
            promises.push(
                setDocFn(docFn(db, 'students', rollNo), {
                    marks: { [testType]: phaseScores }
                }, { merge: true })
                    .then(() => {
                        stats.ok++;
                        // Sync to localStorage with Object.assign differential merge
                        syncToLocalStorage(rollNo, testType, phaseScores, 'override');
                    })
                    .catch(err => {
                        console.error(`[Matrix Engine] Row ${i + 1} (${rollNo}) OVERRIDE write failed:`, err);
                        stats.errors++;
                        rejectedList.push(`Row ${i + 1} (${rollNo}): Firestore write error (${err.message})`);
                    })
            );
        }
    }

    await Promise.all(promises);
    return { stats, rejectedList, subjects, testType, injectionMode };
}

/**
 * LocalStorage cache helper supporting both INSERT and OVERRIDE modes
 */
function syncToLocalStorage(rollNo, testType, phaseScores, mode = 'override') {
    try {
        const raw = localStorage.getItem('studentMarksDB');
        const dbMap = raw ? JSON.parse(raw) : {};
        if (!dbMap[rollNo]) dbMap[rollNo] = {};
        if (mode === 'insert') {
            dbMap[rollNo][testType] = { ...phaseScores };
        } else {
            if (!dbMap[rollNo][testType]) dbMap[rollNo][testType] = {};
            Object.assign(dbMap[rollNo][testType], phaseScores);
        }
        localStorage.setItem('studentMarksDB', JSON.stringify(dbMap));
    } catch (e) { }
}

/**
 * Dynamically inspects all marks data for a student and renders a progressive matrix table
 * showing ONLY test columns that contain uploaded score data.
 *
 * @param {HTMLElement|string} container - Target DOM element or element ID
 * @param {Object} marksMap - Nested marks object from Firestore or localStorage
 */
export function renderProgressiveMarksTable(container, marksMap) {
    const el = typeof container === 'string' ? document.getElementById(container) : container;
    if (!el) return;

    if (!marksMap || typeof marksMap !== 'object' || Object.keys(marksMap).length === 0) {
        el.innerHTML = `
            <div class="empty-state">
                <p style="font-size:32px;margin-bottom:12px;">📋</p>
                <p>No academic marks published yet.</p>
                <p style="margin-top:8px;font-size:13px;color:var(--text-muted);">
                    Evaluation scores will automatically appear here once published by administration.
                </p>
            </div>
        `;
        return;
    }

    // Standard ordered test keys
    const CANONICAL_ORDER = ['ct1', 'cat1', 'as1', 'ct2', 'cat2', 'as2', 'total'];

    // 1. Discover all active test types that have at least one published (non-empty) score entry
    const hasPublishedScore = (phaseObj) => {
        if (!phaseObj || typeof phaseObj !== 'object') return false;
        return Object.values(phaseObj).some(v => v !== undefined && v !== null && String(v).trim() !== '');
    };

    const activeTestKeys = [];
    const allFoundKeys = Object.keys(marksMap);

    // Add canonical keys in order if present
    for (const key of CANONICAL_ORDER) {
        const matchingKey = allFoundKeys.find(k => k.toLowerCase() === key);
        if (matchingKey && hasPublishedScore(marksMap[matchingKey])) {
            activeTestKeys.push(matchingKey);
        }
    }

    // Add any non-canonical custom phase maps
    for (const key of allFoundKeys) {
        if (!activeTestKeys.includes(key) && hasPublishedScore(marksMap[key])) {
            activeTestKeys.push(key);
        }
    }

    if (activeTestKeys.length === 0) {
        el.innerHTML = `
            <div class="empty-state">
                <p style="font-size:32px;margin-bottom:12px;">📋</p>
                <p>No evaluation test scores available.</p>
            </div>
        `;
        return;
    }

    // 2. Discover all unique subject names that have at least one published (non-empty) score
    const subjectsSet = new Set();
    for (const testKey of activeTestKeys) {
        const scores = marksMap[testKey];
        if (scores && typeof scores === 'object') {
            Object.entries(scores).forEach(([subj, val]) => {
                if (val !== undefined && val !== null && String(val).trim() !== '') {
                    subjectsSet.add(subj);
                }
            });
        }
    }
    const subjectsList = Array.from(subjectsSet).sort();

    if (subjectsList.length === 0) {
        el.innerHTML = `
            <div class="empty-state">
                <p style="font-size:32px;margin-bottom:12px;">📋</p>
                <p>No evaluation test scores available.</p>
            </div>
        `;
        return;
    }

    // 3. Build Progressive Matrix Table HTML
    let tableHtml = `
        <div class="matrix-table-wrapper">
            <table class="matrix-table">
                <thead>
                    <tr>
                        <th class="subj-col">Subject</th>
                        ${activeTestKeys.map(k => {
                            const keyLower = String(k).toLowerCase();
                            const meta = TEST_TYPES[keyLower] || {
                                label: String(k).replace(/([a-zA-Z])(\d)/g, '$1 $2').replace(/(\d)([a-zA-Z])/g, '$1 $2').replace(/[-_]/g, ' ').toUpperCase().trim(),
                                cssClass: 'phase-custom'
                            };
                            return `
                                <th class="score-col">
                                    <span class="test-badge ${meta.cssClass}">${meta.label}</span>
                                </th>
                            `;
                        }).join('')}
                    </tr>
                </thead>
                <tbody>
                    ${subjectsList.map(subj => {
                        return `
                            <tr>
                                <td class="subj-name"><strong>${subj}</strong></td>
                                ${activeTestKeys.map(testKey => {
                                    const phaseScores = marksMap[testKey] || {};
                                    const score = phaseScores[subj];
                                    if (score !== undefined && score !== null && score !== '') {
                                        const pLower = String(testKey).trim().toLowerCase().replace(/[\s_-]+/g, '');
                                        const num = parseFloat(score);
                                        const isFail = ((pLower === 'ct1' || pLower === 'ct2') && !isNaN(num) && num < 15) ||
                                                       ((pLower === 'cat1' || pLower === 'cat2') && !isNaN(num) && num < 30);
                                        const failClass = isFail ? 'score-fail' : '';
                                        return `<td class="score-val ${failClass}">${score}</td>`;
                                    } else {
                                        return `<td class="score-empty">—</td>`;
                                    }
                                }).join('')}
                            </tr>
                        `;
                    }).join('')}
                </tbody>
            </table>
        </div>
    `;

    el.innerHTML = tableHtml;
}

/**
 * Canonical Department Normalization Engine
 * Maps raw department inputs (abbreviations, varying cases, whitespace)
 * into canonical system department strings:
 * ['AI&DS', 'CSE-A', 'CSE-B', 'ECE', 'EEE', 'MECH', 'IT']
 *
 * @param {string} val - Raw department value
 * @returns {string} Canonical department code
 */
export function normalizeDepartment(val) {
    if (!val) return 'AI&DS';
    const str = String(val).trim();
    if (!str) return 'AI&DS';

    const clean = str.toUpperCase().replace(/\s+/g, '');
    if (clean === 'AIDS' || clean === 'AI&DS' || clean === 'AI' || clean === 'AI/DS' || clean === 'AIANDDS' || clean.includes('ARTIFICIAL')) return 'AI&DS';
    if (clean === 'CSEA' || clean === 'CSE-A' || clean === 'CSE_A' || clean === 'CSE-1' || clean === 'CSE1') return 'CSE-A';
    if (clean === 'CSEB' || clean === 'CSE-B' || clean === 'CSE_B' || clean === 'CSE-2' || clean === 'CSE2') return 'CSE-B';
    if (clean === 'ECE' || clean === 'EC' || (clean.includes('ELECTRONIC') && clean.includes('COMMUNICATION'))) return 'ECE';
    if (clean === 'EEE' || clean === 'EE' || clean.includes('ELECTRICAL')) return 'EEE';
    if (clean === 'MECH' || clean === 'ME' || clean.includes('MECHANICAL')) return 'MECH';
    if (clean === 'IT' || clean.includes('INFORMATION')) return 'IT';

    const canonicalList = ['AI&DS', 'CSE-A', 'CSE-B', 'ECE', 'EEE', 'MECH', 'IT'];
    const match = canonicalList.find(c => c.toUpperCase() === clean);
    if (match) return match;

    return 'AI&DS';
}

/**
 * Dynamic Department Subject Discovery Engine
 *
 * Scans and extracts all unique subject keys actually present within a selected department's
 * student marks maps. Aggregates all common courses across $N$ students in department $X$,
 * while also capturing any unique course belonging to even an isolated single student.
 * Strictly suppresses and excludes any courses that do not exist in any student record for
 * that selected department. If targetDept is 'ALL', returns all unique subjects across the
 * entire system dataset.
 *
 * @param {Array<Object>} students - Array of student records { id, rollNo, regNo, department, marks, ... }
 * @param {string} targetDept - Department filter ('ALL', 'AI&DS', 'CSE-A', 'ECE', etc.)
 * @param {string|null} phaseKey - Optional specific evaluation phase to filter by (e.g. 'ct1', 'cat1', 'total'). If null or empty, scans all phases.
 * @param {Object|null} localMarksDB - Optional local browser studentMarksDB cache map { [rollNo]: { [phaseKey]: { [subject]: score } } }
 * @returns {Array<string>} Unique, alphabetically sorted array of discovered course names
 */
export function extractDepartmentCourses(students = [], targetDept = 'ALL', phaseKey = null, localMarksDB = null) {
    const isAll = !targetDept || String(targetDept).trim() === '' || String(targetDept).trim().toUpperCase() === 'ALL';
    const normTargetDept = isAll ? 'ALL' : normalizeDepartment(targetDept);
    const discoveredCourses = new Set();
    const targetPhase = (phaseKey && String(phaseKey).trim() && String(phaseKey).trim().toUpperCase() !== 'ALL')
        ? String(phaseKey).trim().toLowerCase()
        : null;

    // 1. Build an index mapping student identifiers to their normalized departments
    const studentDeptMap = new Map();
    if (Array.isArray(students)) {
        students.forEach(s => {
            if (!s) return;
            const sDept = normalizeDepartment(s.department || s.dept || '');
            const roll = (s.rollNo || s.id || '').toString().trim().toUpperCase();
            if (roll) studentDeptMap.set(roll, sDept);
            if (s.regNo) studentDeptMap.set(String(s.regNo).trim().toUpperCase(), sDept);
        });
    }

    // 2. Scan in-memory student records (Firestore-backed)
    if (Array.isArray(students)) {
        students.forEach(s => {
            if (!s) return;
            const sDept = normalizeDepartment(s.department || s.dept || '');
            // Strictly scope to target department
            if (!isAll && sDept !== normTargetDept) return;

            if (s.marks && typeof s.marks === 'object') {
                const collectPublishedKeys = (phaseObj) => {
                    if (!phaseObj || typeof phaseObj !== 'object') return;
                    Object.entries(phaseObj).forEach(([k, v]) => {
                        const clean = String(k).trim();
                        if (clean && v !== undefined && v !== null && String(v).trim() !== '') {
                            discoveredCourses.add(clean);
                        }
                    });
                };

                if (targetPhase) {
                    const matchedPhaseKey = Object.keys(s.marks).find(pk => pk.toLowerCase() === targetPhase);
                    if (matchedPhaseKey) collectPublishedKeys(s.marks[matchedPhaseKey]);
                } else {
                    Object.values(s.marks).forEach(ph => collectPublishedKeys(ph));
                }
            }
        });
    }

    // 3. Scan local browser marks cache (studentMarksDB)
    if (localMarksDB && typeof localMarksDB === 'object') {
        for (const [key, phases] of Object.entries(localMarksDB)) {
            if (!phases || typeof phases !== 'object') continue;
            const keyUpper = String(key).trim().toUpperCase();

            // Resolve department
            let sDept = studentDeptMap.get(keyUpper);
            if (!sDept) {
                if (/^(2[0-9])?(AD|AI)/i.test(keyUpper)) sDept = 'AI&DS';
                else if (/^(2[0-9])?(CS.*A|CS1)/i.test(keyUpper)) sDept = 'CSE-A';
                else if (/^(2[0-9])?(CS.*B|CS2)/i.test(keyUpper)) sDept = 'CSE-B';
                else if (/^(2[0-9])?EC/i.test(keyUpper)) sDept = 'ECE';
                else if (/^(2[0-9])?EE/i.test(keyUpper)) sDept = 'EEE';
                else if (/^(2[0-9])?ME/i.test(keyUpper)) sDept = 'MECH';
                else if (/^(2[0-9])?IT/i.test(keyUpper)) sDept = 'IT';
            }

            // CRITICAL SUPPRESSION: If target is a specific department,
            // strictly skip any record whose department is unknown or non-matching!
            if (!isAll && (!sDept || sDept !== normTargetDept)) {
                continue;
            }

            const collectPublishedLocalKeys = (phaseObj) => {
                if (!phaseObj || typeof phaseObj !== 'object') return;
                Object.entries(phaseObj).forEach(([k, v]) => {
                    const clean = String(k).trim();
                    if (clean && v !== undefined && v !== null && String(v).trim() !== '') {
                        discoveredCourses.add(clean);
                    }
                });
            };

            if (targetPhase) {
                const matchedPhaseKey = Object.keys(phases).find(pk => pk.toLowerCase() === targetPhase);
                if (matchedPhaseKey) collectPublishedLocalKeys(phases[matchedPhaseKey]);
            } else {
                Object.values(phases).forEach(ph => collectPublishedLocalKeys(ph));
            }
        }
    }

    // 4. Return deduplicated, alphabetically sorted list of discovered subject keys
    return Array.from(discoveredCourses).sort((a, b) =>
        a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
    );
}

// Global browser window attachment
if (typeof window !== 'undefined') {
    window.extractDepartmentCourses = extractDepartmentCourses;
    window.normalizeDepartment = normalizeDepartment;
}
