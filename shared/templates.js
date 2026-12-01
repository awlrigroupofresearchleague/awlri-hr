/*
 * AWLRI document engine
 * ---------------------
 * Renders the ORIGINAL template images untouched and draws only the variable fields on top,
 * at coordinates measured in the template's own pixels. Coordinates, fonts, sizes, alignment,
 * line spacing, photo and QR placement are all editable in the Template Alignment panel and
 * saved to the backend (TEMPLATES sheet).
 *
 * Field types
 *   mask  : hides a sample placeholder printed on the template ("NAME", sample photo...).
 *           mode "heal"  = blend from surrounding pixels (smooth backgrounds)
 *           mode "clone" = copy the template's own texture from an offset (dx, dy)
 *           mode "fill"  = solid colour
 *   text  : rich text. {{key}} or {{key|upper}} placeholders, **bold** runs, \n line breaks.
 *           Auto-shrinks between size and minSize so it never leaves its box.
 *   image : employee photo (cover-fit)
 *   qr    : secure QR token
 */
(function () {
  'use strict';
  const ASSET = '../shared/assets/';

  const CERT_ACTION = {
    INTERNSHIP: 'successfully completed the Internship Programme',
    PROJECT: 'successfully completed the Project',
    COURSE: 'successfully completed the Course',
    TRAINING: 'successfully completed the Training Programme',
    PARTICIPATION: 'actively participated in the Programme'
  };

  const FONTS = ['Poppins', 'Montserrat', 'Roboto', 'Inter', 'Open Sans', 'Lato', 'Playfair Display', 'Great Vibes', 'Orbitron', 'Times New Roman', 'Arial'];

  const T = (o) => Object.assign({ type: 'text', visible: true, font: 'Poppins', size: 48, minSize: 20, weight: 400, boldWeight: 700,
    color: '#000000', align: 'left', valign: 'middle', lineHeight: 1.35, letterSpacing: 0, transform: 'none', wrap: false, maxLines: 1 }, o);

  const DEFAULTS = {
    idcard: {
      key: 'idcard', name: 'AWLRI ID Card', background: ASSET + 'template-idcard.png', width: 1845, height: 3137,
      pdf: { widthMm: 55, heightMm: 93.52 },
      fields: [
        { id: 'mask_idno', label: 'Hide sample "ID NO"', type: 'mask', mode: 'heal', x: 1370, y: 110, w: 220, h: 80, visible: true },
        { id: 'mask_name', label: 'Hide sample "NAME"', type: 'mask', mode: 'clone', x: 730, y: 1645, w: 390, h: 110, dx: 0, dy: 368, visible: true },
        { id: 'mask_desig', label: 'Hide sample "DESIGNATION"', type: 'mask', mode: 'clone', x: 640, y: 1798, w: 565, h: 90, dx: 0, dy: 184, visible: true },
        { id: 'mask_phone', label: 'Hide sample "PHONE"', type: 'mask', mode: 'heal', x: 70, y: 2955, w: 270, h: 72, visible: true },
        { id: 'photo', label: 'Photograph', type: 'image', source: 'photo', x: 550, y: 816, w: 745, h: 745, radius: 0, visible: true },
        T({ id: 'employeeId', label: 'Employee ID', text: '{{employeeId}}', x: 760, y: 108, w: 840, h: 84, size: 60, minSize: 30, weight: 600, color: '#FFDC87', align: 'right' }),
        T({ id: 'name', label: 'First + Last name', text: '{{firstName}} {{lastName}}', transform: 'upper', x: 140, y: 1640, w: 1565, h: 120, size: 112, minSize: 54, weight: 600, color: '#FFDC87', align: 'center' }),
        T({ id: 'designation', label: 'Designation', text: '{{designation}}', transform: 'upper', font: 'Roboto', x: 140, y: 1796, w: 1565, h: 90, size: 82, minSize: 40, weight: 400, color: '#FFDC87', align: 'center' }),
        { id: 'qr', label: 'QR code', type: 'qr', source: 'qr', x: 722, y: 2239, w: 360, h: 360, dark: '#0E1B2C', light: '#FFFFFF', margin: 2, radius: 18, visible: true },
        T({ id: 'phone', label: 'Phone number', text: '{{phone}}', x: 82, y: 2952, w: 1000, h: 78, size: 62, minSize: 34, weight: 600, color: '#FFDC87', align: 'left' })
      ]
    },
    offer: {
      key: 'offer', name: 'Offer Letter (AWLRI letterhead)', background: ASSET + 'template-letterhead.jpg', width: 2482, height: 3510,
      pdf: { widthMm: 210, heightMm: 297 },
      fields: [
        T({ id: 'ref', label: 'Offer letter number', text: 'Ref: **{{letterNumber}}**', font: 'Roboto', x: 255, y: 600, w: 1300, h: 60, size: 40, minSize: 28, color: '#1F2937', align: 'left' }),
        T({ id: 'date', label: 'Date of issue', text: 'Date: **{{issueDate}}**', font: 'Roboto', x: 1430, y: 600, w: 800, h: 60, size: 40, minSize: 28, color: '#1F2937', align: 'right' }),
        T({ id: 'title', label: 'Letter title', text: '{{offerTitle}}', font: 'Montserrat', x: 255, y: 720, w: 1975, h: 90, size: 62, minSize: 36, weight: 700, color: '#0B97B8', align: 'center', letterSpacing: 6 }),
        T({ id: 'body', label: 'Letter body', font: 'Roboto', x: 255, y: 860, w: 1975, h: 1760, size: 42, minSize: 30, color: '#1F2937', align: 'justify', valign: 'top', lineHeight: 1.55, wrap: true, maxLines: 60,
          text: 'To,\n**{{fullName}}**\n{{college}}\n{{email}}  |  {{phone}}\n\nDear {{firstName}},\n\n**Subject: Offer of {{engagementType}} as {{designation}}**\n\nWe are pleased to offer you the position of **{{designation}}** in the **{{department}}** department of {{orgName}} under the programme **{{project}}**.\n\nYour {{engagementLower}} will commence on **{{startDate}}** and conclude on **{{endDate}}**, a total duration of **{{duration}}**. Your AWLRI Employee ID is **{{employeeId}}**. Your official ID card will be issued on joining.\n\n**Reporting:** You will report to {{reportingTo}}. {{reportingInfo}}\n\nDuring this period you are expected to follow the organisation’s code of conduct, keep all research data and information confidential, and record your daily attendance by scanning your AWLRI ID card. Your certificate will be issued on successful completion, subject to satisfactory performance and a minimum attendance of {{minAttendance}}%.\n\nPlease sign and return a copy of this letter as a token of your acceptance. We look forward to working with you.' }),
        T({ id: 'signatory', label: 'Authorised signatory', font: 'Roboto', x: 255, y: 2660, w: 1000, h: 330, size: 40, minSize: 28, color: '#1F2937', align: 'left', valign: 'top', lineHeight: 1.5, wrap: true, maxLines: 6,
          text: 'For **{{orgName}}**\n\n\n**{{signatoryName}}**\n{{signatoryTitle}}' }),
        T({ id: 'accept', label: 'Candidate acceptance', font: 'Roboto', x: 1430, y: 2660, w: 800, h: 330, size: 40, minSize: 28, color: '#1F2937', align: 'right', valign: 'top', lineHeight: 1.5, wrap: true, maxLines: 6,
          text: 'Accepted by\n\n\n____________________\n**{{fullName}}**' })
      ]
    },
    certificate: {
      key: 'certificate', name: 'Certificate of Completion', background: ASSET + 'template-certificate.jpg', width: 3508, height: 2480,
      pdf: { widthMm: 297, heightMm: 209.97 },
      fields: [
        { id: 'mask_name', label: 'Hide sample "FIRST NAME LAST NAME"', type: 'mask', mode: 'heal', x: 235, y: 1280, w: 1515, h: 120, visible: true },
        T({ id: 'category', label: 'Certificate category', text: '{{categoryTitle}}', transform: 'upper', x: 245, y: 880, w: 2400, h: 80, size: 46, minSize: 30, weight: 600, color: '#1E7A5E', letterSpacing: 7 }),
        T({ id: 'name', label: 'First + Last name', text: '**{{firstName}}** {{lastName}}', transform: 'upper', x: 245, y: 1270, w: 2450, h: 140, size: 125, minSize: 64, weight: 400, boldWeight: 700, color: '#111111', align: 'left' }),
        T({ id: 'appreciation', label: 'Appreciation text', x: 245, y: 1460, w: 2430, h: 380, size: 52, minSize: 34, color: '#2B2B2B', align: 'left', valign: 'top', lineHeight: 1.5, wrap: true, maxLines: 6,
          text: 'This is to appreciate and certify that **{{firstName}} {{lastName}}** has {{actionPhrase}} in **{{project}}** at {{orgName}} for the period from **{{startDate}}** to **{{endDate}}**, with an attendance percentage of **{{attendancePct}}%**.' }),
        T({ id: 'meta', label: 'Certificate no. / ID / issue date', text: 'Certificate No: **{{certificateNumber}}**     Employee ID: **{{employeeId}}**     Issue Date: **{{issueDate}}**', x: 245, y: 2365, w: 2600, h: 70, size: 36, minSize: 24, color: '#4B5563', align: 'left' })
      ]
    }
  };

  const SAMPLES = {
    short: { employeeId: 'AWLRI-INT-2026-001', firstName: 'Priya', lastName: 'Raman', fullName: 'Priya Raman', phone: '+91 98765 43210',
      email: 'priya@example.com', college: 'Anna University, Chennai', department: 'Research & Development', designation: 'Research Intern',
      project: 'AI Crop Monitoring', engagementType: 'Internship', startDate: '02 Nov 2026', endDate: '31 Jan 2027', duration: '3 months (91 days)',
      reportingTo: 'Project Coordinator, AWLRI Group of Research', reportingInfo: 'Please report at 09:30 AM on your start date with this letter and a government photo ID.',
      signatoryName: 'MUGILAN SURESHPANDI', signatoryTitle: 'Managing Director', orgName: 'AWLRI Group of Research', minAttendance: '75',
      attendancePct: '92.5', letterNumber: 'AWLRI/OL/2026/0001', issueDate: '01 Dec 2026', certificateNumber: 'AWLRI/CERT/2026/0001',
      category: 'INTERNSHIP', categoryTitle: 'Internship Completion Certificate', qr: 'AWLRI1:0123456789abcdef0123456789abcdef', photo: '' },
    long: { employeeId: 'AWLRI-EMP-2026-128', firstName: 'Venkataraghavan', lastName: 'Subramaniyapuram Krishnamoorthy',
      fullName: 'Venkataraghavan Subramaniyapuram Krishnamoorthy', phone: '+91 91234 56789', email: 'venkataraghavan.krishnamoorthy@example.com',
      college: 'Indian Institute of Information Technology, Design and Manufacturing, Kancheepuram', department: 'Advanced Materials Research',
      designation: 'Senior Research and Development Engineer', project: 'Sustainable Water Purification using Graphene Nanocomposites',
      engagementType: 'Full-time Employment', startDate: '15 Jan 2026', endDate: '14 Jan 2027', duration: '12 months (365 days)',
      category: 'PROJECT', categoryTitle: 'Project Completion Certificate', attendancePct: '100' }
  };

  // ------------------------------------------------------------------ helpers
  const imgCache = {};
  function loadImage(src) {
    if (!src) return Promise.resolve(null);
    if (imgCache[src]) return imgCache[src];
    imgCache[src] = new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => { delete imgCache[src]; reject(new Error('Could not load image ' + (src.length > 80 ? src.substring(0, 40) + '…' : src))); };
      im.src = src;
    });
    return imgCache[src];
  }

  function merge(def, saved) {
    if (!saved || !saved.fields) return JSON.parse(JSON.stringify(def));
    const out = JSON.parse(JSON.stringify(def));
    out.pdf = Object.assign({}, def.pdf, saved.pdf || {});
    const savedById = {};
    saved.fields.forEach((f) => { savedById[f.id] = f; });
    out.fields = def.fields.map((f) => Object.assign({}, f, savedById[f.id] || {}));
    saved.fields.forEach((f) => { if (!def.fields.some((d) => d.id === f.id)) out.fields.push(f); });
    if (saved.order) out.fields.sort((a, b) => saved.order.indexOf(a.id) - saved.order.indexOf(b.id));
    return out;
  }

  function enrich(data, key) {
    const d = Object.assign({}, SAMPLES.short, { photo: '' }, data || {});
    const type = d.engagementType || '';
    d.engagementLower = /employment/i.test(type) ? 'employment' : type.toLowerCase().replace('project trainee', 'project traineeship');
    d.offerTitle = /employment/i.test(type) ? 'OFFER OF EMPLOYMENT' : (type === 'Internship' ? 'INTERNSHIP OFFER LETTER' : 'OFFER LETTER');
    d.actionPhrase = CERT_ACTION[d.category] || CERT_ACTION.INTERNSHIP;
    d.fullName = d.fullName || (d.firstName + ' ' + d.lastName);
    return d;
  }

  function fill(text, data, transform) {
    const out = String(text || '').replace(/\{\{\s*([a-zA-Z0-9_]+)(\|upper|\|lower)?\s*\}\}/g, (m, k, f) => {
      let v = data[k] === undefined || data[k] === null ? '' : String(data[k]);
      v = v.replace(/\*\*/g, '');
      if (f === '|upper') v = v.toUpperCase();
      if (f === '|lower') v = v.toLowerCase();
      return v;
    });
    return applyTransform(out, transform);
  }
  function applyTransform(s, t) {
    if (t === 'upper') return s.toUpperCase();
    if (t === 'lower') return s.toLowerCase();
    if (t === 'title') return s.replace(/\b\w/g, (c) => c.toUpperCase());
    return s;
  }

  /** "**a** b\nc" -> [[{t:'a',b:true},{t:' b',b:false}],[{t:'c',b:false}]] */
  function parseRich(s) {
    return s.split('\n').map((line) => {
      const runs = [];
      line.split('**').forEach((part, i) => { if (part) runs.push({ t: part, b: i % 2 === 1 }); });
      return runs;
    });
  }

  function fontStr(f, size, bold) {
    const fam = /\s/.test(f.font) ? `"${f.font}"` : f.font;
    return `${f.italic ? 'italic ' : ''}${bold ? (f.boldWeight || 700) : (f.weight || 400)} ${size}px ${fam}, sans-serif`;
  }

  function setSpacing(ctx, px) { if ('letterSpacing' in ctx) ctx.letterSpacing = (px || 0) + 'px'; }

  /** Lay out rich text into lines of words at a given size. */
  function layout(ctx, f, paras, size) {
    const sp = (f.letterSpacing || 0);
    setSpacing(ctx, sp);
    const measure = (t, b) => { ctx.font = fontStr(f, size, b); return ctx.measureText(t).width; };
    const lines = [];
    paras.forEach((runs) => {
      if (!runs.length) { lines.push({ words: [], width: 0, paraEnd: true }); return; }
      // words with style, preserving which words are attached (no space between runs)
      const words = [];
      runs.forEach((r) => {
        const parts = r.t.split(/( +)/);
        parts.forEach((p) => {
          if (p === '') return;
          if (/^ +$/.test(p)) { words.push({ space: true, t: p, b: r.b }); return; }
          words.push({ t: p, b: r.b });
        });
      });
      words.forEach((w) => { w.w = measure(w.t, w.b); });
      if (!f.wrap) {
        const w = words.reduce((s, x) => s + x.w, 0);
        lines.push({ words, width: w, paraEnd: true });
        return;
      }
      let cur = [], curW = 0;
      const flush = (end) => {
        while (cur.length && cur[cur.length - 1].space) { curW -= cur[cur.length - 1].w; cur.pop(); }
        lines.push({ words: cur, width: curW, paraEnd: end });
        cur = []; curW = 0;
      };
      words.forEach((w) => {
        if (w.space && !cur.length) return;
        if (!w.space && curW + w.w > f.w && cur.length) flush(false);
        if (w.space && !cur.length) return;
        cur.push(w); curW += w.w;
      });
      flush(true);
    });
    return lines;
  }

  function capHeight(ctx, f, size) {
    ctx.font = fontStr(f, size, false);
    const m = ctx.measureText('H');
    return m.actualBoundingBoxAscent || size * 0.72;
  }

  function fitText(ctx, f, text) {
    const paras = parseRich(text);
    let size = f.size;
    const min = Math.max(4, f.minSize || f.size);
    let lines, blockH, cap, gap;
    for (; ;) {
      lines = layout(ctx, f, paras, size);
      cap = capHeight(ctx, f, size);
      gap = size * (f.lineHeight || 1.3);
      blockH = cap + (lines.length - 1) * gap + size * 0.22;
      const widest = Math.max(0, ...lines.map((l) => l.width));
      const fits = widest <= f.w + 0.5 && blockH <= f.h + 0.5 && lines.length <= Math.max(1, f.maxLines || 1);
      if (fits || size <= min) break;
      size = Math.max(min, Math.floor(size * 0.97));
    }
    return { lines, size, cap, gap, blockH, overflow: Math.max(0, ...lines.map((l) => l.width)) > f.w + 0.5 || blockH > f.h + 0.5 || lines.length > Math.max(1, f.maxLines || 1) };
  }

  function drawText(ctx, f, data) {
    const text = fill(f.text, data, f.transform);
    const r = fitText(ctx, f, text);
    let top;
    if (f.valign === 'top') top = f.y;
    else if (f.valign === 'bottom') top = f.y + f.h - r.blockH;
    else top = f.y + (f.h - (r.cap + (r.lines.length - 1) * r.gap)) / 2;
    ctx.fillStyle = f.color || '#000';
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    setSpacing(ctx, f.letterSpacing || 0);
    r.lines.forEach((line, i) => {
      const baseline = top + r.cap + i * r.gap;
      let x = f.x;
      let extra = 0;
      const spaces = line.words.filter((w) => w.space).length;
      if (f.align === 'center') x = f.x + (f.w - line.width) / 2;
      else if (f.align === 'right') x = f.x + f.w - line.width;
      else if (f.align === 'justify' && !line.paraEnd && spaces) extra = (f.w - line.width) / spaces;
      line.words.forEach((w) => {
        if (w.space) { x += w.w + extra; return; }
        ctx.font = fontStr(f, r.size, w.b);
        ctx.fillText(w.t, x, baseline);
        x += w.w;
      });
    });
    setSpacing(ctx, 0);
    return r;
  }

  function drawMask(ctx, f, bg) {
    const x = Math.round(f.x), y = Math.round(f.y), w = Math.round(f.w), h = Math.round(f.h);
    if (w <= 0 || h <= 0) return;
    if (f.mode === 'fill') { ctx.fillStyle = f.color || '#000'; ctx.fillRect(x, y, w, h); return; }
    if (f.mode === 'clone') {
      ctx.drawImage(bg, x + (f.dx || 0), y + (f.dy || 0), w, h, x, y, w, h);
      return;
    }
    // heal: bilinear blend of the pixels that surround the box (sampled from the untouched template)
    const W = ctx.canvas.width, H = ctx.canvas.height;
    const x0 = Math.max(1, x), y0 = Math.max(1, y), x1 = Math.min(W - 1, x + w), y1 = Math.min(H - 1, y + h);
    const ww = x1 - x0, hh = y1 - y0;
    if (ww <= 0 || hh <= 0) return;
    const src = ctx.getImageData(x0 - 1, y0 - 1, ww + 2, hh + 2);
    const S = src.data, SW = ww + 2;
    const px = (i, j) => { const o = (j * SW + i) * 4; return [S[o], S[o + 1], S[o + 2]]; };
    const out = ctx.createImageData(ww, hh);
    const O = out.data;
    for (let j = 0; j < hh; j++) {
      const L = px(0, j + 1), R = px(ww + 1, j + 1);
      const v = (j + 1) / (hh + 1);
      for (let i = 0; i < ww; i++) {
        const u = (i + 1) / (ww + 1);
        const T = px(i + 1, 0), B = px(i + 1, hh + 1);
        const o = (j * ww + i) * 4;
        for (let c = 0; c < 3; c++) {
          O[o + c] = ((L[c] * (1 - u) + R[c] * u) + (T[c] * (1 - v) + B[c] * v)) / 2;
        }
        O[o + 3] = 255;
      }
    }
    ctx.putImageData(out, x0, y0);
  }

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r || 0, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  async function drawImageField(ctx, f, data) {
    const src = data[f.source || 'photo'];
    ctx.save();
    roundRect(ctx, f.x, f.y, f.w, f.h, f.radius || 0);
    ctx.clip();
    if (!src) {
      ctx.fillStyle = '#1b2a40'; ctx.fillRect(f.x, f.y, f.w, f.h);
      ctx.fillStyle = '#6b7c99'; ctx.font = `600 ${Math.round(f.w / 9)}px Poppins, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('PHOTO', f.x + f.w / 2, f.y + f.h / 2);
    } else {
      const im = await loadImage(src);
      const s = Math.max(f.w / im.width, f.h / im.height);
      const dw = im.width * s, dh = im.height * s;
      const fx = f.focusX === undefined ? 0.5 : f.focusX, fy = f.focusY === undefined ? 0.3 : f.focusY;
      ctx.drawImage(im, f.x + (f.w - dw) * fx, f.y + (f.h - dh) * fy, dw, dh);
    }
    ctx.restore();
  }

  function drawQr(ctx, f, data) {
    const text = data[f.source || 'qr'] || 'AWLRI1:00000000000000000000000000000000';
    if (typeof qrcode !== 'function') throw new Error('QR library not loaded');
    const q = qrcode(0, 'M');
    q.addData(text);
    q.make();
    const n = q.getModuleCount();
    const m = f.margin === undefined ? 2 : f.margin;
    const cell = Math.min(f.w, f.h) / (n + m * 2);
    ctx.save();
    ctx.fillStyle = f.light || '#fff';
    roundRect(ctx, f.x, f.y, f.w, f.h, f.radius || 0);
    ctx.fill();
    ctx.fillStyle = f.dark || '#000';
    const ox = f.x + (f.w - cell * n) / 2, oy = f.y + (f.h - cell * n) / 2;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      if (q.isDark(r, c)) ctx.fillRect(Math.floor(ox + c * cell), Math.floor(oy + r * cell), Math.ceil(cell), Math.ceil(cell));
    }
    ctx.restore();
  }

  async function ensureFonts(cfg) {
    if (!document.fonts || !document.fonts.load) return;
    const wanted = new Set();
    cfg.fields.forEach((f) => {
      if (f.type !== 'text') return;
      wanted.add(`${f.weight || 400} 40px "${f.font}"`);
      wanted.add(`${f.boldWeight || 700} 40px "${f.font}"`);
    });
    wanted.add('600 40px "Poppins"');
    await Promise.all(Array.from(wanted).map((s) => document.fonts.load(s).catch(() => null)));
  }

  /**
   * Render a template. Returns {canvas, overflow:[fieldIds]}.
   * opts.guides = true draws field boxes (editor only), opts.selected = field id
   */
  async function render(cfg, rawData, opts = {}) {
    const data = enrich(rawData, cfg.key);
    const bg = await loadImage(cfg.background);
    await ensureFonts(cfg);
    const canvas = opts.canvas || document.createElement('canvas');
    canvas.width = cfg.width; canvas.height = cfg.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.clearRect(0, 0, cfg.width, cfg.height);
    ctx.drawImage(bg, 0, 0, cfg.width, cfg.height);
    const overflow = [];
    // masks first so they always sample the untouched template
    for (const f of cfg.fields) if (f.visible !== false && f.type === 'mask') drawMask(ctx, f, bg);
    for (const f of cfg.fields) {
      if (f.visible === false || f.type === 'mask') continue;
      if (f.type === 'text') { const r = drawText(ctx, f, data); if (r.overflow) overflow.push(f.id); }
      else if (f.type === 'image') await drawImageField(ctx, f, data);
      else if (f.type === 'qr') drawQr(ctx, f, data);
    }
    if (opts.guides) {
      const lw = Math.max(2, cfg.width / 600);
      cfg.fields.forEach((f) => {
        if (f.visible === false) return;
        const sel = f.id === opts.selected;
        ctx.save();
        ctx.lineWidth = sel ? lw * 2 : lw;
        ctx.setLineDash(f.type === 'mask' ? [lw * 4, lw * 3] : []);
        ctx.strokeStyle = sel ? '#e879f9' : (overflow.indexOf(f.id) >= 0 ? '#ef4444' : (f.type === 'mask' ? 'rgba(56,217,245,.8)' : 'rgba(168,85,247,.9)'));
        ctx.strokeRect(f.x, f.y, f.w, f.h);
        if (sel) { ctx.fillStyle = 'rgba(232,121,249,.10)'; ctx.fillRect(f.x, f.y, f.w, f.h); }
        ctx.restore();
      });
    }
    return { canvas, overflow };
  }

  // ------------------------------------------------------------------ export
  function pdfFromCanvas(canvas, cfg, opts = {}) {
    const { jsPDF } = window.jspdf;
    const w = cfg.pdf.widthMm, h = cfg.pdf.heightMm;
    const img = canvas.toDataURL('image/jpeg', opts.quality || 0.93);
    if (opts.print) {
      // print-ready: true size on A4 with crop marks
      const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: w > h ? 'landscape' : 'portrait', compress: true });
      const pw = doc.internal.pageSize.getWidth(), ph = doc.internal.pageSize.getHeight();
      const copies = opts.copies || 1;
      const gapX = 12;
      const totalW = copies * w + (copies - 1) * gapX;
      let x0 = (pw - totalW) / 2; const y = (ph - h) / 2;
      doc.setDrawColor(0); doc.setLineWidth(0.15);
      for (let i = 0; i < copies; i++) {
        const x = x0 + i * (w + gapX);
        doc.addImage(img, 'JPEG', x, y, w, h, undefined, 'FAST');
        const L = 5, G = 2;
        [[x, y], [x + w, y], [x, y + h], [x + w, y + h]].forEach(([cx, cy]) => {
          const sx = cx === x ? -1 : 1, sy = cy === y ? -1 : 1;
          doc.line(cx + sx * G, cy, cx + sx * (G + L), cy);
          doc.line(cx, cy + sy * G, cx, cy + sy * (G + L));
        });
      }
      doc.setFontSize(7); doc.setTextColor(120);
      doc.text(`${cfg.name} - print at 100% (actual size ${w} x ${h} mm). Cut along the crop marks.`, pw / 2, ph - 8, { align: 'center' });
      return 'data:application/pdf;base64,' + btoa(doc.output());
    }
    const doc = new jsPDF({ unit: 'mm', format: [w, h], orientation: w > h ? 'landscape' : 'portrait', compress: true });
    doc.addImage(img, 'JPEG', 0, 0, w, h, undefined, 'FAST');
    if (opts.title) doc.setProperties({ title: opts.title, author: 'AWLRI Group of Research', creator: 'AWLRI HR System' });
    return 'data:application/pdf;base64,' + btoa(doc.output());
  }

  // ------------------------------------------------------------------ config storage
  let savedConfigs = null;
  async function loadConfigs(force) {
    if (savedConfigs && !force) return savedConfigs;
    const r = await AWLRI.api('getTemplates', {});
    savedConfigs = {};
    Object.keys(DEFAULTS).forEach((k) => { savedConfigs[k] = merge(DEFAULTS[k], r.templates[k] && r.templates[k].config); });
    return savedConfigs;
  }
  async function getConfig(key) { return (await loadConfigs())[key]; }
  async function saveConfig(key, cfg) {
    const slim = { pdf: cfg.pdf, order: cfg.fields.map((f) => f.id), fields: cfg.fields };
    await AWLRI.api('saveTemplate', { key, config: slim });
    savedConfigs = null;
  }
  async function resetConfig(key) { await AWLRI.api('resetTemplate', { key }); savedConfigs = null; }

  window.AWLRIDocs = { DEFAULTS, SAMPLES, FONTS, render, pdfFromCanvas, loadConfigs, getConfig, saveConfig, resetConfig, merge, enrich, loadImage };
})();
