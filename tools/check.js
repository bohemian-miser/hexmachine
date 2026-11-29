/**
 * node tools/check.js: every machine drawn and compared with its circuit's turn word, and a table of sizes.
 *
 * data/circuits.json has each circuit's word and its breakdown at every layer (dump-breakdowns.ts);
 * data/strands.json has the combination's strands (dump-strands.ts).
 */
const { parse, machine, wordOf } = require('../hexmachine.js');
const { compile } = require('./stack.js');
const address = require('./address.js');
const chains = require('./chains.js');
const circuits = require('./data/circuits.json');
const { exits } = require('./data/strands.json');

/** A program run to its end, with no caps. */
function run(text) {
  const prog = parse(text), m = machine(prog, { steps: Infinity, hexagons: Infinity });
  while (!m.run(1e6)) { /* in pieces */ }
  return { prog, m, word: wordOf(m.turns, m.hexagons) };
}

/** The shortest stretch a ring is a whole number of. */
function unit(word) {
  for (let p = 1; ; p++) if (word.length % p === 0 && word === word.slice(p) + word.slice(0, p)) return p;
}

/** The stack machine of each layer of a circuit: { layer, states, rows, steps, ok }, ok when it draws the word from the layer's start. */
function stackMachines(tiles) {
  const c = circuits[tiles];
  return c.layers.map((l, layer) => {
    const { prog, m, word } = run(compile(l.text));
    return { layer, states: prog.states.length, rows: prog.rows.length, steps: m.steps, ok: m.end.kind === 'halt' && word === c.word.slice(l.start) + c.word.slice(0, l.start) };
  });
}

/** The address machine on circuit k of a chain: ok when it halts having drawn the walk; known when that is the word in circuits.json from some letter on. */
function addressMachine(chain, k) {
  const tile = chain.tile(k), { prog, m, word } = run(address.program(exits, tile));
  const c = circuits[chain.tiles[k]];
  return {
    tiles: word.length, states: prog.states.length, rows: prog.rows.length, steps: m.steps, cells: tile.address.length,
    ok: m.end.kind === 'halt' && word === address.walk(exits, tile),
    known: c ? word.length === c.word.length && (c.word + c.word).includes(word) : null,
  };
}

module.exports = { run, unit, stackMachines, addressMachine };

if (require.main === module) {
  console.log('tiles | one state a tile: states rows | stack: layer states rows steps | address: states rows steps');
  for (const chain of chains) chain.tiles.slice(0, 4).forEach((tiles, k) => {
    const c = circuits[tiles], u = c ? unit(c.word) : null;
    const base = u ? `${u} ${u + 1}` : '- -';
    const best = c ? stackMachines(tiles).reduce((a, b) => (b.rows < a.rows ? b : a)) : null;
    const a = addressMachine(chain, k);
    console.log(`${tiles} | ${base} | ${best ? `${best.layer} ${best.states} ${best.rows} ${best.steps} ${best.ok ? 'ok' : 'WRONG'}` : '-'} | ${a.states} ${a.rows} ${a.steps} ${a.ok ? 'ok' : 'WRONG'}${a.known === null ? ' (no word to compare)' : a.known ? '' : ' NOT THE KNOWN WORD'}`);
  });
}
