/**
 * The address machine: one machine that draws every closed strand of one combination of the Spectre
 * hexagon tiling. The tape holds a tile's address and the machine rewrites it into the next tile's.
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
 */
const tables = require('./data/hexSubstitution.json');
const TYPES = Object.keys(tables.rules);
const child = (P, s) => (tables.rules[P][s] === 'null' ? null : tables.rules[P][s]);

/** Where edge e of slot s sits in a P: { s, e } it meets inside, or { j, i, n } piece i of the n of edge j. */
function locate(P, s, e) {
  for (const [a, b] of tables.G[P]) {
    if (a.s === s && a.e === e) return { s: b.s, e: b.e };
    if (b.s === s && b.e === e) return { s: a.s, e: a.e };
  }
  for (let j = 0; j < 6; j++) {
    const arc = tables.B[P][j], i = arc.findIndex((c) => c.s === s && c.e === e);
    if (i >= 0) return { j, i, n: arc.length };
  }
  throw new Error(`edge ${e} of slot ${s} is not in the tables of ${P}`);
}

/** The turn from coming in by edge `entry` to leaving by edge `exit`. */
const turn = (entry, exit) => 'SrR?Ll'[(((exit - entry - 3) % 6) + 6) % 6];

/** The rows. `exits[T][e]` is the edge a strand that comes into a T by edge e leaves by. */
function rows(exits) {
  const out = [], cells = [];
  for (const P of TYPES) for (let s = 0; s < 8; s++) if (child(P, s)) cells.push([P, s]);
  const entries = [...new Set(TYPES.flatMap((T) => Object.keys(exits[T])))].sort();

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
  for (const e of entries) for (const [P, s] of cells) {
    const exit = exits[child(P, s)][e];
    if (exit !== undefined) cross(`in${e}`, P, s, exit, turn(Number(e), exit), (T, e2) => `put${e2}`);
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

/** The tape for a tile: `address` is cells from the tile up, such as ['Psi.3', 'Xi.0', 'Gamma.5']. */
const tape = ({ entry, address }) => `tape =>${entry} [>${entry}] $ ${address.map((c) => `${c} =${c.split('.')[1]}`).join(' ')}`;

/** The program that draws the strand through a tile. */
function program(exits, tile, title) {
  return [...(title ? title.split('\n').map((line) => `# ${line}`) : []), tape(tile), 'start rd', '', ...rows(exits), ''].join('\n');
}

/** A tile's address from the type of the largest hexagon and the slots down from it, as the Spectre code writes them: 'Gamma', '3.7.0'. */
function addressOf(root, id) {
  const cells = [];
  let T = root;
  for (const s of id.split('.').map(Number)) { cells.unshift(`${T}.${s}`); T = child(T, s); }
  return cells;
}

/** The walk the machine makes, without the machine: letters until the strand is back where it started, or null if it leaves the address or passes `cap` tiles. */
function walk(exits, { entry, address }, cap = 1e6) {
  let cells = address.map((c) => { const [P, s] = c.split('.'); return [P, Number(s)]; }), e = entry, word = '';
  const key = () => `${e} ${cells.join(' ')}`, home = key();
  do {
    const exit = exits[child(...cells[0])][e];
    if (exit === undefined) return null;
    word += turn(e, exit);
    const marks = [];
    let k = 0, edge = exit, loc;
    for (; ; k++) {
      if (k === cells.length) return null;
      loc = locate(cells[k][0], cells[k][1], edge);
      if (!('j' in loc)) break;
      marks.push(loc.n - 1 - loc.i);
      edge = loc.j;
    }
    cells = cells.slice();
    cells[k] = [cells[k][0], loc.s];
    let T = child(cells[k][0], loc.s);
    e = loc.e;
    while (k-- > 0) { const part = tables.B[T][e][marks[k]]; cells[k] = [T, part.s]; T = child(T, part.s); e = part.e; }
    if (word.length > cap) return null;
  } while (key() !== home);
  return word;
}

module.exports = { TYPES, child, locate, turn, rows, tape, program, addressOf, walk };
