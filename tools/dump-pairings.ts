/**
 * Writes tools/data/pairings.json: for one rule, each tile type's pairings. A pairing says, for each edge
 * a strand can come into the type by, the edge it leaves by; digit d of a combination picks pairing d of
 * the type at that place in `types`. Needs the Spectre repo:
 *   cd ~/projects/Spectre-index/web && node_modules/.bin/vite-node <this file> -- <out.json>
 */
import { writeFileSync } from 'node:fs';
import { leafOrder, slotsOfType, type TileTypeId } from '/home/dog/projects/Spectre-index/web/src/core';
import { chordPairing } from '/home/dog/projects/Spectre-index/web/src/core/automaton';
import { matchingByType, patternOf } from '/home/dog/projects/Spectre-index/web/src/pages/walker/walk';

const out = process.argv[process.argv.length - 1];
const subset = [0, 2, 3, 4, 6, 8], types = leafOrder('hex') as readonly string[];
const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';
const pairings: Record<string, Record<number, number>[]> = {};
types.forEach((t, at) => {
  const seams = slotsOfType('hex', t as TileTypeId, subset);
  pairings[t] = [];
  let before = -1;
  for (const d of DIGITS) {
    const combo = '0'.repeat(at) + d + '0'.repeat(types.length - at - 1);
    const index = matchingByType(patternOf(subset, combo)).get(t as never) ?? 0;
    if (index === before) break;   // past the last pairing the digit stays on it
    before = index;
    const pair = chordPairing('hex', t as TileTypeId, subset, index), exits: Record<number, number> = {};
    seams.forEach((s, i) => { if (pair[i] >= 0) exits[s.edge] = seams[pair[i]].edge; });
    pairings[t].push(exits);
  }
});
writeFileSync(out, JSON.stringify({ rule: subset.join(''), types, pairings }) + '\n');
