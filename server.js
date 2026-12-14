'use strict';
// Musiga La Val – Tischservice-Kasse
// Zentrale Station: liefert die Bestellseite für die Handys, nimmt Bestellungen an,
// druckt sie per ESC/POS (TCP 9100) auf die Bondrucker und zeigt live die Übersicht.
// Keine Zusatzpakete nötig: nur Node.js.

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { print } = require('./lib/printer');
const bons = require('./lib/bons');

const FIXED_PORT = Number(process.env.PORT) || 0;
let PORT = FIXED_PORT || 8080;
// Datenordner: Standard ./data, zum Testen z. B. „node server.js --daten data-test“
const argDir = process.argv.indexOf('--daten');
const DATA_DIR = path.resolve(__dirname, argDir > 0 ? process.argv[argDir + 1] : process.env.DATA_DIR || 'data');
const PUBLIC_DIR = path.join(__dirname, 'public');
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');
const ORDERS_FILE = path.join(DATA_DIR, 'bestellungen.json');
const ARCHIVE_DIR = path.join(DATA_DIR, 'archiv');

const CATEGORIES = ['Essen', 'Süßspeisen', 'Alkoholische Getränke', 'Nichtalkoholische Getränke', 'Merchandise'];
const ALK = CATEGORIES[2], SOFT = CATEGORIES[3];

const DEFAULT_CONFIG = {
  eventName: 'Musiga La Val',
  tables: 60,
  stationPin: '',
  wifiName: '',
  publicUrl: '',
  receiptFooter: 'Dlj pa! Danke und viel Spaß!',
  beep: true,
  categories: CATEGORIES,
  products: [
    { id: 'p1', name: 'Bratwurst', cat: 'Essen', price: 4.5, color: '#b5461f' },
    { id: 'p2', name: 'Bratwurst mit Pommes', cat: 'Essen', price: 7.5, color: '#a0521a' },
    { id: 'p3', name: 'Pommes', cat: 'Essen', price: 4.0, color: '#d08a10' },
    { id: 'p4', name: 'Burger', cat: 'Essen', price: 8.5, color: '#8c3b1a',
      extras: [{ name: '+ Käse', price: 1.0 }, { name: '+ Speck', price: 1.5 }, { name: 'ohne Zwiebeln', price: 0 }, { name: 'ohne Soße', price: 0 }] },
    { id: 'p5', name: 'Grillhendl halb', cat: 'Essen', price: 9.0, color: '#9b6a1f' },
    { id: 'p6', name: 'Krapfen', cat: 'Süßspeisen', price: 2.5, color: '#b0739a' },
    { id: 'p7', name: 'Kuchen', cat: 'Süßspeisen', price: 3.0, color: '#8a5a8f' },
    { id: 'p8', name: 'Bier 0,5', cat: ALK, price: 4.5, color: '#b08a1e' },
    { id: 'p9', name: 'Radler 0,5', cat: ALK, price: 4.5, color: '#a99a2a' },
    { id: 'p10', name: 'Wein ¼', cat: ALK, price: 4.0, color: '#7a2040',
      extras: [{ name: 'weiß', price: 0 }, { name: 'rot', price: 0 }, { name: 'gespritzt', price: 0 }] },
    { id: 'p11', name: 'Hugo', cat: ALK, price: 5.0, color: '#5f8a3a' },
    { id: 'p12', name: 'Schnaps', cat: ALK, price: 3.0, color: '#6b5a3a' },
    { id: 'p13', name: 'Cola', cat: SOFT, price: 3.5, color: '#7a1f1f' },
    { id: 'p14', name: 'Limo', cat: SOFT, price: 3.0, color: '#c07a10' },
    { id: 'p15', name: 'Apfelsaft gespritzt', cat: SOFT, price: 3.0, color: '#8a9a20' },
    { id: 'p16', name: 'Wasser', cat: SOFT, price: 2.5, color: '#2a6f97' },
    { id: 'p17', name: 'T-Shirt', cat: 'Merchandise', price: 15.0, color: '#3d6b8c' },
  ],
  printers: [
    { id: 'grill', name: 'Grill', ip: '192.168.1.201', port: 9100, enabled: true, cats: ['Essen', 'Süßspeisen'] },
    { id: 'bar', name: 'Bar', ip: '192.168.1.202', port: 9100, enabled: true, cats: [ALK, SOFT, 'Merchandise'] },
  ],
  waiters: [
    { name: 'Anna', printerIp: '', port: 9100 },
    { name: 'Lukas', printerIp: '', port: 9100 },
    { name: 'Maria', printerIp: '', port: 9100 },
  ],
};

// ---------- Speichern & Laden ----------
const str = (v, max = 80) => String(v ?? '').trim().slice(0, max);
const money = v => Math.round((Number(String(v).replace(',', '.')) || 0) * 100) / 100;
fs.mkdirSync(DATA_DIR, { recursive: true });

function loadJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) {
    if (e.code !== 'ENOENT') {
      // kaputte Datei nicht überschreiben, sondern sichern
      try { fs.copyFileSync(file, file + '.kaputt-' + Date.now()); } catch {}
      console.error(`! ${path.basename(file)} konnte nicht gelesen werden:`, e.message);
    }
    return fallback;
  }
}

function saveJson(file, data) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 1));
  try { fs.renameSync(tmp, file); }
  catch { fs.writeFileSync(file, JSON.stringify(data, null, 1)); try { fs.unlinkSync(tmp); } catch {} }
}

let config = normalizeConfig(loadJson(CONFIG_FILE, null) || DEFAULT_CONFIG);
if (!fs.existsSync(CONFIG_FILE)) saveJson(CONFIG_FILE, config);
const state = loadJson(ORDERS_FILE, { nextNr: 1, orders: [] });
let version = Date.now();

function saveOrders() { saveJson(ORDERS_FILE, state); }

// ---------- Konfiguration prüfen ----------

function normalizeConfig(c) {
  c = c || {};
  const out = {
    eventName: str(c.eventName) || DEFAULT_CONFIG.eventName,
    tables: Math.min(999, Math.max(1, parseInt(c.tables) || DEFAULT_CONFIG.tables)),
    stationPin: str(c.stationPin, 12),
    wifiName: str(c.wifiName),
    publicUrl: str(c.publicUrl, 120),
    receiptFooter: str(c.receiptFooter, 200),
    beep: c.beep !== false,
    categories: CATEGORIES,
    products: [],
    printers: [],
    waiters: [],
  };
  const ids = new Set();
  for (const p of Array.isArray(c.products) ? c.products : []) {
    const name = str(p.name, 40);
    if (!name) continue;
    let id = str(p.id, 30) || 'p' + Date.now() + Math.floor(Math.random() * 1000);
    while (ids.has(id)) id += 'x';
    ids.add(id);
    out.products.push({
      id, name,
      cat: CATEGORIES.includes(p.cat) ? p.cat : 'Essen',
      price: money(p.price),
      color: /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : '#3d6b8c',
      soldOut: !!p.soldOut,
      extras: (Array.isArray(p.extras) ? p.extras : [])
        .map(x => ({ name: str(x.name, 30), price: money(x.price) })).filter(x => x.name),
    });
  }
  const pids = new Set();
  for (const p of Array.isArray(c.printers) ? c.printers : []) {
    const name = str(p.name, 20);
    if (!name) continue;
    let id = str(p.id, 30) || 'd' + Date.now() + Math.floor(Math.random() * 1000);
    while (pids.has(id) || id === 'bed') id += 'x';
    pids.add(id);
    out.printers.push({
      id, name, ip: str(p.ip, 64), port: parseInt(p.port) || 9100, enabled: p.enabled !== false,
      cats: (Array.isArray(p.cats) ? p.cats : []).filter(x => CATEGORIES.includes(x)),
    });
  }
  const names = new Set();
  for (const w of Array.isArray(c.waiters) ? c.waiters : []) {
    const name = str(w.name, 20);
    if (!name || names.has(name.toLowerCase())) continue;
    names.add(name.toLowerCase());
    out.waiters.push({ name, printerIp: str(w.printerIp, 64), port: parseInt(w.port) || 9100 });
  }
  return out;
}

function publicConfig() {
  return {
    eventName: config.eventName, tables: config.tables, categories: config.categories,
    products: config.products, waiters: config.waiters.map(w => w.name), version,
  };
}

// ---------- Bestellungen ----------
class UserError extends Error {}

function createOrder(body) {
  const waiter = config.waiters.find(w => w.name === str(body.waiter, 20));
  if (!waiter) throw new UserError('Diese Bedienung gibt es nicht (mehr). Bitte Namen neu wählen.');
  const table = parseInt(body.table);
  if (!(table >= 1 && table <= config.tables)) throw new UserError(`Tisch muss zwischen 1 und ${config.tables} liegen.`);
  if (!Array.isArray(body.lines) || !body.lines.length) throw new UserError('Die Bestellung ist leer.');

  const lines = [];
  for (const l of body.lines.slice(0, 100)) {
    const p = config.products.find(x => x.id === l.pid);
    if (!p) throw new UserError('Ein Produkt gibt es nicht mehr. Bitte Bestellung prüfen.');
    if (p.soldOut) throw new UserError(`„${p.name}“ ist ausverkauft.`);
    const qty = parseInt(l.qty);
    if (!(qty >= 1 && qty <= 99)) throw new UserError('Ungültige Menge.');
    const want = Array.isArray(l.extras) ? l.extras : [];
    const extras = p.extras.filter(x => want.includes(x.name));
    const price = Math.round((p.price + extras.reduce((s, x) => s + x.price, 0)) * 100) / 100;
    lines.push({ pid: p.id, name: p.name, cat: p.cat, qty, price, extras });
  }
  const total = Math.round(lines.reduce((s, l) => s + l.price * l.qty, 0) * 100) / 100;
  let given = body.given == null || body.given === '' ? total : money(body.given);
  if (given < total) given = total;
  const order = {
    nr: state.nextNr++,
    id: str(body.clientId, 64) || undefined,
    ts: Date.now(),
    waiter: waiter.name,
    table,
    lines,
    note: str(body.note, 200),
    total,
    given,
    change: Math.round((given - total) * 100) / 100,
    status: 'open',
    prints: {},
  };
  state.orders.push(order);
  saveOrders();
  return order;
}

// Welche Drucker bekommen was?
function printJobs(order, only) {
  const jobs = [];
  for (const p of config.printers) {
    if (!p.enabled || !p.ip) continue;
    if (only && only !== p.id) continue;
    const lines = order.lines.filter(l => p.cats.includes(l.cat));
    if (!lines.length) continue;
    jobs.push({ key: p.id, label: p.name, host: p.ip, port: p.port, data: () => bons.kitchenBon(order, lines, p, config) });
  }
  const w = config.waiters.find(x => x.name === order.waiter);
  if (w && w.printerIp && (!only || only === 'bed')) {
    jobs.push({ key: 'bed', label: 'Beleg ' + w.name, host: w.printerIp, port: w.port, data: () => bons.waiterBon(order, config) });
  }
  return jobs;
}

// Drucken, bei Fehler einmal nach 2 Sekunden wiederholen; Ergebnis wird an der Bestellung vermerkt
function runPrints(order, only, reprint) {
  const jobs = printJobs(order, only);
  return Promise.all(jobs.map(async job => {
    order.prints[job.key] = { label: job.label, state: 'pending', ts: Date.now() };
    changed(false);
    const data = (() => { order.reprint = !!reprint; try { return job.data(); } finally { delete order.reprint; } })();
    let lastErr;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        await print(job.host, job.port, data);
        order.prints[job.key] = { label: job.label, state: 'ok', ts: Date.now() };
        changed();
        return;
      } catch (e) {
        lastErr = e;
        if (attempt === 0) await new Promise(r => setTimeout(r, 2000));
      }
    }
    order.prints[job.key] = { label: job.label, state: 'error', error: lastErr.message, ts: Date.now(), target: `${job.host}:${job.port}` };
    console.error(`! Druck Nr. ${order.nr} an ${job.label} (${job.host}:${job.port}) fehlgeschlagen: ${lastErr.message}`);
    changed();
  }));
}

function waiterSummary(name) {
  const mine = state.orders.filter(o => o.waiter === name);
  const valid = mine.filter(o => o.status !== 'storno');
  return {
    name,
    count: valid.length,
    total: Math.round(valid.reduce((s, o) => s + o.total, 0) * 100) / 100,
    orders: mine.slice(-30).reverse().map(o => ({
      nr: o.nr, table: o.table, total: o.total, ts: o.ts, status: o.status,
      items: o.lines.reduce((s, l) => s + l.qty, 0),
      prints: Object.values(o.prints).map(p => ({ label: p.label, state: p.state })),
    })),
  };
}

// ---------- Live-Aktualisierung (Server-Sent Events) ----------
const sseClients = new Set();
function changed(save = true) {
  version = Date.now();
  if (save) saveOrders();
  for (const res of sseClients) res.write(`data: ${version}\n\n`);
}
setInterval(() => { for (const res of sseClients) res.write(': ping\n\n'); }, 20000);

// ---------- Netzwerk-Adressen ----------
function lanUrls() {
  const urls = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')) urls.push({ name, url: `http://${a.address}:${PORT}/` });
    }
  }
  return urls;
}
function phoneUrl() { return config.publicUrl || (lanUrls()[0] || { url: `http://localhost:${PORT}/` }).url; }

// ---------- HTTP ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };

function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > 2e6) { reject(new UserError('Zu groß')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(new UserError('Ungültige Daten')); }
    });
    req.on('error', reject);
  });
}

function stationAllowed(req, url) {
  if (!config.stationPin) return true;
  return req.headers['x-pin'] === config.stationPin || url.searchParams.get('pin') === config.stationPin;
}

function serveStatic(res, file) {
  const full = path.join(PUBLIC_DIR, file);
  if (!full.startsWith(PUBLIC_DIR + path.sep)) return send(res, 404, 'Nicht gefunden', 'text/plain');
  fs.readFile(full, (err, data) => {
    if (err) return send(res, 404, 'Nicht gefunden', 'text/plain; charset=utf-8');
    res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  const m = req.method;

  // Seiten
  if (m === 'GET' && (p === '/' || p === '/bestellen')) return serveStatic(res, 'bedienung.html');
  if (m === 'GET' && p === '/station') return serveStatic(res, 'station.html');
  if (m === 'GET' && !p.startsWith('/api/')) return serveStatic(res, p.slice(1));

  // ---- für die Handys ----
  if (m === 'GET' && p === '/api/config') return send(res, 200, publicConfig());

  if (m === 'POST' && p === '/api/orders') {
    const body = await readBody(req);
    // Doppelt gesendet (z. B. WLAN-Abbruch)? Dann die schon gespeicherte Bestellung melden
    const existing = body.clientId && state.orders.find(o => o.id === body.clientId);
    if (existing) return send(res, 200, { ok: true, duplicate: true, order: existing });
    const order = createOrder(body);
    console.log(`+ Nr. ${order.nr}  Tisch ${order.table}  ${order.waiter}  ${bons.euro(order.total)} €`);
    const printing = runPrints(order);
    changed();
    // höchstens 4 Sekunden auf die Drucker warten, dann trotzdem antworten
    await Promise.race([printing, new Promise(r => setTimeout(r, 4000))]);
    return send(res, 200, { ok: true, order });
  }

  if (m === 'GET' && p === '/api/waiter') return send(res, 200, waiterSummary(str(url.searchParams.get('name'), 20)));

  // ---- Station ----
  if (p.startsWith('/api/station') || p === '/api/events') {
    if (!stationAllowed(req, url)) return send(res, 401, { error: 'PIN falsch' });
  }

  if (m === 'GET' && p === '/api/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
    res.write(`retry: 2000\ndata: ${version}\n\n`);
    sseClients.add(res);
    req.on('close', () => sseClients.delete(res));
    return;
  }

  if (m === 'GET' && p === '/api/station/state') {
    return send(res, 200, { config, orders: state.orders, nextNr: state.nextNr, version, lanUrls: lanUrls(), phoneUrl: phoneUrl() });
  }

  if (m === 'PUT' && p === '/api/station/config') {
    const body = await readBody(req);
    config = normalizeConfig(body);
    saveJson(CONFIG_FILE, config);
    changed(false);
    return send(res, 200, { ok: true, config });
  }

  let mm;
  if (m === 'POST' && (mm = p.match(/^\/api\/station\/orders\/(\d+)\/(done|open|storno|unstorno|reprint|ignore)$/))) {
    const order = state.orders.find(o => o.nr === Number(mm[1]));
    if (!order) return send(res, 404, { error: 'Bestellung nicht gefunden' });
    const action = mm[2];
    if (action === 'done') { order.status = 'done'; order.doneTs = Date.now(); }
    else if (action === 'open') { order.status = 'open'; delete order.doneTs; }
    else if (action === 'storno') { order.status = 'storno'; order.stornoTs = Date.now(); }
    else if (action === 'unstorno') { order.status = 'open'; delete order.stornoTs; }
    else if (action === 'ignore') {
      const body = await readBody(req);
      const pr = order.prints[str(body.target, 30)];
      if (pr && pr.state === 'error') pr.state = 'ignored';
    }
    else if (action === 'reprint') {
      const body = await readBody(req);
      const target = str(body.target, 30) || undefined; // Drucker-ID, 'bed' oder leer = alle
      runPrints(order, target === 'all' ? undefined : target, true);
    }
    changed();
    return send(res, 200, { ok: true, order });
  }

  if (m === 'POST' && p === '/api/station/testprint') {
    const body = await readBody(req);
    let target;
    if (body.ip) target = { host: str(body.ip, 64), port: parseInt(body.port) || 9100, label: str(body.label) || 'Drucker' };
    if (!target) return send(res, 400, { error: 'Keine IP-Adresse angegeben' });
    const data = body.qr ? bons.qrBon(phoneUrl(), config) : bons.testBon(target.label, target, config);
    try { await print(target.host, target.port, data); return send(res, 200, { ok: true }); }
    catch (e) { return send(res, 200, { ok: false, error: e.message }); }
  }

  if (m === 'POST' && p === '/api/station/archive') {
    fs.mkdirSync(ARCHIVE_DIR, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 16);
    const file = path.join(ARCHIVE_DIR, `bestellungen-${stamp}.json`);
    saveJson(file, state);
    state.orders = [];
    state.nextNr = 1;
    changed();
    return send(res, 200, { ok: true, file: path.relative(__dirname, file) });
  }

  return send(res, 404, { error: 'Nicht gefunden' });
}

const server = http.createServer((req, res) => {
  handle(req, res).catch(e => {
    if (e instanceof UserError) return send(res, 400, { error: e.message });
    console.error(e);
    send(res, 500, { error: 'Fehler an der Station: ' + e.message });
  });
});

function isKasse(port) {
  return new Promise(resolve => {
    const req = http.get({ host: '127.0.0.1', port, path: '/api/config', timeout: 1500 }, res => {
      let body = '';
      res.on('data', c => body += c);
      res.on('end', () => { try { const j = JSON.parse(body); resolve(Array.isArray(j.products) && Array.isArray(j.waiters)); } catch { resolve(false); } });
    });
    req.on('timeout', () => { req.destroy(); resolve(false); });
    req.on('error', () => resolve(false));
  });
}
function start() { server.listen(PORT, '0.0.0.0'); }
server.on('listening', () => {
  console.log(`\n  ${config.eventName} – Kasse läuft\n`);
  console.log(`  Station (dieser Laptop):  http://localhost:${PORT}/station`);
  const urls = lanUrls();
  if (urls.length) for (const u of urls) console.log(`  Handys (${u.name}):  ${u.url}`);
  else console.log('  ! Kein Netzwerk gefunden – ist der Laptop mit dem Fest-WLAN verbunden?');
  console.log(`\n  Daten: ${DATA_DIR}\n  Beenden: Strg+C oder Fenster schließen\n`);
  // mit --oeffnen (siehe „Kasse starten.bat“) die Station im Browser öffnen
  if (process.argv.includes('--oeffnen') && process.platform === 'win32') {
    require('child_process').exec(`start "" "http://localhost:${PORT}/station"`);
  }
});
server.on('error', e => {
  // Port belegt (z. B. von einem anderen Programm)? Dann den nächsten probieren: 8081, 8082, …
  if (e.code === 'EADDRINUSE' && !FIXED_PORT && PORT < 8089) {
    // Läuft dort schon diese Kasse (doppelt gestartet)? Dann nicht ein zweites Mal starten.
    return isKasse(PORT).then(yes => {
      if (yes) {
        console.log(`\n  Die Kasse läuft schon (Port ${PORT}). Dieses Fenster kann geschlossen werden.\n`);
        if (process.argv.includes('--oeffnen') && process.platform === 'win32') require('child_process').exec(`start "" "http://localhost:${PORT}/station"`);
        return setTimeout(() => process.exit(0), 500);
      }
      console.log(`  (Port ${PORT} ist von einem anderen Programm belegt, nehme ${PORT + 1})`);
      PORT++;
      start();
    });
  }
  if (e.code === 'EADDRINUSE') console.error(`\n! Port ${PORT} ist schon belegt – läuft die Kasse schon in einem anderen Fenster?\n`);
  else console.error(e);
  process.exit(1);
});

start();
