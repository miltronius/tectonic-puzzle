{
  const T = globalThis.Tectonic;
  const $ = id => document.getElementById(id);
  const SIZES = [[4, 5], [5, 7], [6, 8], [8, 10]];
  const KEY = 'tectonic-v1';

  // Alles, was gespeichert wird. game: { puzzle, values, notes, seconds, done, helped, paused }
  let state = { level: 'leicht', size: '4x5', live: true, game: null, previous: null, stats: {},
    // solved: { Tag: [Stufen] }, games: angefangene und gelöste Tagesrätsel von heute und gestern
    daily: { solved: {}, games: {} } };
  let board, colors, fixed;             // abgeleitet aus dem Rätsel
  let selected = 0, noting = false, past = [], future = [];
  let wrong = new Set(), hint = null, run = 0, message = null, shownDay = null;

  // ---------- Speichern ----------

  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* ohne Speicher spielbar */ } };
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };

  // ---------- Kleine Helfer ----------

  const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const sizeName = p => `${p.cols} × ${p.rows}`;
  const place = i => `Z${Math.floor(i / board.cols) + 1} S${i % board.cols + 1}`;
  const join = (list, word) => list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} ${word} ${list.at(-1)}`;
  const el = (tag, props = {}, ...children) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  };

  // ---------- Spielfeld zeichnen ----------

  function gridLines(b) {
    let thin = '', thick = `M0 0H${b.cols}V${b.rows}H0Z`;
    b.zoneOf.forEach((z, i) => {
      const x = i % b.cols, y = Math.floor(i / b.cols);
      if (x + 1 < b.cols) {
        const d = `M${x + 1} ${y}v1`;
        if (b.zoneOf[i + 1] === z) thin += d; else thick += d;
      }
      if (y + 1 < b.rows) {
        const d = `M${x} ${y + 1}h1`;
        if (b.zoneOf[i + b.cols] === z) thin += d; else thick += d;
      }
    });
    return `<svg class="lines" viewBox="0 0 ${b.cols} ${b.rows}" preserveAspectRatio="none" aria-hidden="true"><path d="${thin}"/><path class="zone" d="${thick}"/></svg>`;
  }

  function buildBoard() {
    const host = $('board');
    for (const node of [host, host.parentElement]) {
      node.style.setProperty('--cols', board.cols);
      node.style.setProperty('--rows', board.rows);
    }
    host.replaceChildren();
    for (let r = 0; r < board.rows; r++) {
      const row = el('div');
      row.setAttribute('role', 'row');
      for (let c = 0; c < board.cols; c++) {
        const i = r * board.cols + c, cell = el('button', { type: 'button' });
        cell.setAttribute('role', 'gridcell');
        cell.dataset.i = i;
        cell.style.setProperty('--tone', `var(--z${colors[board.zoneOf[i]]})`);
        cell.style.setProperty('--tilt', `${(i * 37) % 11 - 5}deg`);
        cell.style.setProperty('--n', r + c);
        row.append(cell);
      }
      host.append(row);
    }
    host.insertAdjacentHTML('beforeend', gridLines(board));
  }

  function buildSolution() {
    const box = $('solution'), mini = el('div', { className: 'mini' });
    mini.style.setProperty('--cols', board.cols);
    mini.style.setProperty('--rows', board.rows);
    state.game.puzzle.solution.forEach((v, i) => {
      const cell = el('div', { className: 'cell', textContent: v });
      cell.style.setProperty('--tone', `var(--z${colors[board.zoneOf[i]]})`);
      mini.append(cell);
    });
    mini.insertAdjacentHTML('beforeend', gridLines(board));
    box.replaceChildren(mini);
  }

  const cells = () => [...$('board').querySelectorAll('.cell, [role=gridcell]')];

  // Gelöst oder in der Pause: keine Eingaben, Tipps und Auflösung
  const locked = () => state.game.done || state.game.paused;

  function draw() {
    const g = state.game;
    if (!g) return;
    const clash = new Set(state.live ? T.conflicts(board, g.values) : []);
    const zone = board.zoneOf[selected], value = g.values[selected];
    const because = new Set(!hint ? [] : hint.stage === 1 ? hint.area : [...(hint.zone || []), ...hint.steps.flatMap(s => s.cells)]);
    const target = hint?.stage > 1 ? hint.cell : -1;

    $('board').inert = !!g.paused;
    cells().forEach((cell, i) => {
      if (g.paused) { // Zahlen gar nicht erst zeichnen, nicht nur verdecken
        cell.className = 'cell';
        cell.setAttribute('aria-label', 'verdeckt');
        cell.replaceChildren();
        return;
      }
      const v = g.values[i], bad = clash.has(i) || wrong.has(i);
      const is = (name, on) => on ? ' ' + name : '';
      cell.className = 'cell' + is('given', fixed[i]) + is('wrong', bad) + is('on', i === selected && !g.done)
        + is('zone-on', !hint && !g.done && board.zoneOf[i] === zone) + is('same', !hint && !g.done && v && v === value)
        + is('because', because.has(i)) + is('target', i === target);
      cell.tabIndex = i === selected ? 0 : -1;
      cell.setAttribute('aria-selected', i === selected);
      const noted = [1, 2, 3, 4, 5].filter(n => g.notes[i] & 1 << n);
      cell.setAttribute('aria-label', `Zeile ${Math.floor(i / board.cols) + 1}, Spalte ${i % board.cols + 1}, `
        + (v ? `${fixed[i] ? 'Vorgabe ' : ''}${v}${bad ? ', Fehler' : ''}` : noted.length ? `Notizen ${noted.join(' ')}` : 'leer')
        + (i === target ? ', gesuchtes Feld' : because.has(i) ? ', im markierten Bereich' : ''));
      if (v) cell.replaceChildren(el('span', { className: fixed[i] ? '' : 'pen', textContent: v }));
      else if (noted.length) cell.replaceChildren(el('span', { className: 'small' },
        ...[1, 2, 3, 4, 5].map(n => el('i', { textContent: n, className: noted.includes(n) ? 'yes' : '' }))));
      else cell.replaceChildren();
    });

    $('board').classList.toggle('won', g.done);
    $('what').textContent = `${g.puzzle.level}, ${sizeName(g.puzzle)}`;
    drawTime();
    const off = locked(), noEntry = off || fixed[selected], max = board.zones[zone].length;
    [...$('pad').children].forEach((b, k) => {
      b.disabled = noEntry || k + 1 > max;
      b.classList.toggle('noting', noting);
    });
    $('notes').setAttribute('aria-pressed', noting);
    $('notes').disabled = $('check').disabled = $('hint').disabled = off;
    $('reveal').disabled = $('restart').disabled = !!g.paused;
    $('erase').disabled = noEntry || !(value || g.notes[selected]);
    $('undo').disabled = off || !past.length;
    $('redo').disabled = off || !future.length;
    $('previous').hidden = !state.previous;
    $('cover').hidden = !g.paused;
    $('pause').style.visibility = locked() ? 'hidden' : '';
    drawMessage();
    drawStats();
    drawDaily();
  }

  const drawTime = () => { $('time').textContent = clock(state.game.seconds); };

  // ---------- Tagesrätsel ----------

  const today = () => T.dayKey(new Date());
  const days = n => n === 1 ? '1 Tag in Folge' : `${n} Tage in Folge`;
  const currentStreak = () => T.streak(Object.keys(state.daily.solved), today());
  // Bis zum Ende des Folgetags bleibt ein Tagesrätsel gespeichert, damit man über Mitternacht fertig spielen kann
  const isRecent = id => { const day = T.dailyDay(id); return day === today() || day === T.dayBefore(today()); };

  function drawDaily() {
    const day = shownDay = today(), n = currentStreak(), solved = state.daily.solved[day] || [];
    $('streak').textContent = n ? days(n) : 'Jeden Tag neu';
    [...$('days').children].forEach((b, k) => {
      const level = T.LEVELS[k], done = solved.includes(level);
      b.classList.toggle('solved', done);
      b.setAttribute('aria-label', `Tagesrätsel ${level}${done ? ', gelöst' : ''}`);
      b.setAttribute('aria-pressed', state.game?.puzzle.id === T.dailyId(level, day));
    });
  }

  // Zählt für den Tag, an dem das Rätsel begonnen wurde. Alte Tage lassen sich nicht nachholen.
  function countDaily(g) {
    const { id, level } = g.puzzle, day = T.dailyDay(id);
    if (!day || g.day !== day || !isRecent(id)) return;
    const solved = state.daily.solved[day] ||= [];
    if (!solved.includes(level)) solved.push(level);
  }

  const statKey = p => `${p.level}-${p.cols}x${p.rows}`;
  const best = key => state.stats[key]?.best ?? null;

  // Rekorde je Stufe (Zeile) und Format (Spalte). Formate aus Links kommen dazu, sobald es dort einen Rekord gibt.
  function drawStats() {
    const p = state.game.puzzle, record = best(statKey(p));
    $('record').textContent = record == null ? '' : `Rekord ${clock(record)}`;

    const sizes = SIZES.map(([c, r]) => `${c}x${r}`);
    for (const key of Object.keys(state.stats)) {
      const size = key.split('-')[1];
      if (best(key) != null && !sizes.includes(size)) sizes.push(size);
    }
    const head = (text, scope) => { const th = el('th', { textContent: text }); th.scope = scope; return th; };
    $('records').replaceChildren(
      el('thead', {}, el('tr', {}, head('Stufe', 'col'), ...sizes.map(s => head(s.replace('x', '×'), 'col')))),
      el('tbody', {}, ...T.LEVELS.map(level => el('tr', {}, head(level, 'row'), ...sizes.map(size => {
        const time = best(`${level}-${size}`);
        return el('td', { className: `${level}-${size}` === statKey(p) ? 'now' : '', textContent: time == null ? '–' : clock(time) });
      })))));

    const all = Object.values(state.stats).reduce((n, x) => n + x.solved, 0);
    $('stats').textContent = (!all ? 'Noch kein Rätsel gelöst.' : `${all} Rätsel gelöst.`) + ' Rekorde zählen nur ohne Hilfe.';
  }

  function recordNote(g) {
    const record = best(statKey(g.puzzle));
    if (g.record) return el('p', {}, el('span', { className: 'new-record', textContent: 'Neuer Rekord!' }),
      g.record.before == null ? '' : ` Bisher ${clock(g.record.before)}.`);
    return record == null ? '' : el('p', { textContent: `Rekord: ${clock(record)}` });
  }

  // ---------- Meldungen ----------

  // secret: die gesuchte Zahl, solange sie noch nicht verraten werden soll
  function explain(step, secret) {
    const where = [...new Set(step.elims.map(e => e[0]))].map(place);
    if (secret && step.type === 'pointing' && step.value === secret) return `Eine bestimmte Zahl dieser Zone liegt in ${join(step.cells.map(place), 'oder')}. Darum fällt sie in ${join(where, 'und')} weg.`;
    if (secret && step.type === 'pair' && step.values.includes(secret)) return `${join(step.cells.map(place), 'und')} enthalten zusammen zwei bestimmte Zahlen. Darum fallen diese in ${join(where, 'und')} weg.`;
    if (secret && step.type === 'trial' && step.value === secret) return `In ${where[0]} fällt eine bestimmte Zahl weg: Mit ihr ginge das Rätsel nicht auf.`;
    if (step.type === 'pointing') return `Die ${step.value} dieser Zone liegt in ${join(step.cells.map(place), 'oder')}. Darum fällt sie in ${join(where, 'und')} weg.`;
    if (step.type === 'pair') return `${join(step.cells.map(place), 'und')} enthalten zusammen ${join(step.values, 'und')}. Darum fallen diese Zahlen in ${join(where, 'und')} weg.`;
    return `Stünde in ${where[0]} eine ${step.value}, ginge das Rätsel nicht auf. Also fällt sie dort weg.`;
  }

  function nudge(h) {
    if (h.zone?.length === 1) return 'Dieses Feld ist allein in seiner Zone.';
    if (h.type === 'hidden') return 'Eine Zahl, die der Zone noch fehlt, hat nur in diesem Feld Platz.';
    return 'Hier bleibt nur eine Zahl übrig. Welche stehen schon in der Zone und in den Nachbarfeldern?';
  }

  function reason(h) {
    if (h.zone?.length === 1) return 'Ein einzelnes Feld enthält immer die 1.';
    if (h.type === 'hidden') return `In dieser Zone passt die ${h.value} nur noch hier.`;
    return `Hier passt nur noch die ${h.value}. Alle anderen Zahlen fallen weg.`;
  }

  const more = () => el('p', { className: 'more', textContent: 'Nochmals «Tipp» verrät mehr.' });

  function drawMessage() {
    const box = $('message'), g = state.game;
    if (g.done) {
      box.replaceChildren(
        T.dailyDay(g.puzzle.id) === g.day && isRecent(g.puzzle.id) ? el('p', { textContent: `Tagesrätsel ${g.puzzle.level}: ${days(currentStreak())}` }) : '',
        el('p', { className: 'big', textContent: `Gelöst in ${clock(g.seconds)}` }), recordNote(g),
        el('p', { textContent: g.replay ? 'Dieses Rätsel war schon gezählt.' : g.helped ? 'Mit Hilfe gelöst, zählt nicht für die Bestzeit.' : 'Ganz ohne Hilfe.' }),
        g.replay ? '' : el('button', { type: 'button', ariaLive: 'polite', textContent: 'Zeit teilen', onclick: e => share(e.currentTarget, true) }));
    } else if (g.paused) {
      box.replaceChildren(el('p', { textContent: 'Die Uhr steht.' }));
    } else if (hint?.stage === 1) {
      box.replaceChildren(el('p', { textContent: 'Im markierten Bereich geht es weiter.' }), more());
    } else if (hint) {
      const h = hint, last = h.stage === 3;
      const parts = [el('p', {}, el('b', { textContent: place(h.cell) + ': ' }), last ? reason(h) : nudge(h))];
      if (h.steps.length) parts.unshift(el('ol', {}, ...h.steps.map(s => el('li', { textContent: explain(s, last ? 0 : h.value) }))));
      parts.push(!last ? more() : el('button', { type: 'button', textContent: `${h.value} eintragen`, onclick: () => {
        selected = h.cell;
        write(h.value, false);
        focusCell();
      } }));
      box.replaceChildren(...parts);
    } else box.replaceChildren(el('p', { textContent: message
      || (noting ? 'Notizen an: Die Zahlen erscheinen klein im Feld.' : 'Feld antippen, dann Zahl wählen.') }));
  }

  // ---------- Spielzüge ----------

  const snapshot = () => ({ values: [...state.game.values], notes: [...state.game.notes] });

  function change(edit) {
    past.push(snapshot());
    future = [];
    hint = null; message = null;
    edit(state.game);
    settle();
  }

  function settle() {
    const g = state.game;
    wrong = new Set([...wrong].filter(i => g.values[i] && g.values[i] !== g.puzzle.solution[i]));
    if (!g.done && g.values.every((v, i) => v === g.puzzle.solution[i])) {
      g.done = true;
      if (!g.replay) { countSolved(g); countDaily(g); }
    } else if (g.values.every(Boolean) && !g.done) message = 'Alle Felder sind voll, aber etwas stimmt noch nicht.';
    save();
    draw();
  }

  function countSolved(g) {
    const s = state.stats[statKey(g.puzzle)] ||= { solved: 0, best: null };
    s.solved++;
    if (!g.helped && (s.best == null || g.seconds < s.best)) {
      g.record = { before: s.best }; // am Rätsel gemerkt, damit die Meldung das Neuladen übersteht
      s.best = g.seconds;
    }
  }

  function write(v, asNote = noting) {
    const g = state.game, i = selected;
    if (locked() || fixed[i] || v > board.zones[board.zoneOf[i]].length) return;
    change(() => {
      if (asNote) {
        g.values[i] = 0;
        g.notes[i] ^= 1 << v;
      } else if (g.values[i] === v) g.values[i] = 0;
      else {
        g.values[i] = v;
        g.notes[i] = 0;
        for (const p of board.peers[i]) g.notes[p] &= ~(1 << v);
      }
    });
  }

  function erase() {
    const g = state.game;
    if (locked() || fixed[selected] || !(g.values[selected] || g.notes[selected])) return;
    change(() => { g.values[selected] = 0; g.notes[selected] = 0; });
  }

  function travel(from, to) {
    if (locked() || !from.length) return;
    to.push(snapshot());
    Object.assign(state.game, from.pop());
    hint = null; message = null;
    settle();
  }

  const mistakes = () => state.game.values.flatMap((v, i) => v && v !== state.game.puzzle.solution[i] ? [i] : []);

  function check() {
    const bad = mistakes();
    state.game.helped = true;
    wrong = new Set(bad);
    hint = null;
    message = !bad.length ? 'Bis hierher ist alles richtig.'
      : bad.length === 1 ? 'Ein Feld stimmt nicht. Es ist rot markiert.' : `${bad.length} Felder stimmen nicht. Sie sind rot markiert.`;
    save();
    draw();
  }

  // Jeder Druck verrät mehr: 1 der Bereich, 2 das Feld und die Überlegung, 3 die Zahl.
  function giveHint() {
    const g = state.game;
    if (locked()) return;
    if (mistakes().length) return check();
    if (hint) hint.stage = Math.min(3, hint.stage + 1);
    else {
      hint = T.hint(board, g.values);
      if (!hint) return;
      hint.stage = 1;
      hint.area = T.hintArea(board, g.values, hint.cell);
    }
    if (hint.stage > 1) {
      g.helped = true; // der Bereich allein zählt noch nicht als Hilfe
      selected = hint.cell;
    }
    save();
    draw();
  }

  function pause(on) {
    const g = state.game;
    if (!g || g.done || !!g.paused === on) return;
    g.paused = on;
    if (on) hideSolution();
    save();
    draw();
    if (on) $('cover').focus({ preventScroll: true }); else focusCell();
  }

  // ---------- Teilen ----------

  // Nur die Kennung steht im Link, nie ein Eintrag oder die Lösung
  const shareUrl = p => new URL('.', location.href).href + '#' + p.id;

  function shareText(g, withTime) {
    const p = g.puzzle, day = T.dailyDay(p.id);
    const what = (day ? `Tectonic-Tagesrätsel vom ${+day.slice(6)}.${+day.slice(4, 6)}.${day.slice(0, 4)}` : 'Tectonic') + ` (${p.level}, ${sizeName(p)})`;
    return withTime ? `${what} in ${clock(g.seconds)} gelöst, ${g.helped ? 'mit' : 'ohne'} Hilfe. Bist du schneller?` : `${what}: Löst du es?`;
  }

  // Am Handy das Teilen-Menü, sonst Kopieren. Die Rückmeldung steht kurz im Knopf selbst.
  async function share(button, withTime) {
    const g = state.game, url = shareUrl(g.puzzle), text = shareText(g, withTime);
    if (navigator.share && matchMedia('(pointer: coarse)').matches) try {
      await navigator.share({ text, url });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return; // abgebrochen
    }
    try {
      await navigator.clipboard.writeText(withTime ? `${text}\n${url}` : url);
      const label = button.dataset.label ||= button.textContent;
      button.textContent = withTime ? 'Zeit und Link kopiert' : 'Link kopiert';
      clearTimeout(button.timer);
      button.timer = setTimeout(() => { button.textContent = label; }, 2500);
    } catch {
      $('link').querySelector('b').textContent = url;
      $('link').hidden = false;
    }
  }

  const focusCell = () => cells()[selected]?.focus({ preventScroll: true });
  function select(i) { selected = i; draw(); }

  // ---------- Rätsel laden und erzeugen ----------

  function open(game) {
    state.game = game;
    const p = game.puzzle;
    board = T.makeBoard(p.cols, p.rows, p.zoneOf);
    colors = T.zoneColors(board);
    fixed = p.givens.map(Boolean);
    past = []; future = []; wrong = new Set(); hint = null; message = null;
    selected = Math.max(0, game.values.indexOf(0));
    $('link').hidden = true;
    hideSolution();
    if (!T.dailyDay(p.id)) state.level = p.level;
    if (!T.dailyDay(p.id) && SIZES.some(([c, r]) => c === p.cols && r === p.rows)) state.size = `${p.cols}x${p.rows}`;
    syncRadios();
    buildBoard();
    buildSolution();
    if (location.hash.slice(1) !== p.id) try { history.replaceState(null, '', '#' + p.id); } catch { /* eingebettet */ }
    save();
    draw();
  }

  function hideSolution() {
    $('solution').hidden = true;
    $('reveal').setAttribute('aria-expanded', false);
    $('reveal').textContent = 'Auflösung zeigen';
  }

  function syncRadios() {
    $(`level-${state.level}`).checked = true;
    $(`size-${state.size}`).checked = true;
  }

  const fresh = puzzle => ({
    puzzle, values: [...puzzle.givens], notes: puzzle.givens.map(() => 0), seconds: 0, done: false, helped: false, day: today(),
  });

  // Legt das offene Rätsel weg, ohne dass Angefangenes verloren geht
  function putAway() {
    const old = state.game, { games } = state.daily;
    for (const id of Object.keys(games)) if (!isRecent(id)) delete games[id];
    if (!old) return;
    const started = old.values.some((v, i) => v !== old.puzzle.givens[i] || old.notes[i]);
    if (isRecent(old.puzzle.id)) games[old.puzzle.id] = old; // auch unberührt, damit die Uhr nicht neu beginnt
    else if (started && !old.done) state.previous = old;
  }

  const busy = on => { $('create').disabled = on; $('board').classList.toggle('busy', on); };

  async function create(id) {
    const mine = ++run, { games } = state.daily;
    if (games[id] && isRecent(id)) {
      const game = games[id];
      busy(false);
      putAway();
      delete games[id];
      open(game);
      return;
    }
    busy(true);
    const puzzle = await T.generateAsync(id, () => mine !== run);
    if (!puzzle || mine !== run) return;
    busy(false);
    putAway();
    open(fresh(puzzle));
  }

  // ---------- Bedienung ----------

  const radios = (host, name, options) => options.forEach(([value, label]) => $(host).append(
    el('label', {}, el('input', { type: 'radio', name, value, id: `${name}-${value}` }), el('span', { textContent: label }))));
  radios('levels', 'level', T.LEVELS.map(l => [l, l]));
  radios('sizes', 'size', SIZES.map(([c, r]) => [`${c}x${r}`, `${c}×${r}`]));
  for (const level of T.LEVELS) $('days').append(el('button', { type: 'button', textContent: level, onclick: () => {
    const id = T.dailyId(level, today());
    if (state.game?.puzzle.id !== id) create(id);
  } }));
  for (let v = 1; v <= 5; v++) $('pad').append(el('button', { type: 'button', textContent: v, onclick: () => write(v) }));

  $('new').addEventListener('change', e => { state[e.target.name] = e.target.value; save(); });
  $('new').addEventListener('submit', e => {
    e.preventDefault();
    create(T.makeId(state.level, ...state.size.split('x')));
  });
  $('board').addEventListener('click', e => {
    const cell = e.target.closest('[role=gridcell]');
    if (cell) { select(+cell.dataset.i); focusCell(); }
  });
  const toggleNotes = () => { noting = !noting; message = null; draw(); };
  $('notes').onclick = toggleNotes;
  $('erase').onclick = erase;
  $('undo').onclick = () => travel(past, future);
  $('redo').onclick = () => travel(future, past);
  $('check').onclick = check;
  $('hint').onclick = giveHint;
  $('live').onchange = e => { state.live = e.target.checked; save(); draw(); };
  $('pause').onclick = () => pause(true);
  $('cover').onclick = () => pause(false);
  $('share').onclick = e => { if (state.game) share(e.currentTarget, false); };
  $('restart').onclick = () => {
    const g = state.game;
    if (!g) return;
    if (g.done) { open({ ...fresh(g.puzzle), replay: true }); return; }
    // Kein Nachfragen nötig: «Zurück» holt die Einträge wieder
    change(() => { g.values = [...g.puzzle.givens]; g.notes = g.notes.map(() => 0); });
  };
  $('previous').onclick = () => {
    const game = state.previous;
    run++; // ein noch laufendes Erzeugen verwerfen
    busy(false);
    state.previous = null;
    putAway();
    open(game);
  };
  $('reveal').onclick = () => {
    if (!state.game) return;
    const box = $('solution');
    box.hidden = !box.hidden;
    $('reveal').setAttribute('aria-expanded', !box.hidden);
    $('reveal').textContent = box.hidden ? 'Auflösung zeigen' : 'Auflösung verbergen';
    if (!box.hidden) { state.game.helped = true; save(); }
  };

  document.addEventListener('keydown', e => {
    if (!state.game || e.altKey || e.target.type === 'radio') return;
    const key = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) {
      if (key === 'z') e.shiftKey ? travel(future, past) : travel(past, future);
      else if (key === 'y') travel(future, past);
      else return;
      e.preventDefault();
      return;
    }
    if (key === 'p') { pause(!state.game.paused); e.preventDefault(); return; }
    if (state.game.paused) return;
    const x = selected % board.cols, y = Math.floor(selected / board.cols);
    const to = { arrowleft: [x - 1, y], arrowright: [x + 1, y], arrowup: [x, y - 1], arrowdown: [x, y + 1] }[key];
    if (to) {
      if (to[0] >= 0 && to[0] < board.cols && to[1] >= 0 && to[1] < board.rows) select(to[1] * board.cols + to[0]);
      focusCell();
    } else if (/^[1-5]$/.test(key)) write(+key);
    else if (key === 'backspace' || key === 'delete' || key === '0') erase();
    else if (key === 'n') toggleNotes();
    else if (key === 'h') giveHint();
    else return;
    e.preventDefault();
  });

  setInterval(() => {
    const g = state.game;
    if (g && shownDay !== today()) drawDaily(); // nach Mitternacht
    if (!g || locked() || document.hidden) return;
    g.seconds++;
    drawTime();
    if (g.seconds % 5 === 0) save();
  }, 1000);

  addEventListener('hashchange', () => {
    const id = location.hash.slice(1);
    if (T.parseId(id) && id !== state.game?.puzzle.id) create(id);
  });

  // ---------- Start ----------

  function start(carried) {
    Object.assign(state, carried?.game ? carried : load());
    syncRadios();
    $('live').checked = state.live;
    const id = location.hash.slice(1), linked = T.parseId(id) && id !== state.game?.puzzle.id;
    if (state.game && !linked) open(state.game);
    else create(linked ? id : T.makeId(state.level, ...state.size.split('x')));
  }
  // Offline-Betrieb. Lokal (http) bewusst aus, damit Änderungen sofort sichtbar sind.
  async function offline() {
    const worker = navigator.serviceWorker;
    let active = !!worker.controller; // der erste Wechsel beim allerersten Besuch ist kein Update
    worker.addEventListener('controllerchange', () => {
      if (active) offerUpdate();
      active = true;
    });
    const registration = await worker.register('sw.js');
    // Eine installierte App bleibt oft tagelang offen, darum bei jeder Rückkehr nachsehen
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) registration.update().catch(() => { /* kein Netz */ });
    });
  }

  function offerUpdate() {
    if ($('update').hasChildNodes()) return;
    $('update').append('Neue Version bereit ', el('button', { type: 'button', textContent: 'Neu laden', onclick: () => {
      save();
      location.reload();
    } }));
  }

  if (location.protocol === 'https:') offline().catch(() => { /* läuft auch ohne, z. B. eingebettet */ });

  // ---------- Installieren ----------

  const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const apple = /iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  let installPrompt = null;
  $('install-ios').hidden = installed || !apple;
  addEventListener('beforeinstallprompt', e => {
    e.preventDefault(); // statt der Browser-Leiste der Knopf in der Fusszeile
    installPrompt = e;
    $('install').hidden = false;
  });
  addEventListener('appinstalled', () => { $('install').hidden = true; });
  $('install').onclick = () => {
    $('install').hidden = true; // der Dialog lässt sich nur einmal öffnen
    installPrompt.prompt();
  };
  // Als App: den Browser bitten, Spielstand und Rekorde nicht aufzuräumen
  if (installed) navigator.storage?.persist?.().catch(() => { /* nur eine Bitte */ });

  const hot = window.claude?.hot;
  hot?.snapshot?.(() => state);
  if (hot?.ready) hot.ready(start); else start(hot?.data);
}
