// Tectonic-Logik: Rätsel erzeugen, lösen, bewerten und Tipps herleiten.
// Läuft als normales Script im Browser (globalThis.Tectonic) und in Node.
//
// Kandidaten sind Bitmasken: Bit (v-1) gesetzt heisst, v ist im Feld noch möglich.
{
  const LEVELS = ['leicht', 'mittel', 'schwer'];
  const MAX_ZONE = 5;
  const bit = v => 1 << (v - 1);
  const valueOf = mask => 32 - Math.clz32(mask);
  const count = mask => { let n = 0; for (; mask; mask &= mask - 1) n++; return n; };
  const valuesOf = mask => [1, 2, 3, 4, 5].filter(v => mask & bit(v));

  function rngFrom(text) {
    let h = 2166136261;
    for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    return () => { // mulberry32
      h = (h + 0x6d2b79f5) | 0;
      let t = Math.imul(h ^ (h >>> 15), 1 | h);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const shuffle = (list, rng) => {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  };

  // ---------- Geometrie ----------

  function around(i, cols, rows, diagonal) {
    const r = Math.floor(i / cols), c = i % cols, out = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if ((!dr && !dc) || (!diagonal && dr && dc)) continue;
      const y = r + dr, x = c + dc;
      if (y >= 0 && y < rows && x >= 0 && x < cols) out.push(y * cols + x);
    }
    return out;
  }

  // zoneOf: für jedes Feld die Nummer seiner Zone
  function makeBoard(cols, rows, zoneOf) {
    const zones = [];
    zoneOf.forEach((z, i) => (zones[z] ||= []).push(i));
    const peers = zoneOf.map((z, i) =>
      [...new Set([...around(i, cols, rows, true), ...zones[z]])].filter(j => j !== i));
    const sees = peers.map(p => { const s = new Uint8Array(zoneOf.length); p.forEach(j => s[j] = 1); return s; });
    return { cols, rows, zoneOf, zones, peers, sees };
  }

  // ---------- Löser ----------

  // Kandidaten aus eingetragenen Werten (0 = leer)
  function candidates(board, values) {
    const c = board.zoneOf.map(z => (1 << board.zones[z].length) - 1);
    values.forEach((v, i) => { if (v) c[i] = bit(v); });
    values.forEach((v, i) => { if (v) for (const p of board.peers[i]) if (!values[p]) c[p] &= ~bit(v); });
    return c;
  }

  // Einfache Logik bis zum Stillstand; false bei Widerspruch.
  function propagate(board, c, queue) {
    const done = new Uint8Array(c.length);
    queue = queue ? [...queue] : c.map((_, i) => i);
    for (;;) {
      while (queue.length) {
        const i = queue.pop(), m = c[i];
        if (!m) return false;
        if (done[i] || (m & (m - 1))) continue;
        done[i] = 1;
        for (const p of board.peers[i]) if (c[p] & m) {
          c[p] &= ~m;
          if (!c[p]) return false;
          queue.push(p);
        }
      }
      for (const zone of board.zones) {
        let once = 0, twice = 0;
        for (const i of zone) { twice |= once & c[i]; once |= c[i]; }
        if (once !== (1 << zone.length) - 1) return false;
        once &= ~twice;
        if (once) for (const i of zone) {
          const m = c[i] & once;
          if (m && m !== c[i]) {
            if (m & (m - 1)) return false;
            c[i] = m; queue.push(i);
          }
        }
      }
      if (!queue.length) return true;
    }
  }

  const solved = c => c.every(m => m && !(m & (m - 1)));

  // Mittlere Logik: liefert einen Schritt, der Kandidaten streicht, oder null.
  // needs: [Feld, Maske] = Streichungen, auf denen der Schritt beruht.
  function findElimination(board, c) {
    const outcome = (cells, mask) => cells.filter(i => c[i] & mask).map(i => [i, c[i] & mask]);
    for (const zone of board.zones) {
      for (let v = 1; v <= zone.length; v++) {
        const spots = zone.filter(i => c[i] & bit(v));
        if (spots.length < 2 || spots.length > 4) continue;
        const common = board.peers[spots[0]].filter(i =>
          board.zoneOf[i] !== board.zoneOf[zone[0]] && spots.every(s => board.sees[i][s]));
        const elims = outcome(common, bit(v));
        if (elims.length) return {
          type: 'pointing', value: v, zone, cells: spots, elims,
          needs: zone.filter(i => !spots.includes(i)).map(i => [i, bit(v)]),
        };
      }
    }
    for (const zone of board.zones) {
      const pairs = zone.filter(i => count(c[i]) === 2);
      for (const a of pairs) for (const b of pairs) if (a < b && c[a] === c[b]) {
        const elims = outcome(board.peers[a].filter(i => i !== b && board.sees[i][b]), c[a]);
        if (elims.length) return {
          type: 'pair', values: valuesOf(c[a]), zone, cells: [a, b], elims,
          needs: [[a, 31 & ~c[a]], [b, 31 & ~c[b]]],
        };
      }
    }
    return null;
  }

  // Schwere Logik: eine Annahme, die mit einfacher Logik zum Widerspruch führt.
  function findContradiction(board, c) {
    for (let size = 2; size <= MAX_ZONE; size++) for (let i = 0; i < c.length; i++) {
      if (count(c[i]) !== size) continue;
      for (const v of valuesOf(c[i])) {
        const trial = c.slice();
        trial[i] = bit(v);
        if (!propagate(board, trial, [i])) return {
          type: 'trial', value: v, cells: [i], elims: [[i, bit(v)]], needs: null,
        };
      }
    }
    return null;
  }

  const apply = (c, step) => step.elims.forEach(([i, m]) => { c[i] &= ~m; });

  // Löst rein logisch bis zur Stufe maxLevel (0..2). Liefert die benötigte Stufe oder -1.
  // Gelingt das, ist die Lösung zwingend eindeutig.
  function grade(board, values, maxLevel = 2) {
    const c = candidates(board, values);
    let level = 0;
    if (!propagate(board, c)) return -1;
    while (!solved(c)) {
      let step = maxLevel >= 1 ? findElimination(board, c) : null;
      if (step) level = Math.max(level, 1);
      else if (maxLevel >= 2 && (step = findContradiction(board, c))) level = 2;
      if (!step) return -1;
      apply(c, step);
      if (!propagate(board, c, step.elims.map(e => e[0]))) return -1;
    }
    return level;
  }

  // Suche mit Rückverfolgung: bis zu limit Lösungen. budget begrenzt die Suchschritte.
  function search(board, values, { limit = 2, rng = null, budget = Infinity } = {}) {
    const found = [];
    const visit = c => {
      if (budget-- <= 0) return;
      if (!propagate(board, c)) return;
      let best = -1, size = 9;
      for (let i = 0; i < c.length; i++) {
        const n = count(c[i]);
        if (n > 1 && n < size) { size = n; best = i; }
      }
      if (best < 0) { found.push(c.map(valueOf)); return; }
      const options = valuesOf(c[best]);
      if (rng) shuffle(options, rng);
      for (const v of options) {
        const next = c.slice();
        next[best] = bit(v);
        visit(next);
        if (found.length >= limit || budget <= 0) return;
      }
    };
    visit(candidates(board, values));
    return found;
  }

  // ---------- Erzeugen ----------

  function randomZones(cols, rows, rng) {
    const n = cols * rows, zoneOf = Array(n).fill(-1);
    const near = Array.from({ length: n }, (_, i) => around(i, cols, rows, false));
    const free = i => near[i].filter(j => zoneOf[j] < 0);
    let z = 0;
    for (;;) {
      // Immer beim engsten freien Feld beginnen, damit wenig Reste bleiben
      let start = -1, least = 9;
      for (let i = 0; i < n; i++) if (zoneOf[i] < 0) {
        const k = free(i).length + rng() * 0.9;
        if (k < least) { least = k; start = i; }
      }
      if (start < 0) break;
      const roll = rng();
      const target = roll < 0.72 ? 5 : roll < 0.9 ? 4 : roll < 0.95 ? 3 : roll < 0.97 ? 2 : 1;
      const zone = [start];
      zoneOf[start] = z;
      while (zone.length < target) {
        const edge = [...new Set(zone.flatMap(free))];
        if (!edge.length) break;
        const score = i => near[i].filter(j => zoneOf[j] === z).length - 0.5 * free(i).length + rng() * 2.5;
        const next = edge.map(i => [score(i), i]).sort((a, b) => b[0] - a[0])[0][1];
        zoneOf[next] = z;
        zone.push(next);
      }
      z++;
    }
    return zoneOf;
  }

  function goodZones(board) {
    const n = board.zoneOf.length;
    const small = k => board.zones.filter(z => z.length === k).length;
    return small(1) <= Math.max(2, n / 14) && small(1) + small(2) <= Math.max(3, n / 9)
      && board.zones.some(z => z.length === MAX_ZONE);
  }

  // Streicht Vorgaben, solange das Rätsel auf Stufe level lösbar bleibt.
  function carve(board, solution, level, rng) {
    const givens = solution.slice();
    const order = shuffle(givens.map((_, i) => i), rng);
    for (let pass = 0; pass <= level; pass++) for (const i of order) {
      const v = givens[i];
      if (!v) continue;
      givens[i] = 0;
      if (grade(board, givens, pass) < 0) givens[i] = v;
    }
    return givens;
  }

  // Ein Versuch; null, wenn er nicht zur gewünschten Stufe passt.
  function attempt(cols, rows, level, rng) {
    const board = makeBoard(cols, rows, randomZones(cols, rows, rng));
    if (!goodZones(board)) return null;
    const [solution] = search(board, Array(cols * rows).fill(0), { limit: 1, rng, budget: 300 });
    if (!solution) return null;
    const givens = carve(board, solution, level, rng);
    if (grade(board, givens) !== level) return null;
    if (level === 0) { // leichte Rätsel bekommen etwas mehr Starthilfe
      const empty = shuffle(givens.flatMap((v, i) =>
        v || board.zones[board.zoneOf[i]].length === 1 ? [] : [i]), rng);
      empty.slice(0, Math.round(cols * rows * 0.07)).forEach(i => { givens[i] = solution[i]; });
    }
    return { cols, rows, level: LEVELS[level], zoneOf: board.zoneOf, givens, solution };
  }

  // Generator-Funktion: gibt nach jedem Versuch die Kontrolle ab, damit die Seite bedienbar bleibt.
  // Gleiche Kennung ergibt immer dasselbe Rätsel.
  function* attempts(id) {
    const spec = parseId(id);
    if (!spec) throw new Error('Unbekannte Rätselkennung: ' + id);
    const rng = rngFrom(id);
    for (;;) {
      const puzzle = attempt(spec.cols, spec.rows, LEVELS.indexOf(spec.level), rng);
      if (puzzle) return { id, ...puzzle };
      yield;
    }
  }

  function generate(id) {
    const run = attempts(id);
    for (;;) { const step = run.next(); if (step.done) return step.value; }
  }

  async function generateAsync(id, cancelled = () => false) {
    const run = attempts(id);
    let since = Date.now();
    for (;;) {
      const step = run.next();
      if (step.done) return step.value;
      if (Date.now() - since > 30) {
        await new Promise(r => setTimeout(r));
        if (cancelled()) return null;
        since = Date.now();
      }
    }
  }

  function makeId(level, cols, rows) {
    return `${level}-${cols}x${rows}-${Math.floor(Math.random() * 36 ** 5).toString(36).padStart(5, '0')}`;
  }

  function parseId(id) {
    const m = /^(leicht|mittel|schwer)-(\d{1,2})x(\d{1,2})-([a-z0-9]{1,12})$/.exec(id);
    if (!m) return null;
    const cols = +m[2], rows = +m[3];
    return cols >= 4 && cols <= 10 && rows >= 4 && rows <= 12 ? { level: m[1], cols, rows } : null;
  }

  // ---------- Tagesrätsel ----------

  // Gleicher Tag und gleiche Stufe ergeben überall dasselbe Rätsel, weil der Tag in der Kennung steht.
  const DAILY = { leicht: '4x5', mittel: '5x7', schwer: '6x8' };

  // Kalendertag in Ortszeit, z. B. 20270102; shift verschiebt um ganze Tage
  function dayKey(date, shift = 0) {
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate() + shift);
    return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  }
  const dayBefore = day => dayKey(new Date(+day.slice(0, 4), +day.slice(4, 6) - 1, +day.slice(6)), -1);

  const dailyId = (level, day) => `${level}-${DAILY[level]}-${day}`;

  // Tag eines Tagesrätsels, null bei allen anderen Kennungen
  function dailyDay(id) {
    const [level, size, day] = id.split('-');
    return DAILY[level] === size && /^\d{8}$/.test(day) ? day : null;
  }

  // Tage in Folge bis heute. Ist heute noch nichts gelöst, zählt die Serie bis gestern weiter.
  function streak(solvedDays, today) {
    const solved = new Set(solvedDays);
    let day = solved.has(today) ? today : dayBefore(today), n = 0;
    for (; solved.has(day); day = dayBefore(day)) n++;
    return n;
  }

  // ---------- Prüfen und Tipps ----------

  function conflicts(board, values) {
    return values.flatMap((v, i) => v && board.peers[i].some(p => values[p] === v) ? [i] : []);
  }

  function findSingle(board, c, values) {
    for (const zone of board.zones) for (let v = 1; v <= zone.length; v++) {
      const spots = zone.filter(i => c[i] & bit(v));
      if (spots.length === 1 && !values[spots[0]]) return {
        type: 'hidden', cell: spots[0], value: v, zone,
        needs: zone.filter(i => i !== spots[0]).map(i => [i, bit(v)]),
      };
    }
    for (let i = 0; i < c.length; i++) if (!values[i] && count(c[i]) === 1) {
      return { type: 'naked', cell: i, value: valueOf(c[i]), needs: [[i, 31 & ~c[i]]] };
    }
    return null;
  }

  // Welche früheren Streichungen braucht der Widerspruch tatsächlich?
  function trialNeeds(board, values, earlier, trial) {
    const fails = steps => {
      const c = candidates(board, values);
      steps.forEach(s => apply(c, s));
      c[trial.cells[0]] = bit(trial.value);
      return !propagate(board, c);
    };
    let kept = earlier;
    for (const step of [...earlier].reverse()) {
      const fewer = kept.filter(s => s !== step);
      if (fails(fewer)) kept = fewer;
    }
    return kept.flatMap(s => s.elims);
  }

  // Nächster logischer Zug. values darf nur richtige Einträge enthalten.
  // steps: die Streichungen, die man vorher erkennen muss (oft leer).
  function hint(board, values) {
    const c = candidates(board, values), trail = [];
    for (;;) {
      const single = findSingle(board, c, values);
      if (single) {
        // Nur Schritte behalten, auf denen der Zug wirklich beruht
        const needed = Array(c.length).fill(0), steps = [];
        const need = list => list.forEach(([i, m]) => { needed[i] |= m; });
        need(single.needs);
        for (let k = trail.length - 1; k >= 0; k--) {
          const step = trail[k];
          if (!step.elims.some(([i, m]) => needed[i] & m)) continue;
          steps.unshift(step);
          need(step.needs || trialNeeds(board, values, trail.slice(0, k), step));
        }
        return { ...single, steps };
      }
      const step = findElimination(board, c) || findContradiction(board, c);
      if (!step) return null;
      apply(c, step);
      trail.push(step);
    }
  }

  // Ganze Zonen rund um ein Feld, so gross, dass noch mindestens zwei Felder leer sind.
  // Sonst würde schon der Bereich verraten, um welches Feld es geht.
  function hintArea(board, values, cell) {
    const empty = zone => board.zones[zone].filter(i => !values[i]).length;
    const total = values.filter(v => !v).length;
    const area = new Set([board.zoneOf[cell]]);
    let open = empty(board.zoneOf[cell]);
    while (open < Math.min(2, total)) {
      const next = [...area].flatMap(z => board.zones[z])
        .flatMap(i => around(i, board.cols, board.rows, false)).map(i => board.zoneOf[i]).filter(z => !area.has(z));
      for (const z of new Set(next)) { area.add(z); open += empty(z); }
    }
    return [...area].flatMap(z => board.zones[z]);
  }

  // Farbe je Zone, so dass angrenzende Zonen verschieden sind (möglichst wenige Farben)
  function zoneColors(board) {
    const links = board.zones.map((zone, z) => [...new Set(zone.flatMap(i =>
      around(i, board.cols, board.rows, false).map(j => board.zoneOf[j])))].filter(o => o !== z));
    for (let k = 2; ; k++) {
      const color = Array(links.length).fill(-1);
      const order = links.map((_, z) => z).sort((a, b) => links[b].length - links[a].length);
      const place = n => {
        if (n === order.length) return true;
        for (let x = 0; x < k; x++) {
          if (links[order[n]].some(o => color[o] === x)) continue;
          color[order[n]] = x;
          if (place(n + 1)) return true;
        }
        color[order[n]] = -1;
        return false;
      };
      if (place(0)) return color;
    }
  }

  globalThis.Tectonic = {
    LEVELS, makeBoard, grade, search, generate, generateAsync, makeId, parseId,
    dayKey, dayBefore, dailyId, dailyDay, streak, conflicts, hint, hintArea, zoneColors,
  };
}
