/* Ledgerline demo data, part two: everything the role views need beyond the dashboard.
   Uses its own seeded stream, so the original practices, payers and queue stay identical.
   No real patient information. */
(() => {
  const L = window.LEDGER;
  const { CLIENTS, PAYERS, QUEUE, TEAM, FIRST, LAST, BILLER_OF } = L;
  let seed = 7319;
  const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const pick = a => a[Math.floor(rnd() * a.length)];
  const between = (a, b) => a + rnd() * (b - a);
  const int = (a, b) => Math.round(between(a, b));
  const byId = id => CLIENTS.find(c => c.id === id);
  const payer = n => PAYERS.find(p => p.n === n);
  const person = () => pick(FIRST) + ' ' + pick(LAST);

  // Practice owners changed on the Team page persist for this browser tab.
  try { const o = JSON.parse(sessionStorage.getItem('ll-owners-v1') || '{}'); CLIENTS.forEach(c => { if (o[c.id]) c.biller = o[c.id]; }); } catch (e) {}
  L.saveOwners = () => { try { sessionStorage.setItem('ll-owners-v1', JSON.stringify(Object.fromEntries(CLIENTS.map(c => [c.id, c.biller])))); } catch (e) {} };
  const practicesOf = name => CLIENTS.filter(c => c.biller === name).map(c => c.id);

  /* ---------- Providers per practice ---------- */
  const PROVIDERS_BY = {
    cedar: ['Dr. A. Okoye, MD', 'M. Torres, NP'], harbor: ['Dr. S. Lindqvist, DO', 'Dr. R. Mehta, MD', 'K. Alder, PA-C'],
    lumen: ['Dr. J. Whitfield, MD', 'Dr. P. Abara, MD'], north: ['Dr. H. Castellano, MD', 'Dr. L. Brandt, MD'],
    sierra: ['T. Nguyen, DPT', 'R. Salas, DPT'], willow: ['Dr. C. Ferrante, PsyD', 'B. Ostrowski, LCSW', 'D. Kaur, PMHNP'],
    bayview: ['Dr. E. Sorensen, MD', 'J. Lyle, PA-C'],
  };
  const CPT_BY = {
    cedar: ['99213', '99214', '99396', '90471'], harbor: ['27447', '29881', '20610', '99204', '73721'], lumen: ['99392', '90460', '99213', '96110'],
    north: ['93306', '93000', '78452', '99215'], sierra: ['97110', '97140', '97530', '97161'], willow: ['90837', '90834', '90791', '99214'],
    bayview: ['11102', '17311', '17000', '99213'],
  };
  CLIENTS.forEach(c => { c.providers = PROVIDERS_BY[c.id]; c.cpts = CPT_BY[c.id]; });
  // Queue claims use the practice's own providers and codes.
  [...QUEUE.denials, ...QUEUE.filing, ...QUEUE.under].forEach((q, i) => { const c = q.client; q.provider = c.providers[i % c.providers.length]; q.cpt = c.cpts[i % c.cpts.length]; });

  /* ---------- Denial reason codes (CARC), grouped by who fixes them ---------- */
  const CODES = [
    { k: 'auth', code: 'CO-197', label: 'Prior authorization', group: 'front', owner: 'Practice front desk' },
    { k: 'nec',  code: 'CO-50',  label: 'Medical necessity',   group: 'coding', owner: 'Coder' },
    { k: 'elig', code: 'CO-27',  label: 'Coverage ended',      group: 'front', owner: 'Practice front desk' },
    { k: 'code', code: 'CO-97',  label: 'Bundled service',     group: 'coding', owner: 'Coder' },
    { k: 'mod',  code: 'CO-4',   label: 'Modifier missing or wrong', group: 'coding', owner: 'Coder' },
    { k: 'info', code: 'CO-16',  label: 'Missing information', group: 'billing', owner: 'Biller' },
    { k: 'cred', code: 'CO-B7',  label: 'Provider not enrolled', group: 'cred', owner: 'Credentialing' },
    { k: 'tf',   code: 'CO-29',  label: 'Filed too late',      group: 'billing', owner: 'Biller' },
  ];
  const GROUPS = { front: 'Front desk and intake', coding: 'Coding and documentation', billing: 'Billing team', cred: 'Credentialing' };
  const codeOf = k => CODES.find(c => c.k === k);

  /* ---------- Six months of denials (May to October), one record per denied claim ---------- */
  const DENIAL_LOG = [];
  const OUTCOME = ['open', 'appealed', 'overturned', 'corrected', 'written-off'];
  CLIENTS.forEach(c => {
    for (let m = 6; m < 12; m++) {
      const n = c.months[m].denied;
      for (let i = 0; i < n; i++) {
        const w = { auth: c.auth * (m > 8 ? 1.25 : 1), nec: c.id === 'north' ? 1.6 : 1, elig: 1, code: c.id === 'harbor' ? 1.4 : .7, mod: c.id === 'harbor' || c.id === 'sierra' ? 1.1 : .4, info: .8, cred: c.id === 'willow' ? (m > 8 ? 2.2 : .6) : .12, tf: .2 };
        const tot = Object.values(w).reduce((a, b) => a + b, 0);
        let r = rnd() * tot, k = 'auth';
        for (const [kk, v] of Object.entries(w)) { if ((r -= v) <= 0) { k = kk; break; } }
        const p = k === 'cred' && c.id === 'willow' ? (rnd() < .75 ? payer('Aetna') : payer('Cigna')) : pick(PAYERS);
        const provider = k === 'cred' && c.id === 'willow' ? 'D. Kaur, PMHNP' : pick(c.providers);
        const age = (11 - m) * 30 + int(0, 29);
        const done = age > 45 ? .8 : age > 20 ? .45 : .1;
        const status = rnd() > done ? 'open' : pick(['appealed', 'overturned', 'overturned', 'corrected', 'written-off']);
        DENIAL_LOG.push({ id: `dn-${c.id}-${m}-${i}`, client: c, m, payer: p, provider, cpt: pick(c.cpts), reason: codeOf(k), amt: int(140, k === 'auth' ? 4800 : 2200), age, status });
      }
    }
  });

  /* ---------- Follow-up dates on the open queue ---------- */
  [...QUEUE.denials, ...QUEUE.filing, ...QUEUE.under].forEach(q => {
    q.followDays = rnd() < .45 ? int(-4, 9) : null;   // negative = overdue
    q.lastTouchAgo = int(1, 21);
  });

  /* ---------- Appeals already sent, tracked to an outcome ---------- */
  const STAGES = ['Sent', 'Received by payer', 'In review', 'Decision'];
  for (let i = 0; i < 26; i++) {
    const c = pick(CLIENTS), p = pick(PAYERS), r = pick(CODES.filter(x => x.k !== 'tf'));
    const filedAgo = int(3, 70), stage = filedAgo > 45 ? 3 : filedAgo > 25 ? int(2, 3) : filedAgo > 8 ? int(1, 2) : int(0, 1);
    const amt = int(260, 5800);
    const outcome = stage === 3 ? pick(['overturned', 'overturned', 'partial', 'upheld']) : null;
    QUEUE.appeals.push({
      type: 'appeals', id: 'appeals' + i, client: c, payer: p, reason: r,
      patient: person(), claim: 'CLM-' + (470000 + int(0, 9999)), cpt: pick(c.cpts), provider: pick(c.providers),
      memberId: 'W' + int(1e8, 9e8), amt, dosAgo: filedAgo + int(40, 90), deniedAgo: filedAgo + int(5, 30), filedAgo,
      appeal: { level: rnd() < .2 ? 2 : 1, stage, outcome, recovered: outcome === 'overturned' ? Math.round(amt * between(.5, .58)) : outcome === 'partial' ? Math.round(amt * between(.2, .35)) : 0, method: pick(['Payer portal', 'Fax', 'Mail']), expectBy: (p.n === 'Medicare' ? 60 : 30) - filedAgo + int(0, 15) },
      state: 'appeal-submitted', assignee: BILLER_OF[c.id], activity: [], followDays: stage < 3 ? int(-3, 12) : null, lastTouchAgo: int(1, 14),
      win: .6, daysLeft: null,
    });
  }

  /* ---------- Unpaid claims by age, for aging follow-up and escalation ---------- */
  const AGED = [];
  CLIENTS.forEach(c => {
    const n = Math.round(c.aging.reduce((a, b) => a + b, 0) / 9000);
    for (let i = 0; i < n; i++) {
      const r = rnd(), age = r < .4 ? int(3, 30) : r < .62 ? int(31, 60) : r < .76 ? int(61, 90) : r < .87 ? int(91, 120) : int(121, 260);
      const p = pick(PAYERS);
      AGED.push({ id: `ag-${c.id}-${i}`, client: c, payer: p, claim: 'CLM-' + (440000 + int(0, 49999)), cpt: pick(c.cpts), amt: int(90, 3800), age,
        status: age > 90 ? pick(['No response from payer', 'No response from payer', 'Pending info from practice', 'In appeal', 'Paid to wrong practice']) : age > 45 ? pick(['No response from payer', 'In process at payer', 'Pending info from practice']) : 'In process at payer',
        lastTouch: age > 90 ? int(9, 60) : int(1, 14), escalated: false, owner: BILLER_OF[c.id] });
    }
  });
  const AGE_KEY = 'll-escalated-v1';
  try { const esc = JSON.parse(sessionStorage.getItem(AGE_KEY) || '[]'); AGED.forEach(a => { if (esc.includes(a.id)) a.escalated = true; }); } catch (e) {}
  L.saveEscalations = () => { try { sessionStorage.setItem(AGE_KEY, JSON.stringify(AGED.filter(a => a.escalated).map(a => a.id))); } catch (e) {} };

  /* ---------- Credentialing: provider and payer enrollments ---------- */
  const CRED = [
    { client: byId('willow'), provider: 'D. Kaur, PMHNP', payer: 'Aetna', status: 'Not enrolled', note: 'Started seeing Aetna patients in August before the application was approved.', since: 'Aug 4' },
    { client: byId('willow'), provider: 'D. Kaur, PMHNP', payer: 'Cigna', status: 'Application pending', note: 'Submitted Sep 12. Cigna quotes 60 to 90 days.', since: 'Sep 12' },
    { client: byId('cedar'), provider: 'M. Torres, NP', payer: 'Humana', status: 'Revalidation due', note: 'Enrollment lapses Nov 30 unless revalidated.', since: 'Nov 30' },
    { client: byId('harbor'), provider: 'K. Alder, PA-C', payer: 'UnitedHealthcare', status: 'Application pending', note: 'Missing a signed W-9. Requested from the practice.', since: 'Oct 2' },
  ];
  CRED.forEach(cr => {
    const hits = DENIAL_LOG.filter(d => d.reason.k === 'cred' && d.client === cr.client && d.payer.n === cr.payer);
    cr.denied = hits.length; cr.deniedAmt = hits.reduce((a, d) => a + d.amt, 0);
  });

  /* ---------- Payment posting: ERAs received and bank deposits ---------- */
  const ERAS = [];
  for (let i = 0; i < 16; i++) {
    const c0 = pick(CLIENTS), p = pick(PAYERS), c = i === 0 ? byId('bayview') : i === 1 ? byId('sierra') : c0;
    const claims = int(6, 64), amount = Math.round(claims * between(70, 210) * 100) / 100;
    const statusRoll = rnd();
    const status = i < 3 ? 'exceptions' : statusRoll < .5 ? 'posted' : statusRoll < .82 ? 'ready' : 'exceptions';
    const exc = status === 'exceptions' ? int(1, 4) : 0;
    ERAS.push({
      id: 'ERA-' + (88100 + i * 7), client: c, payer: p, claims, amount, received: i < 7 ? 'Today' : i < 12 ? 'Yesterday' : 'Oct 16',
      trace: (p.n === 'Medicare' ? 'EFT ' : rnd() < .5 ? 'EFT ' : 'Check ') + int(1e6, 9e6), status, exceptions: exc,
      lines: [...Array(Math.min(claims, 6))].map((_, j) => {
        const billed = int(120, 1400), allowed = Math.round(billed * between(.45, .62)), pr = j % 3 === 0 ? int(20, 60) : 0;
        const bad = j < exc;
        return { claim: 'CLM-' + (481000 + int(0, 9999)), cpt: pick(c.cpts), billed, allowed, paid: bad ? Math.round(allowed * between(.4, .7)) : allowed - pr, pr,
          adj: bad ? pick(['CO-45 below contract', 'No matching claim found', 'Paid to wrong practice', 'PR-1 deductible not on file']) : pr ? 'PR-2 coinsurance' : 'CO-45 contractual', bad };
      }),
    });
  }
  // Month-end close: October deposits by business day, matched against ERAs and posted payments
  const DEPOSITS = [];
  const days = [1, 2, 5, 6, 7, 8, 9, 12, 13, 14, 15, 16, 19];
  days.forEach((d, i) => {
    const era = Math.round(between(18000, 46000));
    const late = i === 4 || i === 9, missing = i === 11;
    DEPOSITS.push({ date: `Oct ${d}`, deposited: missing ? 0 : late ? era - int(800, 2400) : era, era, posted: i >= days.length - 2 ? Math.round(era * between(.55, .8)) : era - (i === 7 ? int(300, 900) : 0) });
  });

  /* ---------- Patient balances ---------- */
  const PATIENT_BAL = [];
  for (let i = 0; i < 34; i++) {
    const c = pick(CLIENTS), age = int(8, 150);
    const stmts = age < 30 ? 1 : age < 60 ? 2 : age < 90 ? 3 : 4;
    const status = age >= 120 ? (rnd() < .4 ? 'Sent to collections' : 'Ready for collections') : age >= 90 ? 'Final notice' : rnd() < .18 ? 'Payment plan' : 'Statement sent';
    PATIENT_BAL.push({ id: 'pb' + i, patient: person(), client: c, balance: int(35, 1900), age, stmts, status, reason: pick(['Deductible', 'Coinsurance', 'Copay not collected', 'Non-covered service', 'Coverage ended']) });
  }

  /* ---------- Client requests: what the billing team needs from each practice ---------- */
  const KINDS = [
    { k: 'Patient demographics', ask: 'Patient address is returning mail. We need a current mailing address.' },
    { k: 'Insurance card', ask: 'Member ID does not match the payer. Please upload the front and back of the current card.' },
    { k: 'Clinical documentation', ask: 'The payer needs the visit note to support medical necessity for this appeal.' },
    { k: 'Provider signature', ask: 'The encounter note is unsigned, so the claim cannot be sent.' },
    { k: 'Referral', ask: 'This plan requires a referral from the primary care provider on file.' },
    { k: 'Authorization number', ask: 'The service needed prior authorization. Do you have an auth number for this visit?' },
  ];
  const REQUESTS = [];
  CLIENTS.forEach(c => {
    const n = c.id === 'cedar' ? 6 : int(2, 5);
    for (let i = 0; i < n; i++) {
      const kind = pick(KINDS), ago = int(1, 16);
      REQUESTS.push({ id: `rq-${c.id}-${i}`, client: c, kind: kind.k, ask: kind.ask, claim: 'CLM-' + (482000 + int(0, 9999)), patient: person(), dos: int(12, 70), askedAgo: ago, dueIn: 10 - ago, amt: int(140, 3600), status: i < n - 2 || c.id === 'cedar' && i < 4 ? 'open' : 'answered', answer: null });
    }
  });

  /* ---------- Team productivity, last four weeks ---------- */
  const WEEKS = ['Sep 28', 'Oct 5', 'Oct 12', 'Oct 19'];
  const PRODUCTIVITY = {};
  const scale = { 'Dana Reyes': .45, 'Jordan Pike': 1.15, 'Ama Mensah': 1, 'Luis Ortega': .7 };
  TEAM.forEach(t => {
    PRODUCTIVITY[t.name] = WEEKS.map((w, i) => {
      const s = scale[t.name] * (i === 3 ? .55 : 1);   // this week is partial
      return { week: w, worked: Math.round(between(110, 150) * s), appeals: Math.round(between(14, 26) * s * (t.name === 'Luis Ortega' ? .3 : 1)), calls: Math.round(between(20, 40) * s), recovered: Math.round(between(14000, 26000) * s), posted: t.name === 'Luis Ortega' ? Math.round(between(180000, 240000) * (i === 3 ? .55 : 1)) : 0 };
    });
  });
  TEAM.forEach(t => { t.capacity = { 'Dana Reyes': 20, 'Jordan Pike': 40, 'Ama Mensah': 45, 'Luis Ortega': 40 }[t.name]; });
  // Profile details shown when a person's row is opened on the Team page.
  const PROFILE = {
    'Dana Reyes': { email: 'dana@billing.example', ext: '101', since: 'Mar 2019', hours: 'Mon–Fri, 7:30–4:00', certs: 'CPB, CRCR', payers: 'All payers; escalations and payer reps', backup: 'Jordan Pike', focus: 'Hands out the team pool, reviews write-offs over $500, signs off on appeal letters at level 2.' },
    'Jordan Pike': { email: 'jordan@billing.example', ext: '114', since: 'Aug 2021', hours: 'Mon–Fri, 8:00–4:30', certs: 'CPB', payers: 'Aetna, UnitedHealthcare, Cigna', backup: 'Ama Mensah', focus: 'Works denials and appeals for the specialty practices. Owns medical-necessity and prior-auth appeals.' },
    'Ama Mensah': { email: 'ama@billing.example', ext: '117', since: 'Jan 2022', hours: 'Mon–Thu, 8:00–5:30', certs: 'CRCS', payers: 'Medicare, Medicaid, BCBS', backup: 'Jordan Pike', focus: 'Follows up on unpaid claims past 30 days and chases payers by phone and portal.' },
    'Luis Ortega': { email: 'luis@billing.example', ext: '122', since: 'Jun 2023', hours: 'Mon–Fri, 7:00–3:30', certs: 'In progress: CPB', payers: 'All payers, ERA and lockbox', backup: 'Dana Reyes', focus: 'Posts ERAs and paper checks, reconciles deposits, and flags underpayments against contracts.' },
  };
  TEAM.forEach(t => Object.assign(t, PROFILE[t.name]));
  const CODER = { name: 'Priya Nair', role: 'Certified coder (CPC)', initials: 'PN' };

  /* ---------- Fees: the billing company's invoice to each practice ---------- */
  CLIENTS.forEach(c => {
    c.invoices = c.months.slice(0, 11).map((mo, i) => ({ month: L.MONTHS[i], year: L.YEARS[i], collected: mo.collected, fee: mo.collected * c.fee / 100, paid: i < 10 }));
    c.minimumFee = c.base < 100000 ? 2500 : 0;
  });

  /* ---------- Users, onboarding and imports (admin) ---------- */
  const USERS = [
    { name: 'Morgan Hale', role: 'owner', title: 'Owner', practices: 'all', mfa: true, last: 'Today, 07:48' },
    { name: 'Dana Reyes', role: 'manager', title: 'Billing lead', practices: 'all', mfa: true, last: 'Today, 08:02' },
    { name: 'Jordan Pike', role: 'biller', title: 'Denials specialist', practices: practicesOf('Jordan Pike'), mfa: true, last: 'Today, 08:11' },
    { name: 'Ama Mensah', role: 'biller', title: 'A/R follow-up', practices: practicesOf('Ama Mensah'), mfa: true, last: 'Today, 08:20' },
    { name: 'Luis Ortega', role: 'biller', title: 'Payment posting', practices: practicesOf('Luis Ortega'), mfa: true, last: 'Yesterday, 17:02' },
    { name: 'Priya Nair', role: 'coder', title: 'Certified coder (CPC)', practices: ['harbor', 'north', 'bayview'], mfa: true, last: 'Today, 07:55' },
    { name: 'Sam Ito', role: 'admin', title: 'Operations admin', practices: 'all', mfa: true, last: 'Oct 17, 16:40' },
    ...CLIENTS.map((c, i) => ({ name: c.contact, role: 'client', title: c.contactRole + ', ' + c.short, practices: [c.id], mfa: i !== 5, last: i % 3 ? `Oct ${10 + i}, 09:1${i}` : 'Never signed in' })),
  ];
  const ONBOARDING = {
    name: 'Riverside Urgent Care', spec: 'Urgent care', pm: 'eClinicalWorks', start: 'Nov 1', fee: 5.5,
    steps: [
      { label: 'Signed agreement and BAA', done: true, note: 'Signed Oct 8' },
      { label: 'Practice details and tax ID', done: true, note: 'TIN and group NPI verified' },
      { label: 'Providers', done: true, note: '4 providers, NPIs checked against NPPES' },
      { label: 'Payer enrollments', done: false, note: '2 of 9 payers still need the group added as billing provider' },
      { label: 'Fee schedule', done: false, note: 'Upload the 2026 fee schedule or start from Medicare rates' },
      { label: 'Data import', done: false, note: 'Map the first claims export from eClinicalWorks' },
      { label: 'Client portal users', done: false, note: 'Invite the practice manager' },
    ],
  };
  const IMPORT_COLS = [
    { src: 'Claim_No', to: 'Claim number', sample: '000481593' },
    { src: 'Pt_Acct', to: 'Patient account', sample: '10044817' },
    { src: 'DOS_From', to: 'Date of service', sample: '09/14/2026' },
    { src: 'Proc_Cd', to: 'CPT code', sample: '99214' },
    { src: 'Mod1', to: 'Modifier', sample: '25' },
    { src: 'Chg_Amt', to: 'Billed amount', sample: '186.00' },
    { src: 'Ins_Name', to: 'Payer', sample: 'BCBS PPO' },
    { src: 'Rend_NPI', to: 'Rendering NPI', sample: '1407889213' },
    { src: 'Bal_Due', to: null, sample: '42.17' },
  ];

  // A fuller audit history so the admin view has something to filter.
  const more = [
    ['07:48', 'Morgan Hale', 'Signed in (MFA: passkey)'],
    ['07:55', 'Priya Nair', 'Opened claim CLM-502503 (Cedar Ridge), patient details masked'],
    ['08:11', 'Jordan Pike', 'Revealed patient name on CLM-563344, reason: payer call'],
    ['08:20', 'Ama Mensah', 'Exported Lumen Pediatrics aging (no patient details)'],
    ['08:26', 'Dr. Ellen Park', 'Viewed September statement in the client portal'],
  ];
  if (L.audit.length <= 4) { more.forEach(([t, who, what]) => L.audit.push({ t, who, what })); L.audit.sort((a, b) => a.t.localeCompare(b.t)); }

  // Requests and answers persist for this browser tab, so a coder's request shows up in the client portal.
  const REQ_KEY = 'll-requests-v1';
  try {
    const saved = JSON.parse(sessionStorage.getItem(REQ_KEY) || 'null');
    if (saved) {
      saved.added.slice().reverse().forEach(r => { if (!REQUESTS.some(x => x.id === r.id)) REQUESTS.unshift({ ...r, client: byId(r.client) }); });
      REQUESTS.forEach(r => { if (saved.answers[r.id]) Object.assign(r, saved.answers[r.id]); });
    }
  } catch (e) {}
  L.saveRequests = () => {
    try {
      const added = REQUESTS.filter(r => r.id.startsWith('rq-new-')).map(r => ({ ...r, client: r.client.id }));
      const answers = {}; REQUESTS.forEach(r => { if (r.answer) answers[r.id] = { status: r.status, answer: r.answer }; });
      sessionStorage.setItem(REQ_KEY, JSON.stringify({ added, answers }));
    } catch (e) {}
  };

  /* ---------- Imported files: real claims and remittances, saved in this browser ----------
     Each imported claim lands where a biller would work it: denials go to the work queue and denial
     patterns, rejections to filing limits, unpaid claims to aging, short payments to underpaid,
     patient shares to patient balances, and remittances to payment posting. */
  const IMPORT_KEY = 'll-imports-v1';
  let IMPORTS = { files: [], claims: [], payments: [] };
  try { const s = JSON.parse(localStorage.getItem(IMPORT_KEY) || 'null'); if (s && Array.isArray(s.files)) IMPORTS = s; } catch (e) {}
  L.saveImports = () => { try { localStorage.setItem(IMPORT_KEY, JSON.stringify(IMPORTS)); return true; } catch (e) { return false; } };
  const TODAY = new Date(2026, 9, 19);
  const daysAgo = iso => { const [y, m, d] = iso.split('-').map(Number); return Math.round((TODAY - new Date(y, m - 1, d)) / 864e5); };
  const monthIdx = iso => { const [y, m] = iso.split('-').map(Number); const mon = new Date(y, m - 1, 1).toLocaleString('en-US', { month: 'short' }); return L.MONTHS.findIndex((x, i) => x === mon && L.YEARS[i] === y); };
  const CARC = { 197: 'auth', 15: 'auth', 62: 'auth', 50: 'nec', 55: 'nec', 56: 'nec', 167: 'nec', 27: 'elig', 26: 'elig', 31: 'elig', 109: 'elig', 200: 'elig', 97: 'code', 234: 'code', B15: 'code', 4: 'mod', 182: 'mod', 16: 'info', 252: 'info', 96: 'info', B7: 'cred', 185: 'cred', 29: 'tf' };
  const reasonFor = code => {
    const n = String(code || '').split('-').pop();
    const k = CARC[n];
    if (k) return { ...codeOf(k), code: code.startsWith('CO-') || code.startsWith('PR-') ? code : codeOf(k).code };
    return { k: 'other', code: code || 'Unknown', label: 'Other reason codes', group: 'billing', owner: 'Biller' };
  };
  const payerFor = name => {
    const n = String(name || '').toLowerCase();
    const known = [['medicare', 'Medicare'], ['medicaid', 'Medicaid (state)'], ['blue', 'BCBS'], ['bcbs', 'BCBS'], ['united', 'UnitedHealthcare'], ['uhc', 'UnitedHealthcare'], ['aetna', 'Aetna'], ['cigna', 'Cigna'], ['humana', 'Humana']];
    const hit = known.find(([s]) => n.includes(s));
    return hit ? PAYERS.find(p => p.n === hit[1]) : { n: name || 'Unknown payer', tf: 180, appeal: 90, dtp: 25, imported: true };
  };
  const WIN = { auth: .48, nec: .57, elig: .41, code: .74, mod: .7, info: .88, cred: .35, tf: .1, other: .5 };
  const addDenial = (r, c, p, idBase, file) => {
    const reason = reasonFor(r.code), deniedAgo = r.deniedOn ? daysAgo(r.deniedOn) : Math.max(0, daysAgo(r.dos) - 30);
    const daysLeft = p.appeal - deniedAgo;
    const m = monthIdx(r.deniedOn || r.dos);
    if (m >= 6) DENIAL_LOG.push({ id: idBase + '-log', client: c, m, payer: p, provider: r.provider || c.providers[0], cpt: r.cpt || '—', reason, amt: r.billed, age: deniedAgo, status: 'open', imported: true });
    if (daysLeft < 0) return 'expired';
    QUEUE.denials.push({ type: 'denials', id: idBase, client: c, payer: p, reason, patient: r.patient || 'Unknown patient', dob: '', claim: r.claim, amt: Math.round(r.billed),
      daysLeft, deniedAgo, dosAgo: daysAgo(r.dos), win: WIN[reason.k] ?? .5, cpt: r.cpt || '—', provider: r.provider || c.providers[0], icd: '—', memberId: '0000', priorAppeals: 0,
      assignee: c.biller, state: 'open', activity: [], followDays: null, imported: file });
    return 'queue';
  };
  const IMPORT_STATS = {};   // per file: where its rows went
  IMPORTS.claims.forEach((r, i) => {
    const c = CLIENTS.find(x => x.id === r.practice); if (!c || !r.dos) return;
    const p = payerFor(r.payer), id = `imp-${r.file}-${i}`, st = IMPORT_STATS[r.file] ||= { denials: 0, filing: 0, aging: 0, under: 0, patient: 0, paid: 0, expired: 0 };
    const age = daysAgo(r.dos), m = monthIdx(r.dos);
    if (m >= 0) { const mo = c.months[m]; mo.claims++; mo.charges += r.billed; if (r.paid > 0) mo.collected += r.paid; if (r.status === 'denied') { mo.denied++; } }
    if (r.status === 'denied') { const where = addDenial(r, c, p, id, r.file); st[where === 'queue' ? 'denials' : 'expired']++; }
    else if (r.status === 'rejected') {
      const daysLeft = p.tf - age;
      if (daysLeft < 0) st.expired++;
      else { QUEUE.filing.push({ type: 'filing', id, client: c, payer: p, patient: r.patient || 'Unknown patient', claim: r.claim, amt: Math.round(r.billed), daysLeft, dosAgo: age, status: 'Rejected — not resubmitted', cpt: r.cpt || '—', provider: r.provider || c.providers[0], icd: '—', memberId: '0000', assignee: c.biller, state: 'open', activity: [], followDays: null, imported: r.file }); st.filing++; }
    } else if (r.status === 'open') { AGED.push({ id, client: c, payer: p, claim: r.claim, cpt: r.cpt || '—', amt: Math.round(r.billed), age, status: age > 45 ? 'No response from payer' : 'In process at payer', lastTouch: Math.min(age, 30), escalated: false, owner: c.biller, imported: r.file }); st.aging++; }
    else st.paid++;
    if (r.status === 'paid' && r.expected > 0 && r.paid > 0 && r.paid < r.expected * .97) {
      QUEUE.under.push({ type: 'under', id: id + '-u', client: c, payer: p, patient: r.patient || 'Unknown patient', claim: r.claim, amt: Math.round(r.expected), contracted: Math.round(r.expected), paid: Math.round(r.paid), paidAgo: Math.max(1, age - 20), pattern: 0, cpt: r.cpt || '—', provider: r.provider || c.providers[0], icd: '—', memberId: '0000', dosAgo: age, assignee: c.biller, state: 'open', activity: [], followDays: null, imported: r.file });
      st.under++;
    }
    if (r.ptBal > 0) { PATIENT_BAL.push({ id: id + '-pt', patient: r.patient || 'Unknown patient', client: c, balance: Math.round(r.ptBal), age, stmts: age > 30 ? 1 : 0, status: 'Statement sent', reason: 'From practice export', imported: r.file }); st.patient++; }
  });
  IMPORTS.payments.forEach((pay, j) => {
    const c = CLIENTS.find(x => x.id === pay.practice); if (!c) return;
    const p = payerFor(pay.payer), st = IMPORT_STATS[pay.file] ||= { denials: 0, filing: 0, aging: 0, under: 0, patient: 0, paid: 0, expired: 0, eras: 0 };
    const lines = pay.claims.map(cl => ({ claim: cl.claim, cpt: cl.cpt || '—', billed: cl.billed, allowed: cl.allowed, paid: cl.paid, pr: cl.pr, adj: cl.adj, bad: cl.denied }));
    const exc = lines.filter(l => l.bad).length;
    ERAS.unshift({ id: 'ERA-' + (pay.trace || j).toString().slice(-8), client: c, payer: p, claims: lines.length, amount: pay.amount, received: pay.date ? new Date(pay.date + 'T00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : 'Imported',
      trace: (pay.trace || '').toUpperCase().startsWith((pay.method || 'EFT').toUpperCase()) ? pay.trace : `${pay.method || 'EFT'} ${pay.trace || ''}`.trim(), status: exc ? 'exceptions' : 'ready', exceptions: exc, lines, imported: pay.file });
    st.eras = (st.eras || 0) + 1;
    const m = pay.date ? monthIdx(pay.date) : -1;
    if (m >= 0) c.months[m].collected += pay.amount;
    pay.claims.forEach((cl, i) => {
      if (cl.denied) { const where = addDenial({ ...cl, dos: cl.dos || pay.date, deniedOn: pay.date, billed: cl.billed, provider: '' }, c, p, `imp-${pay.file}-${j}-${i}`, pay.file); st[where === 'queue' ? 'denials' : 'expired']++; }
      else st.paid++;
      if (cl.pr > 0) { PATIENT_BAL.push({ id: `imp-${pay.file}-${j}-${i}-pt`, patient: cl.patient || 'Unknown patient', client: c, balance: Math.round(cl.pr), age: pay.date ? daysAgo(pay.date) : 0, stmts: 0, status: 'Statement sent', reason: 'Patient share on remittance', imported: pay.file }); st.patient++; }
    });
  });
  L.IMPORTS = IMPORTS; L.IMPORT_STATS = IMPORT_STATS;

  Object.assign(L, { CODES, GROUPS, codeOf, DENIAL_LOG, AGED, STAGES, CRED, ERAS, DEPOSITS, PATIENT_BAL, REQUESTS, WEEKS, PRODUCTIVITY, CODER, USERS, ONBOARDING, IMPORT_COLS, PROVIDERS_BY });
  L.restore();   // saved follow-ups and appeal stages override the generated ones
})();
