# hexmachine

A Turing machine whose steps can each move a turtle one hexagon. Where [hexturtle](https://bohemian-miser.github.io/hexturtle/) draws a fixed word of turns, this draws whatever turns a machine with a tape makes.

Open `index.html` in a browser; there is no build step. `Copy link` puts the program in the URL.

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

`tools/` writes machines for circuits of the Spectre hexagon tiling (rule 023468, combination 140000001) and checks each one against the circuit's turn word.

`stack.js` takes a circuit cut into pieces, as the Spectre project writes it for hexturtle, and makes a machine that keeps a call stack on the tape. A cell of the stack names a piece, the item of it drawn last, and whether the piece is being drawn forwards, backwards or mirrored. The machine has a row for each item of each piece in each way the piece is drawn: 26 rows for the example in the menu, 452 for the circuit of 3,090 tiles.

`address.js` writes the address machine: 97 states and 1,125 rows that draw any closed strand of the combination. The tape is the address of a tile on the strand, and the machine rewrites it into the address of the next tile until it is back where it started. For the circuit of 57 tiles:

```
tape =>5 [>5] $ Psi.5 =5 Psi.5 =5 Phi.0 =0 Pi.6 =6 Gamma.0 =0
```

Each `Psi.0 =0` put after the `$` draws the next circuit of the chain: 447 tiles, then 3,090, 21,705 and 153,327.

`node tools/check.js` prints the sizes of the machines. `node tools/links.js` writes `tools/out/links.html`, a page of links that open each machine here.

## Files

- `hexmachine.js`: the format, the machine, and the walk. No DOM; also loads in Node.
- `examples.js`: the programs in the Examples menu.
- `view.js`: the camera, which hexagons are in sight, and the mouse, touch and keys that move the camera. The same file as in hexturtle.
- `app.js`: the page.
- `test.js`: `node test.js`.
- `tools/`: the Spectre machines. `data/` holds the circuits' words and breakdowns and the tiling's tables; the two `dump-*.ts` scripts wrote them from the Spectre project.
