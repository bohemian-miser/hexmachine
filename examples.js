/* The programs in the Examples menu. No DOM here; test.js runs each of them. */
(function (root) {
  const SPECTRE = 'LSLRLRRLRLRLSRLRLLR';

  const ring = `# A ring: a gentle left turn for each 1
tape 1 1 1 1 1 1

A 1 -> _ > l A
A _ -> _ - . halt
`;

  // one state for each letter of the word
  const spectre = `# Spectre 57: a lap for each 1 on the tape
tape 1 1 1

s1 1 -> _ > L s2       # a lap uses up a 1
s1 _ -> _ - . halt
${[...SPECTRE].slice(1).map((c, i) => `s${i + 2} * -> * - ${c} s${i === 17 ? 1 : i + 3}`).join('\n')}
`;

  // tools/stack.js wrote this from the breakdown in its first lines
  const stack = `# Spectre 57 from its pieces, on a stack.
# A = B C ~B   B = S C R C'   C = LRL
# The cell B2' is item 2 of B, backwards.
tape 1 1 [1]
start ret

ret 1 -> 1 - . A
ret _ -> _ - . halt
ret * -> _ < . ret
A * -> A0 > . B
ret A0 -> A1 > . C
ret A1 -> A2 > . ~B
B * -> B0 - S ret
ret B0 -> B1 > . C
ret B1 -> B2 - R ret
ret B2 -> B3 > . C'
C * -> C0 - L ret
ret C0 -> C1 - R ret
ret C1 -> C2 - L ret
~B * -> ~B0 - S ret
ret ~B0 -> ~B1 > . ~C
ret ~B1 -> ~B2 - L ret
ret ~B2 -> ~B3 > . ~C'
C' * -> C2' - R ret
ret C1' -> C0' - R ret
ret C2' -> C1' - L ret
~C * -> ~C0 - R ret
ret ~C0 -> ~C1 - L ret
ret ~C1 -> ~C2 - R ret
~C' * -> ~C2' - L ret
ret ~C1' -> ~C0' - L ret
ret ~C2' -> ~C1' - R ret
`;

  // tools/address.js wrote the next three; their rows are in spectre-rows.js
  const ROWS = typeof module !== 'undefined' && module.exports ? require('./spectre-rows.js') : root.hexmachineSpectreRows;
  const address = `# Spectre 57 from the address of one tile.
# The machine rewrites the address into the
# next tile's until it is back at the start.
tape =>5 [>5] $ Psi.5 =5 Psi.5 =5 Phi.0 =0 Pi.6 =6 Gamma.0 =0
start rd

${ROWS['140000001']}`;

  const deeper = `# One more cell of address, Psi.0 =0: the
# next circuit of the chain, 447 tiles.
tape =>5 [>5] $ Psi.0 =0 Psi.5 =5 Psi.5 =5 Phi.0 =0 Pi.6 =6 Gamma.0 =0
start rd

${ROWS['140000001']}`;

  const combination = `# Rows for every combination of the rule:
# the tape starts with each tile type's pairing.
# This is 120000001, a circuit of 516 tiles.
tape Delta:1 Theta:2 Lambda:0 Xi:0 Pi:0 Sigma:0 Phi:0 Psi:0 Gamma:1 =>2 [>2] $ Delta.0 =0 Psi.1 =1 Xi.0 =0 Delta.0 =0 Gamma.1 =1
start rd

${ROWS.any}`;

  const terdragon = `# Terdragon. The tape counts in base 3,
# lowest digit first. After adding one, the
# lowest digit that is not 0 gives the turn.
tape 0 0 0 0 0 0 end

add 0 -> 1 < L back
add 1 -> 2 < R back
add 2 -> 0 > . add     # carry
add end -> end - . halt

back 0 -> 0 < . back   # to the lowest digit
back _ -> _ > . add
`;

  const there = `# The tape's word, forwards then backwards
tape ${[...SPECTRE].join(' ')}

out L -> L > L out
out l -> l > l out
out S -> S > S out
out r -> r > r out
out R -> R > R out
out _ -> _ < . back

back L -> L < R back   # left and right swap
back l -> l < r back
back S -> S < S back
back r -> r < l back
back R -> R < L back
back _ -> _ - . halt
`;

  const api = { 'A ring': ring, 'Spectre 57 with a lap counter': spectre, 'Spectre 57 from a call stack': stack, 'Spectre 57 from a tile\'s address': address, 'Spectre 447: one more cell of address': deeper, 'Spectre 516: the combination on the tape': combination, 'Terdragon from a ternary counter': terdragon, 'A word forwards, then backwards': there };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.hexmachineExamples = api;
})(typeof self !== 'undefined' ? self : this);
