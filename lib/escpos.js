'use strict';
// Kleiner ESC/POS-Baukasten für 80-mm-Thermodrucker (48 Zeichen pro Zeile in Schrift A).
// Zeichensatz: Codepage 437 (ESC t 0), den praktisch jeder ESC/POS-Drucker kann.

const WIDTH = 48;

// Zeichen außerhalb von ASCII → Codepage 437 (oder Ersatztext)
const CP437 = {
  'Ç': 0x80, 'ü': 0x81, 'é': 0x82, 'â': 0x83, 'ä': 0x84, 'à': 0x85, 'å': 0x86, 'ç': 0x87,
  'ê': 0x88, 'ë': 0x89, 'è': 0x8A, 'ï': 0x8B, 'î': 0x8C, 'ì': 0x8D, 'Ä': 0x8E, 'Å': 0x8F,
  'É': 0x90, 'æ': 0x91, 'Æ': 0x92, 'ô': 0x93, 'ö': 0x94, 'ò': 0x95, 'û': 0x96, 'ù': 0x97,
  'ÿ': 0x98, 'Ö': 0x99, 'Ü': 0x9A, '¢': 0x9B, '£': 0x9C, '¥': 0x9D, 'á': 0xA0, 'í': 0xA1,
  'ó': 0xA2, 'ú': 0xA3, 'ñ': 0xA4, 'Ñ': 0xA5, 'ª': 0xA6, 'º': 0xA7, '¿': 0xA8, '½': 0xAB,
  '¼': 0xAC, '¡': 0xAD, '«': 0xAE, '»': 0xAF, 'ß': 0xE1, 'µ': 0xE6, '±': 0xF1, '÷': 0xF6,
  '°': 0xF8, '·': 0xFA, '²': 0xFD,
  '€': 'EUR', '–': '-', '—': '-', '‘': "'", '’': "'", '‚': ',', '“': '"', '”': '"', '„': '"',
  '…': '...', '×': 'x', '→': '->', '✓': 'OK', 'È': 'E', 'À': 'A', 'Ì': 'I', 'Ò': 'O', 'Ù': 'U',
  'Ë': 'E', 'Ï': 'I', 'Ô': 'O', 'Ê': 'E', 'Â': 'A', 'Û': 'U', 'Î': 'I', 'ő': 'o', 'ű': 'u',
};

function encode(str) {
  const out = [];
  for (const ch of String(str)) {
    const c = ch.codePointAt(0);
    if (c === 10 || (c >= 32 && c < 127)) { out.push(c); continue; }
    const m = CP437[ch];
    if (typeof m === 'number') out.push(m);
    else if (typeof m === 'string') for (const x of m) out.push(x.charCodeAt(0));
    else out.push(0x3F); // ?
  }
  return Buffer.from(out);
}

// Länge so, wie der Drucker sie sieht (Ersatztexte wie „EUR“ zählen mehrfach)
function printedLength(str) { return encode(str).length; }

function padBetween(left, right, width) {
  const space = width - printedLength(left) - printedLength(right);
  if (space >= 1) return left + ' '.repeat(space) + right;
  // zu lang: links kürzen
  const keep = Math.max(1, width - printedLength(right) - 2);
  return left.slice(0, keep) + '. ' + right;
}

// Text auf eine Breite umbrechen (an Leerzeichen)
function wrap(str, width) {
  const words = String(str).split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (!cur) cur = w;
    else if (printedLength(cur + ' ' + w) <= width) cur += ' ' + w;
    else { lines.push(cur); cur = w; }
    while (printedLength(cur) > width) { lines.push(cur.slice(0, width)); cur = cur.slice(width); }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [''];
}

class Bon {
  constructor() {
    this.parts = [];
    this.raw(0x1B, 0x40);       // Drucker zurücksetzen
    this.raw(0x1B, 0x74, 0x00); // Codepage 437
  }
  raw(...bytes) { this.parts.push(Buffer.from(bytes)); return this; }
  text(s) { this.parts.push(encode(s)); return this; }
  line(s = '') { return this.text(s + '\n'); }
  align(a) { return this.raw(0x1B, 0x61, { left: 0, center: 1, right: 2 }[a] ?? 0); }
  bold(on) { return this.raw(0x1B, 0x45, on ? 1 : 0); }
  underline(on) { return this.raw(0x1B, 0x2D, on ? 1 : 0); }
  invert(on) { return this.raw(0x1D, 0x42, on ? 1 : 0); }
  // w, h: 1–8 (Vergrößerung)
  size(w = 1, h = 1) { return this.raw(0x1D, 0x21, ((w - 1) << 4) | (h - 1)); }
  rule(ch = '-') { return this.line(ch.repeat(WIDTH)); }
  feed(n = 1) { return this.raw(0x1B, 0x64, n); }
  beep() { return this.raw(0x1B, 0x42, 2, 2); } // Summer (falls vorhanden; sonst ignoriert)
  cut() { return this.feed(4).raw(0x1D, 0x56, 0x42, 0x00); }
  // QR-Code vom Drucker selbst erzeugen lassen (GS ( k)
  qr(data, moduleSize = 8) {
    const d = encode(data);
    const len = d.length + 3;
    this.raw(0x1D, 0x28, 0x6B, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00); // Modell 2
    this.raw(0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x43, moduleSize);  // Modulgröße
    this.raw(0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x45, 0x31);        // Fehlerkorrektur M
    this.raw(0x1D, 0x28, 0x6B, len & 0xFF, len >> 8, 0x31, 0x50, 0x30);
    this.parts.push(d);
    this.raw(0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x51, 0x30);        // drucken
    return this;
  }
  build() { return Buffer.concat(this.parts); }
}

module.exports = { Bon, encode, printedLength, padBetween, wrap, WIDTH };
