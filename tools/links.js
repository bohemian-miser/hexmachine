/**
 * node tools/links.js: writes tools/out/links.html, a page of links that open each machine in hexmachine,
 * and tools/out/<name>.txt, the programs. An address machine is there three ways: its rows in the link,
 * a line that names the combination's table, and the table for every combination with the pairings on
 * the tape. The page gives each link's length, and the length it had before links were deflated.
 */
const fs = require('node:fs');
const path = require('node:path');
const { plain, pack } = require('../link.js');
const { compile } = require('./stack.js');
const address = require('./address.js');
const { deeper } = require('./find.js');
const { RULE } = require('./tables.js');
const { stackMachines } = require('./check.js');
const circuits = require('./data/circuits.json');
const found = require('./data/chains.json');

const SITE = 'https://bohemian-miser.github.io/hexmachine/';
const CAP = 160000;   // tiles; the page stops at 5,000,000 steps

const programs = [];
for (const tiles of Object.keys(circuits)) {
  const best = stackMachines(tiles).reduce((a, b) => (b.rows < a.rows ? b : a)), layer = Math.max(best.layer, 1);
  const l = circuits[tiles].layers[Math.min(layer, circuits[tiles].layers.length - 1)];
  programs.push({ name: `stack-${tiles}`, label: `${tiles} tiles from a call stack`, text: compile(l.text, `Spectre ${tiles} from a call stack`) });
}
for (const combo of Object.keys(found).sort()) {
  const exits = address.exitsOf(combo), tiles = [];
  for (const c of found[combo].circuits) tiles.push({ n: c.tiles, tile: c, note: '' });
  for (const ch of found[combo].chains) ch.tiles.forEach((n, k) => { if (k > 0 && n <= CAP) tiles.push({ n, tile: deeper(ch, ch.cell, k), note: `\n${k} of "${ch.cell} =${ch.cell.split('.')[1]}" after $: the chain ${ch.tiles.join(', ')}.` }); });
  for (const { n, tile, note } of tiles) {
    const title = `Spectre address machine, combination ${combo}: ${n} tiles.${note}`, name = `address-${combo}-${n}-${tile.address.length}`;
    programs.push({ name: `${name}-rows`, label: `${combo}: ${n} tiles, rows in the link`, text: address.program(exits, tile, title) });
    programs.push({ name, label: `${combo}: ${n} tiles, table by name`, text: address.program(exits, tile, title, { table: `${RULE}-${combo}` }) });
    programs.push({ name: `${name}-any`, label: `${combo}: ${n} tiles, pairings on the tape`, text: address.program(null, tile, title, { combo, table: RULE }) });
  }
}

(async () => {
  const out = path.join(__dirname, 'out');
  fs.mkdirSync(out, { recursive: true });
  const items = [];
  for (const p of programs) {
    fs.writeFileSync(path.join(out, `${p.name}.txt`), p.text);
    const hash = await pack(p.text);
    items.push(`<li>${p.label}: <a href="../../index.html#${hash}">local</a> <a href="${SITE}#${hash}">site</a> ${(SITE.length + 1 + hash.length).toLocaleString()} characters, ${(SITE.length + 1 + plain(p.text).length).toLocaleString()} before</li>`);
  }
  fs.writeFileSync(path.join(out, 'links.html'), `<!doctype html><meta charset="utf-8"><title>hexmachine: Spectre machines</title>\n<ul>\n${items.join('\n')}\n</ul>\n`);
  console.log(`${programs.length} machines in ${out}`);
})();
