# AEI public preview website (GitHub Pages)

This folder is a **static preview website** for the capstone project *Academic Excellence Intelligence: Student Performance Analytics and Achiever Identification System (AEI)*.
It contains only HTML, CSS, JavaScript and images. It is **not** the working AEI application, and it does not connect to PHP, MySQL or any login.

```
docs/
├── index.html                 the website (all 9 sections)
├── css/site.css               styles (AEI navy, ivory and champagne gold)
├── js/site.js                 menu, screenshot tabs, enlarge view
├── assets/aei-mark.svg        tab icon
├── assets/screenshots/*.png   9 screenshot placeholders (replace these)
└── .nojekyll                  tells GitHub Pages to serve the files as they are
```

## Replace the screenshot placeholders

1. Run AEI locally in XAMPP with **demo data only** (no real student names, numbers or grades).
2. Take a screenshot of each screen. A browser window about 1600 × 1000 px works best (16:10).
3. Save each image in `docs/assets/screenshots/` with **exactly** these names, overwriting the placeholders:

| File | Screen |
|---|---|
| `admin-dashboard.png` | Administrator: Dashboard |
| `admin-records.png` | Administrator: Academic Records |
| `admin-honors.png` | Administrator: Honors & Awards |
| `admin-analytics.png` | Administrator: Predictive Analytics |
| `admin-cocurricular.png` | Administrator: Co-Curricular Activities |
| `admin-reports.png` | Administrator: Reports |
| `student-dashboard.png` | Student: Dashboard |
| `student-records.png` | Student: My Academic Records |
| `student-insights.png` | Student: Academic Insights |

No HTML change is needed when the names stay the same. To use `.jpg` files instead, change the matching `src="assets/screenshots/….png"` in `index.html`.
**Check before publishing:** no real student data, no usernames or passwords, and no browser address bar or bookmarks showing private information.

## Publish with GitHub Pages

1. Put this `docs` folder at the **root of your GitHub repository**, beside your project files. Do not move or change the AEI application files.
2. Commit and push.
3. On GitHub: **Settings → Pages → Build and deployment → Source: Deploy from a branch**.
4. Choose your branch (for example `main`) and the folder **`/docs`**, then **Save**.
5. After a minute or two the site is available at `https://<your-username>.github.io/<repository-name>/`.

Publishing from `/docs` means **only this folder** becomes the website. The PHP application, `config/` and `database/` are not served as web pages.

### Before you push the repository

- GitHub Pages sites are public, and on a free account the repository itself must be public to use Pages. Everything committed to the repository can then be read by anyone, not just the website.
- Do **not** commit `config/config.php` if it contains a database password. Add it to `.gitignore` and commit a sample file without the password instead.
- Do not commit database exports (`.sql` dumps from phpMyAdmin) that contain real student records or accounts.

## Editing the text

All text is in `index.html`, one section per comment block (HERO, ABOUT, OBJECTIVES, MODULES, SYSTEM PREVIEW, USER ROLES, TECHNOLOGIES, PROJECT INFORMATION, FOOTER).
The footer reads "AEI Capstone Project Team"; replace it with your team's names if you wish.
