/**
 * Writes tools/data/strands.json: for one rule and combination, the edge a strand leaves each tile type by
 * for each edge it can come in by. Needs the Spectre repo:
 *   cd ~/projects/Spectre-index/web && node_modules/.bin/vite-node <this file> -- <out.json>
 */
import { writeFileSync } from 'node:fs';
import { HEX_TYPES, slotsOfType, type TileTypeId } from '/home/dog/projects/Spectre-index/web/src/core';
import { chordPairing } from '/home/dog/projects/Spectre-index/web/src/core/automaton';
import { matchingByType, patternOf } from '/home/dog/projects/Spectre-index/web/src/pages/walker/walk';

const out = process.argv[process.argv.length - 1];
const subset = [0, 2, 3, 4, 6, 8], combo = '140000001';
const matching: Record<string, number> = Object.fromEntries(matchingByType(patternOf(subset, combo)));
const exits: Record<string, Record<number, number>> = {};
for (const t of HEX_TYPES) {
  const seams = slotsOfType('hex', t as TileTypeId, subset), pair = chordPairing('hex', t as TileTypeId, subset, matching[t] ?? 0);
  exits[t] = {};
  seams.forEach((s, i) => { if (pair[i] >= 0) exits[t][s.edge] = seams[pair[i]].edge; });
}
writeFileSync(out, JSON.stringify({ subset, combo, exits }, null, 1) + '\n');
