// launcher.js — MT Books Payroll & Petty Cash
// Runs server.js and automatically restarts it if it crashes
const { spawn } = require('child_process');
const path = require('path');
const fs   = require('fs');

const DIR  = __dirname;
const LOG  = path.join(DIR, 'logs', 'service.log');
const ERR  = path.join(DIR, 'logs', 'service-error.log');

if (!fs.existsSync(path.join(DIR, 'logs'))) fs.mkdirSync(path.join(DIR, 'logs'), { recursive: true });

function ts()  { const d=new Date(),p=n=>String(n).padStart(2,'0'); return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; }
function log(m){ const l=`[${ts()}] ${m}\n`; process.stdout.write(l); try{fs.appendFileSync(LOG,l);}catch(e){} }
function err(m){ const l=`[${ts()}] ERROR: ${m}\n`; process.stderr.write(l); try{fs.appendFileSync(ERR,l);}catch(e){} }

process.on('uncaughtException', e => err('Launcher: ' + e.message));

log('='.repeat(54));
log('MT Books — Launcher starting (PID ' + process.pid + ')');
log('Developed by MeleTech Consultancy');

let child, restarting = false;

function start() {
  restarting = false;
  child = spawn(process.execPath, [path.join(DIR, 'server.js')], {
    cwd: DIR,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: Object.assign({}, process.env, { PORT: '5000', NODE_ENV: 'production' })
  });
  log('Server started — PID: ' + child.pid);
  child.stdout.on('data', d => process.stdout.write(d));
  child.stderr.on('data', d => { process.stderr.write(d); try { fs.appendFileSync(ERR, d); } catch(e) {} });
  child.on('exit', code => {
    if (!restarting) {
      restarting = true;
      err('Server exited (code ' + code + '), restarting in 5s...');
      setTimeout(start, 5000);
    }
  });
}

start();

function stop() { log('Stopping...'); if (child) child.kill(); process.exit(0); }
process.on('SIGTERM', stop);
process.on('SIGINT',  stop);
