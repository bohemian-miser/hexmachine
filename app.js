/* The page: program box, tape, canvas, playback, links. */
(function () {
  const { parse, uses, machine, stateName, walk, distinct, wordOf, CAPS } = hexmachine;
  const { plain, pack, unpack } = hexmachineLink;
  const { pixel, blend, fillHexagon } = hexview;
  const EXAMPLES = hexmachineExamples;
  const HEXTURTLE = 'https://bohemian-miser.github.io/hexturtle/';
  const $ = (id) => document.getElementById(id);
  const box = $('program'), mirror = $('mirror'), canvas = $('view'), ctx = canvas.getContext('2d'), cells = $('cells');
  const COLOURS = ['#2f9e6e', '#d9822b', '#4a78d0', '#c2478a', '#8a6fd1', '#3aa7b8', '#b8a12e', '#d2553f'];
  const S3 = Math.sqrt(3);
  const FILL = 0.45;      // how strongly a hexagon is coloured
  const VECTOR = 6000;    // at most this many hexagons are drawn as shapes; more are drawn by setting pixels

  let run = null;      // { prog, m: the machine once it has stopped, path: walk(), distinct, n: hexagons drawn,
                       //   index: hexview.index() of the path, tint: which of COLOURS each hexagon has }
  let t = 0;           // machine steps shown
  let job = 0;         // counts compiles, so a machine still running for an older program gives up
  let marked = -1;     // the row marked in the box
  let tapeFrom = 0;    // the cell at the left of the tape strip
  let cellWidth = 24;  // of the tape strip, in pixels
  let followed = -1;   // where the turtle was when the view last followed it
  let following = false;
  let pixels = null;   // pixelsFor() the canvas
  let playing = false;
  let last = 0;

  // The tables "use" lines have asked for: the rows, or null for one that would not load. A table is a
  // script in tables/ that calls hexmachineTable, so it also loads when the page is opened from a file.
  const tables = {};
  self.hexmachineTable = (name, rows) => { tables[name] = rows; };
  const fetchTable = (name) => new Promise((done) => {
    const script = document.createElement('script');
    script.src = `tables/${name}.js`;
    script.onload = script.onerror = () => { if (!(name in tables)) tables[name] = null; done(); };
    document.head.append(script);
  });

  // centre of hexagon (q, r), flat distance 1 between neighbours; heading 0 points right
  const X = (q, r) => q + r / 2, Y = (q, r) => -r * S3 / 2;
  // the step a heading makes, on the canvas (y down)
  const DX = [0, 1, 2, 3, 4, 5].map((d) => Math.cos(d * Math.PI / 3)), DY = [0, 1, 2, 3, 4, 5].map((d) => -Math.sin(d * Math.PI / 3));
  // handle length of the strand's curve for a turn of 0, 60 or 120 degrees: 0.4 of the distance between the
  // two edge midpoints, at most 0.6 of a hexagon side
  const HANDLE = [0, 1, 2].map((t) => Math.min(0.6 / S3, 0.4 * Math.cos(t * Math.PI / 6)));

  const view = hexview.attach(canvas, { draw, controls: $('zoom') });

  function setProgram(text) {
    box.value = text;
    mirror.textContent = text + '\n';
  }

  function stop() {
    playing = false;
    $('play').textContent = 'Play';
  }

  /** Runs the program in the box. `refit` shows the whole drawing; without it the view stays where the user has put it. */
  function compile(refit) {
    const mine = ++job;
    stop();
    run = null;
    markRow(-1);
    const missing = uses(box.value).filter((name) => !(name in tables));
    if (missing.length) {
      Promise.all(missing.map(fetchTable)).then(() => { if (mine === job) compile(refit); });
      return;
    }
    let m;
    try {
      m = machine(parse(box.value, (name) => tables[name]));
      $('error').textContent = '';
    } catch (err) {
      $('error').textContent = err.message;
      view.draw();
      return;
    }
    // the whole run, a piece at a time so the page stays live
    const more = () => {
      if (mine !== job) return;
      if (!m.run(400000)) {
        $('status').textContent = `running… ${m.steps.toLocaleString()} steps`;
        setTimeout(more);
        return;
      }
      const path = walk(m.turns, m.hexagons);
      const n = m.hexagons, tint = new Uint8Array(n);
      for (let i = 0; i < n; i++) tint[i] = m.by[i] % COLOURS.length;
      run = { prog: m.prog, m, path, distinct: distinct(path, n), n, index: hexview.index(path.q, path.r, n), tint };
      view.frame(hexview.bounds(path.q, path.r, n + 1), refit);
      t = m.steps;
      measure();
      view.draw();
    };
    more();
  }

  /** Sizes the tape strip's cells and the state's name for this machine, and points the hexturtle link at its drawing. */
  function measure() {
    const { prog, m, n } = run;
    $('tape').hidden = false;
    const probe = document.createElement('span');
    probe.textContent = prog.symbols.reduce((a, b) => (b.length > a.length ? b : a));
    cells.replaceChildren(probe);
    cellWidth = Math.ceil(probe.getBoundingClientRect().width) + 14;
    $('state').lastChild.style.minWidth = Math.max(4, ...prog.states.map((s) => s.length)) + 'ch';
    tapeFrom = -prog.head - 1;
    const link = $('turtle');
    link.hidden = n === 0 || n > 20000;
    if (!link.hidden) link.href = HEXTURTLE + '#' + plain(`main = ${wordOf(m.turns, n)}\n`);
  }

  // the corners of a hexagon 1 across, from its centre
  const CX = [0, 1, 2, 3, 4, 5].map((i) => Math.cos(Math.PI / 6 + i * Math.PI / 3) / S3), CY = [0, 1, 2, 3, 4, 5].map((i) => Math.sin(Math.PI / 6 + i * Math.PI / 3) / S3);

  function hexPath(c, cx, cy, k) {
    c.moveTo(cx + k * CX[0], cy + k * CY[0]);
    for (let i = 1; i < 6; i++) c.lineTo(cx + k * CX[i], cy + k * CY[i]);
    c.closePath();
  }

  /** A picture the size of the canvas to set pixels in: { img, data }, data being one number a pixel. Kept between frames. */
  function pixelsFor(c, kept) {
    if (!kept || kept.img.width !== c.width || kept.img.height !== c.height) {
      const img = c.getContext('2d').createImageData(c.width, c.height);
      kept = { img, data: new Uint32Array(img.data.buffer) };
    }
    return kept;
  }

  function draw() {
    const w = canvas.width, h = canvas.height, s = view.s;
    const css = getComputedStyle(document.documentElement), bg = css.getPropertyValue('--bg');
    if (!run) {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      $('status').textContent = '';
      $('tape').hidden = $('turtle').hidden = true;
      markRow(-1);
      return;
    }
    const { m, n, tint } = run, now = m.at(t), upTo = now.drawn;
    const { q, r } = run.path, hd = run.path.h, turns = m.turns;
    if (view.follow && (upTo !== followed || !following)) view.keep(X(q[upTo], r[upTo]), Y(q[upTo], r[upTo]));
    followed = upTo; following = view.follow;
    // canvas pixels per hexagon, and where hexagon (0, 0) is
    const k = view.cam.k * s, ox = view.cam.x * s, oy = view.cam.y * s, half = k / 2;
    const px = (i) => ox + k * X(q[i], r[i]), py = (i) => oy + k * Y(q[i], r[i]);
    // the hexagons in sight, and one more all round, in the order they were drawn
    const count = run.index.visible(-ox / k - 1, -oy / k - 1, (w - ox) / k + 1, (h - oy) / k + 1, upTo), vis = run.index.list;
    if (k > 3 && count <= VECTOR) {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      // hexagons, coloured by the state that drew them
      ctx.globalAlpha = FILL;
      for (let j = 0; j < count; j++) {
        const i = vis[j];
        ctx.fillStyle = COLOURS[tint[i]];
        ctx.beginPath();
        hexPath(ctx, px(i), py(i), k);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      // their outlines
      if (k > 10 * s) {
        ctx.strokeStyle = bg;
        ctx.lineWidth = s;
        for (let j = 0; j < count;) {
          ctx.beginPath();
          for (const end = Math.min(count, j + 200); j < end; j++) hexPath(ctx, px(vis[j]), py(vis[j]), k);
          ctx.stroke();
        }
      }
      // the strand. In each hexagon it runs from the middle of the edge it came in by to the middle of the edge
      // it leaves by, square to both, so it carries on smoothly into the next hexagon.
      ctx.strokeStyle = css.getPropertyValue('--path');
      ctx.lineWidth = Math.max(1, Math.min(2.5 * s, k * 0.18));
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      let before = -2, open = 0;
      for (let j = 0; j < count; j++) {
        const i = vis[j], a = hd[i], b = hd[i + 1], cx = px(i), cy = py(i);
        if (i !== before + 1 || open === 200) {
          if (open) ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(cx - half * DX[a], cy - half * DY[a]);
          open = 0;
        }
        before = i; open++;
        const x1 = cx + half * DX[b], y1 = cy + half * DY[b];
        if (a === b) { ctx.lineTo(x1, y1); continue; }
        const d = k * HANDLE[Math.abs(turns[i])];
        ctx.bezierCurveTo(cx + (d - half) * DX[a], cy + (d - half) * DY[a], x1 - d * DX[b], y1 - d * DY[b], x1, y1);
      }
      if (open) ctx.stroke();
    } else {
      // hexagons too small, or too many, to draw as shapes: set their pixels. Flat hexagons while they are more
      // than 3 pixels across, with the strand one pixel wide; smaller than that the strand alone, in the
      // state's colour, down to one pixel a hexagon.
      const { img, data } = pixels = pixelsFor(canvas, pixels);
      data.fill(pixel(bg));
      const big = k > 3, ink = pixel(css.getPropertyValue('--path')), plain = COLOURS.map((c) => pixel(c));
      if (big) {
        const flat = COLOURS.map((c) => blend(c, bg, FILL));
        for (let j = 0; j < count; j++) fillHexagon(data, w, h, px(vis[j]), py(vis[j]), k, flat[tint[vis[j]]]);
      }
      // the strand's pixels: along the straight line from the edge it comes in by towards the edge it leaves by.
      // The next hexagon starts where this one stops.
      const steps = Math.ceil(k);
      for (let j = 0; j < count; j++) {
        const i = vis[j], cx = px(i), cy = py(i), colour = big ? ink : plain[tint[i]];
        if (k < 1) {
          const x = Math.round(cx), y = Math.round(cy);
          if (x >= 0 && x < w && y >= 0 && y < h) data[y * w + x] = colour;
          continue;
        }
        const x0 = cx - half * DX[hd[i]], y0 = cy - half * DY[hd[i]], dx = (cx + half * DX[hd[i + 1]] - x0) / steps, dy = (cy + half * DY[hd[i + 1]] - y0) / steps;
        for (let t = 0; t < steps; t++) {
          const x = Math.round(x0 + dx * t), y = Math.round(y0 + dy * t);
          if (x >= 0 && x < w && y >= 0 && y < h) data[y * w + x] = colour;
        }
      }
      ctx.putImageData(img, 0, 0);
    }
    // the turtle, at the end of the strand: on the edge it is about to cross
    const a = -hd[upTo] * Math.PI / 3;
    ctx.fillStyle = css.getPropertyValue('--accent');
    ctx.beginPath();
    const tx = px(upTo) - half * DX[hd[upTo]], ty = py(upTo) - half * DY[hd[upTo]], size = Math.max(5 * s, k * 0.35);
    ctx.moveTo(tx + size * Math.cos(a), ty + size * Math.sin(a));
    ctx.lineTo(tx + size * 0.6 * Math.cos(a + 2.5), ty + size * 0.6 * Math.sin(a + 2.5));
    ctx.lineTo(tx + size * 0.6 * Math.cos(a - 2.5), ty + size * 0.6 * Math.sin(a - 2.5));
    ctx.closePath();
    ctx.fill();

    showTape(now);
    markRow(now.row);
    const of = (shown, all, what) => `${shown < all ? shown.toLocaleString() + ' of ' : ''}${all.toLocaleString()} ${what}`;
    const end = m.end.kind === 'halt' ? 'halted' : m.end.kind === 'stuck' ? `no row for (${m.end.state}, ${m.end.symbol})` : `stopped at the cap of ${CAPS[m.end.what].toLocaleString()} ${m.end.what}`;
    $('status').textContent = [of(t, m.steps, 'steps'), of(upTo, n, 'hexagons'), `${run.distinct.toLocaleString()} distinct`, `${(m.hi - m.lo + 1).toLocaleString()} tape cells`, end,
      ...(n ? [run.path.closed ? 'closes' : 'does not close'] : [])].join(' · ');
  }

  /** The state, and the cells around the head. The strip moves only when the head would leave it. */
  function showTape(now) {
    const { prog } = run, halted = now.state === prog.halt;
    $('tape').hidden = false;
    $('state').firstChild.style.background = halted ? '' : COLOURS[now.state % COLOURS.length];
    $('state').lastChild.textContent = stateName(prog, now.state);
    const count = Math.max(3, Math.floor(cells.clientWidth / cellWidth));
    if (now.head < tapeFrom) tapeFrom = now.head;
    if (now.head > tapeFrom + count - 1) tapeFrom = now.head - count + 1;
    const out = [];
    for (let c = tapeFrom; c < tapeFrom + count + 1; c++) {
      const x = now.read(c), cell = document.createElement('span');
      cell.textContent = prog.symbols[x];
      cell.style.width = cellWidth + 'px';
      cell.className = (c === now.head ? 'head' : '') + (x === 0 ? ' blank' : '');
      out.push(cell);
    }
    cells.replaceChildren(...out);
  }

  /** Marks row `index` of the table in the box; -1 for none. */
  function markRow(index) {
    if (index === marked) return;
    marked = index;
    for (const m of mirror.querySelectorAll('i')) m.remove();
    if (index < 0) return;
    placeMirror();
    const row = run.prog.rows[index], text = mirror.firstChild, at = mirror.getBoundingClientRect(), range = document.createRange();
    range.setStart(text, row.from);
    range.setEnd(text, row.to);
    for (const c of range.getClientRects()) {
      const m = document.createElement('i');
      m.style.cssText = `left:${c.left - at.left + mirror.scrollLeft}px;top:${c.top - at.top + mirror.scrollTop}px;width:${c.width}px;height:${c.height}px`;
      mirror.append(m);
    }
  }

  /** Lays the mirror over the text area of the box. */
  function placeMirror() {
    const st = mirror.style;
    st.left = box.offsetLeft + box.clientLeft + 'px';
    st.top = box.offsetTop + box.clientTop + 'px';
    st.width = box.clientWidth + 'px';
    st.height = box.clientHeight + 'px';
    mirror.scrollTop = box.scrollTop;
    mirror.scrollLeft = box.scrollLeft;
  }

  box.onscroll = placeMirror;
  // the box changed size, so its lines may wrap differently: lay the mirror and the mark out again
  new ResizeObserver(() => { placeMirror(); const row = marked; markRow(-1); if (run) markRow(row); }).observe(box);

  function tick(time) {
    if (!playing || !run) return;
    const rate = Math.pow(10, 0.3 + Number($('speed').value) / 20);   // machine steps a second
    const add = Math.max(1, Math.round((time - last) / 1000 * rate));
    if ((time - last) / 1000 * rate >= 1) { t = Math.min(run.m.steps, t + add); last = time; view.draw(); }
    if (t >= run.m.steps) { stop(); return; }
    requestAnimationFrame(tick);
  }

  $('play').onclick = () => {
    if (!run) return;
    playing = !playing;
    $('play').textContent = playing ? 'Pause' : 'Play';
    if (playing) { if (t >= run.m.steps) t = 0; last = performance.now(); requestAnimationFrame(tick); }
  };
  $('step').onclick = () => { if (run) { stop(); t = t >= run.m.steps ? 1 : t + 1; view.draw(); } };
  $('end').onclick = () => { if (run) { stop(); t = run.m.steps; view.draw(); } };
  $('reset').onclick = () => { stop(); t = 0; view.draw(); };
  $('share').onclick = async () => {
    location.hash = await pack(box.value);
    try { await navigator.clipboard.writeText(location.href); $('share').textContent = 'Copied'; } catch { $('share').textContent = 'Link is in the address bar'; }
    setTimeout(() => { $('share').textContent = 'Copy link'; }, 1500);
  };
  for (const name of Object.keys(EXAMPLES)) $('examples').add(new Option(name, name));
  $('examples').onchange = (e) => { if (e.target.value) { setProgram(EXAMPLES[e.target.value]); compile(true); } e.target.value = ''; };
  let timer = 0;
  box.oninput = () => { mirror.textContent = box.value + '\n'; markRow(-1); stop(); clearTimeout(timer); timer = setTimeout(compile, 250); };
  window.onhashchange = load;
  matchMedia('(prefers-color-scheme: dark)').onchange = () => view.draw();

  async function load() {
    let text = null;
    if (location.hash.length > 1) { try { text = await unpack(location.hash.slice(1)); } catch { text = null; } }
    setProgram(text ?? EXAMPLES['Terdragon from a ternary counter']);
    compile(true);
  }
  load();
})();
