/*
 * AWLRI HR SYSTEM — FRONTEND CONFIGURATION
 * ----------------------------------------
 * After deploying the Google Apps Script backend, paste its Web App URL below.
 * It looks like: https://script.google.com/macros/s/AKfycb..../exec
 * This URL is not a password. Your data stays protected by the logins.
 */
window.AWLRI_CONFIG = {
  API_URL: 'https://script.google.com/macros/s/AKfycbz54-1rrTz2cNXIAkSGKda67tdlv4FnvFW7iTUGy6-TqCnNXQQVPES_1YMLfSgKd8EC/exec',

  // Links between the two websites (relative paths work when both are hosted together)
  PORTAL_URL: '../portal/',
  ATTENDANCE_URL: '../attendance/',

  // Link back to the main AWLRI website
  MAIN_SITE_URL: 'https://www.awlri.com'
};

// Local development: the dev server (node dev/server.js) runs the backend at /exec
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && window.AWLRI_CONFIG.API_URL.indexOf('PASTE_') === 0) {
  window.AWLRI_CONFIG.API_URL = '/exec';
}
