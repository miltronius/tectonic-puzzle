const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

// release-please ändert beide Stellen gemeinsam, in index.html nur die Zeile mit der Markierung
test('Angezeigte Version ist die aus package.json', () => {
  const line = read('index.html').split('\n').find(l => l.includes('x-release-please-version'));
  assert.equal(/Version (\d+\.\d+\.\d+)</.exec(line)[1], JSON.parse(read('package.json')).version);
});
