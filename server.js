/**
 * server.js — MT Books | Payroll, HR & Petty Cash
 * Developed by MeleTech Consultancy
 * Architecture: Express + sql.js (SQLite in-memory, persisted to db/petty_cash.bin)
 */

const express    = require('express');
const cors       = require('cors');
const bodyParser = require('body-parser');
const bcrypt     = require('bcryptjs');
const jwt        = require('jsonwebtoken');
const { mountWokManeja } = require('./wokmaneja-bridge');
const initSql    = require('sql.js');
const fs         = require('fs');
const path       = require('path');

const app        = express();
const PORT       = process.env.PORT || 5000;
const JWT_SECRET = 'triplekk-petty-cash-meletech-2026';
const DB_PATH    = path.join(__dirname, 'db', 'petty_cash.bin');

// ── Logging ──────────────────────────────────────────────────────────────────
const LOG_DIR  = path.join(__dirname, 'logs');
const LOG_FILE = path.join(LOG_DIR, 'service.log');
const ERR_FILE = path.join(LOG_DIR, 'service-error.log');
if (!fs.existsSync(LOG_DIR)) fs.mkdirSync(LOG_DIR, { recursive: true });

function ts() {
  const d = new Date(), p = n => String(n).padStart(2,'0');
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}
function log(msg) {
  const line = `[${ts()}] ${msg}\n`;
  process.stdout.write(line);
  try { fs.appendFileSync(LOG_FILE, line); } catch(e) {}
}
function logErr(msg, err) {
  const line = `[${ts()}] ERROR: ${msg}${err ? ' - ' + (err.message||err) : ''}\n`;
  process.stderr.write(line);
  try { fs.appendFileSync(ERR_FILE, line); } catch(e) {}
  try { fs.appendFileSync(LOG_FILE, line); } catch(e) {}
}
process.on('uncaughtException',  err => logErr('Uncaught exception', err));
process.on('unhandledRejection', err => logErr('Unhandled rejection', err));

log('='.repeat(54));
log('MT Books starting...');
log(`Port: ${PORT}  PID: ${process.pid}  Node: ${process.version}`);
log('Developed by MeleTech Consultancy');

app.use(cors());
app.use(bodyParser.json({ limit: '50mb' }));
app.use(express.static(path.join(__dirname, 'public'), {
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache');
    else res.setHeader('Cache-Control', 'public, max-age=3600');
  }
}));

let db;

// ── Database init ─────────────────────────────────────────────────────────────
async function initDB() {
  const SQL = await initSql();
  if (fs.existsSync(DB_PATH)) {
    db = new SQL.Database(fs.readFileSync(DB_PATH));
    runMigrations();
    saveDB();
    log('Database loaded: ' + DB_PATH);
  } else {
    db = new SQL.Database();
    createTables();
    seedData();
    saveDB();
    log('New database created and seeded.');
  }
}

function saveDB() {
  const data = db.export();
  if (!fs.existsSync(path.join(__dirname, 'db'))) fs.mkdirSync(path.join(__dirname, 'db'));
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

function runMigrations() {
  // Safe: add columns if missing
  const tryAlter = sql => { try { db.run(sql); } catch(e) {} };
  tryAlter('ALTER TABLE vouchers ADD COLUMN notes TEXT');
  tryAlter('ALTER TABLE vouchers ADD COLUMN receipt TEXT DEFAULT "Pending"');
  db.run('CREATE INDEX IF NOT EXISTS idx_vouchers_date ON vouchers(date)');
  db.run('CREATE INDEX IF NOT EXISTS idx_register_date ON register(entry_date)');
  db.run('CREATE INDEX IF NOT EXISTS idx_audit_table ON audit_log(table_name)');
}

function createTables() {
  db.run(`CREATE TABLE IF NOT EXISTS settings (
    key        TEXT PRIMARY KEY,
    value      TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS categories (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    code        TEXT NOT NULL UNIQUE,
    name        TEXT NOT NULL UNIQUE,
    description TEXT,
    is_active   INTEGER NOT NULL DEFAULT 1
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS users (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    username   TEXT NOT NULL UNIQUE,
    password   TEXT NOT NULL,
    role       TEXT NOT NULL DEFAULT 'cashier',
    full_name  TEXT,
    email      TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS vouchers (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    voucher_no  TEXT NOT NULL UNIQUE,
    date        TEXT NOT NULL,
    payee       TEXT NOT NULL,
    department  TEXT,
    description TEXT NOT NULL,
    category_id INTEGER REFERENCES categories(id),
    amount      REAL NOT NULL CHECK(amount > 0),
    approved_by TEXT,
    receipt     TEXT NOT NULL DEFAULT 'Pending',
    status      TEXT NOT NULL DEFAULT 'Approved',
    notes       TEXT,
    created_by  TEXT,
    created_at  TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS register (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    entry_date   TEXT NOT NULL,
    voucher_id   INTEGER REFERENCES vouchers(id),
    entry_type   TEXT NOT NULL,
    description  TEXT NOT NULL,
    category_id  INTEGER REFERENCES categories(id),
    cash_out     REAL NOT NULL DEFAULT 0,
    cash_in      REAL NOT NULL DEFAULT 0,
    balance      REAL NOT NULL DEFAULT 0,
    reference    TEXT,
    created_by   TEXT,
    created_at   TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS reconciliations (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    period         TEXT NOT NULL,
    float_amount   REAL NOT NULL,
    cash_remaining REAL NOT NULL,
    total_vouchers REAL NOT NULL,
    total_repl     REAL NOT NULL,
    is_balanced    INTEGER NOT NULL DEFAULT 0,
    notes          TEXT,
    reconciled_by  TEXT,
    reconciled_at  TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS audit_log (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    table_name TEXT NOT NULL,
    record_id  INTEGER,
    action     TEXT NOT NULL,
    changed_by TEXT,
    detail     TEXT,
    logged_at  TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  )`);

  // Indexes
  db.run('CREATE INDEX IF NOT EXISTS idx_vouchers_date ON vouchers(date)');
  db.run('CREATE INDEX IF NOT EXISTS idx_register_date ON register(entry_date)');
  db.run('CREATE INDEX IF NOT EXISTS idx_audit_table ON audit_log(table_name)');
}

function seedData() {
  const now = new Date().toISOString().split('T')[0];

  // Default users
  db.run('INSERT OR IGNORE INTO users (username,password,role,full_name,created_at) VALUES (?,?,?,?,?)',
    ['admin',   bcrypt.hashSync('admin123', 10), 'admin',   'Administrator', now]);
  db.run('INSERT OR IGNORE INTO users (username,password,role,full_name,created_at) VALUES (?,?,?,?,?)',
    ['manager', bcrypt.hashSync('mgr123',   10), 'manager', 'Manager',       now]);
  db.run('INSERT OR IGNORE INTO users (username,password,role,full_name,created_at) VALUES (?,?,?,?,?)',
    ['cashier', bcrypt.hashSync('cash123',  10), 'cashier', 'Cashier',       now]);
  db.run('INSERT OR IGNORE INTO users (username,password,role,full_name,created_at) VALUES (?,?,?,?,?)',
    ['viewer',  bcrypt.hashSync('view123',  10), 'viewer',  'Viewer',        now]);

  // Default settings
  const defaults = [
    ['float',           '50000'],
    ['biz_name',        'MT Books'],
    ['custodian',       ''],
    ['custodian_email', ''],
    ['limit_super',     '2000'],
    ['limit_mgr',       '10000'],
    ['currency',        'VUV'],
    ['currency_sym',    'VT'],
  ];
  defaults.forEach(([k,v]) => db.run('INSERT OR IGNORE INTO settings(key,value) VALUES(?,?)', [k,v]));

  // Categories
  const cats = [
    ['PC01','Office Supplies',      'Stationery, printing, office materials'],
    ['PC02','Transport',            'Taxi, bus, local travel costs'],
    ['PC03','Cleaning Supplies',    'Cleaning materials, hygiene products'],
    ['PC04','Repairs & Maintenance','Minor repairs, maintenance items'],
    ['PC05','Refreshments',         'Meeting refreshments, water, tea'],
    ['PC06','Miscellaneous',        'Any other approved small expenses'],
  ];
  cats.forEach(([code,name,desc]) =>
    db.run('INSERT OR IGNORE INTO categories(code,name,description) VALUES(?,?,?)', [code,name,desc]));
}

// ── Recalculate register running balances ─────────────────────────────────────
function recalcBalances() {
  const floatVal = parseFloat(getSetting('float') || 0);
  const stmt = db.prepare('SELECT id FROM register ORDER BY entry_date ASC, id ASC');
  let balance = floatVal;
  const ids = [];
  while (stmt.step()) ids.push(stmt.getAsObject().id);
  stmt.free();
  ids.forEach(id => {
    const row = db.prepare('SELECT cash_out, cash_in FROM register WHERE id=?');
    row.bind([id]); row.step();
    const r = row.getAsObject(); row.free();
    balance = balance - r.cash_out + r.cash_in;
    db.run('UPDATE register SET balance=? WHERE id=?', [Math.round(balance * 100) / 100, id]);
  });
}

// ── Helper: get setting ───────────────────────────────────────────────────────
function getSetting(key, def = null) {
  const stmt = db.prepare('SELECT value FROM settings WHERE key=?');
  stmt.bind([key]);
  const val = stmt.step() ? stmt.getAsObject().value : def;
  stmt.free();
  return val;
}

function stmtAll(sql, params = []) {
  const stmt = db.prepare(sql);
  if (params.length) stmt.bind(params);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

function audit(table, recordId, action, user, detail = '') {
  db.run('INSERT INTO audit_log(table_name,record_id,action,changed_by,detail) VALUES(?,?,?,?,?)',
    [table, recordId, action, user, detail]);
}

// ── Auth middleware ───────────────────────────────────────────────────────────
function authMiddleware(req, res, next) {
  const token = req.headers['authorization']?.split(' ')[1] || req.query.token;
  if (!token) return res.status(401).json({ error: 'No token' });
  try { req.user = jwt.verify(token, JWT_SECRET); next(); }
  catch { res.status(401).json({ error: 'Invalid or expired token' }); }
}
function editorOnly(req, res, next) {
  if (!['admin','manager','cashier'].includes(req.user.role))
    return res.status(403).json({ error: 'Insufficient permissions' });
  next();
}
function managerOnly(req, res, next) {
  if (!['admin','manager'].includes(req.user.role))
    return res.status(403).json({ error: 'Manager or Admin required' });
  next();
}
function adminOnly(req, res, next) {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin only' });
  next();
}

// ── Health ────────────────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => res.json({ status: 'ok', time: new Date().toISOString(), db: 'connected' }));

// ── Auth: Login / Register ────────────────────────────────────────────────────
app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  const rows = stmtAll('SELECT * FROM users WHERE username=?', [username]);
  if (!rows.length || !bcrypt.compareSync(password, rows[0].password))
    return res.status(401).json({ error: 'Invalid username or password' });
  const u = rows[0];
  const token = jwt.sign(
    { id: u.id, username: u.username, role: u.role, full_name: u.full_name },
    JWT_SECRET, { expiresIn: '8h' }
  );
  log(`Login: ${u.username} (${u.role})`);
  res.json({ token, user: { username: u.username, role: u.role, full_name: u.full_name } });
});

app.get('/api/users', authMiddleware, adminOnly, (req, res) => {
  res.json(stmtAll('SELECT id,username,role,full_name,email,created_at FROM users ORDER BY id'));
});

app.post('/api/users', authMiddleware, adminOnly, (req, res) => {
  const { username, password, role, full_name, email } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'Username and password required' });
  try {
    db.run('INSERT INTO users(username,password,role,full_name,email) VALUES(?,?,?,?,?)',
      [username, bcrypt.hashSync(password, 10), role||'cashier', full_name||username, email||null]);
    saveDB(); audit('users', null, 'INSERT', req.user.username, `Created user ${username}`);
    res.json({ success: true });
  } catch(e) { res.status(400).json({ error: 'Username already exists' }); }
});

app.put('/api/users/:id', authMiddleware, adminOnly, (req, res) => {
  const { role, full_name, email, password } = req.body;
  if (password) {
    db.run('UPDATE users SET role=?,full_name=?,email=?,password=? WHERE id=?',
      [role, full_name, email||null, bcrypt.hashSync(password,10), req.params.id]);
  } else {
    db.run('UPDATE users SET role=?,full_name=?,email=? WHERE id=?',
      [role, full_name, email||null, req.params.id]);
  }
  saveDB(); audit('users', req.params.id, 'UPDATE', req.user.username);
  res.json({ success: true });
});

app.delete('/api/users/:id', authMiddleware, adminOnly, (req, res) => {
  if (parseInt(req.params.id) === req.user.id) return res.status(400).json({ error: 'Cannot delete yourself' });
  db.run('DELETE FROM users WHERE id=?', [req.params.id]);
  saveDB(); audit('users', req.params.id, 'DELETE', req.user.username);
  res.json({ success: true });
});

// ── Settings ──────────────────────────────────────────────────────────────────
app.get('/api/settings', authMiddleware, (req, res) => {
  const rows = stmtAll('SELECT key, value FROM settings');
  const out = {};
  rows.forEach(r => out[r.key] = r.value);
  res.json({ status: 'ok', data: out });
});

app.post('/api/settings', authMiddleware, managerOnly, (req, res) => {
  const allowed = ['float','biz_name','custodian','custodian_email','limit_super','limit_mgr'];
  allowed.forEach(key => {
    if (req.body[key] !== undefined) {
      db.run(`INSERT INTO settings(key,value,updated_at) VALUES(?,?,datetime('now','localtime'))
              ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at`,
        [key, String(req.body[key])]);
    }
  });
  if (req.body.float !== undefined) recalcBalances();
  saveDB();
  audit('settings', null, 'UPDATE', req.user.username, Object.keys(req.body).join(','));
  res.json({ status: 'ok', message: 'Settings saved' });
});

// ── Categories ────────────────────────────────────────────────────────────────
app.get('/api/categories', authMiddleware, (req, res) =>
  res.json({ status: 'ok', data: stmtAll('SELECT * FROM categories WHERE is_active=1 ORDER BY code') }));

// ── Next voucher number ───────────────────────────────────────────────────────
function nextVoucherNo() {
  const rows = stmtAll("SELECT voucher_no FROM vouchers ORDER BY id DESC LIMIT 1");
  if (!rows.length) return 'PC001';
  const last = rows[0].voucher_no;
  const m = last.match(/^PC(\d+)$/);
  return m ? `PC${String(parseInt(m[1])+1).padStart(3,'0')}` : 'PC001';
}

// ── Vouchers ──────────────────────────────────────────────────────────────────
app.get('/api/vouchers', authMiddleware, (req, res) => {
  const rows = stmtAll(`
    SELECT v.*, c.name AS category_name, c.code AS category_code
    FROM vouchers v
    LEFT JOIN categories c ON v.category_id = c.id
    ORDER BY v.id DESC
  `);
  res.json({ status: 'ok', data: rows });
});

app.post('/api/vouchers', authMiddleware, editorOnly, (req, res) => {
  const { date, payee, department, description, category_id, amount, approved_by, receipt, status, notes } = req.body;
  if (!payee || !description || !amount || !date)
    return res.status(400).json({ error: 'date, payee, description and amount are required' });
  const amt = parseFloat(amount);
  if (isNaN(amt) || amt <= 0) return res.status(400).json({ error: 'Amount must be positive' });

  const voucher_no = nextVoucherNo();
  db.run(`INSERT INTO vouchers(voucher_no,date,payee,department,description,category_id,amount,approved_by,receipt,status,notes,created_by)
          VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,
    [voucher_no, date, payee.trim(), department||null, description.trim(),
     category_id||null, amt, approved_by||null, receipt||'Pending', status||'Approved', notes||null, req.user.username]);

  const vid = stmtAll('SELECT last_insert_rowid() as id')[0].id;

  // Write to register
  db.run(`INSERT INTO register(entry_date,voucher_id,entry_type,description,category_id,cash_out,cash_in,balance,created_by)
          VALUES(?,?,?,?,?,?,0,0,?)`,
    [date, vid, 'expense', description.trim(), category_id||null, amt, req.user.username]);

  recalcBalances();
  saveDB();
  audit('vouchers', vid, 'INSERT', req.user.username, `${voucher_no} VT ${amt.toFixed(0)}`);
  log(`Voucher created: ${voucher_no} by ${req.user.username} VT ${amt}`);
  res.json({ status: 'ok', data: { id: vid, voucher_no }, message: 'Voucher saved' });
});

app.delete('/api/vouchers/:id', authMiddleware, managerOnly, (req, res) => {
  const rows = stmtAll('SELECT * FROM vouchers WHERE id=?', [req.params.id]);
  if (!rows.length) return res.status(404).json({ error: 'Voucher not found' });
  db.run('DELETE FROM register WHERE voucher_id=?', [req.params.id]);
  db.run('DELETE FROM vouchers WHERE id=?', [req.params.id]);
  recalcBalances();
  saveDB();
  audit('vouchers', req.params.id, 'DELETE', req.user.username, `Deleted ${rows[0].voucher_no}`);
  res.json({ status: 'ok', message: 'Voucher deleted' });
});

// ── Register ──────────────────────────────────────────────────────────────────
app.get('/api/register', authMiddleware, (req, res) => {
  const rows = stmtAll(`
    SELECT r.*, c.name AS category_name, c.code AS category_code,
           v.voucher_no, v.payee, v.approved_by, v.receipt
    FROM register r
    LEFT JOIN categories c ON r.category_id = c.id
    LEFT JOIN vouchers   v ON r.voucher_id  = v.id
    ORDER BY r.entry_date ASC, r.id ASC
  `);
  res.json({ status: 'ok', data: rows });
});

app.post('/api/register/replenish', authMiddleware, managerOnly, (req, res) => {
  const { date, amount, description, reference } = req.body;
  if (!date || !amount) return res.status(400).json({ error: 'date and amount required' });
  const amt = parseFloat(amount);
  if (isNaN(amt) || amt <= 0) return res.status(400).json({ error: 'Amount must be positive' });

  db.run(`INSERT INTO register(entry_date,entry_type,description,cash_out,cash_in,balance,reference,created_by)
          VALUES(?,?,?,0,?,0,?,?)`,
    [date, 'replenishment', description||'Float replenishment', amt, reference||null, req.user.username]);

  const rid = stmtAll('SELECT last_insert_rowid() as id')[0].id;
  recalcBalances();
  saveDB();
  audit('register', rid, 'INSERT', req.user.username, `Replenishment VT ${amt}`);
  res.json({ status: 'ok', data: { id: rid }, message: 'Replenishment recorded' });
});

// ── Dashboard ─────────────────────────────────────────────────────────────────
app.get('/api/dashboard', authMiddleware, (req, res) => {
  const floatVal  = parseFloat(getSetting('float') || 0);
  const lastBal   = stmtAll('SELECT balance FROM register ORDER BY entry_date DESC, id DESC LIMIT 1');
  const cashOnHand = lastBal.length ? lastBal[0].balance : floatVal;

  const now      = new Date();
  const monthKey = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}`;
  const mthStats = stmtAll(
    `SELECT COALESCE(SUM(cash_out),0) as total, COUNT(*) as cnt FROM register WHERE entry_type='expense' AND entry_date LIKE ?`,
    [`${monthKey}%`]
  )[0];

  const byCat = stmtAll(`
    SELECT c.name, c.code, COALESCE(SUM(r.cash_out),0) as total
    FROM register r JOIN categories c ON r.category_id=c.id
    WHERE r.entry_type='expense' GROUP BY c.id ORDER BY total DESC
  `);

  const recent = stmtAll(`
    SELECT r.entry_date, r.description, r.cash_out, r.cash_in, r.entry_type,
           c.name AS category_name, v.voucher_no
    FROM register r
    LEFT JOIN categories c ON r.category_id=c.id
    LEFT JOIN vouchers v ON r.voucher_id=v.id
    ORDER BY r.entry_date DESC, r.id DESC LIMIT 6
  `);

  const totals = stmtAll(`
    SELECT
      COALESCE(SUM(CASE WHEN entry_type='expense'      THEN cash_out ELSE 0 END),0) as total_exp,
      COALESCE(SUM(CASE WHEN entry_type='replenishment' THEN cash_in ELSE 0 END),0) as total_repl
    FROM register
  `)[0];

  const isBalanced = Math.abs(cashOnHand - (floatVal - totals.total_exp + totals.total_repl)) < 1;

  res.json({
    status: 'ok',
    data: {
      float: floatVal,
      cash_on_hand:   Math.round(cashOnHand * 100) / 100,
      month_spent:    Math.round((mthStats.total||0) * 100) / 100,
      month_count:    mthStats.cnt || 0,
      total_expenses: Math.round(totals.total_exp * 100) / 100,
      total_repl:     Math.round(totals.total_repl * 100) / 100,
      is_balanced:    isBalanced,
      by_category:    byCat,
      recent,
    }
  });
});

// ── Monthly Summary ───────────────────────────────────────────────────────────
app.get('/api/summary', authMiddleware, (req, res) => {
  const month = req.query.month || '';
  const like  = month ? `${month}%` : '%';

  const byCat = stmtAll(`
    SELECT c.name, c.code, COALESCE(SUM(r.cash_out),0) as total
    FROM register r JOIN categories c ON r.category_id=c.id
    WHERE r.entry_type='expense' AND r.entry_date LIKE ?
    GROUP BY c.id ORDER BY total DESC
  `, [like]);

  const months = stmtAll(`
    SELECT DISTINCT substr(entry_date,1,7) AS month FROM register
    WHERE entry_type='expense' ORDER BY month DESC
  `).map(r => r.month);

  const floatVal   = parseFloat(getSetting('float') || 0);
  const lastBal    = stmtAll('SELECT balance FROM register ORDER BY entry_date DESC, id DESC LIMIT 1');
  const cashOnHand = lastBal.length ? lastBal[0].balance : floatVal;
  const totals     = stmtAll(`
    SELECT
      COALESCE(SUM(CASE WHEN entry_type='expense'       THEN cash_out ELSE 0 END),0) as total_exp,
      COALESCE(SUM(CASE WHEN entry_type='replenishment' THEN cash_in  ELSE 0 END),0) as total_repl
    FROM register
  `)[0];

  res.json({
    status: 'ok',
    data: {
      by_category: byCat,
      months,
      float:          floatVal,
      cash_on_hand:   Math.round(cashOnHand * 100) / 100,
      total_expenses: Math.round(totals.total_exp * 100) / 100,
      total_repl:     Math.round(totals.total_repl * 100) / 100,
      is_balanced:    Math.abs(cashOnHand - (floatVal - totals.total_exp + totals.total_repl)) < 1,
    }
  });
});

// ── Reconciliation ────────────────────────────────────────────────────────────
app.post('/api/reconcile', authMiddleware, managerOnly, (req, res) => {
  const { period, notes } = req.body;
  if (!period) return res.status(400).json({ error: 'period required (YYYY-MM)' });

  const floatVal   = parseFloat(getSetting('float') || 0);
  const lastBal    = stmtAll('SELECT balance FROM register ORDER BY entry_date DESC, id DESC LIMIT 1');
  const cashOnHand = lastBal.length ? lastBal[0].balance : floatVal;
  const totals     = stmtAll(`
    SELECT
      COALESCE(SUM(CASE WHEN entry_type='expense'       THEN cash_out ELSE 0 END),0) as te,
      COALESCE(SUM(CASE WHEN entry_type='replenishment' THEN cash_in  ELSE 0 END),0) as tr
    FROM register WHERE entry_date LIKE ?
  `, [`${period}%`])[0];

  const isBalanced = Math.abs(cashOnHand - (floatVal - totals.te + totals.tr)) < 1;
  db.run(`INSERT INTO reconciliations(period,float_amount,cash_remaining,total_vouchers,total_repl,is_balanced,notes,reconciled_by)
          VALUES(?,?,?,?,?,?,?,?)`,
    [period, floatVal, cashOnHand, totals.te, totals.tr, isBalanced?1:0, notes||null, req.user.username]);
  saveDB();
  res.json({ status: 'ok', data: { period, is_balanced: isBalanced, cash_on_hand: cashOnHand } });
});

app.get('/api/reconciliations', authMiddleware, (req, res) =>
  res.json({ status: 'ok', data: stmtAll('SELECT * FROM reconciliations ORDER BY id DESC LIMIT 24') }));

// ── Audit Log ─────────────────────────────────────────────────────────────────
app.get('/api/audit', authMiddleware, adminOnly, (req, res) =>
  res.json({ status: 'ok', data: stmtAll('SELECT * FROM audit_log ORDER BY id DESC LIMIT 200') }));

// ── Export CSV ────────────────────────────────────────────────────────────────
app.get('/api/export/vouchers', authMiddleware, (req, res) => {
  const rows = stmtAll(`
    SELECT v.voucher_no, v.date, v.payee, v.department, v.description,
           c.name AS category, v.amount, v.approved_by, v.receipt, v.status, v.notes, v.created_by
    FROM vouchers v LEFT JOIN categories c ON v.category_id=c.id
    ORDER BY v.id ASC
  `);
  const cols = ['Voucher #','Date','Payee','Department','Description','Category','Amount (VT)','Approved By','Receipt','Status','Notes','Created By'];
  const esc  = v => `"${String(v??'').replace(/"/g,'""')}"`;
  let csv = cols.map(esc).join(',') + '\n';
  rows.forEach(r => {
    csv += [r.voucher_no,r.date,r.payee,r.department,r.description,r.category,
            r.amount,r.approved_by,r.receipt,r.status,r.notes,r.created_by].map(esc).join(',') + '\n';
  });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="PettyCash_Vouchers_${new Date().toISOString().split('T')[0]}.csv"`);
  res.send('\uFEFF' + csv);
});

// ── Start ─────────────────────────────────────────────────────────────────────
initDB().then(async () => {
  await mountWokManeja(app, { pcAuthMiddleware: authMiddleware, jwtSecret: JWT_SECRET });
  log('MT Books Payroll & HR module mounted at /api/wm');
  app.listen(PORT, () => {
    log(`Server ready → http://localhost:${PORT}`);
    log('='.repeat(54));
  });
}).catch(err => {
  logErr('Failed to initialise database', err);
  process.exit(1);
});
