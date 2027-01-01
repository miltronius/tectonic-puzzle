// Was die Seite lädt, muss der Service Worker ablegen, sonst fehlt es offline.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

const cached = [.../const FILES = \[([^\]]*)\]/.exec(read('sw.js'))[1].matchAll(/'([^']+)'/g)].map(m => m[1]);

test('Abgelegte Dateien existieren', () => {
  for (const f of cached) assert.ok(fs.existsSync(path.join(root, f)), f);
});

test('Alle verwendeten Dateien werden abgelegt', () => {
  const used = [
    ...[...read('index.html').matchAll(/<(?:link|script)[^>]*(?:href|src)="([^"]+)"/g)].map(m => m[1]),
    ...[...read('style.css').matchAll(/url\(([^)]+)\)/g)].map(m => m[1]),
    ...JSON.parse(read('manifest.webmanifest')).icons.map(i => i.src),
  ];
  assert.ok(used.length > 8);
  for (const f of used) assert.ok(cached.includes(f), `${f} fehlt in sw.js`);
});
