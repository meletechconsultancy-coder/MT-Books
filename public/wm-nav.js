/* MT Books — Payroll & HR navigation (embedded) */
const WmNav = (function () {
  const WM_SECTIONS = {
    'wm-dashboard': 'dashboard',
    'wm-payslip': 'payslip',
    'wm-bulk': 'bulk',
    'wm-records': 'records',
    'wm-hr': 'hr',
    'wm-staff': 'staff',
    'wm-timesheets': 'timesheets',
    'wm-ts-summary': 'ts-summary',
    'wm-ts-overtime': 'ts-overtime',
    'wm-company': 'company',
    'wm-users': 'users',
    'wm-roles': 'roles',
    'wm-compliance': 'compliance',
    'wm-updates': 'updates',
    'wm-database': 'database',
    'wm-audit': 'audit',
    'wm-archive': 'archive',
    'wm-docs': 'docs',
  };

  const PAYROLL_ITEMS = [
    { id: 'wm-dashboard', label: 'Dashboard' },
    { id: 'wm-payslip', label: 'Create Payslip' },
    { id: 'wm-bulk', label: 'Bulk Payslip' },
    { id: 'wm-records', label: 'Payslip Records' },
    { id: 'wm-hr', label: 'Leave & Advance' },
    { id: 'wm-staff', label: 'Staff Management' },
    { id: 'wm-timesheets', label: 'Staff Timesheets' },
    { id: 'wm-ts-summary', label: 'Summary Reports' },
    { id: 'wm-ts-overtime', label: 'Overtime Tracking' },
  ];

  function pettyCashItems(role) {
    const items = [
      { id: 'dashboard', label: 'Dashboard' },
      { id: 'register', label: 'Register' },
      { id: 'vouchers', label: 'Vouchers' },
      { id: 'summary', label: 'Monthly Summary' },
    ];
    if (role === 'cashier' || role === 'viewer') {
      items.push({ id: 'settings', label: 'Petty Cash Settings' });
    }
    return items;
  }

  function adminItems(role) {
    const items = [];
    if (hasPayrollAccess(role)) {
      items.push(
        { id: 'wm-company', label: 'Company Settings' },
        { id: 'wm-users', label: 'User Management' },
        { id: 'wm-roles', label: 'Roles & Permissions' },
        { id: 'wm-compliance', label: 'Compliance Report' },
      );
      if (role === 'admin') {
        items.push(
          { id: 'wm-updates', label: 'App Updates' },
          { id: 'wm-database', label: 'Database Manager' },
          { id: 'wm-audit', label: 'Audit Logs' },
          { id: 'wm-archive', label: 'Trash Bin' },
        );
      }
      items.push({ id: 'wm-docs', label: 'User Guides' });
    }
    if (role === 'admin' || role === 'manager') {
      items.push({ id: 'settings', label: 'Petty Cash Settings' });
    }
    return items;
  }

  let wmToken = null;
  let wmReady = false;
  let pendingSection = 'dashboard';
  let preloadPromise = null;

  function setLoading(active) {
    const wrap = document.querySelector('.wm-pane-wrap');
    const el = document.getElementById('wm-loading');
    if (wrap) wrap.classList.toggle('is-loading', !!active);
    if (el) el.classList.toggle('is-active', !!active);
  }

  function bootIframe(frame, token, section) {
    const wmUser = {
      username: CURR_USER.username,
      name: CURR_USER.full_name || CURR_USER.username,
      role: CURR_USER.role === 'admin' ? 'admin' : 'manager',
    };
    const run = () => {
      if (frame.contentWindow && typeof frame.contentWindow.wmInitEmbed === 'function') {
        frame.contentWindow.wmInitEmbed(token, wmUser, section || pendingSection);
        return true;
      }
      return false;
    };
    if (run()) return;
    frame.onload = () => run();
  }

  function hasPayrollAccess(role) {
    return role === 'admin' || role === 'manager';
  }

  function getMenus(role) {
    const menus = [];

    if (hasPayrollAccess(role)) {
      menus.push({ section: 'payroll', label: 'Payroll & HR', items: PAYROLL_ITEMS });
    }

    menus.push({ section: 'petty-cash', label: 'Petty Cash', items: pettyCashItems(role) });

    const admin = adminItems(role);
    if (admin.length) {
      menus.push({ section: 'admin', label: 'Admin', items: admin });
    }

    return menus;
  }

  const ALL_TABS = [
    ...Object.keys(WM_SECTIONS),
    'dashboard', 'register', 'vouchers', 'summary', 'settings',
  ];

  function isWmTab(tab) {
    return tab.startsWith('wm-');
  }

  function toggleNavSection(sectionId) {
    const el = document.querySelector(`.nav-section[data-section="${sectionId}"]`);
    if (!el) return;
    el.classList.toggle('collapsed');
    localStorage.setItem('mt_nav_' + sectionId, el.classList.contains('collapsed') ? '1' : '0');
  }

  function expandSectionForTab(tabId) {
    document.querySelectorAll('.nav-section').forEach(sec => {
      const has = sec.querySelector(`.nav-btn[data-tab="${tabId}"]`);
      if (has) {
        sec.classList.remove('collapsed');
        localStorage.setItem('mt_nav_' + sec.dataset.section, '0');
      }
    });
  }

  function buildNav(role) {
    const nav = document.getElementById('sidebar-nav');
    if (!nav) return;
    nav.innerHTML = '';
    getMenus(role).forEach(group => {
      const collapsed = localStorage.getItem('mt_nav_' + group.section) === '1';
      const section = document.createElement('div');
      section.className = 'nav-section' + (collapsed ? ' collapsed' : '');
      section.dataset.section = group.section;
      section.innerHTML = `
        <button type="button" class="nav-section-toggle" onclick="WmNav.toggleNavSection('${group.section}')">
          <span class="nav-section-label">${group.label}</span>
          <span class="nav-section-chevron">▾</span>
        </button>
        <div class="nav-section-items"></div>`;
      const items = section.querySelector('.nav-section-items');
      group.items.forEach(item => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'nav-btn';
        btn.dataset.tab = item.id;
        btn.textContent = item.label;
        btn.onclick = () => showTab(item.id);
        items.appendChild(btn);
      });
      nav.appendChild(section);
    });
  }

  function getIframe() {
    return document.getElementById('wm-iframe');
  }

  function postToWm(sectionId) {
    const frame = getIframe();
    if (!frame || !frame.contentWindow) return;
    frame.contentWindow.postMessage({ source: 'mtbooks', action: 'showSection', id: sectionId }, '*');
  }

  async function initEmbed(token) {
    wmToken = token;
    const frame = getIframe();
    if (!frame) return;
    wmReady = false;
    setLoading(true);
    return new Promise((resolve) => {
      const onReady = (e) => {
        if (e.data && e.data.source === 'mtbooks-payroll' && e.data.action === 'ready') {
          window.removeEventListener('message', onReady);
          wmReady = true;
          setLoading(false);
          resolve();
        }
      };
      window.addEventListener('message', onReady);
      const url = '/wm/app.html?embed=1';
      if (frame.src && frame.src.includes('/wm/app.html')) {
        bootIframe(frame, token, pendingSection);
      } else {
        frame.onload = () => bootIframe(frame, token, pendingSection);
        frame.src = url;
      }
      setTimeout(() => {
        window.removeEventListener('message', onReady);
        setLoading(false);
        resolve();
      }, 15000);
    });
  }

  async function preloadPayroll() {
    if (!hasPayrollAccess(CURR_USER?.role)) return;
    if (preloadPromise) return preloadPromise;
    preloadPromise = (async () => {
      try {
        const token = await ensureWmSession();
        const frame = getIframe();
        if (!frame?.src?.includes('/wm/app.html') || !wmReady) {
          await initEmbed(token);
        }
      } catch (e) {
        console.warn('Payroll preload failed', e);
        preloadPromise = null;
      }
    })();
    return preloadPromise;
  }

  async function ensureWmSession() {
    if (wmToken) return wmToken;
    const res = await api('/api/wm/sso', { method: 'POST', body: '{}' });
    if (!res || !res.token) throw new Error('Payroll SSO failed');
    wmToken = res.token;
    return wmToken;
  }

  async function onShowTab(tab) {
    if (!isWmTab(tab)) return;
    if (!hasPayrollAccess(CURR_USER?.role)) {
      showToast('Payroll access requires Admin or Manager role', true);
      showTab('dashboard');
      return;
    }
    pendingSection = WM_SECTIONS[tab] || 'dashboard';
    try {
      if (preloadPromise && !wmReady) {
        setLoading(true);
        await preloadPromise;
      }
      const token = await ensureWmSession();
      const frame = getIframe();
      if (!frame.src || !frame.src.includes('/wm/app.html')) {
        await initEmbed(token);
      } else if (wmReady) {
        postToWm(pendingSection);
      } else {
        setLoading(true);
        await new Promise((resolve) => {
          const onReady = (e) => {
            if (e.data?.source === 'mtbooks-payroll' && e.data?.action === 'ready') {
              window.removeEventListener('message', onReady);
              wmReady = true;
              resolve();
            }
          };
          window.addEventListener('message', onReady);
          bootIframe(frame, token, pendingSection);
          setTimeout(() => {
            window.removeEventListener('message', onReady);
            resolve();
          }, 15000);
        });
        setLoading(false);
        postToWm(pendingSection);
      }
    } catch (e) {
      setLoading(false);
      showToast(e.message || 'Could not load Payroll module', true);
    }
  }

  function defaultTab(role) {
    return hasPayrollAccess(role) ? 'wm-dashboard' : 'dashboard';
  }

  function resetSession() {
    wmToken = null;
    wmReady = false;
    preloadPromise = null;
    setLoading(false);
    const frame = getIframe();
    if (frame) frame.src = 'about:blank';
  }

  return {
    ALL_TABS,
    buildNav,
    toggleNavSection,
    expandSectionForTab,
    onShowTab,
    preloadPayroll,
    defaultTab,
    resetSession,
    isWmTab,
    initEmbed,
  };
})();
