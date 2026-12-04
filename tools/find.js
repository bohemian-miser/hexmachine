/**
 * The closed strands of a combination, found by walking: every tile `depth` levels down from one hexagon of
 * each type, by every edge a strand comes into it by.
 *
 *   node tools/find.js <combination> [depth]     prints them, the chains found from them, and what the Spectre index lists besides
 *   node tools/find.js --write <combination>…   also keeps them in data/chains.json
 */
const address = require('./address.js');
const { TYPES, child, next } = address;

const SWAP = { L: 'R', R: 'L', l: 'r', r: 'l', S: 'S' };
const mirrored = (w) => [...w].map((c) => SWAP[c]).join('');
const reversed = (w) => [...w].reverse().join('');
/** A ring's word drawn the four ways: forwards, backwards, mirrored, and both. */
const drawings = (w) => [w, mirrored(reversed(w)), mirrored(w), reversed(w)];
/** Whether two words are the same ring, started anywhere and drawn any of the four ways. */
const sameRing = (a, b) => a.length === b.length && drawings(b).some((d) => (a + a).includes(d));
/** How many times a ring's word repeats its shortest unit. */
function repeat(word) {
  for (let p = 1; ; p++) if (word.length % p === 0 && word.startsWith(word.slice(p))) return word.length / p;
}

/** The cells of the tile with slots `path` (from the top down) under a hexagon of type `root`, from the tile up. */
function cellsOf(root, path) {
  const cells = [];
  let T = root;
  for (const s of path) { cells.unshift([T, s]); T = child(T, s); }
  return cells;
}

/**
 * Closed strands that stay inside a hexagon of type `root`, `depth` levels down: [{ word, tile }], `tile`
 * being one { entry, address } on the strand, for address.program. Strands longer than `cap` are left out.
 */
function closedIn(exits, root, depth, cap = 2e5) {
  const out = [], seen = new Uint8Array(6 * 8 ** depth), path = [];
  // a tile's number: its slots as digits in base 8, the tile's own slot lowest
  const number = (cells) => cells.reduce((n, c, k) => n + c[1] * 8 ** k, 0);
  const visit = (T) => {
    if (path.length < depth) {
      for (let s = 0; s < 8; s++) if (child(T, s)) { path.push(s); visit(child(T, s)); path.pop(); }
      return;
    }
    const cells = cellsOf(root, path), home = number(cells);
    for (const entry of Object.keys(exits[T]).map(Number)) {
      if (seen[home * 6 + entry]) continue;
      const turns = [];
      let at = { cells, e: entry };
      for (;;) {
        seen[number(at.cells) * 6 + at.e] = 1;
        at = next(exits, at.cells, at.e);
        if (!at || turns.length >= cap) break;
        turns.push(at.turn);
        if (at.e === entry && number(at.cells) === home) { out.push({ word: turns.join(''), tile: { entry, address: cells.map((c) => c.join('.')) } }); break; }
        if (seen[number(at.cells) * 6 + at.e]) break;   // joins a strand that came in from outside
      }
    }
  };
  visit(root);
  return out;
}

/** The different rings among the closed strands under each type of hexagon, shortest first. */
function circuits(exits, depth, cap) {
  const out = [];
  for (const root of TYPES) for (const c of closedIn(exits, root, depth, cap)) if (!out.some((o) => sameRing(o.word, c.word))) out.push(c);
  return out.sort((a, b) => a.word.length - b.word.length);
}

/** Every { entry, address } on the strand through a tile. */
function tilesOn(exits, { entry, address: cells }) {
  const out = [];
  let at = { cells: cells.map((c) => { const [P, s] = c.split('.'); return [P, Number(s)]; }), e: entry };
  const home = `${at.e} ${at.cells}`;
  do { out.push({ entry: at.e, address: at.cells.map((c) => c.join('.')) }); at = next(exits, at.cells, at.e); } while (at && `${at.e} ${at.cells}` !== home);
  return out;
}

/** The tile one level down: slot `s` of what `tile` becomes, the strand coming in by the same edge. */
const below = (tile, s) => {
  const [P, slot] = tile.address[0].split('.');
  return { entry: tile.entry, address: [`${child(P, Number(slot))}.${s}`, ...tile.address] };
};

/**
 * Chains from a strand: for each tile on it whose type has a slot of its own type, the lengths of the strands
 * through that slot, `levels` times over. [{ tile, cell, lengths }], `cell` being what each level puts on the
 * front of the address; one for each list of lengths, with the cell `Psi.0` if any gives it.
 */
function chains(exits, tile, levels = 2, cap = 2e5) {
  const by = new Map(), tried = new Set();
  for (const t of tilesOn(exits, tile)) {
    const [P, slot] = t.address[0].split('.'), T = child(P, Number(slot));
    for (let s = 0; s < 8; s++) if (child(T, s) === T && exits[T][t.entry] !== undefined) {
      const lengths = [];
      let at = t;
      for (let k = 0; k < levels; k++) {
        at = below(at, s);
        const w = address.walk(exits, at, cap);
        if (!w) break;
        lengths.push(w.length);
        // one tile for each cell and first length is followed further
        if (k === 0 && tried.has(`${T}.${s} ${w.length}`)) break;
        tried.add(`${T}.${s} ${w.length}`);
      }
      const key = lengths.join(' ');
      if (lengths.length === levels && (!by.has(key) || (by.get(key).cell !== 'Psi.0' && `${T}.${s}` === 'Psi.0'))) by.set(key, { tile: t, cell: `${T}.${s}`, lengths });
    }
  }
  return [...by.values()];
}

/** `levels` cells `cell` put on the front of a tile's address. */
const deeper = (tile, cell, levels) => ({ entry: tile.entry, address: [...Array(levels).fill(cell), ...tile.address] });

/**
 * What tools/data/chains.json holds for a combination: its circuits `depth` levels down, and the chains
 * that start from those of up to `base` tiles and grow at each of the first two levels, followed for
 * `levels` levels, or until a strand is no longer than the one before or passes `cap` tiles. A chain that is
 * the tail of another is left out.
 */
function survey(combo, { depth = 5, base = 600, levels = 4, cap = 2e5 } = {}) {
  const exits = address.exitsOf(combo), found = circuits(exits, depth), all = [];
  for (const c of found) {
    if (c.word.length > base) continue;
    for (const ch of chains(exits, c.tile, 2, 80 * c.word.length)) {
      if (!(c.word.length < ch.lengths[0] && ch.lengths[0] < ch.lengths[1])) continue;
      const tiles = [c.word.length, ...ch.lengths];
      for (let k = 3; k <= levels; k++) {
        const w = address.walk(exits, deeper(ch.tile, ch.cell, k), cap);
        if (!w || w.length <= tiles[tiles.length - 1]) break;
        tiles.push(w.length);
      }
      all.push({ cell: ch.cell, ...ch.tile, tiles });
    }
  }
  const tail = (a, b) => a !== b && b.tiles.some((n, i) => i > 0 && n === a.tiles[0] && b.tiles[i + 1] === a.tiles[1]);
  return {
    circuits: found.map((c) => ({ tiles: c.word.length, repeat: repeat(c.word), ...c.tile })),
    chains: all.filter((a) => !all.some((b) => tail(a, b))),
  };
}

module.exports = { drawings, sameRing, repeat, cellsOf, closedIn, circuits, tilesOn, below, chains, deeper, survey };

if (require.main === module) {
  const fs = require('node:fs'), file = require('node:path').join(__dirname, 'data', 'chains.json');
  const args = process.argv.slice(2), write = args[0] === '--write', combos = write ? args.slice(1) : args.slice(0, 1);
  const listed = require('./data/index.json'), data = write && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  for (const combo of combos) {
    const s = survey(combo, write ? {} : { depth: Number(args[1] || 5) }), index = listed[combo] || [];
    data[combo] = s;
    console.log(`${combo}: circuits ${s.circuits.map((c) => `${c.tiles}${c.repeat > 1 ? `x${c.repeat}` : ''}`).join(' ')}`);
    for (const ch of s.chains) console.log(`  ${ch.tiles.join(' -> ')}   ${ch.cell} under ${ch.entry} ${ch.address.join(' ')}`);
    const lengths = new Set([...s.circuits.map((c) => c.tiles), ...s.chains.flatMap((ch) => ch.tiles)]);
    console.log(`  in the index, not here: ${index.filter((l) => !lengths.has(l.tiles)).map((l) => l.tiles).join(' ') || 'none'}`);
  }
  const line = (o) => JSON.stringify(o);
  if (write) fs.writeFileSync(file, `{\n${Object.entries(data).map(([c, s]) => `${line(c)}: {\n "circuits": [\n${s.circuits.map((x) => `  ${line(x)}`).join(',\n')}\n ],\n "chains": [\n${s.chains.map((x) => `  ${line(x)}`).join(',\n')}\n ]\n}`).join(',\n')}\n}\n`);
}
