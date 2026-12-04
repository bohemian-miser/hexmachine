/* The page: program box and its colours, tape, graph, canvas, playback, links. */
(function () {
  const { parse, machine, stateName, walk, distinct, wordOf, CAPS } = hexmachine;
  const { plain, pack, unpack } = hexmachineLink;
  const { pixel, blend, fillHexagon } = hexview;
  const { tokens, assign, STATES, HALT, SYMBOLS, MOVE } = hexmachineGraph;
  const EXAMPLES = hexmachineExamples;
  const HEXTURTLE = 'https://bohemian-miser.github.io/hexturtle/';
  const $ = (id) => document.getElementById(id);
  const box = $('program'), mirror = $('mirror'), canvas = $('view'), ctx = canvas.getContext('2d'), cells = $('cells');
  const graphBox = $('graph'), graphHome = graphBox.nextElementSibling;
  const S3 = Math.sqrt(3);
  const FILL = 0.45;      // how strongly a hexagon is coloured
  const VECTOR = 6000;    // at most this many hexagons are drawn as shapes; more are drawn by setting pixels

  let run = null;      // { prog, m: the machine once it has stopped, path: walk(), distinct, n: hexagons drawn,
                       //   index: hexview.index() of the path, tint: which of STATES each hexagon has }
  let t = 0;           // machine steps shown
  let job = 0;         // counts compiles, so a machine still running for an older program gives up
  let marked = -1;     // the row marked in the box
  let drawn = null;    // the program the graph shows, and `current` if the box still holds it
  let current = false;
  let tapeFrom = 0;    // the cell at the left of the tape strip
  let cellWidth = 24;  // of the tape strip, in pixels
  let followed = -1;   // where the turtle was when the view last followed it
  let following = false;
  let pixels = null;   // pixelsFor() the canvas
  let playing = false;
  let last = 0;

  // centre of hexagon (q, r), flat distance 1 between neighbours; heading 0 points right
  const X = (q, r) => q + r / 2, Y = (q, r) => -r * S3 / 2;
  // the step a heading makes, on the canvas (y down)
  const DX = [0, 1, 2, 3, 4, 5].map((d) => Math.cos(d * Math.PI / 3)), DY = [0, 1, 2, 3, 4, 5].map((d) => -Math.sin(d * Math.PI / 3));
  // handle length of the strand's curve for a turn of 0, 60 or 120 degrees: 0.4 of the distance between the
  // two edge midpoints, at most 0.6 of a hexagon side
  const HANDLE = [0, 1, 2].map((t) => Math.min(0.6 / S3, 0.4 * Math.cos(t * Math.PI / 6)));

  const view = hexview.attach(canvas, { draw, controls: $('zoom') });

  // The colours. graph.js has the palettes; these say which colour of each a name has, and the stylesheet
  // gives every colour a class, so the program, the tape and the status line are coloured by class.
  let stateOf = new Map(), symbolOf = new Map(), blank = '_';
  const dark = matchMedia('(prefers-color-scheme: dark)'), mode = () => (dark.matches ? 'dark' : 'light');
  const MOVE_CLASS = { '<': 'm-left', '>': 'm-right', '-': 'm-stay', L: 't-left2', l: 't-left1', S: 't-none', r: 't-right1', R: 't-right2' };
  {
    const rules = (mode) => [
      `.hl{background:${HALT[mode].fill};color:${HALT[mode].ink};box-shadow:0 0 0 1px ${HALT[mode].fill}}`,
      ...SYMBOLS[mode].map((c, i) => `.y${i}{color:${c.ink};outline:1px ${c.dashed ? 'dashed' : 'solid'} ${c.line}}`),
      ...Object.entries(MOVE[mode]).map(([letter, c]) => `.${MOVE_CLASS[letter]}{color:${c}}`),
    ].join('\n');
    const sheet = document.createElement('style');
    sheet.textContent = `${STATES.map((c, i) => `.s${i}{background:${c.fill};color:${c.ink};box-shadow:0 0 0 1px ${c.fill}}`).join('\n')}\n${rules('light')}\n@media (prefers-color-scheme: dark){${rules('dark')}}`;
    document.head.append(sheet);
  }
  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const stateClass = (name) => (name === 'halt' ? 'st hl' : `st s${stateOf.get(name) ?? 0}`);
  const symbolClass = (name) => (name === '*' ? 'an' : name === blank ? 'y yb' : `y y${symbolOf.get(name) ?? 0}`);
  const chip = (cls, text) => { const el = document.createElement('span'); el.className = cls; el.textContent = text; return el; };

  const graphView = hexmachineGraphView.attach($('graphview'), {
    controls: $('gzoom'),
    paint: {
      state: (name) => STATES[stateOf.get(name) ?? 0],
      halt: () => HALT[mode()],
      symbol: (name) => (name === blank ? { ink: css('--muted'), line: css('--line'), dashed: true } : SYMBOLS[mode()][symbolOf.get(name) ?? 0]),
      move: (letter) => MOVE[mode()][letter] || css('--muted'),
      panel: () => css('--panel'), fg: () => css('--fg'), muted: () => css('--muted'), line: () => css('--line'),
    },
    hover: (rows) => { marks.hover = rows && current ? rows.map((r) => drawn.rows[r].line) : []; remark(); },
    pick: (rows) => { if (current && rows.length) bring(drawn.rows[rows[0]].line); },
  });

  // The program again in the mirror, a div for each line, in colour; the box's own letters are transparent.
  let shown = [];   // the lines the mirror shows
  const marks = { fired: -1, hover: [], error: [] }, markedLines = [];   // lines of the program, from 1
  const read = new Map();
  const wordsOf = (line) => {
    let t = read.get(line);
    if (!t) { if (read.size > 20000) read.clear(); read.set(line, t = tokens(line)); }
    return t;
  };
  const escape = (text) => text.replace(/[&<]/g, (c) => (c === '&' ? '&amp;' : '&lt;'));
  const KIND = { keyword: 'kw', arrow: 'ar', comment: 'cm', any: 'an', extra: '' };
  function lineHTML(line) {
    let out = '', at = 0;
    for (const w of wordsOf(line)) {
      const cls = w.kind === 'state' || w.kind === 'halt' ? stateClass(w.text) : w.kind === 'symbol' ? symbolClass(w.text)
        : w.kind === 'move' || w.kind === 'turn' ? (w.text === '.' ? 'an' : `mv ${MOVE_CLASS[w.text] || ''}`) : KIND[w.kind];
      out += `${escape(line.slice(at, w.from))}<span class="${cls}${w.bad ? ' bad' : ''}">${escape(w.text)}</span>`;
      at = w.to;
    }
    return `<div>${out + escape(line.slice(at)) || '<br>'}</div>`;
  }

  /** Gives every state and symbol in the box, and in the graph, its colour. True if a name's colour changed. */
  function colour(lines) {
    const states = [], symbols = [], was = blank;
    blank = '_';
    for (const line of lines) {
      const words = wordsOf(line);
      if (words.length > 1 && words[0].kind === 'keyword' && words[0].text === 'blank' && words[1].kind === 'symbol') blank = words[1].text;
      for (const w of words) if (w.kind === 'state') states.push(w.text); else if (w.kind === 'symbol') symbols.push(w.text);
    }
    if (drawn) { states.push(...drawn.states); symbols.push(...drawn.symbols); }
    stateOf = assign(stateOf, states, STATES.length);
    symbolOf = assign(symbolOf, symbols, SYMBOLS.light.length);
    return blank !== was;
  }

  /** Colours the program in the box. After typing, only the lines that changed are written again. */
  function paintText(all) {
    const lines = box.value.split('\n');
    if (colour(lines) || all) mirror.innerHTML = lines.map(lineHTML).join('');
    else {
      let a = 0, b = 0;
      const most = Math.min(lines.length, shown.length);
      while (a < most && lines[a] === shown[a]) a++;
      while (b < most - a && lines[lines.length - 1 - b] === shown[shown.length - 1 - b]) b++;
      for (let i = shown.length - b - a; i > 0; i--) mirror.children[a].remove();
      const html = lines.slice(a, lines.length - b).map(lineHTML).join('');
      if (a) mirror.children[a - 1].insertAdjacentHTML('afterend', html); else mirror.insertAdjacentHTML('afterbegin', html);
    }
    shown = lines;
    placeMirror();
    remark();
  }

  /** Marks the lines of `marks` in the mirror: the row that fired, those pointed at in the graph, those with a mistake. */
  function remark() {
    for (const el of markedLines.splice(0)) el.className = '';
    const add = (line, cls) => { const el = mirror.children[line - 1]; if (el) { el.classList.add(cls); markedLines.push(el); } };
    if (marks.fired > 0) add(marks.fired, 'fired');
    for (const line of marks.hover) add(line, 'hover');
    for (const line of marks.error) add(line, 'error');
  }

  /** Scrolls the box, if it must, so a line of the program is in sight. */
  function bring(line) {
    const el = mirror.children[line - 1];
    if (!el) return;
    if (el.offsetTop < box.scrollTop || el.offsetTop + el.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = Math.max(0, el.offsetTop - box.clientHeight / 3);
  }

  /** The line of the program at a height of the window, from 1, or 0. */
  function lineAt(y) {
    const top = y - mirror.getBoundingClientRect().top + mirror.scrollTop, rows = mirror.children;
    let lo = 0, hi = rows.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (rows[mid].offsetTop <= top) lo = mid; else hi = mid - 1; }
    return rows.length && top >= rows[lo].offsetTop && top < rows[lo].offsetTop + rows[lo].offsetHeight ? lo + 1 : 0;
  }

  function setProgram(text) {
    box.value = text;
    stateOf = new Map(); symbolOf = new Map(); drawn = null; current = false;
    paintText(true);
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
    let m;
    try {
      m = machine(parse(box.value));
      $('error').textContent = '';
      marks.error = [];
    } catch (err) {
      // the graph stays as it was, dimmed
      $('error').textContent = err.message;
      const lines = /^lines? (\d+)(?: and (\d+))?/.exec(err.message);
      marks.error = lines ? lines.slice(1).filter(Boolean).map(Number) : [];
      current = false;
      graphBox.classList.toggle('stale', !!drawn);
      remark();
      view.draw();
      return;
    }
    drawn = m.prog; current = true;
    graphBox.classList.remove('stale');
    rowsOn = new Map();
    drawn.rows.forEach((r, i) => { if (!rowsOn.has(r.line)) rowsOn.set(r.line, []); rowsOn.get(r.line).push(i); });
    if (colour(shown)) paintText(true); else remark();
    graphView.show(drawn, !!refit);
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
      for (let i = 0; i < n; i++) tint[i] = stateOf.get(m.prog.states[m.by[i]]) ?? 0;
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
    $('state').style.minWidth = Math.max(4, ...prog.states.map((s) => s.length)) + 1 + 'ch';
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
      graphView.light(-1, -1);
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
        ctx.fillStyle = STATES[tint[i]].fill;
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
      const big = k > 3, ink = pixel(css.getPropertyValue('--path')), plain = STATES.map((c) => pixel(c.fill));
      if (big) {
        const flat = STATES.map((c) => blend(c.fill, bg, FILL));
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
    graphView.light(now.state, now.row);
    const of = (shown, all, what) => `${shown < all ? shown.toLocaleString() + ' of ' : ''}${all.toLocaleString()} ${what}`;
    const end = m.end.kind === 'halt' ? ['halted'] : m.end.kind === 'stuck' ? ['no row for ', chip(stateClass(m.end.state), m.end.state), ' ', chip(symbolClass(m.end.symbol), m.end.symbol)] : [`stopped at the cap of ${CAPS[m.end.what].toLocaleString()} ${m.end.what}`];
    $('status').replaceChildren(`${[of(t, m.steps, 'steps'), of(upTo, n, 'hexagons'), `${run.distinct.toLocaleString()} distinct`, `${(m.hi - m.lo + 1).toLocaleString()} tape cells`].join(' · ')} · `, ...end, n ? (run.path.closed ? ' · closes' : ' · does not close') : '');
  }

  /** The state, and the cells around the head. The strip moves only when the head would leave it. */
  function showTape(now) {
    const { prog } = run;
    $('tape').hidden = false;
    $('state').firstChild.className = stateClass(stateName(prog, now.state));
    $('state').firstChild.textContent = stateName(prog, now.state);
    const count = Math.max(3, Math.floor(cells.clientWidth / cellWidth));
    if (now.head < tapeFrom) tapeFrom = now.head;
    if (now.head > tapeFrom + count - 1) tapeFrom = now.head - count + 1;
    const out = [];
    for (let c = tapeFrom; c < tapeFrom + count + 1; c++) {
      const x = now.read(c), cell = document.createElement('span');
      cell.append(chip(symbolClass(prog.symbols[x]), prog.symbols[x]));
      cell.style.width = cellWidth + 'px';
      if (c === now.head) cell.className = 'head';
      out.push(cell);
    }
    cells.replaceChildren(...out);
  }

  /** Marks row `index` of the table in the box; -1 for none. */
  function markRow(index) {
    if (index === marked) return;
    marked = index;
    marks.fired = index < 0 ? -1 : run.prog.rows[index].line;
    remark();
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
  new ResizeObserver(placeMirror).observe(box);
  // pointing at a row makes its edge stand out in the graph
  let rowsOn = new Map(), pointed = 0;
  const pointAt = (line) => { if (line !== pointed) { pointed = line; graphView.mark(current && rowsOn.get(line) || null); } };
  box.addEventListener('mousemove', (e) => pointAt(lineAt(e.clientY)));
  box.addEventListener('mouseleave', () => pointAt(0));
  $('gbig').onclick = () => {
    const big = graphBox.parentElement === graphHome.parentElement;
    if (big) document.querySelector('main').append(graphBox); else graphHome.before(graphBox);
    $('gbig').setAttribute('aria-pressed', big);
    graphBox.scrollIntoView({ block: 'nearest' });
  };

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
  box.oninput = () => { marked = -1; marks.fired = -1; marks.hover = []; marks.error = []; current = false; graphView.mark(null); paintText(false); stop(); clearTimeout(timer); timer = setTimeout(compile, 250); };
  window.onhashchange = load;
  dark.onchange = () => { view.draw(); graphView.draw(); };

  async function load() {
    let text = null;
    if (location.hash.length > 1) { try { text = await unpack(location.hash.slice(1)); } catch { text = null; } }
    setProgram(text ?? EXAMPLES['Terdragon from a ternary counter']);
    compile(true);
  }
  load();
})();
