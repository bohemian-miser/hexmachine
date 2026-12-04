/**
 * node tools/check.js: every machine drawn and compared with its circuit's turn word, and tables of sizes.
 *
 * data/circuits.json has some circuits' words and their breakdowns at every layer (dump-breakdowns.ts);
 * data/chains.json has tiles on the circuits and chains of some combinations (find.js); data/index.json
 * has the circuits the Spectre project lists for those combinations (dump-index.js).
 */
const { parse, machine, wordOf } = require('../hexmachine.js');
const { compile } = require('./stack.js');
const address = require('./address.js');
const { sameRing, deeper } = require('./find.js');
const { load } = require('./tables.js');
const circuits = require('./data/circuits.json');
const found = require('./data/chains.json');
const index = require('./data/index.json');

/** A program run to its end, with no caps. */
function run(text) {
  const prog = parse(text, load), m = machine(prog, { steps: Infinity, hexagons: Infinity });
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

/**
 * The address machine of a combination on a tile: ok when it halts having drawn the walk; `listed` is the
 * circuit of the index with that word, drawn any way round. With `any`, the table for every combination.
 */
function addressMachine(combo, tile, any) {
  const exits = address.exitsOf(combo);
  const { prog, m, word } = run(any ? address.program(null, tile, '', { combo }) : address.program(exits, tile));
  return {
    tiles: word.length, states: prog.states.length, rows: prog.rows.length, steps: m.steps, word,
    ok: m.end.kind === 'halt' && word === address.walk(exits, tile),
    listed: (index[combo] || []).find((l) => (l.word ? sameRing(l.word, word) : l.tiles === word.length)) || null,
  };
}

/**
 * A combination's circuits and chains in data/chains.json, each drawn by the machine if it has at most `cap`
 * tiles: { states, rows, circuits, chains, wrong }. A circuit is { tiles, repeat, listed }; a chain is the
 * lengths drawn. `wrong` lists what did not halt on the walk or is not the length in the data.
 */
function combination(combo, cap, any) {
  const out = { circuits: [], chains: [], wrong: [] };
  const draw = (tile, tiles) => {
    const r = addressMachine(combo, tile, any);
    Object.assign(out, { states: r.states, rows: r.rows });
    if (!r.ok || r.tiles !== tiles) out.wrong.push(`${tiles} at ${tile.entry} ${tile.address.join(' ')}`);
    return r;
  };
  for (const c of found[combo].circuits) if (c.tiles <= cap) out.circuits.push({ tiles: c.tiles, repeat: c.repeat, listed: !!draw(c, c.tiles).listed });
  for (const ch of found[combo].chains) out.chains.push(ch.tiles.filter((n) => n <= cap).map((n, k) => draw(deeper(ch, ch.cell, k), n).tiles));
  return out;
}

module.exports = { run, unit, stackMachines, addressMachine, combination };

if (require.main === module) {
  console.log('tiles | one state a tile: states rows | stack: layer states rows steps');
  for (const tiles of Object.keys(circuits)) {
    const u = unit(circuits[tiles].word), best = stackMachines(tiles).reduce((a, b) => (b.rows < a.rows ? b : a));
    console.log(`${tiles} | ${u} ${u + 1} | ${best.layer} ${best.states} ${best.rows} ${best.steps} ${best.ok ? 'ok' : 'WRONG'}`);
  }
  const cap = Number(process.argv[2] || 25000);
  console.log(`\naddress machines, strands of up to ${cap} tiles (* a circuit the index does not list)`);
  console.log('combination | states rows | circuits | chains');
  for (const any of [false, true]) {
    if (any) console.log('\nthe table for every combination');
    for (const combo of Object.keys(found).sort()) {
      const c = combination(combo, cap, any);
      console.log(`${combo} | ${c.states} ${c.rows} | ${c.circuits.map((x) => `${x.tiles}${x.repeat > 1 ? `x${x.repeat}` : ''}${x.listed ? '' : '*'}`).join(' ')} | ${c.chains.map((x) => x.join(' -> ')).join(', ')}${c.wrong.length ? ` | WRONG: ${c.wrong.join('; ')}` : ''}`);
    }
  }
}
