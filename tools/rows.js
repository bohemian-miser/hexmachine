/**
 * node tools/rows.js: writes ../spectre-rows.js, the rows of the address machines in the Examples menu:
 * those of combination 140000001, and those for every combination, with the pairings on the tape.
 */
const fs = require('node:fs');
const path = require('node:path');
const address = require('./address.js');

const COMBO = '140000001';

function file() {
  const one = address.rows(address.exitsOf(COMBO)).join('\n'), any = address.rows(null).join('\n');
  if (/[`\\]|\$\{/.test(one + any)) throw new Error('a row has a character that cannot go in the file');
  return `/* Rows of the Spectre address machines, for examples.js. tools/rows.js wrote this. */
(function (root) {
  const api = {
    // combination ${COMBO}
    '${COMBO}': String.raw\`${one}\n\`,
    // every combination; the tape starts with the pairings
    any: String.raw\`${any}\n\`,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.hexmachineSpectreRows = api;
})(typeof self !== 'undefined' ? self : this);
`;
}

module.exports = { COMBO, file };

if (require.main === module) fs.writeFileSync(path.join(__dirname, '..', 'spectre-rows.js'), file());
