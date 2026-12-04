/**
 * The tables a program can load with a "use" line, in ../tables/:
 *
 *   023468                 the address machine for every combination, the pairings on the tape
 *   023468-<combination>   the address machine for one combination, for those in data/chains.json
 *
 * A table is a script, so the page can load it from a file as well as from a server: it calls
 * hexmachineTable(name, rows).
 *
 *   node tools/tables.js   writes them
 */
const fs = require('node:fs');
const path = require('node:path');
const address = require('./address.js');

const RULE = '023468', DIR = path.join(__dirname, '..', 'tables');
const names = [RULE, ...Object.keys(require('./data/chains.json')).sort().map((combo) => `${RULE}-${combo}`)];

/** The rows of a table, by name. */
function rows(name) {
  const combo = name.slice(RULE.length + 1);
  return address.rows(combo ? address.exitsOf(combo) : null).join('\n');
}

/** The table's file. */
function file(name) {
  const combo = name.slice(RULE.length + 1), text = rows(name);
  if (/[`\\]|\$\{/.test(text)) throw new Error(`${name}: a row has a character that cannot go in the file`);
  const what = combo ? `combination ${combo}` : 'every combination; the tape starts with the pairings';
  return `// The address machine's rows for the Spectre hexagon tiling, rule ${RULE}, ${what}. tools/tables.js wrote this.\nhexmachineTable('${name}', String.raw\`\n${text}\n\`);\n`;
}

/** What the parser's "use" needs: the rows of the table in ../tables/, or undefined if there is none. */
function load(name) {
  const at = path.join(DIR, `${name}.js`);
  if (!/^[A-Za-z0-9_-]+$/.test(name) || !fs.existsSync(at)) return undefined;
  let rowsOf;
  new Function('hexmachineTable', fs.readFileSync(at, 'utf8'))((n, text) => { if (n === name) rowsOf = text; });
  return rowsOf;
}

module.exports = { RULE, names, rows, file, load };

if (require.main === module) {
  fs.mkdirSync(DIR, { recursive: true });
  for (const name of names) fs.writeFileSync(path.join(DIR, `${name}.js`), file(name));
  console.log(`${names.length} tables in ${DIR}`);
}
