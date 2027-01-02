const test = require('node:test');
const assert = require('node:assert/strict');
require('../engine.js');
const T = globalThis.Tectonic;

const digits = s => [...s.replace(/\s/g, '')].map(Number);

// Die beiden Rätsel aus der Zeitung samt gedruckter Auflösung
const newspaper = {
  leicht: {
    zones: '0123 0022 0022 4455 4455', givens: '4000 0020 0500 0030 2000',
    solution: '4141 2323 1515 3434 2121',
  },
  mittel: {
    zones: '0001 0011 2231 2241 2444', givens: '0200 0005 0000 0300 1000',
    solution: '4231 1545 4213 5342 1213',
  },
};

for (const [name, p] of Object.entries(newspaper)) test(`Zeitungsrätsel ${name}`, () => {
  const board = T.makeBoard(4, 5, digits(p.zones));
  assert.deepEqual(T.search(board, digits(p.givens)), [digits(p.solution)]);
  assert.ok(T.grade(board, digits(p.givens)) >= 0);
});

const sizes = [[4, 5], [5, 7], [6, 8], [8, 10]];
for (const level of T.LEVELS) for (const [cols, rows] of sizes) test(`Erzeugen ${level} ${cols}x${rows}`, () => {
  for (let k = 0; k < 5; k++) {
    const p = T.generate(`${level}-${cols}x${rows}-test${k}`);
    const board = T.makeBoard(cols, rows, p.zoneOf);
    for (const zone of board.zones) {
      assert.deepEqual(zone.map(i => p.solution[i]).sort(), zone.map((_, i) => i + 1));
      const reached = new Set([zone[0]]);
      for (const i of reached) for (const j of zone) {
        const d = Math.abs(i - j);
        if (d === cols || (d === 1 && Math.floor(i / cols) === Math.floor(j / cols))) reached.add(j);
      }
      assert.equal(reached.size, zone.length, 'Zone hängt zusammen');
    }
    assert.deepEqual(T.conflicts(board, p.solution), []);
    assert.deepEqual(T.search(board, p.givens), [p.solution], 'genau eine Lösung');
    assert.equal(T.LEVELS[T.grade(board, p.givens)], level);

    // Tipps allein führen zur Lösung
    const values = p.givens.slice();
    while (values.includes(0)) {
      const h = T.hint(board, values);
      assert.equal(h.value, p.solution[h.cell]);
      values[h.cell] = h.value;
    }
  }
});

test('Der Tippbereich verrät das Feld nicht', () => {
  for (const level of T.LEVELS) for (let k = 0; k < 5; k++) {
    const p = T.generate(`${level}-5x7-area${k}`);
    const board = T.makeBoard(p.cols, p.rows, p.zoneOf);
    const values = p.givens.slice();
    while (values.includes(0)) {
      const { cell, value } = T.hint(board, values), area = T.hintArea(board, values, cell);
      assert.ok(area.includes(cell));
      const left = values.filter(v => !v).length;
      assert.ok(area.filter(i => !values[i]).length >= Math.min(2, left));
      values[cell] = value;
    }
  }
});

test('Gleiche Kennung, gleiches Rätsel', () => {
  assert.deepEqual(T.generate('mittel-5x7-abc'), T.generate('mittel-5x7-abc'));
});

test('Regelverstösse: Zone, Nachbar, diagonal', () => {
  const board = T.makeBoard(4, 5, digits(newspaper.leicht.zones));
  const at = (...pairs) => { const v = Array(20).fill(0); pairs.forEach(([i, x]) => { v[i] = x; }); return v; };
  assert.deepEqual(T.conflicts(board, at([0, 3], [8, 3])), [0, 8]);
  assert.deepEqual(T.conflicts(board, at([5, 3], [6, 3])), [5, 6]);
  assert.deepEqual(T.conflicts(board, at([9, 3], [14, 3])), [9, 14]);
  assert.deepEqual(T.conflicts(board, at([0, 3], [3, 3])), []);
});

test('Ungültige Kennungen', () => {
  for (const id of ['', 'foo', 'leicht-99x99-a', 'leicht-4x5-', 'extrem-4x5-a']) assert.equal(T.parseId(id), null);
});
