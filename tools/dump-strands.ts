/**
 * Writes tools/data/strands.json: for one rule and combination, the edge a strand leaves each tile type by
 * for each edge it can come in by, and for each circuit length asked for a tile on such a circuit with
 * the walk round it (type, entry and exit of every tile). Needs the Spectre repo:
 *   cd ~/projects/Spectre-index/web && node_modules/.bin/vite-node <this file> -- <out.json>
 */
import { writeFileSync } from 'node:fs';
import { HEX_TYPES, addressFromId, slotsOfType, walkStrand, type TileTypeId } from '/home/dog/projects/Spectre-index/web/src/core';
import { chordPairing } from '/home/dog/projects/Spectre-index/web/src/core/automaton';
import { findCircuits } from '/home/dog/projects/Spectre-index/web/src/pages/repeats/circuit';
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
const circuits: Record<string, unknown> = {};
for (const [level, length] of [[2, 57], [3, 447], [4, 3090], [3, 60], [4, 303], [5, 2079], [6, 14679]] as const) {
  let hit = null;
  for (let lv = level; lv <= level + 2 && !hit; lv++) hit = findCircuits({ subset, combo, level: lv, length, tries: 3000, cap: length + 1 })[0] ?? null;
  if (!hit) { console.log(length, 'not found'); continue; }
  const w = walkStrand(subset, matching, { address: addressFromId(hit.root, hit.id), entry: hit.entry }, length + 1);
  circuits[length] = { ...hit, walk: w.states.map((s, i) => [s.address.leaf, s.entry, w.exits[i]]) };
  console.log(length, hit.root, hit.level, hit.id, hit.entry, w.end);
}
writeFileSync(out, JSON.stringify({ subset, combo, exits, circuits }));
