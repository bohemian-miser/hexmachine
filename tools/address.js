/**
 * The address machine: a machine that draws every closed strand of a combination of the Spectre
 * hexagon tiling, rule 023468. The tape holds a tile's address and the machine rewrites it into the next tile's.
 *
 * The tiling is a substitution: a hexagon of each of nine types is made of seven or eight smaller ones
 * (its slots 0 to 7). An address names a tile from the bottom up: `Psi.3` says it is slot 3 of a Psi,
 * the next cell says which slot of what that Psi is, and so on. Crossing an edge is a sum on the address
 * (Simon Tatham, "Combinatorial coordinates for the aperiodic Spectre tiling"): climb while the edge is
 * on the outside of the hexagon above, cross inside the first one where it is not, and come back down
 * the other side. The tables are data/hexSubstitution.json:
 *
 *   rules[P][s]   the type of slot s of a P
 *   G[P]          the pairs of slot edges that meet inside a P
 *   B[P][j]       the slot edges that make up edge j of a P, in order
 *
 * The tape is `=>e >e $ cell =s cell =s …`. `>e` is the edge the strand came into the tile by. Each cell
 * of the address has beside it the slot it started with, `=s`, and `=>e` is the edge the strand started
 * with; the machine halts when the address and the edge are back to those.
 *
 * States: `in e` draws the tile the strand has come into by edge e and leaves it; `up j` climbs with
 * edge j of the hexagon below; `dn T e` comes down into a T by its edge e; `put e` writes the edge; `chk`
 * and `cmp s` compare the address with where it started, `diff` and `same` carry the answer back down.
 * A cell passed on the way up holds `^i`, which piece of the edge to take coming down.
 *
 * The tables of two combinations differ only in the `in e` rows. The table for every combination has
 * the pairings on the tape instead, a cell `T:d` for each type left of `=>e`: `in e` sends `ask T e` left to
 * the cell of the tile's type, which draws the turn, and `out x` comes back to leave by edge x.
 */
const tables = require('./data/hexSubstitution.json');
const { types: ORDER, pairings } = require('./data/pairings.json');
const TYPES = Object.keys(tables.rules);
const child = (P, s) => (tables.rules[P][s] === 'null' ? null : tables.rules[P][s]);

/** Where edge e of slot s sits in a P: { s, e } it meets inside, or { j, i, n } piece i of the n of edge j. */
const LOCATE = {};
for (const P of TYPES) {
  LOCATE[P] = Array.from({ length: 8 }, () => []);
  for (const [a, b] of tables.G[P]) { LOCATE[P][a.s][a.e] = { s: b.s, e: b.e }; LOCATE[P][b.s][b.e] = { s: a.s, e: a.e }; }
  for (let j = 0; j < 6; j++) tables.B[P][j].forEach((c, i, arc) => { LOCATE[P][c.s][c.e] = { j, i, n: arc.length }; });
}
function locate(P, s, e) {
  const loc = LOCATE[P][s][e];
  if (!loc) throw new Error(`edge ${e} of slot ${s} is not in the tables of ${P}`);
  return loc;
}

/**
 * The exits of a combination: `exits[T][e]` is the edge a strand that comes into a T by edge e leaves by.
 * A combination is nine digits, one for each type in the order of data/pairings.json, and a digit picks
 * one of the type's pairings.
 */
function exitsOf(combo) {
  if (!new RegExp(`^\\d{${ORDER.length}}$`).test(combo)) throw new Error(`a combination is ${ORDER.length} digits, not "${combo}"`);
  return Object.fromEntries(ORDER.map((T, i) => {
    if (!pairings[T][combo[i]]) throw new Error(`${T} has ${pairings[T].length} pairings; digit ${i + 1} of ${combo} is ${combo[i]}`);
    return [T, pairings[T][combo[i]]];
  }));
}

/** The turn from coming in by edge `entry` to leaving by edge `exit`. */
const turn = (entry, exit) => 'SrR?Ll'[(((exit - entry - 3) % 6) + 6) % 6];

/**
 * The rows. `exits[T][e]` is the edge a strand that comes into a T by edge e leaves by; without `exits`
 * the table is for every combination of the rule and reads the pairings from the tape (see `tape`).
 */
function rows(exits) {
  const out = [], cells = [];
  for (const P of TYPES) for (let s = 0; s < 8; s++) if (child(P, s)) cells.push([P, s]);
  const entriesOf = (T) => Object.keys(exits ? exits[T] : pairings[T][0]);
  const entries = [...new Set(TYPES.flatMap(entriesOf))].sort();

  for (const e of entries) out.push(`rd >${e} -> * > . go${e}`);
  for (const e of entries) out.push(`go${e} $ -> * > . in${e}`);
  for (const e of entries) out.push(`put${e} $ -> * < . put${e}`, `put${e} * -> >${e} > . chk`);
  out.push('', 'chk $ -> * > . chk', 'chk _ -> * < . same');
  for (const [P, s] of cells) out.push(`chk ${P}.${s} -> * > . cmp${s}`);
  for (let s = 0; s < 8; s++) out.push(`cmp${s} =${s} -> * > . chk`, `cmp${s} * -> * < . diff`);
  out.push('diff * -> * < . diff', 'diff $ -> * < . rd', 'same * -> * < . same', 'same $ -> * < . eq');
  for (const e of entries) out.push(`eq >${e} -> * < . eq${e}`);
  for (const e of entries) out.push(`eq${e} =>${e} -> * - . halt`, `eq${e} * -> * > . rd`);

  // across an edge of slot s of a P, from the state that knows the edge
  const cross = (state, P, s, edge, draw, inside) => {
    const loc = locate(P, s, edge);
    if ('j' in loc) out.push(`${state} ${P}.${s} -> ^${loc.n - 1 - loc.i} > ${draw} up${loc.j}`);
    else out.push(`${state} ${P}.${s} -> ${P}.${loc.s} < ${draw} ${inside(child(P, loc.s), loc.e)}`);
  };
  out.push('');
  if (exits) {
    for (const e of entries) for (const [P, s] of cells) {
      const exit = exits[child(P, s)][e];
      if (exit !== undefined) cross(`in${e}`, P, s, exit, turn(Number(e), exit), (T, e2) => `put${e2}`);
    }
  } else {
    // `ask T e` goes left to the cell with the pairing of T, draws the turn there, and `out x` comes back
    // to leave the tile by edge x
    for (const e of entries) for (const [P, s] of cells) if (entriesOf(child(P, s)).includes(e)) out.push(`in${e} ${P}.${s} -> * < . ask${child(P, s)}${e}`);
    out.push('');
    for (const T of TYPES) for (const e of entriesOf(T)) {
      pairings[T].forEach((exit, d) => out.push(`ask${T}${e} ${T}:${d} -> * > ${turn(Number(e), exit[e])} out${exit[e]}`));
      out.push(`ask${T}${e} * -> * < . ask${T}${e}`);
    }
    out.push('');
    for (let x = 0; x < 6; x++) {
      for (const [P, s] of cells) cross(`out${x}`, P, s, x, '.', (T, e2) => `put${e2}`);
      out.push(`out${x} * -> * > . out${x}`);
    }
  }
  out.push('');
  for (let j = 0; j < 6; j++) {
    for (const [P, s] of cells) cross(`up${j}`, P, s, j, '.', (T, e2) => `dn${T}${e2}`);
    out.push(`up${j} * -> * > . up${j}`, `up${j} _ -> * - . halt   # off the top of the address`);
  }
  out.push('');
  for (const T of TYPES) for (let e = 0; e < 6; e++) {
    tables.B[T][e].forEach((part, r) => out.push(`dn${T}${e} ^${r} -> ${T}.${part.s} < . dn${child(T, part.s)}${part.e}`));
    out.push(`dn${T}${e} * -> * < . dn${T}${e}`);
    if (entries.includes(String(e))) out.push(`dn${T}${e} $ -> * < . put${e}`);
  }

  return out;
}

/**
 * The tape for a tile: `address` is cells from the tile up, such as ['Psi.3', 'Xi.0', 'Gamma.5']. With a
 * combination, its pairings come first, a cell for each type, for the table of every combination.
 */
function tape({ entry, address }, combo) {
  if (combo) exitsOf(combo);
  const pairs = combo ? ORDER.map((T, i) => `${T}:${combo[i]} `).join('') : '';
  return `tape ${pairs}=>${entry} [>${entry}] $ ${address.map((c) => `${c} =${c.split('.')[1]}`).join(' ')}`;
}

/** The program that draws the strand through a tile: `rows(exits)` under the tile's tape, or with `table`, a line that loads those rows by name. */
function program(exits, tile, title, { combo, table } = {}) {
  return [...(title ? title.split('\n').map((line) => `# ${line}`) : []), tape(tile, combo), 'start rd', ...(table ? [`use ${table}`] : ['', ...rows(exits)]), ''].join('\n');
}

/** A tile's address from the type of the largest hexagon and the slots down from it, as the Spectre code writes them: 'Gamma', '3.7.0'. */
function addressOf(root, id) {
  const cells = [];
  let T = root;
  for (const s of id.split('.').map(Number)) { cells.unshift(`${T}.${s}`); T = child(T, s); }
  return cells;
}

/**
 * One tile on: the address and the edge after the strand that came into the tile by edge e has left it,
 * { cells, e, turn }, or null if it leaves the address. `cells` are [type, slot] pairs from the tile up.
 */
function next(exits, cells, e) {
  const exit = exits[child(...cells[0])][e];
  if (exit === undefined) return null;
  const marks = [];
  let k = 0, edge = exit, loc;
  for (; ; k++) {
    if (k === cells.length) return null;
    loc = locate(cells[k][0], cells[k][1], edge);
    if (!('j' in loc)) break;
    marks.push(loc.n - 1 - loc.i);
    edge = loc.j;
  }
  const after = cells.slice();
  after[k] = [cells[k][0], loc.s];
  let T = child(cells[k][0], loc.s), into = loc.e;
  while (k-- > 0) { const part = tables.B[T][into][marks[k]]; after[k] = [T, part.s]; T = child(T, part.s); into = part.e; }
  return { cells: after, e: into, turn: turn(e, exit) };
}

/** The walk the machine makes, without the machine: letters until the strand is back where it started, or null if it leaves the address or passes `cap` tiles. */
function walk(exits, { entry, address }, cap = 1e6) {
  let at = { cells: address.map((c) => { const [P, s] = c.split('.'); return [P, Number(s)]; }), e: entry }, word = '';
  const key = () => `${at.e} ${at.cells.join(' ')}`, home = key();
  do {
    at = next(exits, at.cells, at.e);
    if (!at || word.length >= cap) return null;
    word += at.turn;
  } while (key() !== home);
  return word;
}

module.exports = { TYPES, child, locate, turn, exitsOf, rows, tape, program, addressOf, next, walk };
