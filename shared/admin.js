/* AWLRI HR — Administrator console (shared by Website 01 and Website 02). */
(function () {
  'use strict';
  const A = window.AWLRI;
  const D = window.AWLRIDocs;
  const { api, esc, icon, toast, modal, confirmBox, formData, busy, fmtDate, fmtTime, badge, pct, $, $$ } = A;

  const SITE_URL = { portal: A.CONF.PORTAL_URL || '../portal/', attendance: A.CONF.ATTENDANCE_URL || '../attendance/' };
  const NAV = [
    { group: 'Overview' },
    { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', site: '*' },
    { group: 'People' },
    { id: 'registrations', label: 'Registrations', icon: 'inbox', site: 'portal', count: 'pendingRegistrations' },
    { id: 'employees', label: 'Employee Management', icon: 'users', site: '*' },
    { id: 'interns', label: 'Student / Intern Management', icon: 'user', site: '*' },
    { group: 'Documents' },
    { id: 'idcards', label: 'ID Card Generator', icon: 'card', site: 'portal' },
    { id: 'offers', label: 'Offer Letter Generator', icon: 'letter', site: 'portal' },
    { id: 'certificates', label: 'Certificate Generator', icon: 'award', site: 'attendance' },
    { id: 'templates', label: 'Template Alignment', icon: 'layout', site: 'portal' },
    { group: 'Attendance' },
    { id: 'scanner', label: 'QR Scanner', icon: 'scan', site: 'attendance', href: '#/scan' },
    { id: 'attendance', label: 'Attendance Management', icon: 'clock', site: 'attendance' },
    { id: 'lifecycle', label: 'Internship Lifecycle', icon: 'cycle', site: 'attendance' },
    { id: 'reports', label: 'Reports & Analytics', icon: 'chart', site: 'attendance' },
    { group: 'System' },
    { id: 'drive', label: 'Google Drive', icon: 'drive', site: '*' },
    { id: 'settings', label: 'System Settings', icon: 'settings', site: '*' }
  ];
  const TITLES = {}; NAV.forEach((n) => { if (n.id) TITLES[n.id] = n.label; });
  TITLES.profile = 'Employee Profile';

  let SITE = 'portal';
  let root, content, dash = null, meta = null, empCache = null;

  // ------------------------------------------------------------------ shell
  function mount(opts) {
    SITE = opts.site;
    root = opts.root;
    const user = A.session.user();
    root.innerHTML = `<div class="shell">
      <aside class="sidebar" id="sidebar">
        <div class="brand"><img src="../shared/assets/logo-white.png" alt="AWLRI"><div class="ws">${esc(opts.workspace)}</div></div>
        <nav class="nav" id="nav"></nav>
        <div class="foot"><div class="tagline" style="font-size:9px">Research<b>•</b>Innovate<b>•</b>Impact</div></div>
      </aside>
      <div class="main">
        <header class="topbar">
          <button class="btn ghost sm menu-btn" id="menuBtn" aria-label="Menu">${icon('menu')}</button>
          <div><div class="title" id="pageTitle">Dashboard</div></div>
          <div class="spacer"></div>
          <a class="btn ghost sm" href="${esc(SITE === 'portal' ? SITE_URL.attendance : SITE_URL.portal)}" title="Switch website">${icon('external')}<span class="hide-sm">${SITE === 'portal' ? 'Attendance site' : 'ID & Letters site'}</span></a>
          <div class="who"><div class="avatar">${esc(A.initials(user.displayName))}</div><span class="hide-sm">${esc(user.displayName)}</span></div>
          <button class="btn ghost sm" id="pwBtn" title="Change password">${icon('key')}</button>
          <button class="btn ghost sm" id="logoutBtn" title="Sign out">${icon('logout')}</button>
        </header>
        <main class="content" id="content"></main>
      </div></div>`;
    content = $('#content');
    $('#menuBtn').onclick = () => $('#sidebar').classList.toggle('open');
    $('#logoutBtn').onclick = () => A.logout();
    $('#pwBtn').onclick = () => A.changePasswordDialog(false);
    renderNav();
    window.addEventListener('hashchange', route);
    route();
    refreshCounts();
  }

  function renderNav() {
    const cur = (location.hash.replace(/^#\/?/, '').split('/')[0]) || 'dashboard';
    $('#nav').innerHTML = NAV.map((n) => {
      if (n.group) return `<div class="group">${esc(n.group)}</div>`;
      const local = n.site === '*' || n.site === SITE;
      const href = local ? (n.href || '#/' + n.id) : SITE_URL[n.site] + (n.href || '#/' + n.id);
      const count = n.count && dash && dash.stats[n.count] ? `<span class="count">${dash.stats[n.count]}</span>` : '';
      return `<a href="${esc(href)}" class="${cur === n.id ? 'active' : ''}">${icon(n.icon)}<span>${esc(n.label)}</span>${count || (!local ? '<span class="ext">↗</span>' : '')}</a>`;
    }).join('');
    $$('#nav a').forEach((a) => a.addEventListener('click', () => $('#sidebar').classList.remove('open')));
  }

  async function refreshCounts() {
    try { dash = await api('dashboard'); renderNav(); } catch (e) { /* ignore */ }
  }

  async function getMeta() {
    if (!meta) meta = await api('getSettings');
    return meta;
  }
  async function employees(force) {
    if (!empCache || force) empCache = await api('listEmployees', {});
    return empCache;
  }

  const VIEWS = {};
  async function route() {
    const parts = location.hash.replace(/^#\/?/, '').split('/');
    const id = parts[0] || 'dashboard';
    const view = VIEWS[id];
    renderNav();
    if (!view) { content.innerHTML = '<div class="empty">Page not found.</div>'; return; }
    $('#pageTitle').textContent = TITLES[id] || '';
    document.title = (TITLES[id] || 'AWLRI') + ' · AWLRI HR';
    content.innerHTML = '<div class="loading"><span class="spinner"></span> Loading…</div>';
    window.scrollTo(0, 0);
    try { await view(parts.slice(1).map(decodeURIComponent)); }
    catch (e) { content.innerHTML = `<div class="notice bad">${esc(e.message)}</div>`; }
  }

  const head = (kicker, title, desc, actions = '') => `<div class="page-head"><div class="grow"><div class="kicker">${esc(kicker)}</div><h1>${esc(title)}</h1>${desc ? `<p>${desc}</p>` : ''}</div><div class="row">${actions}</div></div>`;
  const stat = (lbl, val, sub = '', cls = '') => `<div class="panel stat ${cls}"><div class="lbl">${esc(lbl)}</div><div class="val">${esc(val)}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>`;
  const empLink = (id, name) => `<a href="#/profile/${encodeURIComponent(id)}">${esc(name || id)}</a>`;
  const go = (h) => { location.hash = h; };

  function table(columns, rows, opts = {}) {
    if (!rows.length) return `<div class="empty">${esc(opts.empty || 'No records found.')}</div>`;
    return `<div class="table-wrap"><table class="t"><thead><tr>${columns.map((c) => `<th class="${c.num ? 'num' : ''}">${esc(c.label)}</th>`).join('')}</tr></thead>
      <tbody>${rows.map((r, i) => `<tr class="${opts.rowClick ? 'click' : ''}" data-i="${i}">${columns.map((c) => `<td class="${c.num ? 'num' : ''} ${c.cls || ''}">${c.html ? c.html(r) : esc(r[c.key])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
  function bindRows(el, rows, fn) {
    $$('tr.click', el).forEach((tr) => tr.addEventListener('click', (e) => { if (e.target.closest('a,button')) return; fn(rows[+tr.dataset.i]); }));
  }

  function employeePicker(id, list, filter) {
    const rows = list.filter(filter || (() => true));
    return `<input id="${id}" list="${id}_dl" placeholder="Type employee ID or name…" autocomplete="off">
      <datalist id="${id}_dl">${rows.map((e) => `<option value="${esc(e.EmployeeID)}">${esc(e.FullName)} · ${esc(e.Status)}</option>`).join('')}</datalist>`;
  }
  const pickedId = (input) => String(input.value || '').trim().split(/\s/)[0].toUpperCase();

  // ------------------------------------------------------------------ dashboard
  VIEWS.dashboard = async () => {
    dash = await api('dashboard');
    renderNav();
    const s = dash.stats, t = dash.today;
    content.innerHTML = head('Command centre', 'AWLRI HR Dashboard', `Live overview · ${esc(fmtDate(t.date))}${t.isWorkingDay ? '' : ' · <span class="badge b-PENDING">' + esc(t.holiday || 'Non-working day') + '</span>'}`,
      `<button class="btn" id="dRefresh">${icon('refresh')} Refresh</button>`) +
      `<div class="grid c4">
        ${stat('Total registered employees', s.totalRegistered, `${s.approvedNotStarted} approved, not started`)}
        ${stat('Active interns', s.activeInterns, '', 'ok')}
        ${stat('Active employees', s.activeEmployees, '', 'ok')}
        ${stat('Completed internships', s.completedInternships, `${s.onHold} on hold`, 'cyan')}
        ${stat("Today's present", s.todayPresent, `of ${s.todayExpected} expected`, 'ok')}
        ${stat("Today's absent", s.todayAbsent, '', s.todayAbsent ? 'bad' : '')}
        ${stat('Pending registrations', s.pendingRegistrations, s.pendingRegistrations ? '<a href="' + (SITE === 'portal' ? '' : esc(SITE_URL.portal)) + '#/registrations">Review now →</a>' : 'All reviewed', s.pendingRegistrations ? 'warn' : '')}
        ${stat('Certificates generated', s.certificatesGenerated, `${s.idCardsGenerated} ID cards generated`, 'cyan')}
        ${stat('Offer letters generated', s.offerLettersGenerated)}
      </div>
      <div class="grid c2" style="margin-top:16px">
        <div class="panel"><div class="hd"><h3>Today's attendance</h3><span class="muted small">${t.summary.inside} inside · ${t.summary.checkedOut} checked out · ${t.summary.late} late · ${t.summary.onLeave} on leave</span></div>
          <div class="bd flush">${table([
            { label: 'Employee', html: (r) => empLink(r.employeeId, r.name) + `<div class="small muted mono">${esc(r.employeeId)}</div>` },
            { label: 'In', html: (r) => fmtTime(r.checkIn) }, { label: 'Out', html: (r) => fmtTime(r.checkOut) },
            { label: 'Status', html: (r) => badge(r.status) + (r.late === 'YES' ? ' <span class="chip">late</span>' : '') }
          ], t.records.slice(0, 12), { empty: 'No one has checked in yet today.' })}</div></div>
        <div class="stack">
          <div class="panel"><div class="hd"><h3>Absent today</h3></div><div class="bd">${t.absentees.length ? '<ul class="list-plain">' + t.absentees.slice(0, 8).map((a) => `<li>${empLink(a.employeeId, a.name)}<span class="muted small">${esc(a.designation)}</span><span class="grow"></span><span class="mono small muted">${esc(a.employeeId)}</span></li>`).join('') + '</ul>' : '<div class="muted">No absentees.</div>'}</div></div>
          <div class="panel"><div class="hd"><h3>Ending in the next 14 days</h3></div><div class="bd">${dash.endingSoon.length ? '<ul class="list-plain">' + dash.endingSoon.map((a) => `<li>${empLink(a.employeeId, a.name)}<span class="grow muted small">${esc(a.project)}</span><span class="chip">${esc(fmtDate(a.endDate))}</span></li>`).join('') + '</ul>' : '<div class="muted">Nothing ending soon.</div>'}</div></div>
        </div>
      </div>
      <div class="panel" style="margin-top:16px"><div class="hd"><h3>Recent administrative activity</h3><a href="#/settings/audit" class="small">Full audit log →</a></div>
        <div class="bd flush">${table([
          { label: 'Time', html: (r) => `<span class="nowrap">${esc(r.Timestamp)}</span>` }, { label: 'By', key: 'AdminID' },
          { label: 'Action', html: (r) => `<span class="chip">${esc(r.Action)}</span>` }, { label: 'Record', html: (r) => r.EmployeeID ? `<span class="mono">${esc(r.EmployeeID)}</span>` : '' },
          { label: 'Note', key: 'Note' }
        ], dash.recentLogs)}</div></div>`;
    $('#dRefresh').onclick = () => route();
  };

  // ------------------------------------------------------------------ registrations
  VIEWS.registrations = async () => {
    content.innerHTML = head('Website 01 · Intake', 'Registrations', 'Review, edit, approve or reject applications. Approval creates the permanent AWLRI Employee ID.') +
      `<div class="panel"><div class="hd"><div class="toolbar grow">
        <select id="rStatus"><option value="PENDING">Pending</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option><option value="">All</option></select>
        <input class="search" id="rQ" placeholder="Search name, email, phone, ID…">
      </div><a class="btn" href="#/registrations" onclick="window.open('./register.html','_blank');return false;">${icon('external')} Open registration form</a></div><div class="bd flush" id="rList"></div></div>`;
    const load = async () => {
      $('#rList').innerHTML = '<div class="loading"><span class="spinner"></span></div>';
      const r = await api('listRegistrations', { status: $('#rStatus').value, q: $('#rQ').value });
      $('#rList').innerHTML = table([
        { label: 'Reg. ID', html: (x) => `<span class="mono">${esc(x.RegistrationID)}</span>` },
        { label: 'Name', html: (x) => `<b>${esc(x.FullName)}</b><div class="small muted">${esc(x.Email)}</div>` },
        { label: 'Type', key: 'EngagementType' }, { label: 'Designation', key: 'Designation' }, { label: 'Project', key: 'Project' },
        { label: 'Period', html: (x) => `<span class="nowrap">${fmtDate(x.StartDate)} → ${fmtDate(x.EndDate)}</span>` },
        { label: 'Submitted', html: (x) => `<span class="nowrap small">${esc(x.SubmittedAt)}</span>` },
        { label: 'Status', html: (x) => badge(x.Status) + (x.EmployeeID ? `<div class="mono small">${esc(x.EmployeeID)}</div>` : '') }
      ], r.rows, { rowClick: true, empty: 'No registrations in this view.' });
      bindRows($('#rList'), r.rows, (x) => openRegistration(x.RegistrationID, load));
    };
    $('#rStatus').onchange = load;
    let t; $('#rQ').oninput = () => { clearTimeout(t); t = setTimeout(load, 300); };
    await load();
  };

  function profileForm(v, m) {
    const types = (m && m.engagementTypes) || ['Internship', 'Full-time Employment', 'Part-time Employment', 'Project Trainee', 'Course', 'Training'];
    const f = (name, label, val, type = 'text', extra = '') => `<label class="f"><span>${label}</span><input name="${name}" type="${type}" value="${esc(val)}" ${extra}></label>`;
    return `<div class="grid c2">
      ${f('firstName', 'First name', v.FirstName)}${f('lastName', 'Last name', v.LastName)}
      ${f('phone', 'Phone', v.Phone)}${f('email', 'Email', v.Email, 'email')}
      ${f('college', 'College / Institution', v.College)}${f('department', 'Department', v.Department)}
      ${f('designation', 'Designation', v.Designation)}${f('project', 'Project / Course / Internship', v.Project)}
      <label class="f"><span>Type</span><select name="engagementType">${types.map((t) => `<option ${t === v.EngagementType ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
      <div></div>
      ${f('startDate', 'Start date', v.StartDate, 'date')}${f('endDate', 'End date', v.EndDate, 'date')}
      <label class="f full" style="grid-column:1/-1"><span>Address</span><input name="address" value="${esc(v.Address)}"></label>
    </div>`;
  }

  async function openRegistration(id, reload) {
    const r = await api('getRegistration', { registrationId: id });
    const m = await getMeta();
    const pending = r.Status === 'PENDING';
    await modal({
      title: `Registration ${r.RegistrationID}`, wide: true,
      body: `<div class="row" style="align-items:flex-start;gap:20px">
        <div class="photo-frame" style="width:150px;height:180px">${r.photo ? `<img src="${r.photo}" alt="">` : 'No photo'}</div>
        <div class="grow stack">
          <div class="row"><h2>${esc(r.FullName)}</h2>${badge(r.Status)}${r.EmployeeID ? `<span class="mono">${esc(r.EmployeeID)}</span>` : ''}</div>
          <div class="muted small">Submitted ${esc(r.SubmittedAt)}${r.ReviewedBy ? ` · reviewed by ${esc(r.ReviewedBy)} on ${esc(r.ReviewedAt)}` : ''}${r.ReviewNote ? ` · “${esc(r.ReviewNote)}”` : ''}</div>
        </div></div>
        <div class="divider"></div>
        ${pending ? `<form id="regEdit">${profileForm(r, m)}</form>
          <label class="f" style="margin-top:14px"><span>Review note (optional, shown to the applicant if rejected)</span><input id="regNote"></label>`
          : `<dl class="kv">${['Phone', 'Email', 'College', 'Department', 'Designation', 'Project', 'EngagementType', 'StartDate', 'EndDate', 'Address'].map((k) => `<dt>${k.replace(/([A-Z])/g, ' $1').trim()}</dt><dd>${esc(r[k]) || '—'}</dd>`).join('')}</dl>`}`,
      buttons: pending ? [
        { label: 'Save edits', onClick: async (c, el) => { await api('updateRegistration', { registrationId: id, fields: formData($('#regEdit', el)) }); toast('Registration updated.', 'ok'); reload(); return false; } },
        { label: 'Reject', cls: 'bad', onClick: async (c, el) => {
          if (!(await confirmBox('Reject registration', `Reject <b>${esc(r.FullName)}</b>? The applicant will see the status as rejected.`, 'Reject', true))) return false;
          await api('reviewRegistration', { registrationId: id, decision: 'REJECT', note: $('#regNote', el).value }); toast('Registration rejected.'); reload(); refreshCounts();
        } },
        { label: 'Approve & create Employee ID', cls: 'ok', onClick: async (c, el) => {
          await api('updateRegistration', { registrationId: id, fields: formData($('#regEdit', el)) });
          const res = await api('reviewRegistration', { registrationId: id, decision: 'APPROVE', note: $('#regNote', el).value });
          empCache = null; refreshCounts(); reload();
          toast(`Approved. Employee ID ${res.employeeId} created.`, 'ok');
          c(); setTimeout(() => go('#/profile/' + encodeURIComponent(res.employeeId)), 50);
        } }
      ] : (r.EmployeeID ? [{ label: 'Open employee profile', cls: 'primary', onClick: (c) => { c(); go('#/profile/' + encodeURIComponent(r.EmployeeID)); } }] : [])
    });
  }

  // ------------------------------------------------------------------ employees / interns
  async function peopleView(group) {
    const isInt = group === 'INTERN';
    content.innerHTML = head(isInt ? 'People · Students & interns' : 'People · Staff', isInt ? 'Student / Intern Management' : 'Employee Management',
      isInt ? 'Interns, project trainees, course and training participants.' : 'Full-time and part-time employees.') +
      `<div class="panel"><div class="hd"><div class="toolbar grow">
        <input class="search" id="eQ" placeholder="Search ID, name, email, phone…">
        <select id="eStatus"><option value="">All statuses</option>${['PENDING', 'APPROVED', 'ACTIVE', 'ON HOLD', 'COMPLETED', 'TERMINATED'].map((s) => `<option>${s}</option>`).join('')}</select>
        <select id="eDept"><option value="">All departments</option></select>
        <select id="eProj"><option value="">All projects</option></select>
      </div><button class="btn" id="eCsv">${icon('download')} CSV</button></div><div class="bd flush" id="eList"></div></div>`;
    let rows = [];
    const load = async () => {
      const r = await api('listEmployees', { group, q: $('#eQ').value, status: $('#eStatus').value, department: $('#eDept').value, project: $('#eProj').value });
      rows = r.rows;
      const keep = (sel, arr) => { const v = sel.value; sel.innerHTML = sel.options[0].outerHTML + arr.map((d) => `<option ${d === v ? 'selected' : ''}>${esc(d)}</option>`).join(''); };
      keep($('#eDept'), r.departments); keep($('#eProj'), r.projects);
      $('#eList').innerHTML = table([
        { label: 'Employee ID', html: (x) => `<span class="mono">${esc(x.EmployeeID)}</span>` },
        { label: 'Name', html: (x) => `<b>${esc(x.FullName)}</b><div class="small muted">${esc(x.Email)}</div>` },
        { label: 'Designation', key: 'Designation' }, { label: 'Department', key: 'Department' }, { label: 'Project', key: 'Project' },
        { label: 'Type', key: 'EngagementType' },
        { label: 'Period', html: (x) => `<span class="nowrap">${fmtDate(x.OfficialStartDate || x.StartDate)} → ${fmtDate(x.OfficialEndDate || x.EndDate)}</span>` },
        { label: 'Status', html: (x) => badge(x.Status) }
      ], rows, { rowClick: true, empty: 'No matching records.' });
      bindRows($('#eList'), rows, (x) => go('#/profile/' + encodeURIComponent(x.EmployeeID)));
    };
    let t; $('#eQ').oninput = () => { clearTimeout(t); t = setTimeout(load, 300); };
    ['#eStatus', '#eDept', '#eProj'].forEach((s) => { $(s).onchange = load; });
    $('#eCsv').onclick = () => A.downloadText(A.toCSV(rows, ['EmployeeID', 'FirstName', 'LastName', 'Phone', 'Email', 'College', 'Department', 'Designation', 'Project', 'EngagementType', 'StartDate', 'EndDate', 'Status', 'OfficialStartDate', 'OfficialEndDate', 'FinalAttendancePct'].map((k) => ({ label: k, key: k }))), `AWLRI_${group}_${A.todayISO()}.csv`);
    await load();
  }
  VIEWS.employees = () => peopleView('EMPLOYEE');
  VIEWS.interns = () => peopleView('INTERN');

  // ------------------------------------------------------------------ profile
  VIEWS.profile = async ([id, tab]) => {
    const p = await api('getEmployee', { employeeId: id });
    const e = p.employee, s = p.summary, fin = p.finalSummary;
    const sum = fin || s;
    const activeTab = tab || 'overview';
    const lifecycleBtns = lifecycleActions(e.Status).map((a) => `<button class="btn sm ${a.cls || ''}" data-lc="${a.id}">${esc(a.label)}</button>`).join('');
    content.innerHTML = `<div class="panel" style="margin-bottom:16px"><div class="bd"><div class="row" style="align-items:flex-start;gap:20px">
        <div class="photo-frame" style="width:110px;height:132px">${p.photo ? `<img src="${p.photo}" alt="">` : 'No photo'}</div>
        <div class="grow stack" style="gap:6px">
          <div class="kicker">${esc(e.EngagementType)}</div>
          <div class="row"><h1>${esc(e.FullName)}</h1>${badge(e.Status)}</div>
          <div class="mono" style="color:var(--accent-2)">${esc(e.EmployeeID)}</div>
          <div class="muted">${esc(e.Designation)} · ${esc(e.Department)} · ${esc(e.Project)}</div>
          <div class="row small muted">${fmtDate(e.OfficialStartDate || e.StartDate)} → ${fmtDate(e.OfficialEndDate || e.EndDate)}${e.TotalDurationDays ? ` · ${esc(e.TotalDurationDays)} days` : ''}</div>
        </div>
        <div class="stack" style="min-width:220px">
          <div class="small muted">${fin ? 'Final attendance (frozen)' : 'Attendance to date'}</div>
          <div style="font-size:30px;font-weight:600">${pct(sum.percentage)}</div>
          <div class="bar ${sum.percentage >= sum.minimum ? 'ok' : 'bad'}"><i style="width:${Math.min(100, sum.percentage)}%"></i></div>
          <div class="small muted">${sum.presentDays} present · ${sum.halfDays} half · ${sum.absentDays} absent · ${sum.totalWorkingDays} working days</div>
        </div></div>
        <div class="divider"></div>
        <div class="row">
          <button class="btn sm" id="pEdit">Edit details</button>
          <button class="btn sm" id="pPhoto">Update photo</button>
          <a class="btn sm" href="${SITE === 'portal' ? '' : esc(SITE_URL.portal)}#/idcards/${encodeURIComponent(e.EmployeeID)}">${icon('card')} ID card</a>
          <a class="btn sm" href="${SITE === 'portal' ? '' : esc(SITE_URL.portal)}#/offers/${encodeURIComponent(e.EmployeeID)}">${icon('letter')} Offer letter</a>
          <a class="btn sm" href="${SITE === 'attendance' ? '' : esc(SITE_URL.attendance)}#/certificates/${encodeURIComponent(e.EmployeeID)}">${icon('award')} Certificate</a>
          <button class="btn sm" id="pQr">Re-issue QR</button>
          <span class="grow"></span>${lifecycleBtns}
        </div></div></div>
      <div class="tabs" id="pTabs">${['overview', 'attendance', 'documents', 'programme', 'audit'].map((t) => `<button data-t="${t}" class="${t === activeTab ? 'active' : ''}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div>
      <div id="pBody"></div>`;
    const reload = () => VIEWS.profile([id, currentTab]);
    let currentTab = activeTab;
    const tabs = {
      overview: () => `<div class="grid c2">
        <div class="panel"><div class="hd"><h3>Personal information</h3></div><div class="bd"><dl class="kv">
          <dt>First name</dt><dd>${esc(e.FirstName)}</dd><dt>Last name</dt><dd>${esc(e.LastName)}</dd><dt>Phone</dt><dd>${esc(e.Phone)}</dd>
          <dt>Email</dt><dd>${esc(e.Email)}</dd><dt>College / Institution</dt><dd>${esc(e.College)}</dd><dt>Address</dt><dd>${esc(e.Address) || '—'}</dd>
          <dt>Login account</dt><dd>${p.account ? `${esc(p.account.username)} ${badge(p.account.status)}<div class="small muted">Last sign-in: ${esc(p.account.lastLoginAt || 'never')}</div>` : '—'}</dd>
        </dl></div></div>
        <div class="panel"><div class="hd"><h3>Engagement</h3></div><div class="bd"><dl class="kv">
          <dt>Employee ID</dt><dd class="mono">${esc(e.EmployeeID)}</dd><dt>Type</dt><dd>${esc(e.EngagementType)}</dd>
          <dt>Department</dt><dd>${esc(e.Department)}</dd><dt>Designation</dt><dd>${esc(e.Designation)}</dd><dt>Project / Programme</dt><dd>${esc(e.Project)}</dd>
          <dt>Planned period</dt><dd>${fmtDate(e.StartDate)} → ${fmtDate(e.EndDate)}</dd>
          <dt>Official start</dt><dd>${fmtDate(e.OfficialStartDate)}</dd><dt>Official end</dt><dd>${fmtDate(e.OfficialEndDate)}</dd>
          <dt>Reporting to</dt><dd>${esc(e.ReportingTo) || '—'}</dd><dt>Registration</dt><dd class="mono">${esc(e.RegistrationID)}</dd>
          <dt>Certificate</dt><dd>${p.eligibility.eligible ? '<span class="badge b-ACTIVE">Eligible</span>' : `<span class="badge b-PENDING">Not yet</span><div class="small muted">${esc(p.eligibility.reasons.join(' '))}</div>`}</dd>
          <dt>Notes</dt><dd>${esc(e.Notes) || '—'}</dd>
        </dl></div></div></div>`,
      attendance: () => `<div class="grid c4" style="margin-bottom:14px">
          ${stat('Working days', sum.totalWorkingDays, `${fmtDate(sum.from)} → ${fmtDate(sum.to)}`)}${stat('Present days', sum.presentDays, `${sum.lateDays} late`, 'ok')}
          ${stat('Half days', sum.halfDays, '', 'warn')}${stat('Absent days', sum.absentDays, '', 'bad')}
          ${stat('Approved leave', sum.leaveDays, '', 'cyan')}${stat('Holidays', sum.holidays)}${stat('Attendance', pct(sum.percentage), `Minimum ${sum.minimum}%`, sum.meetsMinimum ? 'ok' : 'bad')}${stat('Total hours', sum.totalHours)}
        </div>
        <div class="grid c2">
        <div class="panel"><div class="hd"><h3>Attendance records</h3><button class="btn sm" id="aAdd">Add / correct a day</button></div><div class="bd flush">${table([
          { label: 'Date', html: (r) => `<span class="nowrap">${fmtDate(r.Date)}</span>` }, { label: 'In', html: (r) => fmtTime(r.CheckIn) }, { label: 'Out', html: (r) => fmtTime(r.CheckOut) },
          { label: 'Hours', key: 'WorkingHours', num: true }, { label: 'Status', html: (r) => badge(r.Status) + (r.Late === 'YES' ? ' <span class="chip">late</span>' : '') + (r.Source === 'ADMIN_ADJUSTMENT' ? ' <span class="chip" title="' + esc(r.Note) + '">adjusted</span>' : '') },
          { label: '', html: (r) => `<button class="btn sm ghost" data-adj="${esc(r.AttendanceID)}">Adjust</button>` }
        ], p.attendance, { empty: 'No attendance yet.' })}</div></div>
        <div class="panel"><div class="hd"><h3>Approved leave</h3><button class="btn sm" id="lAdd">Add leave</button></div><div class="bd flush">${table([
          { label: 'Date', html: (r) => fmtDate(r.Date) }, { label: 'Type', key: 'Type' }, { label: 'Reason', key: 'Note' }, { label: 'Status', html: (r) => badge(r.Status) },
          { label: '', html: (r) => r.Status === 'APPROVED' ? `<button class="btn sm ghost" data-lv="${esc(r.LeaveID)}">Cancel</button>` : '' }
        ], p.leaves, { empty: 'No leave recorded.' })}</div></div></div>`,
      documents: () => `<div class="grid c3">
        <div class="panel"><div class="hd"><h3>ID cards</h3></div><div class="bd">${docList(p.idCards.map((c) => ({ title: 'Version ' + c.Version, sub: c.GenerationDate, files: [['PNG', c.ImageFileID, c.ImageURL], ['PDF', c.PDFFileID, c.PDFURL]] })))}</div></div>
        <div class="panel"><div class="hd"><h3>Offer letters</h3></div><div class="bd">${docList(p.offerLetters.filter((l) => l.Status !== 'DRAFT').map((l) => ({ title: l.LetterNumber + ' v' + l.Version, sub: fmtDate(l.IssueDate) + ' ' + badge(l.Status), files: [['PDF', l.FileID, l.PDFURL]] })))}</div></div>
        <div class="panel"><div class="hd"><h3>Certificates</h3></div><div class="bd">${docList(p.certificates.filter((c) => c.Status !== 'DRAFT').map((c) => ({ title: c.CertificateNumber + ' v' + c.Version, sub: esc(c.Category) + ' · ' + pct(c.AttendancePct) + ' · ' + badge(c.Status), files: [['PDF', c.FileID, c.PDFURL]] })))}</div></div></div>`,
      programme: () => `<div class="panel"><div class="hd"><h3>Programmes</h3></div><div class="bd flush">${table([
          { label: 'Programme ID', html: (r) => `<span class="mono">${esc(r.ProgrammeID)}</span>` }, { label: 'Programme', key: 'ProgrammeName' }, { label: 'Category', key: 'Category' },
          { label: 'Start', html: (r) => fmtDate(r.StartDate) }, { label: 'End', html: (r) => fmtDate(r.EndDate) }, { label: 'Status', html: (r) => badge(r.Status) }, { label: 'Final %', html: (r) => pct(r.FinalAttendancePct) }
        ], p.programmes)}</div></div>
        ${fin ? `<div class="notice" style="margin-top:14px">Final attendance was frozen on END: <b>${pct(fin.percentage)}</b> over ${fin.totalWorkingDays} working days (${fmtDate(fin.from)} → ${fmtDate(fin.to)}). If attendance was corrected afterwards, use <b>Recalculate final</b>. <button class="btn sm" id="pRecalc" style="margin-left:8px">Recalculate final</button></div>` : ''}`,
      audit: () => `<div class="panel"><div class="bd flush">${table([
          { label: 'Time', html: (r) => `<span class="nowrap">${esc(r.Timestamp)}</span>` }, { label: 'By', key: 'AdminID' }, { label: 'Action', html: (r) => `<span class="chip">${esc(r.Action)}</span>` },
          { label: 'Previous', html: (r) => `<span class="small mono">${esc(r.PreviousValue)}</span>` }, { label: 'New', html: (r) => `<span class="small mono">${esc(r.NewValue)}</span>` }, { label: 'Note', key: 'Note' }
        ], p.logs, { empty: 'No changes recorded.' })}</div></div>`
    };
    const showTab = (t) => {
      currentTab = t;
      $$('#pTabs button').forEach((b) => b.classList.toggle('active', b.dataset.t === t));
      $('#pBody').innerHTML = tabs[t]();
      bindDocButtons($('#pBody'));
      $$('[data-adj]', $('#pBody')).forEach((b) => { b.onclick = () => adjustDialog(p.attendance.find((r) => r.AttendanceID === b.dataset.adj), e, reload); });
      if ($('#aAdd')) $('#aAdd').onclick = () => adjustDialog(null, e, reload);
      if ($('#lAdd')) $('#lAdd').onclick = () => leaveDialog(e, reload);
      $$('[data-lv]', $('#pBody')).forEach((b) => { b.onclick = async () => { if (await confirmBox('Cancel leave', 'Cancel this approved leave day? It will count as a normal working day again.', 'Cancel leave', true)) { await api('cancelLeave', { leaveId: b.dataset.lv }); toast('Leave cancelled.', 'ok'); reload(); } }; });
      if ($('#pRecalc')) $('#pRecalc').onclick = async () => { const reason = prompt('Reason for recalculating the final attendance:'); if (!reason) return; await api('recalcFinal', { employeeId: e.EmployeeID, reason }); toast('Final attendance recalculated.', 'ok'); reload(); };
    };
    $$('#pTabs button').forEach((b) => { b.onclick = () => showTab(b.dataset.t); });
    showTab(activeTab);
    $('#pEdit').onclick = () => editEmployeeDialog(e, reload);
    $('#pPhoto').onclick = () => photoDialog(e, reload);
    $('#pQr').onclick = async () => {
      if (!(await confirmBox('Re-issue QR code', 'This revokes the current QR code immediately (use it if an ID card is lost or the QR was shared). You must then generate and print a new ID card.', 'Revoke & re-issue', true))) return;
      await api('regenerateQr', { employeeId: e.EmployeeID, reason: 'Re-issued from profile' }); toast('New QR issued. Generate a new ID card now.', 'ok');
    };
    $$('[data-lc]').forEach((b) => { b.onclick = () => lifecycleDialog(e, b.dataset.lc, reload); });
  };

  function docList(items) {
    if (!items.length) return '<div class="muted">None generated yet.</div>';
    return '<ul class="list-plain">' + items.map((d) => `<li style="flex-wrap:wrap"><div class="grow"><div>${esc(d.title)}</div><div class="small muted">${d.sub}</div></div>
      ${d.files.filter((f) => f[1]).map((f) => `<button class="btn sm" data-file="${esc(f[1])}" data-name="${esc(d.title + '.' + f[0].toLowerCase())}">${icon('download')} ${f[0]}</button><a class="btn sm ghost" target="_blank" rel="noopener" href="${esc(f[2])}" title="Open in Google Drive">${icon('external')}</a>`).join('')}</li>`).join('') + '</ul>';
  }
  function bindDocButtons(el) {
    $$('[data-file]', el).forEach((b) => {
      b.onclick = () => busy(b, async () => {
        const f = await api('getFile', { fileId: b.dataset.file });
        if (/pdf/.test(f.mime)) A.openDataUrl(f.dataUrl); else A.downloadDataUrl(f.dataUrl, f.name);
      });
    });
  }

  async function editEmployeeDialog(e, reload) {
    const m = await getMeta();
    await modal({
      title: 'Edit ' + e.EmployeeID, wide: true,
      body: `<div class="notice" style="margin-bottom:14px">The Employee ID cannot be changed. Every change is saved in the audit log.</div><form id="eForm">${profileForm(e, m)}
        <div class="grid c2" style="margin-top:14px"><label class="f"><span>Reporting to</span><input name="reportingTo" value="${esc(e.ReportingTo)}"></label>
        <label class="f"><span>Internal notes</span><input name="notes" value="${esc(e.Notes)}"></label>
        <label class="f" style="grid-column:1/-1"><span>Reason for date change (required when extending the end date)</span><input name="extensionReason"></label></div></form>`,
      buttons: [{ label: 'Cancel', cls: 'ghost' }, { label: 'Save changes', cls: 'primary', onClick: async (c, el) => {
        await api('updateEmployee', { employeeId: e.EmployeeID, fields: formData($('#eForm', el)) }); empCache = null; toast('Saved.', 'ok'); reload();
      } }]
    });
  }

  async function photoDialog(e, reload) {
    let data = null;
    await modal({
      title: 'Update photograph',
      body: `<div class="dropzone"><div class="photo-frame" id="phPrev">—</div><div class="stack grow"><input type="file" id="phFile" accept="image/jpeg,image/png,image/webp"><span class="hint">Passport-style photo, face centred. It will be resized automatically.</span></div></div>`,
      onOpen: (el) => { $('#phFile', el).onchange = async (ev) => { try { data = await A.readImage(ev.target.files[0], 900); $('#phPrev', el).innerHTML = `<img src="${data}">`; } catch (err) { toast(err.message, 'bad'); } }; },
      buttons: [{ label: 'Cancel', cls: 'ghost' }, { label: 'Upload', cls: 'primary', onClick: async () => {
        if (!data) { toast('Choose a photo first.', 'bad'); return false; }
        await api('updateEmployeePhoto', { employeeId: e.EmployeeID, photo: data }); toast('Photo updated. Re-generate the ID card to use it.', 'ok'); reload();
      } }]
    });
  }

  function lifecycleActions(status) {
    const all = {
      START: { id: 'START', label: 'START', cls: 'ok' }, HOLD: { id: 'HOLD', label: 'Hold' }, RESUME: { id: 'RESUME', label: 'Resume', cls: 'ok' },
      EXTEND: { id: 'EXTEND', label: 'Extend' }, END: { id: 'END', label: 'END', cls: 'primary' }, TERMINATE: { id: 'TERMINATE', label: 'Terminate', cls: 'bad' },
      REOPEN: { id: 'REOPEN', label: 'Reopen' }
    };
    const map = { APPROVED: ['START', 'EXTEND', 'TERMINATE'], ACTIVE: ['END', 'EXTEND', 'HOLD', 'TERMINATE'], 'ON HOLD': ['RESUME', 'END', 'EXTEND', 'TERMINATE'], COMPLETED: ['REOPEN'], TERMINATED: ['REOPEN'] };
    return (map[status] || []).map((k) => all[k]);
  }

  async function lifecycleDialog(e, action, reload) {
    const info = {
      START: ['Start ' + (/Employment/.test(e.EngagementType) ? 'employment' : 'internship'), 'Activates the record, sets status to ACTIVE, opens attendance and starts the attendance period from the official start date.', true, false, false],
      HOLD: ['Put on hold', 'Pauses attendance registration. Working days still count in the attendance period.', false, false, true],
      RESUME: ['Resume', 'Sets the status back to ACTIVE so attendance can be recorded again.', false, false, false],
      END: ['END programme', 'Records the official end date, sets status to COMPLETED, stops new attendance, calculates and freezes the final attendance percentage and total duration, and enables certificate generation. No data is deleted.', true, false, false],
      TERMINATE: ['Terminate', 'Records the end date and sets status to TERMINATED. Attendance stops and no completion certificate can be issued. History is kept.', true, false, true],
      EXTEND: ['Extend end date', 'Moves the planned end date. The previous and new dates are kept in the audit log.', false, true, true],
      REOPEN: ['Reopen', 'Sets the status back to ACTIVE and clears the frozen final attendance. Use only to correct mistakes.', false, false, true]
    }[action];
    const res = await modal({
      title: info[0] + ' · ' + e.FullName,
      body: `<p class="muted" style="margin-top:0">${info[1]}</p><div class="stack">
        ${info[2] ? `<label class="f"><span>${action === 'START' ? 'Official start date' : 'Official end date'}</span><input type="date" name="date" value="${A.todayISO()}"></label>` : ''}
        ${info[3] ? `<label class="f"><span>New end date (currently ${esc(fmtDate(e.EndDate))})</span><input type="date" name="newEndDate"></label>` : ''}
        <label class="f"><span>Reason ${info[4] ? '<span class="req">*</span>' : '(optional)'}</span><input name="reason"></label></div>`,
      buttons: [{ label: 'Cancel', cls: 'ghost' }, { label: 'Confirm ' + action, cls: action === 'TERMINATE' ? 'bad' : 'primary', onClick: async (c, el) => {
        const d = formData(el);
        const r = await api('lifecycle', Object.assign({ employeeId: e.EmployeeID, action }, d));
        empCache = null;
        toast(action === 'END' ? `Completed. Final attendance ${pct(r.finalSummary.percentage)}.` : 'Status: ' + r.employee.Status, 'ok');
        return r;
      } }]
    });
    if (res) reload();
  }

  async function adjustDialog(rec, e, reload) {
    await modal({
      title: rec ? `Adjust ${fmtDate(rec.Date)}` : 'Add or correct an attendance day',
      body: `<div class="notice" style="margin-bottom:14px">Administrative adjustments are counted in the attendance percentage and recorded in the audit log with your reason.</div>
        <div class="grid c2">
          ${rec ? '' : `<label class="f"><span>Date</span><input type="date" name="date" max="${A.todayISO()}"></label><div></div>`}
          <label class="f"><span>Check-in (HH:MM)</span><input type="time" name="checkIn" value="${esc(rec ? fmtTime(rec.CheckIn).replace('—', '') : '')}"></label>
          <label class="f"><span>Check-out (HH:MM)</span><input type="time" name="checkOut" value="${esc(rec ? fmtTime(rec.CheckOut).replace('—', '') : '')}"></label>
          <label class="f" style="grid-column:1/-1"><span>Status</span><select name="status">
            <option value="AUTO">Calculate from times (recommended)</option><option value="PRESENT">PRESENT</option><option value="HALF_DAY">HALF DAY</option>
            <option value="ABSENT">ABSENT</option><option value="VOID">VOID (invalid scan, ignore record)</option></select></label>
          <label class="f" style="grid-column:1/-1"><span>Reason <span class="req">*</span></span><input name="reason" placeholder="e.g. Scanner offline, verified by supervisor"></label>
        </div>`,
      buttons: [{ label: 'Cancel', cls: 'ghost' }, { label: 'Save adjustment', cls: 'primary', onClick: async (c, el) => {
        const d = formData(el);
        await api('attendanceAdjust', Object.assign(d, rec ? { attendanceId: rec.AttendanceID } : { employeeId: e.EmployeeID }));
        toast('Attendance updated.', 'ok'); reload();
      } }]
    });
  }

  async function leaveDialog(e, reload) {
    await modal({
      title: 'Approve leave · ' + e.FullName,
      body: `<div class="grid c2"><label class="f"><span>From</span><input type="date" name="from"></label><label class="f"><span>To</span><input type="date" name="to"></label>
        <label class="f"><span>Type</span><select name="type"><option value="LEAVE">Leave</option><option value="MEDICAL">Medical</option><option value="ON_DUTY">On duty</option><option value="OTHER">Other</option></select></label><div></div>
        <label class="f" style="grid-column:1/-1"><span>Reason <span class="req">*</span></span><input name="note"></label></div>`,
      buttons: [{ label: 'Cancel', cls: 'ghost' }, { label: 'Approve leave', cls: 'primary', onClick: async (c, el) => {
        const r = await api('addLeave', Object.assign({ employeeId: e.EmployeeID }, formData(el)));
        toast(`${r.added.length} day(s) of leave approved.`, 'ok'); reload();
      } }]
    });
  }

  // ------------------------------------------------------------------ document generators (shared bits)
  async function previewInto(el, cfg, data) {
    const r = await D.render(cfg, data);
    el.innerHTML = '';
    el.appendChild(r.canvas);
    return r;
  }
  function overflowNote(r, cfg) {
    if (!r.overflow.length) return '';
    const names = r.overflow.map((id) => (cfg.fields.find((f) => f.id === id) || {}).label || id);
    return `<div class="notice warn">Text does not fully fit in: <b>${esc(names.join(', '))}</b> even at the minimum font size. Adjust it in Template Alignment.</div>`;
  }

  async function docPage({ key, kicker, title, desc, filter, preselect, controls = '', onPreview, actions, history }) {
    const list = (await employees()).rows;
    content.innerHTML = head(kicker, title, desc) +
      `<div class="grid" style="grid-template-columns:minmax(0,1fr) 360px;align-items:start" id="docGrid">
        <div class="panel"><div class="hd"><h3>Preview</h3><span class="small muted" id="docInfo"></span></div><div class="bd"><div class="doc-preview" id="docPrev"><div class="muted">Choose an employee to preview.</div></div></div></div>
        <div class="stack">
          <div class="panel"><div class="bd stack">
            <label class="f"><span>Employee</span>${employeePicker('docEmp', list, filter)}</label>
            ${controls}
            <button class="btn" id="docLoad">${icon('search')} Load preview</button>
            <div id="docMsg"></div>
            <div class="stack" id="docActions"></div>
          </div></div>
          <div class="panel"><div class="hd"><h3>Generation history</h3></div><div class="bd flush" id="docHist" style="max-height:420px;overflow:auto"></div></div>
        </div></div>`;
    if (window.matchMedia('(max-width: 1100px)').matches) $('#docGrid').style.gridTemplateColumns = '1fr';
    const loadHistory = async () => {
      const h = await api('listDocuments', { type: history.type });
      $('#docHist').innerHTML = table(history.columns, h.rows, { empty: 'Nothing generated yet.' });
      bindDocButtons($('#docHist'));
      if (history.bind) history.bind($('#docHist'), h.rows, loadHistory);
    };
    const state = { cfg: null, data: null, canvas: null };
    const load = async () => {
      const id = pickedId($('#docEmp'));
      if (!id) return;
      await busy($('#docLoad'), async () => {
        state.cfg = await D.getConfig(key);
        state.data = await onPreview(id, state);
        const r = await previewInto($('#docPrev'), state.cfg, state.data);
        state.canvas = r.canvas;
        $('#docInfo').textContent = `${state.cfg.width} × ${state.cfg.height} px · ${state.cfg.pdf.widthMm} × ${state.cfg.pdf.heightMm} mm`;
        $('#docMsg').innerHTML = overflowNote(r, state.cfg) + (state.data._note || '');
        $('#docActions').innerHTML = actions.map((a, i) => `<button class="btn ${a.cls || ''} block" data-act="${i}" data-busy="${esc(a.busy || 'Working…')}">${a.icon ? icon(a.icon) : ''} ${esc(a.label)}</button>`).join('');
        $$('[data-act]').forEach((b) => { b.onclick = () => busy(b, async () => { try { await actions[+b.dataset.act].run(state, id, { reload: load, history: loadHistory }); } catch (err) { toast(err.message, 'bad'); } }); });
      });
    };
    $('#docLoad').onclick = () => load().catch((err) => toast(err.message, 'bad'));
    $('#docEmp').onchange = () => load().catch((err) => toast(err.message, 'bad'));
    if (preselect) { $('#docEmp').value = preselect; load().catch((err) => toast(err.message, 'bad')); }
    loadHistory().catch(() => {});
    return state;
  }

  const safeName = (s) => String(s).replace(/[^\w\-]+/g, '_');

  // ------------------------------------------------------------------ ID cards
  VIEWS.idcards = async ([pre]) => {
    await docPage({
      key: 'idcard', kicker: 'Website 01 · Documents', title: 'ID Card Generator', preselect: pre,
      desc: 'Uses the original AWLRI ID card artwork. Only the name, designation, Employee ID, phone, photograph and secure QR code are inserted.',
      filter: (e) => ['APPROVED', 'ACTIVE', 'ON HOLD', 'COMPLETED'].indexOf(e.Status) >= 0,
      onPreview: async (id) => api('documentData', { employeeId: id }),
      actions: [
        { label: 'Download PNG (high resolution)', icon: 'download', run: (s) => A.downloadDataUrl(s.canvas.toDataURL('image/png'), `${safeName(s.data.employeeId)}_ID_CARD.png`) },
        { label: 'Download PDF', icon: 'download', run: (s) => A.downloadDataUrl(D.pdfFromCanvas(s.canvas, s.cfg, { title: 'AWLRI ID Card ' + s.data.employeeId }), `${safeName(s.data.employeeId)}_ID_CARD.pdf`) },
        { label: 'Download print-ready PDF (A4, crop marks)', icon: 'download', run: (s) => A.downloadDataUrl(D.pdfFromCanvas(s.canvas, s.cfg, { print: true, copies: 2 }), `${safeName(s.data.employeeId)}_ID_CARD_PRINT.pdf`) },
        { label: 'Save to Google Drive & record', cls: 'primary', icon: 'drive', busy: 'Saving to Drive…', run: async (s, id, h) => {
          await api('saveIdCard', { employeeId: id, png: s.canvas.toDataURL('image/png'), pdf: D.pdfFromCanvas(s.canvas, s.cfg, { title: 'AWLRI ID Card ' + id }) }, { timeout: 120000 });
          toast('ID card saved to Google Drive (ID_CARDS).', 'ok'); h.history();
        } }
      ],
      history: { type: 'idcards', columns: [
        { label: 'Employee', html: (r) => empLink(r.EmployeeID, r.EmployeeName) + `<div class="mono small muted">${esc(r.EmployeeID)}</div>` },
        { label: 'Generated', html: (r) => `<span class="small">${esc(r.GenerationDate)}</span><div class="small muted">v${esc(r.Version)}</div>` },
        { label: '', html: (r) => `<button class="btn sm" data-file="${esc(r.ImageFileID)}">PNG</button> ${r.PDFFileID ? `<button class="btn sm" data-file="${esc(r.PDFFileID)}">PDF</button>` : ''}` }
      ] }
    });
  };

  // ------------------------------------------------------------------ offer letters
  VIEWS.offers = async ([pre]) => {
    await docPage({
      key: 'offer', kicker: 'Website 01 · Documents', title: 'Offer Letter Generator', preselect: pre,
      desc: 'Printed on the official AWLRI letterhead. Preview first, then generate: the letter number is assigned and the PDF is stored in Google Drive. Approve it to release it to the employee portal.',
      filter: (e) => ['APPROVED', 'ACTIVE', 'ON HOLD', 'COMPLETED'].indexOf(e.Status) >= 0,
      onPreview: async (id) => {
        const d = await api('documentData', { employeeId: id, withPhoto: false });
        d.letterNumber = d.nextOfferNumber + ' (preview)';
        d.issueDate = d.today;
        d._note = '<div class="notice">Preview only. The final letter number is assigned when you click Generate.</div>';
        return d;
      },
      actions: [
        { label: 'Download preview PDF', icon: 'download', run: (s) => A.downloadDataUrl(D.pdfFromCanvas(s.canvas, s.cfg), `PREVIEW_${safeName(s.data.employeeId)}_OFFER.pdf`) },
        { label: 'Generate final letter & save to Drive', cls: 'primary', icon: 'drive', busy: 'Generating…', run: async (s, id, h) => {
          const d = await api('prepareOfferLetter', { employeeId: id });
          const r = await D.render(s.cfg, d);
          $('#docPrev').innerHTML = ''; $('#docPrev').appendChild(r.canvas);
          const pdf = D.pdfFromCanvas(r.canvas, s.cfg, { title: 'AWLRI Offer Letter ' + d.letterNumber });
          const saved = await api('saveOfferLetter', { letterId: d.letterId, pdf }, { timeout: 120000 });
          $('#docMsg').innerHTML = `<div class="notice ok">Generated <b>${esc(saved.LetterNumber)}</b> (version ${esc(saved.Version)}). Review it, then approve it in the history list to release it to the employee.</div>`;
          toast('Offer letter generated and saved to Drive.', 'ok'); h.history();
        } }
      ],
      history: { type: 'offers', columns: [
        { label: 'Letter', html: (r) => `<span class="mono small">${esc(r.LetterNumber)}</span> <span class="muted small">v${esc(r.Version)}</span><div>${empLink(r.EmployeeID, r.EmployeeName)}</div>` },
        { label: 'Status', html: (r) => badge(r.Status) + `<div class="small muted">${fmtDate(r.IssueDate)}</div>` },
        { label: '', html: (r) => `<button class="btn sm" data-file="${esc(r.FileID)}">PDF</button>${r.Status === 'GENERATED' ? ` <button class="btn sm ok" data-approve="${esc(r.LetterID)}">Approve</button>` : ''}` }
      ], bind: (el, rows, reload) => {
        $$('[data-approve]', el).forEach((b) => { b.onclick = () => busy(b, async () => { await api('approveOfferLetter', { letterId: b.dataset.approve }); toast('Offer letter approved and visible to the employee.', 'ok'); reload(); }); });
      } }
    });
  };

  // ------------------------------------------------------------------ certificates
  VIEWS.certificates = async ([pre]) => {
    const m = await getMeta();
    const cats = m.certificateCategories;
    await docPage({
      key: 'certificate', kicker: 'Website 02 · Completion', title: 'Certificate Generator', preselect: pre,
      desc: 'Uses the original AWLRI certificate artwork. Only available after the programme has been ENDED and the final attendance meets the requirement.',
      filter: (e) => e.Status === 'COMPLETED',
      controls: `<label class="f"><span>Certificate category</span><select id="certCat">${Object.keys(cats).map((k) => `<option value="${k}">${esc(cats[k])}</option>`).join('')}</select></label>`,
      onPreview: async (id) => {
        const cat = $('#certCat').value;
        const el = await api('certificateEligibility', { employeeId: id, category: cat });
        const d = await api('documentData', { employeeId: id, withPhoto: false });
        d.category = cat; d.categoryTitle = cats[cat]; d.certificateNumber = d.nextCertificateNumber + ' (preview)'; d.issueDate = d.today;
        d._note = el.eligible
          ? `<div class="notice ok">Eligible · final attendance ${pct(el.finalAttendancePct)} (minimum ${el.minimum}%).</div>`
          : `<div class="notice bad"><b>Not eligible yet.</b> ${esc(el.reasons.join(' '))}</div>`;
        return d;
      },
      actions: [
        { label: 'Generate certificate & save to Drive', cls: 'primary', icon: 'award', busy: 'Generating…', run: async (s, id, h) => {
          const d = await api('prepareCertificate', { employeeId: id, category: $('#certCat').value });
          const r = await D.render(s.cfg, d);
          $('#docPrev').innerHTML = ''; $('#docPrev').appendChild(r.canvas);
          const pdf = D.pdfFromCanvas(r.canvas, s.cfg, { title: 'AWLRI Certificate ' + d.certificateNumber });
          const saved = await api('saveCertificate', { certificateId: d.certificateId, pdf }, { timeout: 120000 });
          A.downloadDataUrl(pdf, `${safeName(id)}_CERTIFICATE.pdf`);
          $('#docMsg').innerHTML = `<div class="notice ok">Issued <b>${esc(saved.CertificateNumber)}</b> (version ${esc(saved.Version)}) and stored in Google Drive / CERTIFICATES.</div>`;
          toast('Certificate generated.', 'ok'); h.history();
        } },
        { label: 'Download preview PDF', icon: 'download', run: (s) => A.downloadDataUrl(D.pdfFromCanvas(s.canvas, s.cfg), `PREVIEW_${safeName(s.data.employeeId)}_CERTIFICATE.pdf`) }
      ],
      history: { type: 'certificates', columns: [
        { label: 'Certificate', html: (r) => `<span class="mono small">${esc(r.CertificateNumber)}</span> <span class="muted small">v${esc(r.Version)}</span><div>${empLink(r.EmployeeID, r.EmployeeName)}</div><div class="small muted">${esc(cats[r.Category] || r.Category)}</div>` },
        { label: 'Att.', html: (r) => pct(r.AttendancePct) },
        { label: '', html: (r) => badge(r.Status) + `<div style="margin-top:4px"><button class="btn sm" data-file="${esc(r.FileID)}">PDF</button></div>` }
      ] }
    });
    $('#certCat').onchange = () => { if (pickedId($('#docEmp'))) $('#docLoad').click(); };
  };

  // ------------------------------------------------------------------ template alignment editor
  VIEWS.templates = async ([which]) => {
    const key = which || 'idcard';
    const list = (await employees()).rows;
    let cfg = JSON.parse(JSON.stringify(await D.getConfig(key)));
    let sel = (cfg.fields.find((f) => f.type !== 'mask') || cfg.fields[0]).id;
    let sample = 'short';
    let realData = null;
    content.innerHTML = head('Website 01 · Templates', 'Template Alignment', 'The original artwork is never modified. Position each inserted field in template pixels, test with short and long names, then save. Drag a box on the preview to move it.',
      `<button class="btn" id="tReset">Reset to defaults</button><button class="btn primary" id="tSave">Save template</button>`) +
      `<div class="tabs">${[['idcard', 'ID card'], ['offer', 'Offer letter'], ['certificate', 'Certificate']].map(([k, l]) => `<button class="${k === key ? 'active' : ''}" onclick="location.hash='#/templates/${k}'">${l}</button>`).join('')}</div>
      <div class="editor">
        <div class="stack">
          <div class="toolbar"><span class="muted small">Test data:</span>
            <select id="tSample"><option value="short">Sample · short name</option><option value="long">Sample · very long name</option><option value="real">Real employee…</option></select>
            <span id="tRealWrap" class="hidden">${employeePicker('tReal', list)}</span>
            <label class="row small" style="gap:6px"><input type="checkbox" id="tGuides" checked> Show field boxes</label>
            <span class="grow"></span><span id="tWarn" class="small"></span></div>
          <div class="canvas-wrap" id="tWrap"><canvas id="tCanvas"></canvas></div>
        </div>
        <div class="stack">
          <div class="panel"><div class="hd"><h3>Fields</h3></div><div class="bd" style="padding:10px"><div class="field-list" id="tFields"></div></div></div>
          <div class="panel"><div class="hd"><h3 id="tPropTitle">Properties</h3></div><div class="bd" id="tProps"></div></div>
          <div class="panel"><div class="hd"><h3>PDF page size</h3></div><div class="bd props">
            <label class="f"><span>Width (mm)</span><input type="number" step="0.01" id="pdfW" value="${cfg.pdf.widthMm}"></label>
            <label class="f"><span>Height (mm)</span><input type="number" step="0.01" id="pdfH" value="${cfg.pdf.heightMm}"></label>
            <div class="hint full">Template is ${cfg.width} × ${cfg.height} px. Keep the same aspect ratio (${(cfg.width / cfg.height).toFixed(4)}).</div>
          </div></div>
        </div>
      </div>`;
    const canvas = $('#tCanvas');
    let pending = false;
    const data = () => (sample === 'real' && realData) ? realData : Object.assign({}, D.SAMPLES.short, sample === 'long' ? D.SAMPLES.long : {});
    const draw = () => {
      if (pending) return; pending = true;
      requestAnimationFrame(async () => {
        pending = false;
        try {
          const r = await D.render(cfg, data(), { canvas, guides: $('#tGuides').checked, selected: sel });
          $('#tWarn').innerHTML = r.overflow.length ? `<span style="color:var(--bad)">Overflow: ${esc(r.overflow.join(', '))}</span>` : '<span style="color:var(--ok)">All fields fit</span>';
        } catch (e) { $('#tWarn').textContent = e.message; }
      });
    };
    const fieldsList = () => {
      $('#tFields').innerHTML = cfg.fields.map((f) => `<button data-f="${esc(f.id)}" class="${f.id === sel ? 'active' : ''}"><input type="checkbox" data-vis="${esc(f.id)}" ${f.visible !== false ? 'checked' : ''} title="Visible"> ${esc(f.label || f.id)}<span class="chip">${f.type}</span></button>`).join('');
      $$('#tFields [data-f]').forEach((b) => { b.onclick = (ev) => { if (ev.target.matches('input')) return; sel = b.dataset.f; fieldsList(); props(); draw(); }; });
      $$('#tFields [data-vis]').forEach((c) => { c.onchange = () => { cfg.fields.find((f) => f.id === c.dataset.vis).visible = c.checked; draw(); }; });
    };
    const props = () => {
      const f = cfg.fields.find((x) => x.id === sel);
      $('#tPropTitle').textContent = f.label || f.id;
      const num = (k, label, step = 1) => `<label class="f"><span>${label}</span><input type="number" step="${step}" data-k="${k}" value="${esc(f[k] === undefined ? '' : f[k])}"></label>`;
      const selc = (k, label, opts) => `<label class="f"><span>${label}</span><select data-k="${k}">${opts.map((o) => `<option value="${esc(o[0])}" ${String(f[k]) === String(o[0]) ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select></label>`;
      let h = num('x', 'X (px)') + num('y', 'Y (px)') + num('w', 'Width (px)') + num('h', 'Height (px)');
      if (f.type === 'text') {
        h += `<label class="f full"><span>Text (use {{fields}}, **bold**, new lines)</span><textarea data-k="text" rows="${f.wrap ? 8 : 2}">${esc(f.text)}</textarea></label>
          ${selc('font', 'Font family', D.FONTS.map((x) => [x, x]))}${num('size', 'Font size (px)')}
          ${num('minSize', 'Min. size for long text')}${selc('weight', 'Font weight', [[300, 'Light 300'], [400, 'Regular 400'], [500, 'Medium 500'], [600, 'Semibold 600'], [700, 'Bold 700'], [800, 'Extra bold 800']])}
          ${selc('boldWeight', '**Bold** weight', [[500, '500'], [600, '600'], [700, '700'], [800, '800']])}<label class="f"><span>Colour</span><input type="color" data-k="color" value="${esc(f.color)}"></label>
          ${selc('align', 'Alignment', [['left', 'Left'], ['center', 'Centre'], ['right', 'Right'], ['justify', 'Justify']])}${selc('valign', 'Vertical', [['top', 'Top'], ['middle', 'Middle'], ['bottom', 'Bottom']])}
          ${num('lineHeight', 'Line spacing', 0.05)}${num('letterSpacing', 'Letter spacing (px)', 0.5)}
          ${selc('transform', 'Letter case', [['none', 'As typed'], ['upper', 'UPPERCASE'], ['title', 'Title Case']])}${selc('wrap', 'Wrap lines', [[false, 'Single line'], [true, 'Wrap']])}
          ${num('maxLines', 'Max lines')}`;
      } else if (f.type === 'mask') {
        h += `${selc('mode', 'Method', [['heal', 'Heal (blend surroundings)'], ['clone', 'Clone template texture'], ['fill', 'Solid colour']])}
          ${num('dx', 'Clone offset X')}${num('dy', 'Clone offset Y')}<label class="f"><span>Fill colour</span><input type="color" data-k="color" value="${esc(f.color || '#000000')}"></label>
          <div class="hint full">Masks hide the sample text/photo printed on the template. Clone copies the template's own background from (X+offset, Y+offset).</div>`;
      } else if (f.type === 'image') {
        h += num('radius', 'Corner radius') + num('focusY', 'Vertical focus (0–1)', 0.05);
      } else if (f.type === 'qr') {
        h += num('margin', 'Quiet zone (modules)') + num('radius', 'Corner radius') + `<label class="f"><span>Dark colour</span><input type="color" data-k="dark" value="${esc(f.dark)}"></label><label class="f"><span>Light colour</span><input type="color" data-k="light" value="${esc(f.light)}"></label>
          <div class="hint full">Keep strong contrast (dark on light) so phone cameras scan it reliably.</div>`;
      }
      $('#tProps').innerHTML = `<div class="props">${h}</div>`;
      $$('#tProps [data-k]').forEach((inp) => {
        inp.oninput = () => {
          const k = inp.dataset.k;
          let v = inp.value;
          if (inp.type === 'number') v = v === '' ? undefined : parseFloat(v);
          if (k === 'wrap') v = v === 'true';
          if (['weight', 'boldWeight'].indexOf(k) >= 0) v = parseInt(v, 10);
          f[k] = v; draw();
        };
      });
    };
    // drag to move
    let drag = null;
    const pt = (ev) => { const r = canvas.getBoundingClientRect(); const s = canvas.width / r.width; return { x: (ev.clientX - r.left) * s, y: (ev.clientY - r.top) * s }; };
    canvas.addEventListener('pointerdown', (ev) => {
      const p = pt(ev);
      const hit = cfg.fields.slice().reverse().find((f) => f.visible !== false && p.x >= f.x && p.x <= f.x + f.w && p.y >= f.y && p.y <= f.y + f.h && f.id === sel)
        || cfg.fields.slice().reverse().find((f) => f.visible !== false && f.type !== 'mask' && p.x >= f.x && p.x <= f.x + f.w && p.y >= f.y && p.y <= f.y + f.h)
        || cfg.fields.slice().reverse().find((f) => f.visible !== false && p.x >= f.x && p.x <= f.x + f.w && p.y >= f.y && p.y <= f.y + f.h);
      if (!hit) return;
      sel = hit.id; fieldsList(); props();
      drag = { f: hit, sx: p.x, sy: p.y, ox: hit.x, oy: hit.y };
      canvas.setPointerCapture(ev.pointerId); draw();
    });
    canvas.addEventListener('pointermove', (ev) => {
      if (!drag) return;
      const p = pt(ev);
      drag.f.x = Math.round(drag.ox + p.x - drag.sx); drag.f.y = Math.round(drag.oy + p.y - drag.sy);
      const xi = $('#tProps [data-k="x"]'), yi = $('#tProps [data-k="y"]');
      if (xi) xi.value = drag.f.x; if (yi) yi.value = drag.f.y;
      draw();
    });
    canvas.addEventListener('pointerup', () => { drag = null; });
    $('#tGuides').onchange = draw;
    $('#tSample').onchange = () => { sample = $('#tSample').value; $('#tRealWrap').classList.toggle('hidden', sample !== 'real'); draw(); };
    $('#tReal').onchange = async () => {
      const id = pickedId($('#tReal')); if (!id) return;
      try { realData = await api('documentData', { employeeId: id }); realData.letterNumber = realData.nextOfferNumber; realData.issueDate = realData.today; realData.certificateNumber = realData.nextCertificateNumber; realData.attendancePct = realData.attendancePct || '0'; draw(); }
      catch (e) { toast(e.message, 'bad'); }
    };
    $('#pdfW').oninput = () => { cfg.pdf.widthMm = parseFloat($('#pdfW').value) || cfg.pdf.widthMm; };
    $('#pdfH').oninput = () => { cfg.pdf.heightMm = parseFloat($('#pdfH').value) || cfg.pdf.heightMm; };
    $('#tSave').onclick = () => busy($('#tSave'), async () => { await D.saveConfig(key, cfg); toast('Template saved. All new documents will use it.', 'ok'); });
    $('#tReset').onclick = async () => {
      if (!(await confirmBox('Reset template', 'Restore the factory positions for this template? Your saved adjustments will be removed.', 'Reset', true))) return;
      await D.resetConfig(key); toast('Template reset.', 'ok'); route();
    };
    fieldsList(); props(); draw();
  };

  // ------------------------------------------------------------------ attendance management
  VIEWS.attendance = async () => {
    const list = (await employees()).rows;
    const t = A.todayISO();
    const monthStart = t.substring(0, 8) + '01';
    content.innerHTML = head('Website 02 · Attendance', 'Attendance Management', 'All scans recorded by operators. Corrections are made as audited administrative adjustments.',
      `<a class="btn primary" href="#/scan">${icon('scan')} Open scanner</a>`) +
      `<div class="panel"><div class="hd"><div class="toolbar grow">
        <label class="row small" style="gap:6px">From <input type="date" id="fFrom" value="${monthStart}"></label>
        <label class="row small" style="gap:6px">To <input type="date" id="fTo" value="${t}"></label>
        ${employeePicker('fEmp', list)}
        <select id="fDept"><option value="">All departments</option>${[...new Set(list.map((e) => e.Department))].filter(Boolean).sort().map((d) => `<option>${esc(d)}</option>`).join('')}</select>
        <select id="fProj"><option value="">All projects</option>${[...new Set(list.map((e) => e.Project))].filter(Boolean).sort().map((d) => `<option>${esc(d)}</option>`).join('')}</select>
        <select id="fStatus"><option value="">All statuses</option>${['CHECKED_IN', 'PRESENT', 'LATE', 'HALF_DAY', 'SHORT', 'ABSENT', 'VOID'].map((s) => `<option>${s}</option>`).join('')}</select>
        <button class="btn" id="fGo">${icon('search')} Apply</button>
      </div></div>
      <div class="hd" style="border-bottom:1px solid var(--line)"><span class="muted small grow" id="fCount"></span>
        <button class="btn sm" id="fCsv">${icon('download')} CSV</button>
        <button class="btn sm" id="fDrive">${icon('drive')} Save month to Drive</button></div>
      <div class="bd flush" id="fList"></div></div>`;
    let rows = [];
    const load = async () => {
      $('#fList').innerHTML = '<div class="loading"><span class="spinner"></span></div>';
      const r = await api('attendanceList', { from: $('#fFrom').value, to: $('#fTo').value, employeeId: pickedId($('#fEmp')), department: $('#fDept').value, project: $('#fProj').value, status: $('#fStatus').value });
      rows = r.rows;
      $('#fCount').textContent = `${r.total} record(s)` + (r.total > rows.length ? ` · showing first ${rows.length}` : '');
      $('#fList').innerHTML = table([
        { label: 'Record', html: (x) => `<span class="mono small">${esc(x.AttendanceID)}</span>` },
        { label: 'Date', html: (x) => `<span class="nowrap">${fmtDate(x.Date)}</span>` },
        { label: 'Employee', html: (x) => empLink(x.EmployeeID, x.EmployeeName) + `<div class="mono small muted">${esc(x.EmployeeID)}</div>` },
        { label: 'Department', key: 'Department' },
        { label: 'In', html: (x) => fmtTime(x.CheckIn) }, { label: 'Out', html: (x) => fmtTime(x.CheckOut) }, { label: 'Hours', key: 'WorkingHours', num: true },
        { label: 'Status', html: (x) => badge(x.Status) + (x.Late === 'YES' ? ' <span class="chip">late</span>' : '') + (x.Source === 'ADMIN_ADJUSTMENT' ? ' <span class="chip" title="' + esc(x.Note) + '">adjusted</span>' : '') },
        { label: 'By', html: (x) => `<span class="small muted">${esc(x.RecordedBy)}</span>` },
        { label: '', html: (x) => `<button class="btn sm ghost" data-adj="${esc(x.AttendanceID)}">Adjust</button>` }
      ], rows, { empty: 'No attendance records for this filter.' });
      $$('[data-adj]').forEach((b) => { b.onclick = () => { const rec = rows.find((x) => x.AttendanceID === b.dataset.adj); adjustDialog(rec, { EmployeeID: rec.EmployeeID }, load); }; });
    };
    $('#fGo').onclick = load;
    $('#fCsv').onclick = () => A.downloadText(A.toCSV(rows, ['AttendanceID', 'EmployeeID', 'EmployeeName', 'Department', 'Project', 'Date', 'CheckIn', 'CheckOut', 'WorkingHours', 'Status', 'Late', 'Source', 'RecordedBy', 'Note'].map((k) => ({ label: k, key: k }))), `AWLRI_ATTENDANCE_${$('#fFrom').value}_${$('#fTo').value}.csv`);
    $('#fDrive').onclick = () => busy($('#fDrive'), async () => {
      const month = $('#fFrom').value.substring(0, 7);
      const r = await api('exportAttendance', { month });
      toast(`Saved ${r.rows} records to Drive: ${r.name}`, 'ok');
    });
    await load();
  };

  // ------------------------------------------------------------------ lifecycle
  VIEWS.lifecycle = async () => {
    content.innerHTML = head('Website 02 · Lifecycle', 'Internship / Employment Lifecycle', 'START opens attendance. END freezes the final attendance and enables certificates. Records are never deleted.') +
      `<div class="panel"><div class="hd"><div class="toolbar grow">
        <input class="search" id="lQ" placeholder="Search ID or name…">
        <select id="lStatus"><option value="">All statuses</option>${['APPROVED', 'ACTIVE', 'ON HOLD', 'COMPLETED', 'TERMINATED'].map((s) => `<option>${s}</option>`).join('')}</select>
      </div></div><div class="bd flush" id="lList"></div></div>`;
    const load = async () => {
      const r = await employees(true);
      const q = $('#lQ').value.toLowerCase(), st = $('#lStatus').value;
      const rows = r.rows.filter((e) => e.Status !== 'PENDING' && (!st || e.Status === st) && (!q || (e.EmployeeID + ' ' + e.FullName).toLowerCase().indexOf(q) >= 0));
      const today = A.todayISO();
      $('#lList').innerHTML = table([
        { label: 'Employee', html: (e) => empLink(e.EmployeeID, e.FullName) + `<div class="mono small muted">${esc(e.EmployeeID)}</div>` },
        { label: 'Programme', html: (e) => `${esc(e.Project)}<div class="small muted">${esc(e.EngagementType)}</div>` },
        { label: 'Planned', html: (e) => `<span class="nowrap small">${fmtDate(e.StartDate)} → ${fmtDate(e.EndDate)}</span>${e.Status === 'ACTIVE' && e.EndDate < today ? '<div class="small" style="color:var(--warn)">End date passed</div>' : ''}` },
        { label: 'Official', html: (e) => `<span class="nowrap small">${fmtDate(e.OfficialStartDate)} → ${fmtDate(e.OfficialEndDate)}</span>` },
        { label: 'Final %', html: (e) => pct(e.FinalAttendancePct) },
        { label: 'Status', html: (e) => badge(e.Status) },
        { label: 'Actions', html: (e) => `<div class="row" style="gap:6px">${lifecycleActions(e.Status).map((a) => `<button class="btn sm ${a.cls || ''}" data-lc="${a.id}" data-id="${esc(e.EmployeeID)}">${esc(a.label)}</button>`).join('')}</div>` }
      ], rows);
      $$('[data-lc]').forEach((b) => { b.onclick = () => lifecycleDialog(rows.find((e) => e.EmployeeID === b.dataset.id), b.dataset.lc, load); });
    };
    let t; $('#lQ').oninput = () => { clearTimeout(t); t = setTimeout(load, 250); };
    $('#lStatus').onchange = load;
    await load();
  };

  // ------------------------------------------------------------------ reports
  VIEWS.reports = async () => {
    const list = (await employees()).rows;
    const now = new Date();
    content.innerHTML = head('Website 02 · Analytics', 'Reports & Analytics', 'Employee-wise attendance using the same calculation as certificates: present-day equivalents ÷ applicable working days × 100.') +
      `<div class="panel"><div class="bd"><div class="grid c4">
        <label class="f"><span>Period</span><select id="rMode"><option value="all">Whole programme (final if ended)</option><option value="month">Month</option><option value="year">Year</option><option value="range">Custom dates</option></select></label>
        <label class="f" id="rMonthW"><span>Month</span><input type="month" id="rMonth" value="${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}"></label>
        <label class="f" id="rYearW"><span>Year</span><input type="number" id="rYear" value="${now.getFullYear()}"></label>
        <label class="f" id="rFromW"><span>From</span><input type="date" id="rFrom"></label>
        <label class="f" id="rToW"><span>To</span><input type="date" id="rTo"></label>
        <label class="f"><span>Employee ID or name</span><input id="rQ" list="rEmpDl" placeholder="All"><datalist id="rEmpDl">${list.map((e) => `<option value="${esc(e.EmployeeID)}">${esc(e.FullName)}</option>`).join('')}</datalist></label>
        <label class="f"><span>Department</span><select id="rDept"><option value="">All</option>${[...new Set(list.map((e) => e.Department))].filter(Boolean).sort().map((d) => `<option>${esc(d)}</option>`).join('')}</select></label>
        <label class="f"><span>Project</span><select id="rProj"><option value="">All</option>${[...new Set(list.map((e) => e.Project))].filter(Boolean).sort().map((d) => `<option>${esc(d)}</option>`).join('')}</select></label>
        <label class="f"><span>Status</span><select id="rStatus"><option value="">All</option>${['ACTIVE', 'ON HOLD', 'COMPLETED', 'TERMINATED'].map((s) => `<option>${s}</option>`).join('')}</select></label>
      </div><div class="row" style="margin-top:14px"><button class="btn primary" id="rRun">${icon('chart')} Run report</button><span class="grow"></span>
        <button class="btn" id="rCsv" disabled>${icon('download')} Excel (CSV)</button><button class="btn" id="rPdf" disabled>${icon('download')} PDF</button><button class="btn" id="rDrive" disabled>${icon('drive')} Save PDF to Drive</button></div></div></div>
      <div id="rOut" style="margin-top:16px"></div>`;
    const mode = () => $('#rMode').value;
    const sync = () => {
      $('#rMonthW').classList.toggle('hidden', mode() !== 'month'); $('#rYearW').classList.toggle('hidden', mode() !== 'year');
      $('#rFromW').classList.toggle('hidden', mode() !== 'range'); $('#rToW').classList.toggle('hidden', mode() !== 'range');
    };
    $('#rMode').onchange = sync; sync();
    let rep = null;
    const cols = [
      { label: 'Employee ID', key: 'employeeId' }, { label: 'Name', key: 'name' }, { label: 'Department', key: 'department' }, { label: 'Project', key: 'project' },
      { label: 'Status', key: 'status' }, { label: 'From', key: 'periodFrom' }, { label: 'To', key: 'periodTo' }, { label: 'Working days', key: 'totalWorkingDays' },
      { label: 'Present', key: 'presentDays' }, { label: 'Half days', key: 'halfDays' }, { label: 'Absent', key: 'absentDays' }, { label: 'Leave', key: 'leaveDays' },
      { label: 'Late', key: 'lateDays' }, { label: 'Attendance %', key: 'percentage' }, { label: 'Hours', key: 'totalHours' }, { label: 'Meets minimum', get: (r) => r.meetsMinimum ? 'YES' : 'NO' }
    ];
    const periodLabel = () => mode() === 'month' ? $('#rMonth').value : mode() === 'year' ? $('#rYear').value : mode() === 'range' ? `${$('#rFrom').value}_to_${$('#rTo').value}` : 'programme';
    const buildPdf = () => {
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      doc.setFontSize(15); doc.text('AWLRI Group of Research — Attendance Report', 14, 16);
      doc.setFontSize(9); doc.setTextColor(90);
      doc.text(`Period: ${rep.from ? fmtDate(rep.from) + ' to ' + fmtDate(rep.to) : 'Whole programme (final attendance where ended)'}   ·   Minimum required: ${rep.minimum}%   ·   Generated: ${rep.generatedAt}`, 14, 22);
      doc.autoTable({
        startY: 27, styles: { fontSize: 7.5, cellPadding: 1.6 }, headStyles: { fillColor: [76, 29, 149] },
        head: [['ID', 'Name', 'Department', 'Project', 'Status', 'Working', 'Present', 'Half', 'Absent', 'Leave', 'Late', '%', 'Hours']],
        body: rep.rows.map((r) => [r.employeeId, r.name, r.department, r.project, r.status, r.totalWorkingDays, r.presentDays, r.halfDays, r.absentDays, r.leaveDays, r.lateDays, r.percentage + '%', r.totalHours]),
        didParseCell: (d) => { if (d.section === 'body' && d.column.index === 11 && parseFloat(d.cell.raw) < rep.minimum) d.cell.styles.textColor = [200, 30, 30]; }
      });
      doc.setFontSize(7); doc.setTextColor(120);
      doc.text('Attendance % = (present days + 0.5 × half days) ÷ applicable working days × 100. Holidays and weekly offs are excluded; approved leave per policy.', 14, doc.internal.pageSize.getHeight() - 8);
      return 'data:application/pdf;base64,' + btoa(doc.output());
    };
    $('#rRun').onclick = () => busy($('#rRun'), async () => {
      const q = $('#rQ').value.trim();
      const p = { department: $('#rDept').value, project: $('#rProj').value, status: $('#rStatus').value };
      if (/^AWLRI-/i.test(q)) p.employeeId = q; else if (q) p.q = q;
      if (mode() === 'month') p.month = $('#rMonth').value;
      if (mode() === 'year') p.year = $('#rYear').value;
      if (mode() === 'range') { p.from = $('#rFrom').value; p.to = $('#rTo').value; }
      rep = await api('report', p);
      const avg = rep.rows.length ? (rep.rows.reduce((s, r) => s + r.percentage, 0) / rep.rows.length).toFixed(2) : 0;
      const below = rep.rows.filter((r) => !r.meetsMinimum).length;
      $('#rOut').innerHTML = `<div class="grid c4" style="margin-bottom:14px">${stat('People in report', rep.rows.length)}${stat('Average attendance', avg + '%', '', 'cyan')}${stat('Below minimum (' + rep.minimum + '%)', below, '', below ? 'bad' : 'ok')}${stat('Total hours', rep.rows.reduce((s, r) => s + r.totalHours, 0).toFixed(1))}</div>
        <div class="panel"><div class="bd flush">${table([
          { label: 'Employee', html: (r) => empLink(r.employeeId, r.name) + `<div class="mono small muted">${esc(r.employeeId)}</div>` },
          { label: 'Department', key: 'department' }, { label: 'Project', key: 'project' }, { label: 'Status', html: (r) => badge(r.status) + (r.final ? ' <span class="chip">final</span>' : '') },
          { label: 'Period', html: (r) => `<span class="small nowrap">${fmtDate(r.periodFrom)} → ${fmtDate(r.periodTo)}</span>` },
          { label: 'Working', key: 'totalWorkingDays', num: true }, { label: 'Present', key: 'presentDays', num: true }, { label: 'Half', key: 'halfDays', num: true },
          { label: 'Absent', key: 'absentDays', num: true }, { label: 'Leave', key: 'leaveDays', num: true }, { label: 'Hours', key: 'totalHours', num: true },
          { label: 'Attendance', html: (r) => `<div style="min-width:120px"><b>${r.percentage}%</b><div class="bar ${r.meetsMinimum ? 'ok' : 'bad'}"><i style="width:${Math.min(100, r.percentage)}%"></i></div></div>` }
        ], rep.rows, { empty: 'No employees match these filters (only started programmes are included).' })}</div></div>`;
      ['#rCsv', '#rPdf', '#rDrive'].forEach((s) => { $(s).disabled = !rep.rows.length; });
    });
    $('#rCsv').onclick = () => A.downloadText(A.toCSV(rep.rows, cols), `AWLRI_ATTENDANCE_REPORT_${periodLabel()}.csv`);
    $('#rPdf').onclick = () => A.downloadDataUrl(buildPdf(), `AWLRI_ATTENDANCE_REPORT_${periodLabel()}.pdf`);
    $('#rDrive').onclick = () => busy($('#rDrive'), async () => { const f = await api('saveReport', { name: `AWLRI_ATTENDANCE_REPORT_${periodLabel()}_${A.todayISO()}.pdf`, dataUrl: buildPdf() }); toast('Report saved to Drive / REPORTS.', 'ok'); window.open(f.url, '_blank'); });
  };

  // ------------------------------------------------------------------ drive
  VIEWS.drive = async () => {
    const d = await api('driveInfo');
    content.innerHTML = head('System · Storage', 'Google Drive Management', 'Everything is stored in the owner\'s Google Drive. Links open in Google Drive (sign in with the owner account).') +
      `<div class="grid c2"><div class="panel"><div class="hd"><h3>Folders</h3></div><div class="bd flush">${table([
        { label: 'Folder', html: (f) => `<span class="mono small">${esc(f.name)}</span>` }, { label: 'Files', html: (f) => f.files === null ? '' : esc(f.files), num: true },
        { label: '', html: (f) => `<a class="btn sm" target="_blank" rel="noopener" href="${esc(f.url)}">${icon('external')} Open</a>` }
      ], d.folders)}</div></div>
      <div class="panel"><div class="hd"><h3>Spreadsheets (database)</h3></div><div class="bd"><ul class="list-plain">${d.spreadsheets.map((s) => `<li style="align-items:flex-start"><div class="grow"><b>${esc(s.name)}</b><div class="small muted">${s.sheets.map(esc).join(' · ')}</div></div><a class="btn sm" target="_blank" rel="noopener" href="${esc(s.url)}">${icon('external')} Open</a></li>`).join('')}</ul>
        <div class="notice warn" style="margin-top:12px">Do not rename sheets or column headers, and avoid typing directly into the sheets. Use this system so every change is validated and logged.</div></div></div></div>`;
  };

  // ------------------------------------------------------------------ settings
  VIEWS.settings = async ([tab]) => {
    const cur = tab || 'general';
    content.innerHTML = head('System', 'System Settings', '') +
      `<div class="tabs">${[['general', 'Organisation & documents'], ['attendance', 'Attendance rules'], ['holidays', 'Holidays'], ['users', 'Users & roles'], ['audit', 'Audit log']].map(([k, l]) => `<button class="${k === cur ? 'active' : ''}" onclick="location.hash='#/settings/${k}'">${l}</button>`).join('')}</div><div id="sBody"></div>`;
    const body = $('#sBody');
    if (cur === 'general' || cur === 'attendance') {
      meta = null;
      const m = await getMeta();
      const s = m.settings;
      const inp = (k, label, hint = '', type = 'text') => `<label class="f"><span>${label}</span><input name="${k}" type="${type}" value="${esc(s[k])}">${hint ? `<span class="hint">${hint}</span>` : ''}</label>`;
      const sel = (k, label, opts, hint = '') => `<label class="f"><span>${label}</span><select name="${k}">${opts.map((o) => `<option value="${o[0]}" ${s[k] === o[0] ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select>${hint ? `<span class="hint">${hint}</span>` : ''}</label>`;
      const days = String(s.workingDays).split(',');
      body.innerHTML = cur === 'general' ? `<div class="panel"><div class="bd"><form id="sForm"><div class="grid c2">
          ${inp('orgName', 'Organisation name')}${inp('orgShort', 'Short name')}${inp('orgWebsite', 'Website')}${inp('timezone', 'Time zone', 'e.g. Asia/Kolkata. All attendance times use this zone.')}
          ${inp('signatoryName', 'Authorised signatory name')}${inp('signatoryTitle', 'Authorised signatory title')}
          ${inp('defaultReportingTo', 'Default reporting to (offer letters)')}${inp('reportingInfo', 'Reporting information (offer letters)')}
          ${inp('idPrefix', 'Employee ID prefix', 'IDs look like PREFIX-INT-2026-001')}${inp('offerPrefix', 'Offer letter number prefix')}${inp('certPrefix', 'Certificate number prefix')}
        </div><div class="row end" style="margin-top:16px"><button class="btn primary">Save settings</button></div></form></div></div>`
        : `<div class="panel"><div class="bd"><form id="sForm">
          <div class="form-section"><h3>Working days</h3><div class="row">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d, i) => `<label class="row small" style="gap:6px"><input type="checkbox" data-day="${i}" ${days.indexOf(String(i)) >= 0 ? 'checked' : ''}> ${d}</label>`).join('')}</div><span class="hint">Unchecked days are weekly holidays and never count as absent.</span></div>
          <div class="grid c3">
          ${inp('officeStartTime', 'Office start time', '', 'time')}${inp('lateGraceMinutes', 'Late after (minutes grace)', '', 'number')}
          ${sel('lateCountsAs', 'A late full day counts as', [['PRESENT', 'Present (flagged late)'], ['HALF_DAY', 'Half day']])}
          ${inp('fullDayHours', 'Hours for a full day', '', 'number')}${inp('halfDayHours', 'Hours for a half day', '', 'number')}
          ${sel('shortDayCountsAs', 'Less than half-day hours counts as', [['ABSENT', 'Absent'], ['HALF_DAY', 'Half day']])}
          ${sel('missingCheckoutCountsAs', 'Checked in but never checked out', [['HALF_DAY', 'Half day'], ['PRESENT', 'Present'], ['ABSENT', 'Absent']])}
          ${sel('leavePolicy', 'Approved leave', [['EXCLUDE', 'Excluded from working days'], ['PRESENT', 'Counted as present'], ['ABSENT', 'Counted as absent']])}
          ${inp('minAttendancePct', 'Minimum attendance for certificate (%)', '', 'number')}
          ${inp('minScanGapMinutes', 'Min. minutes between check-in and check-out', 'Blocks accidental double scans.', 'number')}
          ${sel('allowAttendanceOutsidePeriod', 'Allow attendance outside planned dates', [['NO', 'No'], ['YES', 'Yes']])}
          </div>
          <div class="notice" style="margin-top:14px">Formula: <b>Attendance % = (present days + 0.5 × half days) ÷ applicable working days × 100</b>. Applicable working days exclude weekly holidays and company holidays${s.leavePolicy === 'EXCLUDE' ? ' and approved leave' : ''}. Today counts only once the person has checked in. One calculation is used everywhere: profile, reports, END and certificates.</div>
          <div class="row end" style="margin-top:16px"><button class="btn primary">Save rules</button></div></form></div></div>`;
      $('#sForm').onsubmit = (ev) => {
        ev.preventDefault();
        const d = formData($('#sForm'));
        if (cur === 'attendance') {
          d.workingDays = $$('[data-day]').filter((c) => c.checked).map((c) => c.dataset.day).join(',');
          if (!d.workingDays) { toast('Choose at least one working day.', 'bad'); return; }
          if (d.officeStartTime) d.officeStartTime = d.officeStartTime.substring(0, 5);
        }
        busy($('#sForm button.primary'), async () => { meta = await api('saveSettings', { settings: d }); toast('Settings saved.', 'ok'); }).catch((e) => toast(e.message, 'bad'));
      };
    } else if (cur === 'holidays') {
      const load = async () => {
        const r = await api('listHolidays');
        body.innerHTML = `<div class="grid c2"><div class="panel"><div class="hd"><h3>Company holidays</h3></div><div class="bd flush">${table([
          { label: 'Date', html: (h) => fmtDate(h.date) }, { label: 'Holiday', key: 'name' }, { label: '', html: (h) => `<button class="btn sm ghost" data-rm="${esc(h.date)}">Remove</button>` }
        ], r.rows, { empty: 'No holidays configured.' })}</div></div>
        <div class="panel"><div class="hd"><h3>Add holiday</h3></div><div class="bd"><form id="hForm" class="stack"><label class="f"><span>Date</span><input type="date" name="date" required></label><label class="f"><span>Name</span><input name="name" required></label><button class="btn primary">Add holiday</button></form></div></div></div>`;
        $('#hForm').onsubmit = (ev) => { ev.preventDefault(); busy($('#hForm button'), async () => { await api('addHoliday', formData($('#hForm'))); toast('Holiday added.', 'ok'); load(); }).catch((e) => toast(e.message, 'bad')); };
        $$('[data-rm]').forEach((b) => { b.onclick = async () => { if (await confirmBox('Remove holiday', 'Remove ' + esc(fmtDate(b.dataset.rm)) + '? That date will count as a working day.', 'Remove', true)) { await api('removeHoliday', { date: b.dataset.rm }); load(); } }; });
      };
      await load();
    } else if (cur === 'users') {
      const load = async () => {
        const r = await api('listUsers');
        const staff = r.rows.filter((u) => u.Role !== 'EMPLOYEE');
        const emps = r.rows.filter((u) => u.Role === 'EMPLOYEE');
        const cols = [
          { label: 'Username', html: (u) => `<b>${esc(u.Username)}</b><div class="small muted">${esc(u.DisplayName)}</div>` },
          { label: 'Role', html: (u) => `<span class="chip">${esc(u.Role)}</span>` }, { label: 'Employee', html: (u) => u.EmployeeID ? `<span class="mono small">${esc(u.EmployeeID)}</span>` : '' },
          { label: 'Status', html: (u) => badge(u.Status) }, { label: 'Last sign-in', html: (u) => `<span class="small">${esc(u.LastLoginAt || 'never')}</span>` },
          { label: '', html: (u) => `<div class="row" style="gap:6px"><button class="btn sm" data-reset="${esc(u.UserID)}">Reset password</button>${u.Status === 'ACTIVE' ? `<button class="btn sm bad" data-st="DISABLED" data-u="${esc(u.UserID)}">Disable</button>` : (u.Status === 'DISABLED' ? `<button class="btn sm" data-st="ACTIVE" data-u="${esc(u.UserID)}">Enable</button>` : '')}</div>` }
        ];
        body.innerHTML = `<div class="grid" style="grid-template-columns:minmax(0,1fr) 340px;align-items:start">
          <div class="stack"><div class="panel"><div class="hd"><h3>Administrators & attendance operators</h3></div><div class="bd flush">${table(cols, staff)}</div></div>
          <div class="panel"><div class="hd"><h3>Employee / intern accounts</h3><span class="small muted">Created automatically at registration</span></div><div class="bd flush">${table(cols, emps, { empty: 'No employee accounts yet.' })}</div></div></div>
          <div class="panel"><div class="hd"><h3>Add staff user</h3></div><div class="bd"><form id="uForm" class="stack">
            <label class="f"><span>Username</span><input name="username" required placeholder="e.g. gate.operator"></label>
            <label class="f"><span>Display name</span><input name="displayName" required></label>
            <label class="f"><span>Role</span><select name="role"><option value="OPERATOR">Attendance operator (scan only)</option><option value="ADMIN">Administrator (full access)</option></select></label>
            <button class="btn primary">Create user</button>
            <div class="hint">A one-time temporary password is shown once. The user must change it at first sign-in.</div></form></div></div></div>`;
        if (window.matchMedia('(max-width: 1100px)').matches) body.firstElementChild.style.gridTemplateColumns = '1fr';
        const showTemp = (u, p) => modal({ title: 'Temporary password', body: `<p>Give these details to <b>${esc(u)}</b> privately. This password is shown only once.</p><div class="panel"><div class="bd"><div class="mono">Username: ${esc(u)}</div><div class="mono" style="font-size:20px;margin-top:6px">${esc(p)}</div></div></div>`, buttons: [{ label: 'Done', cls: 'primary' }] });
        $('#uForm').onsubmit = (ev) => { ev.preventDefault(); busy($('#uForm button'), async () => { const x = await api('createUser', formData($('#uForm'))); await load(); showTemp(x.username, x.temporaryPassword); }).catch((e) => toast(e.message, 'bad')); };
        $$('[data-reset]').forEach((b) => { b.onclick = async () => { if (!(await confirmBox('Reset password', 'Create a new temporary password for this user? Their current password stops working.', 'Reset'))) return; const x = await api('resetUserPassword', { userId: b.dataset.reset }); showTemp(x.username, x.temporaryPassword); }; });
        $$('[data-st]').forEach((b) => { b.onclick = async () => { await api('setUserStatus', { userId: b.dataset.u, status: b.dataset.st }).catch((e) => toast(e.message, 'bad')); load(); }; });
      };
      await load();
    } else if (cur === 'audit') {
      const r = await api('logs', { limit: 1000 });
      body.innerHTML = `<div class="panel"><div class="hd"><span class="grow muted small">${r.rows.length} most recent entries · stored in ADMIN_LOGS</span><button class="btn sm" id="lgCsv">${icon('download')} CSV</button></div><div class="bd flush">${table([
        { label: 'Time', html: (x) => `<span class="nowrap small">${esc(x.Timestamp)}</span>` }, { label: 'By', key: 'AdminID' }, { label: 'Action', html: (x) => `<span class="chip">${esc(x.Action)}</span>` },
        { label: 'Record', html: (x) => x.EmployeeID ? `<span class="mono small">${esc(x.EmployeeID)}</span>` : '' },
        { label: 'Previous', html: (x) => `<span class="small mono">${esc(String(x.PreviousValue).substring(0, 160))}</span>` }, { label: 'New', html: (x) => `<span class="small mono">${esc(String(x.NewValue).substring(0, 160))}</span>` }, { label: 'Note', key: 'Note' }
      ], r.rows)}</div></div>`;
      $('#lgCsv').onclick = () => A.downloadText(A.toCSV(r.rows, ['LogID', 'Timestamp', 'AdminID', 'Action', 'EmployeeID', 'PreviousValue', 'NewValue', 'Note'].map((k) => ({ label: k, key: k }))), `AWLRI_AUDIT_LOG_${A.todayISO()}.csv`);
    }
  };

  window.AWLRIAdmin = { mount, VIEWS, route };
})();
