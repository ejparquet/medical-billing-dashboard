/* Who is signed in, what they can open, and which practices they can see.
   In production the role comes from the login. In this demo a "Preview as" switcher picks it,
   so every role's view can be checked. Every page calls ROLES.scope() before showing data. */
window.ROLES = (() => {
  const L = window.LEDGER;
  const { $, $$, esc, money, moneyFull } = window.UI;

  const PERSONAS = {
    owner:   { key: 'owner',   name: 'Morgan Hale',    title: 'Owner',              role: 'owner',   initials: 'MH', home: 'glass.html',  about: 'Portfolio health, client reports, staff capacity' },
    manager: { key: 'manager', name: 'Dana Reyes',     title: 'Billing lead',       role: 'manager', initials: 'DR', home: 'glass.html',  about: 'Assigns work, watches aging, denials and deadlines' },
    jordan:  { key: 'jordan',  name: 'Jordan Pike',    title: 'Denials specialist', role: 'biller',  initials: 'JP', home: 'today.html' },
    ama:     { key: 'ama',     name: 'Ama Mensah',     title: 'A/R follow-up',      role: 'biller',  initials: 'AM', home: 'today.html' },
    luis:    { key: 'luis',    name: 'Luis Ortega',    title: 'Payment posting',    role: 'biller',  initials: 'LO', home: 'payments.html' },
    coder:   { key: 'coder',   name: 'Priya Nair',     title: 'Certified coder',    role: 'coder',   initials: 'PN', home: 'denials.html?tab=coding', about: 'Reviews coding denials for Harbor, Northgate and Bayview' },
    client:  { key: 'client',  name: 'Dr. Ellen Park', title: 'Cedar Ridge Family Medicine', role: 'client', initials: 'EP', home: 'portal.html', about: 'Read-only portal for one practice' },
    admin:   { key: 'admin',   name: 'Sam Ito',        title: 'Operations admin',   role: 'admin',   initials: 'SI', home: 'admin.html',  about: 'Users, permissions, onboarding, imports, audit log' },
  };

  // Pages and the roles allowed to open them, in nav order.
  const PAGES = [
    { key: 'today',    label: 'My day',         href: 'today.html',    icon: 'inbox',    roles: ['biller', 'manager'] },
    { key: 'overview', label: 'Portfolio',      href: 'glass.html',    icon: 'grid',     roles: ['owner', 'manager'] },
    { key: 'queue',    label: 'Work queue',     href: 'queue.html',    icon: 'filter',   roles: ['owner', 'manager', 'biller'] },
    { key: 'denials',  label: 'Denials',        href: 'denials.html',  icon: 'chart',    roles: ['owner', 'manager', 'biller', 'coder'] },
    { key: 'payments', label: 'Payments',       href: 'payments.html', icon: 'dollar',   roles: ['owner', 'manager', 'biller'] },
    { key: 'team',     label: 'Team',           href: 'team.html',     icon: 'users',    roles: ['owner', 'manager'] },
    { key: 'reports',  label: 'Client reports', href: 'report.html',   icon: 'file',     roles: ['owner', 'manager'] },
    { key: 'portal',   label: 'Client portal',  href: 'portal.html',   icon: 'building', roles: ['client', 'owner', 'manager'] },
    { key: 'import',   label: 'Import data',    href: 'import.html',   icon: 'download', roles: ['admin', 'owner', 'manager', 'biller'] },
    { key: 'admin',    label: 'Admin',          href: 'admin.html',    icon: 'shield',   roles: ['admin', 'owner'] },
  ];

  ['jordan', 'ama', 'luis'].forEach(k => { const p = PERSONAS[k], mine = L.CLIENTS.filter(c => c.biller === p.name).map(c => c.short); p.about = (k === 'luis' ? 'Posts ERAs, works ' : 'Works ') + (mine.length ? mine.join(', ') : 'no practices yet'); });
  const param = new URLSearchParams(location.search).get('as');
  let key = 'manager';
  try { key = localStorage.getItem('ll-persona') || key; } catch (e) {}
  if (param && PERSONAS[param]) {
    key = param;
    // A preview link (?as=) signs that person in, so shared demo links open straight to the page.
    try { localStorage.setItem('ll-persona', key); if (!localStorage.getItem('ll-session') && !sessionStorage.getItem('ll-session')) localStorage.setItem('ll-session', JSON.stringify({ user: PERSONAS[key].name, persona: key, at: Date.now() })); } catch (e) {}
  }
  if (!PERSONAS[key]) key = 'manager';
  const me = PERSONAS[key];

  // ---------- Permissions ----------
  const user = L.USERS.find(u => u.name === me.name);
  const scopeIds = me.role === 'client' ? ['cedar'] : user && Array.isArray(user.practices) ? user.practices : L.CLIENTS.map(c => c.id);
  const scope = () => L.CLIENTS.filter(c => scopeIds.includes(c.id));
  const inScope = x => scopeIds.includes((x.client || x).id);
  const can = page => PAGES.find(p => p.key === page)?.roles.includes(me.role);
  const isInternal = me.role !== 'client';

  // Send anyone who opens a page their role cannot see back to their own home.
  const page = document.body.dataset.page;
  if (page && !can(page)) { location.replace(me.home + (me.home.includes('?') ? '&' : '?') + 'blocked=' + page); }

  // ---------- Alerts, scoped to what this person can see ----------
  function alerts() {
    const out = [], cl = scope();
    if (me.role === 'client') {
      const open = L.REQUESTS.filter(r => r.client.id === 'cedar' && r.status === 'open');
      if (open.length) out.push({ sev: 'warn', title: `${open.length} requests need your answer`, body: `Claims worth ${moneyFull(open.reduce((a, r) => a + r.amt, 0))} are on hold until we hear back.`, href: 'portal.html#requests' });
      out.push({ sev: 'hl', title: 'September statement is ready', body: 'Collections, fees and what changed since August.', href: 'portal.html#statements' });
      return out;
    }
    if (me.role === 'admin') {
      const noMfa = L.USERS.filter(u => !u.mfa);
      if (noMfa.length) out.push({ sev: 'warn', title: `${noMfa.length} user${noMfa.length === 1 ? ' has' : 's have'} no two-step sign-in`, body: noMfa.map(u => u.name).join(', '), href: 'admin.html#users' });
      if (cl.some(c => !c.sync.ok)) out.push({ sev: 'crit', title: 'Willow BH data sync failed', body: 'SimplePractice has not synced for 3 hours.', href: 'admin.html#imports' });
      out.push({ sev: 'hl', title: 'Riverside Urgent Care starts Nov 1', body: '4 onboarding steps left.', href: 'admin.html#onboarding' });
      return out;
    }
    cl.forEach(c => {
      const prev = c.months.slice(8, 11).reduce((a, m) => a + m.denied / m.claims, 0) / 3, now = c.months[11].denied / c.months[11].claims;
      if (now > prev * 1.12) out.push({ sev: 'crit', title: `Denials up ${Math.round((now / prev - 1) * 100)}% at ${c.short}`, body: `${(now * 100).toFixed(1)}% of claims this month, against ${(prev * 100).toFixed(1)}% over the last three.`, href: `denials.html?client=${c.id}` });
    });
    const filing = L.QUEUE.filing.filter(q => inScope(q) && q.daysLeft <= 7 && q.state === 'open');
    if (filing.length) out.push({ sev: 'crit', title: `${filing.length} claims reach their filing limit within 7 days`, body: `${moneyFull(filing.reduce((a, q) => a + q.amt, 0))} is lost if they are not sent.`, href: 'queue.html?tab=filing' });
    const appeals = L.QUEUE.denials.filter(q => inScope(q) && q.daysLeft <= 7 && q.state === 'open');
    if (appeals.length) out.push({ sev: 'serious', title: `${appeals.length} appeal windows close within 7 days`, body: 'Earliest deadline first in the work queue.', href: 'queue.html?tab=denials' });
    const old = cl.reduce((a, c) => a + c.aging[4], 0);
    if (old) out.push({ sev: 'warn', title: `${money(old)} unpaid for more than 120 days`, body: 'Past the 120-day threshold. Escalate or move to the patient.', href: 'denials.html#aging' });
    L.CRED.filter(cr => inScope(cr) && cr.denied).forEach(cr => out.push({ sev: 'serious', title: `${cr.provider} is not enrolled with ${cr.payer}`, body: `${cr.denied} claims denied (${moneyFull(cr.deniedAmt)}) at ${cr.client.short}. Hold new claims until enrollment is approved.`, href: 'denials.html#credentialing' }));
    if (cl.some(c => !c.sync.ok)) out.push({ sev: 'warn', title: 'Willow BH data sync failed', body: 'Last good sync 3 hours ago. New charges are not showing yet.', href: me.role === 'admin' || me.role === 'owner' ? 'admin.html#imports' : '#' });
    if (me.role === 'biller') {
      const due = L.ALL().filter(q => q.assignee === me.name && q.followDays != null && q.followDays <= 0);
      if (due.length) out.unshift({ sev: 'hl', title: `${due.length} follow-ups due today or overdue`, body: 'They are at the top of your day.', href: 'today.html' });
    }
    if (me.role === 'coder') out.unshift({ sev: 'hl', title: 'Coding review list updated', body: 'New bundling and modifier denials from Harbor Ortho.', href: 'denials.html?tab=coding' });
    return out;
  }

  // ---------- App bar ----------
  const navHtml = cur => PAGES.filter(p => p.roles.includes(me.role)).map(p =>
    `<a class="nav-link" href="${p.href}" ${p.key === cur ? 'aria-current="page"' : ''}><svg><use href="#i-${p.icon}"/></svg>${p.key === 'portal' && me.role !== 'client' ? 'Portal preview' : p.label}</a>`).join('');

  const personaBtn = `<button class="pill persona-btn pl-1.5 pr-3 sm:pr-4 gap-2.5" id="personaBtn" aria-haspopup="true" aria-expanded="false" aria-controls="personaMenu">
      <span class="avatar">${me.initials}</span>
      <span class="leading-tight text-left hidden md:block"><b class="block text-[13px] font-semibold" style="color: var(--ink)">${esc(me.name)}</b><span class="block text-[11.5px] faint truncate max-w-[150px]">${esc(me.title)}</span></span>
      <svg class="chev hidden md:block" width="14" height="14" style="transform: rotate(90deg)"><use href="#i-chev"/></svg></button>`;

  // Says where the numbers come from: demo data until a practice's files are imported.
  const dataPill = () => {
    const files = (L.IMPORTS?.files || []).filter(f => scopeIds.includes(f.practice));
    const text = files.length ? `${files.length} imported file${files.length === 1 ? '' : 's'}` : 'Demo data';
    const inner = `<svg><use href="#i-${files.length ? 'file' : 'spark'}"/></svg>${text}`;
    if (me.role === 'client') return '';
    return can('import') ? `<a class="pill hidden lg:inline-flex" href="import.html" title="${files.length ? 'Imported claims and remittances are mixed in with the demo data' : 'Everything shown is generated demo data. Import a file to see real claims.'}">${inner}</a>` : `<span class="pill hidden lg:inline-flex">${inner}</span>`;
  };
  const bellBtn = n => `<button class="round-btn" id="alertBtn" aria-haspopup="true" aria-expanded="false" aria-controls="alertMenu" aria-label="Alerts, ${n} new"><svg><use href="#i-bell"/></svg>${n ? `<span class="badge num">${n}</span>` : ''}</button>`;

  function popovers() {
    const list = alerts();
    const groups = [['Billing company', ['owner', 'manager', 'jordan', 'ama', 'luis', 'coder', 'admin']], ['Client practice', ['client']]];
    document.body.insertAdjacentHTML('beforeend', `
      <div class="pop floating" id="personaMenu" role="menu" aria-label="Preview as">
        <p class="text-[12.5px] faint px-3 pt-1 pb-2 leading-[1.45]">Preview the app as each role. Pages and practices change with the role.</p>
        ${groups.map(([g, keys]) => `<div class="pop-group">${g}</div>${keys.map(k => { const p = PERSONAS[k]; return `<button class="pop-item" role="menuitemradio" aria-checked="${k === key}" data-persona="${k}"><span class="avatar" style="width:30px;height:30px;font-size:11px">${p.initials}</span><span class="min-w-0 leading-tight"><b class="block text-[13px] font-semibold">${esc(p.name)}, ${esc(p.role === 'client' ? 'practice user' : p.title)}</b><span class="block text-[12px] faint truncate">${esc(p.about)}</span></span>${k === key ? '<svg class="ml-auto flex-none" width="15" height="15" style="color: var(--hl)"><use href="#i-check"/></svg>' : ''}</button>`; }).join('')}`).join('')}
        <div class="border-t mt-2 pt-2" style="border-color: var(--line)"><button class="pop-item" role="menuitem" id="signOut"><span class="grid place-items-center flex-none" style="width:30px;height:30px"><svg width="16" height="16"><use href="#i-logout"/></svg></span><span class="text-[13px] font-semibold">Sign out</span></button></div>
      </div>
      <div class="pop floating" id="alertMenu" role="dialog" aria-label="Alerts">
        <div class="flex items-center px-3 pt-1 pb-2"><b class="text-[14px] font-semibold">Alerts</b><span class="ml-auto text-[12px] faint">${me.role === 'client' ? 'Your practice' : `${scope().length} practice${scope().length === 1 ? '' : 's'} you can see`}</span></div>
        ${list.length ? list.map(a => `<a class="alert-item" href="${a.href}"><span class="ring ring-${a.sev === 'crit' ? 'crit' : a.sev === 'hl' ? 'hl' : a.sev === 'serious' ? 'crit' : 'warn'} mt-[5px]"></span><span class="min-w-0"><b class="block text-[13px] font-semibold leading-snug">${esc(a.title)}</b><span class="block text-[12.5px] muted leading-[1.45] mt-0.5">${esc(a.body)}</span></span></a>`).join('') : '<p class="px-3 py-6 text-[13px] faint text-center">Nothing needs attention right now.</p>'}
      </div>`);
    return list.length;
  }

  function wirePop(btnId, menuId) {
    const btn = $('#' + btnId), menu = $('#' + menuId); if (!btn || !menu) return;
    const place = () => { const r = btn.getBoundingClientRect(); const w = menu.offsetWidth; menu.style.top = (r.bottom + 10 + window.scrollY) + 'px'; menu.style.left = Math.max(12, Math.min(window.innerWidth - w - 12, r.right - w)) + 'px'; };
    const close = () => { menu.classList.remove('on'); btn.setAttribute('aria-expanded', 'false'); };
    btn.addEventListener('click', e => { e.stopPropagation(); const on = !menu.classList.contains('on'); $$('.pop.on').forEach(p => p.classList.remove('on')); if (on) { place(); menu.classList.add('on'); btn.setAttribute('aria-expanded', 'true'); menu.querySelector('button, a')?.focus({ preventScroll: true }); } else close(); });
    document.addEventListener('click', e => { if (!menu.contains(e.target)) close(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && menu.classList.contains('on')) { close(); btn.focus(); } });
    window.addEventListener('resize', () => menu.classList.contains('on') && place());
  }

  // Full app bar for the sub-pages. The portfolio dashboard has its own header and calls mountInto().
  function mountAppBar(cur) {
    const host = $('#appbar'); if (!host) return;
    host.innerHTML = `<div class="flex items-center gap-3">
        <a href="${me.home}" class="round-btn" aria-label="Ledgerline home" style="color: var(--hl)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 2.5c.6 4.6 2.6 7.6 7.5 9.5-4.9 1.9-6.9 4.9-7.5 9.5-.6-4.6-2.6-7.6-7.5-9.5 4.9-1.9 6.9-4.9 7.5-9.5z"/></svg></a>
        <span class="hidden sm:block font-display text-[22px]" style="font-weight: 500">Ledgerline</span>
        <div class="ml-auto flex items-center gap-2">${dataPill()}${bellBtn(0)}${personaBtn}${window.UI.themeSwitchHtml}</div>
      </div>
      ${PAGES.filter(p => p.roles.includes(me.role)).length > 1 ? `<nav class="app-nav app-nav-scroll mt-4" aria-label="Pages">${navHtml(cur)}</nav>` : ''}`;
    finish();
  }
  function mountInto(slot, cur, opts = {}) {
    if (!slot) return;
    slot.innerHTML = dataPill() + bellBtn(0) + personaBtn;
    const nav = $('#dashNav'); if (nav) nav.innerHTML = navHtml(cur);
    finish(opts);
  }
  function finish(opts = {}) {
    const n = popovers();
    const b = $('#alertBtn'); if (b && n) { b.insertAdjacentHTML('beforeend', `<span class="badge num">${n}</span>`); b.setAttribute('aria-label', `Alerts, ${n}`); }
    wirePop('personaBtn', 'personaMenu'); wirePop('alertBtn', 'alertMenu');
    $('#signOut')?.addEventListener('click', () => {
      L.logAudit(me.name, 'Signed out');
      try { localStorage.removeItem('ll-session'); sessionStorage.removeItem('ll-session'); } catch (e) {}
      location.href = 'login.html?signedout=1';
    });
    $$('[data-persona]').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.persona; try { localStorage.setItem('ll-persona', k); } catch (e) {}
      const next = PERSONAS[k];
      const pg = PAGES.find(p => p.key === page);
      location.href = pg && pg.roles.includes(next.role) && page !== 'today' ? location.pathname.split('/').pop() : next.home;
    }));
    if (opts.theme !== false) window.UI.initTheme();
    const blocked = new URLSearchParams(location.search).get('blocked');
    if (blocked) { const pg = PAGES.find(p => p.key === blocked); setTimeout(() => window.UI.toast(`${pg ? pg.label : 'That page'} is not part of the ${me.title.toLowerCase()} role, so you are on your home page.`), 300); history.replaceState(null, '', location.pathname + location.search.replace(/[?&]blocked=[^&]*/, '').replace(/^&/, '?')); }
  }

  return { me, PERSONAS, PAGES, scope, scopeIds, inScope, can, isInternal, alerts, mountAppBar, mountInto };
})();
