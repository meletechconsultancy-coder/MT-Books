/**
 * One-time transform: WokManeja server → mountable bridge module
 * Run: node setup-wokmaneja.js
 */
const fs = require('fs');
const path = require('path');

const root = __dirname;
const bridgePath = path.join(root, 'wokmaneja-bridge.js');
let s = fs.readFileSync(bridgePath, 'utf8');

// Remove standalone static + listen
s = s.replace(/app\.use\(express\.static\([^\)]+\)\);\s*\n/, '');
s = s.replace(/\napp\.listen\([\s\S]*$/m, '\n');

// Use mountable router instead of top-level app for WM routes
s = s.replace(/^const app = express\(\);$/m, 'const wmApp = express();');
s = s.replace(/\bapp\.(use|get|post|put|delete)\(/g, 'wmApp.$1(');

// DB path → db/wokmaneja.sqlite under project root
s = s.replace(
  /const isPkg = typeof process\.pkg[^\n]+\nconst dataPath = isPkg[^\n]+;/,
  `const dataPath = path.join(__dirname, 'db');`
);
s = s.replace(/path\.join\(dataPath, 'database\.sqlite'\)/g, "path.join(dataPath, 'wokmaneja.sqlite')");

// Skip license gate when embedded (MT Books integration)
s = s.replace(
  /\/\/ Hardware License Lock Check[\s\S]*?if \(new Date\(licenseData\.expires\) < new Date\(\)\) \{[\s\S]*?\}\s*\n\s*\n\s*const \{ username, password \}/,
  `// License gate skipped in MT Books embedded mode
        if (!global.WM_EMBEDDED) {
        const licRows = await runQuery("SELECT data FROM docs WHERE id = 'app_license' AND collection = 'settings'");
        if (licRows.length === 0) {
            return res.status(402).json({ error: 'License Required', reason: 'missing' });
        }
        }
        const { username, password }`
);

// Fix double-replacement in login if broken - use simpler approach: replace license block start only
// Re-read and apply cleaner patch via marker

// Route prefix: /api/auth → /auth on wmApp mounted at /api/wm
s = s.replace(/wmApp\.(get|post|put|delete)\('\/api\//g, "wmApp.$1('/");

// Auth middleware path
s = s.replace(/wmApp\.use\('\/api',/g, "wmApp.use('/',");

// Export mount function
s += `

let wmMounted = false;

function mountWokManeja(parentApp, { pcAuthMiddleware, jwtSecret } = {}) {
  if (wmMounted) return Promise.resolve();
  wmMounted = true;
  global.WM_EMBEDDED = true;

  if (!fs.existsSync(dataPath)) fs.mkdirSync(dataPath, { recursive: true });

  // SSO: petty cash JWT → WokManeja session
  if (pcAuthMiddleware) {
    parentApp.post('/api/wm/sso', pcAuthMiddleware, async (req, res) => {
      try {
        const roleMap = { admin: 'admin', manager: 'manager' };
        const wmRole = roleMap[req.user.role];
        if (!wmRole) return res.status(403).json({ error: 'Payroll access requires Admin or Manager role' });

        const rows = await runQuery("SELECT data FROM docs WHERE collection = 'users'");
        const users = rows.map(r => JSON.parse(r.data));
        let found = users.find(u => u.username === req.user.username);
        if (!found) {
          found = {
            _id: 'pc-' + req.user.username,
            _created: new Date().toISOString(),
            name: req.user.full_name || req.user.username,
            username: req.user.username,
            password: '',
            role: wmRole,
          };
          await runExec(
            'INSERT INTO docs (id, collection, data) VALUES (?, ?, ?)',
            [found._id, 'users', JSON.stringify(found)]
          );
        } else if (found.role !== wmRole && wmRole === 'admin') {
          found.role = wmRole;
          await runExec('UPDATE docs SET data = ? WHERE id = ? AND collection = ?', [
            JSON.stringify(found), found._id, 'users',
          ]);
        }

        const crypto = require('crypto');
        const token = crypto.randomBytes(32).toString('hex');
        const safeUser = { ...found };
        delete safeUser.password;
        activeSessions.set(token, safeUser);
        res.json({ token, user: safeUser });
      } catch (err) {
        console.error('[WM SSO]', err);
        res.status(500).json({ error: 'SSO failed' });
      }
    });
  }

  parentApp.use('/api/wm', wmApp);
  return new Promise((resolve) => {
    const check = setInterval(() => {
      if (db) { clearInterval(check); resolve(); }
    }, 50);
    setTimeout(() => { clearInterval(check); resolve(); }, 10000);
  });
}

module.exports = { mountWokManeja };
`;

fs.writeFileSync(bridgePath, s);
console.log('wokmaneja-bridge.js transformed');

// Transform app.html for embed + API prefix
const appHtml = path.join(root, 'public', 'wm', 'app.html');
let html = fs.readFileSync(appHtml, 'utf8');
html = html.replace(/fetch\('\/api\//g, "fetch('/api/wm/");
html = html.replace(/fetch\("\/api\//g, 'fetch("/api/wm/');
html = html.replace(/fetch\(\`\/api\//g, 'fetch(`/api/wm/');
html = html.replace(/url\.startsWith\('\/api\/'\)/g, "url.startsWith('/api/wm/')");
html = html.replace(/!url\.startsWith\('\/api\/auth\/'\)/g, "!url.startsWith('/api/wm/auth/')");

const embedScript = `
<style id="wm-embed-style">
  body.wm-embed #page-login,
  body.wm-embed .sidebar,
  body.wm-embed .app-header,
  body.wm-embed .top-header { display: none !important; }
  body.wm-embed #page-main { display: flex !important; }
  body.wm-embed #page-main.hidden { display: flex !important; }
  body.wm-embed .main-layout { margin: 0 !important; }
  body.wm-embed #content-area { padding: 0 !important; max-width: 100% !important; }
  body.wm-embed .content-wrapper { padding: 0.5rem 0 !important; }
</style>
<script>
(function(){
  var EMBED = true;
  document.body.classList.add('wm-embed');
  window.addEventListener('message', function(e) {
    if (!e.data || e.data.source !== 'mtbooks') return;
    if (e.data.action === 'showSection' && typeof showSection === 'function') {
      showSection(e.data.id);
      var item = (MENUS[APP.currentUser && APP.currentUser.role] || []).find(function(x){ return x.id === e.data.id; });
      if (item) {
        if (e.data.id === 'records') renderRecords();
        if (e.data.id === 'staff') { renderStaffTable(); setNextEmpId(); }
        if (e.data.id === 'users') { renderUsersTable(); populateStaffLinkDropdown(); }
        if (e.data.id === 'dashboard') renderDashboard();
        if (e.data.id === 'database') renderDBStats();
        if (e.data.id === 'audit') renderAuditLogs();
        if (e.data.id === 'company') renderCompanySettings();
        if (e.data.id === 'archive') renderArchiveTable();
        if (e.data.id === 'hr') { refreshHRStaffDropdown(); renderHRTable(); renderHRSummary(); }
        if (e.data.id === 'bulk') renderBulkTable();
        if (e.data.id === 'updates') loadVersionInfo();
        if (e.data.id === 'payslip') { refreshStaffDropdown(); setTodayPayDate(); }
      }
    }
  });
  window.wmInitEmbed = async function(token, user, section) {
    sessionStorage.setItem('api_token', token);
    sessionStorage.setItem('api_user', JSON.stringify(user));
    APP.currentUser = user;
    await DB.init();
    if (typeof seedDB === 'function') seedDB();
    document.getElementById('page-login').classList.add('hidden');
    document.getElementById('page-main').classList.remove('hidden');
    if (typeof changeLang === 'function') changeLang();
    if (typeof renderNotifBadge === 'function') renderNotifBadge();
    if (typeof startNotifPolling === 'function') startNotifPolling();
    if (typeof refreshDeptDropdown === 'function') refreshDeptDropdown();
    showSection(section || 'dashboard');
    if (section === 'dashboard' && typeof renderDashboard === 'function') renderDashboard();
    if (section === 'company' && typeof renderCompanySettings === 'function') renderCompanySettings();
    window.parent.postMessage({ source: 'mtbooks-payroll', action: 'ready' }, '*');
  };
})();
</script>`;

html = html.replace(/\n<\/body>\s*<\/html>\s*$/i, embedScript + '\n</body></html>');
fs.writeFileSync(appHtml, html);
console.log('public/wm/app.html transformed');
