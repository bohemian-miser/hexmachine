/**
 * Writes tools/data/circuits.json: for each circuit, its turn word and its breakdown at every layer as a
 * hexturtle program. Needs the Spectre repo for the cutting code:
 *   cd ~/projects/Spectre-index/web && node_modules/.bin/vite-node <this file> -- <turns.json> <fam.json> <out.json>
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { analyse } from '/home/dog/projects/Spectre-index/web/src/pages/repeats/repeats';
import { programOf } from '/home/dog/projects/Spectre-index/web/src/pages/repeats/program';

const [turns, fam, out] = process.argv.slice(-3);
const words: Record<string, string> = {};
for (const [k, w] of Object.entries(JSON.parse(readFileSync(turns, 'utf8')) as Record<string, string>)) words[k] = w.replace(/A/g, 'L').replace(/s/g, 'S').replace(/B/g, 'R');
Object.assign(words, JSON.parse(readFileSync(fam, 'utf8')));
const result: Record<string, { word: string; layers: { text: string; start: number }[] }> = {};
for (const [k, word] of Object.entries(words)) {
  const a = analyse(word);
  result[k] = { word, layers: a.layers.map((_, i) => programOf(a, i)) };
  console.log(k, word.length, a.layers.length);
}
writeFileSync(out, JSON.stringify(result, null, 1));
