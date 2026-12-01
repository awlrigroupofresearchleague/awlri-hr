/**
 * ============================================================================
 *  AWLRI EMPLOYEE & INTERN MANAGEMENT ECOSYSTEM  —  SHARED BACKEND
 *  Google Apps Script web app. One backend for:
 *    Website 01  AWLRI ID Card & Offer Letter Generator   (/portal)
 *    Website 02  AWLRI QR Attendance & Certificate Manager (/attendance)
 *
 *  Database : Google Sheets (4 spreadsheets, created by setup())
 *  Storage  : Google Drive folder AWLRI_HR_MANAGEMENT (created by setup())
 *
 *  FIRST RUN:  select the function "setup" in the editor toolbar and click Run.
 *              The temporary admin password is printed in the Execution log.
 *  LOST ADMIN PASSWORD: run resetAdminPassword() from the editor.
 * ============================================================================
 */

var APP_VERSION = '1.0.0';

var CFG = {
  ROOT_FOLDER: 'AWLRI_HR_MANAGEMENT',
  SUBFOLDERS: ['EMPLOYEE_DATABASE', 'EMPLOYEE_PHOTOS', 'ID_CARDS', 'OFFER_LETTERS',
               'ATTENDANCE_RECORDS', 'CERTIFICATES', 'REPORTS'],
  SESSION_SECONDS: 6 * 60 * 60,
  MAX_FILE_BYTES: 20 * 1024 * 1024,
  MAX_PHOTO_BYTES: 3 * 1024 * 1024,
  HASH_ROUNDS: 300,
  LOGIN_MAX_FAILS: 6,
  LOGIN_LOCK_SECONDS: 15 * 60
};

var BOOKS = {
  MAIN: 'AWLRI_EMPLOYEE_DATABASE',
  REG: 'AWLRI_REGISTRATION_RECORDS',
  IDC: 'AWLRI_ID_CARD_RECORDS',
  OFFER: 'AWLRI_OFFER_LETTER_RECORDS'
};

var TABLES = {
  EMPLOYEES: { book: 'MAIN', headers: ['EmployeeID', 'FirstName', 'LastName', 'FullName', 'Phone', 'Email',
    'College', 'Department', 'Designation', 'Project', 'EngagementType', 'StartDate', 'EndDate', 'Address',
    'PhotoFileID', 'PhotoURL', 'QRToken', 'Status', 'OfficialStartDate', 'OfficialEndDate', 'FinalAttendancePct',
    'FinalSummaryJSON', 'TotalDurationDays', 'ReportingTo', 'RegistrationID', 'Notes', 'CreatedAt', 'UpdatedAt'] },
  ATTENDANCE: { book: 'MAIN', headers: ['AttendanceID', 'EmployeeID', 'EmployeeName', 'Date', 'CheckIn', 'CheckOut',
    'WorkingHours', 'Status', 'Late', 'Source', 'RecordedBy', 'CheckOutBy', 'Note', 'CreatedAt', 'UpdatedAt'] },
  PROGRAMMES: { book: 'MAIN', headers: ['ProgrammeID', 'EmployeeID', 'ProgrammeName', 'Category', 'StartDate', 'EndDate',
    'Status', 'FinalAttendancePct', 'CreatedAt', 'UpdatedAt'] },
  CERTIFICATES: { book: 'MAIN', headers: ['CertificateID', 'EmployeeID', 'CertificateNumber', 'Category', 'AttendancePct',
    'IssueDate', 'PDFURL', 'FileID', 'ProgrammeName', 'StartDate', 'EndDate', 'Status', 'Version', 'GeneratedBy', 'GeneratedAt'] },
  ADMIN_LOGS: { book: 'MAIN', headers: ['LogID', 'AdminID', 'Action', 'EmployeeID', 'Timestamp', 'PreviousValue', 'NewValue', 'Note'] },
  USERS: { book: 'MAIN', headers: ['UserID', 'Username', 'DisplayName', 'Role', 'EmployeeID', 'RegistrationID',
    'PasswordHash', 'Salt', 'Status', 'MustChangePassword', 'CreatedAt', 'LastLoginAt'] },
  SETTINGS: { book: 'MAIN', headers: ['Key', 'Value', 'UpdatedAt'] },
  TEMPLATES: { book: 'MAIN', headers: ['TemplateKey', 'ConfigJSON', 'UpdatedAt', 'UpdatedBy'] },
  HOLIDAYS: { book: 'MAIN', headers: ['Date', 'Name', 'CreatedAt'] },
  LEAVES: { book: 'MAIN', headers: ['LeaveID', 'EmployeeID', 'Date', 'Type', 'Status', 'Note', 'ApprovedBy', 'CreatedAt'] },
  REGISTRATIONS: { book: 'REG', headers: ['RegistrationID', 'SubmittedAt', 'FirstName', 'LastName', 'FullName', 'Phone',
    'Email', 'College', 'Department', 'Designation', 'Project', 'EngagementType', 'StartDate', 'EndDate', 'Address',
    'PhotoFileID', 'PhotoURL', 'Status', 'ReviewedBy', 'ReviewedAt', 'ReviewNote', 'EmployeeID'] },
  ID_CARDS: { book: 'IDC', headers: ['CardID', 'EmployeeID', 'GenerationDate', 'ImageURL', 'ImageFileID', 'PDFURL',
    'PDFFileID', 'Version', 'GeneratedBy'] },
  OFFER_LETTERS: { book: 'OFFER', headers: ['LetterID', 'EmployeeID', 'LetterNumber', 'IssueDate', 'PDFURL', 'FileID',
    'Status', 'Version', 'GeneratedBy', 'GeneratedAt', 'ApprovedBy', 'ApprovedAt'] }
};

var STATUSES = ['PENDING', 'APPROVED', 'ACTIVE', 'ON HOLD', 'COMPLETED', 'TERMINATED'];
var ENGAGEMENT_TYPES = {
  'Internship': 'INT',
  'Full-time Employment': 'EMP',
  'Part-time Employment': 'EMP',
  'Project Trainee': 'PRJ',
  'Course': 'CRS',
  'Training': 'TRN'
};
var CERT_CATEGORIES = {
  INTERNSHIP: 'Internship Completion Certificate',
  PROJECT: 'Project Completion Certificate',
  COURSE: 'Course Completion Certificate',
  TRAINING: 'Training Completion Certificate',
  PARTICIPATION: 'Participation Certificate'
};

var DEFAULT_SETTINGS = {
  orgName: 'AWLRI Group of Research',
  orgShort: 'AWLRI',
  orgWebsite: 'www.awlri.com',
  timezone: 'Asia/Kolkata',
  workingDays: '1,2,3,4,5,6',          // 0=Sun ... 6=Sat
  officeStartTime: '09:30',
  lateGraceMinutes: '15',
  lateCountsAs: 'PRESENT',             // PRESENT | HALF_DAY
  fullDayHours: '7',
  halfDayHours: '3.5',
  shortDayCountsAs: 'ABSENT',          // worked < halfDayHours: ABSENT | HALF_DAY
  missingCheckoutCountsAs: 'HALF_DAY', // forgot to check out: PRESENT | HALF_DAY | ABSENT
  leavePolicy: 'EXCLUDE',              // approved leave: EXCLUDE from working days | PRESENT | ABSENT
  minAttendancePct: '75',
  minScanGapMinutes: '5',
  allowAttendanceOutsidePeriod: 'NO',
  signatoryName: 'MUGILAN SURESHPANDI',
  signatoryTitle: 'Managing Director',
  defaultReportingTo: 'Project Coordinator, AWLRI Group of Research',
  reportingInfo: 'Please report at 09:30 AM on your start date with this letter and a government photo ID.',
  idPrefix: 'AWLRI',
  offerPrefix: 'AWLRI/OL',
  certPrefix: 'AWLRI/CERT'
};

/* ============================================================================
 *  ENTRY POINTS
 * ========================================================================== */

function doGet(e) {
  return json_({ ok: true, data: { app: 'AWLRI HR API', version: APP_VERSION, ready: isSetup_() } });
}

function doPost(e) {
  var out;
  try {
    if (!e || !e.postData || !e.postData.contents) throw err_('BAD_REQUEST', 'Empty request');
    var req = JSON.parse(e.postData.contents);
    out = { ok: true, data: handle_(req) };
  } catch (ex) {
    out = { ok: false, error: ex.code || 'SERVER_ERROR', message: String(ex.message || ex) };
    if (!ex.code) { try { console.error(ex && ex.stack ? ex.stack : ex); } catch (ignore) {} }
  }
  return json_(out);
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function err_(code, message) {
  var e = new Error(message || code);
  e.code = code;
  return e;
}

var ANY = ['ADMIN', 'OPERATOR', 'EMPLOYEE'];
var STAFF = ['ADMIN', 'OPERATOR'];
var ADMIN = ['ADMIN'];

var ROUTES = {
  // public
  ping: { roles: null, fn: apiPing_ },
  register: { roles: null, fn: apiRegister_ },
  registrationStatus: { roles: null, fn: apiRegistrationStatus_ },
  login: { roles: null, fn: apiLogin_ },
  // any signed-in user
  me: { roles: ANY, fn: apiMe_, allowMustChange: true },
  logout: { roles: ANY, fn: apiLogout_, allowMustChange: true },
  changePassword: { roles: ANY, fn: apiChangePassword_, allowMustChange: true },
  // employee / intern self service
  myProfile: { roles: ['EMPLOYEE'], fn: apiMyProfile_ },
  myFile: { roles: ['EMPLOYEE'], fn: apiMyFile_ },
  // attendance operator (and admin)
  lookup: { roles: STAFF, fn: apiLookup_ },
  checkIn: { roles: STAFF, fn: apiCheckIn_ },
  checkOut: { roles: STAFF, fn: apiCheckOut_ },
  today: { roles: STAFF, fn: apiToday_ },
  // admin
  dashboard: { roles: ADMIN, fn: apiDashboard_ },
  listRegistrations: { roles: ADMIN, fn: apiListRegistrations_ },
  getRegistration: { roles: ADMIN, fn: apiGetRegistration_ },
  updateRegistration: { roles: ADMIN, fn: apiUpdateRegistration_ },
  reviewRegistration: { roles: ADMIN, fn: apiReviewRegistration_ },
  listEmployees: { roles: ADMIN, fn: apiListEmployees_ },
  getEmployee: { roles: ADMIN, fn: apiGetEmployee_ },
  updateEmployee: { roles: ADMIN, fn: apiUpdateEmployee_ },
  updateEmployeePhoto: { roles: ADMIN, fn: apiUpdateEmployeePhoto_ },
  regenerateQr: { roles: ADMIN, fn: apiRegenerateQr_ },
  getPhoto: { roles: ADMIN, fn: apiGetPhoto_ },
  lifecycle: { roles: ADMIN, fn: apiLifecycle_ },
  recalcFinal: { roles: ADMIN, fn: apiRecalcFinal_ },
  attendanceList: { roles: ADMIN, fn: apiAttendanceList_ },
  attendanceAdjust: { roles: ADMIN, fn: apiAttendanceAdjust_ },
  listLeaves: { roles: ADMIN, fn: apiListLeaves_ },
  addLeave: { roles: ADMIN, fn: apiAddLeave_ },
  cancelLeave: { roles: ADMIN, fn: apiCancelLeave_ },
  listHolidays: { roles: STAFF, fn: apiListHolidays_ },
  addHoliday: { roles: ADMIN, fn: apiAddHoliday_ },
  removeHoliday: { roles: ADMIN, fn: apiRemoveHoliday_ },
  getSettings: { roles: ADMIN, fn: apiGetSettings_ },
  saveSettings: { roles: ADMIN, fn: apiSaveSettings_ },
  getTemplates: { roles: ADMIN, fn: apiGetTemplates_ },
  saveTemplate: { roles: ADMIN, fn: apiSaveTemplate_ },
  resetTemplate: { roles: ADMIN, fn: apiResetTemplate_ },
  documentData: { roles: ADMIN, fn: apiDocumentData_ },
  saveIdCard: { roles: ADMIN, fn: apiSaveIdCard_ },
  prepareOfferLetter: { roles: ADMIN, fn: apiPrepareOfferLetter_ },
  saveOfferLetter: { roles: ADMIN, fn: apiSaveOfferLetter_ },
  approveOfferLetter: { roles: ADMIN, fn: apiApproveOfferLetter_ },
  certificateEligibility: { roles: ADMIN, fn: apiCertificateEligibility_ },
  prepareCertificate: { roles: ADMIN, fn: apiPrepareCertificate_ },
  saveCertificate: { roles: ADMIN, fn: apiSaveCertificate_ },
  listDocuments: { roles: ADMIN, fn: apiListDocuments_ },
  getFile: { roles: ADMIN, fn: apiGetFile_ },
  report: { roles: ADMIN, fn: apiReport_ },
  saveReport: { roles: ADMIN, fn: apiSaveReport_ },
  exportAttendance: { roles: ADMIN, fn: apiExportAttendance_ },
  driveInfo: { roles: ADMIN, fn: apiDriveInfo_ },
  listUsers: { roles: ADMIN, fn: apiListUsers_ },
  createUser: { roles: ADMIN, fn: apiCreateUser_ },
  resetUserPassword: { roles: ADMIN, fn: apiResetUserPassword_ },
  setUserStatus: { roles: ADMIN, fn: apiSetUserStatus_ },
  logs: { roles: ADMIN, fn: apiLogs_ }
};

function handle_(req) {
  var action = String(req.action || '');
  var route = ROUTES.hasOwnProperty(action) ? ROUTES[action] : null;
  if (!route) throw err_('UNKNOWN_ACTION', 'Unknown action: ' + action);
  if (action !== 'ping' && !isSetup_()) throw err_('SETUP_REQUIRED', 'Backend not set up. Run setup() in the Apps Script editor.');
  var payload = (req.payload && typeof req.payload === 'object') ? req.payload : {};
  var user = null;
  if (route.roles) {
    user = requireSession_(req.token, route.roles);
    if (user.mustChangePassword && !route.allowMustChange) {
      throw err_('PASSWORD_CHANGE_REQUIRED', 'Please change your temporary password first.');
    }
  }
  return route.fn(payload, user, req.token);
}

/* ============================================================================
 *  SETUP  (run once from the editor)
 * ========================================================================== */

function setup() {
  var props = PropertiesService.getScriptProperties();
  var lines = [];

  console.log('Step 1/5: creating Drive folders…');
  // 1. Drive folders
  var root = null;
  var rootId = props.getProperty('FOLDER_ROOT');
  if (rootId) { try { root = DriveApp.getFolderById(rootId); } catch (e) { root = null; } }
  if (!root) {
    var it = DriveApp.getRootFolder().getFoldersByName(CFG.ROOT_FOLDER);
    root = it.hasNext() ? it.next() : DriveApp.getRootFolder().createFolder(CFG.ROOT_FOLDER);
    props.setProperty('FOLDER_ROOT', root.getId());
  }
  lines.push('Drive folder: ' + root.getUrl());
  CFG.SUBFOLDERS.forEach(function (name) {
    var id = props.getProperty('FOLDER_' + name);
    var f = null;
    if (id) { try { f = DriveApp.getFolderById(id); } catch (e) { f = null; } }
    if (!f) {
      var it2 = root.getFoldersByName(name);
      f = it2.hasNext() ? it2.next() : root.createFolder(name);
      props.setProperty('FOLDER_' + name, f.getId());
    }
  });
  var dbFolder = DriveApp.getFolderById(props.getProperty('FOLDER_EMPLOYEE_DATABASE'));

  console.log('Step 2/5: creating the 4 spreadsheets… (this can take a minute)');
  // 2. Spreadsheets
  Object.keys(BOOKS).forEach(function (key) {
    var id = props.getProperty('BOOK_' + key);
    var ss = null;
    if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; } }
    if (!ss) {
      var found = dbFolder.getFilesByName(BOOKS[key]);
      if (found.hasNext()) {
        ss = SpreadsheetApp.openById(found.next().getId());
      } else {
        ss = SpreadsheetApp.create(BOOKS[key]);
        DriveApp.getFileById(ss.getId()).moveTo(dbFolder);
      }
      props.setProperty('BOOK_' + key, ss.getId());
    }
    lines.push(BOOKS[key] + ': ' + ss.getUrl());
  });
  _books = {};

  console.log('Step 3/5: creating sheets and column headers…');
  // 3. Sheets + headers
  Object.keys(TABLES).forEach(function (name) {
    var t = TABLES[name];
    var ss = book_(t.book);
    var sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    var lastCol = sh.getLastColumn();
    var existing = lastCol > 0 ? sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String) : [];
    var headers = existing.filter(function (h) { return h !== ''; });
    t.headers.forEach(function (h) { if (headers.indexOf(h) < 0) headers.push(h); });
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold')
      .setBackground('#0b1526').setFontColor('#7fe7ff');
    sh.setFrozenRows(1);
    // Plain-text format keeps IDs, phone numbers and dates exactly as written.
    sh.getRange(1, 1, sh.getMaxRows(), headers.length).setNumberFormat('@');
  });
  // remove the default empty sheet created with each spreadsheet
  Object.keys(BOOKS).forEach(function (key) {
    var ss = book_(key);
    ['Sheet1', 'Sheet 1', 'Feuille 1'].forEach(function (n) {
      var s = ss.getSheetByName(n);
      if (s && ss.getSheets().length > 1 && s.getLastRow() === 0) ss.deleteSheet(s);
    });
  });

  console.log('Step 4/5: writing default settings…');
  // 4. Default settings (one batch write)
  var current = readSettings_();
  var stamp = Utilities.formatDate(new Date(), DEFAULT_SETTINGS.timezone, 'yyyy-MM-dd HH:mm:ss');
  var missing = Object.keys(DEFAULT_SETTINGS).filter(function (k) { return current[k] === undefined; })
    .map(function (k) { return [k, cell_(DEFAULT_SETTINGS[k]), stamp]; });
  if (missing.length) {
    var ssh = sheet_('SETTINGS');
    ssh.getRange(Math.max(2, ssh.getLastRow() + 1), 1, missing.length, 3).setValues(missing);
    _tables = {};
  }
  _settings = null;
  try {
    var tz = getSetting_('timezone');
    Object.keys(BOOKS).forEach(function (key) { book_(key).setSpreadsheetTimeZone(tz); });
  } catch (e) { /* non-fatal */ }

  console.log('Step 5/5: creating the admin login…');
  // 5. Admin account
  var admins = readAll_('USERS').filter(function (u) { return u.Role === 'ADMIN' && u.Status === 'ACTIVE'; });
  if (!admins.length) {
    var temp = randomPassword_();
    createUserRecord_({ username: 'admin', displayName: 'Administrator', role: 'ADMIN', password: temp, mustChange: true });
    lines.push('');
    lines.push('ADMIN LOGIN CREATED');
    lines.push('  Username: admin');
    lines.push('  Temporary password: ' + temp);
    lines.push('  You will be asked to change it at first login.');
  } else {
    lines.push('Admin account already exists (run resetAdminPassword() if you forgot the password).');
  }
  props.setProperty('SETUP_DONE', 'YES');
  addLog_('SYSTEM', 'SETUP', '', '', APP_VERSION, 'setup() executed');
  var msg = '\n================ AWLRI SETUP COMPLETE ================\n' + lines.join('\n') +
            '\n=======================================================\n' +
            'Next: Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).';
  Logger.log(msg);
  return msg;
}

/** Run from the editor if the admin password is lost. Prints a new temporary password. */
function resetAdminPassword() {
  var users = readAll_('USERS');
  var admin = users.filter(function (u) { return u.Username === 'admin'; })[0];
  var temp = randomPassword_();
  if (!admin) {
    createUserRecord_({ username: 'admin', displayName: 'Administrator', role: 'ADMIN', password: temp, mustChange: true });
  } else {
    var salt = randomHex_(16);
    update_('USERS', admin, { PasswordHash: hashPassword_(temp, salt), Salt: salt, Status: 'ACTIVE', MustChangePassword: 'YES' });
  }
  addLog_('SYSTEM', 'RESET_ADMIN_PASSWORD', '', '', '', 'from script editor');
  Logger.log('Username: admin\nTemporary password: ' + temp);
  return temp;
}

function isSetup_() {
  return PropertiesService.getScriptProperties().getProperty('SETUP_DONE') === 'YES';
}

/* ============================================================================
 *  DATA LAYER  (all cells stored as plain text)
 * ========================================================================== */

var _books = {};
var _tables = {};
var _settings = null;

function book_(key) {
  if (_books[key]) return _books[key];
  var id = PropertiesService.getScriptProperties().getProperty('BOOK_' + key);
  if (!id) throw err_('SETUP_REQUIRED', 'Spreadsheet ' + BOOKS[key] + ' not found. Run setup().');
  _books[key] = SpreadsheetApp.openById(id);
  return _books[key];
}

function sheet_(name) {
  var sh = book_(TABLES[name].book).getSheetByName(name);
  if (!sh) throw err_('SETUP_REQUIRED', 'Sheet ' + name + ' missing. Run setup().');
  return sh;
}

function headers_(name) {
  var sh = sheet_(name);
  return sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
}

function str_(v) {
  if (v === null || v === undefined) return '';
  if (Object.prototype.toString.call(v) === '[object Date]') {
    return Utilities.formatDate(v, tz_(), 'yyyy-MM-dd HH:mm:ss');
  }
  var s = String(v);
  if (s.charAt(0) === "'") s = s.substring(1);
  return s;
}

function cell_(v) {
  var s = (v === null || v === undefined) ? '' : String(v);
  if (/^[=+\-@]/.test(s)) s = "'" + s; // block spreadsheet formula injection
  return s;
}

function readAll_(name) {
  if (_tables[name]) return _tables[name];
  var sh = sheet_(name);
  var lastRow = sh.getLastRow();
  var lastCol = sh.getLastColumn();
  var rows = [];
  if (lastRow >= 2 && lastCol > 0) {
    var values = sh.getRange(1, 1, lastRow, lastCol).getValues();
    var hdr = values[0].map(String);
    for (var r = 1; r < values.length; r++) {
      var row = values[r];
      var empty = true;
      var obj = { _row: r + 1 };
      for (var c = 0; c < hdr.length; c++) {
        var s = str_(row[c]);
        if (s !== '') empty = false;
        obj[hdr[c]] = s;
      }
      if (!empty) rows.push(obj);
    }
  }
  _tables[name] = rows;
  return rows;
}

function insert_(name, obj) {
  var sh = sheet_(name);
  var hdr = headers_(name);
  sh.appendRow(hdr.map(function (h) { return cell_(obj[h]); }));
  delete _tables[name];
  if (name === 'SETTINGS') _settings = null;
  return obj;
}

function update_(name, rowObj, patch) {
  var sh = sheet_(name);
  var hdr = headers_(name);
  var merged = {};
  hdr.forEach(function (h) { merged[h] = rowObj[h]; });
  Object.keys(patch).forEach(function (k) { merged[k] = patch[k]; });
  sh.getRange(rowObj._row, 1, 1, hdr.length).setValues([hdr.map(function (h) { return cell_(merged[h]); })]);
  Object.keys(patch).forEach(function (k) { rowObj[k] = patch[k] === undefined || patch[k] === null ? '' : String(patch[k]); });
  if (name === 'SETTINGS') _settings = null;
  return rowObj;
}

function findOne_(name, field, value) {
  var rows = readAll_(name);
  for (var i = 0; i < rows.length; i++) if (rows[i][field] === String(value)) return rows[i];
  return null;
}

function clean_(row, omit) {
  var o = {};
  Object.keys(row).forEach(function (k) {
    if (k === '_row') return;
    if (omit && omit.indexOf(k) >= 0) return;
    o[k] = row[k];
  });
  return o;
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) throw err_('BUSY', 'The server is busy. Please try again in a few seconds.');
  try {
    _tables = {}; // always re-read inside a lock
    return fn();
  } finally {
    lock.releaseLock();
  }
}

/* ============================================================================
 *  SETTINGS, TIME & IDS
 * ========================================================================== */

function readSettings_() {
  if (_settings) return _settings;
  var s = {};
  readAll_('SETTINGS').forEach(function (r) { s[r.Key] = r.Value; });
  _settings = s;
  return s;
}

function getSetting_(key) {
  var s = readSettings_();
  return s[key] !== undefined && s[key] !== '' ? s[key] : DEFAULT_SETTINGS[key];
}

function setSetting_(key, value) {
  var row = findOne_('SETTINGS', 'Key', key);
  if (row) update_('SETTINGS', row, { Value: value, UpdatedAt: nowStamp_() });
  else insert_('SETTINGS', { Key: key, Value: value, UpdatedAt: nowStamp_() });
}

function tz_() {
  try { return getSetting_('timezone') || Session.getScriptTimeZone(); } catch (e) { return Session.getScriptTimeZone(); }
}

function nowStamp_() { return Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd HH:mm:ss'); }
function today_() { return Utilities.formatDate(new Date(), tz_(), 'yyyy-MM-dd'); }
function nowTime_() { return Utilities.formatDate(new Date(), tz_(), 'HH:mm:ss'); }

function ymdToUtc_(ymd) {
  var p = ymd.split('-');
  return Date.UTC(+p[0], +p[1] - 1, +p[2]);
}
function utcToYmd_(ms) {
  var d = new Date(ms);
  return d.getUTCFullYear() + '-' + pad_(d.getUTCMonth() + 1, 2) + '-' + pad_(d.getUTCDate(), 2);
}
function addDays_(ymd, n) { return utcToYmd_(ymdToUtc_(ymd) + n * 86400000); }
function weekday_(ymd) { return new Date(ymdToUtc_(ymd)).getUTCDay(); }
function daysBetween_(a, b) { return Math.round((ymdToUtc_(b) - ymdToUtc_(a)) / 86400000); }
function pad_(n, w) { var s = String(n); while (s.length < w) s = '0' + s; return s; }
function timeToMin_(t) { if (!t) return null; var p = t.split(':'); return (+p[0]) * 60 + (+p[1]) + (p[2] ? (+p[2]) / 60 : 0); }

function randomHex_(bytes) {
  var s = '';
  while (s.length < bytes * 2) s += Utilities.getUuid().replace(/-/g, '');
  return s.substring(0, bytes * 2);
}

function randomPassword_() {
  var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  var hex = randomHex_(24);
  var out = '';
  for (var i = 0; i < 12; i++) out += chars.charAt(parseInt(hex.substr(i * 2, 2), 16) % chars.length);
  return out.substring(0, 4) + '-' + out.substring(4, 8) + '-' + out.substring(8, 12);
}

function nextCounter_(key) {
  // caller must hold the script lock
  var name = 'counter.' + key;
  var row = findOne_('SETTINGS', 'Key', name);
  var n = row ? (parseInt(row.Value, 10) || 0) + 1 : 1;
  setSetting_(name, String(n));
  return n;
}

function peekCounter_(key) {
  var row = findOne_('SETTINGS', 'Key', 'counter.' + key);
  return row ? (parseInt(row.Value, 10) || 0) + 1 : 1;
}

/* ============================================================================
 *  AUTH
 * ========================================================================== */

function hashPassword_(password, salt) {
  var h = salt + '|' + password;
  for (var i = 0; i < CFG.HASH_ROUNDS; i++) {
    var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h + '|' + salt, Utilities.Charset.UTF_8);
    h = bytes.map(function (b) { var v = (b < 0 ? b + 256 : b).toString(16); return v.length === 1 ? '0' + v : v; }).join('');
  }
  return h;
}

function safeEqual_(a, b) {
  if (a.length !== b.length) return false;
  var r = 0;
  for (var i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

function validatePassword_(pw) {
  pw = String(pw || '');
  if (pw.length < 8) throw err_('WEAK_PASSWORD', 'Password must be at least 8 characters.');
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) throw err_('WEAK_PASSWORD', 'Password must contain letters and numbers.');
  if (pw.length > 128) throw err_('WEAK_PASSWORD', 'Password is too long.');
  return pw;
}

function createUserRecord_(o) {
  var username = String(o.username).trim().toLowerCase();
  if (findOne_('USERS', 'Username', username)) throw err_('USER_EXISTS', 'A user with this username already exists.');
  var salt = randomHex_(16);
  var row = {
    UserID: 'USR-' + randomHex_(5).toUpperCase(),
    Username: username,
    DisplayName: o.displayName || username,
    Role: o.role,
    EmployeeID: o.employeeId || '',
    RegistrationID: o.registrationId || '',
    PasswordHash: hashPassword_(o.password, salt),
    Salt: salt,
    Status: o.status || 'ACTIVE',
    MustChangePassword: o.mustChange ? 'YES' : 'NO',
    CreatedAt: nowStamp_(),
    LastLoginAt: ''
  };
  insert_('USERS', row);
  return row;
}

function sessionCache_() { return CacheService.getScriptCache(); }

function requireSession_(token, roles) {
  if (!token || typeof token !== 'string' || token.length < 32) throw err_('AUTH_REQUIRED', 'Please sign in.');
  var raw = sessionCache_().get('sess_' + token);
  if (!raw) throw err_('AUTH_REQUIRED', 'Your session has expired. Please sign in again.');
  var s = JSON.parse(raw);
  // re-check the account on every request so disabled users are cut off immediately
  var u = findOne_('USERS', 'UserID', s.userId);
  if (!u || (u.Status !== 'ACTIVE' && u.Status !== 'PENDING' && u.Status !== 'REJECTED')) {
    sessionCache_().remove('sess_' + token);
    throw err_('AUTH_REQUIRED', 'Your account is not active.');
  }
  if (roles.indexOf(u.Role) < 0) throw err_('FORBIDDEN', 'You do not have permission for this action.');
  if ((u.Status === 'PENDING' || u.Status === 'REJECTED') && roles !== ANY && roles.indexOf('EMPLOYEE') < 0) {
    throw err_('FORBIDDEN', 'Account not active.');
  }
  sessionCache_().put('sess_' + token, raw, CFG.SESSION_SECONDS); // sliding expiry
  return {
    userId: u.UserID, username: u.Username, role: u.Role, displayName: u.DisplayName,
    employeeId: u.EmployeeID, registrationId: u.RegistrationID, status: u.Status,
    mustChangePassword: u.MustChangePassword === 'YES'
  };
}

function apiLogin_(p) {
  var username = String(p.username || '').trim().toLowerCase();
  var password = String(p.password || '');
  if (!username || !password) throw err_('BAD_LOGIN', 'Enter your username and password.');
  var cache = sessionCache_();
  var failKey = 'fail_' + username.substring(0, 120);
  var fails = parseInt(cache.get(failKey) || '0', 10);
  if (fails >= CFG.LOGIN_MAX_FAILS) throw err_('LOCKED', 'Too many failed attempts. Try again in 15 minutes.');
  var u = findOne_('USERS', 'Username', username);
  var ok = u && safeEqual_(hashPassword_(password, u.Salt), u.PasswordHash);
  if (!ok) {
    cache.put(failKey, String(fails + 1), CFG.LOGIN_LOCK_SECONDS);
    throw err_('BAD_LOGIN', 'Incorrect username or password.');
  }
  if (u.Status === 'DISABLED') throw err_('DISABLED', 'This account has been disabled. Contact the administrator.');
  cache.remove(failKey);
  var token = randomHex_(32);
  cache.put('sess_' + token, JSON.stringify({ userId: u.UserID, at: nowStamp_() }), CFG.SESSION_SECONDS);
  update_('USERS', u, { LastLoginAt: nowStamp_() });
  return {
    token: token,
    user: { username: u.Username, displayName: u.DisplayName, role: u.Role, employeeId: u.EmployeeID,
            status: u.Status, mustChangePassword: u.MustChangePassword === 'YES' }
  };
}

function apiLogout_(p, user, token) {
  sessionCache_().remove('sess_' + token);
  return { done: true };
}

function apiMe_(p, user) {
  return { user: user, settings: publicSettings_() };
}

function apiChangePassword_(p, user) {
  var u = findOne_('USERS', 'UserID', user.userId);
  if (!safeEqual_(hashPassword_(String(p.oldPassword || ''), u.Salt), u.PasswordHash)) {
    throw err_('BAD_LOGIN', 'Current password is incorrect.');
  }
  var pw = validatePassword_(p.newPassword);
  if (pw === p.oldPassword) throw err_('WEAK_PASSWORD', 'Choose a different password.');
  var salt = randomHex_(16);
  update_('USERS', u, { PasswordHash: hashPassword_(pw, salt), Salt: salt, MustChangePassword: 'NO' });
  addLog_(user.username, 'CHANGE_PASSWORD', user.employeeId, '', '', '');
  return { done: true };
}

function publicSettings_() {
  return {
    orgName: getSetting_('orgName'), orgShort: getSetting_('orgShort'), timezone: tz_(),
    workingDays: getSetting_('workingDays'), officeStartTime: getSetting_('officeStartTime'),
    minAttendancePct: getSetting_('minAttendancePct')
  };
}

/* ============================================================================
 *  VALIDATION HELPERS
 * ========================================================================== */

function reqStr_(p, key, label, max) {
  var v = String(p[key] === undefined || p[key] === null ? '' : p[key]).trim();
  if (!v) throw err_('VALIDATION', label + ' is required.');
  if (v.length > (max || 120)) throw err_('VALIDATION', label + ' is too long.');
  return v;
}
function optStr_(p, key, max) {
  var v = String(p[key] === undefined || p[key] === null ? '' : p[key]).trim();
  if (v.length > (max || 300)) throw err_('VALIDATION', key + ' is too long.');
  return v;
}
function reqDate_(p, key, label) {
  var v = String(p[key] || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || isNaN(ymdToUtc_(v))) throw err_('VALIDATION', label + ' must be a valid date.');
  if (utcToYmd_(ymdToUtc_(v)) !== v) throw err_('VALIDATION', label + ' must be a valid date.');
  return v;
}
function optDate_(p, key, label) {
  if (!p[key]) return '';
  return reqDate_(p, key, label);
}
function reqEmail_(p) {
  var v = reqStr_(p, 'email', 'Email', 120).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) throw err_('VALIDATION', 'Enter a valid email address.');
  return v;
}
function reqPhone_(p) {
  var v = reqStr_(p, 'phone', 'Phone number', 20).replace(/[^\d+ ]/g, '');
  if (!/^\+?[\d ]{8,16}$/.test(v)) throw err_('VALIDATION', 'Enter a valid phone number.');
  return v;
}
function reqName_(p, key, label) {
  var v = reqStr_(p, key, label, 40).replace(/\s+/g, ' ');
  if (!/^[A-Za-zÀ-ɏ .'\-]+$/.test(v)) throw err_('VALIDATION', label + ' may contain letters, spaces, dots, hyphens and apostrophes only.');
  return v;
}
function reqEngagement_(p) {
  var v = reqStr_(p, 'engagementType', 'Internship / Employment type', 40);
  if (!ENGAGEMENT_TYPES.hasOwnProperty(v)) throw err_('VALIDATION', 'Choose a valid internship / employment type.');
  return v;
}

function profileFields_(p) {
  var o = {
    FirstName: reqName_(p, 'firstName', 'First name'),
    LastName: reqName_(p, 'lastName', 'Last name'),
    Phone: reqPhone_(p),
    Email: reqEmail_(p),
    College: reqStr_(p, 'college', 'College / Institution', 120),
    Department: reqStr_(p, 'department', 'Department', 80),
    Designation: reqStr_(p, 'designation', 'Designation', 80),
    Project: reqStr_(p, 'project', 'Project / Course / Internship name', 120),
    EngagementType: reqEngagement_(p),
    StartDate: reqDate_(p, 'startDate', 'Start date'),
    EndDate: reqDate_(p, 'endDate', 'End date'),
    Address: optStr_(p, 'address', 300)
  };
  if (o.EndDate < o.StartDate) throw err_('VALIDATION', 'End date must be after the start date.');
  o.FullName = o.FirstName + ' ' + o.LastName;
  return o;
}

/* ============================================================================
 *  FILES (Google Drive)
 * ========================================================================== */

function folder_(name) {
  var id = PropertiesService.getScriptProperties().getProperty('FOLDER_' + name);
  if (!id) throw err_('SETUP_REQUIRED', 'Folder ' + name + ' missing. Run setup().');
  return DriveApp.getFolderById(id);
}

function decodeDataUrl_(dataUrl, allowed, maxBytes) {
  var m = /^data:([a-z]+\/[a-z0-9.+-]+);base64,(.+)$/i.exec(String(dataUrl || ''));
  if (!m) throw err_('VALIDATION', 'Invalid file data.');
  var mime = m[1].toLowerCase();
  if (allowed.indexOf(mime) < 0) throw err_('VALIDATION', 'File type ' + mime + ' is not allowed.');
  var bytes = Utilities.base64Decode(m[2]);
  if (bytes.length > maxBytes) throw err_('VALIDATION', 'File is too large.');
  if (bytes.length < 100) throw err_('VALIDATION', 'File is empty.');
  return { mime: mime, bytes: bytes };
}

function saveFile_(folderName, fileName, dataUrl, allowed, maxBytes) {
  var f = decodeDataUrl_(dataUrl, allowed, maxBytes || CFG.MAX_FILE_BYTES);
  var file = folder_(folderName).createFile(Utilities.newBlob(f.bytes, f.mime, fileName));
  return { id: file.getId(), url: file.getUrl() };
}

function fileDataUrl_(fileId) {
  var file = DriveApp.getFileById(fileId);
  var blob = file.getBlob();
  return { name: file.getName(), mime: blob.getContentType(), dataUrl: 'data:' + blob.getContentType() + ';base64,' + Utilities.base64Encode(blob.getBytes()) };
}

function photoDataUrl_(fileId) {
  if (!fileId) return '';
  try { return fileDataUrl_(fileId).dataUrl; } catch (e) { return ''; }
}

/* ============================================================================
 *  AUDIT LOG
 * ========================================================================== */

function addLog_(adminId, action, employeeId, prev, next, note) {
  try {
    insert_('ADMIN_LOGS', {
      LogID: 'LOG-' + Utilities.formatDate(new Date(), tz_(), 'yyyyMMddHHmmss') + '-' + randomHex_(2).toUpperCase(),
      AdminID: adminId, Action: action, EmployeeID: employeeId || '', Timestamp: nowStamp_(),
      PreviousValue: typeof prev === 'string' ? prev : JSON.stringify(prev || ''),
      NewValue: typeof next === 'string' ? next : JSON.stringify(next || ''),
      Note: note || ''
    });
  } catch (e) { console.error('log failed ' + e); }
}

function diff_(before, after) {
  var p = {}, n = {};
  Object.keys(after).forEach(function (k) {
    if (String(before[k] || '') !== String(after[k] || '')) { p[k] = before[k] || ''; n[k] = after[k]; }
  });
  return { prev: p, next: n, changed: Object.keys(n).length > 0 };
}

/* ============================================================================
 *  PUBLIC: PING & REGISTRATION
 * ========================================================================== */

function apiPing_() {
  var ready = isSetup_();
  return { app: 'AWLRI HR API', version: APP_VERSION, ready: ready, time: ready ? nowStamp_() : '',
           orgName: ready ? getSetting_('orgName') : 'AWLRI Group of Research' };
}

function apiRegister_(p) {
  // honeypot field for bots
  if (p.website) throw err_('VALIDATION', 'Invalid submission.');
  var f = profileFields_(p);
  var password = validatePassword_(p.password);
  if (!p.photo) throw err_('VALIDATION', 'Photograph is required.');
  var photo = decodeDataUrl_(p.photo, ['image/jpeg', 'image/png', 'image/webp'], CFG.MAX_PHOTO_BYTES);

  var cache = sessionCache_();
  var rateKey = 'reg_' + f.Email;
  if (cache.get(rateKey)) throw err_('RATE_LIMIT', 'A registration was just submitted with this email. Please wait a minute.');

  return withLock_(function () {
    var dup = readAll_('REGISTRATIONS').filter(function (r) {
      return r.Email === f.Email && (r.Status === 'PENDING' || r.Status === 'APPROVED');
    })[0];
    if (dup) throw err_('DUPLICATE', 'This email already has a ' + dup.Status.toLowerCase() + ' registration (' + dup.RegistrationID + ').');
    if (findOne_('USERS', 'Username', f.Email)) {
      var existingUser = findOne_('USERS', 'Username', f.Email);
      if (existingUser.Status !== 'REJECTED') throw err_('DUPLICATE', 'An account with this email already exists.');
    }
    var year = today_().substring(0, 4);
    var regId = 'REG-' + year + '-' + pad_(nextCounter_('REG-' + year), 4);
    var ext = photo.mime === 'image/png' ? 'png' : (photo.mime === 'image/webp' ? 'webp' : 'jpg');
    var file = folder_('EMPLOYEE_PHOTOS').createFile(Utilities.newBlob(photo.bytes, photo.mime, regId + '_photo.' + ext));
    var row = {
      RegistrationID: regId, SubmittedAt: nowStamp_(), Status: 'PENDING',
      PhotoFileID: file.getId(), PhotoURL: file.getUrl(), ReviewedBy: '', ReviewedAt: '', ReviewNote: '', EmployeeID: ''
    };
    Object.keys(f).forEach(function (k) { row[k] = f[k]; });
    insert_('REGISTRATIONS', row);
    var oldUser = findOne_('USERS', 'Username', f.Email);
    if (oldUser) {
      var salt = randomHex_(16);
      update_('USERS', oldUser, { PasswordHash: hashPassword_(password, salt), Salt: salt, Status: 'PENDING',
        RegistrationID: regId, DisplayName: f.FullName, EmployeeID: '' });
    } else {
      createUserRecord_({ username: f.Email, displayName: f.FullName, role: 'EMPLOYEE', password: password,
        registrationId: regId, status: 'PENDING' });
    }
    cache.put(rateKey, '1', 60);
    return { registrationId: regId, status: 'PENDING', username: f.Email };
  });
}

function apiRegistrationStatus_(p) {
  var id = String(p.registrationId || '').trim().toUpperCase();
  var email = String(p.email || '').trim().toLowerCase();
  var r = findOne_('REGISTRATIONS', 'RegistrationID', id);
  if (!r || r.Email !== email) throw err_('NOT_FOUND', 'No registration found for that ID and email.');
  return { registrationId: r.RegistrationID, status: r.Status, employeeId: r.EmployeeID, submittedAt: r.SubmittedAt };
}

/* ============================================================================
 *  ADMIN: REGISTRATIONS
 * ========================================================================== */

function regView_(r) { return clean_(r); }

function apiListRegistrations_(p) {
  var status = String(p.status || '');
  var q = String(p.q || '').toLowerCase();
  var rows = readAll_('REGISTRATIONS').filter(function (r) {
    if (status && r.Status !== status) return false;
    if (q && (r.FullName + ' ' + r.Email + ' ' + r.RegistrationID + ' ' + r.College + ' ' + r.Phone).toLowerCase().indexOf(q) < 0) return false;
    return true;
  }).map(regView_);
  rows.reverse();
  return { rows: rows };
}

function apiGetRegistration_(p) {
  var r = findOne_('REGISTRATIONS', 'RegistrationID', String(p.registrationId || ''));
  if (!r) throw err_('NOT_FOUND', 'Registration not found.');
  var v = regView_(r);
  v.photo = photoDataUrl_(r.PhotoFileID);
  return v;
}

function apiUpdateRegistration_(p, user) {
  return withLock_(function () {
    var r = findOne_('REGISTRATIONS', 'RegistrationID', String(p.registrationId || ''));
    if (!r) throw err_('NOT_FOUND', 'Registration not found.');
    if (r.Status !== 'PENDING') throw err_('INVALID_STATE', 'Only pending registrations can be edited here. Edit the employee record instead.');
    var f = profileFields_(p.fields || {});
    var d = diff_(r, f);
    if (d.changed) {
      update_('REGISTRATIONS', r, f);
      addLog_(user.username, 'EDIT_REGISTRATION', r.RegistrationID, d.prev, d.next, '');
    }
    return regView_(r);
  });
}

function apiReviewRegistration_(p, user) {
  var decision = String(p.decision || '');
  if (['APPROVE', 'REJECT'].indexOf(decision) < 0) throw err_('VALIDATION', 'Decision must be APPROVE or REJECT.');
  return withLock_(function () {
    var r = findOne_('REGISTRATIONS', 'RegistrationID', String(p.registrationId || ''));
    if (!r) throw err_('NOT_FOUND', 'Registration not found.');
    if (r.Status !== 'PENDING') throw err_('INVALID_STATE', 'This registration was already ' + r.Status.toLowerCase() + '.');
    var note = optStr_(p, 'note', 300);
    var account = findOne_('USERS', 'RegistrationID', r.RegistrationID);
    if (decision === 'REJECT') {
      update_('REGISTRATIONS', r, { Status: 'REJECTED', ReviewedBy: user.username, ReviewedAt: nowStamp_(), ReviewNote: note });
      if (account) update_('USERS', account, { Status: 'REJECTED' });
      addLog_(user.username, 'REJECT_REGISTRATION', r.RegistrationID, 'PENDING', 'REJECTED', note);
      return { registrationId: r.RegistrationID, status: 'REJECTED' };
    }
    var code = ENGAGEMENT_TYPES[r.EngagementType] || 'INT';
    var year = today_().substring(0, 4);
    var prefix = getSetting_('idPrefix') + '-' + code + '-' + year + '-';
    var employees = readAll_('EMPLOYEES');
    var empId;
    do {
      empId = prefix + pad_(nextCounter_('EMP-' + code + '-' + year), 3);
    } while (employees.some(function (e) { return e.EmployeeID === empId; }));
    var qrToken = randomHex_(16);
    var now = nowStamp_();
    var emp = {
      EmployeeID: empId, FirstName: r.FirstName, LastName: r.LastName, FullName: r.FullName, Phone: r.Phone,
      Email: r.Email, College: r.College, Department: r.Department, Designation: r.Designation, Project: r.Project,
      EngagementType: r.EngagementType, StartDate: r.StartDate, EndDate: r.EndDate, Address: r.Address,
      PhotoFileID: r.PhotoFileID, PhotoURL: r.PhotoURL, QRToken: qrToken, Status: 'APPROVED',
      OfficialStartDate: '', OfficialEndDate: '', FinalAttendancePct: '', FinalSummaryJSON: '', TotalDurationDays: '',
      ReportingTo: getSetting_('defaultReportingTo'), RegistrationID: r.RegistrationID, Notes: '', CreatedAt: now, UpdatedAt: now
    };
    insert_('EMPLOYEES', emp);
    try { DriveApp.getFileById(r.PhotoFileID).setName(empId + '_photo.jpg'); } catch (e) { /* keep original name */ }
    insert_('PROGRAMMES', {
      ProgrammeID: 'PRG-' + year + '-' + pad_(nextCounter_('PRG-' + year), 4), EmployeeID: empId,
      ProgrammeName: r.Project, Category: r.EngagementType, StartDate: r.StartDate, EndDate: r.EndDate,
      Status: 'APPROVED', FinalAttendancePct: '', CreatedAt: now, UpdatedAt: now
    });
    update_('REGISTRATIONS', r, { Status: 'APPROVED', ReviewedBy: user.username, ReviewedAt: now, ReviewNote: note, EmployeeID: empId });
    if (account) update_('USERS', account, { Status: 'ACTIVE', EmployeeID: empId, DisplayName: r.FullName });
    addLog_(user.username, 'APPROVE_REGISTRATION', empId, 'PENDING', 'APPROVED', r.RegistrationID + (note ? ' — ' + note : ''));
    return { registrationId: r.RegistrationID, status: 'APPROVED', employeeId: empId };
  });
}

/* ============================================================================
 *  ADMIN: EMPLOYEES
 * ========================================================================== */

function empView_(e) { return clean_(e, ['FinalSummaryJSON']); }

function apiListEmployees_(p) {
  var q = String(p.q || '').toLowerCase();
  var rows = readAll_('EMPLOYEES').filter(function (e) {
    if (p.status && e.Status !== p.status) return false;
    if (p.engagementType && e.EngagementType !== p.engagementType) return false;
    if (p.group === 'INTERN' && e.EngagementType.indexOf('Employment') >= 0) return false;
    if (p.group === 'EMPLOYEE' && e.EngagementType.indexOf('Employment') < 0) return false;
    if (p.department && e.Department !== p.department) return false;
    if (p.project && e.Project !== p.project) return false;
    if (q && (e.EmployeeID + ' ' + e.FullName + ' ' + e.Email + ' ' + e.Phone + ' ' + e.Department + ' ' + e.Project + ' ' + e.College).toLowerCase().indexOf(q) < 0) return false;
    return true;
  }).map(empView_);
  rows.reverse();
  var all = readAll_('EMPLOYEES');
  return { rows: rows, departments: uniq_(all.map(function (e) { return e.Department; })),
           projects: uniq_(all.map(function (e) { return e.Project; })) };
}

function uniq_(arr) {
  var seen = {}, out = [];
  arr.forEach(function (v) { if (v && !seen[v]) { seen[v] = 1; out.push(v); } });
  return out.sort();
}

function getEmp_(id) {
  var e = findOne_('EMPLOYEES', 'EmployeeID', String(id || '').trim().toUpperCase());
  if (!e) throw err_('NOT_FOUND', 'Employee ' + id + ' not found.');
  return e;
}

function apiGetEmployee_(p) {
  var e = getEmp_(p.employeeId);
  var id = e.EmployeeID;
  var byEmp = function (t) { return readAll_(t).filter(function (r) { return r.EmployeeID === id; }).map(function (r) { return clean_(r); }); };
  var account = findOne_('USERS', 'EmployeeID', id);
  return {
    employee: empView_(e),
    finalSummary: e.FinalSummaryJSON ? JSON.parse(e.FinalSummaryJSON) : null,
    photo: photoDataUrl_(e.PhotoFileID),
    programmes: byEmp('PROGRAMMES'),
    idCards: byEmp('ID_CARDS').reverse(),
    offerLetters: byEmp('OFFER_LETTERS').reverse(),
    certificates: byEmp('CERTIFICATES').reverse(),
    leaves: byEmp('LEAVES').reverse(),
    attendance: byEmp('ATTENDANCE').reverse(),
    summary: attendanceSummary_(e),
    eligibility: certificateEligibility_(e),
    logs: byEmp('ADMIN_LOGS').reverse().slice(0, 100),
    account: account ? { username: account.Username, status: account.Status, lastLoginAt: account.LastLoginAt } : null
  };
}

function apiUpdateEmployee_(p, user) {
  return withLock_(function () {
    var e = getEmp_(p.employeeId);
    var fields = p.fields || {};
    var f = profileFields_({
      firstName: fields.firstName, lastName: fields.lastName, phone: fields.phone, email: fields.email,
      college: fields.college, department: fields.department, designation: fields.designation,
      project: fields.project, engagementType: fields.engagementType,
      startDate: fields.startDate, endDate: fields.endDate, address: fields.address
    });
    f.ReportingTo = optStr_(fields, 'reportingTo', 160);
    f.Notes = optStr_(fields, 'notes', 500);
    if ((e.Status === 'COMPLETED' || e.Status === 'TERMINATED') && (f.StartDate !== e.StartDate || f.EndDate !== e.EndDate)) {
      throw err_('INVALID_STATE', 'Dates of a finished programme are frozen. Use REOPEN in lifecycle management if a correction is needed.');
    }
    if (f.EndDate !== e.EndDate && e.EndDate && f.EndDate > e.EndDate && !String(fields.extensionReason || '').trim()) {
      throw err_('VALIDATION', 'Extending the end date needs a reason (use the EXTEND action).');
    }
    var d = diff_(e, f);
    if (!d.changed) return empView_(e);
    f.UpdatedAt = nowStamp_();
    update_('EMPLOYEES', e, f);
    syncProgramme_(e, { ProgrammeName: e.Project, Category: e.EngagementType, StartDate: e.StartDate, EndDate: e.EndDate });
    if (f.Email !== d.prev.Email && d.next.Email) {
      var acct = findOne_('USERS', 'EmployeeID', e.EmployeeID);
      if (acct && !findOne_('USERS', 'Username', f.Email)) update_('USERS', acct, { Username: f.Email });
    }
    addLog_(user.username, 'EDIT_EMPLOYEE', e.EmployeeID, d.prev, d.next, String(fields.extensionReason || ''));
    return empView_(e);
  });
}

function syncProgramme_(e, patch) {
  var progs = readAll_('PROGRAMMES').filter(function (r) { return r.EmployeeID === e.EmployeeID; });
  var prog = progs[progs.length - 1];
  if (prog) { patch.UpdatedAt = nowStamp_(); update_('PROGRAMMES', prog, patch); }
}

function apiUpdateEmployeePhoto_(p, user) {
  var e = getEmp_(p.employeeId);
  var saved = saveFile_('EMPLOYEE_PHOTOS', e.EmployeeID + '_photo_' + Utilities.formatDate(new Date(), tz_(), 'yyyyMMddHHmmss') + '.jpg',
    p.photo, ['image/jpeg', 'image/png', 'image/webp'], CFG.MAX_PHOTO_BYTES);
  return withLock_(function () {
    var emp = getEmp_(p.employeeId);
    var prev = emp.PhotoFileID;
    update_('EMPLOYEES', emp, { PhotoFileID: saved.id, PhotoURL: saved.url, UpdatedAt: nowStamp_() });
    addLog_(user.username, 'UPDATE_PHOTO', emp.EmployeeID, prev, saved.id, '');
    return { photoFileId: saved.id };
  });
}

function apiRegenerateQr_(p, user) {
  return withLock_(function () {
    var e = getEmp_(p.employeeId);
    var token = randomHex_(16);
    update_('EMPLOYEES', e, { QRToken: token, UpdatedAt: nowStamp_() });
    addLog_(user.username, 'REGENERATE_QR', e.EmployeeID, 'old token revoked', 'new token issued', optStr_(p, 'reason', 200));
    return { qrToken: token };
  });
}

function apiGetPhoto_(p) {
  var e = getEmp_(p.employeeId);
  return { photo: photoDataUrl_(e.PhotoFileID) };
}

/* ============================================================================
 *  LIFECYCLE
 * ========================================================================== */

function apiLifecycle_(p, user) {
  var action = String(p.action || '').toUpperCase();
  var reason = optStr_(p, 'reason', 300);
  return withLock_(function () {
    var e = getEmp_(p.employeeId);
    var before = { Status: e.Status, OfficialStartDate: e.OfficialStartDate, OfficialEndDate: e.OfficialEndDate, EndDate: e.EndDate };
    var patch = {};
    var date = p.date ? reqDate_(p, 'date', 'Date') : today_();
    switch (action) {
      case 'START':
        if (e.Status !== 'APPROVED') throw err_('INVALID_STATE', 'Only APPROVED records can be started (current: ' + e.Status + ').');
        patch = { Status: 'ACTIVE', OfficialStartDate: date };
        break;
      case 'HOLD':
        if (e.Status !== 'ACTIVE') throw err_('INVALID_STATE', 'Only ACTIVE records can be put on hold.');
        if (!reason) throw err_('VALIDATION', 'A reason is required.');
        patch = { Status: 'ON HOLD' };
        break;
      case 'RESUME':
        if (e.Status !== 'ON HOLD') throw err_('INVALID_STATE', 'Only records ON HOLD can be resumed.');
        patch = { Status: 'ACTIVE' };
        break;
      case 'END':
      case 'TERMINATE':
        if (action === 'END' && ['ACTIVE', 'ON HOLD'].indexOf(e.Status) < 0) throw err_('INVALID_STATE', 'Only ACTIVE or ON HOLD records can be ended.');
        if (action === 'TERMINATE' && ['APPROVED', 'ACTIVE', 'ON HOLD'].indexOf(e.Status) < 0) throw err_('INVALID_STATE', 'This record cannot be terminated.');
        if (action === 'TERMINATE' && !reason) throw err_('VALIDATION', 'A reason is required.');
        var start = e.OfficialStartDate || e.StartDate;
        if (date < start) throw err_('VALIDATION', 'End date cannot be before the start date (' + start + ').');
        var tmp = {};
        Object.keys(e).forEach(function (k) { tmp[k] = e[k]; });
        tmp.OfficialEndDate = date;
        tmp.Status = action === 'END' ? 'COMPLETED' : 'TERMINATED';
        if (!tmp.OfficialStartDate) tmp.OfficialStartDate = e.StartDate;
        var s = attendanceSummary_(tmp, { final: true });
        patch = {
          Status: tmp.Status, OfficialEndDate: date, OfficialStartDate: tmp.OfficialStartDate,
          FinalAttendancePct: String(s.percentage), FinalSummaryJSON: JSON.stringify(s),
          TotalDurationDays: String(daysBetween_(tmp.OfficialStartDate, date) + 1)
        };
        break;
      case 'EXTEND':
        if (['APPROVED', 'ACTIVE', 'ON HOLD'].indexOf(e.Status) < 0) throw err_('INVALID_STATE', 'Only open programmes can be extended. REOPEN a completed one first.');
        var newEnd = reqDate_(p, 'newEndDate', 'New end date');
        if (newEnd <= e.EndDate) throw err_('VALIDATION', 'New end date must be after the current end date (' + e.EndDate + ').');
        if (!reason) throw err_('VALIDATION', 'A reason for the extension is required.');
        patch = { EndDate: newEnd };
        break;
      case 'REOPEN':
        if (['COMPLETED', 'TERMINATED'].indexOf(e.Status) < 0) throw err_('INVALID_STATE', 'Only finished records can be reopened.');
        if (!reason) throw err_('VALIDATION', 'A reason is required to reopen a finished record.');
        patch = { Status: 'ACTIVE', OfficialEndDate: '', FinalAttendancePct: '', FinalSummaryJSON: '', TotalDurationDays: '' };
        break;
      default:
        throw err_('VALIDATION', 'Unknown lifecycle action.');
    }
    patch.UpdatedAt = nowStamp_();
    update_('EMPLOYEES', e, patch);
    syncProgramme_(e, { Status: e.Status, StartDate: e.OfficialStartDate || e.StartDate, EndDate: e.OfficialEndDate || e.EndDate,
                        FinalAttendancePct: e.FinalAttendancePct });
    var after = { Status: e.Status, OfficialStartDate: e.OfficialStartDate, OfficialEndDate: e.OfficialEndDate, EndDate: e.EndDate };
    addLog_(user.username, 'LIFECYCLE_' + action, e.EmployeeID, before, after, reason);
    return { employee: empView_(e), finalSummary: e.FinalSummaryJSON ? JSON.parse(e.FinalSummaryJSON) : null };
  });
}

function apiRecalcFinal_(p, user) {
  return withLock_(function () {
    var e = getEmp_(p.employeeId);
    if (['COMPLETED', 'TERMINATED'].indexOf(e.Status) < 0) throw err_('INVALID_STATE', 'Only finished records have a final attendance.');
    var s = attendanceSummary_(e, { final: true });
    var prev = e.FinalAttendancePct;
    update_('EMPLOYEES', e, { FinalAttendancePct: String(s.percentage), FinalSummaryJSON: JSON.stringify(s), UpdatedAt: nowStamp_() });
    syncProgramme_(e, { FinalAttendancePct: String(s.percentage) });
    addLog_(user.username, 'RECALCULATE_FINAL', e.EmployeeID, prev, String(s.percentage), optStr_(p, 'reason', 300));
    return { finalSummary: s };
  });
}

/* ============================================================================
 *  ATTENDANCE ENGINE
 * ========================================================================== */

function rules_() {
  return {
    workingDays: String(getSetting_('workingDays')).split(',').map(function (x) { return parseInt(x, 10); }),
    officeStart: timeToMin_(getSetting_('officeStartTime')),
    grace: parseFloat(getSetting_('lateGraceMinutes')) || 0,
    lateCountsAs: getSetting_('lateCountsAs'),
    fullDayHours: parseFloat(getSetting_('fullDayHours')) || 7,
    halfDayHours: parseFloat(getSetting_('halfDayHours')) || 3.5,
    shortDayCountsAs: getSetting_('shortDayCountsAs'),
    missingCheckoutCountsAs: getSetting_('missingCheckoutCountsAs'),
    leavePolicy: getSetting_('leavePolicy'),
    minPct: parseFloat(getSetting_('minAttendancePct')) || 0,
    minGap: parseFloat(getSetting_('minScanGapMinutes')) || 0
  };
}

function holidayMap_() {
  var m = {};
  readAll_('HOLIDAYS').forEach(function (h) { m[h.Date] = h.Name; });
  return m;
}

/** Status for a finished day (both scans present). */
function dayStatus_(hours, late, R) {
  if (hours >= R.fullDayHours) return late && R.lateCountsAs === 'HALF_DAY' ? 'HALF_DAY' : (late ? 'LATE' : 'PRESENT');
  if (hours >= R.halfDayHours) return 'HALF_DAY';
  return R.shortDayCountsAs === 'HALF_DAY' ? 'HALF_DAY' : 'SHORT';
}

function credit_(status, R) {
  switch (status) {
    case 'PRESENT': case 'LATE': return 1;
    case 'HALF_DAY': return 0.5;
    case 'CHECKED_IN':
      return R.missingCheckoutCountsAs === 'PRESENT' ? 1 : (R.missingCheckoutCountsAs === 'HALF_DAY' ? 0.5 : 0);
    default: return 0; // SHORT, ABSENT, VOID
  }
}

/**
 * The single source of truth for attendance percentage.
 * Attendance % = present-day equivalents / applicable working days × 100
 *   - applicable working days: configured weekdays inside the period, minus company holidays,
 *     minus approved leave when leavePolicy = EXCLUDE.
 *   - present-day equivalents: PRESENT/LATE = 1, HALF_DAY = 0.5, missing check-out per rule,
 *     approved leave = 1 when leavePolicy = PRESENT.
 *   - only valid records (not VOID) and admin adjustments count.
 */
function attendanceSummary_(e, opt) {
  opt = opt || {};
  var R = rules_();
  var today = today_();
  var from = opt.from || e.OfficialStartDate || '';
  var to;
  if (opt.to) to = opt.to;
  else if (e.OfficialEndDate) to = e.OfficialEndDate;
  else to = today < (e.EndDate || today) ? today : e.EndDate;
  var empty = { employeeId: e.EmployeeID, from: from, to: to, totalWorkingDays: 0, presentDays: 0, lateDays: 0,
    halfDays: 0, absentDays: 0, leaveDays: 0, holidays: 0, presentEquivalent: 0, percentage: 0, totalHours: 0,
    started: !!from, meetsMinimum: false, minimum: R.minPct, openToday: false };
  if (!from) return empty;
  if (opt.from && e.OfficialStartDate && opt.from < e.OfficialStartDate) from = e.OfficialStartDate;
  if (opt.to && e.OfficialEndDate && opt.to > e.OfficialEndDate) to = e.OfficialEndDate;
  if (to > today) to = today;
  empty.from = from; empty.to = to;
  if (to < from) return empty;

  var hol = holidayMap_();
  var leaves = {};
  readAll_('LEAVES').forEach(function (l) { if (l.EmployeeID === e.EmployeeID && l.Status === 'APPROVED') leaves[l.Date] = l.Type || 'LEAVE'; });
  var att = {};
  readAll_('ATTENDANCE').forEach(function (a) { if (a.EmployeeID === e.EmployeeID && a.Status !== 'VOID') att[a.Date] = a; });

  var s = empty;
  var d = from;
  var guard = 0;
  while (d <= to && guard++ < 4000) {
    var rec = att[d];
    if (rec && rec.WorkingHours) s.totalHours += parseFloat(rec.WorkingHours) || 0;
    var working = R.workingDays.indexOf(weekday_(d)) >= 0;
    if (!working) { d = addDays_(d, 1); continue; }
    if (hol[d]) { s.holidays++; d = addDays_(d, 1); continue; }
    var isToday = d === today && !opt.final;
    if (leaves[d] && !(rec && credit_(rec.Status, R) > 0)) {
      s.leaveDays++;
      if (R.leavePolicy === 'EXCLUDE') { d = addDays_(d, 1); continue; }
      s.totalWorkingDays++;
      if (R.leavePolicy === 'PRESENT') { s.presentEquivalent += 1; }
      else s.absentDays++;
      d = addDays_(d, 1); continue;
    }
    if (isToday && (!rec || rec.Status === 'CHECKED_IN')) {
      // today is still in progress: count only once the person has arrived
      if (rec) { s.totalWorkingDays++; s.presentDays++; s.presentEquivalent += 1; s.openToday = true; }
      d = addDays_(d, 1); continue;
    }
    s.totalWorkingDays++;
    var c = rec ? credit_(rec.Status, R) : 0;
    if (rec && rec.Late === 'YES') s.lateDays++;
    if (c === 1) s.presentDays++;
    else if (c === 0.5) s.halfDays++;
    else s.absentDays++;
    s.presentEquivalent += c;
    d = addDays_(d, 1);
  }
  s.totalHours = Math.round(s.totalHours * 100) / 100;
  s.percentage = s.totalWorkingDays ? Math.round(s.presentEquivalent / s.totalWorkingDays * 10000) / 100 : 0;
  s.meetsMinimum = s.percentage >= R.minPct;
  return s;
}

function resolveCode_(code) {
  code = String(code || '').trim();
  if (!code) throw err_('VALIDATION', 'Scan a QR code or enter an Employee ID.');
  var m = /^AWLRI1:([a-f0-9]{32})$/i.exec(code);
  if (m) {
    var e = findOne_('EMPLOYEES', 'QRToken', m[1].toLowerCase());
    if (!e) throw err_('INVALID_QR', 'This QR code is not valid or has been revoked. Ask the admin for a new ID card.');
    return e;
  }
  if (/^AWLRI1:/i.test(code)) throw err_('INVALID_QR', 'Unrecognised QR code.');
  return getEmp_(code);
}

function todayRecord_(empId, date) {
  var rows = readAll_('ATTENDANCE');
  for (var i = rows.length - 1; i >= 0; i--) {
    if (rows[i].EmployeeID === empId && rows[i].Date === date && rows[i].Status !== 'VOID') return rows[i];
  }
  return null;
}

function attendanceGate_(e, date) {
  if (e.Status !== 'ACTIVE') {
    return 'Attendance is not open for this person (status: ' + e.Status + ').';
  }
  if (getSetting_('allowAttendanceOutsidePeriod') !== 'YES') {
    var start = e.OfficialStartDate || e.StartDate;
    if (date < start) return 'The programme starts on ' + start + '.';
    if (e.EndDate && date > e.EndDate) return 'The programme end date (' + e.EndDate + ') has passed. Ask the admin to END or EXTEND it.';
  }
  return '';
}

function operatorView_(e, withPhoto) {
  var date = today_();
  var rec = todayRecord_(e.EmployeeID, date);
  var gate = attendanceGate_(e, date);
  return {
    employeeId: e.EmployeeID, fullName: e.FullName, firstName: e.FirstName, lastName: e.LastName,
    designation: e.Designation, department: e.Department, project: e.Project, engagementType: e.EngagementType,
    status: e.Status, startDate: e.OfficialStartDate || e.StartDate, endDate: e.EndDate,
    photo: withPhoto ? photoDataUrl_(e.PhotoFileID) : '',
    today: rec ? { attendanceId: rec.AttendanceID, checkIn: rec.CheckIn, checkOut: rec.CheckOut, status: rec.Status,
                   late: rec.Late, workingHours: rec.WorkingHours } : null,
    blockedReason: gate,
    canCheckIn: !gate && !rec,
    canCheckOut: !gate && !!rec && !!rec.CheckIn && !rec.CheckOut && rec.Status === 'CHECKED_IN'
  };
}

function apiLookup_(p) {
  var e = resolveCode_(p.code);
  return operatorView_(e, true);
}

function apiCheckIn_(p, user) {
  return withLock_(function () {
    var e = resolveCode_(p.code || p.employeeId);
    var date = today_();
    var gate = attendanceGate_(e, date);
    if (gate) throw err_('NOT_ALLOWED', gate);
    var existing = todayRecord_(e.EmployeeID, date);
    if (existing) {
      throw err_('DUPLICATE', e.FullName + ' already checked in today at ' + existing.CheckIn +
        (existing.CheckOut ? ' and checked out at ' + existing.CheckOut : '') + '.');
    }
    var R = rules_();
    var time = nowTime_();
    var late = timeToMin_(time) > R.officeStart + R.grace;
    var year = date.substring(0, 4);
    var rec = {
      AttendanceID: 'ATT-' + year + '-' + pad_(nextCounter_('ATT-' + year), 6), EmployeeID: e.EmployeeID,
      EmployeeName: e.FullName, Date: date, CheckIn: time, CheckOut: '', WorkingHours: '', Status: 'CHECKED_IN',
      Late: late ? 'YES' : 'NO', Source: p.retryOf ? 'SCAN_RETRY' : 'SCAN', RecordedBy: user.username, CheckOutBy: '',
      Note: p.retryOf ? ('Retried after network error; first attempt ' + String(p.retryOf).substring(0, 40)) : '',
      CreatedAt: nowStamp_(), UpdatedAt: nowStamp_()
    };
    insert_('ATTENDANCE', rec);
    var v = operatorView_(e, false);
    v.message = 'Checked in at ' + time + (late ? ' (late)' : '');
    return v;
  });
}

function apiCheckOut_(p, user) {
  return withLock_(function () {
    var e = resolveCode_(p.code || p.employeeId);
    var date = today_();
    var gate = attendanceGate_(e, date);
    if (gate) throw err_('NOT_ALLOWED', gate);
    var rec = todayRecord_(e.EmployeeID, date);
    if (!rec || !rec.CheckIn) throw err_('NOT_CHECKED_IN', e.FullName + ' has not checked in today.');
    if (rec.CheckOut) throw err_('DUPLICATE', e.FullName + ' already checked out today at ' + rec.CheckOut + '.');
    var R = rules_();
    var time = nowTime_();
    var mins = timeToMin_(time) - timeToMin_(rec.CheckIn);
    if (mins < R.minGap) throw err_('TOO_SOON', 'Checked in only ' + Math.max(0, Math.round(mins)) + ' min ago. Duplicate scan ignored.');
    var hours = Math.round(mins / 60 * 100) / 100;
    var status = dayStatus_(hours, rec.Late === 'YES', R);
    update_('ATTENDANCE', rec, { CheckOut: time, WorkingHours: String(hours), Status: status, CheckOutBy: user.username,
      Note: rec.Note + (p.retryOf ? ' | check-out retried after network error' : ''), UpdatedAt: nowStamp_() });
    var v = operatorView_(e, false);
    v.message = 'Checked out at ' + time + ' — ' + hours + ' h (' + status.replace('_', ' ') + ')';
    return v;
  });
}

function apiToday_(p) {
  var date = p.date ? reqDate_(p, 'date', 'Date') : today_();
  var R = rules_();
  var hol = holidayMap_();
  var working = R.workingDays.indexOf(weekday_(date)) >= 0 && !hol[date];
  var recs = readAll_('ATTENDANCE').filter(function (a) { return a.Date === date && a.Status !== 'VOID'; });
  var active = readAll_('EMPLOYEES').filter(function (e) {
    return e.Status === 'ACTIVE' && !attendanceGate_(e, date);
  });
  var leaveIds = {};
  readAll_('LEAVES').forEach(function (l) { if (l.Date === date && l.Status === 'APPROVED') leaveIds[l.EmployeeID] = 1; });
  var present = {};
  recs.forEach(function (r) { present[r.EmployeeID] = 1; });
  var absent = working ? active.filter(function (e) { return !present[e.EmployeeID] && !leaveIds[e.EmployeeID]; }) : [];
  return {
    date: date, isWorkingDay: working, holiday: hol[date] || '',
    summary: {
      expected: working ? active.length : 0,
      present: recs.length,
      inside: recs.filter(function (r) { return r.Status === 'CHECKED_IN'; }).length,
      checkedOut: recs.filter(function (r) { return !!r.CheckOut; }).length,
      late: recs.filter(function (r) { return r.Late === 'YES'; }).length,
      onLeave: Object.keys(leaveIds).length,
      absent: absent.length
    },
    records: recs.map(function (r) {
      return { attendanceId: r.AttendanceID, employeeId: r.EmployeeID, name: r.EmployeeName, checkIn: r.CheckIn,
               checkOut: r.CheckOut, hours: r.WorkingHours, status: r.Status, late: r.Late };
    }).reverse(),
    absentees: absent.map(function (e) { return { employeeId: e.EmployeeID, name: e.FullName, designation: e.Designation }; })
  };
}

function apiAttendanceList_(p) {
  var from = p.from ? reqDate_(p, 'from', 'From') : '';
  var to = p.to ? reqDate_(p, 'to', 'To') : '';
  var emps = {};
  readAll_('EMPLOYEES').forEach(function (e) { emps[e.EmployeeID] = e; });
  var q = String(p.q || '').toLowerCase();
  var rows = readAll_('ATTENDANCE').filter(function (a) {
    if (from && a.Date < from) return false;
    if (to && a.Date > to) return false;
    if (p.employeeId && a.EmployeeID !== String(p.employeeId).toUpperCase()) return false;
    if (p.status && a.Status !== p.status) return false;
    var e = emps[a.EmployeeID] || {};
    if (p.department && e.Department !== p.department) return false;
    if (p.project && e.Project !== p.project) return false;
    if (q && (a.EmployeeID + ' ' + a.EmployeeName).toLowerCase().indexOf(q) < 0) return false;
    return true;
  }).map(function (a) {
    var o = clean_(a);
    var e = emps[a.EmployeeID] || {};
    o.Department = e.Department || '';
    o.Project = e.Project || '';
    return o;
  });
  rows.sort(function (a, b) { return (b.Date + b.CheckIn).localeCompare(a.Date + a.CheckIn); });
  return { rows: rows.slice(0, 3000), total: rows.length };
}

function apiAttendanceAdjust_(p, user) {
  var status = String(p.status || '').toUpperCase();
  var allowed = ['PRESENT', 'LATE', 'HALF_DAY', 'SHORT', 'ABSENT', 'CHECKED_IN', 'VOID', 'AUTO'];
  if (allowed.indexOf(status) < 0) throw err_('VALIDATION', 'Invalid status.');
  var reason = reqStr_(p, 'reason', 'Reason', 300);
  var tre = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
  var checkIn = String(p.checkIn || '').trim();
  var checkOut = String(p.checkOut || '').trim();
  if (checkIn && !tre.test(checkIn)) throw err_('VALIDATION', 'Check-in must be HH:MM.');
  if (checkOut && !tre.test(checkOut)) throw err_('VALIDATION', 'Check-out must be HH:MM.');
  if (checkIn.length === 5) checkIn += ':00';
  if (checkOut.length === 5) checkOut += ':00';
  if (checkIn && checkOut && checkOut <= checkIn) throw err_('VALIDATION', 'Check-out must be after check-in.');
  return withLock_(function () {
    var R = rules_();
    var rec = p.attendanceId ? findOne_('ATTENDANCE', 'AttendanceID', String(p.attendanceId)) : null;
    var e;
    if (rec) e = getEmp_(rec.EmployeeID);
    else {
      e = getEmp_(p.employeeId);
      var date = reqDate_(p, 'date', 'Date');
      if (date > today_()) throw err_('VALIDATION', 'Cannot record attendance for a future date.');
      rec = todayRecord_(e.EmployeeID, date);
      if (!rec) {
        var year = date.substring(0, 4);
        rec = {
          AttendanceID: 'ATT-' + year + '-' + pad_(nextCounter_('ATT-' + year), 6), EmployeeID: e.EmployeeID,
          EmployeeName: e.FullName, Date: date, CheckIn: '', CheckOut: '', WorkingHours: '', Status: 'ABSENT',
          Late: 'NO', Source: 'ADMIN_ADJUSTMENT', RecordedBy: user.username, CheckOutBy: '', Note: '',
          CreatedAt: nowStamp_(), UpdatedAt: nowStamp_()
        };
        insert_('ATTENDANCE', rec);
        rec = findOne_('ATTENDANCE', 'AttendanceID', rec.AttendanceID);
      }
    }
    var before = { Status: rec.Status, CheckIn: rec.CheckIn, CheckOut: rec.CheckOut, WorkingHours: rec.WorkingHours };
    var patch = { CheckIn: checkIn || rec.CheckIn, CheckOut: checkOut || rec.CheckOut };
    if (status === 'VOID') { patch.CheckIn = rec.CheckIn; patch.CheckOut = rec.CheckOut; }
    var hours = '';
    if (patch.CheckIn && patch.CheckOut) hours = String(Math.round((timeToMin_(patch.CheckOut) - timeToMin_(patch.CheckIn)) / 60 * 100) / 100);
    var late = patch.CheckIn ? (timeToMin_(patch.CheckIn) > R.officeStart + R.grace) : false;
    patch.WorkingHours = hours;
    patch.Late = late ? 'YES' : 'NO';
    if (status === 'AUTO') {
      if (!patch.CheckIn) throw err_('VALIDATION', 'Automatic status needs a check-in time.');
      patch.Status = patch.CheckOut ? dayStatus_(parseFloat(hours), late, R) : 'CHECKED_IN';
    } else patch.Status = status;
    patch.Source = 'ADMIN_ADJUSTMENT';
    patch.Note = (rec.Note ? rec.Note + ' | ' : '') + 'Adjusted by ' + user.username + ': ' + reason;
    patch.UpdatedAt = nowStamp_();
    update_('ATTENDANCE', rec, patch);
    addLog_(user.username, 'ATTENDANCE_ADJUST', rec.EmployeeID, before,
      { Status: rec.Status, CheckIn: rec.CheckIn, CheckOut: rec.CheckOut, WorkingHours: rec.WorkingHours, Date: rec.Date }, reason);
    return clean_(rec);
  });
}

/* ---------- leave & holidays ---------- */

function apiListLeaves_(p) {
  var rows = readAll_('LEAVES').filter(function (l) {
    return (!p.employeeId || l.EmployeeID === String(p.employeeId).toUpperCase()) && (!p.status || l.Status === p.status);
  }).map(function (l) { return clean_(l); });
  rows.reverse();
  return { rows: rows };
}

function apiAddLeave_(p, user) {
  var from = reqDate_(p, 'from', 'From date');
  var to = p.to ? reqDate_(p, 'to', 'To date') : from;
  if (to < from) throw err_('VALIDATION', 'To date must be after from date.');
  if (daysBetween_(from, to) > 120) throw err_('VALIDATION', 'Leave range is too long.');
  var type = String(p.type || 'LEAVE').toUpperCase();
  if (['LEAVE', 'MEDICAL', 'ON_DUTY', 'OTHER'].indexOf(type) < 0) throw err_('VALIDATION', 'Invalid leave type.');
  var note = reqStr_(p, 'note', 'Reason', 300);
  return withLock_(function () {
    var e = getEmp_(p.employeeId);
    var existing = {};
    readAll_('LEAVES').forEach(function (l) { if (l.EmployeeID === e.EmployeeID && l.Status === 'APPROVED') existing[l.Date] = 1; });
    var added = [];
    for (var d = from; d <= to; d = addDays_(d, 1)) {
      if (existing[d]) continue;
      var id = 'LV-' + d.substring(0, 4) + '-' + pad_(nextCounter_('LV'), 5);
      insert_('LEAVES', { LeaveID: id, EmployeeID: e.EmployeeID, Date: d, Type: type, Status: 'APPROVED', Note: note,
        ApprovedBy: user.username, CreatedAt: nowStamp_() });
      added.push(d);
    }
    addLog_(user.username, 'ADD_LEAVE', e.EmployeeID, '', from + ' to ' + to + ' (' + type + ')', note);
    return { added: added };
  });
}

function apiCancelLeave_(p, user) {
  return withLock_(function () {
    var l = findOne_('LEAVES', 'LeaveID', String(p.leaveId || ''));
    if (!l) throw err_('NOT_FOUND', 'Leave entry not found.');
    update_('LEAVES', l, { Status: 'CANCELLED' });
    addLog_(user.username, 'CANCEL_LEAVE', l.EmployeeID, l.Date + ' APPROVED', 'CANCELLED', optStr_(p, 'reason', 300));
    return { done: true };
  });
}

function apiListHolidays_() {
  var rows = readAll_('HOLIDAYS').map(function (h) { return { date: h.Date, name: h.Name }; });
  rows.sort(function (a, b) { return a.date.localeCompare(b.date); });
  return { rows: rows };
}

function apiAddHoliday_(p, user) {
  var date = reqDate_(p, 'date', 'Date');
  var name = reqStr_(p, 'name', 'Holiday name', 80);
  return withLock_(function () {
    if (findOne_('HOLIDAYS', 'Date', date)) throw err_('DUPLICATE', 'A holiday already exists on ' + date + '.');
    insert_('HOLIDAYS', { Date: date, Name: name, CreatedAt: nowStamp_() });
    addLog_(user.username, 'ADD_HOLIDAY', '', '', date + ' ' + name, '');
    return { done: true };
  });
}

function apiRemoveHoliday_(p, user) {
  var date = reqDate_(p, 'date', 'Date');
  return withLock_(function () {
    var h = findOne_('HOLIDAYS', 'Date', date);
    if (!h) throw err_('NOT_FOUND', 'Holiday not found.');
    sheet_('HOLIDAYS').deleteRow(h._row);
    _tables = {};
    addLog_(user.username, 'REMOVE_HOLIDAY', '', date + ' ' + h.Name, '', '');
    return { done: true };
  });
}

/* ============================================================================
 *  SETTINGS & TEMPLATES
 * ========================================================================== */

var SETTING_RULES = {
  orgName: /^.{2,120}$/, orgShort: /^.{1,20}$/, orgWebsite: /^.{0,120}$/,
  timezone: /^[A-Za-z_]+\/[A-Za-z_\/]+$|^UTC$/,
  workingDays: /^[0-6](,[0-6])*$/, officeStartTime: /^([01]\d|2[0-3]):[0-5]\d$/,
  lateGraceMinutes: /^\d{1,3}$/, lateCountsAs: /^(PRESENT|HALF_DAY)$/,
  fullDayHours: /^\d{1,2}(\.\d{1,2})?$/, halfDayHours: /^\d{1,2}(\.\d{1,2})?$/,
  shortDayCountsAs: /^(ABSENT|HALF_DAY)$/, missingCheckoutCountsAs: /^(PRESENT|HALF_DAY|ABSENT)$/,
  leavePolicy: /^(EXCLUDE|PRESENT|ABSENT)$/, minAttendancePct: /^\d{1,3}(\.\d{1,2})?$/,
  minScanGapMinutes: /^\d{1,3}$/, allowAttendanceOutsidePeriod: /^(YES|NO)$/,
  signatoryName: /^.{2,80}$/, signatoryTitle: /^.{2,80}$/, defaultReportingTo: /^.{0,160}$/,
  reportingInfo: /^[\s\S]{0,500}$/, idPrefix: /^[A-Z0-9]{2,10}$/, offerPrefix: /^[A-Z0-9\/\-]{2,20}$/,
  certPrefix: /^[A-Z0-9\/\-]{2,20}$/
};

function apiGetSettings_() {
  var s = {};
  Object.keys(DEFAULT_SETTINGS).forEach(function (k) { s[k] = getSetting_(k); });
  return { settings: s, engagementTypes: Object.keys(ENGAGEMENT_TYPES), certificateCategories: CERT_CATEGORIES,
           statuses: STATUSES, version: APP_VERSION };
}

function apiSaveSettings_(p, user) {
  var incoming = p.settings || {};
  return withLock_(function () {
    var changed = {};
    var prev = {};
    Object.keys(incoming).forEach(function (k) {
      if (!SETTING_RULES.hasOwnProperty(k)) return;
      var v = String(incoming[k]).trim();
      if (!SETTING_RULES[k].test(v)) throw err_('VALIDATION', 'Invalid value for ' + k + '.');
      if (v !== String(getSetting_(k))) { prev[k] = getSetting_(k); changed[k] = v; setSetting_(k, v); }
    });
    if (parseFloat(getSetting_('halfDayHours')) > parseFloat(getSetting_('fullDayHours'))) {
      throw err_('VALIDATION', 'Half-day hours cannot exceed full-day hours.');
    }
    if (Object.keys(changed).length) addLog_(user.username, 'UPDATE_SETTINGS', '', prev, changed, '');
    return apiGetSettings_();
  });
}

function apiGetTemplates_() {
  var out = {};
  readAll_('TEMPLATES').forEach(function (t) {
    try { out[t.TemplateKey] = { config: JSON.parse(t.ConfigJSON), updatedAt: t.UpdatedAt, updatedBy: t.UpdatedBy }; } catch (e) { /* skip */ }
  });
  return { templates: out };
}

function apiSaveTemplate_(p, user) {
  var key = String(p.key || '');
  if (['idcard', 'offer', 'certificate'].indexOf(key) < 0) throw err_('VALIDATION', 'Unknown template.');
  var json = JSON.stringify(p.config || {});
  if (json.length > 45000) throw err_('VALIDATION', 'Template configuration is too large.');
  if (!p.config || !p.config.fields || !p.config.fields.length) throw err_('VALIDATION', 'Template has no fields.');
  return withLock_(function () {
    var row = findOne_('TEMPLATES', 'TemplateKey', key);
    if (row) update_('TEMPLATES', row, { ConfigJSON: json, UpdatedAt: nowStamp_(), UpdatedBy: user.username });
    else insert_('TEMPLATES', { TemplateKey: key, ConfigJSON: json, UpdatedAt: nowStamp_(), UpdatedBy: user.username });
    addLog_(user.username, 'SAVE_TEMPLATE', '', '', key, '');
    return { saved: true };
  });
}

function apiResetTemplate_(p, user) {
  var key = String(p.key || '');
  return withLock_(function () {
    var row = findOne_('TEMPLATES', 'TemplateKey', key);
    if (row) { sheet_('TEMPLATES').deleteRow(row._row); _tables = {}; }
    addLog_(user.username, 'RESET_TEMPLATE', '', '', key, '');
    return { reset: true };
  });
}

/* ============================================================================
 *  DOCUMENTS: ID CARDS, OFFER LETTERS, CERTIFICATES
 * ========================================================================== */

function fmtDate_(ymd) {
  if (!ymd) return '';
  var m = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var p = ymd.substring(0, 10).split('-');
  return p[2] + ' ' + m[+p[1] - 1] + ' ' + p[0];
}

function durationText_(from, to) {
  if (!from || !to) return '';
  var days = daysBetween_(from, to) + 1;
  var a = from.split('-').map(Number), b = addDays_(to, 1).split('-').map(Number);
  var months = (b[0] - a[0]) * 12 + (b[1] - a[1]);
  var rem = b[2] - a[2];
  if (rem < 0) { months--; var anchor = addMonths_(from, months); rem = daysBetween_(anchor, addDays_(to, 1)); }
  var parts = [];
  if (months > 0) parts.push(months + (months === 1 ? ' month' : ' months'));
  if (rem > 0) parts.push(rem + (rem === 1 ? ' day' : ' days'));
  if (!parts.length) parts.push(days + ' days');
  return parts.join(' ') + (months > 0 ? ' (' + days + ' days)' : '');
}

function addMonths_(ymd, n) {
  var p = ymd.split('-').map(Number);
  var y = p[0], m = p[1] - 1 + n;
  y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
  var dim = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return y + '-' + pad_(m + 1, 2) + '-' + pad_(Math.min(p[2], dim), 2);
}

/** Field values used by every document template. */
function docData_(e) {
  var start = e.OfficialStartDate || e.StartDate;
  var end = e.OfficialEndDate || e.EndDate;
  return {
    employeeId: e.EmployeeID, firstName: e.FirstName, lastName: e.LastName, fullName: e.FullName,
    phone: e.Phone, email: e.Email, college: e.College, department: e.Department, designation: e.Designation,
    project: e.Project, engagementType: e.EngagementType, address: e.Address, status: e.Status,
    startDate: fmtDate_(start), endDate: fmtDate_(end), startDateISO: start, endDateISO: end,
    duration: durationText_(start, end), reportingTo: e.ReportingTo || getSetting_('defaultReportingTo'),
    reportingInfo: getSetting_('reportingInfo'), signatoryName: getSetting_('signatoryName'),
    signatoryTitle: getSetting_('signatoryTitle'), orgName: getSetting_('orgName'), orgWebsite: getSetting_('orgWebsite'),
    minAttendance: getSetting_('minAttendancePct'), attendancePct: e.FinalAttendancePct || '',
    qr: 'AWLRI1:' + e.QRToken, today: fmtDate_(today_())
  };
}

function apiDocumentData_(p) {
  var e = getEmp_(p.employeeId);
  var d = docData_(e);
  d.photo = p.withPhoto === false ? '' : photoDataUrl_(e.PhotoFileID);
  var year = today_().substring(0, 4);
  d.nextOfferNumber = getSetting_('offerPrefix') + '/' + year + '/' + pad_(peekCounter_('OL-' + year), 4);
  d.nextCertificateNumber = getSetting_('certPrefix') + '/' + year + '/' + pad_(peekCounter_('CERT-' + year), 4);
  return d;
}

function apiSaveIdCard_(p, user) {
  var e = getEmp_(p.employeeId);
  if (['PENDING', 'TERMINATED'].indexOf(e.Status) >= 0) throw err_('INVALID_STATE', 'ID cards are issued only to approved records.');
  var stamp = Utilities.formatDate(new Date(), tz_(), 'yyyyMMdd-HHmmss');
  var png = saveFile_('ID_CARDS', e.EmployeeID + '_IDCARD_' + stamp + '.png', p.png, ['image/png', 'image/jpeg']);
  var pdf = p.pdf ? saveFile_('ID_CARDS', e.EmployeeID + '_IDCARD_' + stamp + '.pdf', p.pdf, ['application/pdf']) : { id: '', url: '' };
  return withLock_(function () {
    var version = readAll_('ID_CARDS').filter(function (c) { return c.EmployeeID === e.EmployeeID; }).length + 1;
    var row = { CardID: 'IDC-' + stamp + '-' + randomHex_(2).toUpperCase(), EmployeeID: e.EmployeeID, GenerationDate: nowStamp_(),
      ImageURL: png.url, ImageFileID: png.id, PDFURL: pdf.url, PDFFileID: pdf.id, Version: String(version), GeneratedBy: user.username };
    insert_('ID_CARDS', row);
    addLog_(user.username, 'GENERATE_ID_CARD', e.EmployeeID, '', 'v' + version, '');
    return clean_(row);
  });
}

function apiPrepareOfferLetter_(p, user) {
  return withLock_(function () {
    var e = getEmp_(p.employeeId);
    if (['PENDING', 'TERMINATED'].indexOf(e.Status) >= 0) throw err_('INVALID_STATE', 'Offer letters are issued only to approved records.');
    var letters = readAll_('OFFER_LETTERS').filter(function (l) { return l.EmployeeID === e.EmployeeID; });
    var current = letters.filter(function (l) { return l.Status !== 'SUPERSEDED' && l.Status !== 'DRAFT'; }).pop();
    var draft = letters.filter(function (l) { return l.Status === 'DRAFT'; }).pop();
    var number, version;
    if (draft) { number = draft.LetterNumber; version = parseInt(draft.Version, 10); }
    else if (current && !p.newNumber) { number = current.LetterNumber; version = parseInt(current.Version, 10) + 1; }
    else {
      var year = today_().substring(0, 4);
      number = getSetting_('offerPrefix') + '/' + year + '/' + pad_(nextCounter_('OL-' + year), 4);
      version = 1;
    }
    var issue = today_();
    var row = draft;
    if (!row) {
      row = { LetterID: 'OL-' + Utilities.formatDate(new Date(), tz_(), 'yyyyMMddHHmmss') + '-' + randomHex_(2).toUpperCase(),
        EmployeeID: e.EmployeeID, LetterNumber: number, IssueDate: issue, PDFURL: '', FileID: '', Status: 'DRAFT',
        Version: String(version), GeneratedBy: user.username, GeneratedAt: nowStamp_(), ApprovedBy: '', ApprovedAt: '' };
      insert_('OFFER_LETTERS', row);
    }
    var d = docData_(e);
    d.letterId = row.LetterID; d.letterNumber = number; d.issueDate = fmtDate_(issue); d.version = version;
    return d;
  });
}

function apiSaveOfferLetter_(p, user) {
  var l = findOne_('OFFER_LETTERS', 'LetterID', String(p.letterId || ''));
  if (!l || l.Status !== 'DRAFT') throw err_('NOT_FOUND', 'Prepared offer letter not found. Click Generate again.');
  var f = saveFile_('OFFER_LETTERS', l.EmployeeID + '_OFFER_' + l.LetterNumber.replace(/\//g, '-') + '_v' + l.Version + '.pdf', p.pdf, ['application/pdf']);
  return withLock_(function () {
    var row = findOne_('OFFER_LETTERS', 'LetterID', l.LetterID);
    readAll_('OFFER_LETTERS').forEach(function (o) {
      if (o.EmployeeID === row.EmployeeID && o.LetterID !== row.LetterID && (o.Status === 'GENERATED' || o.Status === 'APPROVED')) {
        update_('OFFER_LETTERS', o, { Status: 'SUPERSEDED' });
      }
    });
    update_('OFFER_LETTERS', row, { PDFURL: f.url, FileID: f.id, Status: 'GENERATED', GeneratedBy: user.username, GeneratedAt: nowStamp_() });
    addLog_(user.username, 'GENERATE_OFFER_LETTER', row.EmployeeID, '', row.LetterNumber + ' v' + row.Version, '');
    return clean_(row);
  });
}

function apiApproveOfferLetter_(p, user) {
  return withLock_(function () {
    var l = findOne_('OFFER_LETTERS', 'LetterID', String(p.letterId || ''));
    if (!l) throw err_('NOT_FOUND', 'Offer letter not found.');
    if (l.Status !== 'GENERATED') throw err_('INVALID_STATE', 'Only generated letters can be approved (current: ' + l.Status + ').');
    update_('OFFER_LETTERS', l, { Status: 'APPROVED', ApprovedBy: user.username, ApprovedAt: nowStamp_() });
    addLog_(user.username, 'APPROVE_OFFER_LETTER', l.EmployeeID, 'GENERATED', 'APPROVED', l.LetterNumber);
    return clean_(l);
  });
}

function certificateEligibility_(e, category) {
  var reasons = [];
  if (e.Status !== 'COMPLETED') reasons.push('The programme must be ENDED first (current status: ' + e.Status + ').');
  var pct = parseFloat(e.FinalAttendancePct);
  var min = parseFloat(getSetting_('minAttendancePct')) || 0;
  if (e.Status === 'COMPLETED') {
    if (isNaN(pct)) reasons.push('Final attendance has not been calculated.');
    else if (category !== 'PARTICIPATION' && pct < min) reasons.push('Final attendance ' + pct + '% is below the required ' + min + '%. A Participation certificate can still be issued.');
  }
  return { eligible: reasons.length === 0, reasons: reasons, finalAttendancePct: e.FinalAttendancePct, minimum: min, status: e.Status };
}

function apiCertificateEligibility_(p) {
  var e = getEmp_(p.employeeId);
  return certificateEligibility_(e, String(p.category || 'INTERNSHIP'));
}

function apiPrepareCertificate_(p, user) {
  var category = String(p.category || '').toUpperCase();
  if (!CERT_CATEGORIES.hasOwnProperty(category)) throw err_('VALIDATION', 'Choose a certificate category.');
  return withLock_(function () {
    var e = getEmp_(p.employeeId);
    var el = certificateEligibility_(e, category);
    if (!el.eligible) throw err_('NOT_ELIGIBLE', el.reasons.join(' '));
    var certs = readAll_('CERTIFICATES').filter(function (c) { return c.EmployeeID === e.EmployeeID && c.Category === category; });
    var draft = certs.filter(function (c) { return c.Status === 'DRAFT'; }).pop();
    var issued = certs.filter(function (c) { return c.Status === 'ISSUED'; }).pop();
    var row = draft;
    if (!row) {
      var number, version;
      if (issued) { number = issued.CertificateNumber; version = parseInt(issued.Version, 10) + 1; }
      else {
        var year = today_().substring(0, 4);
        number = getSetting_('certPrefix') + '/' + year + '/' + pad_(nextCounter_('CERT-' + year), 4);
        version = 1;
      }
      row = { CertificateID: 'CRT-' + Utilities.formatDate(new Date(), tz_(), 'yyyyMMddHHmmss') + '-' + randomHex_(2).toUpperCase(),
        EmployeeID: e.EmployeeID, CertificateNumber: number, Category: category, AttendancePct: e.FinalAttendancePct,
        IssueDate: today_(), PDFURL: '', FileID: '', ProgrammeName: e.Project, StartDate: e.OfficialStartDate,
        EndDate: e.OfficialEndDate, Status: 'DRAFT', Version: String(version), GeneratedBy: user.username, GeneratedAt: nowStamp_() };
      insert_('CERTIFICATES', row);
    }
    var d = docData_(e);
    d.certificateId = row.CertificateID; d.certificateNumber = row.CertificateNumber; d.category = category;
    d.categoryTitle = CERT_CATEGORIES[category]; d.issueDate = fmtDate_(row.IssueDate); d.attendancePct = e.FinalAttendancePct;
    return d;
  });
}

function apiSaveCertificate_(p, user) {
  var c = findOne_('CERTIFICATES', 'CertificateID', String(p.certificateId || ''));
  if (!c || c.Status !== 'DRAFT') throw err_('NOT_FOUND', 'Prepared certificate not found. Click Generate again.');
  var f = saveFile_('CERTIFICATES', c.EmployeeID + '_CERT_' + c.Category + '_' + c.CertificateNumber.replace(/\//g, '-') + '_v' + c.Version + '.pdf', p.pdf, ['application/pdf']);
  return withLock_(function () {
    var row = findOne_('CERTIFICATES', 'CertificateID', c.CertificateID);
    readAll_('CERTIFICATES').forEach(function (o) {
      if (o.EmployeeID === row.EmployeeID && o.Category === row.Category && o.CertificateID !== row.CertificateID && o.Status === 'ISSUED') {
        update_('CERTIFICATES', o, { Status: 'SUPERSEDED' });
      }
    });
    update_('CERTIFICATES', row, { PDFURL: f.url, FileID: f.id, Status: 'ISSUED', GeneratedBy: user.username, GeneratedAt: nowStamp_() });
    addLog_(user.username, 'GENERATE_CERTIFICATE', row.EmployeeID, '', row.CertificateNumber + ' ' + row.Category + ' v' + row.Version, '');
    return clean_(row);
  });
}

function apiListDocuments_(p) {
  var type = String(p.type || '');
  var map = { idcards: 'ID_CARDS', offers: 'OFFER_LETTERS', certificates: 'CERTIFICATES' };
  if (!map[type]) throw err_('VALIDATION', 'Unknown document type.');
  var names = {};
  readAll_('EMPLOYEES').forEach(function (e) { names[e.EmployeeID] = e.FullName; });
  var rows = readAll_(map[type]).filter(function (r) { return r.Status !== 'DRAFT'; }).map(function (r) {
    var o = clean_(r); o.EmployeeName = names[r.EmployeeID] || ''; return o;
  });
  rows.reverse();
  return { rows: rows };
}

function knownFileOwner_(fileId) {
  var hit = null;
  [['ID_CARDS', ['ImageFileID', 'PDFFileID']], ['OFFER_LETTERS', ['FileID']], ['CERTIFICATES', ['FileID']],
   ['EMPLOYEES', ['PhotoFileID']], ['REGISTRATIONS', ['PhotoFileID']]].forEach(function (t) {
    if (hit) return;
    readAll_(t[0]).forEach(function (r) {
      if (!hit && t[1].some(function (c) { return r[c] === fileId; })) hit = { table: t[0], row: r };
    });
  });
  return hit;
}

function apiGetFile_(p) {
  var fileId = String(p.fileId || '');
  var reportsOk = false;
  if (!knownFileOwner_(fileId)) {
    // allow files inside the REPORTS / ATTENDANCE_RECORDS folders only
    try {
      var parents = DriveApp.getFileById(fileId).getParents();
      while (parents.hasNext()) {
        var pid = parents.next().getId();
        var props = PropertiesService.getScriptProperties();
        if (pid === props.getProperty('FOLDER_REPORTS') || pid === props.getProperty('FOLDER_ATTENDANCE_RECORDS')) reportsOk = true;
      }
    } catch (e) { /* not found */ }
    if (!reportsOk) throw err_('FORBIDDEN', 'File is not part of the AWLRI records.');
  }
  return fileDataUrl_(fileId);
}

/* ============================================================================
 *  EMPLOYEE SELF-SERVICE
 * ========================================================================== */

function apiMyProfile_(p, user) {
  if (!user.employeeId) {
    var r = user.registrationId ? findOne_('REGISTRATIONS', 'RegistrationID', user.registrationId) : null;
    return { pending: true, registration: r ? { registrationId: r.RegistrationID, status: r.Status, submittedAt: r.SubmittedAt,
      fullName: r.FullName, project: r.Project, reviewNote: r.Status === 'REJECTED' ? r.ReviewNote : '' } : null };
  }
  var e = getEmp_(user.employeeId);
  var id = e.EmployeeID;
  var mine = function (t) { return readAll_(t).filter(function (r) { return r.EmployeeID === id; }); };
  var card = mine('ID_CARDS').pop();
  var letter = mine('OFFER_LETTERS').filter(function (l) { return l.Status === 'APPROVED'; }).pop();
  var certs = mine('CERTIFICATES').filter(function (c) { return c.Status === 'ISSUED'; });
  var att = mine('ATTENDANCE').filter(function (a) { return a.Status !== 'VOID'; }).map(function (a) {
    return { date: a.Date, checkIn: a.CheckIn, checkOut: a.CheckOut, hours: a.WorkingHours, status: a.Status, late: a.Late };
  }).reverse();
  return {
    pending: false,
    employee: {
      employeeId: id, firstName: e.FirstName, lastName: e.LastName, fullName: e.FullName, email: e.Email, phone: e.Phone,
      college: e.College, department: e.Department, designation: e.Designation, project: e.Project,
      engagementType: e.EngagementType, startDate: e.OfficialStartDate || e.StartDate, endDate: e.OfficialEndDate || e.EndDate,
      status: e.Status, reportingTo: e.ReportingTo, finalAttendancePct: e.FinalAttendancePct
    },
    photo: photoDataUrl_(e.PhotoFileID),
    summary: e.FinalSummaryJSON ? JSON.parse(e.FinalSummaryJSON) : attendanceSummary_(e),
    attendance: att.slice(0, 400),
    idCard: card ? { generatedAt: card.GenerationDate, imageFileId: card.ImageFileID, pdfFileId: card.PDFFileID } : null,
    offerLetter: letter ? { letterNumber: letter.LetterNumber, issueDate: letter.IssueDate, fileId: letter.FileID } : null,
    certificates: certs.map(function (c) { return { number: c.CertificateNumber, category: CERT_CATEGORIES[c.Category], issueDate: c.IssueDate, fileId: c.FileID }; })
  };
}

function apiMyFile_(p, user) {
  if (!user.employeeId) throw err_('FORBIDDEN', 'Not available yet.');
  var fileId = String(p.fileId || '');
  var o = knownFileOwner_(fileId);
  if (!o || o.row.EmployeeID !== user.employeeId) throw err_('FORBIDDEN', 'You can only download your own documents.');
  if (o.table === 'OFFER_LETTERS' && o.row.Status !== 'APPROVED') throw err_('FORBIDDEN', 'This letter is not approved yet.');
  if (o.table === 'CERTIFICATES' && o.row.Status !== 'ISSUED') throw err_('FORBIDDEN', 'This certificate is not issued.');
  return fileDataUrl_(fileId);
}

/* ============================================================================
 *  DASHBOARD & REPORTS
 * ========================================================================== */

function apiDashboard_() {
  var emps = readAll_('EMPLOYEES');
  var isEmp = function (e) { return e.EngagementType.indexOf('Employment') >= 0; };
  var t = apiToday_({});
  var soon = addDays_(today_(), 14);
  return {
    stats: {
      totalRegistered: emps.length,
      activeInterns: emps.filter(function (e) { return e.Status === 'ACTIVE' && !isEmp(e); }).length,
      activeEmployees: emps.filter(function (e) { return e.Status === 'ACTIVE' && isEmp(e); }).length,
      completedInternships: emps.filter(function (e) { return e.Status === 'COMPLETED' && !isEmp(e); }).length,
      completedTotal: emps.filter(function (e) { return e.Status === 'COMPLETED'; }).length,
      approvedNotStarted: emps.filter(function (e) { return e.Status === 'APPROVED'; }).length,
      onHold: emps.filter(function (e) { return e.Status === 'ON HOLD'; }).length,
      todayPresent: t.summary.present,
      todayAbsent: t.summary.absent,
      todayExpected: t.summary.expected,
      pendingRegistrations: readAll_('REGISTRATIONS').filter(function (r) { return r.Status === 'PENDING'; }).length,
      certificatesGenerated: readAll_('CERTIFICATES').filter(function (c) { return c.Status === 'ISSUED'; }).length,
      offerLettersGenerated: readAll_('OFFER_LETTERS').filter(function (c) { return c.Status === 'GENERATED' || c.Status === 'APPROVED'; }).length,
      idCardsGenerated: readAll_('ID_CARDS').length
    },
    today: t,
    endingSoon: emps.filter(function (e) { return e.Status === 'ACTIVE' && e.EndDate && e.EndDate <= soon; })
      .map(function (e) { return { employeeId: e.EmployeeID, name: e.FullName, endDate: e.EndDate, project: e.Project }; })
      .sort(function (a, b) { return a.endDate.localeCompare(b.endDate); }),
    recentLogs: readAll_('ADMIN_LOGS').slice(-12).reverse().map(function (l) { return clean_(l); })
  };
}

function apiReport_(p) {
  var from = p.from ? reqDate_(p, 'from', 'From') : '';
  var to = p.to ? reqDate_(p, 'to', 'To') : '';
  if (p.month) {
    if (!/^\d{4}-\d{2}$/.test(p.month)) throw err_('VALIDATION', 'Month must be YYYY-MM.');
    from = p.month + '-01';
    to = addDays_(addMonths_(from, 1), -1);
  } else if (p.year) {
    if (!/^\d{4}$/.test(String(p.year))) throw err_('VALIDATION', 'Year must be YYYY.');
    from = p.year + '-01-01'; to = p.year + '-12-31';
  }
  var q = String(p.q || '').toLowerCase();
  var rows = readAll_('EMPLOYEES').filter(function (e) {
    if (p.employeeId && e.EmployeeID !== String(p.employeeId).toUpperCase()) return false;
    if (p.department && e.Department !== p.department) return false;
    if (p.project && e.Project !== p.project) return false;
    if (p.status && e.Status !== p.status) return false;
    if (q && (e.EmployeeID + ' ' + e.FullName).toLowerCase().indexOf(q) < 0) return false;
    if (!e.OfficialStartDate) return false;
    if (from && (e.OfficialEndDate || '9999') < from) return false;
    if (to && e.OfficialStartDate > to) return false;
    return true;
  }).map(function (e) {
    var useFinal = !from && !to && e.FinalSummaryJSON;
    var s = useFinal ? JSON.parse(e.FinalSummaryJSON) : attendanceSummary_(e, { from: from || undefined, to: to || undefined });
    return {
      employeeId: e.EmployeeID, name: e.FullName, department: e.Department, project: e.Project, designation: e.Designation,
      engagementType: e.EngagementType, status: e.Status, periodFrom: s.from, periodTo: s.to,
      totalWorkingDays: s.totalWorkingDays, presentDays: s.presentDays, halfDays: s.halfDays, absentDays: s.absentDays,
      leaveDays: s.leaveDays, lateDays: s.lateDays, percentage: s.percentage, totalHours: s.totalHours,
      meetsMinimum: s.meetsMinimum, final: !!useFinal
    };
  });
  return { rows: rows, from: from, to: to, minimum: parseFloat(getSetting_('minAttendancePct')) || 0, generatedAt: nowStamp_() };
}

function apiSaveReport_(p, user) {
  var name = String(p.name || 'report').replace(/[^\w\-. ]/g, '_').substring(0, 100);
  var f = saveFile_('REPORTS', name, p.dataUrl, ['application/pdf', 'text/csv']);
  addLog_(user.username, 'SAVE_REPORT', '', '', name, '');
  return f;
}

function csvCell_(v) {
  var s = String(v === undefined || v === null ? '' : v);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function apiExportAttendance_(p, user) {
  var month = String(p.month || today_().substring(0, 7));
  if (!/^\d{4}-\d{2}$/.test(month)) throw err_('VALIDATION', 'Month must be YYYY-MM.');
  var header = TABLES.ATTENDANCE.headers;
  var lines = [header.join(',')];
  readAll_('ATTENDANCE').filter(function (a) { return a.Date.substring(0, 7) === month; }).forEach(function (a) {
    lines.push(header.map(function (h) { return csvCell_(a[h]); }).join(','));
  });
  var name = 'ATTENDANCE_' + month + '_exported_' + Utilities.formatDate(new Date(), tz_(), 'yyyyMMdd-HHmm') + '.csv';
  var file = folder_('ATTENDANCE_RECORDS').createFile(Utilities.newBlob('﻿' + lines.join('\r\n'), 'text/csv', name));
  addLog_(user.username, 'EXPORT_ATTENDANCE', '', '', name, (lines.length - 1) + ' rows');
  return { name: name, url: file.getUrl(), fileId: file.getId(), rows: lines.length - 1 };
}

function apiDriveInfo_() {
  var props = PropertiesService.getScriptProperties();
  var folders = [];
  var root = DriveApp.getFolderById(props.getProperty('FOLDER_ROOT'));
  folders.push({ name: CFG.ROOT_FOLDER, url: root.getUrl(), files: null });
  CFG.SUBFOLDERS.forEach(function (n) {
    var f = DriveApp.getFolderById(props.getProperty('FOLDER_' + n));
    var count = 0; var it = f.getFiles();
    while (it.hasNext() && count < 5000) { it.next(); count++; }
    folders.push({ name: CFG.ROOT_FOLDER + '/' + n, url: f.getUrl(), files: count });
  });
  var books = Object.keys(BOOKS).map(function (k) {
    var ss = book_(k);
    return { name: BOOKS[k], url: ss.getUrl(), sheets: ss.getSheets().map(function (s) { return s.getName() + ' (' + Math.max(0, s.getLastRow() - 1) + ' rows)'; }) };
  });
  return { folders: folders, spreadsheets: books };
}

/* ============================================================================
 *  USERS
 * ========================================================================== */

function apiListUsers_() {
  var rows = readAll_('USERS').map(function (u) { return clean_(u, ['PasswordHash', 'Salt']); });
  return { rows: rows };
}

function apiCreateUser_(p, user) {
  var role = String(p.role || '').toUpperCase();
  if (['ADMIN', 'OPERATOR'].indexOf(role) < 0) throw err_('VALIDATION', 'Role must be ADMIN or OPERATOR. Employee accounts are created by registration.');
  var username = reqStr_(p, 'username', 'Username', 60).toLowerCase();
  if (!/^[a-z0-9._@\-]{3,60}$/.test(username)) throw err_('VALIDATION', 'Username may contain letters, numbers, dot, dash, underscore, @.');
  var displayName = reqStr_(p, 'displayName', 'Display name', 80);
  return withLock_(function () {
    var temp = randomPassword_();
    var row = createUserRecord_({ username: username, displayName: displayName, role: role, password: temp, mustChange: true });
    addLog_(user.username, 'CREATE_USER', '', '', username + ' (' + role + ')', '');
    return { userId: row.UserID, username: username, temporaryPassword: temp };
  });
}

function apiResetUserPassword_(p, user) {
  return withLock_(function () {
    var u = findOne_('USERS', 'UserID', String(p.userId || ''));
    if (!u) throw err_('NOT_FOUND', 'User not found.');
    var temp = randomPassword_();
    var salt = randomHex_(16);
    update_('USERS', u, { PasswordHash: hashPassword_(temp, salt), Salt: salt, MustChangePassword: 'YES' });
    addLog_(user.username, 'RESET_PASSWORD', u.EmployeeID, '', u.Username, '');
    return { username: u.Username, temporaryPassword: temp };
  });
}

function apiSetUserStatus_(p, user) {
  var status = String(p.status || '').toUpperCase();
  if (['ACTIVE', 'DISABLED'].indexOf(status) < 0) throw err_('VALIDATION', 'Status must be ACTIVE or DISABLED.');
  return withLock_(function () {
    var u = findOne_('USERS', 'UserID', String(p.userId || ''));
    if (!u) throw err_('NOT_FOUND', 'User not found.');
    if (u.UserID === user.userId) throw err_('VALIDATION', 'You cannot change your own account status.');
    if (status === 'ACTIVE' && u.Role === 'EMPLOYEE' && !u.EmployeeID) throw err_('VALIDATION', 'This registration has not been approved yet.');
    var prev = u.Status;
    update_('USERS', u, { Status: status });
    addLog_(user.username, 'SET_USER_STATUS', u.EmployeeID, prev, status, u.Username);
    return { done: true };
  });
}

function apiLogs_(p) {
  var rows = readAll_('ADMIN_LOGS').filter(function (l) {
    return !p.employeeId || l.EmployeeID === String(p.employeeId).toUpperCase();
  }).map(function (l) { return clean_(l); });
  rows.reverse();
  return { rows: rows.slice(0, Math.min(parseInt(p.limit, 10) || 300, 2000)) };
}
