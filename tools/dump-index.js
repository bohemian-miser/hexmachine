/**
 * Writes tools/data/index.json: the circuits the Spectre project's index lists for some combinations of
 * rule 023468, as { tiles, repeat, word }. The index leaves the word out of some long circuits.
 *   node tools/dump-index.js <hex-023468.json> <combination>…
 */
const fs = require('node:fs');
const path = require('node:path');

const [file, ...combos] = process.argv.slice(2), index = JSON.parse(fs.readFileSync(file, 'utf8'));
/** The first `length` letters of a word packed at two bits a letter, or of one written out after `!`. */
function unpack(packed, length) {
  if (packed.startsWith('!')) return packed.slice(1);
  const bin = Buffer.from(packed, 'base64');
  let out = '';
  for (let i = 0; i < length; i++) out += 'LSR'[(bin[i >> 2] >> (2 * (i & 3))) & 3];
  return out;
}
const out = {};
for (const c of combos) {
  out[c] = index.circuits.filter((r) => r.c === c).map((r) => ({ tiles: r.n, repeat: r.k, ...(r.w === undefined ? {} : { word: unpack(r.w, r.n / r.k).repeat(r.k) }) }));
}
fs.writeFileSync(path.join(__dirname, 'data', 'index.json'), `{\n${combos.map((c) => `${JSON.stringify(c)}: ${JSON.stringify(out[c])}`).join(',\n')}\n}\n`);
