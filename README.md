# hexmachine

A Turing machine whose steps can each move a turtle one hexagon. Where [hexturtle](https://bohemian-miser.github.io/hexturtle/) draws a fixed word of turns, this draws whatever turns a machine with a tape makes.

Open `index.html` in a browser; there is no build step. `Copy link` puts the program in the URL, deflated when that is shorter; links in the older form, the program in base64url, still open.

`Step` takes one machine step, whether or not it draws. The strip under the buttons is the tape around the head, with the state beside it, and the row that just fired is marked in the program. Hexagons are coloured by the state that drew them. `open drawing in hexturtle` opens the turns as a hexturtle program, for drawings of up to 20,000 hexagons.

The program is coloured as it is typed. States are filled, symbols are outlined, and moves are bare letters: blue for left, orange for right, deeper for the sharper turn. A state or a symbol keeps its colour for as long as it is in the program, and has the same one in the tape strip, the graph and the drawing. The line the parser stops at is marked, and a word that cannot stand where it is is underlined.

Under the tape is the graph of the states. Rows between the same two states share an edge, labelled with each row's `read → write move draw`; more than four rows show as a count. The start state has an arrow into it and `halt` a double outline. The state the machine is in and the edge it just took stand out. Pointing at a node or an edge marks its rows in the program and clicking scrolls to them; pointing at a row marks its edge. The graph zooms and moves as the drawing does; `⤢` fits it and `▣` puts it over the drawing. A machine of more than 24 states or 48 edges is drawn without labels, and an edge's rows show when it is pointed at. A machine of more than 500 states is not drawn. While the program does not parse, the graph is the last one that did, dimmed.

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

`address.js` writes the address machine of a combination: 97 states and 1,125 rows that draw any closed strand of it. The tape is the address of a tile on the strand, and the machine rewrites it into the address of the next tile until it is back where it started. For the circuit of 57 tiles of combination 140000001, the rows go under

```
tape =>5 [>5] $ Psi.5 =5 Psi.5 =5 Phi.0 =0 Pi.6 =6 Gamma.0 =0
start rd
```

Each `Psi.0 =0` put after the `$` draws the next circuit of the chain: 447 tiles, then 3,090, 21,705 and 153,327.

A combination is nine digits, one for each tile type, and a digit picks how the strands pair up the edges of that type. The rows of two combinations differ only in the 248 that draw a tile. One machine does for all 320 combinations, with 137 states and 1,673 rows: the tape starts with the pairings, and for each tile the machine goes left to read its type's, which takes a little over twice the steps.

```
tape Delta:1 Theta:2 Lambda:0 Xi:0 Pi:0 Sigma:0 Phi:0 Psi:0 Gamma:1 =>2 [>2] $ Delta.0 =0 Psi.1 =1 Xi.0 =0 Delta.0 =0 Gamma.1 =1
start rd
```

`find.js` finds the closed strands of a combination by walking from every tile a few levels down, and the chains that come of putting the same cell on the front of an address again and again. `data/chains.json` keeps what it found for seven combinations:

| Combination | Circuits found five levels down | Chains |
|---|---|---|
| 000000000 | 9, 15, 27, 75, 189, 513 | 15, 75, 321, 1479, 6423; 189, 513, 3789, 10215, 75609 |
| 000001101 | 6, 6, 36, 66, 96, 294, 750, 2022 | 36, 96, 750, 2022, 14970; 66, 294, 1272, 5838, 25374 |
| 001100100 | 3, 6, 9, 21, 66, 144, 414 | 6, 66, 249, 1182, 5100; 144, 414, 3006, 8127, 60102 |
| 111000001 | 3, 57, 60, 87, 126, 177, 216 | 57, 60, 216, 1572, 96645 |
| 120000001 | 57, 69, 516, 3282 | 69, 516, 5181 |
| 140000001 | 57, 60, 303, 2079 | 57, 447, 3090, 21705, 153327; 60, 303, 2079, 14679, 103851 |
| 141000001 | 3, 57, 57, 297, 2013 | 57, 297, 2013, 14271, 100932; 57, 438, 3000, 21093, 149016 |

`node tools/check.js` draws them all and prints the sizes of the machines. `node tools/links.js` writes `tools/out/links.html`, a page of links that open each machine here. `node tools/find.js <combination>` looks in another combination, and `node tools/rows.js` writes `spectre-rows.js`.

## Files

- `hexmachine.js`: the format, the machine, and the walk. No DOM; also loads in Node.
- `link.js`: a program as the end of a link, and back.
- `examples.js`: the programs in the Examples menu. `spectre-rows.js` holds the rows of the three address machines.
- `view.js`: the camera, which hexagons are in sight, and the mouse, touch and keys that move the camera. The same file as in hexturtle.
- `graph.js`: the words of a line for colouring, the three palettes, a program as a graph, and the graph's layout. No DOM.
- `graphview.js`: the graph on its canvas.
- `app.js`: the page.
- `test.js`: `node test.js`.
- `tools/`: the Spectre machines. `data/` holds the circuits' words and breakdowns, the tiling's tables and each type's pairings; the `dump-*` scripts wrote them from the Spectre project.
