/**
 * The graph of a machine on a canvas: graph.js lays it out, view.js moves the camera.
 *
 * Edges are drawn in the colour of the state they leave. An edge runs through its label; in a graph too
 * big for that (graph.js calls it simple) the label shows only for the edge pointed at or just taken,
 * beside it and at a size that can be read however far out the camera is.
 */
(function (root) {
  const { graph, layout, rowLabel, rowWidth, LABEL_LINE } = root.hexmachineGraph;
  const NATURAL = 46;   // pixels a unit at most when the graph is fitted: a state's name 14 pixels high
  const MARGIN = 0.45;  // units of room round a fitted graph
  const CAP = 500;      // states; a graph of more is not drawn
  const SHOWN = 8;      // rows in the label beside an edge
  const FONT = 'ui-monospace, monospace';

  /**
   * opts: { controls, paint, hover(rows), pick(rows) }
   *   paint    the page's colours: state(name), symbol(name), move(letter), halt, and panel, fg, muted, line
   *   hover    called with the rows of the node or edge under the pointer, or null
   *   pick     called with them when it is clicked
   * Returns { show(prog, fresh), light(state, row), mark(rows), draw() }:
   *   show     draws a program's graph; `fresh` lays it out anew and fits it, otherwise what was already there stays put
   *   light    the state the machine is in and the row that just fired, or -1
   *   mark     rows of the program whose edges are to stand out, or null
   */
  function attach(canvas, opts) {
    const ctx = canvas.getContext('2d'), paint = opts.paint;
    let prog = null, g = null, lay = null, shapes = [], index = null;
    let lit = { state: -1, row: -1 }, marked = null, over = null, ticking = false, sized = '';
    const view = root.hexview.attach(canvas, { draw, controls: opts.controls });

    function show(p, fresh) {
      if (p.states.length > CAP) { prog = p; g = lay = null; view.draw(); return; }
      prog = p; g = graph(p);
      lay = layout(g, p, fresh ? null : lay);
      index = new Map(g.nodes.map((node, i) => [node.s, i]));
      over = null;
      if (fresh) { lit = { state: -1, row: -1 }; marked = null; }
      settle(fresh);
    }

    /** Lets the layout move for a few milliseconds of each frame until it is still. */
    function settle(fresh) {
      const done = lay.step(fresh ? 40 : 0);
      place();
      frame(fresh);
      view.draw();
      if (done || ticking) return;
      ticking = true;
      const mine = lay, tick = () => {
        ticking = false;
        if (lay !== mine) { settle(false); return; }
        const until = performance.now() + 8;
        let still = false;
        while (!still && performance.now() < until) still = lay.step(4);
        place();
        frame(false);
        view.draw();
        if (!still) { ticking = true; requestAnimationFrame(tick); }
      };
      requestAnimationFrame(tick);
    }

    /** Tells the camera where the graph is: its box, or a bigger one if fitting the box would make it huge. */
    function frame(refit) {
      // view.js leaves a margin of hexview.PAD round the box, more than a graph wants
      const b = lay.box(), cut = 2 * (root.hexview.PAD - MARGIN);
      const w = Math.max(b.x1 - b.x0 - cut, (canvas.clientWidth || 300) / NATURAL - 2 * root.hexview.PAD), h = Math.max(b.y1 - b.y0 - cut, (canvas.clientHeight || 200) / NATURAL - 2 * root.hexview.PAD);
      const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
      view.frame({ x0: cx - w / 2, x1: cx + w / 2, y0: cy - h / 2, y1: cy + h / 2 }, refit);
      sized = canvas.clientWidth + ' ' + canvas.clientHeight;
    }

    const inside = (b, x, y, pad = 0) => Math.abs(x - b.x) <= b.w / 2 + pad && Math.abs(y - b.y) <= b.h / 2 + pad;

    /** The line of each edge: points from the edge of one node to the edge of the other, through `via`. */
    function place() {
      let cx = 0, cy = 0;
      for (const b of lay.nodes) { cx += b.x / lay.nodes.length; cy += b.y / lay.nodes.length; }
      shapes = g.edges.map((e, j) => {
        const A = lay.nodes[index.get(e.a)], B = lay.nodes[index.get(e.b)], label = lay.labels[j], loop = A === B;
        let via = label, at;
        if (!via && loop) { const d = Math.hypot(A.x - cx, A.y - cy); via = d > 0.01 ? { x: A.x + (A.x - cx) / d * 0.8, y: A.y + (A.y - cy) / d * 0.8 } : { x: A.x, y: A.y - 0.8 }; }
        if (!via) { const dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy) || 1, k = Math.min(0.5, 0.1 * d) / d; via = { x: (A.x + B.x) / 2 - dy * k, y: (A.y + B.y) / 2 + dx * k }; }
        if (loop) {
          const dx = via.x - A.x, dy = via.y - A.y, s = (label ? Math.max(label.w, label.h) * 0.5 + 0.25 : 0.4) / (Math.hypot(dx, dy) || 1);
          const mx = via.x + dx / 3, my = via.y + dy / 3, c1 = { x: mx - dy * s, y: my + dx * s }, c2 = { x: mx + dy * s, y: my - dx * s };
          at = (t) => { const u = 1 - t, a = u * u * u + t * t * t, b = 3 * u * u * t, c = 3 * u * t * t; return { x: a * A.x + b * c1.x + c * c2.x, y: a * A.y + b * c1.y + c * c2.y }; };
        } else {
          const c = { x: 2 * via.x - (A.x + B.x) / 2, y: 2 * via.y - (A.y + B.y) / 2 };
          at = (t) => { const u = 1 - t; return { x: u * u * A.x + 2 * u * t * c.x + t * t * B.x, y: u * u * A.y + 2 * u * t * c.y + t * t * B.y }; };
        }
        // from where it leaves A to where it meets B
        const cut = (body, t0, t1) => { for (let i = 0; i < 12; i++) { const t = (t0 + t1) / 2, p = at(t); if (inside(body, p.x, p.y, 0.03)) t0 = t; else t1 = t; } return t1; };
        const from = cut(A, 0, 0.5), to = cut(B, 1, 0.5), pts = [];
        for (let i = 0; i <= 24; i++) pts.push(at(from + (to - from) * i / 24));
        return { e, j, A, B, via, label, pts };
      });
    }

    const rowsOf = (hit) => (hit ? (hit.node >= 0 ? g.nodes[hit.node].rows : g.edges[hit.edge].rows) : null);

    /** The node or edge at a point of the graph, within `reach` of an edge's line: { node } or { edge }, or null. */
    function hitAt(x, y, reach) {
      for (let i = lay.nodes.length - 1; i >= 0; i--) if (inside(lay.nodes[i], x, y)) return { node: i, edge: -1 };
      for (const sh of shapes) if (sh.label && inside(sh.label, x, y)) return { node: -1, edge: sh.j };
      let best = null, near = reach * reach;
      for (const sh of shapes) {
        for (let i = 1; i < sh.pts.length; i++) {
          const a = sh.pts[i - 1], b = sh.pts[i], dx = b.x - a.x, dy = b.y - a.y;
          const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
          const d = (x - a.x - t * dx) ** 2 + (y - a.y - t * dy) ** 2;
          if (d < near) { near = d; best = { node: -1, edge: sh.j }; }
        }
      }
      return best;
    }

    function draw(v) {
      const s = v.s, k = v.cam.k * s, X = (x) => (x * v.cam.k + v.cam.x) * s, Y = (y) => (y * v.cam.k + v.cam.y) * s;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (!g) { if (prog) text(`${prog.states.length.toLocaleString()} states: too many to draw`, canvas.width / 2, canvas.height / 2, 13 * s, paint.muted(), 'center'); return; }
      if (sized !== canvas.clientWidth + ' ' + canvas.clientHeight) frame(false);
      const colour = (node) => (node.halt ? paint.halt() : paint.state(node.name));
      const wanted = new Set();   // edges that stand out
      if (marked) for (const r of marked) wanted.add(g.rowEdge[r]);
      if (over) for (const r of rowsOf(over)) wanted.add(g.rowEdge[r]);
      const litEdge = lit.row >= 0 && lit.row < g.rowEdge.length ? g.rowEdge[lit.row] : -1;

      ctx.lineJoin = ctx.lineCap = 'round';
      const stroke = (sh, width, style) => {
        ctx.strokeStyle = style; ctx.lineWidth = width;
        ctx.beginPath();
        sh.pts.forEach((p, i) => (i ? ctx.lineTo(X(p.x), Y(p.y)) : ctx.moveTo(X(p.x), Y(p.y))));
        ctx.stroke();
        // the arrowhead
        const n = sh.pts.length, tip = sh.pts[n - 1], back = sh.pts[n - 3], a = Math.atan2(tip.y - back.y, tip.x - back.x), size = Math.max(4 * s, Math.min(0.17 * k, 9 * s)) + width;
        ctx.fillStyle = style;
        ctx.beginPath();
        ctx.moveTo(X(tip.x), Y(tip.y));
        ctx.lineTo(X(tip.x) - size * Math.cos(a - 0.45), Y(tip.y) - size * Math.sin(a - 0.45));
        ctx.lineTo(X(tip.x) - size * Math.cos(a + 0.45), Y(tip.y) - size * Math.sin(a + 0.45));
        ctx.closePath();
        ctx.fill();
      };
      const width = (sh) => (g.simple ? Math.min(3, 0.8 + 0.45 * Math.log2(sh.e.rows.length)) : 1.6) * s;
      ctx.globalAlpha = g.simple ? 0.55 : 0.9;
      for (const sh of shapes) stroke(sh, width(sh), colour(g.nodes[index.get(sh.e.a)]).fill);
      ctx.globalAlpha = 1;
      for (const sh of shapes) {
        if (sh.j !== litEdge && !wanted.has(sh.j)) continue;
        stroke(sh, width(sh) + (sh.j === litEdge ? 4.5 : 3) * s, paint.fg());
        stroke(sh, width(sh) + 0.6 * s, colour(g.nodes[index.get(sh.e.a)]).fill);
      }

      // labels that have a place in the layout
      const size = LABEL_LINE * 0.7 * k;
      for (const sh of shapes) {
        const l = sh.label;
        if (!l) continue;
        const x = X(l.x - l.w / 2), y = Y(l.y - l.h / 2), on = sh.j === litEdge || wanted.has(sh.j);
        box(x, y, l.w * k, l.h * k, 0.08 * k, paint.panel(), on ? paint.fg() : paint.line(), (on ? 1.6 : 1) * s);
        if (size < 4.5 * s) continue;
        if (l.count) { text(`${sh.e.rows.length} rows`, X(l.x), Y(l.y), size, paint.muted(), 'center'); continue; }
        sh.e.rows.forEach((r, i) => row(prog.rows[r], x + 0.08 * k, y + (0.04 + (i + 0.5) * LABEL_LINE) * k, size, r === lit.row, l.w * k - 0.16 * k));
      }

      // nodes
      const name = 0.3 * k;
      g.nodes.forEach((node, i) => {
        const b = lay.nodes[i], c = colour(node), x = X(b.x - b.w / 2), y = Y(b.y - b.h / 2), w = b.w * k, h = b.h * k;
        if (node.s === g.start) {
          // an arrow into the start state
          ctx.strokeStyle = ctx.fillStyle = paint.fg(); ctx.lineWidth = Math.max(1.5 * s, 0.05 * k);
          ctx.beginPath(); ctx.moveTo(x - 0.42 * k, Y(b.y)); ctx.lineTo(x - 0.16 * k, Y(b.y)); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(x - 0.04 * k, Y(b.y)); ctx.lineTo(x - 0.2 * k, Y(b.y) - 0.1 * k); ctx.lineTo(x - 0.2 * k, Y(b.y) + 0.1 * k); ctx.closePath(); ctx.fill();
        }
        box(x, y, w, h, h / 2, c.fill, null, 0);
        if (node.halt) box(x - 0.07 * k, y - 0.07 * k, w + 0.14 * k, h + 0.14 * k, h / 2 + 0.07 * k, null, c.fill, Math.max(s, 0.03 * k));
        if (node.s === lit.state || (over && over.node === i)) box(x - 0.1 * k, y - 0.1 * k, w + 0.2 * k, h + 0.2 * k, h / 2 + 0.1 * k, null, paint.fg(), (node.s === lit.state ? 2.6 : 1.6) * s);
        if (name >= 5 * s) text(node.name, X(b.x), Y(b.y), name, c.ink, 'center');
      });

      // beside the edge pointed at, its rows, if its label does not list them or is too small to read;
      // beside the edge just taken, the row that fired, if no label shows it
      const edge = over && over.edge >= 0 ? shapes[over.edge] : null;
      if (edge && !(edge.label && !edge.label.count && size >= 9 * s)) tag(edge.e.rows, over.edge === litEdge ? lit.row : -1, X(edge.via.x), Y(edge.via.y));
      else if (!edge && litEdge >= 0 && !(shapes[litEdge].label && !shapes[litEdge].label.count)) tag([lit.row], -1, X(shapes[litEdge].via.x), Y(shapes[litEdge].via.y));
      if (over && over.node >= 0 && name < 9 * s) {
        const b = lay.nodes[over.node], c = colour(g.nodes[over.node]), px = 12 * s, w = (g.nodes[over.node].name.length * 0.6 + 1.2) * px;
        const x = Math.max(2 * s, Math.min(canvas.width - w - 2 * s, X(b.x) - w / 2)), y = Math.max(2 * s, Y(b.y - b.h / 2) - 24 * s);
        box(x, y, w, 20 * s, 10 * s, c.fill, paint.fg(), s);
        text(g.nodes[over.node].name, x + w / 2, y + 10 * s, px, c.ink, 'center');
      }

      /** Rows listed in a box at a point of the canvas, at a size to read: the row that fired first. */
      function tag(rows, fired, x, y) {
        const list = rows.includes(fired) ? [fired, ...rows.filter((r) => r !== fired)] : rows, shown = list.slice(0, rows.length > SHOWN ? SHOWN - 1 : SHOWN);
        const px = 11 * s, line = 16 * s, more = rows.length - shown.length;
        const w = (Math.max(...shown.map((r) => rowWidth(prog.rows[r])), more ? 9 : 0) * 0.62 + 0.8) * px, h = (shown.length + (more ? 1 : 0)) * line + 6 * s;
        x = Math.max(2 * s, Math.min(canvas.width - w - 2 * s, x + 10 * s)); y = Math.max(2 * s, Math.min(canvas.height - h - 2 * s, y + 10 * s));
        box(x, y, w, h, 4 * s, paint.panel(), paint.fg(), s);
        shown.forEach((r, i) => row(prog.rows[r], x + 0.4 * px, y + 3 * s + (i + 0.5) * line, px, r === fired, w - 0.8 * px));
        if (more) text(`+${more} more`, x + 0.4 * px + 0.3 * px, y + 3 * s + (shown.length + 0.5) * line, px, paint.muted(), 'left');
      }

      /** One row of a label, its left end at x and its middle at y, in letters `px` high. */
      function row(r, x, y, px, fired, wide) {
        const cw = px * 0.62, l = rowLabel(r);
        if (fired) { ctx.globalAlpha = 0.22; box(x, y - px * 0.72, wide, px * 1.44, 3 * s, paint.fg(), null, 0); ctx.globalAlpha = 1; }
        const chip = (word, at) => {
          const c = word === '*' ? null : paint.symbol(word);
          if (c && c.line) { ctx.setLineDash(c.dashed ? [2.5 * s, 2 * s] : []); box(at - 0.22 * cw, y - px * 0.66, (word.length + 0.44) * cw, px * 1.32, 0.25 * px, null, c.line, Math.max(s, px * 0.08)); ctx.setLineDash([]); }
          text(word, at, y, px, c ? c.ink : paint.muted(), 'left');
        };
        let at = x + 0.5 * cw;
        chip(l.read, at); at += (l.read.length + 0.5) * cw;
        text('→', at + 0.5 * cw, y, px, paint.muted(), 'center'); at += 1.5 * cw;
        chip(l.write, at); at += (l.write.length + 1) * cw;
        text(l.move, at, y, px, paint.move(l.move), 'left', true); at += 1.5 * cw;
        text(l.turn, at, y, px, paint.move(l.turn), 'left', true);
      }

      function text(word, x, y, px, style, align, heavy) {
        ctx.font = `${heavy ? '700 ' : ''}${px}px ${FONT}`;
        ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillStyle = style;
        ctx.fillText(word, x, y + px * 0.04);
      }

      function box(x, y, w, h, r, fill, line, lineWidth) {
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
        if (fill) { ctx.fillStyle = fill; ctx.fill(); }
        if (line) { ctx.strokeStyle = line; ctx.lineWidth = lineWidth; ctx.stroke(); }
      }
    }

    // the pointer: what is under it stands out, and a click that is not a drag picks it
    let down = null;
    const under = (e) => { const p = view.at(e.clientX, e.clientY); return g && lay ? hitAt(p.x, p.y, 7 / view.cam.k) : null; };
    const point = (hit) => {
      if ((hit && hit.node) === (over && over.node) && (hit && hit.edge) === (over && over.edge)) return;
      over = hit;
      canvas.style.cursor = hit ? 'pointer' : '';
      opts.hover(rowsOf(hit));
      view.draw();
    };
    canvas.addEventListener('pointermove', (e) => { if (!e.buttons) point(under(e)); });
    canvas.addEventListener('pointerleave', () => point(null));
    canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
    canvas.addEventListener('pointerup', (e) => {
      const still = down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 4;
      down = null;
      if (!still) return;
      const hit = under(e);
      point(hit);
      if (hit) opts.pick(rowsOf(hit));
    });

    return {
      show,
      light(state, row) { if (state === lit.state && row === lit.row) return; lit = { state, row }; view.draw(); },
      mark(rows) { marked = rows; view.draw(); },
      draw: () => view.draw(),
      fit: () => view.fit(),
    };
  }

  root.hexmachineGraphView = { attach };
})(typeof self !== 'undefined' ? self : this);
