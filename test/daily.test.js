const test = require('node:test');
const assert = require('node:assert/strict');
require('../engine.js');
const T = globalThis.Tectonic;

// Kennung, Zonen, Vorgaben. Schlägt das fehl, ändert der Generator Rätsel, die
// schon verteilt sind: Links und das heutige Tagesrätsel zeigen dann etwas anderes.
const stored = [
  ['leicht-4x5-20270102', '10001100124312332223', '00030200040303200000'],
  ['mittel-5x7-20270102', '21000244002444526655236553366733777', '00002000050000000030400000000030004'],
  ['schwer-6x8-20270102', '112222111244399944388774388777338665006655000655', '000302200003400000500000000000000000500142000003'],
];

for (const [id, zones, givens] of stored) test(`Gespeichertes Rätsel ${id} bleibt gleich`, () => {
  const p = T.generate(id);
  assert.equal(p.zoneOf.map(z => z.toString(36)).join(''), zones);
  assert.equal(p.givens.join(''), givens);
});

test('Tage in Ortszeit, auch über Monat, Jahr und Schalttag', () => {
  assert.equal(T.dayKey(new Date(2027, 0, 2, 0, 0)), '20270102');
  assert.equal(T.dayKey(new Date(2027, 0, 2, 23, 59)), '20270102');
  assert.equal(T.dayBefore('20270101'), '20261231');
  assert.equal(T.dayBefore('20280301'), '20280229');
  assert.equal(T.dayBefore('20270329'), '20270328'); // Tag nach der Zeitumstellung
});

test('Nur Tagesrätsel haben einen Tag', () => {
  for (const level of T.LEVELS) {
    const id = T.dailyId(level, '20270102');
    assert.ok(T.parseId(id));
    assert.equal(T.dailyDay(id), '20270102');
  }
  for (const id of ['leicht-5x7-20270102', 'leicht-4x5-abc', 'mittel-5x7-1a2b3']) assert.equal(T.dailyDay(id), null);
});

test('Serie', () => {
  const today = '20270102';
  assert.equal(T.streak([], today), 0);
  assert.equal(T.streak(['20270102'], today), 1);
  assert.equal(T.streak(['20270101'], today), 1, 'heute noch offen');
  assert.equal(T.streak(['20261231', '20270101', '20270102'], today), 3);
  assert.equal(T.streak(['20261231', '20270102'], today), 1, 'Lücke');
  assert.equal(T.streak(['20261231'], today), 0, 'gerissen');
});
