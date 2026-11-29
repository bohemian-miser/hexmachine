/**
 * Two chains of circuits of rule 023468, combination 140000001, as tiles for the address machine.
 * Circuit k of a chain is the strand through `Psi.0` k times, then the base: slot 0 of slot 0 … of the
 * hexagon the base names. `tiles` are the lengths checked.
 */
const chain = (name, base, tiles) => ({ name, tiles, tile: (k) => ({ entry: 5, address: [...Array(k).fill('Psi.0'), ...base] }) });

module.exports = [
  chain('threefold', ['Psi.5', 'Psi.5', 'Phi.0', 'Pi.6', 'Gamma.0'], [57, 447, 3090, 21705, 153327]),
  chain('sixty', ['Xi.5', 'Delta.0', 'Gamma.1'], [60, 303, 2079, 14679, 103851]),
];
