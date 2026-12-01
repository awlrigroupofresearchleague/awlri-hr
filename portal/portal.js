/* Website 01 — AWLRI ID Card & Offer Letter Portal: public landing, employee self-service, admin console. */
(function () {
  'use strict';
  const A = window.AWLRI;
  const { api, esc, icon, toast, fmtDate, fmtTime, badge, pct, $, $$ } = A;
  const app = $('#app');

  A.onAuthLost = () => { toast('Your session ended. Please sign in again.', 'warn'); location.hash = '#/login'; start(); };

  function publicTop(extra = '') {
    return `<header class="public-top"><a href="#/"><img src="../shared/assets/logo-white.png" alt="AWLRI"></a>
      <span class="tagline hide-sm">Research<b>•</b>Innovate<b>•</b>Impact</span><span class="spacer"></span>${extra}
      <a class="btn ghost sm hide-sm" href="${esc(A.CONF.MAIN_SITE_URL || '#')}">${icon('home')} awlri.com</a></header>`;
  }

  function landing() {
    app.innerHTML = publicTop(`<a class="btn sm" href="#/login">${icon('user')} Sign in</a>`) + `
      <section class="hero"><div class="kicker">AWLRI Group of Research · Website 01</div>
        <h1>ID Card &amp; Offer Letter Portal</h1>
        <p>Register for an AWLRI internship, project, course or employment. Once approved you receive your AWLRI Employee ID, a secure QR ID card and your official offer letter.</p></section>
      <section class="tiles">
        <a class="panel tile" href="./register.html">${icon('user')}<h3>New registration</h3><p>Students, interns and employees: submit your details and photograph.</p></a>
        <a class="panel tile" href="#/status">${icon('search')}<h3>Check application status</h3><p>Use your registration number and email to see if you have been approved.</p></a>
        <a class="panel tile" href="#/login">${icon('shield')}<h3>Sign in</h3><p>Employees and interns view their ID card, offer letter and attendance. Administrators manage the system.</p></a>
      </section>
      <p class="center small muted" style="padding-bottom:40px">Attendance operators: use the <a href="${esc(A.CONF.ATTENDANCE_URL)}">AWLRI Attendance app</a>.</p>`;
  }

  function statusPage() {
    app.innerHTML = publicTop() + `<div class="auth-wrap" style="min-height:auto;padding-top:60px"><div class="auth-card"><div class="panel"><div class="bd">
      <div class="kicker">Registration</div><h1 style="margin-bottom:16px">Check your status</h1>
      <form id="sf" class="stack"><label class="f"><span>Registration number</span><input name="registrationId" placeholder="REG-2026-0001" required></label>
      <label class="f"><span>Email used to register</span><input type="email" name="email" required></label>
      <button class="btn primary block">Check status</button><div id="sOut"></div></form></div></div></div></div>`;
    $('#sf').onsubmit = async (ev) => {
      ev.preventDefault();
      try {
        const r = await api('registrationStatus', A.formData($('#sf')), { noRedirect: true });
        $('#sOut').innerHTML = `<div class="notice ${r.status === 'APPROVED' ? 'ok' : r.status === 'REJECTED' ? 'bad' : 'warn'}">Status: <b>${esc(r.status)}</b>${r.employeeId ? `<br>Your AWLRI Employee ID: <b class="mono">${esc(r.employeeId)}</b><br>Sign in with your email and the password you chose.` : ''}</div>`;
      } catch (e) { $('#sOut').innerHTML = `<div class="notice bad">${esc(e.message)}</div>`; }
    };
  }

  // ------------------------------------------------------------------ employee self-service
  async function employeePortal(user) {
    app.innerHTML = publicTop(`<span class="small muted hide-sm">${esc(user.displayName)}</span><button class="btn ghost sm" id="pw">${icon('key')}</button><button class="btn sm" id="lo">${icon('logout')} Sign out</button>`) +
      '<main class="content" style="margin:0 auto" id="me"><div class="loading"><span class="spinner"></span> Loading your profile…</div></main>';
    $('#lo').onclick = () => A.logout(location.pathname);
    $('#pw').onclick = () => A.changePasswordDialog(false);
    const me = $('#me');
    let p;
    try { p = await api('myProfile'); } catch (e) { me.innerHTML = `<div class="notice bad">${esc(e.message)}</div>`; return; }
    if (p.pending) {
      const r = p.registration || {};
      me.innerHTML = `<div class="panel" style="max-width:640px;margin:40px auto"><div class="bd stack">
        <div class="kicker">Registration ${esc(r.registrationId || '')}</div><h1>${esc(r.fullName || user.displayName)}</h1>
        <div>${badge(r.status || 'PENDING')}</div>
        <p class="muted">${r.status === 'REJECTED' ? 'Your registration was not approved.' + (r.reviewNote ? ' Note from the administrator: ' + esc(r.reviewNote) : '') + ' You may register again with corrected details.' : 'Your registration is waiting for administrator approval. You will be able to see your ID card and offer letter here once it is approved.'}</p>
      </div></div>`;
      return;
    }
    const e = p.employee, s = p.summary;
    me.innerHTML = `<div class="page-head"><div class="grow"><div class="kicker">My AWLRI profile</div><h1>Welcome, ${esc(e.firstName)}</h1><p>${esc(e.designation)} · ${esc(e.project)}</p></div></div>
      <div class="grid" style="grid-template-columns:minmax(0,1fr) minmax(0,2fr);align-items:start" id="meGrid">
        <div class="panel"><div class="bd stack" style="align-items:center;text-align:center">
          <div class="photo-frame" style="width:150px;height:180px">${p.photo ? `<img src="${p.photo}" alt="">` : ''}</div>
          <h2>${esc(e.fullName)}</h2><div class="mono" style="color:var(--accent-2)">${esc(e.employeeId)}</div>${badge(e.status)}
          <dl class="kv" style="text-align:left;width:100%;grid-template-columns:120px 1fr;margin-top:8px">
            <dt>Department</dt><dd>${esc(e.department)}</dd><dt>Type</dt><dd>${esc(e.engagementType)}</dd>
            <dt>Period</dt><dd>${fmtDate(e.startDate)} → ${fmtDate(e.endDate)}</dd><dt>Reporting to</dt><dd>${esc(e.reportingTo) || '—'}</dd>
            <dt>Email</dt><dd>${esc(e.email)}</dd><dt>Phone</dt><dd>${esc(e.phone)}</dd></dl>
          <p class="hint">To correct your details, contact the AWLRI administrator. Your Employee ID and attendance cannot be edited here.</p>
        </div></div>
        <div class="stack">
          <div class="grid c4">
            <div class="panel stat ${s.meetsMinimum ? 'ok' : 'bad'}"><div class="lbl">Attendance</div><div class="val">${pct(s.percentage)}</div><div class="sub">Minimum ${esc(s.minimum)}%</div></div>
            <div class="panel stat"><div class="lbl">Working days</div><div class="val">${s.totalWorkingDays}</div></div>
            <div class="panel stat ok"><div class="lbl">Present</div><div class="val">${s.presentDays}</div><div class="sub">${s.halfDays} half days</div></div>
            <div class="panel stat bad"><div class="lbl">Absent</div><div class="val">${s.absentDays}</div><div class="sub">${s.leaveDays} approved leave</div></div>
          </div>
          <div class="panel"><div class="hd"><h3>My documents</h3></div><div class="bd"><ul class="list-plain">
            <li>${icon('card')}<div class="grow">ID card<div class="small muted">${p.idCard ? 'Issued ' + esc(p.idCard.generatedAt) : 'Not issued yet'}</div></div>${p.idCard ? `<button class="btn sm" data-f="${esc(p.idCard.imageFileId)}" data-n="AWLRI_ID_CARD.png">PNG</button>${p.idCard.pdfFileId ? `<button class="btn sm" data-f="${esc(p.idCard.pdfFileId)}" data-n="AWLRI_ID_CARD.pdf">PDF</button>` : ''}` : ''}</li>
            <li>${icon('letter')}<div class="grow">Offer letter<div class="small muted">${p.offerLetter ? esc(p.offerLetter.letterNumber) + ' · ' + fmtDate(p.offerLetter.issueDate) : 'Not released yet'}</div></div>${p.offerLetter ? `<button class="btn sm" data-f="${esc(p.offerLetter.fileId)}" data-n="AWLRI_OFFER_LETTER.pdf">PDF</button>` : ''}</li>
            ${p.certificates.length ? p.certificates.map((c) => `<li>${icon('award')}<div class="grow">${esc(c.category)}<div class="small muted">${esc(c.number)} · ${fmtDate(c.issueDate)}</div></div><button class="btn sm" data-f="${esc(c.fileId)}" data-n="AWLRI_CERTIFICATE.pdf">PDF</button></li>`).join('') : `<li>${icon('award')}<div class="grow">Certificate<div class="small muted">Issued after your programme is completed</div></div></li>`}
          </ul></div></div>
          <div class="panel"><div class="hd"><h3>My attendance</h3><span class="small muted">Recorded by scanning your ID card</span></div><div class="bd flush"><div class="table-wrap"><table class="t"><thead><tr><th>Date</th><th>In</th><th>Out</th><th class="num">Hours</th><th>Status</th></tr></thead><tbody>
            ${p.attendance.length ? p.attendance.map((a) => `<tr><td>${fmtDate(a.date)}</td><td>${fmtTime(a.checkIn)}</td><td>${fmtTime(a.checkOut)}</td><td class="num">${esc(a.hours)}</td><td>${badge(a.status)}${a.late === 'YES' ? ' <span class="chip">late</span>' : ''}</td></tr>`).join('') : '<tr><td colspan="5" class="empty">No attendance recorded yet.</td></tr>'}
          </tbody></table></div></div></div>
        </div></div>`;
    if (window.matchMedia('(max-width: 900px)').matches) $('#meGrid').style.gridTemplateColumns = '1fr';
    $$('[data-f]').forEach((b) => {
      b.onclick = () => A.busy(b, async () => {
        const f = await api('myFile', { fileId: b.dataset.f });
        if (/pdf/.test(f.mime)) A.openDataUrl(f.dataUrl); else A.downloadDataUrl(f.dataUrl, b.dataset.n);
      }).catch((e) => toast(e.message, 'bad'));
    });
  }

  // ------------------------------------------------------------------ router
  function start() {
    const user = A.session.user();
    const h = location.hash;
    if (user && !user.mustChangePassword) {
      if (user.role === 'ADMIN') { window.AWLRIAdmin.mount({ site: 'portal', root: app, workspace: 'ID Card & Offer Letter' }); return; }
      if (user.role === 'EMPLOYEE') { employeePortal(user); return; }
      if (user.role === 'OPERATOR') { location.href = A.CONF.ATTENDANCE_URL; return; }
    }
    if (h.startsWith('#/status')) return statusPage();
    if (h.startsWith('#/login') || (h && h !== '#/' && h !== '#')) {
      A.loginView({ target: app, title: 'Sign in', subtitle: 'AWLRI ID Card & Offer Letter Portal', roles: ['ADMIN', 'EMPLOYEE'],
        extra: '<div class="divider"></div><div class="row between small"><a href="./register.html">New registration</a><a href="#/status">Check status</a></div>',
        onSuccess: () => { location.hash = '#/dashboard'; start(); } });
      return;
    }
    landing();
  }
  window.addEventListener('hashchange', () => { if (!A.session.user()) start(); });
  start();
})();
