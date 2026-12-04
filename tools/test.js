// node tools/test.js (also run by ../test.js)
const assert = require('node:assert');
const { read, wordOf, drawn } = require('./grammar.js');
const { compile } = require('./stack.js');
const address = require('./address.js');
const find = require('./find.js');
const tables = require('./tables.js');
const { run, stackMachines, addressMachine, combination } = require('./check.js');
const circuits = require('./data/circuits.json');
const found = require('./data/chains.json');
const EXAMPLES = require('../examples.js');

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
  const text = EXAMPLES['Spectre 57 from a call stack'];
  assert.equal(text.replace(/^#.*\n/gm, ''), compile(circuits[57].layers[2].text));
}
// a combination is a digit for each type's pairing
{
  const exits = address.exitsOf('140000001');
  assert.deepEqual(exits.Delta, { 0: 5, 1: 4, 4: 1, 5: 0 });
  assert.deepEqual(exits.Theta, { 0: 5, 1: 4, 2: 3, 3: 2, 4: 1, 5: 0 });
  assert.deepEqual(exits.Psi, { 4: 5, 5: 4 });
  assert.throws(() => address.exitsOf('14000001'), /a combination is 9 digits/);
  assert.throws(() => address.exitsOf('150000001'), /Theta has 5 pairings/);
  assert.throws(() => address.exitsOf('140010001'), /Pi has 1 pairings/);
}
// rings: the same started anywhere and drawn any of four ways
assert.ok(find.sameRing('LLSR', 'SRLL')); assert.ok(find.sameRing('LLSR', 'LSRR')); assert.ok(!find.sameRing('LLSR', 'LSLR'));
assert.equal(find.repeat('LSRLSRLSR'), 3); assert.equal(find.repeat('LSRLSRLS'), 1);
// the finder: the closed strands four levels down from a Gamma, for 140000001 the 60 and the 303
{
  const exits = address.exitsOf('140000001'), lengths = [...new Set(find.closedIn(exits, 'Gamma', 4).map((c) => c.word.length))];
  assert.deepEqual(lengths.sort((a, b) => a - b), [60, 303]);
  const sixty = find.closedIn(exits, 'Gamma', 4).find((c) => c.word.length === 60);
  assert.equal(find.tilesOn(exits, sixty.tile).length, 60);
  assert.equal(address.walk(exits, sixty.tile), sixty.word);
}

// The address machine, for each combination in data/chains.json, on strands of up to 3,500 tiles: it halts
// having drawn the walk; each circuit is one the Spectre index lists, by its word, but for two the index
// leaves out; each cell put on the front of a chain's address draws the chain's next length.
const UNLISTED = { '000001101': [6], 141000001: [57] };
const table = (combo) => address.rows(address.exitsOf(combo));
for (const combo of Object.keys(found)) {
  const c = combination(combo, 3500);
  assert.deepEqual(c.wrong, [], combo);
  assert.deepEqual([c.states, c.rows], [97, 1125]);
  assert.deepEqual(c.circuits.filter((x) => !x.listed).map((x) => x.tiles), UNLISTED[combo] || [], `${combo}: circuits the index lists`);
  c.chains.forEach((lengths, i) => assert.deepEqual(lengths, found[combo].chains[i].tiles.filter((n) => n <= 3500)));
  // the tables differ only in the rows that draw a tile
  const rest = (rows) => rows.filter((row) => !row.startsWith('in'));
  assert.deepEqual(rest(table(combo)), rest(table('140000001')));
  assert.equal(table(combo).filter((row) => row.startsWith('in')).length, 248);
}
assert.notDeepEqual(table('141000001'), table('140000001'));
{
  const chain = (combo, n) => found[combo].chains.find((ch) => ch.tiles[0] === n).tiles;
  assert.deepEqual(chain('140000001', 57), [57, 447, 3090, 21705, 153327]);
  assert.deepEqual(chain('140000001', 60), [60, 303, 2079, 14679, 103851]);
  assert.deepEqual(chain('141000001', 57).slice(0, 4), [57, 297, 2013, 14271]);
  assert.deepEqual(chain('120000001', 69), [69, 516, 5181]);
}
// one table for every combination, the pairings on the tape: the same drawings
{
  assert.equal(address.tape({ entry: 5, address: ['Psi.0'] }, '140000001'), 'tape Delta:1 Theta:4 Lambda:0 Xi:0 Pi:0 Sigma:0 Phi:0 Psi:0 Gamma:1 =>5 [>5] $ Psi.0 =0');
  for (const combo of Object.keys(found)) {
    const c = combination(combo, 600, true);
    assert.deepEqual(c.wrong, [], `${combo} from the table for every combination`);
    assert.deepEqual([c.states, c.rows], [137, 1673]);
    for (const tile of found[combo].circuits.filter((x) => x.tiles <= 600)) assert.equal(addressMachine(combo, tile, true).word, addressMachine(combo, tile).word);
  }
}
// a strand that leaves the address halts there
{
  const off = run(address.program(address.exitsOf('140000001'), { entry: 5, address: ['Psi.5', 'Psi.5'] }));
  assert.equal(off.m.end.kind, 'halt'); assert.ok(off.word.length < 57);
}
// the files in ../tables are what tables.js writes, and a program that names one is the program with the rows in it
{
  const fs = require('node:fs'), path = require('node:path');
  assert.deepEqual(fs.readdirSync(path.join(__dirname, '..', 'tables')).sort(), tables.names.map((n) => `${n}.js`).sort());
  for (const name of tables.names) {
    assert.equal(fs.readFileSync(path.join(__dirname, '..', 'tables', `${name}.js`), 'utf8'), tables.file(name), `tables/${name}.js`);
    assert.equal(tables.load(name), `\n${tables.rows(name)}\n`);
  }
  assert.equal(tables.load('nothing'), undefined);
  const tile = found['140000001'].chains[0], exits = address.exitsOf('140000001');
  const named = run(address.program(exits, tile, '', { table: '023468-140000001' })), whole = run(address.program(exits, tile));
  assert.equal(named.word, whole.word); assert.equal(named.m.steps, whole.m.steps); assert.equal(named.prog.rows.length, 1125);
}
// the examples in ../examples.js are the generator's
{
  const body = (text) => text.replace(/^#.*\n/gm, '');
  const threefold = found['140000001'].chains[0], odd = found['120000001'].circuits.find((c) => c.tiles === 516);
  assert.equal(body(EXAMPLES["Spectre 57 from a tile's address"]), address.program(null, threefold, '', { table: '023468-140000001' }));
  assert.equal(body(EXAMPLES['Spectre 447: one more cell of address']), address.program(null, find.deeper(threefold, threefold.cell, 1), '', { table: '023468-140000001' }));
  assert.equal(body(EXAMPLES['Spectre 516: the combination on the tape']), address.program(null, odd, '', { combo: '120000001', table: '023468' }));
}
console.log('tools ok');
