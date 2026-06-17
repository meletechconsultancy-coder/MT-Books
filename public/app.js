/* ═══════════════════════════════════════════════════════════════
   MT Books — Payroll & Petty Cash — app.js
   All API calls use JWT Bearer token (matching NBV IT Asset pattern)
   ═══════════════════════════════════════════════════════════════ */

const API = '';   // same origin
let TOKEN    = localStorage.getItem('pc_token') || '';
let CURR_USER = JSON.parse(localStorage.getItem('pc_user') || 'null');
let SETTINGS  = {};
let CATS      = [];
const DEFAULT_BRAND_LOGO = '/images/mt-books-logo.png?v=6';

const CAT_BADGE = {
  'Office Supplies':      'badge-blue',
  'Transport':            'badge-amber',
  'Cleaning Supplies':    'badge-green',
  'Repairs & Maintenance':'badge-red',
  'Refreshments':         'badge-teal',
  'Miscellaneous':        'badge-gray',
};
const CAT_COLOR = {
  'Office Supplies':      '#378ADD',
  'Transport':            '#EF9F27',
  'Cleaning Supplies':    '#639922',
  'Repairs & Maintenance':'#E24B4A',
  'Refreshments':         '#1D9E75',
  'Miscellaneous':        '#888780',
};

/* ── API helper ─────────────────────────────────────────── */
async function api(path, opts = {}) {
  try {
    const r = await fetch(API + path, {
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${TOKEN}` },
      ...opts,
    });
    if (r.status === 401) { doLogout(); return null; }
    return r.json();
  } catch(e) {
    console.error('API:', path, e);
    return null;
  }
}

function fmtVUV(n) { return 'VT ' + Math.round(n || 0).toLocaleString(); }
function today()   { return new Date().toISOString().split('T')[0]; }
function fmtMonth(s) {
  if (!s) return s;
  const [y,m] = s.split('-');
  return new Date(y, m-1).toLocaleDateString('en', { month:'long', year:'numeric' });
}

function applyCompanyBranding(data) {
  const logo = (data && data.logoData) ? data.logoData : DEFAULT_BRAND_LOGO;
  const loginImg = document.getElementById('brand-logo-login');
  const topImg = document.getElementById('brand-logo-topbar');
  if (loginImg) loginImg.src = logo;
  if (topImg) topImg.src = logo;
  if (data && data.name) {
    const sub = document.getElementById('login-company-subtitle');
    if (sub) sub.textContent = data.name;
    const topCo = document.getElementById('topbar-company');
    if (topCo) {
      topCo.textContent = data.name + ' · Accounting & Finance';
      topCo.dataset.companyBranded = '1';
    }
  }
}

async function loadCompanyBranding() {
  try {
    const res = await fetch('/api/wm/public/company');
    if (!res.ok) return;
    applyCompanyBranding(await res.json());
  } catch (e) { /* use defaults */ }
}

window.addEventListener('message', (e) => {
  if (!e.data || e.data.source !== 'mtbooks-payroll') return;
  if (e.data.action === 'companyBrandingUpdated') {
    applyCompanyBranding({ logoData: e.data.logoData, name: e.data.name });
  }
});

function showToast(msg, isErr = false) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.style.background = isErr ? '#A32D2D' : '#1C1C1A';
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 3000);
}

/* ── Auth ───────────────────────────────────────────────── */
async function doLogin() {
  const username = document.getElementById('login-username').value.trim();
  const password = document.getElementById('login-password').value;
  const btn      = document.getElementById('login-btn');
  const errEl    = document.getElementById('login-error');

  if (!username || !password) { showLoginError('Please enter username and password.'); return; }
  btn.disabled = true; btn.textContent = 'Signing in…';

  const res = await fetch('/api/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  }).catch(() => null);

  btn.disabled = false; btn.textContent = 'Sign In →';

  if (!res || !res.ok) {
    const data = res ? await res.json() : {};
    showLoginError(data.error || 'Login failed. Check credentials.');
    return;
  }
  const data = await res.json();
  TOKEN = data.token;
  CURR_USER = data.user;
  localStorage.setItem('pc_token', TOKEN);
  localStorage.setItem('pc_user', JSON.stringify(CURR_USER));
  errEl.style.display = 'none';
  launchApp();
}

function showLoginError(msg) {
  const e = document.getElementById('login-error');
  e.textContent = msg; e.style.display = 'block';
}

function doLogout() {
  TOKEN = ''; CURR_USER = null;
  localStorage.removeItem('pc_token');
  localStorage.removeItem('pc_user');
  if (typeof WmNav !== 'undefined') WmNav.resetSession();
  document.getElementById('app-page').style.display   = 'none';
  document.getElementById('login-page').style.display = 'flex';
  document.getElementById('login-username').value = '';
  document.getElementById('login-password').value = '';
}

document.getElementById('login-password').addEventListener('keydown', e => {
  if (e.key === 'Enter') doLogin();
});
document.getElementById('login-username').addEventListener('keydown', e => {
  if (e.key === 'Enter') document.getElementById('login-password').focus();
});

/* ── App launch ─────────────────────────────────────────── */
async function launchApp() {
  document.getElementById('login-page').style.display = 'none';
  document.getElementById('app-page').style.display   = 'flex';

  // Topbar
  document.getElementById('hdr-user').textContent = CURR_USER.full_name || CURR_USER.username;
  document.getElementById('hdr-role').textContent = CURR_USER.role;

  // Role-based UI
  const isEditor  = ['admin','manager','cashier'].includes(CURR_USER.role);
  const isManager = ['admin','manager'].includes(CURR_USER.role);
  const isAdmin   = CURR_USER.role === 'admin';

  document.querySelectorAll('.editor-only').forEach(el => el.style.display = isEditor ? '' : 'none');
  document.querySelectorAll('.manager-only').forEach(el => el.style.display = isManager ? '' : 'none');

  WmNav.buildNav(CURR_USER.role);

  // Export link with token
  document.getElementById('export-btn').href = `/api/export/vouchers?token=${TOKEN}`;

  await Promise.all([
    loadSettings(),
    loadCategories(),
    loadCompanyBranding(),
    checkHealth(),
    typeof WmNav.preloadPayroll === 'function' ? WmNav.preloadPayroll() : Promise.resolve(),
  ]);
  const startTab = WmNav.defaultTab(CURR_USER.role);
  showTab(startTab);
}

async function loadSettings() {
  const res = await api('/api/settings');
  if (res?.data) {
    SETTINGS = res.data;
    document.getElementById('hdr-float').textContent = fmtVUV(parseFloat(SETTINGS.float||0));
    const co = document.getElementById('topbar-company');
    if (co && SETTINGS.biz_name && !co.dataset.companyBranded) {
      co.textContent = SETTINGS.biz_name + ' · Accounting & Finance';
    }
  }
}

async function loadCategories() {
  const res = await api('/api/categories');
  if (res?.data) CATS = res.data;
}

async function checkHealth() {
  const res = await api('/api/health');
  const dot = document.getElementById('conn-dot');
  const hEl = document.getElementById('api-health');
  if (res?.status === 'ok') {
    dot.className = 'conn-dot ok';
    if (hEl) hEl.innerHTML = '<span class="badge badge-green">✓ Connected</span>';
  } else {
    dot.className = 'conn-dot err';
    if (hEl) hEl.innerHTML = '<span class="badge badge-red">✗ Error</span>';
  }
}

/* ── Tab navigation ─────────────────────────────────────── */
function paneIdForTab(t) {
  if (typeof WmNav !== 'undefined' && WmNav.isWmTab(t)) return 'wm-app';
  return t;
}

function showTab(t) {
  const tabs = typeof WmNav !== 'undefined' ? WmNav.ALL_TABS : ['dashboard','register','vouchers','summary','users','settings'];
  tabs.forEach(s => {
    const paneKey = paneIdForTab(s);
    const pane = document.getElementById('pane-' + paneKey);
    const tab  = document.getElementById('tab-' + s);
    const active = s === t;
    const isWm = typeof WmNav !== 'undefined' && WmNav.isWmTab(s);
    const show = isWm ? (typeof WmNav !== 'undefined' && WmNav.isWmTab(t)) : active;
    if (pane) pane.style.display = show ? 'block' : 'none';
    if (tab)  tab.classList.toggle('active', active);
    document.querySelectorAll(`.nav-btn[data-tab="${s}"]`).forEach(btn => btn.classList.toggle('active', active));
  });
  if (typeof WmNav !== 'undefined') WmNav.expandSectionForTab(t);
  if (t === 'dashboard') renderDashboard();
  if (t === 'register')  renderRegister();
  if (t === 'vouchers')  renderVouchers();
  if (t === 'summary')   renderSummary();
  if (t === 'users')     renderUsers();
  if (t === 'settings')  renderSettings();
  if (typeof WmNav !== 'undefined') WmNav.onShowTab(t);
}

/* ── Dashboard ──────────────────────────────────────────── */
async function renderDashboard() {
  const res = await api('/api/dashboard');
  if (!res?.data) return;
  const d = res.data;

  document.getElementById('m-float').textContent = fmtVUV(d.float);
  document.getElementById('m-cash').textContent  = fmtVUV(d.cash_on_hand);
  document.getElementById('m-spent').textContent = fmtVUV(d.month_spent);
  document.getElementById('m-spent-sub').textContent = `${d.month_count} transaction${d.month_count!==1?'s':''} this month`;
  document.getElementById('hdr-float').textContent = fmtVUV(d.float);
  document.getElementById('hdr-cash').textContent  = fmtVUV(d.cash_on_hand);

  const pct = d.float > 0 ? Math.min(100, Math.round((d.float - d.cash_on_hand) / d.float * 100)) : 0;
  document.getElementById('m-pct').textContent = pct + '%';
  const bar = document.getElementById('m-prog');
  bar.style.width = pct + '%';
  bar.className = 'progress-fill' + (pct > 80 ? ' danger' : pct > 50 ? ' warn' : '');

  // Category chart
  const catEl = document.getElementById('cat-chart');
  if (!d.by_category.length) {
    catEl.innerHTML = '<div class="empty">No expenses recorded yet</div>';
  } else {
    const max = d.by_category[0].total;
    catEl.innerHTML = d.by_category.map(c => `
      <div style="margin-bottom:10px">
        <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:3px">
          <span style="color:var(--text2)">${c.name}</span>
          <span style="font-weight:600">${fmtVUV(c.total)}</span>
        </div>
        <div class="progress-bar"><div style="height:100%;border-radius:3px;background:${CAT_COLOR[c.name]||'#888'};width:${max?Math.round(c.total/max*100):0}%;transition:width 0.4s"></div></div>
      </div>`).join('');
  }

  // Recent
  const recentEl = document.getElementById('recent-list');
  if (!d.recent.length) {
    recentEl.innerHTML = '<div class="empty">No transactions yet</div>';
  } else {
    recentEl.innerHTML = d.recent.map(t => `
      <div class="recent-item">
        <div>
          <div style="font-size:13px;font-weight:500">${t.description}</div>
          <div class="recent-meta">${t.entry_date} · ${t.category_name || t.entry_type}</div>
        </div>
        <span class="${t.cash_out>0?'amount-out':'amount-in'}">
          ${t.cash_out>0?fmtVUV(t.cash_out):'+'+fmtVUV(t.cash_in)}
        </span>
      </div>`).join('');
  }

  // Reconciliation status
  document.getElementById('recon-status').innerHTML = `
    <div class="recon-row"><span>Petty Cash Float</span><span>${fmtVUV(d.float)}</span></div>
    <div class="recon-row"><span>Cash on Hand</span><span>${fmtVUV(d.cash_on_hand)}</span></div>
    <div class="recon-row"><span>Total Vouchers</span><span class="amount-out">${fmtVUV(d.total_expenses)}</span></div>
    <div class="recon-row"><span>Total Replenishments</span><span class="amount-in">+${fmtVUV(d.total_repl)}</span></div>
    <div class="recon-row recon-total">
      <span>Balance Status</span>
      <span class="${d.is_balanced?'status-ok':'status-err'}">${d.is_balanced?'✓ Balanced':'⚠ Discrepancy detected'}</span>
    </div>`;
}

/* ── Register ───────────────────────────────────────────── */
async function renderRegister() {
  const res = await api('/api/register');
  if (!res?.data) return;
  const rows = res.data;
  const tbody = document.getElementById('register-tbody');
  const floatVal = parseFloat(SETTINGS.float || 0);

  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="empty">No transactions yet. Click "New Transaction" to start.</td></tr>';
    return;
  }

  let html = `<tr style="background:var(--surface2)">
    <td colspan="3" style="font-size:12px;color:var(--text2);font-style:italic">Opening Balance</td>
    <td></td><td></td><td></td>
    <td style="font-weight:700">${fmtVUV(floatVal)}</td>
  </tr>`;

  html += rows.map(r => {
    const badge = r.category_name
      ? `<span class="badge ${CAT_BADGE[r.category_name]||'badge-gray'}">${r.category_name}</span>`
      : `<span class="badge badge-green">Replenishment</span>`;
    return `<tr>
      <td>${r.entry_date}</td>
      <td><span class="voucher-num">${r.voucher_no||'—'}</span></td>
      <td>${r.description}</td>
      <td>${badge}</td>
      <td>${r.cash_out>0?`<span class="amount-out">${fmtVUV(r.cash_out)}</span>`:''}</td>
      <td>${r.cash_in>0?`<span class="amount-in">${fmtVUV(r.cash_in)}</span>`:''}</td>
      <td style="font-weight:600">${fmtVUV(r.balance)}</td>
    </tr>`;
  }).join('');
  tbody.innerHTML = html;
}

/* ── Vouchers ───────────────────────────────────────────── */
async function renderVouchers() {
  const res = await api('/api/vouchers');
  if (!res?.data) return;
  const tbody = document.getElementById('voucher-tbody');
  const isManager = ['admin','manager'].includes(CURR_USER.role);

  if (!res.data.length) {
    tbody.innerHTML = `<tr><td colspan="${isManager?10:9}" class="empty">No vouchers yet</td></tr>`;
    return;
  }
  tbody.innerHTML = res.data.map(v => {
    const rb = v.receipt==='Yes'?'badge-green':v.receipt==='Pending'?'badge-amber':'badge-red';
    const sb = v.status==='Approved'?'badge-green':v.status==='Rejected'?'badge-red':'badge-amber';
    const delBtn = isManager
      ? `<td><button class="btn btn-sm btn-danger" onclick="deleteVoucher(${v.id},'${v.voucher_no}')">Delete</button></td>`
      : '';
    return `<tr>
      <td><span class="voucher-num">${v.voucher_no}</span></td>
      <td>${v.date}</td>
      <td>${v.payee}</td>
      <td>${v.department||'—'}</td>
      <td>${v.description}</td>
      <td style="text-align:right;font-weight:600">${fmtVUV(v.amount)}</td>
      <td>${v.approved_by||'—'}</td>
      <td><span class="badge ${rb}">${v.receipt}</span></td>
      <td><span class="badge ${sb}">${v.status}</span></td>
      ${delBtn}
    </tr>`;
  }).join('');
}

async function deleteVoucher(id, no) {
  if (!confirm(`Delete voucher ${no}? This cannot be undone.`)) return;
  const res = await api(`/api/vouchers/${id}`, { method: 'DELETE' });
  if (res?.status==='ok') { showToast('Voucher deleted'); await renderAll(); }
  else showToast(res?.error||'Delete failed', true);
}

/* ── Summary ────────────────────────────────────────────── */
async function renderSummary() {
  const month = document.getElementById('summary-month').value;
  const res   = await api(`/api/summary${month?'?month='+month:''}`);
  if (!res?.data) return;
  const d = res.data;

  // Month selector
  const sel = document.getElementById('summary-month');
  const cur = sel.value;
  sel.innerHTML = '<option value="">All months</option>' +
    d.months.map(m => `<option value="${m}"${m===cur?' selected':''}>${fmtMonth(m)}</option>`).join('');

  const cats  = d.by_category;
  const total = cats.reduce((s,c) => s+c.total, 0);

  // Category table
  document.getElementById('summary-cat').innerHTML = cats.length
    ? `<table>
        <thead><tr><th>Category</th><th style="text-align:right">Amount</th><th style="text-align:right">%</th></tr></thead>
        <tbody>${cats.map(c=>`<tr>
          <td><span class="badge ${CAT_BADGE[c.name]||'badge-gray'}">${c.name}</span></td>
          <td style="text-align:right;font-weight:600">${fmtVUV(c.total)}</td>
          <td style="text-align:right;color:var(--text2)">${total?Math.round(c.total/total*100):0}%</td>
        </tr>`).join('')}</tbody>
        <tfoot><tr style="font-weight:700"><td>Total</td><td style="text-align:right">${fmtVUV(total)}</td><td style="text-align:right">100%</td></tr></tfoot>
       </table>`
    : '<div class="empty">No expenses for this period</div>';

  // Reconciliation
  document.getElementById('summary-recon').innerHTML = `
    <div class="recon-row"><span>Float</span><span>${fmtVUV(d.float)}</span></div>
    <div class="recon-row"><span>Total Expenses</span><span class="amount-out">${fmtVUV(d.total_expenses)}</span></div>
    <div class="recon-row"><span>Replenishments</span><span class="amount-in">+${fmtVUV(d.total_repl)}</span></div>
    <div class="recon-row"><span>Cash on Hand</span><span>${fmtVUV(d.cash_on_hand)}</span></div>
    <div class="recon-row recon-total"><span>Balance</span>
      <span class="${d.is_balanced?'status-ok':'status-err'}">${d.is_balanced?'✓ Balanced':'⚠ Review needed'}</span>
    </div>`;

  // Bar chart
  const barsEl = document.getElementById('summary-bars');
  if (!cats.length) { barsEl.innerHTML = '<div class="empty">No data</div>'; return; }
  const maxAmt = cats[0].total;
  barsEl.innerHTML = `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(90px,1fr));gap:8px;align-items:end;height:180px;padding-bottom:28px">
    ${cats.map(c=>{const h=Math.round(c.total/maxAmt*140);return`<div style="display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%">
      <span style="font-size:11px;color:var(--text2);margin-bottom:4px;font-weight:600">${fmtVUV(c.total)}</span>
      <div style="width:100%;max-width:60px;border-radius:4px 4px 0 0;background:${CAT_COLOR[c.name]||'#888'};height:${h}px"></div>
      <span style="font-size:10px;text-align:center;color:var(--text2);margin-top:5px;line-height:1.3">${c.name}</span>
    </div>`}).join('')}
  </div>`;
}

/* ── Users ──────────────────────────────────────────────── */
async function renderUsers() {
  const res = await api('/api/users');
  if (!res) return;
  const tbody = document.getElementById('users-tbody');
  if (!res.length) { tbody.innerHTML = '<tr><td colspan="6" class="empty">No users found</td></tr>'; return; }
  tbody.innerHTML = res.map(u => `<tr>
    <td><span class="voucher-num">${u.username}</span></td>
    <td>${u.full_name||'—'}</td>
    <td><span class="badge ${u.role==='admin'?'badge-red':u.role==='manager'?'badge-amber':u.role==='cashier'?'badge-blue':'badge-gray'}">${u.role}</span></td>
    <td>${u.email||'—'}</td>
    <td>${u.created_at?.split('T')[0]||u.created_at||'—'}</td>
    <td>${u.id!==CURR_USER?.id?`<button class="btn btn-sm btn-danger" onclick="deleteUser(${u.id},'${u.username}')">Delete</button>`:''}</td>
  </tr>`).join('');
}

function openAddUser() { document.getElementById('modal-user').classList.add('open'); }
async function saveUser() {
  const payload = {
    username:  document.getElementById('u-username').value.trim(),
    password:  document.getElementById('u-password').value,
    full_name: document.getElementById('u-fullname').value.trim(),
    role:      document.getElementById('u-role').value,
    email:     document.getElementById('u-email').value.trim(),
  };
  if (!payload.username || !payload.password) { showToast('Username and password required', true); return; }
  const res = await api('/api/users', { method:'POST', body:JSON.stringify(payload) });
  if (res?.success) { showToast('User added'); closeModal('modal-user'); await renderUsers(); }
  else showToast(res?.error||'Failed to add user', true);
}
async function deleteUser(id, username) {
  if (!confirm(`Delete user "${username}"? This cannot be undone.`)) return;
  const res = await api(`/api/users/${id}`, { method: 'DELETE' });
  if (res?.success) { showToast('User deleted'); await renderUsers(); }
  else showToast(res?.error||'Delete failed', true);
}

/* ── Settings ───────────────────────────────────────────── */
async function renderSettings() {
  await loadSettings();
  document.getElementById('cfg-float').value       = SETTINGS.float||'';
  document.getElementById('cfg-biz').value         = SETTINGS.biz_name||'';
  document.getElementById('cfg-custodian').value   = SETTINGS.custodian||'';
  document.getElementById('cfg-email').value       = SETTINGS.custodian_email||'';
  document.getElementById('cfg-limit-super').value = SETTINGS.limit_super||'';
  document.getElementById('cfg-limit-mgr').value   = SETTINGS.limit_mgr||'';

  const cRes = await api('/api/categories');
  if (cRes?.data) {
    document.getElementById('cat-table-body').innerHTML = cRes.data.map(c=>`<tr>
      <td><span class="badge badge-gray">${c.code}</span></td>
      <td>${c.name}</td>
      <td style="color:var(--text2)">${c.description||'—'}</td>
    </tr>`).join('');
  }
  await checkHealth();
}

async function saveSettings() {
  const payload = {
    float:           document.getElementById('cfg-float').value,
    biz_name:        document.getElementById('cfg-biz').value,
    custodian:       document.getElementById('cfg-custodian').value,
    custodian_email: document.getElementById('cfg-email').value,
    limit_super:     document.getElementById('cfg-limit-super').value,
    limit_mgr:       document.getElementById('cfg-limit-mgr').value,
  };
  const res = await api('/api/settings', { method:'POST', body:JSON.stringify(payload) });
  if (res?.status==='ok') {
    SETTINGS = {...SETTINGS,...payload};
    document.getElementById('hdr-float').textContent = fmtVUV(parseFloat(payload.float||0));
    const ok = document.getElementById('settings-ok');
    ok.style.display='inline'; setTimeout(()=>ok.style.display='none',2500);
    showToast('Settings saved');
  } else showToast(res?.error||'Save failed', true);
}

/* ── Modals ─────────────────────────────────────────────── */
async function openVoucher() {
  // Get next voucher number
  const res = await api('/api/vouchers');
  let num = 1;
  if (res?.data?.length) {
    const last = res.data[0].voucher_no;
    const m = last?.match(/^PC(\d+)$/);
    if (m) num = parseInt(m[1]) + 1;
  }
  document.getElementById('f-date').value     = today();
  document.getElementById('f-vno').value      = `PC${String(num).padStart(3,'0')}`;
  document.getElementById('f-payee').value    = '';
  document.getElementById('f-dept').value     = '';
  document.getElementById('f-desc').value     = '';
  document.getElementById('f-amount').value   = '';
  document.getElementById('f-approver').value = '';
  document.getElementById('f-receipt').value  = 'Yes';

  // Populate categories
  await loadCategories();
  document.getElementById('f-cat').innerHTML = CATS.map(c =>
    `<option value="${c.id}">${c.code} – ${c.name}</option>`
  ).join('');

  const n = document.getElementById('approval-notice');
  n.style.display='none'; n.className='approval-notice';
  document.getElementById('modal-voucher').classList.add('open');
}

function openReplenish() {
  document.getElementById('r-date').value   = today();
  document.getElementById('r-amount').value = '';
  document.getElementById('r-notes').value  = '';
  document.getElementById('modal-replenish').classList.add('open');
}

function openReconcile() {
  const now = new Date();
  document.getElementById('rec-period').value = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
  document.getElementById('rec-notes').value  = '';
  document.getElementById('modal-reconcile').classList.add('open');
}

function openModal(id) { document.getElementById(id).classList.add('open'); }
function closeModal(id) { document.getElementById(id).classList.remove('open'); }

async function checkApproval() {
  const v        = parseFloat(document.getElementById('f-amount').value)||0;
  const limSuper = parseFloat(SETTINGS.limit_super||2000);
  const limMgr   = parseFloat(SETTINGS.limit_mgr||10000);
  const n = document.getElementById('approval-notice');
  if (v<=0) { n.style.display='none'; return; }
  n.style.display='block';
  if (v>limMgr)   { n.className='approval-notice danger'; n.textContent='⚠ Amount exceeds manager limit — must go through normal purchasing procedures.'; }
  else if (v>limSuper) { n.className='approval-notice warn';   n.textContent='ℹ Manager approval required for this amount.'; }
  else                  { n.className='approval-notice ok';     n.textContent='✓ Supervisor approval is sufficient.'; }
}

async function saveVoucher() {
  const amount = parseFloat(document.getElementById('f-amount').value);
  if (!amount||amount<=0) { showToast('Enter a valid amount',true); return; }
  const payee = document.getElementById('f-payee').value.trim();
  if (!payee)  { showToast('Enter a payee name',true); return; }
  const desc  = document.getElementById('f-desc').value.trim();
  if (!desc)   { showToast('Enter a description',true); return; }

  const res = await api('/api/vouchers', { method:'POST', body:JSON.stringify({
    date:        document.getElementById('f-date').value,
    payee,
    department:  document.getElementById('f-dept').value.trim(),
    description: desc,
    category_id: parseInt(document.getElementById('f-cat').value),
    amount,
    approved_by: document.getElementById('f-approver').value.trim(),
    receipt:     document.getElementById('f-receipt').value,
  })});
  if (res?.status==='ok') {
    showToast(`Voucher ${res.data.voucher_no} saved`);
    closeModal('modal-voucher');
    await renderAll();
  } else showToast(res?.error||'Save failed', true);
}

async function saveReplenish() {
  const amount = parseFloat(document.getElementById('r-amount').value);
  if (!amount||amount<=0) { showToast('Enter a valid amount',true); return; }
  const res = await api('/api/register/replenish', { method:'POST', body:JSON.stringify({
    date:        document.getElementById('r-date').value,
    amount,
    description: document.getElementById('r-notes').value.trim()||'Float replenishment',
  })});
  if (res?.status==='ok') {
    showToast('Replenishment recorded');
    closeModal('modal-replenish');
    await renderAll();
  } else showToast(res?.error||'Failed', true);
}

async function saveReconcile() {
  const period = document.getElementById('rec-period').value;
  if (!period) { showToast('Select a period',true); return; }
  const res = await api('/api/reconcile', { method:'POST', body:JSON.stringify({
    period,
    notes: document.getElementById('rec-notes').value.trim(),
  })});
  if (res?.status==='ok') {
    showToast(`Reconciliation saved — ${res.data.is_balanced?'Balanced ✓':'Review needed ⚠'}`);
    closeModal('modal-reconcile');
  } else showToast(res?.error||'Failed', true);
}

/* ── Keyboard ───────────────────────────────────────────── */
document.addEventListener('keydown', e => {
  if (e.key==='Escape') ['modal-voucher','modal-replenish','modal-user','modal-reconcile'].forEach(closeModal);
});

/* ── Render active pane ─────────────────────────────────── */
async function renderAll() {
  const tabs = typeof WmNav !== 'undefined' ? WmNav.ALL_TABS : ['dashboard','register','vouchers','summary','users','settings'];
  const active = tabs.find(p => {
    const el = document.getElementById('pane-' + paneIdForTab(p));
    return el && el.style.display !== 'none';
  }) || 'dashboard';
  showTab(active);
}

/* ── Poll server health every 30s ───────────────────────── */
setInterval(checkHealth, 30000);

/* ── Init: auto-login if token exists ───────────────────── */
(async () => {
  if (TOKEN && CURR_USER) {
    // Verify token still valid
    const res = await fetch('/api/health', { headers: { 'Authorization': `Bearer ${TOKEN}` } }).catch(()=>null);
    if (res && res.ok) { await launchApp(); return; }
  }
  // Show login
  document.getElementById('login-page').style.display = 'flex';
  document.getElementById('app-page').style.display   = 'none';
  loadCompanyBranding();
})();
