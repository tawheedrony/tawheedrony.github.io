/* "SYNERGY" title with dependency arcs drawn between its letters, in the human (blue) and
   LLM (red) colours of the paper figures. The arcs draw in one by one, then one re-draws every
   few seconds. The real heading text stays in the page for screen readers and search engines. */
(function () {
  var svg = document.getElementById('title-syn');
  if (!svg) return;
  var NS = 'http://www.w3.org/2000/svg';
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function el(tag, attrs, parent, text) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    parent.appendChild(e);
    return e;
  }
  var BASE = 186;
  var txt = el('text', { x: 20, y: BASE, 'class': 'ts-text', textLength: 520, lengthAdjust: 'spacing' }, svg, 'SYNERGY');
  // child -> head pairs between letters of S Y N E R G Y
  var ARCS = [[0, 2, 'h'], [1, 2, 'm'], [3, 2, 'h'], [4, 6, 'm'], [5, 6, 'h'], [2, 6, 'm']];
  var arcs = [];

  function draw() {
    var centres = [];
    for (var i = 0; i < 7; i++) {
      var ex = txt.getExtentOfChar(i);
      centres.push(ex.x + ex.width / 2);
    }
    var top = BASE - 86;
    ARCS.forEach(function (a, i) {
      var x1 = centres[a[0]], x2 = centres[a[1]], h = 16 + Math.abs(x2 - x1) * 0.24;
      var d = 'M' + x2 + ' ' + top + ' C' + x2 + ' ' + (top - h) + ' ' + x1 + ' ' + (top - h) + ' ' + x1 + ' ' + top;
      var p = el('path', { d: d, 'class': 'ts-arc ' + a[2] }, svg);
      var len = p.getTotalLength();
      p.style.strokeDasharray = len;
      p.style.setProperty('--len', len);
      p.style.animationDelay = (0.25 + i * 0.28) + 's';
      var c = el('circle', { cx: x1, cy: top, r: 4.2, 'class': 'ts-dot ' + a[2] }, svg);
      c.style.animationDelay = (0.25 + i * 0.28 + 0.9) + 's';
      arcs.push(p);
    });
    svg.classList.add('ready');
    if (reduced) return;
    var k = 0;
    setInterval(function () {
      if (document.hidden) return;
      var p = arcs[k++ % arcs.length];
      p.style.animation = 'none';
      void p.getBoundingClientRect();
      p.style.animation = '';
      p.style.animationDelay = '0s';
    }, 2600);
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw); else draw();
})();
