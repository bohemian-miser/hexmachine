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

  const api = { 'A ring': ring, 'Spectre 57 with a lap counter': spectre, 'Terdragon from a ternary counter': terdragon, 'A word forwards, then backwards': there };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.hexmachineExamples = api;
})(typeof self !== 'undefined' ? self : this);
