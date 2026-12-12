/* Animated framework diagram for the SYNERGY page.
   Draws: sentence -> dependency parse -> frozen encoder hidden states -> one edge feature [h_u; h_v]
   -> per-relation class-conditional Gaussians (tied covariance) -> linear discriminant edge score
   -> separation-weighted document score vs threshold. Steps play in a loop; the captions under the
   diagram are clickable. Illustrative only: the sentence, vectors and scores are synthetic. */
(function () {
  var root = document.getElementById('fw');
  if (!root) return;
  var svg = root.querySelector('svg');
  var NS = 'http://www.w3.org/2000/svg';
  var STEPS = 6;

  function el(tag, attrs, parent, text) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    (parent || svg).appendChild(e);
    return e;
  }
  function group(step, delay) {
    var g = el('g', { 'class': 'fw-s', 'data-step': step });
    if (delay) g.style.transitionDelay = delay + 's';
    return g;
  }
  // "h_u" -> h, subscript u
  function label(x, y, str, parent, cls, anchor) {
    var t = el('text', { x: x, y: y, 'class': 'fw-t ' + (cls || ''), 'text-anchor': anchor || 'middle' }, parent);
    var parts = str.split(/_(\w)/);
    for (var i = 0; i < parts.length; i++) {
      if (!parts[i]) continue;
      if (i % 2 === 1) el('tspan', { dy: 4, 'font-size': '0.75em' }, t, parts[i]);
      else el('tspan', i > 0 ? { dy: -4 } : {}, t, parts[i]);
    }
    return t;
  }
  // seeded RNG so the picture is the same on every load
  var seed = 7;
  function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
  function gauss() { var u = Math.max(rnd(), 1e-6), v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

  var defs = el('defs', {});
  var mk = el('marker', { id: 'fw-arrow', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 9, markerHeight: 9, markerUnits: 'userSpaceOnUse', orient: 'auto-start-reverse' }, defs);
  el('path', { d: 'M0 0L10 5L0 10z', 'class': 'fw-arrowhead' }, mk);

  /* ---- 0/1: sentence and dependency parse ---- */
  var words = [['The', 38], ['model', 94], ['writes', 156], ['fluent', 218], ['text', 272], ['.', 306]];
  // child index -> [head index, relation]
  var edges = [[0, 1, 'det'], [1, 2, 'nsubj'], [3, 4, 'amod'], [4, 2, 'dobj'], [5, 2, 'punct']];
  var HI = 2; // the edge we follow: amod(fluent -> text)
  var WY = 196;
  var g0 = el('g', {});
  words.forEach(function (w) { el('text', { x: w[1], y: WY, 'class': 'fw-word', 'text-anchor': 'middle' }, g0, w[0]); });
  label(170, 30, 'input text T', g0, 'dim');

  var g1 = group(1);
  var arcEls = [];
  edges.forEach(function (e, i) {
    var x1 = words[e[0]][1], x2 = words[e[1]][1], top = WY - 34 - Math.abs(x2 - x1) * 0.62;
    var p = el('path', { d: 'M' + x2 + ' ' + (WY - 18) + ' C' + x2 + ' ' + top + ' ' + x1 + ' ' + top + ' ' + x1 + ' ' + (WY - 18),
      'class': 'fw-arc', 'marker-end': 'url(#fw-arrow)' }, g1);
    var t = el('text', { x: (x1 + x2) / 2, y: top + 8, 'class': 'fw-rel', 'text-anchor': 'middle' }, g1, e[2]);
    arcEls.push([p, t]);
  });
  label(170, 48, 'dependency parse: child → head, relation r', g1, 'dim small');

  /* ---- 2: frozen encoder hidden states ---- */
  var g2 = group(2);
  el('rect', { x: 12, y: 212, width: 318, height: 84, rx: 8, 'class': 'fw-panel' }, g2);
  var NC = 6, CH = 11;
  var vec = words.map(function () { var v = []; for (var k = 0; k < NC; k++) v.push(rnd()); return v; });
  words.forEach(function (w, i) {
    for (var k = 0; k < NC; k++) {
      el('rect', { x: w[1] - 7, y: 220 + k * CH, width: 14, height: CH, 'class': 'fw-cell',
        fill: 'hsl(212,' + (30 + vec[i][k] * 45) + '%,' + (82 - vec[i][k] * 42) + '%)' }, g2);
    }
  });
  label(171, 314, 'frozen RoBERTa · penultimate layer h_i', g2, 'dim small');

  /* ---- 3: edge feature for amod(fluent -> text) ---- */
  var g3 = group(3);
  var CX = 398, CY0 = 132;
  var u = edges[HI][0], v = edges[HI][1];
  [u, v].forEach(function (wi, half) {
    for (var k = 0; k < NC; k++) {
      el('rect', { x: CX - 8, y: CY0 + (half * NC + k) * CH, width: 16, height: CH, 'class': 'fw-cell',
        fill: 'hsl(212,' + (30 + vec[wi][k] * 45) + '%,' + (82 - vec[wi][k] * 42) + '%)' }, g3);
    }
  });
  el('rect', { x: CX - 9, y: CY0 - 1, width: 18, height: 2 * NC * CH + 2, rx: 2, fill: 'none', stroke: 'var(--ours)', 'stroke-width': 1.6 }, g3);
  el('path', { d: 'M' + (words[u][1] + 8) + ' 248 C 350 248, 350 ' + (CY0 + 33) + ', ' + (CX - 12) + ' ' + (CY0 + 33), 'class': 'fw-line', 'marker-end': 'url(#fw-arrow)' }, g3);
  el('path', { d: 'M' + (words[v][1] + 8) + ' 262 C 360 262, 360 ' + (CY0 + 99) + ', ' + (CX - 12) + ' ' + (CY0 + 99), 'class': 'fw-line', 'marker-end': 'url(#fw-arrow)' }, g3);
  label(CX + 14, CY0 + 36, 'h_u', g3, 'small', 'start');
  label(CX + 14, CY0 + 102, 'h_v', g3, 'small', 'start');
  label(CX, CY0 - 30, 'edge feature', g3, '');
  label(CX, CY0 - 14, '[h_u ; h_v] / ‖·‖', g3, 'dim small');
  label(CX, CY0 + 2 * NC * CH + 20, '2D = 1536 dims', g3, 'dim small');

  /* ---- 4: per-relation Gaussians, 5: discriminant ---- */
  var g4 = group(4), g5 = group(5);
  var rels = [['nsubj', 3.62, 26], ['det', 3.57, 122], ['amod', 3.26, 218]];
  var PX = 478, PW = 220, PH = 84;
  var qTarget = null;
  label(PX + PW / 2, 14, 'per-relation Gaussians, tied Σ_r', g4, '');
  rels.forEach(function (r, i) {
    var py = r[2], hi = i === 2;
    var gp = el('g', {}, g4);
    el('rect', { x: PX, y: py, width: PW, height: PH, rx: 8, 'class': 'fw-panel' + (hi ? ' hi' : '') }, gp);
    el('text', { x: PX + 8, y: py + 15, 'class': 'fw-rel' + (hi ? ' hi' : '') }, gp, r[0]);
    var ang = [-18, 12, -28][i], rad = ang * Math.PI / 180;
    var ch = [PX + 78, py + 50], cm = [PX + 146, py + 44];
    [['h', ch], ['m', cm]].forEach(function (c) {
      el('ellipse', { cx: c[1][0], cy: c[1][1], rx: 40, ry: 15, transform: 'rotate(' + ang + ' ' + c[1][0] + ' ' + c[1][1] + ')', 'class': 'fw-ell ' + c[0] }, gp);
      for (var k = 0; k < 14; k++) {
        var a = gauss() * 17, b = gauss() * 6;
        var x = c[1][0] + a * Math.cos(rad) - b * Math.sin(rad), y = c[1][1] + a * Math.sin(rad) + b * Math.cos(rad);
        el('circle', { cx: x.toFixed(1), cy: y.toFixed(1), r: 1.9, 'class': 'fw-dot ' + c[0] }, gp);
      }
    });
    // discriminant direction w_r (centre to centre) and decision boundary through m_r
    var mx = (ch[0] + cm[0]) / 2, my = (ch[1] + cm[1]) / 2;
    var dx = cm[0] - ch[0], dy = cm[1] - ch[1], L = Math.hypot(dx, dy);
    var gd = el('g', {}, g5);
    el('line', { x1: mx - dy / L * 30, y1: my + dx / L * 30, x2: mx + dy / L * 30, y2: my - dx / L * 30, 'class': 'fw-mid' }, gd);
    el('line', { x1: ch[0], y1: ch[1], x2: cm[0] + dx / L * 10, y2: cm[1] + dy / L * 10, 'class': 'fw-dir', 'marker-end': 'url(#fw-arrow)' }, gd);
    label(PX + PW - 8, py + 15, 'α = ' + r[1].toFixed(2), gd, 'dim small', 'end');
    if (hi) qTarget = [cm[0] + 8, cm[1] - 10, mx, my];
  });
  label(PX + 62, 318, '● HWT', g4, 'hum small', 'middle');
  label(PX + 150, 318, '● LGT', g4, 'mach small', 'middle');
  // the edge being scored flies from the feature column into the amod panel
  var q = el('circle', { cx: qTarget[0], cy: qTarget[1], r: 5, 'class': 'fw-q fw-dot' }, g4);
  var qFrom = 'translate(' + (CX - qTarget[0]) + 'px,' + (CY0 + NC * CH - qTarget[1]) + 'px)';
  label(PX + PW - 8, 218 + PH - 8, 's_e = +2.80', g5, 'mach small', 'end');

  /* ---- 6: document score ---- */
  var g6 = group(6);
  var BX = 830, scores = [['det', 1.6, 3.57], ['nsubj', 0.9, 3.62], ['amod', 2.8, 3.26], ['dobj', -0.7, 3.30], ['punct', 2.1, 4.29]];
  label(BX + 20, 60, 'α-weighted edge scores', g6, '');
  el('line', { x1: BX, y1: 76, x2: BX, y2: 76 + scores.length * 26, 'class': 'fw-axis' }, g6);
  var num = 0, den = 0;
  scores.forEach(function (s, i) {
    var y = 82 + i * 26, w = s[1] * 22, h = 6 + (s[2] - 3) * 5;
    el('rect', { x: w >= 0 ? BX : BX + w, y: y + (16 - h) / 2, width: Math.abs(w), height: h, rx: 2, 'class': 'fw-bar ' + (w >= 0 ? 'm' : 'h') }, g6);
    el('text', { x: BX - 26, y: y + 12, 'class': 'fw-rel' + (i === HI ? ' hi' : ''), 'text-anchor': 'end' }, g6, s[0]);
    num += s[2] * s[1]; den += s[2];
  });
  var S = num / den;
  label(BX + 20, 230, 'S(T) = Σ α s_e / Σ α = ' + S.toFixed(2), g6, 'small');
  label(BX + 20, 248, 'τ = −0.92 (from reference set)', g6, 'dim small');
  el('rect', { x: BX - 56, y: 262, width: 152, height: 34, rx: 8, 'class': 'fw-out' }, g6);
  label(BX + 20, 284, 'S > τ → LLM-generated', g6, 'out');

  // arrows between stages
  var gA = group(4);
  el('path', { d: 'M ' + (CX + 34) + ' ' + (CY0 + 66) + ' L ' + (PX - 8) + ' ' + (CY0 + 66), 'class': 'fw-line', 'marker-end': 'url(#fw-arrow)' }, gA);
  var gB = group(6);
  el('path', { d: 'M ' + (PX + PW + 8) + ' 170 L ' + (BX - 78) + ' 170', 'class': 'fw-line', 'marker-end': 'url(#fw-arrow)' }, gB);

  /* ---- controller ---- */
  var caps = Array.prototype.slice.call(root.querySelectorAll('.fw-steps li'));
  var groups = Array.prototype.slice.call(svg.querySelectorAll('.fw-s'));
  var btn = root.querySelector('.fw-play');
  var DUR = [1200, 2200, 2000, 2400, 2600, 2600, 0], HOLD = 4200;
  var cur = 0, playing = false, timer = null;

  function show(n) {
    cur = n;
    groups.forEach(function (g) { g.classList.toggle('on', +g.getAttribute('data-step') <= n); });
    caps.forEach(function (c, i) { c.classList.toggle('on', i < n); c.classList.toggle('cur', i === n - 1); });
    arcEls.forEach(function (a, i) { var on = n >= 3 && i === HI; a[0].classList.toggle('hi', on); a[1].classList.toggle('hi', on); });
    q.style.opacity = n >= 4 ? 1 : 0;
    q.style.transform = n >= 4 ? 'none' : qFrom;
  }
  function schedule() {
    clearTimeout(timer);
    if (!playing) return;
    timer = setTimeout(function () { show(cur >= STEPS ? 0 : cur + 1); schedule(); }, cur >= STEPS ? HOLD : DUR[cur]);
  }
  function setPlaying(p) {
    playing = p;
    if (btn) { btn.textContent = p ? 'Pause' : 'Play'; btn.setAttribute('aria-pressed', String(!p)); }
    schedule();
  }
  if (btn) btn.addEventListener('click', function () {
    if (!playing && cur >= STEPS) show(0);
    setPlaying(!playing);
  });
  var replay = root.querySelector('.fw-replay');
  if (replay) replay.addEventListener('click', function () { show(0); setPlaying(true); });
  caps.forEach(function (c, i) {
    c.addEventListener('click', function () { setPlaying(false); show(i + 1); });
    c.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); c.click(); } });
  });

  var qs = new URLSearchParams(location.search).get('fwstep');
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (qs !== null) { show(Math.max(0, Math.min(STEPS, +qs))); setPlaying(false); }
  else if (reduced) { show(STEPS); setPlaying(false); }
  else { show(0); setPlaying(true); }
})();
