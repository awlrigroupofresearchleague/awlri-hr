# AWLRI HR System: Step-by-Step Setup Guide

This guide is written for someone who has never deployed a website before. It takes about **30–40 minutes**.

You need only:

* The Google account that should **own** all AWLRI data (for example `awlrigroupofresearch@gmail.com`).
* A free GitHub account (to host the two websites), or any web host that serves plain HTML files.
* This folder (`awlri-hr`).

> **You never need to give anyone your Google password.** Everything below happens inside your own Google account.

---

## What you are setting up

```
               Website 01 (portal/)                 Website 02 (attendance/)
     Registration · ID cards · Offer letters   QR scanner · Lifecycle · Certificates · Reports
                         \                               /
                          \_____ ONE Google Apps Script backend _____/
                                     (your Google account)
                                  /                         \
                     Google Sheets database             Google Drive folders
          AWLRI_EMPLOYEE_DATABASE (+3 more sheets)      AWLRI_HR_MANAGEMENT/...
```

---

## PART A: Create the backend in your Google account (15 min)

1. Sign in to Google with the **AWLRI owner account**.
2. Open **https://script.google.com** and click **New project**.
3. At the top left, click **Untitled project** and rename it to `AWLRI HR Backend`.
4. In the editor you will see a file called `Code.gs` with a few lines in it. **Delete everything** in it.
5. Open `backend/PASTE_THIS_INTO_APPS_SCRIPT.txt` (same as `Code.gs`) in Notepad (Windows) or TextEdit (Mac), select all, copy, and paste it into the editor. Press **Ctrl + S** (or **Cmd + S** on a Mac) to save.
6. (No other files are needed. The time zone is set inside the system: Settings → Asia/Kolkata by default.)
7. **Run setup once:**
   * In the toolbar, choose the function **`setup`** from the drop-down next to **Debug**, then click **Run**.
   * Google asks for permission: click **Review permissions**, choose your account, then **Advanced → Go to AWLRI HR Backend (unsafe) → Allow**.
     (Google shows "unsafe" for every private script that hasn't been through Google's app review. This script is yours and runs only in your account.)
   * When it finishes, the **Execution log** at the bottom shows:
     * the link to the new Drive folder `AWLRI_HR_MANAGEMENT`
     * links to the 4 spreadsheets
     * **ADMIN LOGIN: Username `admin` and a temporary password.** Write the password down. You will change it at first sign-in.
8. **Publish the backend as a web app:**
   * Click **Deploy → New deployment**.
   * Click the gear next to "Select type" and choose **Web app**.
   * Description: `AWLRI HR v1`
   * **Execute as: Me** (your account, so files are saved in *your* Drive)
   * **Who has access: Anyone** (required so the websites and phones can reach it; every request is still checked against the logins)
   * Click **Deploy** and copy the **Web app URL**. It ends in `/exec`.

### What setup() created in your Drive

```
AWLRI_HR_MANAGEMENT/
  EMPLOYEE_DATABASE/     AWLRI_EMPLOYEE_DATABASE   (EMPLOYEES, ATTENDANCE, PROGRAMMES, CERTIFICATES,
                                                    ADMIN_LOGS, USERS, SETTINGS, TEMPLATES, HOLIDAYS, LEAVES)
                         AWLRI_REGISTRATION_RECORDS (REGISTRATIONS)
                         AWLRI_ID_CARD_RECORDS      (ID_CARDS)
                         AWLRI_OFFER_LETTER_RECORDS (OFFER_LETTERS)
  EMPLOYEE_PHOTOS/
  ID_CARDS/
  OFFER_LETTERS/
  ATTENDANCE_RECORDS/
  CERTIFICATES/
  REPORTS/
```

Running `setup` again is safe. It never deletes data, and it only adds anything that is missing.

---

## PART B: Connect the websites to your backend (2 min)

1. Open `shared/config.js` in a text editor.
2. Replace `PASTE_YOUR_APPS_SCRIPT_WEB_APP_URL_HERE` with the Web app URL you copied (keep the quotes).
3. Set `MAIN_SITE_URL` to your main website address if it differs from `https://www.awlri.com`.
4. Save the file.

---

## PART C: Put the two websites online with GitHub Pages (10 min)

1. Sign in at **https://github.com** and click **New repository**. Name it `awlri-hr`. It can be **Public** (no secrets are in these files) or Private on a paid plan. Click **Create repository**.
2. Click **uploading an existing file**, then drag **all the contents** of this folder into the browser (`index.html`, `portal`, `attendance`, `shared`, …). You don't need the `dev` folder. Click **Commit changes**.
3. Go to **Settings → Pages**. Under *Build and deployment*, choose **Deploy from a branch**, branch **main**, folder **/ (root)**, then **Save**.
4. After about a minute your sites are live:
   * Landing page: `https://<your-github-name>.github.io/awlri-hr/`
   * **Website 01** (ID cards and offer letters): `https://<your-github-name>.github.io/awlri-hr/portal/`
   * **Website 02** (attendance): `https://<your-github-name>.github.io/awlri-hr/attendance/`
   * Registration form for students: `.../portal/register.html`

GitHub Pages uses `https://`, which phones require before they allow camera access for QR scanning.

**Custom address (optional):** in Settings → Pages → *Custom domain*, enter for example `hr.awlri.com`, then add the CNAME record GitHub shows you at your domain provider.

---

## PART D: First sign-in and configuration (10 min)

1. Open **Website 01** and click **Sign in**. Username `admin` with the temporary password from step A7. Choose your own strong password.
2. **System Settings → Organisation & documents:** check the organisation name, the authorised signatory (used on offer letters), the reporting information and the number prefixes.
3. **System Settings → Attendance rules:** confirm working days (default Mon–Sat), office start time, late rule, full-day/half-day hours, how approved leave counts and the minimum attendance for certificates (default 75%). **Decide these before real attendance starts** so every report and certificate uses the same rules.
4. **System Settings → Holidays:** add company holidays.
5. **System Settings → Users & roles:** create one **Attendance operator** account per reception/scanner phone. Each gets a one-time password.
6. **Template Alignment:** open the ID card, offer letter and certificate tabs. Choose **"Sample · very long name"** to check that nothing overflows, adjust positions if needed (drag boxes or type numbers), and click **Save template**.

---

## PART E: Daily workflow

| Who | Where | What |
|---|---|---|
| Student / employee | Website 01 → *New registration* | Fills the form and uploads a photo |
| Admin | Website 01 → *Registrations* | Reviews, edits, **Approve** → Employee ID such as `AWLRI-INT-2026-001` is created |
| Admin | *ID Card Generator* | Preview → **Save to Google Drive** → download print-ready PDF |
| Admin | *Offer Letter Generator* | Preview → **Generate** → **Approve** (employee can then download it) |
| Admin | Website 02 → *Internship Lifecycle* | **START** on the first day (opens attendance) |
| Operator | Website 02 on a phone | **Start camera** → scan ID card → **CHECK IN** / **CHECK OUT** |
| Admin | *Attendance Management* | Corrections with a reason (audited), leave approvals |
| Admin | *Internship Lifecycle* | **END** on the last day (freezes final attendance %) |
| Admin | *Certificate Generator* | Choose category → **Generate** (PDF saved to Drive) |
| Employee | Website 01 → Sign in | Views profile, attendance, downloads ID card / offer letter / certificate |

**Tip for phones:** open Website 02 in Chrome (Android) or Safari (iPhone), then *Add to Home Screen*. It opens straight into the scanner like an app.

---

## PART F: Link from the existing AWLRI website

Your current website is not changed. Add two menu links (or buttons) that point to:

* **"HR Portal / Register"** → `https://<your-github-name>.github.io/awlri-hr/portal/`
* **"Attendance"** (staff only) → `https://<your-github-name>.github.io/awlri-hr/attendance/`

Tell us how awlri.com is built (WordPress, Wix, Google Sites, custom code…) if you'd like exact click-by-click steps for adding the links.

---

## Updating the backend later

If you change `Code.gs`: **Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy**. The URL stays the same, so you don't need to change the websites.

## Security notes

* Passwords are stored only as salted hashes. Sessions expire after 6 hours of inactivity. Six wrong passwords lock the account for 15 minutes.
* Every request is checked on the server: operators can only scan and see today's attendance. Employees see only their own records and approved documents. Only admins see everything.
* QR codes contain a random 32-character token, never personal data. If a card is lost or a QR photo is shared, open the profile → **Re-issue QR** (the old code stops working instantly), then print a new card.
* A QR code identifies a person; it does not prove they are present. Keep the scanner with a trusted operator, which is why scanning requires an operator login. Duplicate check-ins and too-quick check-outs are rejected.
* If the internet drops, the scanner shows **NOT RECORDED** and keeps the scan in a "Not recorded" list to retry. It never pretends to have saved.
* Every administrative change (approvals, edits, attendance corrections, lifecycle actions, settings) is written to `ADMIN_LOGS` with previous and new values.
* **Template images are public files on the website.** The certificate template contains real signatures, and anyone who knows the address could download `shared/assets/template-certificate.jpg`. If that's a concern, host the repository privately (GitHub Pages from a private repo needs a paid plan) or ask for the optional upgrade that keeps template images inside your Google Drive and serves them to admins only.
* Avoid typing directly in the spreadsheets. Use the apps so validation and audit logging apply.

## Lost admin password

Open the Apps Script project, choose the function **`resetAdminPassword`**, click **Run**, and read the new temporary password in the Execution log. Only the owner of the Google account can do this.

## Testing locally (for developers)

```bash
node dev/test-backend.js        # 62 backend checks using an Apps Script emulator
node dev/server.js              # http://localhost:8080/portal/ and /attendance/
node dev/e2e.js                 # full browser workflow incl. camera QR scan (needs Playwright + ffmpeg)
```
