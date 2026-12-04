# hexmachine

A Turing machine whose steps can each move a turtle one hexagon. Where [hexturtle](https://bohemian-miser.github.io/hexturtle/) draws a fixed word of turns, this draws whatever turns a machine with a tape makes.

Open `index.html` in a browser; there is no build step. `Copy link` puts the program in the URL, deflated when that is shorter; links in the older form, the program in base64url, still open.

`Step` takes one machine step, whether or not it draws. The strip under the buttons is the tape around the head, with the state beside it, and the row that just fired is marked in the program. Hexagons are coloured by the state that drew them. `open drawing in hexturtle` opens the turns as a hexturtle program, for drawings of up to 20,000 hexagons.

Scroll or pinch to zoom the drawing about the cursor, and drag to move it. `+`, `−` and `⤢` in the corner zoom and fit; so do the keys `+`, `-` and `0` when the drawing has focus. `◎` keeps the turtle in sight as it moves. A new program, an example or a link shows the whole drawing; editing the program leaves the view where you put it. Hexagons under 3 pixels across, or more than 6,000 in sight, are drawn as pixels rather than shapes.

## Format

A machine has a state, a tape of symbols that goes on for ever both ways, and a head on the tape. Each row of the table is one step:

```
state symbol -> write move draw next
```

In that state, with that symbol under the head: write a symbol, move the head, draw, and go to the next state.

| Column | Values |
|---|---|
| move | `<` left, `>` right, `-` stay |
| draw | `L` `l` `S` `r` `R`, or `.` for nothing |

The five letters are hexturtle's: turn, then move one hexagon. `L` is 120° left, `l` 60° left, `S` straight, `r` 60° right, `R` 120° right.

- States and symbols are words without spaces.
- `*` as the symbol reads anything the state has no other row for. `*` as the write keeps the symbol.
- `tape a b c` is the tape at the start. The head starts on the first cell, or on the one in brackets: `tape a [b] c`.
- `start A` names the first state; without it, the state of the first row.
- `blank _` names the symbol on the rest of the tape; without it, `_`.
- `#` starts a comment, so `#` cannot be a symbol.
- `use name` stands for the rows of the table `tables/name.js`, so a long table can stay out of the program and out of its link.

The machine stops in the state `halt`, when no row matches, or after 5,000,000 steps or 3,000,000 hexagons.

Two rows for the same state and symbol are an error, and so is a row that goes to a state with no rows.

## Example

A terdragon. The tape is a number in base 3, lowest digit first. Each lap adds one, and the lowest digit that is not 0 afterwards gives the turn. Six digits draw 728 hexagons; each `0` added to the tape draws three times as many.

```
tape 0 0 0 0 0 0 end

add 0 -> 1 < L back
add 1 -> 2 < R back
add 2 -> 0 > . add     # carry
add end -> end - . halt

back 0 -> 0 < . back   # to the lowest digit
back _ -> _ > . add
```

## Spectre circuits

`tools/` writes machines for circuits of the Spectre hexagon tiling, rule 023468, and checks each one against the circuit's turn word.

`stack.js` takes a circuit cut into pieces, as the Spectre project writes it for hexturtle, and makes a machine that keeps a call stack on the tape. A cell of the stack names a piece, the item of it drawn last, and whether the piece is being drawn forwards, backwards or mirrored. The machine has a row for each item of each piece in each way the piece is drawn: 26 rows for the example in the menu, 452 for the circuit of 3,090 tiles.

`address.js` writes the address machine of a combination: 97 states and 1,125 rows that draw any closed strand of it. The tape is the address of a tile on the strand, and the machine rewrites it into the address of the next tile until it is back where it started. For the circuit of 57 tiles of combination 140000001:

```
tape =>5 [>5] $ Psi.5 =5 Psi.5 =5 Phi.0 =0 Pi.6 =6 Gamma.0 =0
start rd
use 023468-140000001
```

Each `Psi.0 =0` put after the `$` draws the next circuit of the chain: 447 tiles, then 3,090, 21,705 and 153,327.

A combination is nine digits, one for each tile type, and a digit picks how the strands pair up the edges of that type. The tables of two combinations differ only in the 248 rows that draw a tile. `use 023468` is one table for all 320 combinations, 137 states and 1,673 rows: the tape starts with the pairings, and for each tile the machine goes left to read its type's, which takes a little over twice the steps.

```
tape Delta:1 Theta:2 Lambda:0 Xi:0 Pi:0 Sigma:0 Phi:0 Psi:0 Gamma:1 =>2 [>2] $ Delta.0 =0 Psi.1 =1 Xi.0 =0 Delta.0 =0 Gamma.1 =1
start rd
use 023468
```

`find.js` finds the closed strands of a combination by walking from every tile a few levels down, and the chains that come of putting the same cell on the front of an address again and again. `data/chains.json` keeps what it found for seven combinations, and `tables/` has a table for each of them:

| Combination | Circuits found five levels down | Chains |
|---|---|---|
| 000000000 | 9, 15, 27, 75, 189, 513 | 15, 75, 321, 1479, 6423; 189, 513, 3789, 10215, 75609 |
| 000001101 | 6, 6, 36, 66, 96, 294, 750, 2022 | 36, 96, 750, 2022, 14970; 66, 294, 1272, 5838, 25374 |
| 001100100 | 3, 6, 9, 21, 66, 144, 414 | 6, 66, 249, 1182, 5100; 144, 414, 3006, 8127, 60102 |
| 111000001 | 3, 57, 60, 87, 126, 177, 216 | 57, 60, 216, 1572, 96645 |
| 120000001 | 57, 69, 516, 3282 | 69, 516, 5181 |
| 140000001 | 57, 60, 303, 2079 | 57, 447, 3090, 21705, 153327; 60, 303, 2079, 14679, 103851 |
| 141000001 | 3, 57, 57, 297, 2013 | 57, 297, 2013, 14271, 100932; 57, 438, 3000, 21093, 149016 |

`node tools/check.js` draws them all and prints the sizes of the machines. `node tools/links.js` writes `tools/out/links.html`, a page of links that open each machine here. `node tools/find.js <combination>` looks in another combination, and `node tools/tables.js` writes the tables.

## Files

- `hexmachine.js`: the format, the machine, and the walk. No DOM; also loads in Node.
- `link.js`: a program as the end of a link, and back.
- `examples.js`: the programs in the Examples menu.
- `tables/`: the tables a `use` line can name.
- `view.js`: the camera, which hexagons are in sight, and the mouse, touch and keys that move the camera. The same file as in hexturtle.
- `app.js`: the page.
- `test.js`: `node test.js`.
- `tools/`: the Spectre machines. `data/` holds the circuits' words and breakdowns, the tiling's tables and each type's pairings; the `dump-*` scripts wrote them from the Spectre project.
