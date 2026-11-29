/**
 * A breakdown as hexturtle writes it, without brackets: lines "name = item item …", where an item is
 * letters, a name, name' (backwards), ~name (mirrored) or ~name' (both), each perhaps with *n.
 *
 * read(text) gives { rules, main }: rules is a Map from a name to its items, and an item is
 * { letter } or { name, mark }, with mark 1 for backwards, 2 for mirrored, 3 for both. Repeats are written out.
 */
const SWAP = { L: 'R', R: 'L', l: 'r', r: 'l', S: 'S' };
const ITEM = /^(?:([LlSrR]+)|(~?)([A-Za-z_][A-Za-z0-9_]*)('?))(?:\*(\d+))?$/;

function read(text) {
  const rules = new Map();
  let last = null;
  for (const raw of text.split('\n')) {
    const line = raw.replace(/#.*/, '').trim();
    if (!line) continue;
    const at = line.indexOf('=');
    if (at < 0) throw new Error(`not a definition: ${line}`);
    const name = line.slice(0, at).trim(), items = [];
    for (const word of line.slice(at + 1).trim().split(/\s+/)) {
      const m = ITEM.exec(word);
      if (!m) throw new Error(`${name}: not letters or a piece: ${word}`);
      const one = m[1] ? [...m[1]].map((letter) => ({ letter })) : [{ name: m[3], mark: (m[4] ? 1 : 0) | (m[2] ? 2 : 0) }];
      for (let k = Number(m[5] ?? 1); k > 0; k--) items.push(...one);
    }
    rules.set(name, items);
    last = name;
  }
  for (const [name, items] of rules) for (const it of items) if (it.name && !rules.has(it.name)) throw new Error(`${name}: no piece called ${it.name}`);
  return { rules, main: rules.has('main') ? 'main' : last };
}

/** A word drawn by a mark. */
function drawn(word, mark) {
  let w = [...word];
  if (mark & 1) w.reverse();
  if (mark === 1 || mark === 2) w = w.map((c) => SWAP[c]);
  return w.join('');
}

/** The letters a piece draws. */
function wordOf(g, name = g.main, seen = new Map()) {
  if (!seen.has(name)) seen.set(name, g.rules.get(name).map((it) => (it.letter ? it.letter : drawn(wordOf(g, it.name, seen), it.mark))).join(''));
  return seen.get(name);
}

/** How many items the pieces `main` leads to have between them. */
function size(g) {
  const seen = new Set();
  const visit = (name) => { if (seen.has(name)) return; seen.add(name); for (const it of g.rules.get(name)) if (it.name) visit(it.name); };
  visit(g.main);
  return [...seen].reduce((n, name) => n + g.rules.get(name).length, 0);
}

module.exports = { read, drawn, wordOf, size, SWAP };
