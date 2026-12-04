// node test.js
const assert = require('node:assert');
const { parse, machine, walk, wordOf, stateName } = require('./hexmachine.js');
const { plain, pack, unpack } = require('./link.js');
const EXAMPLES = require('./examples.js');
const run = (text, caps) => {
  const m = machine(parse(text), caps);
  while (!m.run(1000)) { /* in pieces, as the page runs it */ }
  return Object.assign(m, { word: wordOf(m.turns, m.hexagons), path: walk(m.turns, m.hexagons) });
};
const tape = (m, c = m) => { const out = []; for (let i = m.lo; i <= m.hi; i++) out.push(m.prog.symbols[c.read(i)]); return out.join(' '); };

// the parser
{
  const p = parse('# a comment\nstart B\ntape $ [x] y\nblank .\n\nA x -> y > L B   # a row\nB * -> * - . halt\nB y -> x < r A\n');
  assert.deepEqual(p.states, ['A', 'B']);
  assert.equal(p.symbols[0], '.');
  assert.equal(stateName(p, p.start), 'B');
  assert.deepEqual(p.tape.map((x) => p.symbols[x]), ['$', 'x', 'y']);
  assert.equal(p.head, 1);
  assert.deepEqual(p.rows.map((r) => r.line), [6, 7, 8]);
  // a row for one symbol wins over the * row, wherever it is written
  const fires = (state, symbol) => p.table[p.states.indexOf(state) * p.symbols.length + p.symbols.indexOf(symbol)];
  assert.equal(fires('B', 'y'), 2);
  assert.equal(fires('B', 'x'), 1);
  assert.equal(fires('B', '.'), 1);
  assert.equal(fires('A', 'y'), -1);
  // where a row is in the text
  const text = '  A x -> y > L A   # c';
  const r = parse(text).rows[0];
  assert.equal(text.slice(r.from, r.to), 'A x -> y > L A');
}
// defaults: the first row's state, the first cell, _
{
  const p = parse('tape a b\nQ a -> a > . Q');
  assert.equal(stateName(p, p.start), 'Q'); assert.equal(p.head, 0); assert.equal(p.symbols[0], '_');
}
assert.throws(() => parse('A 0 -> 1 > L A\n\nA 1 -> 1 > L A\nA 0 -> 0 - . halt'), /^Error: lines 1 and 4: two rows for A reading 0$/);
assert.throws(() => parse('A * -> 1 > L A\nA * -> 0 - . halt'), /lines 1 and 2/);
assert.throws(() => parse('A 0 -> 1 > L'), /line 1: a row is/);
assert.throws(() => parse('\nA 0 -> 1 ^ L A'), /line 2: the move/);
assert.throws(() => parse('A 0 -> 1 > X A'), /line 1: the drawing/);
assert.throws(() => parse('A 0 -> 1 > L B'), /line 1: state "B" has no rows/);
assert.throws(() => parse('start B\nA 0 -> 1 > L A'), /line 1: state "B" has no rows/);
assert.throws(() => parse('halt 0 -> 1 > L halt'), /line 1: halt has no rows/);
assert.throws(() => parse('tape [a] [b]\nA 0 -> 1 > L A'), /line 1: two cells/);
assert.throws(() => parse('tape a\ntape b\nA 0 -> 1 > L A'), /lines 1 and 2: two "tape" lines/);
assert.throws(() => parse('tape a * b\nA 0 -> 1 > L A'), /line 1: \* is not a symbol/);
assert.throws(() => parse('# nothing'), /no rows/);

// the text is the whole machine: a line that names rows kept elsewhere is not a row
assert.throws(() => parse('tape a\nuse 023468\nA a -> a - . halt'), /^Error: line 2: a row is/);
// a state called use still has rows
assert.equal(parse('use a -> a > L use').states[0], 'use');

// the stepper: write, move, draw, change state; * keeps the symbol
{
  const m = run('tape a [b] c\nA b -> x > L B\nB * -> * < r C\nC x -> y < . D\nD a -> a - S halt');
  assert.deepEqual(m.end, { kind: 'halt' });
  assert.equal(m.steps, 4);
  assert.equal(m.word, 'LrS');
  assert.equal(tape(m), 'a y c');
  assert.deepEqual([...m.by.subarray(0, 3)].map((s) => m.prog.states[s]), ['A', 'B', 'D']);
  assert.deepEqual([...m.rows.subarray(0, 4)], [0, 1, 2, 3]);
}
// no row: which state and symbol
assert.deepEqual(run('tape 1 1 0\nA 1 -> 1 > S A').end, { kind: 'stuck', state: 'A', symbol: '0' });
// the caps
{
  let m = run('A * -> * > S A', { steps: 50 });
  assert.deepEqual(m.end, { kind: 'cap', what: 'steps' }); assert.equal(m.steps, 50);
  m = run('A * -> * > S B\nB * -> * < . A', { hexagons: 7 });
  assert.deepEqual(m.end, { kind: 'cap', what: 'hexagons' }); assert.equal(m.hexagons, 7); assert.equal(m.steps, 14);
  // a machine that halts on its last allowed step has halted
  assert.deepEqual(run('tape 1 1\nA 1 -> _ > S A\nA _ -> _ - . halt', { steps: 3 }).end, { kind: 'halt' });
}
// the tape grows both ways
{
  const m = run('tape 1\nA 1 -> a < . A\nA _ -> b < . A', { steps: 5000 });
  assert.equal(m.lo, -5000); assert.equal(m.hi, 0);
  assert.equal(m.prog.symbols[m.read(0)], 'a'); assert.equal(m.prog.symbols[m.read(-4999)], 'b'); assert.equal(m.read(-5000), 0);
}

// at(t): the machine as it was after t steps, asked for in any order, is the machine run for t steps
{
  const text = EXAMPLES['Terdragon from a ternary counter'];
  const m = run(text);
  for (const t of [0, 1, 2, 700, 699, 3, m.steps, 250, 251, 0, m.steps - 1]) {
    const c = m.at(t), fresh = run(text, { steps: t });
    const span = (x) => { const out = []; for (let i = m.lo; i <= m.hi; i++) out.push(x.read(i)); return out.join(); };
    assert.equal(c.t, t);
    assert.equal(span(c), span(fresh), `tape after ${t} steps`);
    assert.equal(c.drawn, fresh.hexagons);
    assert.equal(c.row, t ? m.rows[t - 1] : -1);
    const next = run(text, { steps: t + 1 });   // the row fired at step t names the state the machine was in
    if (t < m.steps) assert.equal(stateName(m.prog, c.state), next.prog.rows[next.rows[t]].state);
  }
  assert.equal(stateName(m.prog, m.at(m.steps).state), 'halt');
}

// the examples
const SPECTRE = 'LSLRLRRLRLRLSRLRLLR';
assert.deepEqual(Object.keys(EXAMPLES), ['A ring', 'Spectre 57 with a lap counter', 'Spectre 57 from a call stack', "Spectre 57 from a tile's address", 'Spectre 447: one more cell of address', 'Spectre 516: the combination on the tape', 'Terdragon from a ternary counter', 'A word forwards, then backwards']);
{
  // the address machines: the 57 is the Spectre 57, one more cell is the 447, and both close inside the page's caps
  const m = run(EXAMPLES["Spectre 57 from a tile's address"]), deeper = run(EXAMPLES['Spectre 447: one more cell of address']);
  const other = run(EXAMPLES['Spectre 516: the combination on the tape']);
  for (const x of [m, deeper, other]) { assert.deepEqual(x.end, { kind: 'halt' }); assert.ok(x.path.closed); }
  assert.ok((m.word + m.word).includes(SPECTRE.repeat(3)));
  assert.deepEqual([m.hexagons, deeper.hexagons, other.hexagons], [57, 447, 516]);
  const cells = (text) => text.match(/^tape .*$/m)[0].split(' ');
  assert.equal(cells(EXAMPLES['Spectre 447: one more cell of address']).length - cells(EXAMPLES["Spectre 57 from a tile's address"]).length, 2);
}
{
  // six gentle left turns close a ring; one state; the counter is used up
  const m = run(EXAMPLES['A ring']);
  assert.deepEqual(m.end, { kind: 'halt' });
  assert.deepEqual(m.prog.states, ['A']);
  assert.equal(m.word, 'llllll'); assert.ok(m.path.closed);
  assert.equal(tape(m), '_ _ _ _ _ _ _');
}
{
  // the 57: the word three times, closed, 19 states
  const m = run(EXAMPLES['Spectre 57 with a lap counter']);
  assert.deepEqual(m.end, { kind: 'halt' });
  assert.equal(m.prog.states.length, 19);
  assert.equal(m.word, SPECTRE.repeat(3)); assert.ok(m.path.closed);
  assert.equal(m.steps, 58);
  // one more 1 on the tape, one more lap
  assert.equal(run(EXAMPLES['Spectre 57 with a lap counter'].replace('tape 1 1 1', 'tape 1 1 1 1')).word, SPECTRE.repeat(4));
}
{
  // the 57 from a call stack: the same ring from its second letter, in pieces drawn forwards, backwards and mirrored
  const text = EXAMPLES['Spectre 57 from a call stack'];
  const m = run(text);
  const third = SPECTRE.slice(1) + SPECTRE[0];
  assert.deepEqual(m.end, { kind: 'halt' });
  assert.equal(m.word, third.repeat(3)); assert.ok(m.path.closed);
  assert.equal(m.prog.states.length, 8); assert.equal(m.prog.rows.length, 26);
  // the stack is never more than three pieces deep and starts on the last lap; the tape ends clear
  assert.equal(m.hi, 2); assert.equal(m.lo, -3);
  assert.equal(tape(m).replace(/[_ ]/g, ''), '');
  assert.equal(run(text.replace('tape 1 1 [1]', 'tape 1 1 1 [1]')).word, third.repeat(4));
}
{
  // the terdragon: turn n is L when the lowest digit of n in base 3 that is not 0 is a 1, R when it is a 2
  const turn = (n) => { while (n % 3 === 0) n /= 3; return n % 3 === 1 ? 'L' : 'R'; };
  const rule = (count) => Array.from({ length: count }, (_, i) => turn(i + 1)).join('');
  const text = EXAMPLES['Terdragon from a ternary counter'];
  const m = run(text);
  assert.deepEqual(m.end, { kind: 'halt' });
  assert.deepEqual(m.prog.states, ['add', 'back']);
  assert.equal(m.word, rule(3 ** 6 - 1));
  assert.equal(tape(m), '_ 0 0 0 0 0 0 end');
  // more digits, more of the same path
  const longer = run(text.replace('tape 0 0 0 0 0 0 end', 'tape 0 0 0 0 0 0 0 0 0 end'));
  assert.equal(longer.word, rule(3 ** 9 - 1));
  // a terdragon never draws the same step twice
  const steps = new Set();
  for (let i = 0; i < m.hexagons; i++) {
    const a = `${m.path.q[i]},${m.path.r[i]}`, b = `${m.path.q[i + 1]},${m.path.r[i + 1]}`;
    const key = a < b ? a + ' ' + b : b + ' ' + a;
    assert.ok(!steps.has(key)); steps.add(key);
  }
}
{
  // forwards, then backwards: the turns in reverse order with left and right swapped
  const m = run(EXAMPLES['A word forwards, then backwards']);
  const swap = { L: 'R', l: 'r', S: 'S', r: 'l', R: 'L' };
  assert.deepEqual(m.end, { kind: 'halt' });
  assert.equal(m.word, SPECTRE + [...SPECTRE].reverse().map((c) => swap[c]).join(''));
  assert.equal(tape(m).replace(/[_ ]/g, ''), SPECTRE);
}

// view.js: the camera, the hexagons in sight, and hexagons as pixels
{
  const view = require('./view.js');
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
  const screen = (cam, x, y) => [x * cam.k + cam.x, y * cam.k + cam.y];
  const S3 = Math.sqrt(3);

  // the hexagon under a point: its own centre, and points most of the way to each corner
  for (const [q, r] of [[0, 0], [3, -2], [-5, 7], [1000000, -999999]]) {
    const x = view.hexX(q, r), y = view.hexY(q, r);
    assert.deepEqual(view.hexAt(x, y), { q, r });
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 6 + i * Math.PI / 3;
      assert.deepEqual(view.hexAt(x + 0.9 / S3 * Math.cos(a), y + 0.9 / S3 * Math.sin(a)), { q, r });
    }
  }

  // fitting: the box is centred, with the margin on the tighter side
  const box = { x0: -10, y0: -3, x1: 30, y1: 5 };
  let cam = view.fit(box, 800, 600);
  near(cam.k, 800 / (40 + 2 * view.PAD));
  assert.deepEqual(screen(cam, 10, 1).map(Math.round), [400, 300]);
  near(screen(cam, -10 - view.PAD, 0)[0], 0);
  near(screen(cam, 30 + view.PAD, 0)[0], 800);
  near(view.fit(box, 100, 600).k, 100 / (40 + 2 * view.PAD));
  // one hexagon fits too
  assert.ok(Number.isFinite(view.fit({ x0: 0, y0: 0, x1: 0, y1: 0 }, 800, 600).k));

  // the limits: out to a quarter of the fitted size, in to three hexagons across the shorter side
  let lim = view.limits(box, 800, 600);
  near(lim.min, cam.k / 4); near(lim.max, 200);
  // a drawing that already fits larger than that can still be shown fitted
  lim = view.limits({ x0: 0, y0: 0, x1: 0, y1: 0 }, 800, 600);
  near(lim.max, 600 / (2 * view.PAD));
  assert.equal(view.clamp(1e9, lim), lim.max); assert.equal(view.clamp(0, lim), lim.min);

  // zooming leaves the drawing where it is under the cursor
  const under = [(123 - cam.x) / cam.k, (456 - cam.y) / cam.k];
  const zoomed = view.zoomAbout(cam, 123, 456, cam.k * 3);
  near(zoomed.k, cam.k * 3);
  near(screen(zoomed, ...under)[0], 123); near(screen(zoomed, ...under)[1], 456);

  // the wheel: up zooms in, down undoes it, lines count as 16 pixels, and a fling is capped
  assert.ok(view.wheelFactor(-100, 0, false) > 1);
  near(view.wheelFactor(-100, 0, false) * view.wheelFactor(100, 0, false), 1);
  near(view.wheelFactor(-3, 1, false), view.wheelFactor(-48, 0, false));
  near(view.wheelFactor(-1e6, 0, false), view.wheelFactor(-600, 0, false));
  assert.ok(view.wheelFactor(-10, 0, true) > view.wheelFactor(-10, 0, false));

  // a pinch: fingers twice as far apart double the scale, and the drawing between them follows their middle
  const wide = { min: 0, max: Infinity };
  const a0 = { x: 100, y: 100 }, b0 = { x: 200, y: 100 }, a1 = { x: 150, y: 250 }, b1 = { x: 350, y: 250 };
  const mid = [(150 - cam.x) / cam.k, (100 - cam.y) / cam.k];
  let p = view.pinch(cam, a0, b0, a1, b1, wide);
  near(p.k, cam.k * 2);
  near(screen(p, ...mid)[0], 250); near(screen(p, ...mid)[1], 250);
  // at the limit the scale stops and the pinch still pans
  p = view.pinch(cam, a0, b0, a1, b1, { min: 0, max: cam.k });
  near(p.k, cam.k); near(screen(p, ...mid)[0], 250);

  // a resize keeps the scale and what was in the middle
  const centre = [(400 - cam.x) / cam.k, (300 - cam.y) / cam.k];
  const r2 = view.resized(cam, 800, 600, 500, 900);
  near(r2.k, cam.k); near(screen(r2, ...centre)[0], 250); near(screen(r2, ...centre)[1], 450);

  // following: a point well inside leaves the camera alone; one in the outer sixth or outside is centred
  assert.equal(view.keepInSight(cam, 800, 600, ...centre), cam);
  const far = view.keepInSight(cam, 800, 600, 500, -400);
  near(far.k, cam.k); near(screen(far, 500, -400)[0], 400); near(screen(far, 500, -400)[1], 300);
  const edge = [(790 - cam.x) / cam.k, (300 - cam.y) / cam.k];
  near(screen(view.keepInSight(cam, 800, 600, ...edge), ...edge)[0], 400);

  // the hexagons in sight: the same as testing every one, in the order drawn, for walks of several shapes
  const DQ = [1, 0, -1, -1, 0, 1], DR = [0, 1, 1, 0, -1, -1];
  const walkOf = (n, turn) => {
    const q = new Int32Array(n + 1), r = new Int32Array(n + 1);
    for (let i = 0, d = 0; i < n; i++) { d = (d + turn(i) + 6) % 6; q[i + 1] = q[i] + DQ[d]; r[i + 1] = r[i] + DR[d]; }
    return { q, r };
  };
  const terdragon = (i) => { let n = i + 1; while (n % 3 === 0) n /= 3; return n % 3 === 1 ? 2 : -2; };
  for (const [n, turn] of [[6560, terdragon], [5000, () => 0], [3000, (i) => (i % 2 ? 2 : -2)], [600, () => 1], [1, () => 0], [0, () => 0]]) {
    const { q, r } = walkOf(n, turn), ix = view.index(q, r, n), b = view.bounds(q, r, n) || { x0: 0, y0: 0, x1: 0, y1: 0 };
    const w = b.x1 - b.x0 + 1, h = b.y1 - b.y0 + 1;
    const boxes = [[b.x0 - 1, b.y0 - 1, b.x1 + 1, b.y1 + 1], [b.x0 + w * 0.4, b.y0 + h * 0.4, b.x0 + w * 0.45, b.y0 + h * 0.5], [b.x0 - 5, b.y0 - 5, b.x0 + w * 0.7, b.y0 + h * 0.9],
      [b.x0 + 0.2, b.y0 + 0.2, b.x0 + 0.3, b.y0 + 0.3], [b.x1 + 10, b.y0, b.x1 + 20, b.y1]];
    for (const [x0, y0, x1, y1] of boxes) {
      for (const upTo of [n, Math.floor(n / 3), 0, n + 10]) {
        const count = ix.visible(x0, y0, x1, y1, upTo), got = Array.from(ix.list.subarray(0, count));
        for (let j = 1; j < count; j++) assert.ok(got[j] > got[j - 1], 'in the order drawn');
        const seen = new Set(got);
        for (let i = 0; i < n; i++) {
          const x = view.hexX(q[i], r[i]), y = view.hexY(q[i], r[i]);
          // every hexagon in the box before upTo is listed
          if (i < upTo && x >= x0 && x <= x1 && y >= y0 && y <= y1) assert.ok(seen.has(i), `hexagon ${i} of ${n} is missing`);
          if (i >= upTo) assert.ok(!seen.has(i));
        }
      }
    }
    // the last hexagon drawn at a place
    const last = new Map();
    for (let i = 0; i < n; i++) last.set(q[i] + ',' + r[i], i);
    for (let i = 0; i < n; i += 7) assert.equal(ix.lastAt(q[i], r[i]), last.get(q[i] + ',' + r[i]));
    assert.equal(ix.lastAt(123456, 654321), -1);
    if (!last.has('1,-1')) assert.equal(ix.lastAt(1, -1), -1);
  }
  // a view of a small part of a big drawing lists a small part of it
  {
    const n = 59048, { q, r } = walkOf(n, terdragon), ix = view.index(q, r, n);
    const x = view.hexX(q[30000], r[30000]), y = view.hexY(q[30000], r[30000]);
    const count = ix.visible(x - 3, y - 3, x + 3, y + 3, n);
    assert.ok(count > 0 && count < 600, `${count} listed`);
    assert.ok(Array.from(ix.list.subarray(0, count)).includes(30000));
  }

  // colours as pixels: bytes R G B A in memory order
  const bytes = (v) => Array.from(new Uint8Array(new Uint32Array([v]).buffer));
  assert.deepEqual(bytes(view.pixel('#2f9e6e')), [0x2f, 0x9e, 0x6e, 255]);
  assert.deepEqual(bytes(view.pixel(' #f5f6f4', 0.6)), [0xf5, 0xf6, 0xf4, 153]);
  assert.deepEqual(bytes(view.blend('#000000', '#ffffff', 0.5)), [128, 128, 128, 255]);
  assert.deepEqual(bytes(view.blend('#2f9e6e', '#131816', 1)), [0x2f, 0x9e, 0x6e, 255]);
  assert.deepEqual(bytes(view.blend('#2f9e6e', '#131816', 0)), [0x13, 0x18, 0x16, 255]);

  // hexagons as pixels: neighbours cover the picture with no gap and no overlap, each with about its own area
  for (const k of [3.5, 6, 9.3, 40]) {
    const w = 120, h = 90, data = new Uint32Array(w * h), counts = new Map();
    const ox = 60.3, oy = 44.6, reach = Math.ceil(120 / k) + 2;
    let id = 0;
    for (let q = -2 * reach; q <= 2 * reach; q++) {
      for (let r = -reach; r <= reach; r++) {
        // adding, so a pixel set twice shows
        const before = data.slice(), value = ++id;
        view.fillHexagon(data, w, h, ox + k * view.hexX(q, r), oy + k * view.hexY(q, r), k, value);
        for (let i = 0; i < data.length; i++) if (data[i] !== before[i]) { assert.equal(before[i], 0, 'a pixel in two hexagons'); counts.set(value, (counts.get(value) || 0) + 1); }
      }
    }
    assert.ok(data.every((v) => v !== 0), `a gap at ${k} pixels across`);
    // a hexagon wholly inside the picture: the one at the centre
    const centre = data[Math.floor(oy) * w + Math.floor(ox)], area = k * k * S3 / 2;
    if (k < 40) assert.ok(Math.abs(counts.get(centre) - area) < 0.25 * area + 2, `${counts.get(centre)} pixels for an area of ${area}`);
  }
  // off the picture: nothing is written, and nothing throws
  {
    const data = new Uint32Array(100);
    view.fillHexagon(data, 10, 10, -50, 5, 8, 1); view.fillHexagon(data, 10, 10, 5, 500, 8, 1); view.fillHexagon(data, 10, 10, 9.5, -2, 8, 1);
    assert.ok(data.every((v) => v === 0 || v === 1));
    view.fillHexagon(data, 10, 10, 5, 5, 1000, 2);
    assert.ok(data.every((v) => v === 2));
  }
}


// graph.js: the words of a line, as the parser reads it
{
  const { tokens, assign, graph, layout, labelSize, contrast, STATES, HALT, SYMBOLS, MOVE, LISTED } = require('./graph.js');
  const kinds = (line) => tokens(line).map((t) => `${t.kind}${t.bad ? '!' : ''}:${line.slice(t.from, t.to)}`).join(' ');
  assert.equal(kinds('  add 0 -> 1 < L back   # carry'), 'state:add symbol:0 arrow:-> symbol:1 move:< turn:L state:back comment:# carry');
  assert.equal(kinds('A * -> * - . halt'), 'state:A any:* arrow:-> any:* move:- turn:. halt:halt');
  assert.equal(kinds('tape a [b] c'), 'keyword:tape symbol:a keyword:[ symbol:b keyword:] symbol:c');
  assert.equal(kinds('start A#x'), 'keyword:start state:A comment:#x');
  assert.equal(kinds('blank _ _'), 'keyword:blank symbol:_ extra!:_');
  assert.equal(kinds('tape a * b'), 'keyword:tape symbol:a any!:* symbol:b');
  // a state called start still has rows
  assert.equal(kinds('start a -> a > L start'), 'state:start symbol:a arrow:-> symbol:a move:> turn:L state:start');
  // words that cannot stand where they are
  assert.equal(kinds('halt 0 => 1 ^ X * more'), 'halt!:halt symbol:0 arrow!:=> symbol:1 move!:^ turn!:X state!:* extra!:more');
  assert.equal(kinds('A 0 -> 1'), 'state:A symbol:0 arrow:-> symbol:1');
  assert.deepEqual(tokens(''), []);
  for (const text of Object.values(EXAMPLES)) for (const line of text.split('\n')) assert.ok(tokens(line).every((t) => !t.bad && line.slice(t.from, t.to) === t.text), line);

  // colours: in order of first appearance; a name keeps its colour while it is there; a freed colour is used again
  const one = assign(null, ['a', 'b', 'a', 'c'], 4);
  assert.deepEqual([...one], [['a', 0], ['b', 1], ['c', 2]]);
  const two = assign(one, ['new', 'c', 'a', 'later'], 4);
  assert.deepEqual([two.get('a'), two.get('c'), two.get('new'), two.get('later')], [0, 2, 1, 3]);
  // more names than colours: the colours are shared out evenly
  const many = assign(two, ['a', 'c', 'new', 'later', 'p', 'q', 'r', 's', 't'], 4), count = [0, 0, 0, 0];
  for (const i of many.values()) count[i]++;
  assert.deepEqual(count, [3, 2, 2, 2]); assert.equal(many.get('later'), 3);

  // the palettes: every colour different, and letters that can be read on what is behind them
  const PANEL = { light: '#ffffff', dark: '#1a211e' };
  assert.equal(new Set(STATES.map((c) => c.fill)).size, 36);
  for (const c of STATES) assert.ok(contrast(c.fill, c.ink) >= 4.5, c.fill);
  for (const mode of ['light', 'dark']) {
    assert.equal(new Set(SYMBOLS[mode].map((c) => `${c.ink} ${c.dashed}`)).size, 20);
    for (const c of SYMBOLS[mode]) { assert.ok(contrast(c.ink, PANEL[mode]) >= 4.5, c.ink); assert.ok(contrast(c.line, PANEL[mode]) >= 2.5, c.line); }
    for (const c of Object.values(MOVE[mode])) assert.ok(contrast(c, PANEL[mode]) >= 4, c);
    assert.ok(contrast(HALT[mode].fill, HALT[mode].ink) >= 7);
    // left and right: the tape's and the turtle's the same
    assert.equal(MOVE[mode]['<'], MOVE[mode].L); assert.equal(MOVE[mode]['>'], MOVE[mode].R); assert.notEqual(MOVE[mode].L, MOVE[mode].l);
  }

  // the graph: an edge for each pair of states, with all its rows; a node for halt if a row halts
  const p = parse(EXAMPLES['Terdragon from a ternary counter']), g = graph(p);
  assert.deepEqual(g.nodes.map((n) => n.name), ['add', 'back', 'halt']);
  assert.deepEqual(g.edges.map((e) => `${e.a}>${e.b}:${e.rows}`), ['0>1:0,1', '0>0:2', '0>2:3', '1>1:4', '1>0:5']);
  assert.deepEqual([...g.rowEdge], [0, 0, 1, 2, 3, 4]);
  assert.deepEqual(g.nodes[0].rows, [0, 1, 2, 3]); assert.deepEqual(g.nodes[2].rows, [3]);
  assert.equal(g.start, 0); assert.equal(g.simple, false);
  assert.deepEqual(graph(parse('A 0 -> 0 > . A')).nodes.map((n) => n.name), ['A']);
  const big = parse(EXAMPLES["Spectre 57 from a tile's address"]), bg = graph(big);
  assert.deepEqual([bg.nodes.length, bg.edges.length, bg.simple], [98, 469, true]);
  assert.equal(bg.edges.reduce((n, e) => n + e.rows.length, 0), 1125);
  // a label lists up to LISTED rows, and counts more
  assert.equal(labelSize(p, [0, 1]).count, false);
  assert.equal(labelSize(big, bg.edges.find((e) => e.rows.length > LISTED).rows).count, true);

  // the layout: the same every time, nothing on top of anything else, and what was there stays where it was
  const apart = (l) => l.bodies.every((a, i) => l.bodies.every((b, j) => j <= i || Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.y - b.y) >= (a.h + b.h) / 2));
  for (const name of ['A ring', 'Terdragon from a ternary counter', 'Spectre 57 with a lap counter', 'Spectre 57 from a call stack', "Spectre 57 from a tile's address"]) {
    const q = parse(EXAMPLES[name]), a = layout(graph(q), q), b = layout(graph(q), q);
    while (!a.step(50)) { /* in pieces, as the page runs it */ }
    b.step(1e6);
    assert.deepEqual(a.nodes, b.nodes, name);
    assert.ok(apart(a), `${name}: nothing overlaps`);
    assert.ok(a.bodies.every((body) => Number.isFinite(body.x) && Number.isFinite(body.y)));
    assert.equal(a.labels.every((l) => l === null), graph(q).simple);
  }
  const first = layout(g, p);
  first.step(1e6);
  const same = layout(g, p, first);
  assert.equal(same.step(1), true);
  assert.deepEqual(same.nodes, first.nodes);
  const more = parse(EXAMPLES['Terdragon from a ternary counter'] + 'back 1 -> 1 > S more\nmore _ -> _ - . halt\n'), next = layout(graph(more), more, first);
  next.step(1e6);
  assert.ok(apart(next));
  for (let i = 0; i < 2; i++) assert.ok(Math.hypot(next.nodes[i].x - first.nodes[i].x, next.nodes[i].y - first.nodes[i].y) < 1.5, 'a state that was there has hardly moved');
}

require('./tools/test.js');

// links: the plain form still opens; the short form is deflated, comes back the same, and is used when shorter
(async () => {
  const b64 = (s) => Buffer.from(s, 'utf8').toString('base64url');
  for (const text of ['', 'A 0 -> 1 > L A\n', 'tape é ∎ 🙂\nA é -> ∎ > L A\n', ...Object.values(EXAMPLES)]) {
    assert.equal(plain(text), b64(text));
    assert.equal(await unpack(b64(text)), text);
    const link = await pack(text);
    assert.equal(await unpack(link), text);
    assert.ok(link.length <= b64(text).length);
    assert.match(link, /^~?[A-Za-z0-9_-]*$/);
  }
  assert.equal(await pack('A 0 -> 1 > L A\n'), b64('A 0 -> 1 > L A\n'));
  const long = EXAMPLES['Spectre 57 from a call stack'], short = await pack(long);
  assert.equal(short[0], '~');
  assert.ok(short.length < 0.6 * b64(long).length);
  // a program of a megabyte, more than one call's worth of characters
  const big = 'A 0 -> 1 > L A   # a row\n'.repeat(40000);
  assert.equal(await unpack(await pack(big)), big); assert.equal(await unpack(plain(big)), big);
  // the address machine: its rows are in the link
  const address = require('./tools/address.js'), tile = { entry: 5, address: ['Psi.5', 'Psi.5', 'Phi.0', 'Pi.6', 'Gamma.0'] };
  const whole = address.program(address.exitsOf('140000001'), tile);
  assert.equal(plain(whole).length, 42924);
  assert.ok((await pack(whole)).length < 7500);
  assert.ok((await pack(EXAMPLES["Spectre 57 from a tile's address"])).length < 7600);
  // the examples are those programs but for their comments
  const code = (text) => text.replace(/^#.*\n/gm, '');
  assert.equal(code(EXAMPLES["Spectre 57 from a tile's address"]), code(whole));
  assert.equal(code(EXAMPLES['Spectre 516: the combination on the tape']), code(address.program(null, { entry: 2, address: ['Delta.0', 'Psi.1', 'Xi.0', 'Delta.0', 'Gamma.1'] }, '', { combo: '120000001' })));
  await assert.rejects(unpack('~AAAA'));
  await assert.rejects(unpack('!!'));
  console.log('ok');
})().catch((err) => { console.error(err); process.exit(1); });
