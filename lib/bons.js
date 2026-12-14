'use strict';
// Aussehen der Bons: Küchen-/Bar-Bon, Beleg für die Bedienung, Testbon, QR-Code-Bon
const { Bon, printedLength, padBetween, wrap, WIDTH } = require('./escpos');

const euro = n => (Math.round(n * 100) / 100).toFixed(2).replace('.', ',');
const time = ts => new Date(ts).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const dateTime = ts => new Date(ts).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

// Artikel nach Kategorie gruppieren, in der festen Kategorie-Reihenfolge
function groupByCategory(lines, categories) {
  const groups = new Map();
  for (const l of lines) {
    if (!groups.has(l.cat)) groups.set(l.cat, []);
    groups.get(l.cat).push(l);
  }
  const order = c => { const i = categories.indexOf(c); return i < 0 ? 999 : i; };
  return [...groups.entries()].sort((a, b) => order(a[0]) - order(b[0]));
}

// Großer Kopf „Tisch 12 · Anna“ (doppelte Größe = 24 Zeichen pro Zeile)
function bigHeader(b, order) {
  const head = `Tisch ${order.table} · ${order.waiter}`;
  b.align('center').bold(true);
  if (printedLength(head) <= 16) {
    b.size(3, 3).line(head);
  } else if (printedLength(head) <= 24) {
    b.size(2, 2).line(head);
  } else {
    b.size(3, 3).line(`Tisch ${order.table}`);
    b.size(2, 2);
    for (const l of wrap(order.waiter, 24)) b.line(l);
  }
  b.size(1, 1).bold(false);
}

// Bon für Grill, Bar usw.: nur die Artikel dieses Druckers, groß, ohne Preise
function kitchenBon(order, lines, printer, cfg) {
  const b = new Bon();
  if (cfg.beep) b.beep();
  bigHeader(b, order);
  b.line(`${printer.name.toUpperCase()}  ·  Nr. ${order.nr}  ·  ${time(order.ts)}`);
  if (order.reprint) b.invert(true).line(' NOCHMAL GEDRUCKT ').invert(false);
  b.align('left').rule('=');
  for (const [cat, items] of groupByCategory(lines, cfg.categories)) {
    b.bold(true).underline(true).line(cat).underline(false).bold(false);
    for (const l of items) {
      b.size(1, 2).bold(true);
      for (const [i, t] of wrap(`${l.qty} x ${l.name}`, WIDTH).entries()) b.line(i ? '    ' + t : t);
      b.bold(false).size(1, 1);
      for (const x of l.extras || []) b.size(1, 2).line(`      ${x.name}`).size(1, 1);
    }
    b.line();
  }
  if (order.note) {
    b.rule('-').bold(true).size(1, 2);
    for (const t of wrap('Notiz: ' + order.note, WIDTH)) b.line(t);
    b.size(1, 1).bold(false);
  }
  b.rule('=');
  return b.cut().build();
}

// Beleg für die Bedienung (mobiler Drucker): alle Artikel mit Preisen, Summe, Rückgeld
function waiterBon(order, cfg) {
  const b = new Bon();
  b.align('center').bold(true).size(2, 2);
  for (const l of wrap(cfg.eventName || 'Kasse', 24)) b.line(l);
  b.size(1, 1).bold(false);
  b.line(`Tisch ${order.table} · ${order.waiter}`);
  b.line(`Nr. ${order.nr} · ${dateTime(order.ts)}`);
  if (order.reprint) b.invert(true).line(' KOPIE ').invert(false);
  b.align('left').rule('-');
  for (const [cat, items] of groupByCategory(order.lines, cfg.categories)) {
    b.bold(true).line(cat).bold(false);
    for (const l of items) {
      b.line(padBetween(`${l.qty} x ${l.name}`, euro(l.price * l.qty), WIDTH));
      for (const x of l.extras || []) b.line(`     ${x.name}`);
      if (l.qty > 1) b.line(`     je ${euro(l.price)}`);
    }
  }
  b.rule('-').bold(true).size(2, 2);
  b.line(padBetween('SUMME', euro(order.total), 24));
  b.size(1, 1).bold(false);
  if (order.given != null && order.given > order.total + 0.001) {
    b.line(padBetween('Gegeben', euro(order.given), WIDTH));
    b.bold(true).size(1, 2).line(padBetween('Rückgeld', euro(order.change), WIDTH)).size(1, 1).bold(false);
  }
  b.line('Alle Beträge in Euro');
  if (cfg.receiptFooter) {
    b.feed(1).align('center');
    for (const l of wrap(cfg.receiptFooter, WIDTH)) b.line(l);
  }
  return b.cut().build();
}

function testBon(label, target, cfg) {
  const b = new Bon();
  b.beep().align('center').bold(true).size(2, 2).line('TESTBON').size(1, 1).bold(false);
  b.line(cfg.eventName || '');
  b.line(label);
  b.line(`${target.host}:${target.port}`);
  b.line(dateTime(Date.now()));
  b.align('left').rule('-');
  b.line('Umlaute: Ä Ö Ü ä ö ü ß  é è à  ë');
  b.line(padBetween('Links', 'Rechts', WIDTH));
  b.size(1, 2).line('Doppelte Höhe').size(2, 2).line('Doppelt groß').size(1, 1);
  b.rule('-');
  return b.cut().build();
}

function qrBon(url, cfg) {
  const b = new Bon();
  b.align('center').bold(true).size(2, 2);
  for (const l of wrap(cfg.eventName || 'Kasse', 24)) b.line(l);
  b.size(1, 1).line('Bestellen: WLAN verbinden,').line('dann QR-Code scannen').bold(false).feed(1);
  b.qr(url, 8).feed(1);
  b.bold(true).line(url).bold(false);
  if (cfg.wifiName) b.line(`WLAN: ${cfg.wifiName}`);
  return b.cut().build();
}

module.exports = { kitchenBon, waiterBon, testBon, qrBon, euro };
