/**
 * The table format, the machine and the turtle. No DOM here, so this file also runs in Node.
 *
 * A machine has states, one tape of symbols that goes on for ever both ways, and a head on the tape.
 * A row of its table reads "state symbol -> write move draw next": in that state, with that symbol
 * under the head, write a symbol, move the head, perhaps make the turtle take one step, and change state.
 *
 * The turtle is hexturtle's. It enters a hexagon with a heading, turns, and leaves into the next.
 * Headings are 0..5, sixths of a turn anticlockwise. A turn is the change of heading:
 * L +2, l +1, S 0, r -1, R -2.
 */
(function (root) {
  const TURN = { L: 2, l: 1, S: 0, r: -1, R: -2 };
  const LETTER = { 2: 'L', 1: 'l', 0: 'S', '-1': 'r', '-2': 'R' };
  const MOVE = { '<': -1, '-': 0, '>': 1 };
  const NONE = 9;   // a row that draws nothing
  const CAPS = { steps: 5000000, hexagons: 3000000 };
  const TABLE = /^[A-Za-z0-9_-]+$/;   // a name "use" can load

  /**
   * The machine a program describes:
   *   states   names of the states that have rows; `halt` is one past the last
   *   symbols  names of the symbols; `blank` is 0
   *   rows     { state, read, write, next: names as typed; s, x, w, q: their numbers (x and w are -1 for *);
   *              move: -1 0 1; draw: a turn or NONE; line; from, to: where the row is in the text }
   *   table    table[state * symbols.length + symbol] is the row that fires, or -1
   *   tape     the symbols the tape starts with; `head` is which of them the head starts on
   * A line "use name" stands for the rows of the table `load(name)` returns, a text of rows and comments.
   * Throws with a line number on a mistake.
   */
  function parse(text, load) {
    const rows = [], set = {};
    const row = (words, line, from, to) => {
      const [state, read, arrow, write, move, draw, next] = words;
      if (words.length !== 7 || arrow !== '->') throw new Error(`line ${line}: a row is "state symbol -> write move draw next"`);
      if (state === '*' || next === '*') throw new Error(`line ${line}: * is not a state`);
      if (state === 'halt') throw new Error(`line ${line}: halt has no rows`);
      if (!(move in MOVE)) throw new Error(`line ${line}: the move is < > or -, not "${move}"`);
      if (draw !== '.' && !(draw in TURN)) throw new Error(`line ${line}: the drawing is one of L l S r R or . for none, not "${draw}"`);
      rows.push({ state, read, write, next, move: MOVE[move], draw: draw === '.' ? NONE : TURN[draw], line, from, to });
    };
    const wordsOf = (raw) => raw.replace(/#.*/, '').trim().split(/\s+/).filter(Boolean);
    let at = 0;
    text.split('\n').forEach((raw, n) => {
      const line = n + 1, code = raw.replace(/#.*/, ''), words = wordsOf(raw);
      const from = at + code.search(/\S/), to = at + code.trimEnd().length;
      at += raw.length + 1;
      if (!words.length) return;
      if (!words.includes('->') && words[0] === 'use') {
        if (words.length !== 2 || !TABLE.test(words[1])) throw new Error(`line ${line}: "use" takes the name of a table, of letters, digits, - and _`);
        const table = load && load(words[1]);
        if (typeof table !== 'string') throw new Error(`line ${line}: no table called "${words[1]}"`);
        // the table's rows count as this line's
        table.split('\n').forEach((inner, k) => {
          const w = wordsOf(inner);
          try { if (w.length) row(w, line, from, to); } catch (err) { throw new Error(err.message.replace(/^line \d+/, `line ${line}: table "${words[1]}", line ${k + 1}`)); }
        });
        return;
      }
      if (!words.includes('->') && ['start', 'tape', 'blank'].includes(words[0])) {
        if (set[words[0]]) throw new Error(`lines ${set[words[0]].line} and ${line}: two "${words[0]}" lines`);
        set[words[0]] = { words: words.slice(1), line };
        return;
      }
      row(words, line, from, to);
    });
    if (!rows.length) throw new Error('no rows');

    const one = (name, fallback) => {
      const d = set[name];
      if (!d) return fallback;
      if (d.words.length !== 1) throw new Error(`line ${d.line}: "${name}" takes one word`);
      return d.words[0];
    };
    const blank = one('blank', '_');
    if (blank === '*') throw new Error(`line ${set.blank.line}: * is not a symbol`);
    const symbols = new Map([[blank, 0]]), states = new Map();
    const sym = (name) => { if (!symbols.has(name)) symbols.set(name, symbols.size); return symbols.get(name); };

    let head = -1;
    const tape = (set.tape ? set.tape.words : []).map((word, i) => {
      const line = set.tape.line, marked = /^\[.+\]$/.test(word);
      if (marked && head >= 0) throw new Error(`line ${line}: two cells are marked [ ]`);
      if (marked) { head = i; word = word.slice(1, -1); }
      if (word === '*') throw new Error(`line ${line}: * is not a symbol`);
      return sym(word);
    });
    if (head < 0) head = 0;

    for (const r of rows) if (!states.has(r.state)) states.set(r.state, states.size);
    const halt = states.size, seen = new Map();
    for (const r of rows) {
      const key = r.state + ' ' + r.read;
      if (seen.has(key)) throw new Error(`lines ${seen.get(key)} and ${r.line}: two rows for ${r.state} reading ${r.read}`);
      seen.set(key, r.line);
      if (r.next !== 'halt' && !states.has(r.next)) throw new Error(`line ${r.line}: state "${r.next}" has no rows`);
      r.s = states.get(r.state);
      r.q = r.next === 'halt' ? halt : states.get(r.next);
      r.x = r.read === '*' ? -1 : sym(r.read);
      r.w = r.write === '*' ? -1 : sym(r.write);
    }
    const start = one('start', rows[0].state);
    if (!states.has(start)) throw new Error(`line ${set.start.line}: state "${start}" has no rows`);

    // a row for one symbol first; the state's * row fills what is left
    const ns = symbols.size, table = new Int32Array(halt * ns).fill(-1);
    rows.forEach((r, i) => { if (r.x >= 0) table[r.s * ns + r.x] = i; });
    rows.forEach((r, i) => { if (r.x < 0) for (let x = 0; x < ns; x++) if (table[r.s * ns + x] < 0) table[r.s * ns + x] = i; });

    return { states: [...states.keys()], symbols: [...symbols.keys()], rows, table, start: states.get(start), halt, tape, head };
  }

  /** The names of the tables a program's "use" lines load. */
  function uses(text) {
    const out = [];
    for (const raw of text.split('\n')) {
      const words = raw.replace(/#.*/, '').trim().split(/\s+/);
      if (words.length === 2 && words[0] === 'use' && TABLE.test(words[1]) && !out.includes(words[1])) out.push(words[1]);
    }
    return out;
  }

  const stateName = (prog, s) => (s === prog.halt ? 'halt' : prog.states[s]);

  /** A longer copy of a typed array. */
  function longer(a, length) {
    const b = new a.constructor(length);
    b.set(a);
    return b;
  }

  /**
   * A machine at step 0. run(budget) takes up to `budget` more steps and returns true once the machine
   * has stopped; then `end` says how: { kind: 'halt' }, { kind: 'stuck', state, symbol } when no row
   * matches, or { kind: 'cap', what: 'steps' | 'hexagons' }.
   *
   * What is kept:
   *   steps, rows[i]   how many steps were taken, and the row that fired at step i
   *   hexagons, turns[j], by[j]   how many turns were drawn, turn j, and the state that drew it
   *   lo, hi           the cells from lo to hi are the starting tape and every cell the head has been on
   *                    (cell 0 is where the head starts)
   * read(cell) is the tape as it is now. at(t) is the machine as it was after t steps.
   */
  function machine(prog, caps) {
    const { steps: maxSteps, hexagons: maxHexagons } = { ...CAPS, ...caps };
    const ns = prog.symbols.length, table = prog.table, HALT = prog.halt;
    const W = prog.rows.map((r) => r.w), M = prog.rows.map((r) => r.move), D = prog.rows.map((r) => r.draw);
    const Q = prog.rows.map((r) => r.q);

    // cell c of the tape is tp[c + org]
    const freshTape = (lo, hi) => {
      const t = new Uint16Array(hi - lo + 1);
      prog.tape.forEach((x, i) => { t[i - prog.head - lo] = x; });
      return t;
    };
    const first = -prog.head, last = Math.max(0, prog.tape.length - 1 - prog.head);
    let tp = freshTape(first - 32, last + 32), org = 32 - first;
    let state = prog.start, head = 0;
    let rows = new Int32Array(1024), olds = new Uint16Array(1024), turns = new Int8Array(1024), by = new Uint16Array(1024);
    let steps = 0, hexagons = 0, lo = first, hi = last;
    let cur = null;   // the machine after cur.t steps, for at()

    const m = { prog, end: null, steps: 0, hexagons: 0, lo, hi, rows, turns, by, run, at, read: (c) => (c + org >= 0 && c + org < tp.length ? tp[c + org] : 0) };

    function run(budget) {
      cur = null;
      while (!m.end && budget-- > 0) {
        if (state === HALT) { m.end = { kind: 'halt' }; break; }
        const x = tp[head + org], ri = table[state * ns + x];
        if (ri < 0) { m.end = { kind: 'stuck', state: prog.states[state], symbol: prog.symbols[x] }; break; }
        if (steps === maxSteps) { m.end = { kind: 'cap', what: 'steps' }; break; }
        if (D[ri] !== NONE) {
          if (hexagons === maxHexagons) { m.end = { kind: 'cap', what: 'hexagons' }; break; }
          if (hexagons === turns.length) { turns = longer(turns, hexagons * 2); by = longer(by, hexagons * 2); }
          turns[hexagons] = D[ri]; by[hexagons++] = state;
        }
        if (steps === rows.length) { rows = longer(rows, steps * 2); olds = longer(olds, steps * 2); }
        rows[steps] = ri; olds[steps++] = x;
        if (W[ri] >= 0) tp[head + org] = W[ri];
        head += M[ri];
        state = Q[ri];
        if (head < lo) lo = head; else if (head > hi) hi = head;
        if (head + org < 0 || head + org >= tp.length) {
          // twice the tape, the old one in the middle of it
          const b = new Uint16Array(tp.length * 2), shift = tp.length >> 1;
          b.set(tp, shift);
          tp = b; org += shift;
        }
      }
      Object.assign(m, { steps, hexagons, lo, hi, rows, turns, by });
      return !!m.end;
    }

    /**
     * The machine after t steps: { t, state, head, drawn, row, read(cell) }. `drawn` is how many turns had
     * been drawn and `row` the row that fired last, -1 at step 0. Every step also recorded the symbol it
     * wrote over, so this walks forwards or backwards from wherever it was last asked for.
     */
    function at(t) {
      if (!cur) {
        const c = { t: 0, state: prog.start, head: 0, drawn: 0, row: -1, tp: freshTape(lo, hi), org: -lo };
        c.read = (cell) => (cell >= lo && cell <= hi ? c.tp[cell + c.org] : 0);
        cur = c;
      }
      const c = cur;
      t = Math.max(0, Math.min(steps, t));
      for (; c.t < t; c.t++) {
        const ri = rows[c.t];
        if (W[ri] >= 0) c.tp[c.head + c.org] = W[ri];
        c.head += M[ri];
        if (D[ri] !== NONE) c.drawn++;
      }
      for (; c.t > t; c.t--) {
        const ri = rows[c.t - 1];
        c.head -= M[ri];
        c.tp[c.head + c.org] = olds[c.t - 1];
        if (D[ri] !== NONE) c.drawn--;
      }
      c.row = t > 0 ? rows[t - 1] : -1;
      c.state = t > 0 ? Q[c.row] : prog.start;
      return c;
    }

    return m;
  }

  /** Axial steps for headings 0..5. */
  const DQ = [1, 0, -1, -1, 0, 1], DR = [0, 1, 1, 0, -1, -1];

  /** The hexagons visited by the first n turns: cell i is where turn i is made; one more cell at the end. Heading 0 at the start. */
  function walk(turns, n = turns.length) {
    const q = new Int32Array(n + 1), r = new Int32Array(n + 1), h = new Int8Array(n + 1);
    let d = 0;
    for (let i = 0; i < n; i++) {
      h[i] = d;
      d = (((d + turns[i]) % 6) + 6) % 6;
      q[i + 1] = q[i] + DQ[d];
      r[i + 1] = r[i] + DR[d];
    }
    h[n] = d;
    return { q, r, h, closed: n > 0 && q[n] === 0 && r[n] === 0 && d === 0 };
  }

  /** How many different hexagons a walk of n turns draws in. */
  function distinct(path, n) {
    const { q, r } = path;
    let q0 = 0, q1 = 0, r0 = 0, r1 = 0;
    for (let i = 0; i < n; i++) {
      if (q[i] < q0) q0 = q[i]; else if (q[i] > q1) q1 = q[i];
      if (r[i] < r0) r0 = r[i]; else if (r[i] > r1) r1 = r[i];
    }
    const w = q1 - q0 + 1, h = r1 - r0 + 1;
    let count = 0;
    if (w * h <= 1 << 26) {
      const seen = new Uint8Array(w * h);
      for (let i = 0; i < n; i++) {
        const k = (r[i] - r0) * w + q[i] - q0;
        if (!seen[k]) { seen[k] = 1; count++; }
      }
    } else {
      const keys = new Float64Array(n);
      for (let i = 0; i < n; i++) keys[i] = (r[i] - r0) * w + q[i] - q0;
      keys.sort();
      for (let i = 0; i < n; i++) if (!i || keys[i] !== keys[i - 1]) count++;
    }
    return count;
  }

  /** The first n turns as letters. */
  function wordOf(turns, n = turns.length) {
    let s = '';
    for (let i = 0; i < n; i++) s += LETTER[turns[i]];
    return s;
  }

  const api = { TURN, NONE, CAPS, parse, uses, machine, stateName, walk, distinct, wordOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.hexmachine = api;
})(typeof self !== 'undefined' ? self : this);
