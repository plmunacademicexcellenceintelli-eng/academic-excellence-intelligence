# PLMun Academic Excellence Intelligence (PLMun AEI)
**An Automated Student Performance Analytics and Achiever Identification System**
Pamantasan ng Lungsod ng Muntinlupa · BSIT capstone project

A PHP and MySQL web system for student academic records, honors screening, performance trends and co-curricular activities. It has an Admin side and a Student Portal.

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
Use `config\config.online.example.php` as the template for `config\config.php` on the server.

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
| `database/` | Database structure, updates and demo data |
| `scripts/` | Command-line tools: create admin, create student, reset password |
| `docs/` | Static project preview site for GitHub Pages |

`config/`, `includes/`, `database/` and `scripts/` are blocked from web access by `.htaccess`.

## GitHub Pages
GitHub Pages can show the sign-in page (`index.html`), but signing in does not work there: Pages has no PHP or database, so the page says that sign-in needs the AEI server.

### Project preview site
To publish `docs/index.html`, go to the repository's **Settings › Pages**, choose **Deploy from a branch**, then pick your branch and the **`/docs`** folder. The images in `docs/assets/screenshots/` are placeholders; replace them with real screenshots under the same file names (1600×1000).
