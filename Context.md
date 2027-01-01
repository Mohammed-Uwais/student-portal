# Student Information System Portal

Welcome to the **Student Information System Portal** project context and documentation. This document serves as the authoritative guide for system architecture, codebase directory mapping, database schemas, core business engines, component interactions, security practices, and validation specifications.

---

## 🏛️ System Architecture & Tech Stack

The Student Portal is engineered as a high-performance, secure, responsive Single-Page Application (SPA) implementing a **Serverless Architecture** powered by Google Cloud Firebase and SheetJS.

- **Frontend Core**: Semantic HTML5 and Vanilla JavaScript (ES Modules format). No third-party UI framework dependencies.
- **Styling**: Custom CSS3 utilizing CSS custom properties (tokens) implementing a futuristic **Glassmorphism Dark Theme** (backdrop blur filters, radial gradients, glowing borders, custom scrollbars, and responsive grid systems).
- **Multi-Device Responsiveness**: Adaptive media query breakpoints (`<= 768px`, `769px - 1024px`, `> 1024px`) supporting mobile devices, tablets, laptops, and desktop displays with responsive toolbar collapse and mobile navigation drawer toggles.
- **Multi-Department Support**: Standardized academic department architecture supporting exact canonical designations: `AI&DS`, `CSE-A`, `CSE-B`, `ECE`, `EEE`, `MECH`, and `IT`.
- **Database & Backend**: **Google Cloud Firebase Firestore v12+** (NoSQL document database).
- **Authentication**:
  - **Students**: Session-based Roll No + Date of Birth verification (`sessionStorage`).
  - **Admins**: **Google Cloud Firebase Authentication v12+** (`signInWithEmailAndPassword`) protecting the Administrative Command Center.
- **Matrix Excel & CSV Marks Engine**: Client-side **SheetJS (`xlsx` v0.18.5)** parsing matrix files (`regNo` / `rollNo` vs `Subject` columns) with atomic upserts into Firestore and sync to client-side `localStorage`.

---

## 📁 Codebase Directory Map

The repository consists of the following core files and test dataset packages:

*   [`firebase-config.js`](file:///c:/Student-Portal/firebase-config.js): Centralized ES module exporting `firebaseConfig` object (API Key, Auth Domain, Project ID, Storage Bucket, Messaging Sender ID, App ID, Measurement ID).
*   [`index.html`](file:///c:/Student-Portal/index.html): Student authentication login portal featuring:
    *   Roll Number & DOB verification against Firestore.
    *   Date Normalization Engine (`normalizeDate`) standardizing `YYYY-MM-DD`, `DD-MM-YYYY`, `DD/MM/YYYY`, `DD.MM.YYYY`.
    *   Session token persistence in `sessionStorage` (`isLoggedIn`, `activeRollNo`).
    *   Fixed floating Admin FAB button (`#adminFab`) navigating to command center.
    *   Non-blocking toast notification telemetry (`showToast`).
*   [`student-dashboard.html`](file:///c:/Student-Portal/student-dashboard.html): Pure SPA student profile and academic performance dashboard (Read-Only):
    *   **Auth Guard**: Bounces unauthenticated sessions back to `index.html`.
    *   **Persistent Header**: Displays ticking live clock (`#liveClock`) and tab navigation (`Profile` vs `My Marks`).
    *   **Profile View**: Displays student avatar (with automatic `ui-avatars.com` fallback generator), dynamic department header badge (`#viewDept`), quick stats grid (CGPA, Attendance, DOB, dynamically computed Age `calcAge`), and full student attributes list including **Department** (`#viewDepartment`) and **Batch Year** (`#viewBatch`).
    *   **Custom Attribute Guard**: Standard profile attributes (`department`, `dept`, `batch`, etc.) registered in `FIXED_PROFILE_KEYS` to prevent duplicate rendering under dynamic custom attributes (`formatAttributeLabel`).
    *   **My Marks View**: Progressive matrix table renderer (`renderProgressiveMarksTable`) dynamically displaying published evaluation phase columns (`ct1`, `cat1`, `as1`, `ct2`, `cat2`, `as2`, `total`) with red font fail score indicators (< 15 CT, < 30 CAT). Real-time refresh button (`loadMarksOnce(true)`).
*   [`admin.html`](file:///c:/Student-Portal/admin.html): Comprehensive Administrative Command Center featuring:
    *   **Firebase Authentication Gate**: `#loginGate` overlay requiring admin email/password before revealing the application shell (`#adminApp`).
    *   **Data Quality & Missing Attribute Audit Banner**: `#auditAlertContainer` displaying persistent alerts for missing non-critical attributes (e.g. Phone, Address, Parent Info, Photo URL, DOB) across imported records with individual and bulk Accept & Dismiss controls.
    *   **CSV / Excel Full Overwrite Import**: Accepts `.csv`, `.xlsx`, and `.xls` files via `parseSheetFile()` (using SheetJS for Excel with exact `raw: true` values and `normalizeDate()` for Excel serial dates), scanning all standard student attributes with an interactive Pre-Ingestion Audit Review Panel (`#overwriteReviewContainer`) for per-record Accept/Reject controls before committing to Firestore via `setDoc`.
    *   **CSV / Excel Partial Merge Import**: Accepts `.csv`, `.xlsx`, and `.xls` files via `parseSheetFile()`. Performs sparse field patching via `setDoc(docId, patch, { merge: true })` matching records by 12-digit `regNo` with Firestore fallback query.
    *   **Manual CRUD Section**:
        *   `Read Record`: Dual-key search (Roll No or 12-digit Reg No) displaying an inline profile summary card with Department designation.
        *   `Create Record`: Field-validated student onboarding with Department selection (`#m_department`) and automatic missing attribute audit registration.
        *   `Update Record`: Attribute patching by Roll No supporting Department updates (`#u_department`).
        *   `Delete Record`: Single record removal with mandatory DOB verification.
    *   **View All Students Directory & Dual Synchronized Filters**:
        *   Live database directory table sorted ascending by 12-digit **Register Number (`regNo`)** with clickable rows that trigger the inspector.
        *   Displays an 8-column layout including a dedicated **Dept** column with color-coded badges (`.dept-badge`).
        *   **Side-by-Side Toolbar Filters**:
            *   **Department Filter**: Dropdown filtering records across `All Departments`, `AI&DS`, `CSE-A`, `CSE-B`, `ECE`, `EEE`, `MECH`, and `IT`.
            *   **Dynamic Batch Filter**: Directly adjacent to Department filter; dynamically extracts every unique batch from loaded dataset using `Set` deduplication, ensuring full resilience for small cohorts (e.g. 1 student in `2014-2018`).
            *   **Default View**: Preserves full dataset visibility (`ALL` / `ALL`) on initial load and post-refresh.
    *   **Bulk Marks Ingestion**: SheetJS dropzone supporting `.xlsx`, `.xls`, and `.csv` matrix files for all 7 evaluation phases (`ct1`, `cat1`, `as1`, `ct2`, `cat2`, `as2`, `total`).
    *   **Student Inspector Side-Drawer**: Slide-over panel (`#sideDrawer`) providing complete student summary (including read-only Department display `🏛️ Dept: <strong>${currDept}</strong>`) and inline pencil edit controls (`✏`) for surgical score modifications using Firestore dot-notation (`marks.${phase}.${subject}`).
    *   **Danger Zone**: Global Marks Phase Purge (`deleteField()`) requiring security phrase confirmation (`DELETE {PHASE}`) and DOB-verified student deletion.
    *   **Automatic Input Reset & UI Refresher**: Central `refreshAdminUI(actionType)` function clearing inputs, resetting form selects, hiding review panels, and updating live tables post-operation.
*   [`marksEngine.js`](file:///c:/Student-Portal/marksEngine.js): Standalone ES module for SheetJS matrix parsing, subject column extraction (filtering out `METADATA_HEADERS` including `department`, `dept`, `batch`, `batchyear`), RegNo-to-RollNo resolution, Firestore upserting, `localStorage` caching (`studentMarksDB`), and dynamic progressive table rendering.
*   [`style.css`](file:///c:/Student-Portal/style.css): Central design engine defining CSS tokens (`:root`), glassmorphism dark-mode panels (`.glass-panel`), toast notifications (`.toast`), matrix tables (`.matrix-table`), phase badges (`.phase-badge`), department badges (`.dept-badge`), red fail score highlights (`.score-fail`), side-drawer (`.side-drawer`), audit alert cards (`.audit-card`), dropzones (`.csv-drop-zone`), view toolbar & synchronized filters (`.view-toolbar`, `.filter-select`), and responsive media queries (`<= 768px`). Light mode has been removed; all portal pages run strictly in dark mode.
*   [`test_datasets/`](file:///c:/Student-Portal/test_datasets): Comprehensive CSV and Excel (`.xlsx`) test suite containing sample datasets with full department integration:
    *   `01_full_student_overwrite_import.csv` / `.xlsx`: Full student onboarding dataset with diverse department designations (`AI&DS`, `CSE-A`, `CSE-B`, `ECE`, `EEE`, `MECH`, `IT`) and cohorts (including single-student test cohort `2014-2018`).
    *   `02_partial_merge_update.csv` / `.xlsx`: Partial attribute patch dataset supporting department, CGPA, and attendance updates.
    *   `03_marks_ct1.csv` to `09_marks_total.csv` (and `.xlsx`): Evaluation phase marks matrix datasets (CT1, CAT1, AS1, CT2, CAT2, AS2, TOTAL) incorporating metadata department columns.
    *   `10_bulk_delete_valid_students.csv` / `.xlsx`: 100% valid student records (`rollNo`, `dob`) to test clean bulk student deletion.
    *   `11_bulk_delete_with_validation_errors.csv` / `.xlsx`: Mixed test suite containing valid records, DOB mismatches, and non-existent roll numbers to test Fault-Tolerant post-process error reporting and Strict Transaction aborts.
    *   `12_marks_ct1_baseline_full.csv` / `.xlsx`: Comprehensive baseline marks matrix across 4 subjects (`BDA`, `CN`, `DVST`, `FSWDA`).
    *   `13_marks_ct1_override_patch.csv` / `.xlsx`: Differential patch dataset containing only 2 subjects (`BDA`, `DVST`) to test `OVERRIDE` mode preserving omitted subjects (`CN`, `FSWDA`).
    *   `14_marks_ct1_insert_destructive_replace.csv` / `.xlsx`: Destructive replacement dataset containing 2 subjects (`BDA`, `NNDL`) to test `INSERT` mode wiping old phase subjects.
    *   `15_marks_cat1_multi_department_courses.csv` / `.xlsx`: Multi-department evaluation phase marks dataset with department-specific subjects (`AI&DS`, `CSE-A`, `ECE`, `MECH`) to test granular phase, department, and course purging.
    *   `16_students_all_departments_showcase.csv` / `.xlsx`: 7 distinct students spanning all canonical departments (`AI&DS`, `CSE-A`, `CSE-B`, `ECE`, `EEE`, `MECH`, `IT`) to test manual CRUD department management and Student Dashboard full title resolution.
    *   `sample_5_students_with_custom_attributes.csv` / `.xlsx`: Dynamic MongoDB-style non-canonical attribute verification dataset with department integration.
    *   `sample_5_marks_quiz1_custom_phase.csv` / `.xlsx`: Non-canonical marks evaluation phase dataset with department metadata.

---

## 🗄️ Database Schema (`students` collection)

Records are stored in Firebase Firestore under the collection **`students`**. Every student's document is keyed by their uppercase **Roll Number** (e.g., `/students/24AD010`).

### 1. Document Fields Schema (`/students/{rollNo}`)

| Field Name | Type | Validation & Range Rules | Description |
| :--- | :--- | :--- | :--- |
| `accommodation` | `String` | `"Dayscholar"` or `"Hosteler"` | Accommodation status of student. |
| `address` | `String` | Non-empty text string | Residential postal address. |
| `attendance` | `Number` | Range: `0` to `100` | Overall attendance percentage. |
| `batch` | `String` | Format: e.g. `"2024-2028"` | Batch Year information. |
| `cgpa` | `Number` | Range: `0.00` to `10.00` | Cumulative Grade Point Average. |
| `department` | `String` | `"AI&DS"`, `"CSE-A"`, `"CSE-B"`, `"ECE"`, `"EEE"`, `"MECH"`, `"IT"` | Academic department / section designation (defaults defensively to `"AI&DS"`). |
| `dob` | `String` | ISO Normalized (`YYYY-MM-DD`) | Date of Birth used for verification. |
| `fullName` | `String` | Non-empty text | Official full student name. |
| `parentName` | `String` | Text string | Parent or guardian's full name. |
| `parentNumber` | `String` | Exactly 10 numerical digits | Phone number of parent/guardian. |
| `phoneNumber` | `String` | Exactly 10 numerical digits | Student's contact phone number. |
| `photoUrl` | `String` | Valid Image URI format | Direct link to student photo avatar. |
| `regNo` | `String` | Exactly 12 numerical digits | University registration number. |
| `marks` | `Map` | Sub-maps per phase (`ct1`, `cat1`, `as1`, `ct2`, `cat2`, `as2`, `total`) | Nested subject evaluation scores. |

---

### 2. Marks Sub-Map Schema (`marks.{phase}`)

Evaluation phase scores are stored as nested maps under the `marks` field:

```json
{
  "marks": {
    "ct1": { "MATHS": 42, "PHYSICS": 48, "CS": 45 },
    "cat1": { "MATHS": 88, "PHYSICS": 92, "CS": 95 },
    "as1": { "MATHS": 10, "PHYSICS": 10, "CS": 10 },
    "ct2": { "MATHS": 40, "PHYSICS": 45, "CS": 41 },
    "cat2": { "MATHS": 85, "PHYSICS": 89, "CS": 90 },
    "as2": { "MATHS": 10, "PHYSICS": 10, "CS": 10 },
    "total": { "MATHS": 95, "PHYSICS": 98, "CS": 96 }
  }
}
```

---

## ⚙️ Core Engines & Business Rules

1. **Department Normalization Engine (`normalizeDepartment(val)`)**:
   - Standardizes user and CSV inputs into canonical exact values: `['AI&DS', 'CSE-A', 'CSE-B', 'ECE', 'EEE', 'MECH', 'IT']`.
   - Handles case-insensitivity, spacing, and abbreviation variations (e.g. `"AIDS"`, `"AI & DS"`, `"CSEA"` $\to$ `"CSE-A"`).
   - Defensively falls back to `"AI&DS"` if undefined, empty, or unrecognized.

2. **Dual Synchronized View Filtering & Resilient Dynamic Batch Extraction**:
   - Toolbar provides side-by-side synchronized `<select>` dropdowns for Department and Batch filtering.
   - Batch options are dynamically extracted from loaded dataset documents via `Set` deduplication, ensuring full resilience so even single-student batches (e.g. `2014-2018`) auto-populate and filter cleanly.
   - Default view displays all records (`ALL` / `ALL`) without requiring interaction.

3. **Fail Score Threshold Rules**:
   - **Concept Tests (`ct1`, `ct2`)**: Score < **15** (out of 50) $\to$ Fail highlight (`.score-fail`, `color: var(--danger)` / `#ff453a`).
   - **Continuous Assessment Tests (`cat1`, `cat2`)**: Score < **30** (out of 100) $\to$ Fail highlight (`.score-fail`, `color: var(--danger)` / `#ff453a`).

4. **Date Normalization Engine (`normalizeDate(str)`)**:
   - Converts multiple input formats (`DD-MM-YYYY`, `YYYY-MM-DD`, `DD/MM/YYYY`, `DD.MM.YYYY`) into a canonical ISO string (`YYYY-MM-DD`).

5. **Register Number Formatter (`formatRegNo(val)`)**:
   - Converts scientific exponential notation strings (e.g. `"3.11124E+11"`) originating from Excel into canonical 12-digit string representations (`"311124242012"`).

6. **In-Memory RegNo $\to$ RollNo Index Map (`buildRegNoMap()`)**:
   - Queries Firestore to build a runtime lookup index `{ [regNo]: rollNo }`, mapping CSV/Excel matrix rows keyed by 12-digit `regNo` to the corresponding Firestore document ID (`rollNo`).

7. **Data Quality & Missing Attribute Audit Engine**:
   - Scans imported student records for missing attributes (`phoneNumber`, `parentNumber`, `address`, `photoUrl`, `parentName`, `dob`, `regNo`, `batch`).
   - Non-critical missing attributes do not block ingestion; instead, persistent audit alerts (`portal_missing_attr_audit_alerts` in `localStorage`) are generated for administrator review.

8. **Pre-Ingestion CSV Audit & Review Panel**:
   - During Full Overwrite Import, parses CSV data and presents an interactive review panel displaying missing field tags per row, enabling admins to individually or globally accept/reject records prior to database write operations.

9. **Student Inspector Inline Score Modification & Profile Inspection**:
   - Allows administrators to inspect student profiles via side-drawer (`#sideDrawer`), displaying read-only personal attributes (including Department), and edit subject marks inline using Firestore dot-notation (`updateDoc(docRef, { ['marks.phase.subject']: newValue })`).

10. **Global Phase Purge Security Verification**:
    - Protects global marks deletion (`deleteField()`) by requiring admins to select the phase and explicitly type `DELETE {PHASE}` before execution.
11. **Bulk Student Deletion Engine (Danger Zone)**:
    - Located within the administrative Danger Zone (`#bulkDeleteDropZone`).
    - Accepts `.xlsx` or `.csv` files containing mandatory columns `rollNo` and `dob`.
    - Validates each record by fetching the student document and verifying that the provided Date of Birth matches the canonical database DOB (`normalizeDate`).
    - **Strict Transaction Mode**: Optional configuration (`#bulkDeleteStrictTx`). When active, aborts the entire batch and commits zero deletions if any mismatch, missing record, or validation error occurs.
    - **Fault-Tolerant Mode**: When strict mode is inactive, commits deletions for all verified records while logging mismatches into a detailed post-process error breakdown report without failing the entire batch.
    - Commits deletions atomically via Firestore `writeBatch()` chunked safely in batches of $\le 400$ operations.
    - Automatically syncs client-side caches (`studentMarksDB` in `localStorage`, `allStudentsCache`).

12. **Granular Multi-Level Marks Phase Purge Engine (Danger Zone)**:
    - Located within the Global Marks Phase Purge card in the Danger Zone.
    - Enhances purge routines with multi-level granular scoping:
      - **Phase Selector (`#purgePhaseSel`)**: Supports standard phases (`ct1`, `cat1`, `as1`, `ct2`, `cat2`, `as2`, `total`) and custom dynamic phases (`#purgeCustomPhaseInput`).
      - **Filter 1 (Department - `#purgeDeptSel`)**: Select a specific department or `"ALL"` (All Departments).
      - **Filter 2 (Course / Subject - `#purgeCourseSel`)**: Contextual dropdown dynamically populated with subjects relevant to the selected department and loaded records, defaulting to `"ALL"` (All Courses).
    - **Granular Execution Matrix**:
      - `All Departments & All Courses`: Purges `marks.${phaseKey}` across all students in the database.
      - `Specific Department & All Courses`: Purges `marks.${phaseKey}` only for students belonging to that department.
      - `Specific Department & Specific Course`: Purges only `marks.${phaseKey}.${course}` via `deleteField()` for students in that department.
      - `All Departments & Specific Course`: Purges `marks.${phaseKey}.${course}` via `deleteField()` across all students having that course.
    - **Dynamic Security Confirmation**: Dynamically computes and validates the required confirmation phrase matching the exact purge scope (e.g. `DELETE CT1 [AI&DS] [BDA]` or `DELETE CAT1 [AI&DS]` or `DELETE TOTAL`).

13. **Dual-Mode Mark Injection Engine (Marks Management)**:
    - Located within Marks Management bulk ingestion (`#view-marks`).
    - Provides explicit strategy selection via radio controls (`marksInjectionMode`):
      1. **OVERRIDE (Patch / Differential Merge - Default)**:
         - Performs a column-level differential update via `setDoc(docRef, { marks: { [testType]: phaseScores } }, { merge: true })`.
         - Updates only the subject columns present in the uploaded sheet. Unmentioned or missing columns persist intact.
         - Synchronizes `localStorage` via `Object.assign`.
      2. **INSERT (Destructive Overwrite / Replace)**:
         - Represents the uploaded file as the absolute state of the student's marks for that target assessment block.
         - Wipes and completely overwrites the target assessment phase block via `updateDoc(docRef, { ['marks.' + testType]: phaseScores })`. Past scores for subjects not included in the new file do not persist.
         - Replaces phase map in `studentMarksDB` in `localStorage`.

14. **Official Department Name Resolution Engine (Student Dashboard)**:
    - Located in `student-dashboard.html`.
    - Maps technical or abbreviated department codes to official, human-readable full names via `DEPARTMENT_FULL_NAMES`:
      - `AI&DS` $	o$ `ARTIFICIAL INTELLIGENCE AND DATA SCIENCE`
      - `CSE-A` $	o$ `COMPUTER SCIENCE AND ENGINEERING - A`
      - `CSE-B` $	o$ `COMPUTER SCIENCE AND ENGINEERING - B`
      - `ECE` $	o$ `ELECTRONICS AND COMMUNICATION ENGINEERING`
      - `EEE` $	o$ `ELECTRICAL AND ELECTRONICS ENGINEERING`
      - `MECH` $	o$ `MECHANICAL ENGINEERING`
      - `IT` $	o$ `INFORMATION TECHNOLOGY`
    - Renders official full titles in both the profile header badge (`#viewDept`) and the personal details list (`#viewDepartment`).


---

## 8. Hotfix & Regression Prevention: View All Filters & Granular Purge Courses

### Issue 1 Resolved: Restored Dual-Filter Toolbar in View All Students
- **Context & Symptom**: The toolbar containing `[Refresh List]`, `Department` filter dropdown, and `Batch` filter dropdown, as well as the `<th>Dept</th>` table column, was missing from `#students-read-all`.
- **Root Cause**: An earlier checkout from git HEAD during newline normalization reverted `#students-read-all` markup to a pre-feature commit.
- **Resolution**:
  - Restored `.view-toolbar` with `.toolbar-left` (`[🔄 Refresh List]`) and `.toolbar-filters` (`#filterDepartment` and `#filterBatch`).
  - Restored 8-column table with `<th>Dept</th>` and badge rendering `<td><span class="dept-badge dept-${badgeClass}">${dept}</span></td>`.
  - Re-wired `populateBatchFilter(uniqueBatches)` and `applyStudentFilters()` inside `window.loadAllStudents()` to ensure all unique batches (including single-student batches like `2014-2018`) and departments are dynamically filtered without reloading.

### Issue 2 Resolved: Dynamic Course Population in Granular Marks Phase Purge
- **Context & Symptom**: In the Danger Zone under *Granular Marks Phase Purge*, selecting Phase `CT2` and Department `CSE-A` left the *Filter 2: Course / Subject* dropdown showing only `"All Courses"`.
- **Root Cause**:
  1. `onPurgeDeptChange()` was not invoked when navigating to the Danger Zone view or upon initial DOM load.
  2. In-memory `allStudentsCache` was unpopulated if the admin had not previously clicked "Refresh List" in "View All".
  3. `onPurgeDeptChange()` lacked synchronous default rendering for each department's curriculum courses before asynchronous Firestore preloading resolved.
- **Resolution**:
  - **Synchronous Curriculum Rendering**: Populates `#purgeCourseSel` immediately upon selection using `DEPARTMENT_DEFAULT_COURSES[normDept]` so the user never sees an empty dropdown.
  - **Dynamic In-Memory & Firestore Augmentation**: Scans `allStudentsCache` and `localStorage` (`studentMarksDB`) for actual subject keys under `marks[phaseKey]`, preloading from Firestore if the cache is cold.
  - **Contextual Event Hooks**:
    - Triggered on initial load via `initPurgeListeners()`.
    - Triggered immediately when the admin selects the Danger Zone tab via `window.showView('danger')`.
    - Triggered when changing either Phase (`#purgePhaseSel`) or Department (`#purgeDeptSel`).
  - **Security Hint Synchronization**: Dynamically updates `#purgeConfirmHint` and input placeholder to reflect precise deletion scopes:
    - Phase Only: `DELETE CT2`
    - Phase + Dept: `DELETE CT2 [CSE-A]`
    - Phase + Dept + Course: `DELETE CT2 [CSE-A] [CN]`

### Issue 3 Resolved: Fixed `ReferenceError: allStudentsCache is not defined`
- **Context & Symptom**: Clicking *"Refresh List"* in "View All Students" displayed a red error message: `allStudentsCache is not defined`.
- **Root Cause**: In ES module mode (`<script type="module">`), strict mode is automatically active. `allStudentsCache` was used across `loadAllStudents()`, `applyStudentFilters()`, `onPurgeDeptChange()`, and `bulkDelete` without being declared with `let` or attached to `window`.
- **Resolution**:
  - Declared `let allStudentsCache = [];` and `window.allStudentsCache = allStudentsCache;` under `§2. MODULE-LEVEL STATE`.
  - Maintained bidirectional synchronization on `window.allStudentsCache` whenever new student records are ingested, loaded, or pruned.
  - Ensured `studentsList` items retain both `id` and `rollNo` properties for seamless lookup.

### Issue 4 Resolved: Fixed `ReferenceError: normalizeDepartment is not defined`
- **Context & Symptom**: Clicking *"Refresh List"* in "View All Students" triggered a red error message: `normalizeDepartment is not defined`.
- **Root Cause**: During table rendering and student filtering (`applyStudentFilters`), the code calls `normalizeDepartment(s.department || 'AI&DS')`. While documented in specifications, the function definition was omitted in `admin.html` after an earlier rollback.
- **Resolution**:
  - Implemented `normalizeDepartment(val)` directly in `admin.html` alongside `normalizeDate()` and `formatRegNo()`.
  - Canonical exact values: `['AI&DS', 'CSE-A', 'CSE-B', 'ECE', 'EEE', 'MECH', 'IT']`.
  - Normalizes case-insensitively, handles spaces, underscores, and common variations (e.g. `AIDS`, `AI & DS`, `CSEA`, `CSE_A`, `CSE-1`), defensively defaulting to `'AI&DS'`.
  - Attached to `window.normalizeDepartment` for global runtime access across modules.
  - End-to-end execution verified with automated Node.js test suite across all 7 departments and filter combinations.

---

## 9. Light Mode Design System & Sun / Moon Theme Engine

### Overview
Implemented enterprise SaaS Light Mode styling inspired by modern institutional dashboards (e.g. Hasamex PE Intelligence) while retaining the original dark mode glassmorphism as the default / alternate theme. Users can seamlessly switch between Dark and Light mode via an interactive Sun (`☀️`) and Moon (`🌙`) pill toggle.

### Key Architecture & Implementation Details

1. **Theme Engine (`theme.js`)**:
   - **Zero FOIT (Flash of Unstyled Theme)**: An inline script executes in `<head>` before DOM painting, reading `localStorage.getItem('portal_theme')` and setting `data-theme` on `<html>`.
   - **Global Handlers**: Exposes `window.setPortalTheme(theme)` and `window.togglePortalTheme()` to toggle and synchronize all theme switch buttons across the application.
   - **Persistent Storage**: Remembers user choice in `localStorage` across page navigations and browser refreshes.

2. **Sun / Moon Switcher (`.theme-toggle-btn`)**:
   - A rounded pill slider containing Sun (`☀️`) on the left and Moon (`🌙`) on the right with a dynamic sliding thumb (`.theme-toggle-thumb`).
   - In Dark Mode: Thumb sits over the Moon icon (`🌙`) with an accent purple/cyan aura.
   - In Light Mode: Thumb slides over the Sun icon (`☀️`) with a warm amber/golden glow.
   - Integrated into:
     - **Admin Command Center**: Placed in the top action bar (`.admin-top-bar`) and in the sidebar footer (`.sidebar-footer`).
     - **Admin Login Gate**: Placed in the top-right corner.
     - **Student Dashboard**: Placed in the persistent top header (`#dashHeader`).
     - **Student Login Page**: Placed in the top-right floating corner.

3. **Enterprise Light Mode Visual Styling (`style.css`)**:
   - **Sidebar**: Sophisticated deep dark navy (`#081226`) with crisp slate borders and high-contrast navigation highlights.
   - **Main Content**: Soft canvas (`#f8fafc`) with pure white elevated cards (`#ffffff`) and clean hairline borders (`#e2e8f0`).
   - **Top Navigation Bar (`.admin-top-bar`)**: Breadcrumb navigation (`🏛️ SIS Command Center / Students`), Sun/Moon theme toggle, and administrator profile pill.
   - **Inputs & Selects**: Crisp white backgrounds with slate borders (`#cbd5e1`) and purple focus rings.
   - **Tables**: Modern SaaS data table styling with `#f8fafc` headers, `#0f172a` text, and subtle hover highlights.
   - **Department Badges**: Refined pastel backgrounds with saturated text (`.dept-aids`, `.dept-csea`, `.dept-cseb`, `.dept-ece`, `.dept-eee`, `.dept-mech`, `.dept-it`).

### Update: Admin UI Cleaned & Locked to Classic Layout
- Removed the top breadcrumb/profile action bar (`.admin-top-bar`) from `admin.html` to maintain the clean default layout.
- Removed all theme toggles from the admin interface.
- Confirmed that the admin panel runs exclusively in its default dark mode glassmorphism styling.

### Update: Dark Mode Only & Strictly Firestore-Driven Course Discovery
- Removed light mode completely (`theme.js`, `[data-theme="light"]` / `.light-mode` overrides in `style.css`, and Sun/Moon toggles from `index.html` and `student-dashboard.html`). Every page (`index.html`, `student-dashboard.html`, `admin.html`) now uses dark glassmorphism exclusively.
- Stopped `onPurgeDeptChange()` in `admin.html` from reading `localStorage.studentMarksDB`, so Filter 2 (`#purgeCourseSel`) never displays stale or phantom courses. It now refreshes strictly from live Firestore records on login, when opening the Danger Zone, after purging, and after deletions.
- Updated `extractDepartmentCourses()` and `renderProgressiveMarksTable()` (in both `marksEngine.js` and `student-dashboard.html`) to ignore empty/`null`/`undefined` score entries and empty phase maps, ensuring courses and phases only appear when actual marks have been published.
- Updated `runGlobalPurge()` in `admin.html` to normalize departments and preserve exact subject-key casing when deleting single subjects.

---

## 10. Dynamic Department Subject Discovery Engine & Irrelevant Course Suppression System

### Architectural Overview
A resilient, completely dynamic subject discovery engine was architected and implemented across `marksEngine.js`, `admin.html`, `student-dashboard.html`, and `style.css`. It guarantees that whenever a specific department is selected in any filter interface (including the **View All Students toolbar** and the **Global Marks Phase Purge** in the Danger Zone), **Filter 2 (Course / Subject dropdown)** auto-populates strictly by scanning and extracting the unique subject keys actually present in that selected department's student marks maps.

### Core Architectural Principles
1. **Dynamic Subject Discovery (`extractDepartmentCourses`)**:
   - Resides in `marksEngine.js` and is exported as an ES module function as well as attached to `window.extractDepartmentCourses`.
   - Aggregates all common courses across $N$ students in department $X$.
   - Dynamically captures any unique or elective course belonging to even an isolated single student in department $X$ so that it renders in Filter 2.
   - If a specific evaluation phase is selected (`phaseKey`), it scans and discovers courses present within that phase map. If no phase is selected (or `'ALL'`), it discovers courses across all assessment phases.
2. **Strict Irrelevant Subject Suppression**:
   - Completely eliminated the static `DEPARTMENT_DEFAULT_COURSES` dictionary and hardcoded fallback arrays (e.g., `['BDA', 'CN', 'DVST', 'FSWDA', 'NNDL', 'PMOM']`).
   - Suppresses and filters out every course that does not exist in any student record for that department, preventing curriculum leakage (e.g. AI&DS subjects leaking into ECE).
   - Fixed local browser cache scanning (`studentMarksDB`): strictly excludes any roll number whose department does not match the target department, eliminating cache resurrection of foreign subjects.
3. **"All Departments" Default Behavior**:
   - When "All Departments" (`ALL`) is selected, Filter 2 dynamically discovers and lists all unique subjects across the entire system dataset.
4. **Synchronized Filter UIs**:
   - **View All Students Toolbar (`#students-read-all`)**:
     - Filter 1: Department (`#filterDepartment`)
     - Filter: Batch (`#filterBatch`)
     - Filter 2: Course / Subject (`#filterCourse`)
     - Selecting a department dynamically updates `#filterCourse` via `onViewDeptFilterChange()`. Selecting a course filters the active student table to only students who have marks in that course.
   - **Danger Zone Granular Marks Phase Purge**:
     - Filter 1: Department (`#purgeDeptSel`)
     - Filter 2: Course / Subject (`#purgeCourseSel`)
     - Phase to Purge (`#purgePhaseSel`)
     - Dynamically populates `#purgeCourseSel` strictly with the selected department's actual subjects and updates the security confirmation hint (e.g. `DELETE CT2 [ECE] [VLSI]`).
5. **100% Backward Compatibility**:
   - Preserves all 14-column CSV schemas, bulk deletion, dual-injection strategy (Override vs Insert), manual CRUD, and student dashboard progressive marks table rendering.

### Update: Filter 2 Scoped Strictly to Danger Zone
- Per user specification, removed `Filter 2: Course / Subject` from the **Student Management** toolbar (`#students-read-all`), retaining only `🏛️ Department:` and `📆 Batch:`.
- Maintained **Filter 2: Course / Subject** (`#purgeCourseSel`) in the **Danger Zone: Granular Marks Phase Purge**, preserving complete dynamic subject discovery and course-level purging.

---

## 11. Bulk Student Deletion Architecture & Excel Date Normalization Engine

### Root Cause Analysis: Why Excel Files Previously Failed Bulk Deletion
1. **Excel Numeric Date Serial Format**:
   - In `.xlsx` and `.xls` files created via Microsoft Excel, dates (such as `15-05-2004`) are saved internally as 5-digit integer day serials (e.g. `38122`).
   - Without `cellDates: true` in `XLSX.read()`, SheetJS reads these as raw numbers.
   - Standard date parsing treated `38122` as the calendar year `38122` (`38122-01-01`), which mismatched the student's true birthdate (`2004-05-15`) in Firestore, falsely reporting `DOB mismatch` and skipping every row.
2. **Registration Number vs Roll Number Mismatch**:
   - Files containing 12-digit `regNo` values (e.g. `311124203001`) failed direct document lookups because Firestore student documents are keyed strictly by `rollNo` (e.g. `24AI001`).
3. **Strict Transaction Mode Aborts**:
   - When "Strict Transaction Mode" was checked, any single validation discrepancy aborted the entire transaction, resulting in 0 records deleted.

### Resolution & Upgrades Implemented
1. **Enhanced `normalizeDate()`**:
   - Added native Excel serial number conversion: converts numeric values between `1000` and `60000` into exact UTC calendar dates matching `YYYY-MM-DD`.
   - Supports native JavaScript `Date` instances, slash/hyphen formats (`DD-MM-YYYY`, `MM-DD-YYYY`, `YYYY-MM-DD`).
2. **Resilient RegNo-to-RollNo Mapping**:
   - Integrated `buildRegNoMap()` into `runBulkStudentDeletion()`, allowing files to provide either `rollNo` or `regNo` seamlessly.
3. **Full Lifecycle Purge Guarantee**:
   - When a student is deleted, Firestore permanently deletes the entire document `students/{rollNo}` including all personal information, address, phone, parent details, custom attributes, and **all evaluation phase marks (`ct1`, `cat1`, `as1`, `ct2`, `cat2`, `as2`, `total`)**.
   - Synchronously purges `localStorage.getItem('studentMarksDB')` and in-memory `allStudentsCache`.

### Update: Resilient Excel Month/Day Inversion & Document Discovery
1. **Excel Day/Month Inversion (`areDatesMatching`)**:
   - Resolved the scenario where Microsoft Excel under US regional settings flips `DD-MM-YYYY` dates into `MM-DD-YYYY` (e.g. `10-03-2004` becoming `2004-10-03` vs database `2004-03-10`, and `05-11-2004` becoming `2004-05-11` vs database `2004-11-05`).
   - `areDatesMatching()` detects international day/month inversions and harmonizes them, eliminating false `DOB mismatch` aborts.
2. **Multi-Fallback Student Document Lookup**:
   - Added sequential fallback queries:
     1. Direct document ID by `resolvedRoll`
     2. Raw uppercase roll number
     3. Firestore query `where('rollNo', '==', resolvedRoll)`
     4. Firestore query `where('regNo', '==', resolvedRoll)`
   - Reports clear feedback if a record was already permanently deleted in earlier operations.
3. **Configurable "Validate Date of Birth" Switch (`#bulkDeleteRequireDob`)**:
   - Added a dedicated checkbox toggle in the Danger Zone alongside Strict Transaction Mode.
   - Default: `Checked` (enforces DOB validation).
   - When unchecked: Allows administrators to bulk delete students solely by `rollNo` or `regNo` without requiring DOB matching or failing on files with placeholder/typo dates.
4. **Local Timezone Date Display Fix**:
   - Fixed date rendering in error logs to extract local `getFullYear()`, `getMonth()`, `getDate()` instead of `.toISOString()`, preventing UTC offsets from showing previous day timestamps (e.g. `2000-01-01` showing as `1999-12-31`).
