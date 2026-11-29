/**
 * node tools/links.js: writes tools/out/links.html, a page of links that open each machine in hexmachine,
 * and tools/out/<name>.txt, the programs.
 */
const fs = require('node:fs');
const path = require('node:path');
const { compile } = require('./stack.js');
const address = require('./address.js');
const chains = require('./chains.js');
const { stackMachines } = require('./check.js');
const circuits = require('./data/circuits.json');
const { exits } = require('./data/strands.json');

const SITE = 'https://bohemian-miser.github.io/hexmachine/';
const encode = (s) => Buffer.from(s, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const programs = [];
for (const tiles of Object.keys(circuits)) {
  const best = stackMachines(tiles).reduce((a, b) => (b.rows < a.rows ? b : a)), layer = Math.max(best.layer, 1);
  const l = circuits[tiles].layers[Math.min(layer, circuits[tiles].layers.length - 1)];
  programs.push({ name: `stack-${tiles}`, label: `${tiles} tiles from a call stack`, text: compile(l.text, `Spectre ${tiles} from a call stack`) });
}
for (const chain of chains) chain.tiles.forEach((tiles, k) => {
  programs.push({ name: `address-${chain.name}-${k}`, label: `${tiles} tiles from an address (${chain.name} ${k})`, text: address.program(exits, chain.tile(k), `Spectre address machine: ${tiles} tiles.\nEach "Psi.0 =0" put after $ is the next circuit.`) });
});

const out = path.join(__dirname, 'out');
fs.mkdirSync(out, { recursive: true });
const items = programs.map((p) => {
  fs.writeFileSync(path.join(out, `${p.name}.txt`), p.text);
  const hash = encode(p.text), rows = p.text.split('\n').filter((line) => line.includes('->')).length;
  return `<li>${p.label}, ${rows} rows: <a href="../../index.html#${hash}">local</a> <a href="${SITE}#${hash}">site</a></li>`;
});
fs.writeFileSync(path.join(out, 'links.html'), `<!doctype html><meta charset="utf-8"><title>hexmachine: Spectre machines</title>\n<ul>\n${items.join('\n')}\n</ul>\n`);
console.log(`${programs.length} machines in ${out}`);
