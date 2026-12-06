# PLMun Academic Excellence Intelligence (PLMun AEI)
**An Automated Student Performance Analytics and Achiever Identification System**
Pamantasan ng Lungsod ng Muntinlupa · BSIT capstone project

A PHP web system (MySQL/MariaDB on XAMPP, or PostgreSQL on Supabase when hosted on Render) for student academic records, honors screening, performance trends and co-curricular activities. It has an Admin side and a Student Portal.

## Requirements
- PHP 8 and MySQL 8 or MariaDB 10.4+ (XAMPP works).
- Internet access in the browser: Bootstrap Icons, Chart.js and the fonts load from public CDNs.
- GitHub Pages cannot run this system, because it only serves static files. Use XAMPP or a PHP host.

## Install on XAMPP
1. Copy this folder to `C:\xampp\htdocs\plmun-ui`.
2. Copy `config\config.local.example.php` to `config\config.php` and enter your database settings. Never commit `config.php`; `.gitignore` already excludes it.
3. In phpMyAdmin, import these files in this order (the first one creates `aei_db`; select `aei_db` before importing the others):
   1. `database\aei_schema.sql`
   2. `database\migrations\phase3_module1.sql`
   3. `database\migrations\2026_11_defense_update.sql`
   4. `database\migrations\2026_11_nstp_zero_units.sql`
   5. `database\migrations\2026_11_subject_title_120.sql`
   6. `database\migrations\2026_12_academic_status.sql` (optional: adds the Academic Status field; the system works without it)
4. Create the first administrator:
   ```
   cd C:\xampp\htdocs\plmun-ui
   C:\xampp\php\php.exe scripts\create_admin.php
   ```
   On a host without a command line, open `setup-admin.php` once instead.
5. Start Apache and MySQL, then open http://localhost/plmun-ui/ (the sign-in page, `index.html`).

## Demo database (optional, local only)
- `database\demo\aei_demo_install.sql` creates a separate `aei_demo` database with fictional students, grades and activities. Import it without selecting a database. It stops if `aei_demo` already exists.
- `database\demo\aei_demo_testing_accounts.sql` adds the `admin.testing` and `student.testing` accounts. It changes nothing unless the selected database is `aei_demo`.
- To use the demo, set the database name to `aei_demo` in `config\config.php`.
- Never import these files on an online database.

## Online hosting
Use `config\config.online.example.php` (MySQL hosting) or `config\config.supabase.example.php` (Supabase / PostgreSQL) as the template for `config\config.php` on the server.

### Render (environment variables, no config file)
`config/config.php` must never be in Git (`.gitignore` excludes it) and is never part of the Docker image (`.dockerignore` excludes it and the `Dockerfile` deletes it as a second safety net). On Render the database settings come from environment variables instead:
1. Render > your service > **Environment** > add the variables listed in `.env.example` with the real values (`AEI_DB_HOST`, `AEI_DB_PORT`, `AEI_DB_NAME`, `AEI_DB_USER`, `AEI_DB_PASSWORD`). Keep `AEI_DB_DRIVER=pgsql` and `AEI_DB_SSLMODE=require` for Supabase. Use either these variables or one `DATABASE_URL`, not both: an `AEI_DB_*` variable overrides the matching part of `DATABASE_URL`.
2. Save, then deploy. `config/config.env.php` reads the variables; it contains no secrets.
3. If the server runs php-fpm, set `clear_env = no` in its pool configuration so PHP can see the variables.

Settings are loaded in this order: `config/config.php` (if the file exists on the server) > environment variables (when `DATABASE_URL` or `AEI_DB_HOST` is set) > `config/config.local.example.php`.
Never commit real passwords, tokens or `.env` files.

### Web access protection (Docker / Render)
The `Dockerfile` builds the server that Render runs:
- **Not in the image at all** (`.dockerignore`): `.git`, `config/config.php`, `.env` files, `database/`, `docs/` and the `*.md` files.
- **In the image but never served** (`docker/apache-security.conf`, Apache configuration): `config/`, `includes/` and `scripts/` (PHP reads them from the disk; the command-line tools in `scripts/` can still be used in a Render shell). Hidden files and `.sql`, `.md`, `.env`, `.ini`, `.log`, `.sh`, `.yml` files are denied in every folder, and folder listings are turned off.
- **Production PHP settings**: `php.ini-production`, no error details on screen, PHP version not announced. The application files belong to `root` and Apache can only read them.

After every deployment, check from outside that these addresses are **not** served (403 or 404): `/.git/HEAD`, `/config/config.php`, `/config/config.env.php`, `/includes/db.php`, `/scripts/cli.php`, `/database/demo/aei_demo_install.sql`, `/README.md`, `/.env.example`, `/js/` (no file list); and that `/`, `/css/style.css`, `/js/app.js` and `/assets/plmun-logo.png` still load.

### Supabase (PostgreSQL) database updates
PostgreSQL versions of database updates are in `database\migrations\postgresql\`. Run them in the Supabase **SQL Editor** after a backup, and only after the project owner approves:
- `2026_12_academic_status.pgsql.sql`: adds the optional `students.academic_status` column (nothing else is changed).

`database\diagnostics\predictive_coverage_check.sql` is a read-only check (SELECT only) that shows which year levels and semesters have academic records. Use it when a year level shows no trend in Predictive Analytics.

## Terms used on the screens
- **Student number**: the official PLMun student number; also the student's sign-in username.
- **Student ID (system)**: the internal database number that links a student's records.
- **Account status**: Active or Inactive (the student's AEI record). Sign-in access is managed in Settings › User accounts.
- **Academic status**: enrollment classification (Regular, Irregular, UW, AW). Official definitions are pending PLMun confirmation.
- **Academic standing**: evaluated from the grades. *For Probation Review* when the Student Handbook probation criterion is met (two 5.00 grades in the latest semester; probation is placed upon the Dean's recommendation), *Insufficient Records* when no grades exist, otherwise *Pending Verification*. Good Standing is never assigned automatically. A standing confirmed by the Registrar or the Dean can be recorded in Edit Student.
- **Minor subjects**: General Education and other non-major subjects (temporary rule in `js/data.js`, pending Registrar confirmation).

## Folders
| Folder | Contents |
|---|---|
| `index.html` | Sign-in page. The form is checked on the server by `login.php` |
| `*.php` (top level) | Admin pages and `s-*.php` Student Portal pages |
| `api/` | JSON endpoints: students, records, activities, accounts |
| `includes/` | Server code: sign-in, sessions, CSRF, database, records, co-curricular |
| `js/` | Page rendering (`app.js`) and screening rules (`data.js`) |
| `css/`, `assets/` | Styles and logo |
| `config/` | Configuration templates |
| `Dockerfile`, `.dockerignore`, `docker/` | Docker image for Render and its Apache protection rules |
| `database/` | Database structure, updates and demo data |
| `database/maintenance/` | One-time data corrections: run only with the project owner's approval and after a backup |
| `database/diagnostics/` | Read-only checks (SELECT only) |
| `scripts/` | Command-line tools: create admin, create student, reset password |
| `docs/` | Static project preview site for GitHub Pages (its screenshots are placeholders) |

On the Docker / Render server, `config/`, `includes/` and `scripts/` are blocked from web access by `docker/apache-security.conf`, and `database/`, `docs/` and `.git` are not part of the image (see *Web access protection* above). **There is no `.htaccess` file**: on XAMPP and other Apache hosts these folders are not blocked, so use XAMPP only on your own computer and never upload `database/`, `docs/` or `config/config.php` to a public web host.

## GitHub Pages
GitHub Pages can show the sign-in page (`index.html`), but signing in does not work there: Pages has no PHP or database, so the page says that sign-in needs the AEI server.

### Project preview site
To publish `docs/index.html`, go to the repository's **Settings › Pages**, choose **Deploy from a branch**, then pick your branch and the **`/docs`** folder. The images in `docs/assets/screenshots/` are placeholders; replace them with real screenshots under the same file names (1600×1000).
