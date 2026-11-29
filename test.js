// node test.js
const assert = require('node:assert');
const { parse, machine, walk, wordOf, stateName } = require('./hexmachine.js');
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
assert.deepEqual(Object.keys(EXAMPLES), ['A ring', 'Spectre 57 with a lap counter', 'Terdragon from a ternary counter', 'A word forwards, then backwards']);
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
console.log('ok');
