/**
 * Remove duplicate department records from wokmaneja.sqlite (keeps earliest per name).
 * Run: node scripts/dedupe-departments.js
 */
const sqlite3 = require('sqlite3');
const path = require('path');

const dbPath = path.join(__dirname, '../db/wokmaneja.sqlite');
const db = new sqlite3.Database(dbPath);

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => err ? reject(err) : resolve(rows));
  });
}

function exec(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) { err ? reject(err) : resolve(this); });
  });
}

(async () => {
  const rows = await run("SELECT id, data FROM docs WHERE collection='departments'");
  const byName = new Map();
  for (const row of rows) {
    const doc = JSON.parse(row.data);
    const key = (doc.name || '').trim().toLowerCase();
    if (!key) continue;
    const list = byName.get(key) || [];
    list.push({ id: row.id, doc });
    byName.set(key, list);
  }

  let removed = 0;
  for (const [, list] of byName) {
    if (list.length <= 1) continue;
    list.sort((a, b) => {
      const ta = a.doc._created || '';
      const tb = b.doc._created || '';
      return ta.localeCompare(tb) || a.id.localeCompare(b.id);
    });
    const keep = list.shift();
    console.log('Keep:', keep.doc.name, keep.id);
    for (const dup of list) {
      await exec('DELETE FROM docs WHERE id = ? AND collection = ?', [dup.id, 'departments']);
      console.log('  Removed duplicate:', dup.doc.name, dup.id);
      removed++;
    }
  }

  console.log(`Done. Removed ${removed} duplicate department(s).`);
  db.close();
})().catch(e => { console.error(e); db.close(); process.exit(1); });
