/* AWLRI HR — shared client core: API, session, UI helpers. Used by both websites. */
(function () {
  'use strict';
  const CONF = window.AWLRI_CONFIG || {};
  const TOKEN_KEY = 'awlri.session';

  // ---------------- storage (session token only; never used as a database) ----------------
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }
  };

  const session = {
    get() { return store.get(TOKEN_KEY); },
    set(s) { store.set(TOKEN_KEY, s); },
    clear() { store.del(TOKEN_KEY); },
    token() { const s = store.get(TOKEN_KEY); return s ? s.token : null; },
    user() { const s = store.get(TOKEN_KEY); return s ? s.user : null; }
  };

  // ---------------- API ----------------
  class ApiError extends Error {
    constructor(code, message) { super(message); this.code = code; }
  }

  async function api(action, payload, opts = {}) {
    if (!CONF.API_URL || CONF.API_URL.indexOf('PASTE_') === 0) {
      throw new ApiError('NOT_CONFIGURED', 'The backend URL is not configured yet. Edit shared/config.js (see the deployment guide).');
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new ApiError('OFFLINE', 'No internet connection. Nothing was saved.');
    }
    let res;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), opts.timeout || 60000);
    try {
      res = await fetch(CONF.API_URL, {
        method: 'POST',
        // text/plain avoids a CORS pre-flight, which Apps Script cannot answer
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action, payload: payload || {}, token: session.token() }),
        redirect: 'follow',
        signal: ctrl.signal
      });
    } catch (e) {
      throw new ApiError('NETWORK', e.name === 'AbortError'
        ? 'The server took too long to answer. Nothing was confirmed. Please check and try again.'
        : 'Could not reach the server. Check your internet connection. Nothing was saved.');
    } finally { clearTimeout(timer); }
    let data;
    try { data = await res.json(); } catch (e) {
      throw new ApiError('BAD_RESPONSE', 'Unexpected server response (HTTP ' + res.status + '). Check the backend deployment.');
    }
    if (!data.ok) {
      if (data.error === 'AUTH_REQUIRED' && !opts.noRedirect) {
        session.clear();
        if (window.AWLRI && AWLRI.onAuthLost) AWLRI.onAuthLost();
      }
      if (data.error === 'PASSWORD_CHANGE_REQUIRED' && window.AWLRI && AWLRI.onMustChange) AWLRI.onMustChange();
      throw new ApiError(data.error, data.message);
    }
    return data.data;
  }

  // ---------------- DOM helpers ----------------
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = (v) => String(v === undefined || v === null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  const ICONS = {
    dashboard: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/>',
    inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
    card: '<rect x="5" y="2" width="14" height="20" rx="2"/><circle cx="12" cy="9" r="2.5"/><path d="M8.5 15.5h7M9.5 18h5"/>',
    letter: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    cycle: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
    award: '<circle cx="12" cy="8" r="6"/><path d="M15.48 12.89 17 22l-5-3-5 3 1.52-9.11"/>',
    drive: '<path d="M22 12H2M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/><path d="M6 16h.01M10 16h.01"/>',
    chart: '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    layout: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/>',
    scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 12h10"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
    menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
    external: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14 21 3"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
    camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
    home: '<path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
    key: '<circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3"/>',
    refresh: '<path d="M23 4v6h-6M1 20v-6h6"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>'
  };
  const icon = (name, cls = 'icon') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ''}</svg>`;

  function toast(msg, type = '') {
    let box = $('#toasts');
    if (!box) { box = document.createElement('div'); box.id = 'toasts'; box.setAttribute('role', 'status'); document.body.appendChild(box); }
    const t = document.createElement('div');
    t.className = 'toast ' + type;
    t.textContent = msg;
    box.appendChild(t);
    setTimeout(() => t.remove(), type === 'bad' ? 7000 : 4000);
  }

  /** Opens a modal. body is HTML; buttons: [{label, cls, onClick(close, modalEl) -> may return false to keep open}] */
  function modal({ title, body, buttons = [], wide = false, onOpen }) {
    return new Promise((resolve) => {
      const back = document.createElement('div');
      back.className = 'modal-back';
      back.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">
        <div class="hd"><h3>${esc(title)}</h3><button class="btn ghost sm" data-x aria-label="Close">${icon('x')}</button></div>
        <div class="bd">${body}</div>
        ${buttons.length ? '<div class="ft"></div>' : ''}</div>`;
      const close = (v) => { back.remove(); document.removeEventListener('keydown', onKey); resolve(v); };
      const onKey = (e) => { if (e.key === 'Escape') close(null); };
      document.addEventListener('keydown', onKey);
      back.querySelector('[data-x]').onclick = () => close(null);
      back.addEventListener('mousedown', (e) => { if (e.target === back) close(null); });
      const ft = back.querySelector('.ft');
      buttons.forEach((b) => {
        const el = document.createElement('button');
        el.className = 'btn ' + (b.cls || '');
        el.textContent = b.label;
        el.onclick = async () => {
          if (!b.onClick) return close(b.value);
          el.disabled = true;
          try {
            const r = await b.onClick(close, back);
            if (r !== false && document.body.contains(back)) close(r === undefined ? b.value : r);
          } catch (e) {
            toast(e.message, 'bad');
          } finally { el.disabled = false; }
        };
        ft.appendChild(el);
      });
      document.body.appendChild(back);
      const first = back.querySelector('input,select,textarea');
      if (first) first.focus();
      if (onOpen) onOpen(back, close);
    });
  }

  function confirmBox(title, message, okLabel = 'Confirm', danger = false) {
    return modal({ title, body: `<p style="margin:0">${message}</p>`, buttons: [
      { label: 'Cancel', cls: 'ghost', value: false },
      { label: okLabel, cls: danger ? 'bad' : 'primary', value: true }
    ] });
  }

  function formData(root) {
    const o = {};
    $$('[name]', root).forEach((el) => {
      if (el.type === 'checkbox') o[el.name] = el.checked;
      else if (el.type === 'file') return;
      else o[el.name] = el.value;
    });
    return o;
  }

  async function busy(btn, fn) {
    const html = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> ' + esc(btn.dataset.busy || 'Working…'); }
    try { return await fn(); }
    finally { if (btn) { btn.disabled = false; btn.innerHTML = html; } }
  }

  // ---------------- formatting ----------------
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function fmtDate(ymd) {
    if (!ymd) return '—';
    const p = String(ymd).substring(0, 10).split('-');
    if (p.length < 3) return ymd;
    return `${p[2]} ${MONTHS[+p[1] - 1]} ${p[0]}`;
  }
  function fmtTime(t) { return t ? String(t).substring(0, 5) : '—'; }
  function badge(status) { const s = String(status || '—'); return `<span class="badge b-${esc(s.replace(/ /g, '_'))}">${esc(s.replace(/_/g, ' '))}</span>`; }
  function pct(v) { return v === '' || v === undefined || v === null ? '—' : (Math.round(parseFloat(v) * 100) / 100) + '%'; }
  function todayISO() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function initials(name) { return String(name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0].toUpperCase()).join(''); }

  // ---------------- files ----------------
  function downloadDataUrl(dataUrl, name) {
    const a = document.createElement('a');
    a.href = dataUrl; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  }
  function downloadText(text, name, mime = 'text/csv') {
    const blob = new Blob(['﻿' + text], { type: mime + ';charset=utf-8' });
    const url = URL.createObjectURL(blob);
    downloadDataUrl(url, name);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  function openDataUrl(dataUrl) {
    // open a data URL (PDF/PNG) in a new tab via a blob URL (browsers block top-level data: navigation)
    const [meta, b64] = dataUrl.split(',');
    const mime = /data:([^;]+)/.exec(meta)[1];
    const bin = atob(b64); const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([arr], { type: mime }));
    window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  function toCSV(rows, columns) {
    const cell = (v) => { let s = String(v === undefined || v === null ? '' : v); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    return [columns.map((c) => cell(c.label)).join(',')].concat(rows.map((r) => columns.map((c) => cell(typeof c.get === 'function' ? c.get(r) : r[c.key])).join(','))).join('\r\n');
  }
  /** Read an image file, correct size and return a JPEG data URL (max side px). */
  function readImage(file, maxSide = 900, quality = 0.9) {
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error('No file selected.'));
      if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return reject(new Error('Please choose a JPG, PNG or WEBP photo.'));
      if (file.size > 15 * 1024 * 1024) return reject(new Error('Photo is larger than 15 MB.'));
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const s = Math.min(1, maxSide / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read this image.')); };
      img.src = url;
    });
  }

  // ---------------- auth flows ----------------
  function logout(redirect) {
    api('logout', {}, { noRedirect: true }).catch(() => {});
    session.clear();
    location.href = redirect || location.pathname;
  }

  async function changePasswordDialog(forced) {
    return modal({
      title: forced ? 'Set your new password' : 'Change password',
      body: `${forced ? '<div class="notice warn" style="margin-bottom:14px">You signed in with a temporary password. Choose your own password to continue.</div>' : ''}
        <div class="stack">
          <label class="f"><span>Current password</span><input type="password" name="old" autocomplete="current-password"></label>
          <label class="f"><span>New password</span><input type="password" name="n1" autocomplete="new-password"><span class="hint">At least 8 characters with letters and numbers.</span></label>
          <label class="f"><span>Repeat new password</span><input type="password" name="n2" autocomplete="new-password"></label>
        </div>`,
      buttons: [{ label: 'Save password', cls: 'primary', onClick: async (close, el) => {
        const d = formData(el);
        if (d.n1 !== d.n2) { toast('The new passwords do not match.', 'bad'); return false; }
        await api('changePassword', { oldPassword: d.old, newPassword: d.n1 });
        const s = session.get(); if (s) { s.user.mustChangePassword = false; session.set(s); }
        toast('Password updated.', 'ok');
        return true;
      } }]
    });
  }

  function loginView({ target, title, subtitle, roles, onSuccess, extra = '' }) {
    target.innerHTML = `<div class="auth-wrap"><div class="auth-card">
      <div class="auth-logo"><img src="../shared/assets/logo-white.png" alt="AWLRI Group of Research and League">
        <div class="tagline">Research<b>•</b>Innovate<b>•</b>Impact</div></div>
      <div class="panel"><div class="bd">
        <div class="kicker">${esc(subtitle)}</div>
        <h1 style="margin-bottom:18px">${esc(title)}</h1>
        <form class="stack" id="loginForm" autocomplete="on">
          <label class="f"><span>Username or email</span><input name="username" autocomplete="username" required></label>
          <label class="f"><span>Password</span><input name="password" type="password" autocomplete="current-password" required></label>
          <div class="error-text" id="loginErr" role="alert"></div>
          <button class="btn primary lg block" data-busy="Signing in…">Sign in</button>
        </form>
        ${extra}
      </div></div>
      <p class="center small muted" style="margin-top:16px">Protected system. All activity is logged.</p>
    </div></div>`;
    const form = $('#loginForm', target);
    form.onsubmit = async (e) => {
      e.preventDefault();
      $('#loginErr').textContent = '';
      const d = formData(form);
      await busy(form.querySelector('button'), async () => {
        try {
          const r = await api('login', d, { noRedirect: true });
          if (roles && roles.indexOf(r.user.role) < 0) {
            session.set(r);
            $('#loginErr').textContent = 'This account (' + r.user.role.toLowerCase() + ') cannot use this application.';
            return;
          }
          session.set(r);
          if (r.user.mustChangePassword) {
            const done = await changePasswordDialog(true);
            if (!done) { session.clear(); $('#loginErr').textContent = 'You must set a new password to continue.'; return; }
          }
          onSuccess(r.user);
        } catch (err) { $('#loginErr').textContent = err.message; }
      });
    };
  }

  window.AWLRI = {
    CONF, api, ApiError, session, store, $, $$, esc, icon, toast, modal, confirmBox, formData, busy,
    fmtDate, fmtTime, badge, pct, todayISO, initials, downloadDataUrl, downloadText, openDataUrl, toCSV, readImage,
    logout, changePasswordDialog, loginView, MONTHS,
    onAuthLost: null, onMustChange: null
  };
})();
