const sqlite3 = require('sqlite3');
const path = require('path');
const dbPath = path.join(__dirname, '../db/wokmaneja.sqlite');
const db = new sqlite3.Database(dbPath);
db.all("SELECT name FROM sqlite_master WHERE type='table'", (e, tables) => {
  console.log('Tables:', tables?.map(t => t.name).join(', '));
  db.all("SELECT id, data FROM docs WHERE collection='departments' ORDER BY data", (e2, rows) => {
    if (e2) { console.error(e2.message); db.close(); return; }
    console.log('Total departments:', rows.length);
    const names = {};
    rows.forEach(r => {
      const doc = JSON.parse(r.data);
      const n = doc.name;
      console.log(r.id, n);
      names[n] = (names[n] || 0) + 1;
    });
    const dupes = Object.entries(names).filter(([, c]) => c > 1);
    if (dupes.length) console.log('Duplicate names:', dupes);
    db.close();
  });
});
