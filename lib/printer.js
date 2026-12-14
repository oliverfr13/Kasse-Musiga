'use strict';
// Rohdaten per TCP (Port 9100, „RAW“/„JetDirect“) an einen Netzwerk-Bondrucker schicken.
// Pro Drucker eine Warteschlange: viele Bondrucker nehmen nur eine Verbindung gleichzeitig an.
const net = require('net');

const queues = new Map();

function sendRaw(host, port, data, timeoutMs = 6000) {
  return new Promise((resolve, reject) => {
    let done = false;
    const finish = err => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      sock.destroy();
      err ? reject(err) : resolve();
    };
    const sock = net.connect({ host, port });
    const timer = setTimeout(() => finish(new Error('keine Antwort (Zeitüberschreitung)')), timeoutMs);
    sock.on('connect', () => {
      sock.end(data, () => {
        // kurz warten, damit der Drucker alles abholt, bevor die Verbindung schließt
        setTimeout(() => finish(), 150);
      });
    });
    sock.on('error', e => finish(new Error(describe(e))));
  });
}

function describe(e) {
  switch (e.code) {
    case 'ECONNREFUSED': return 'Verbindung abgelehnt (Drucker an, aber Port falsch?)';
    case 'EHOSTUNREACH': case 'ENETUNREACH': return 'nicht erreichbar (aus, anderes WLAN oder falsche IP?)';
    case 'ETIMEDOUT': return 'keine Antwort (aus oder falsche IP?)';
    case 'ECONNRESET': return 'Verbindung abgebrochen';
    default: return e.message || String(e);
  }
}

// In die Warteschlange des Druckers stellen; Promise endet, wenn genau dieser Druck fertig ist
function print(host, port, data) {
  const key = `${host}:${port}`;
  const prev = queues.get(key) || Promise.resolve();
  const job = prev.catch(() => {}).then(() => sendRaw(host, port, data));
  queues.set(key, job.catch(() => {}));
  return job;
}

module.exports = { print };
