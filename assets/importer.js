/* Reads files a practice or clearinghouse exports, and turns them into Ledgerline records.
   - Claims CSV from a practice management system: columns are mapped to Ledgerline fields.
   - 835 electronic remittance (X12): parsed directly, no mapping needed.
   Nothing is sent anywhere: files are read in the browser and saved in this browser only. */
window.IMPORTER = (() => {
  // ---------- CSV (RFC 4180: quotes, escaped quotes, commas and line breaks inside quotes) ----------
  function parseCSV(text) {
    text = text.replace(/^﻿/, '');
    const delim = [',', '\t', ';', '|'].map(d => [d, (text.split('\n')[0].match(new RegExp('\\' + d, 'g')) || []).length]).sort((a, b) => b[1] - a[1])[0][0];
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += ch;
      } else if (ch === '"') q = true;
      else if (ch === delim) { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); cell = '';
        if (row.some(c => c.trim() !== '')) rows.push(row);
        row = [];
      } else cell += ch;
    }
    row.push(cell); if (row.some(c => c.trim() !== '')) rows.push(row);
    const headers = (rows.shift() || []).map(h => h.trim());
    return { headers, rows: rows.map(r => headers.map((_, i) => (r[i] ?? '').trim())) };
  }

  // ---------- Field definitions and header guessing ----------
  const FIELDS = [
    { k: 'claim',    label: 'Claim number',      req: true,  match: /^(claim|clm|claim.?(no|num|number|id|#)|encounter.?id|ticket)/i },
    { k: 'dos',      label: 'Date of service',   req: true,  match: /(dos|date.?of.?service|service.?date|svc.?date|from.?date|dos.?from)/i },
    { k: 'payer',    label: 'Payer',             req: true,  match: /(payer|payor|insurance|ins.?name|carrier|plan)/i },
    { k: 'billed',   label: 'Billed amount',     req: true,  match: /(billed|charge|chg|amount.?billed|total.?charge)/i },
    { k: 'patient',  label: 'Patient name',      req: false, match: /(patient|pt.?name|member.?name|^name$)/i },
    { k: 'cpt',      label: 'CPT code',          req: false, match: /(cpt|proc|hcpcs|procedure)/i },
    { k: 'provider', label: 'Rendering provider', req: false, match: /(provider|rendering|physician|doctor|clinician)/i },
    { k: 'status',   label: 'Claim status',      req: false, match: /(status|state)/i },
    { k: 'code',     label: 'Denial code',       req: false, match: /(denial|carc|reason|adj.?code|remark)/i },
    { k: 'deniedOn', label: 'Denial date',       req: false, match: /(denied.?(on|date)|denial.?date|remit.?date)/i },
    { k: 'paid',     label: 'Paid amount',       req: false, match: /(^paid|paid.?amount|payment|ins.?paid|amt.?paid)/i },
    { k: 'expected', label: 'Expected (contract)', req: false, match: /(expected|contract|allowed|fee.?schedule)/i },
    { k: 'ptBal',    label: 'Patient balance',   req: false, match: /(patient.?(bal|resp|due)|pt.?bal|pt.?resp|bal.?due)/i },
  ];
  // Pick the most likely field for each column; each field is used once, most specific patterns first.
  function guessMapping(headers, saved) {
    const map = {}, used = new Set();
    headers.forEach(h => { if (saved && saved[h] !== undefined) { map[h] = saved[h]; if (saved[h]) used.add(saved[h]); } });
    const order = ['deniedOn', 'ptBal', 'expected', 'paid', 'code', 'claim', 'dos', 'payer', 'billed', 'patient', 'cpt', 'provider', 'status'];
    order.forEach(k => {
      if (used.has(k)) return;
      const f = FIELDS.find(x => x.k === k);
      const h = headers.find(h => map[h] === undefined && f.match.test(h.replace(/[_\-.]/g, ' ')));
      if (h) { map[h] = k; used.add(k); }
    });
    headers.forEach(h => { if (map[h] === undefined) map[h] = ''; });
    return map;
  }

  // ---------- Values ----------
  const pad = n => String(n).padStart(2, '0');
  function parseDate(v) {
    v = String(v || '').trim(); if (!v) return null;
    let y, m, d, x;
    if ((x = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) [, y, m, d] = x;
    else if ((x = v.match(/^(\d{4})(\d{2})(\d{2})$/))) [, y, m, d] = x;
    else if ((x = v.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/))) { [, m, d, y] = x; if (y.length === 2) y = (+y > 50 ? '19' : '20') + y; }
    else return null;
    y = +y; m = +m; d = +d;
    const dt = new Date(y, m - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
    return `${y}-${pad(m)}-${pad(d)}`;
  }
  function parseMoney(v) {
    v = String(v ?? '').trim(); if (!v) return null;
    const neg = /^\(.*\)$/.test(v) || v.startsWith('-');
    const n = Number(v.replace(/[^0-9.]/g, ''));
    return Number.isFinite(n) && /\d/.test(v) ? (neg ? -n : n) : NaN;
  }
  function normCode(v) {
    v = String(v || '').toUpperCase().replace(/\s+/g, '');
    const x = v.match(/^(CO|PR|OA|PI|CR)?-?([A-Z]?\d{1,3}|[A-Z]\d{1,2})$/);
    if (!x) return v || null;
    return `${x[1] || 'CO'}-${x[2]}`;
  }
  function normStatus(v, rec) {
    v = String(v || '').toLowerCase();
    if (/den/.test(v)) return 'denied';
    if (/rej/.test(v)) return 'rejected';
    if (/partial/.test(v)) return 'paid';
    if (/paid|closed|settled/.test(v)) return 'paid';
    if (/open|pend|submit|billed|process|new|hold/.test(v)) return 'open';
    if (rec.code && !(rec.paid > 0)) return 'denied';
    if (rec.paid > 0) return 'paid';
    return 'open';
  }

  // Turn mapped CSV rows into claim records, with a reason for every skipped row.
  function normalizeClaims(parsed, mapping) {
    const col = k => parsed.headers.findIndex(h => mapping[h] === k);
    const idx = Object.fromEntries(FIELDS.map(f => [f.k, col(f.k)]));
    const missing = FIELDS.filter(f => f.req && idx[f.k] < 0).map(f => f.label);
    const good = [], bad = [], seen = new Set();
    parsed.rows.forEach((r, i) => {
      const g = k => idx[k] >= 0 ? r[idx[k]] : '';
      const rec = { claim: g('claim'), patient: g('patient'), cpt: g('cpt').split(/[^0-9A-Z]/i)[0] || '', provider: g('provider'), payer: g('payer'),
        dos: parseDate(g('dos')), billed: parseMoney(g('billed')), paid: parseMoney(g('paid')), expected: parseMoney(g('expected')), ptBal: parseMoney(g('ptBal')),
        code: normCode(g('code')), deniedOn: parseDate(g('deniedOn')) };
      const why = [];
      if (!rec.claim) why.push('no claim number');
      else if (seen.has(rec.claim + '|' + rec.cpt)) why.push('duplicate of an earlier row');
      if (!rec.dos) why.push(g('dos') ? `date “${g('dos')}” not recognized` : 'no date of service');
      if (!rec.payer) why.push('no payer');
      if (rec.billed == null || Number.isNaN(rec.billed)) why.push(g('billed') ? `amount “${g('billed')}” not recognized` : 'no billed amount');
      ['paid', 'expected', 'ptBal'].forEach(k => { if (Number.isNaN(rec[k])) rec[k] = null; });
      if (why.length) return bad.push({ row: i + 2, why: why.join(', '), claim: rec.claim });
      seen.add(rec.claim + '|' + rec.cpt);
      rec.status = normStatus(g('status'), rec);
      good.push(rec);
    });
    return { good, bad, missing };
  }

  // ---------- 835 electronic remittance ----------
  function is835(text) { return /^\s*ISA/.test(text) && /CLP[*|^~]/.test(text); }
  function parse835(text) {
    text = text.replace(/^\s+/, '');
    const el = text[3], seg = /~/.test(text) ? '~' : '\n';
    const sub = text.split(seg)[0].split(el)[16]?.trim()[0] || ':';
    const segs = text.split(seg).map(s => s.replace(/[\r\n]/g, '').trim()).filter(Boolean).map(s => s.split(el));
    const out = { payments: [], errors: [] };
    let pay = null, clp = null, svc = null, n1 = null;
    const amt = v => Math.round(Number(v || 0) * 100) / 100;
    const cas = (s, target) => { for (let i = 2; i + 1 < s.length; i += 3) if (s[i]) target.push({ group: s[1], code: s[i], amount: amt(s[i + 1]) }); };
    for (const s of segs) {
      const id = s[0];
      if (id === 'ST' && s[1] === '835') { pay = { amount: 0, method: '', date: null, trace: '', payer: '', payee: '', claims: [] }; out.payments.push(pay); }
      if (!pay) continue;
      if (id === 'BPR') { pay.amount = amt(s[2]); pay.method = s[4] === 'CHK' ? 'Check' : 'EFT'; pay.date = parseDate(s[16]); }
      else if (id === 'TRN') pay.trace = s[2] || '';
      else if (id === 'N1') { n1 = s[1]; if (s[1] === 'PR') pay.payer = s[2] || ''; if (s[1] === 'PE') pay.payee = s[2] || ''; }
      else if (id === 'CLP') { clp = { claim: s[1], status: s[2], billed: amt(s[3]), paid: amt(s[4]), pr: amt(s[5]), patient: '', dos: null, cas: [], lines: [] }; pay.claims.push(clp); svc = null; }
      else if (id === 'NM1' && clp && s[1] === 'QC') clp.patient = [s[4], s[3]].filter(Boolean).join(' ');
      else if (id === 'DTM' && clp && (s[1] === '232' || s[1] === '472' || s[1] === '050')) { const d = parseDate(s[2]); if (d && (!clp.dos || s[1] !== '050')) clp.dos = d; }
      else if (id === 'SVC' && clp) { svc = { cpt: (s[1] || '').split(sub)[1] || s[1], billed: amt(s[2]), paid: amt(s[3]), cas: [] }; clp.lines.push(svc); }
      else if (id === 'CAS' && clp) cas(s, svc ? svc.cas : clp.cas);
      else if (id === 'SE') { pay = null; clp = null; svc = null; }
    }
    if (!out.payments.length) out.errors.push('No 835 transaction (ST*835) found in this file.');
    out.payments.forEach(p => { if (!p.claims.length) out.errors.push(`Payment ${p.trace || ''} has no claims.`); });
    return out;
  }

  // Summarize one 835 claim: what the payer adjusted and why.
  function claim835(c) {
    const all = [...c.cas, ...c.lines.flatMap(l => l.cas)];
    const co = all.filter(a => a.group === 'CO' || a.group === 'OA' || a.group === 'PI');
    const pr = all.filter(a => a.group === 'PR').reduce((a, x) => a + x.amount, 0) || c.pr || 0;
    const contractual = co.filter(a => a.code === '45').reduce((a, x) => a + x.amount, 0);
    const denialAdj = co.filter(a => a.code !== '45').sort((a, b) => b.amount - a.amount)[0];
    const denied = c.status === '4' || (c.paid === 0 && denialAdj && denialAdj.amount > 0);
    const allowed = Math.max(0, c.billed - contractual - (denied ? 0 : co.filter(a => a.code !== '45').reduce((a, x) => a + x.amount, 0)));
    return { denied, code: denialAdj ? `${denialAdj.group}-${denialAdj.code}` : null, allowed: Math.round(allowed * 100) / 100, pr: Math.round(pr * 100) / 100,
      adj: denied && denialAdj ? `${denialAdj.group}-${denialAdj.code} denied` : pr ? `PR ${moneyStr(pr)} patient share` : 'CO-45 contractual', cpt: c.lines[0]?.cpt || '' };
  }
  const moneyStr = v => '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return { FIELDS, parseCSV, guessMapping, normalizeClaims, is835, parse835, claim835, parseDate, parseMoney, normCode };
})();
