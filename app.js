/* The page: program box, tape, canvas, playback, links. */
(function () {
  const { parse, machine, stateName, walk, distinct, wordOf, CAPS } = hexmachine;
  const EXAMPLES = hexmachineExamples;
  const HEXTURTLE = 'https://bohemian-miser.github.io/hexturtle/';
  const $ = (id) => document.getElementById(id);
  const box = $('program'), mirror = $('mirror'), canvas = $('view'), ctx = canvas.getContext('2d'), cells = $('cells');
  const COLOURS = ['#2f9e6e', '#d9822b', '#4a78d0', '#c2478a', '#8a6fd1', '#3aa7b8', '#b8a12e', '#d2553f'];
  // the same colours as canvas pixels: bytes R G B A in memory order
  const PIXELS = COLOURS.map((c) => new Uint32Array(new Uint8Array([1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)).concat(255)).buffer)[0]);
  const S3 = Math.sqrt(3);

  let run = null;      // { prog, m: the machine once it has stopped, path: walk(), distinct, n: hexagons drawn }
  let t = 0;           // machine steps shown
  let job = 0;         // counts compiles, so a machine still running for an older program gives up
  let marked = -1;     // the row marked in the box
  let tapeFrom = 0;    // the cell at the left of the tape strip
  let cellWidth = 24;  // of the tape strip, in pixels
  let playing = false;
  let last = 0;

  const encode = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const decode = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));

  // centre of hexagon (q, r), flat distance 1 between neighbours; heading 0 points right
  const X = (q, r) => q + r / 2, Y = (q, r) => -r * S3 / 2;
  // the step a heading makes, on the canvas (y down)
  const DX = [0, 1, 2, 3, 4, 5].map((d) => Math.cos(d * Math.PI / 3)), DY = [0, 1, 2, 3, 4, 5].map((d) => -Math.sin(d * Math.PI / 3));
  // handle length of the strand's curve for a turn of 0, 60 or 120 degrees: 0.4 of the distance between the
  // two edge midpoints, at most 0.6 of a hexagon side
  const HANDLE = [0, 1, 2].map((t) => Math.min(0.6 / S3, 0.4 * Math.cos(t * Math.PI / 6)));

  function setProgram(text) {
    box.value = text;
    mirror.textContent = text + '\n';
  }

  function stop() {
    playing = false;
    $('play').textContent = 'Play';
  }

  function compile() {
    const mine = ++job;
    stop();
    run = null;
    markRow(-1);
    let m;
    try {
      m = machine(parse(box.value));
      $('error').textContent = '';
    } catch (err) {
      $('error').textContent = err.message;
      draw();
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
      run = { prog: m.prog, m, path, distinct: distinct(path, m.hexagons), n: m.hexagons };
      t = m.steps;
      measure();
      draw();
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
    if (!link.hidden) link.href = HEXTURTLE + '#' + encode(`main = ${wordOf(m.turns, n)}\n`);
  }

  function fit() {
    const { q, r } = run.path;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < q.length; i++) {
      const x = X(q[i], r[i]), y = Y(q[i], r[i]);
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    const w = canvas.width, h = canvas.height, pad = 1.2;
    const k = Math.min(w / (x1 - x0 + 2 * pad), h / (y1 - y0 + 2 * pad));
    return { k, ox: w / 2 - k * (x0 + x1) / 2, oy: h / 2 - k * (y0 + y1) / 2 };
  }

  function hexPath(c, cx, cy, k) {
    const rad = k / S3;
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 6 + i * Math.PI / 3;
      const x = cx + rad * Math.cos(a), y = cy + rad * Math.sin(a);
      if (i) c.lineTo(x, y); else c.moveTo(x, y);
    }
    c.closePath();
  }

  function draw() {
    const dpr = window.devicePixelRatio || 1;
    const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const css = getComputedStyle(document.documentElement);
    ctx.fillStyle = css.getPropertyValue('--bg');
    ctx.fillRect(0, 0, w, h);
    if (!run) {
      $('status').textContent = '';
      $('tape').hidden = $('turtle').hidden = true;
      markRow(-1);
      return;
    }
    const { m, prog, n } = run, now = m.at(t), upTo = now.drawn;
    const { q, r } = run.path, hd = run.path.h, by = m.by, turns = m.turns;
    const { k, ox, oy } = fit();
    const px = (i) => ox + k * X(q[i], r[i]), py = (i) => oy + k * Y(q[i], r[i]);
    // hexagons, coloured by the state that drew them
    if (k > 3) {
      ctx.globalAlpha = 0.45;
      for (let i = 0; i < upTo; i++) {
        ctx.fillStyle = COLOURS[by[i] % COLOURS.length];
        ctx.beginPath();
        hexPath(ctx, px(i), py(i), k);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    // their outlines
    if (k > 10 * dpr) {
      ctx.strokeStyle = css.getPropertyValue('--bg');
      ctx.lineWidth = dpr;
      ctx.beginPath();
      for (let i = 0; i < upTo; i++) hexPath(ctx, px(i), py(i), k);
      ctx.stroke();
    }
    // the strand. In each hexagon it runs from the middle of the edge it came in by to the middle of the edge
    // it leaves by, square to both, so it carries on smoothly into the next hexagon.
    ctx.lineWidth = Math.max(1, Math.min(2.5 * dpr, k * 0.18));
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const half = k / 2;
    if (k > 3) {
      ctx.strokeStyle = css.getPropertyValue('--path');
      for (let i = 0; i < upTo;) {
        const stop = Math.min(upTo, i + 5000);
        ctx.beginPath();
        ctx.moveTo(px(i) - half * DX[hd[i]], py(i) - half * DY[hd[i]]);
        for (; i < stop; i++) {
          const a = hd[i], b = hd[i + 1], cx = px(i), cy = py(i);
          const x1 = cx + half * DX[b], y1 = cy + half * DY[b];
          if (a === b) { ctx.lineTo(x1, y1); continue; }
          const d = k * HANDLE[Math.abs(turns[i])];
          ctx.bezierCurveTo(cx + (d - half) * DX[a], cy + (d - half) * DY[a], x1 - d * DX[b], y1 - d * DY[b], x1, y1);
        }
        ctx.stroke();
      }
    } else if (k < 1) {
      // hexagons smaller than a pixel: one pixel each, in the colour of its state
      const img = ctx.getImageData(0, 0, w, h), data = new Uint32Array(img.data.buffer);
      for (let i = 0; i < upTo; i++) {
        const x = Math.round(px(i)), y = Math.round(py(i));
        if (x >= 0 && x < w && y >= 0 && y < h) data[y * w + x] = PIXELS[by[i] % COLOURS.length];
      }
      ctx.putImageData(img, 0, 0);
    } else {
      // hexagons too small to fill: the strand carries the colour, one stroke per colour
      for (let c = 0; c < COLOURS.length; c++) {
        ctx.strokeStyle = COLOURS[c];
        ctx.beginPath();
        for (let i = 0; i < upTo; i++) {
          if (by[i] % COLOURS.length !== c) continue;
          const cx = px(i), cy = py(i);
          ctx.moveTo(cx - half * DX[hd[i]], cy - half * DY[hd[i]]);
          ctx.lineTo(cx + half * DX[hd[i + 1]], cy + half * DY[hd[i + 1]]);
        }
        ctx.stroke();
      }
    }
    // the turtle, at the end of the strand: on the edge it is about to cross
    const a = -hd[upTo] * Math.PI / 3;
    ctx.fillStyle = css.getPropertyValue('--accent');
    ctx.beginPath();
    const tx = px(upTo) - half * DX[hd[upTo]], ty = py(upTo) - half * DY[hd[upTo]], s = Math.max(5 * dpr, k * 0.35);
    ctx.moveTo(tx + s * Math.cos(a), ty + s * Math.sin(a));
    ctx.lineTo(tx + s * 0.6 * Math.cos(a + 2.5), ty + s * 0.6 * Math.sin(a + 2.5));
    ctx.lineTo(tx + s * 0.6 * Math.cos(a - 2.5), ty + s * 0.6 * Math.sin(a - 2.5));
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
    if ((time - last) / 1000 * rate >= 1) { t = Math.min(run.m.steps, t + add); last = time; draw(); }
    if (t >= run.m.steps) { stop(); return; }
    requestAnimationFrame(tick);
  }

  $('play').onclick = () => {
    if (!run) return;
    playing = !playing;
    $('play').textContent = playing ? 'Pause' : 'Play';
    if (playing) { if (t >= run.m.steps) t = 0; last = performance.now(); requestAnimationFrame(tick); }
  };
  $('step').onclick = () => { if (run) { stop(); t = t >= run.m.steps ? 1 : t + 1; draw(); } };
  $('end').onclick = () => { if (run) { stop(); t = run.m.steps; draw(); } };
  $('reset').onclick = () => { stop(); t = 0; draw(); };
  $('share').onclick = async () => {
    location.hash = encode(box.value);
    try { await navigator.clipboard.writeText(location.href); $('share').textContent = 'Copied'; } catch { $('share').textContent = 'Link is in the address bar'; }
    setTimeout(() => { $('share').textContent = 'Copy link'; }, 1500);
  };
  for (const name of Object.keys(EXAMPLES)) $('examples').add(new Option(name, name));
  $('examples').onchange = (e) => { if (e.target.value) { setProgram(EXAMPLES[e.target.value]); compile(); } e.target.value = ''; };
  let timer = 0;
  box.oninput = () => { mirror.textContent = box.value + '\n'; markRow(-1); stop(); clearTimeout(timer); timer = setTimeout(compile, 250); };
  window.onresize = draw;
  window.onhashchange = load;
  matchMedia('(prefers-color-scheme: dark)').onchange = draw;

  function load() {
    let text = null;
    if (location.hash.length > 1) { try { text = decode(location.hash.slice(1)); } catch { text = null; } }
    setProgram(text ?? EXAMPLES['Terdragon from a ternary counter']);
    compile();
  }
  load();
})();
