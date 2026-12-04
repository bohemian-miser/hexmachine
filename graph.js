/**
 * A program as coloured words and as a graph of its states. No DOM here, so this file also runs in Node.
 *
 * Three palettes, told apart by shape as well as hue:
 *   states   filled chips: 12 hues at three lightnesses, 36 colours
 *   symbols  outlined chips: 10 hues, the outline solid and then dashed, 20 colours
 *   moves    bare coloured letters, the same in every program: left is blue, right is orange, and the
 *            stronger the turn the deeper the colour
 * A name keeps its colour for as long as it is in the program (see `assign`).
 */
(function (root) {
  const DIRECTIVES = ['start', 'tape', 'blank'];
  const MOVES = '<->', TURNS = 'LlSrR.';
  const ROW = ['state', 'symbol', 'arrow', 'symbol', 'move', 'turn', 'state'];

  /**
   * The words of one line of a program: [{ from, to, text, kind, bad }], in order. `kind` is one of
   * keyword, state, halt, symbol, any (a *), arrow, move, turn, comment, extra. `bad` marks a word that
   * cannot stand where it is. The same reading of a line as hexmachine.parse makes.
   */
  function tokens(raw) {
    const hash = raw.indexOf('#'), code = hash < 0 ? raw : raw.slice(0, hash), words = [], out = [];
    for (const re = /\S+/g; ;) { const m = re.exec(code); if (!m) break; words.push({ from: m.index, to: m.index + m[0].length, text: m[0] }); }
    const put = (w, kind, bad) => out.push({ from: w.from, to: w.to, text: w.text, kind, bad: !!bad });
    const state = (w, first) => put(w, w.text === 'halt' ? 'halt' : 'state', w.text === '*' || (first && w.text === 'halt'));
    const symbol = (w, wild) => put(w, w.text === '*' ? 'any' : 'symbol', w.text === '*' && !wild);
    if (words.length && DIRECTIVES.includes(words[0].text) && !words.some((w) => w.text === '->')) {
      put(words[0], 'keyword');
      const what = words[0].text;
      words.slice(1).forEach((w, i) => {
        if (what === 'tape') {
          if (/^\[.+\]$/.test(w.text)) {
            put({ from: w.from, to: w.from + 1, text: '[' }, 'keyword');
            symbol({ from: w.from + 1, to: w.to - 1, text: w.text.slice(1, -1) });
            put({ from: w.to - 1, to: w.to, text: ']' }, 'keyword');
          } else symbol(w);
        } else if (i > 0) put(w, 'extra', true);
        else if (what === 'start') state(w);
        else symbol(w);
      });
    } else {
      words.forEach((w, i) => {
        const kind = ROW[i];
        if (!kind) put(w, 'extra', true);
        else if (kind === 'state') state(w, i === 0);
        else if (kind === 'symbol') symbol(w, true);
        else if (kind === 'arrow') put(w, kind, w.text !== '->');
        else put(w, kind, w.text.length !== 1 || !(kind === 'move' ? MOVES : TURNS).includes(w.text));
      });
    }
    if (hash >= 0) out.push({ from: hash, to: raw.length, text: raw.slice(hash), kind: 'comment', bad: false });
    return out;
  }

  /**
   * Which colour of a palette of `size` each name has: a Map from name to 0..size-1. A name in `prev`, the
   * Map from last time, keeps its colour; a new name takes the colour fewest names have, the lowest such.
   * So a program read afresh is coloured in order of first appearance, and typing never recolours a name.
   */
  function assign(prev, names, size) {
    const out = new Map(), used = new Array(size).fill(0);
    for (const n of names) if (prev && prev.has(n) && !out.has(n)) { out.set(n, prev.get(n)); used[prev.get(n)]++; }
    for (const n of names) {
      if (out.has(n)) continue;
      let best = 0;
      for (let i = 1; i < size; i++) if (used[i] < used[best]) best = i;
      out.set(n, best);
      used[best]++;
    }
    return out;
  }

  // OKLCH to #rrggbb, with the chroma brought down until the colour is one a screen has
  function oklch(l, c, h) {
    const rgb = (c) => {
      const a = c * Math.cos(h * Math.PI / 180), b = c * Math.sin(h * Math.PI / 180);
      const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3, M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3, S = (l - 0.0894841775 * a - 1.2914855480 * b) ** 3;
      return [4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S, -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S, -0.0041960863 * L - 0.7034186147 * M + 1.7076147010 * S];
    };
    let v = rgb(c);
    while (c > 0 && v.some((x) => x < -0.001 || x > 1.001)) { c -= 0.005; v = rgb(Math.max(0, c)); }
    const hex = (x) => { x = Math.max(0, Math.min(1, x)); return Math.round(255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055)).toString(16).padStart(2, '0'); };
    return '#' + v.map(hex).join('');
  }

  /** How far apart two #rrggbb colours are in lightness, as WCAG counts it: 1 to 21. */
  function contrast(a, b) {
    const lum = (hex) => {
      const n = parseInt(hex.slice(1), 16), f = (x) => { x /= 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
      return 0.2126 * f(n >> 16) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255);
    };
    const x = lum(a), y = lum(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }

  const INK = '#10161a', PAPER = '#ffffff';
  // neighbours in the list are 150 degrees apart, so the first few states of a program differ most
  const STATE_HUES = Array.from({ length: 12 }, (_, i) => (150 + i * 150) % 360);
  const STATE_TIERS = [{ l: 0.66, c: 0.15, ink: INK }, { l: 0.84, c: 0.09, ink: INK }, { l: 0.46, c: 0.13, ink: PAPER }];
  /** The colours of the states: STATES[i] is { fill, ink }, the same on a light page and a dark one. */
  const STATES = STATE_TIERS.flatMap((t) => STATE_HUES.map((h) => ({ fill: oklch(t.l, t.c, h), ink: t.ink })));
  const HALT = { light: { fill: '#1b2320', ink: '#ffffff' }, dark: { fill: '#e3e8e4', ink: '#10161a' } };

  const SYMBOL_HUES = Array.from({ length: 10 }, (_, i) => (25 + i * 108) % 360);
  const symbols = (inkL, inkC, lineL, lineC) => [false, true].flatMap((dashed) => SYMBOL_HUES.map((h) => ({ ink: oklch(inkL, inkC, h), line: oklch(lineL, lineC, h), dashed })));
  /** The colours of the symbols: SYMBOLS.light[i] and SYMBOLS.dark[i] are { ink, line, dashed }. */
  const SYMBOLS = { light: symbols(0.42, 0.14, 0.62, 0.15), dark: symbols(0.86, 0.1, 0.68, 0.14) };

  const moves = (left2, left1, none, right1, right2) => ({ '<': left2, '>': right2, '-': none, L: left2, l: left1, S: none, r: right1, R: right2 });
  /** The colours of the tape moves and the turns: MOVE.light['L'] and so on. */
  const MOVE = {
    light: moves(oklch(0.45, 0.2, 262), oklch(0.57, 0.15, 240), '#5d6963', oklch(0.6, 0.14, 62), oklch(0.52, 0.19, 38)),
    dark: moves(oklch(0.7, 0.17, 258), oklch(0.83, 0.09, 240), '#96a39c', oklch(0.86, 0.11, 80), oklch(0.74, 0.17, 48)),
  };

  /**
   * The graph of a parsed program:
   *   nodes    a node for each state, { name, s, rows }, and one more, { halt: true }, if a row halts;
   *            `rows` are the rows of the state, and for halt the rows that halt
   *   edges    { a, b, rows }: every row from state a to state b, as one edge; a === b is a loop
   *   rowEdge  the edge of each row
   *   simple   the graph is too big for a label on every edge: labels show for the edge pointed at
   */
  function graph(prog) {
    const nodes = prog.states.map((name, s) => ({ name, s, rows: [] })), edges = [], at = new Map(), rowEdge = new Int32Array(prog.rows.length);
    const halt = { name: 'halt', s: prog.halt, rows: [], halt: true };
    prog.rows.forEach((r, i) => {
      nodes[r.s].rows.push(i);
      if (r.q === prog.halt) halt.rows.push(i);
      const key = r.s * (prog.halt + 1) + r.q;
      if (!at.has(key)) { at.set(key, edges.length); edges.push({ a: r.s, b: r.q, rows: [] }); }
      rowEdge[i] = at.get(key);
      edges[rowEdge[i]].rows.push(i);
    });
    if (halt.rows.length) nodes.push(halt);
    return { nodes, edges, rowEdge, start: prog.start, simple: nodes.length > SIMPLE.nodes || edges.length > SIMPLE.edges };
  }

  const SIMPLE = { nodes: 24, edges: 48 };
  const LISTED = 4;       // an edge of more rows than this shows how many, not the rows
  // sizes, in units of the layout: a state's name is 0.3 high
  const CHAR = 0.18, NODE_H = 0.62, LABEL_CHAR = 0.15, LABEL_LINE = 0.34;

  /** What a row's label says, as pieces: read, write, move and turn as typed. */
  const rowLabel = (r) => ({ read: r.read, write: r.write, move: '<->'[r.move + 1], turn: r.draw === 9 ? '.' : { 2: 'L', 1: 'l', 0: 'S', '-1': 'r', '-2': 'R' }[r.draw] });
  /** How many characters wide a row's label is: the two symbols, an arrow, the move and the turn. */
  const rowWidth = (r) => r.read.length + r.write.length + 6.5;

  /** The size of the box that lists `rows` of the program, at most `most` of them and then a count of the rest. */
  function labelSize(prog, rows, most = LISTED) {
    if (rows.length > most) return { w: (String(rows.length).length + 5) * LABEL_CHAR + 0.2, h: LABEL_LINE + 0.08, count: true };
    return { w: Math.max(...rows.map((i) => rowWidth(prog.rows[i]))) * LABEL_CHAR + 0.16, h: rows.length * LABEL_LINE + 0.08, count: false };
  }

  /**
   * Where the graph's nodes and labels go. A spring pulls the two ends of an edge together, everything
   * pushes everything else away, and boxes that overlap are moved apart. Unless the graph is `simple`,
   * an edge's label is a box of its own halfway along it, so labels keep clear of each other too.
   *
   *   nodes[i]   { x, y, w, h } for g.nodes[i]
   *   labels[j]  { x, y, w, h, count } for g.edges[j], or null in a simple graph
   *   step(n)    moves everything n times more; true once it has settled
   *   box()      { x0, y0, x1, y1 } round it all
   *
   * `prev`, a layout of an earlier graph, leaves what it also had where it was, so a graph being edited
   * does not jump about.
   */
  function layout(g, prog, prev) {
    const n = g.nodes.length, simple = g.simple, bodies = [], links = [];
    const old = new Map();
    if (prev) for (const b of prev.bodies) old.set(b.key, b);
    let fresh = 0;
    const R = Math.max(1.3, n * (simple ? 0.3 : 0.5));
    g.nodes.forEach((node, i) => {
      const key = 'n ' + node.name, was = old.get(key), a = Math.PI + 2 * Math.PI * i / n;
      const b = { key, x: 1.5 * R * Math.cos(a), y: R * Math.sin(a), w: Math.max(0.8, node.name.length * CHAR + 0.4), h: NODE_H };
      if (was) { b.x = was.x; b.y = was.y; } else fresh++;
      bodies.push(b);
    });
    const index = new Map(g.nodes.map((node, i) => [node.s, i]));
    const degree = new Float64Array(n);
    for (const e of g.edges) if (e.a !== e.b) { degree[index.get(e.a)]++; degree[index.get(e.b)]++; }
    const labels = g.edges.map((e) => {
      const a = bodies[index.get(e.a)], b = bodies[index.get(e.b)];
      if (simple) { if (a !== b) links.push([a, b, 1.5 + (a.w + b.w) / 4, 1 / Math.sqrt(Math.max(degree[index.get(e.a)], degree[index.get(e.b)]))]); return null; }
      const key = `e ${g.nodes[index.get(e.a)].name} ${g.nodes[index.get(e.b)].name}`, was = old.get(key);
      const l = { key, ...labelSize(prog, e.rows) };
      if (was) { l.x = was.x; l.y = was.y; if (was.w !== l.w || was.h !== l.h) fresh++; } else {
        fresh++;
        if (a === b) { const d = Math.hypot(a.x, a.y) || 1; l.x = a.x + a.x / d * 1.2 + 0.01; l.y = a.y + a.y / d * 1.2 - 1.2 * (d === 1 && !a.x); }
        // to the right of the way the edge goes, so the edge back the other way starts on the other side
        else { l.x = (a.x + b.x) / 2 - (b.y - a.y) * 0.15; l.y = (a.y + b.y) / 2 + (b.x - a.x) * 0.15; }
      }
      const reach = (body) => 0.2 + Math.min(body.w, body.h) / 2 + Math.min(l.w, l.h) / 2 + (body.w + l.w) / 10;
      links.push([a, l, reach(a), 1]);
      if (a !== b) links.push([l, b, reach(b), 1]);
      bodies.push(l);
      return l;
    });
    // room for the arrow that points into the start state: a box that keeps to its left, and what pushes
    // the box pushes the state
    const first = bodies[index.get(g.start)], arrow = { key: 'start', x: 0, y: 0, w: 0.4, h: 0.3 };
    const hold = () => { arrow.x = first.x - first.w / 2 - 0.26; arrow.y = first.y; };
    hold();
    bodies.push(arrow);

    const m = bodies.length, fx = new Float64Array(m), fy = new Float64Array(m);
    const cold = !prev || fresh >= m - 1, total = fresh === 0 ? 0 : cold ? 320 : 120, heat = cold ? 1 : 0.3;
    const PUSH = simple ? 1.6 : 0.25, GAP = simple ? 0.5 : 0.12;
    const linked = links.map(([a, b, len, pull]) => [bodies.indexOf(a), bodies.indexOf(b), len, pull]);
    let done = 0;

    function once(temp) {
      fx.fill(0); fy.fill(0);
      for (let i = 0; i < m; i++) {
        const a = bodies[i];
        for (let j = i + 1; j < m; j++) {
          const b = bodies[j];
          if (b === arrow && a === first) continue;
          let dx = b.x - a.x, dy = b.y - a.y;
          if (!dx && !dy) { dx = 0.01 * (1 + (i % 3)); dy = 0.01 * (1 + (j % 5)); }
          const d2 = dx * dx + dy * dy, d = Math.sqrt(d2);
          const f = PUSH / d2;
          let px = dx / d * f, py = dy / d * f;
          // boxes that overlap, or nearly: apart along the way that takes less
          const ox = (a.w + b.w) / 2 + GAP - Math.abs(dx), oy = (a.h + b.h) / 2 + GAP - Math.abs(dy);
          if (ox > 0 && oy > 0) { if (ox < oy) px += Math.sign(dx) * ox * 2; else py += Math.sign(dy || 1) * oy * 2; }
          fx[i] -= px; fy[i] -= py; fx[j] += px; fy[j] += py;
        }
      }
      for (const [i, j, len, pull] of linked) {
        const a = bodies[i], b = bodies[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01, f = (d - len) * 0.9 * pull / d;
        fx[i] += dx * f; fy[i] += dy * f; fx[j] -= dx * f; fy[j] -= dy * f;
      }
      fx[index.get(g.start)] += fx[m - 1]; fy[index.get(g.start)] += fy[m - 1];
      for (let i = 0; i < m - 1; i++) {
        const b = bodies[i];
        // wider than tall, as the panel is
        fx[i] -= b.x * 0.03; fy[i] -= b.y * 0.09;
        const f = Math.hypot(fx[i], fy[i]), cap = 0.6 * temp;
        if (f > 1e-9) { const s = Math.min(f * 0.25, cap) / f; b.x += fx[i] * s; b.y += fy[i] * s; }
      }
      hold();
    }
    /** Moves apart, and no more than apart, the boxes that still overlap. */
    function separate() {
      for (let pass = 0, moved = true; moved && pass < 100; pass++) {
        moved = false;
        for (let i = 0; i < m; i++) {
          for (let j = i + 1; j < m; j++) {
            const a = bodies[i], b = bodies[j] === arrow ? first : bodies[j], dx = bodies[j].x - a.x, dy = bodies[j].y - a.y;
            const ox = (a.w + bodies[j].w) / 2 + 0.05 - Math.abs(dx), oy = (a.h + bodies[j].h) / 2 + 0.05 - Math.abs(dy);
            if (a === b || ox <= 0 || oy <= 0) continue;
            moved = true;
            if (ox < oy) { const d = Math.sign(dx || 1) * (ox / 2 + 0.01); a.x -= d; b.x += d; } else { const d = Math.sign(dy || 1) * (oy / 2 + 0.01); a.y -= d; b.y += d; }
            hold();
          }
        }
      }
    }

    function step(count) {
      if (done >= total) return true;
      for (; count > 0 && done < total; count--, done++) once(0.03 + heat * (1 - done / total));
      if (done >= total) separate();
      return done >= total;
    }

    function box() {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const b of bodies) { x0 = Math.min(x0, b.x - b.w / 2); x1 = Math.max(x1, b.x + b.w / 2); y0 = Math.min(y0, b.y - b.h / 2); y1 = Math.max(y1, b.y + b.h / 2); }
      return { x0, y0, x1, y1 };
    }

    return { bodies, nodes: bodies.slice(0, n), labels, simple, step, box };
  }

  const api = { tokens, assign, oklch, contrast, STATES, HALT, SYMBOLS, MOVE, SIMPLE, LISTED, CHAR, NODE_H, LABEL_CHAR, LABEL_LINE, graph, rowLabel, rowWidth, labelSize, layout };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.hexmachineGraph = api;
})(typeof self !== 'undefined' ? self : this);
