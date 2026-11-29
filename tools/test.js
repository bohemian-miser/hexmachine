// node tools/test.js (also run by ../test.js)
const assert = require('node:assert');
const { read, wordOf, drawn } = require('./grammar.js');
const { compile } = require('./stack.js');
const address = require('./address.js');
const chains = require('./chains.js');
const { run, stackMachines, addressMachine } = require('./check.js');
const circuits = require('./data/circuits.json');
const { exits } = require('./data/strands.json');

// breakdowns: marks, repeats, and a piece inside a piece drawn backwards
{
  const g = read("A = LS B' ~B*2\nB = LLR\nmain = A ~A' S*2");
  assert.equal(wordOf(g, 'A'), 'LS' + 'LRR' + 'RRL' + 'RRL');
  assert.equal(wordOf(g), 'LSLRRRRLRRL' + 'LRRLRRRRLSL' + 'SS');
  assert.equal(drawn('LLS', 1), 'SRR'); assert.equal(drawn('LLS', 2), 'RRS'); assert.equal(drawn('LLS', 3), 'SLL');
  assert.throws(() => read('A = B'), /no piece called B/);
}
// the stack machine draws what the breakdown draws, pieces drawn all four ways
{
  const text = "A = LS B' ~B*2\nB = LLR C\nC = SR\nmain = A ~A' C' ~C' S";
  const m = run(compile(text));
  assert.equal(m.m.end.kind, 'halt');
  assert.equal(m.word, wordOf(read(text)));
  // a main that is one piece n times is n laps; the tape ends clear
  const laps = run(compile('A = L B\nB = SR\nmain = A*4'));
  assert.equal(laps.word, 'LSR'.repeat(4));
  assert.match(compile('A = L B\nB = SR\nmain = A*4'), /^tape 1 1 1 \[1\]$/m);
  for (let c = laps.m.lo; c <= laps.m.hi; c++) assert.equal(laps.m.read(c), 0);
}
// every circuit at every layer of its breakdown, letter for letter
for (const tiles of Object.keys(circuits)) for (const r of stackMachines(tiles)) assert.ok(r.ok, `stack machine of the ${tiles} at layer ${r.layer}`);
{
  const rows = (tiles) => Math.min(...stackMachines(tiles).map((r) => r.rows));
  assert.deepEqual([57, 447, 3090, 303].map(rows), [22, 122, 452, 179]);
}

// the address machine: crossing an edge and crossing back is where it started
for (const P of address.TYPES) for (let s = 0; s < 8; s++) if (address.child(P, s)) for (let e = 0; e < 6; e++) {
  const loc = address.locate(P, s, e);
  if (!('j' in loc)) assert.deepEqual(address.locate(P, loc.s, loc.e), { s, e });
}
assert.equal(address.tape({ entry: 5, address: ['Psi.0', 'Xi.5'] }), 'tape =>5 [>5] $ Psi.0 =0 Xi.5 =5');
assert.deepEqual(address.addressOf('Gamma', '1.0.5'), ['Xi.5', 'Delta.0', 'Gamma.1']);
// the example in ../examples.js is the compiler's
{
  const text = require('../examples.js')['Spectre 57 from a call stack'];
  assert.equal(text.replace(/^#.*\n/gm, ''), compile(circuits[57].layers[2].text));
}
// one table of rows draws both chains; each `Psi.0` under the address is the next circuit
{
  const table = address.rows(exits).join('\n');
  for (const chain of chains) for (let k = 0; k < 4; k++) {
    const r = addressMachine(chain, k);
    assert.equal(r.tiles, chain.tiles[k]);
    assert.ok(r.ok, `${chain.name} ${k} halts on the walk`);
    assert.notEqual(r.known, false, `${chain.name} ${k} is the known word`);
    assert.ok(address.program(exits, chain.tile(k)).endsWith(table + '\n'));
  }
  assert.equal(addressMachine(chains[0], 0).rows, 1125);
  // a strand that leaves the address halts there
  const off = run(address.program(exits, { entry: 5, address: ['Psi.5', 'Psi.5'] }));
  assert.equal(off.m.end.kind, 'halt'); assert.ok(off.word.length < 57);
}
console.log('tools ok');
