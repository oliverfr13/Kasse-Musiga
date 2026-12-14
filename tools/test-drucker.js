'use strict';
// Test-Drucker: tut so, als wären Netzwerk-Bondrucker da (zum Ausprobieren ohne echte Drucker).
// Lauscht auf 127.0.0.1 an Port 9101, 9102, … und schreibt jeden Bon lesbar in die Konsole
// und in den Ordner data/test-bons.
//
//   node tools/test-drucker.js            → Ports 9101 9102 9103
//   node tools/test-drucker.js 9101 9105  → eigene Ports
//
// In den Einstellungen der Station dann als IP 127.0.0.1 und den Port eintragen.

const net = require('net');
const fs = require('fs');
const path = require('path');

const ports = process.argv.slice(2).map(Number).filter(Boolean);
if (!ports.length) ports.push(9101, 9102, 9103);
const outDir = path.join(__dirname, '..', 'data', 'test-bons');
fs.mkdirSync(outDir, { recursive: true });

// Codepage 437 → Unicode (nur die Zeichen, die die Kasse benutzt)
const CP437 = { 0x80: 'Ç', 0x81: 'ü', 0x82: 'é', 0x83: 'â', 0x84: 'ä', 0x85: 'à', 0x87: 'ç', 0x88: 'ê', 0x89: 'ë', 0x8A: 'è',
  0x8B: 'ï', 0x8C: 'î', 0x8D: 'ì', 0x8E: 'Ä', 0x90: 'É', 0x93: 'ô', 0x94: 'ö', 0x95: 'ò', 0x97: 'ù', 0x99: 'Ö', 0x9A: 'Ü',
  0xA0: 'á', 0xA1: 'í', 0xA2: 'ó', 0xA3: 'ú', 0xA4: 'ñ', 0xE1: 'ß', 0xF8: '°', 0xFA: '·', 0xAB: '½', 0xAC: '¼' };

// ESC/POS grob in Text übersetzen: Steuerbefehle als [MARKEN], damit man Größe/Fett sieht
function decode(buf) {
  let out = '', i = 0;
  while (i < buf.length) {
    const b = buf[i];
    if (b === 0x1B) {
      const c = buf[i + 1];
      if (c === 0x40) { i += 2; continue; }
      if (c === 0x74) { i += 3; continue; }
      if (c === 0x61) { out += ['', '[MITTE]', '[RECHTS]'][buf[i + 2]] || ''; i += 3; continue; }
      if (c === 0x45) { out += buf[i + 2] ? '[FETT]' : '[/FETT]'; i += 3; continue; }
      if (c === 0x2D) { i += 3; continue; }
      if (c === 0x64) { out += '\n'.repeat(Math.min(buf[i + 2], 2)); i += 3; continue; }
      if (c === 0x42) { out += '[PIEP]'; i += 4; continue; }
      i += 2; continue;
    }
    if (b === 0x1D) {
      const c = buf[i + 1];
      if (c === 0x21) { const n = buf[i + 2]; out += n ? `[GROSS ${(n >> 4) + 1}x${(n & 15) + 1}]` : '[NORMAL]'; i += 3; continue; }
      if (c === 0x42) { out += buf[i + 2] ? '[INVERS]' : '[/INVERS]'; i += 3; continue; }
      if (c === 0x56) { out += '\n--------------- ✂ SCHNITT ---------------\n'; i += 4; continue; }
      if (c === 0x28 && buf[i + 2] === 0x6B) {
        const len = buf[i + 3] | (buf[i + 4] << 8);
        if (buf[i + 6] === 0x50) out += `[QR: ${buf.slice(i + 8, i + 5 + len).toString('latin1')}]`;
        i += 5 + len; continue;
      }
      i += 2; continue;
    }
    out += b < 128 ? String.fromCharCode(b) : (CP437[b] || '?');
    i++;
  }
  return out;
}

let count = 0;
for (const port of ports) {
  net.createServer(sock => {
    const chunks = [];
    sock.on('data', c => chunks.push(c));
    sock.on('end', () => {
      const buf = Buffer.concat(chunks);
      // leere Verbindungen und Browser-Anfragen (Verbindungstests) ignorieren
      if (!buf.length || /^(GET|HEAD|POST) /.test(buf.slice(0, 5).toString('latin1'))) return;
      const text = decode(buf);
      fs.mkdirSync(outDir, { recursive: true });
      const file = path.join(outDir, `${String(++count).padStart(3, '0')}-port${port}.txt`);
      fs.writeFileSync(file, text);
      console.log(`\n===== Bon an Port ${port} (${new Date().toLocaleTimeString('de-DE')}) =====\n${text}`);
    });
    sock.on('error', () => {});
  }).listen(port, '127.0.0.1', () => console.log(`Test-Drucker bereit: 127.0.0.1:${port}`));
}
