/**
 * A breakdown compiled to a machine that keeps a call stack on the tape.
 *
 * A cell of the stack is one piece being drawn: its symbol names the piece, the item of it drawn last,
 * and the way the piece is being drawn. `B2` is item 2 of B forwards, `B2'` backwards, `~B2` mirrored,
 * `~B2'` both. A name that ends in a digit is set off from the item by a dot: item 20 of A is `A20`,
 * item 0 of A2 is `A2.0`. The state `ret` reads the top of the stack, moves it on one item and either draws that
 * letter or steps right into the state that starts the piece the item names. Past a piece's last item
 * the cell is cleared and `ret` reads the one to its left. Left of the stack are the laps still to draw.
 *
 * Rows: one for each item of each piece in each way the piece is drawn, and three more.
 */
const { read, SWAP } = require('./grammar.js');

const tag = (name, mark, i = '') => `${mark & 2 ? '~' : ''}${name}${i !== '' && /\d$/.test(name) ? '.' : ''}${i}${mark & 1 ? "'" : ''}`;

/** The machine for a breakdown, under `title` as comment lines. A `main` that is one piece n times becomes n laps of it. */
function compile(text, title) {
  const g = read(text);
  let top = g.main, laps = 1;
  const m = g.rules.get(top);
  if (m.length && m.every((it) => it.name && it.name === m[0].name && it.mark === m[0].mark) && m[0].mark === 0) { top = m[0].name; laps = m.length; }

  const rows = [], done = new Set(), todo = [[top, 0]];
  // the row that leaves item `from` of a piece (-1: starts it)
  const step = (state, read_, name, mark, from) => {
    const items = g.rules.get(name), i = mark & 1 ? (from < 0 ? items.length : from) - 1 : from + 1;
    if (i < 0 || i >= items.length) return;   // the * row of `ret` clears the cell
    const it = items[i], cell = tag(name, mark, i);
    if (it.letter) rows.push(`${state} ${read_} -> ${cell} - ${mark === 1 || mark === 2 ? SWAP[it.letter] : it.letter} ret`);
    else {
      const child = [it.name, mark ^ it.mark];
      rows.push(`${state} ${read_} -> ${cell} > . ${tag(...child)}`);
      if (!done.has(tag(...child))) { done.add(tag(...child)); todo.push(child); }
    }
  };
  done.add(tag(top, 0));
  while (todo.length) {
    const [name, mark] = todo.shift(), items = g.rules.get(name);
    if (!items.length) throw new Error(`${name} is empty`);
    step(tag(name, mark), '*', name, mark, -1);
    for (let i = 0; i < items.length; i++) step('ret', tag(name, mark, i), name, mark, i);
  }
  return [
    ...(title ? title.split('\n').map((line) => `# ${line}`) : []),
    `tape ${'1 '.repeat(laps - 1)}[1]`,
    'start ret',
    '',
    `ret 1 -> 1 - . ${top}`,
    'ret _ -> _ - . halt',
    'ret * -> _ < . ret',
    ...rows,
    '',
  ].join('\n');
}

module.exports = { compile };
