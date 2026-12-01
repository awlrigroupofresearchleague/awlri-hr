/* Website 02 — AWLRI QR Attendance & Certificate Manager.
   Mobile-first scanner for attendance operators (and admins), plus the admin console. */
(function () {
  'use strict';
  const A = window.AWLRI;
  const { api, esc, icon, toast, fmtDate, fmtTime, badge, $, $$ } = A;
  const app = $('#app');
  const QUEUE_KEY = 'awlri.unsent';
  const SCANNER_ROUTES = ['scan', 'today', 'history'];

  A.onAuthLost = () => { stopCamera(); toast('Your session ended. Please sign in again.', 'warn'); mounted = null; start(); };

  let mounted = null;      // 'scanner' | 'admin'
  let qr = null;           // Html5Qrcode instance
  let camOn = false;
  let current = null;      // employee shown on the scan screen
  let lastCode = '', lastAt = 0;

  const routeName = () => (location.hash.replace(/^#\/?/, '').split('/')[0]) || '';

  // ------------------------------------------------------------------ unsent queue (never silently discarded)
  const queue = {
    all() { return A.store.get(QUEUE_KEY) || []; },
    add(item) { const q = queue.all(); q.push(item); A.store.set(QUEUE_KEY, q); },
    remove(id) { A.store.set(QUEUE_KEY, queue.all().filter((x) => x.id !== id)); }
  };
  const isNetwork = (e) => ['NETWORK', 'OFFLINE', 'BAD_RESPONSE'].indexOf(e.code) >= 0;

  // ------------------------------------------------------------------ shell
  function scannerShell() {
    const user = A.session.user();
    mounted = 'scanner';
    app.innerHTML = `<div class="att-app">
      <div id="offline" class="offline-bar ${navigator.onLine ? 'hidden' : ''}">Offline. Attendance cannot be recorded until the connection returns.</div>
      <header class="att-top"><img src="../shared/assets/logo-white.png" alt="AWLRI"><span class="spacer"></span>
        <div class="small right" style="line-height:1.2"><div>${esc(user.displayName)}</div><div class="muted">${user.role === 'ADMIN' ? 'Administrator' : 'Attendance operator'}</div></div>
        ${user.role === 'ADMIN' ? `<a class="btn sm" href="#/dashboard" id="toConsole" title="Admin console">${icon('dashboard')}</a>` : ''}
        <button class="btn ghost sm" id="pw" title="Change password">${icon('key')}</button>
        <button class="btn ghost sm" id="lo" title="Sign out">${icon('logout')}</button></header>
      <main class="att-body" id="view"></main>
      <nav class="bottom-nav"><div class="in">
        <a href="#/scan" data-r="scan">${icon('scan')}Scan</a>
        <a href="#/today" data-r="today">${icon('list')}Today</a>
        <a href="#/history" data-r="history">${icon('calendar')}History</a>
      </div></nav></div>`;
    $('#lo').onclick = () => { stopCamera(); A.logout(location.pathname); };
    $('#pw').onclick = () => A.changePasswordDialog(false);
    if ($('#toConsole')) $('#toConsole').onclick = (e) => { e.preventDefault(); stopCamera(); location.hash = '#/dashboard'; location.reload(); };
  }

  window.addEventListener('online', () => { const b = $('#offline'); if (b) b.classList.add('hidden'); renderQueue(); });
  window.addEventListener('offline', () => { const b = $('#offline'); if (b) b.classList.remove('hidden'); });

  function scannerRoute() {
    const r = SCANNER_ROUTES.indexOf(routeName()) >= 0 ? routeName() : 'scan';
    $$('.bottom-nav a').forEach((a) => a.classList.toggle('active', a.dataset.r === r));
    if (r !== 'scan') stopCamera();
    ({ scan: scanView, today: todayView, history: historyView })[r]();
  }

  // ------------------------------------------------------------------ scan view
  function scanView() {
    current = null;
    $('#view').innerHTML = `
      <div class="scanner-box"><div id="reader"></div><div class="reticle hidden" id="reticle"></div>
        <div class="placeholder" id="camPh"><div class="stack" style="align-items:center">${icon('camera', 'icon')}<div>Point the rear camera at the QR code on the AWLRI ID card.</div>
        <button class="btn primary lg" id="camStart">${icon('scan')} Start camera</button><div class="hint" id="camHint"></div></div></div></div>
      <div class="row" style="gap:8px">
        <input id="manual" placeholder="Or type Employee ID, e.g. AWLRI-INT-2026-001" autocapitalize="characters" autocomplete="off" style="flex:1">
        <button class="btn" id="manualGo">${icon('search')}</button>
        <button class="btn hidden" id="camStop" title="Stop camera">${icon('x')}</button>
      </div>
      <div id="result"></div>
      <div id="queueBox"></div>
      <div id="todayMini"></div>`;
    $('#camStart').onclick = startCamera;
    $('#camStop').onclick = stopCamera;
    $('#manualGo').onclick = () => lookup($('#manual').value);
    $('#manual').onkeydown = (e) => { if (e.key === 'Enter') lookup($('#manual').value); };
    renderQueue();
    loadMini();
  }

  async function startCamera() {
    const hint = $('#camHint');
    if (!window.isSecureContext) { hint.textContent = 'The camera needs a secure (https://) address.'; return; }
    if (typeof Html5Qrcode === 'undefined') { hint.textContent = 'Scanner library failed to load. Check your connection.'; return; }
    try {
      if (!qr) qr = new Html5Qrcode('reader', { verbose: false, formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE], experimentalFeatures: { useBarCodeDetectorIfSupported: true } });
      await qr.start({ facingMode: 'environment' }, { fps: 12, aspectRatio: 1, disableFlip: false }, onScan, () => {});
      camOn = true;
      $('#camPh').classList.add('hidden'); $('#reticle').classList.remove('hidden'); $('#camStop').classList.remove('hidden');
    } catch (e) {
      const msg = String(e && (e.message || e));
      hint.textContent = /Permission|NotAllowed/i.test(msg) ? 'Camera permission was denied. Allow camera access for this site in your browser settings, then try again.' : 'Could not start the camera: ' + msg;
    }
  }
  function stopCamera() {
    if (qr && camOn) { qr.stop().catch(() => {}); }
    camOn = false;
    if ($('#camPh')) { $('#camPh').classList.remove('hidden'); $('#reticle').classList.add('hidden'); $('#camStop').classList.add('hidden'); }
  }
  function pauseCamera() { try { if (qr && camOn) qr.pause(true); } catch (e) { /* ignore */ } }
  function resumeCamera() { try { if (qr && camOn) qr.resume(); } catch (e) { /* ignore */ } }

  function onScan(text) {
    const now = Date.now();
    if (text === lastCode && now - lastAt < 4000) return; // ignore the same card held in view
    lastCode = text; lastAt = now;
    if (navigator.vibrate) navigator.vibrate(60);
    pauseCamera();
    lookup(text);
  }

  async function lookup(code) {
    code = String(code || '').trim();
    if (!code) return;
    const res = $('#result');
    res.innerHTML = '<div class="panel"><div class="loading"><span class="spinner"></span> Verifying…</div></div>';
    try {
      current = await api('lookup', { code: /^AWLRI1:/i.test(code) ? code : code.toUpperCase() });
      current._code = /^AWLRI1:/i.test(code) ? code : current.employeeId;
      renderEmployee();
    } catch (e) {
      current = null;
      res.innerHTML = `<div class="result bad">${esc(e.message)}</div><div class="row" style="margin-top:10px"><button class="btn block" id="next">${icon('scan')} Scan next</button></div>`;
      $('#next').onclick = nextScan;
    }
  }

  function renderEmployee(message, ok) {
    const e = current;
    const t = e.today;
    $('#result').innerHTML = `
      ${message ? `<div class="result ${ok ? 'ok' : 'bad'}" style="margin-bottom:10px">${esc(message)}</div>` : ''}
      <div class="panel emp-card">
        <div class="ph">${e.photo ? `<img src="${e.photo}" alt="Photo of ${esc(e.fullName)}">` : ''}</div>
        <div class="stack" style="gap:4px">
          <div class="row" style="gap:8px">${icon('shield', 'icon')}<span class="small" style="color:var(--ok)">Verified AWLRI record</span></div>
          <div class="nm">${esc(e.fullName)}</div>
          <div class="mono small" style="color:var(--accent-2)">${esc(e.employeeId)}</div>
          <div class="small">${esc(e.designation)}</div>
          <div class="small muted">${esc(e.project)}</div>
          <div class="row" style="gap:6px">${badge(e.status)}<span class="chip">${esc(e.engagementType)}</span></div>
        </div>
      </div>
      <div class="panel" style="margin-top:10px"><div class="bd" style="padding:12px 16px">
        <div class="row between small"><span class="muted">Today</span><span>${t ? badge(t.status) + (t.late === 'YES' ? ' <span class="chip">late</span>' : '') : '<span class="muted">Not checked in</span>'}</span></div>
        <div class="row between" style="margin-top:6px"><span>In <b class="mono">${fmtTime(t && t.checkIn)}</b></span><span>Out <b class="mono">${fmtTime(t && t.checkOut)}</b></span><span>Hours <b class="mono">${t && t.workingHours ? esc(t.workingHours) : '—'}</b></span></div>
        ${e.blockedReason ? `<div class="notice bad" style="margin-top:10px">${esc(e.blockedReason)}</div>` : ''}
      </div></div>
      <div class="att-actions" style="margin-top:10px">
        <button class="btn ok" id="cin" ${e.canCheckIn ? '' : 'disabled'} data-busy="Recording…">CHECK IN</button>
        <button class="btn primary" id="cout" ${e.canCheckOut ? '' : 'disabled'} data-busy="Recording…">CHECK OUT</button>
      </div>
      <button class="btn block" id="next" style="margin-top:10px">${icon('scan')} Scan next</button>`;
    $('#result').scrollIntoView({ block: 'start' });
    $('#cin').onclick = () => record('checkIn', $('#cin'));
    $('#cout').onclick = () => record('checkOut', $('#cout'));
    $('#next').onclick = nextScan;
  }

  async function record(action, btn, retry) {
    const e = current;
    const attemptedAt = new Date().toLocaleString();
    await A.busy(btn, async () => {
      try {
        const r = await api(action, { code: e._code });
        Object.assign(current, { today: r.today, canCheckIn: r.canCheckIn, canCheckOut: r.canCheckOut, blockedReason: r.blockedReason });
        renderEmployee('✓ ' + e.fullName + ': ' + r.message, true);
        loadMini();
      } catch (err) {
        if (isNetwork(err)) {
          queue.add({ id: Date.now() + '-' + Math.random().toString(16).slice(2, 6), action, code: e._code, employeeId: e.employeeId, name: e.fullName, attemptedAt });
          renderEmployee('NOT RECORDED: ' + err.message + ' The scan was kept in the "Not recorded" list below. Retry when online.', false);
          renderQueue();
        } else {
          renderEmployee(err.message, false);
        }
      }
    });
  }

  function nextScan() {
    current = null;
    $('#result').innerHTML = '';
    $('#manual').value = '';
    lastCode = '';
    if (camOn) resumeCamera(); else startCamera();
  }

  function renderQueue() {
    const box = $('#queueBox');
    if (!box) return;
    const q = queue.all();
    if (!q.length) { box.innerHTML = ''; return; }
    box.innerHTML = `<div class="panel" style="border-color:rgba(248,113,113,.45)"><div class="hd"><h3 style="color:var(--bad)">Not recorded (${q.length})</h3><button class="btn sm" id="retryAll">${icon('refresh')} Retry all</button></div>
      <div class="bd"><p class="small muted" style="margin-top:0">These scans failed because of a network problem and were NOT saved. Retrying records them with the current time and notes the original attempt.</p>
      <ul class="list-plain">${q.map((x) => `<li><div class="grow"><b>${esc(x.name)}</b> · ${x.action === 'checkIn' ? 'Check in' : 'Check out'}<div class="small muted">${esc(x.employeeId)} · tried ${esc(x.attemptedAt)}</div></div>
        <button class="btn sm" data-retry="${esc(x.id)}">Retry</button><button class="btn sm ghost" data-drop="${esc(x.id)}" title="Remove from list">${icon('x')}</button></li>`).join('')}</ul></div></div>`;
    $$('[data-retry]', box).forEach((b) => { b.onclick = () => retryItem(q.find((x) => x.id === b.dataset.retry), b); });
    $$('[data-drop]', box).forEach((b) => { b.onclick = async () => { if (await A.confirmBox('Remove unsent scan', 'This scan was never recorded. Remove it from this list?', 'Remove', true)) { queue.remove(b.dataset.drop); renderQueue(); } }; });
    $('#retryAll').onclick = async () => { for (const x of queue.all()) await retryItem(x); };
  }

  async function retryItem(x, btn) {
    try {
      const r = await api(x.action, { code: x.code, retryOf: x.attemptedAt });
      queue.remove(x.id);
      toast(`${x.name}: ${r.message}`, 'ok');
    } catch (err) {
      if (err.code === 'DUPLICATE') { queue.remove(x.id); toast(`${x.name}: already recorded on the server (${err.message})`, 'warn'); }
      else if (!isNetwork(err)) { toast(`${x.name}: ${err.message}`, 'bad'); }
      else toast('Still offline: ' + err.message, 'bad');
    }
    renderQueue(); loadMini();
  }

  async function loadMini() {
    const box = $('#todayMini');
    if (!box) return;
    try {
      const t = await api('today');
      box.innerHTML = `<div class="kicker" style="margin-top:6px">Today · ${esc(fmtDate(t.date))}${t.isWorkingDay ? '' : ' · ' + esc(t.holiday || 'non-working day')}</div>${miniStats(t)}`;
    } catch (e) { box.innerHTML = ''; }
  }
  const miniStats = (t) => `<div class="mini-stats"><div class="s"><b>${t.summary.present}</b><span>Present</span></div><div class="s"><b>${t.summary.inside}</b><span>Inside</span></div><div class="s"><b>${t.summary.checkedOut}</b><span>Left</span></div><div class="s"><b style="color:${t.summary.absent ? 'var(--bad)' : 'inherit'}">${t.summary.absent}</b><span>Absent</span></div></div>`;

  // ------------------------------------------------------------------ today & history
  function dayList(t) {
    return `${miniStats(t)}
      <div class="panel"><div class="hd"><h3>Attendance · ${esc(fmtDate(t.date))}</h3><span class="small muted">${t.summary.late} late · ${t.summary.onLeave} leave</span></div><div class="bd" style="padding:4px 16px">
        ${t.records.length ? `<ul class="list-plain">${t.records.map((r) => `<li><div class="grow"><b>${esc(r.name)}</b><div class="small muted mono">${esc(r.employeeId)}</div></div><div class="right small"><div>${fmtTime(r.checkIn)} → ${fmtTime(r.checkOut)}</div><div>${badge(r.status)}${r.late === 'YES' ? ' <span class="chip">late</span>' : ''}</div></div></li>`).join('')}</ul>` : '<div class="empty">No attendance recorded.</div>'}
      </div></div>
      ${t.absentees.length ? `<div class="panel"><div class="hd"><h3>Not checked in (${t.absentees.length})</h3></div><div class="bd" style="padding:4px 16px"><ul class="list-plain">${t.absentees.map((a) => `<li><div class="grow">${esc(a.name)}<div class="small muted">${esc(a.designation)}</div></div><span class="mono small muted">${esc(a.employeeId)}</span></li>`).join('')}</ul></div></div>` : ''}`;
  }
  async function todayView() {
    $('#view').innerHTML = '<div class="loading"><span class="spinner"></span></div>';
    try { $('#view').innerHTML = `<div class="row between"><h2>Today's attendance</h2><button class="btn sm" id="rf">${icon('refresh')}</button></div>` + dayList(await api('today')); $('#rf').onclick = todayView; }
    catch (e) { $('#view').innerHTML = `<div class="result bad">${esc(e.message)}</div>`; }
  }
  async function historyView() {
    $('#view').innerHTML = `<h2>Attendance history</h2><div class="row" style="gap:8px"><input type="date" id="hd" value="${A.todayISO()}" max="${A.todayISO()}" style="flex:1"><button class="btn" id="hg">Show</button></div><div id="hOut" class="stack"></div>`;
    const load = async () => {
      $('#hOut').innerHTML = '<div class="loading"><span class="spinner"></span></div>';
      try { $('#hOut').innerHTML = dayList(await api('today', { date: $('#hd').value })); } catch (e) { $('#hOut').innerHTML = `<div class="result bad">${esc(e.message)}</div>`; }
    };
    $('#hg').onclick = load; $('#hd').onchange = load;
    await load();
  }

  // ------------------------------------------------------------------ boot
  function start() {
    const user = A.session.user();
    if (!user || user.mustChangePassword) {
      mounted = null;
      A.loginView({ target: app, title: 'Attendance sign in', subtitle: 'AWLRI QR Attendance & Certificates', roles: ['ADMIN', 'OPERATOR'],
        extra: `<div class="divider"></div><div class="small muted center">Employees and interns: view your attendance in the <a href="${esc(A.CONF.PORTAL_URL)}">AWLRI portal</a>.</div>`,
        onSuccess: (u) => { if (u.role === 'OPERATOR' || SCANNER_ROUTES.indexOf(routeName()) >= 0 || !routeName()) location.hash = u.role === 'OPERATOR' ? '#/scan' : '#/dashboard'; start(); } });
      return;
    }
    if (user.role === 'EMPLOYEE') { location.href = A.CONF.PORTAL_URL; return; }
    const wantsScanner = user.role === 'OPERATOR' || SCANNER_ROUTES.indexOf(routeName()) >= 0;
    if (wantsScanner) {
      if (mounted !== 'scanner') scannerShell();
      scannerRoute();
    } else if (mounted !== 'admin') {
      mounted = 'admin';
      if (!location.hash) location.hash = '#/dashboard';
      window.AWLRIAdmin.mount({ site: 'attendance', root: app, workspace: 'Attendance & Certificates' });
    }
  }
  window.addEventListener('hashchange', () => {
    const user = A.session.user();
    if (!user) return;
    if (mounted === 'scanner' && SCANNER_ROUTES.indexOf(routeName()) >= 0) { scannerRoute(); return; }
    if (mounted === 'admin' && SCANNER_ROUTES.indexOf(routeName()) >= 0) { mounted = null; start(); return; }
  });
  start();
})();
