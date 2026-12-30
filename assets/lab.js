/* ML Demos · shared shell for the topic pages
   Theme toggle, sticky tabs with #hash deep links, hi-dpi canvas and SVG helpers, slider builder.
   Each demo registers itself with Lab.demo(name, {init, render}); only the visible tab is drawn. */
"use strict";
window.Lab = (() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const f1 = v => Number.isFinite(v) ? v.toFixed(1) : '—';
  const f2 = (v, d = 2) => Number.isFinite(v) ? v.toFixed(d) : '—';
  const pct = (v, d = 1) => Number.isFinite(v) ? (v * 100).toFixed(d) + '%' : '—';
  const FONT = '"Montserrat",Arial,Helvetica,sans-serif';

  /* ---------- colour tokens (read from CSS, cached per theme) ---------- */
  let cache = {};
  const C = n => cache[n] || (cache[n] = getComputedStyle(document.documentElement).getPropertyValue(n).trim());
  const isDark = () => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; };
  const K = i => C('--k' + ((i % 8) + 1));                         // categorical palette, 8 colours
  function hex2rgb(h) { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16)); }
  const alpha = (hex, a) => { const [r, g, b] = hex2rgb(hex); return `rgba(${r},${g},${b},${a})`; };
  const mix = (A, B, t) => A.map((v, i) => Math.round(v + (B[i] - v) * t));
  /* blue ↔ neutral ↔ orange ramp for probabilities (same as the trees lab decision surfaces) */
  let LUT = null, LUTd = null;
  function lut() {
    const d = isDark(); if (LUT && LUTd === d) return LUT;
    const mid = hex2rgb(C('--pm')), c0 = hex2rgb(C('--p0')), c1 = hex2rgb(C('--p1'));
    LUT = []; LUTd = d;
    for (let k = 0; k <= 255; k++) { const t = (k / 255 - .5) * 2; LUT.push(t < 0 ? mix(mid, c0, -t) : mix(mid, c1, t)); }
    return LUT;
  }
  const pArr = p => lut()[Math.round(clamp(p, 0, 1) * 255)];
  const pCol = p => 'rgb(' + pArr(p).join(',') + ')';

  /* ---------- random numbers ---------- */
  function rng(seed) { let a = seed >>> 0; return () => { a += 0x6D2B79F5; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function randnFrom(r) { return () => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }; }

  /* ---------- canvas ---------- */
  function cv(el, h) {
    const c = typeof el === 'string' ? $('#' + el) : el;
    const w = Math.max(200, c.clientWidth), dpr = window.devicePixelRatio || 1;
    c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); c.style.height = h + 'px';
    const x = c.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, w, h);
    return { c, x, w, h };
  }
  function niceTicks(lo, hi, n = 5) {
    const span = hi - lo || 1, raw = span / n, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
    const step = (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p, out = [];
    for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) out.push(+v.toFixed(10));
    return out;
  }
  const tfmt = v => String(+v.toPrecision(3));
  /* axes frame on a canvas: returns scales X, Y and inverse iX, iY */
  function frame(el, h, xr, yr, o = {}) {
    const { x, w, c } = cv(el, h), m = Object.assign({ l: 50, r: 14, t: 10, b: 38 }, o.m || {});
    let pw = w - m.l - m.r, ph = h - m.t - m.b;
    if (o.equal) { // same units per pixel on both axes
      const s = Math.min(pw / (xr[1] - xr[0]), ph / (yr[1] - yr[0]));
      const npw = s * (xr[1] - xr[0]), nph = s * (yr[1] - yr[0]);
      m.l += (pw - npw) / 2; m.t += (ph - nph) / 2; pw = npw; ph = nph;
    }
    const P = { x, c, w, h, l: m.l, t: m.t, pw, ph, xr, yr,
      X: v => m.l + (v - xr[0]) / (xr[1] - xr[0]) * pw, Y: v => m.t + ph - (v - yr[0]) / (yr[1] - yr[0]) * ph,
      iX: px => xr[0] + (px - m.l) / pw * (xr[1] - xr[0]), iY: py => yr[0] + (m.t + ph - py) / ph * (yr[1] - yr[0]) };
    x.font = `600 11px ${FONT}`; x.lineWidth = 1; x.strokeStyle = C('--line'); x.fillStyle = C('--ink-3');
    if (!o.noGrid) {
      x.textAlign = 'right'; x.textBaseline = 'middle';
      for (const v of (o.yt || niceTicks(yr[0], yr[1], o.ny || 4))) { const yy = P.Y(v); x.beginPath(); x.moveTo(m.l, yy); x.lineTo(m.l + pw, yy); x.stroke(); x.fillText((o.yf || tfmt)(v), m.l - 6, yy); }
      x.textAlign = 'center'; x.textBaseline = 'top';
      for (const v of (o.xt || niceTicks(xr[0], xr[1], Math.max(3, Math.floor(pw / 80))))) { const xx = P.X(v); if (o.xgrid) { x.beginPath(); x.moveTo(xx, m.t); x.lineTo(xx, m.t + ph); x.stroke(); } x.beginPath(); x.moveTo(xx, m.t + ph); x.lineTo(xx, m.t + ph + 4); x.stroke(); x.fillText((o.xf || tfmt)(v), xx, m.t + ph + 6); }
    }
    x.strokeStyle = C('--line-2'); x.beginPath(); x.moveTo(m.l, m.t); x.lineTo(m.l, m.t + ph); x.lineTo(m.l + pw, m.t + ph); x.stroke();
    x.fillStyle = C('--ink-2'); x.font = `700 11.5px ${FONT}`; x.textAlign = 'center';
    if (o.xl) { x.textBaseline = 'bottom'; x.fillText(o.xl, m.l + pw / 2, h - 1); }
    if (o.yl) { x.save(); x.translate(11, m.t + ph / 2); x.rotate(-Math.PI / 2); x.textBaseline = 'middle'; x.fillText(o.yl, 0, 0); x.restore(); }
    return P;
  }
  function line(x, P, xs, ys, col, lw = 2, dash) {
    x.save(); x.beginPath(); x.rect(P.l, P.t - 2, P.pw, P.ph + 4); x.clip();
    x.strokeStyle = col; x.lineWidth = lw; x.lineJoin = 'round'; if (dash) x.setLineDash(dash);
    x.beginPath(); let st = false;
    for (let i = 0; i < xs.length; i++) { const v = ys[i]; if (!Number.isFinite(v)) { st = false; continue; } const px = P.X(xs[i]), py = P.Y(v); st ? x.lineTo(px, py) : x.moveTo(px, py); st = true; }
    x.stroke(); x.restore();
  }
  function vmark(x, P, v, col) { const px = P.X(v); x.save(); x.strokeStyle = col || C('--ink-2'); x.lineWidth = 1.5; x.setLineDash([4, 3]); x.beginPath(); x.moveTo(px, P.t); x.lineTo(px, P.t + P.ph); x.stroke(); x.restore(); }
  /* class markers: shape as well as colour (circle = class 0 / −1, triangle = class 1 / +1) */
  function mark(x, px, py, shape, fill, r = 5, stroke) {
    x.beginPath();
    if (shape === 'tri') { x.moveTo(px, py - r * 1.2); x.lineTo(px + r * 1.1, py + r * .8); x.lineTo(px - r * 1.1, py + r * .8); x.closePath(); }
    else if (shape === 'sq') x.rect(px - r * .9, py - r * .9, r * 1.8, r * 1.8);
    else x.arc(px, py, r, 0, Math.PI * 2);
    if (fill) { x.fillStyle = fill; x.fill(); }
    if (stroke) { x.strokeStyle = stroke; x.stroke(); }
  }
  function text(x, s, px, py, o = {}) {
    x.save(); x.font = `${o.w || 700} ${o.size || 11.5}px ${FONT}`; x.textAlign = o.align || 'left'; x.textBaseline = o.base || 'alphabetic';
    if (o.halo !== false) { x.lineWidth = 4; x.strokeStyle = C('--surface'); x.lineJoin = 'round'; x.strokeText(s, px, py); }
    x.fillStyle = o.col || C('--ink-2'); x.fillText(s, px, py); x.restore();
  }
  /* pointer position in CSS pixels relative to an element */
  function pos(e, el) { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }

  /* ---------- SVG ---------- */
  const NS = 'http://www.w3.org/2000/svg';
  function svg(parent, tag, attrs = {}, txt) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (txt !== undefined) e.textContent = txt;
    parent.appendChild(e); return e;
  }
  const svgClear = s => { while (s.firstChild) s.removeChild(s.firstChild); };
  const halo = t => { t.setAttribute('paint-order', 'stroke'); t.setAttribute('stroke', C('--surface')); t.setAttribute('stroke-width', '4'); t.setAttribute('stroke-linejoin', 'round'); return t; };

  /* ---------- controls ---------- */
  /* slider markup in the house style; fmt formats the value pill */
  const FMT = {};
  function sl(id, label, min, max, step, val, fmt, hint) {
    FMT[id] = fmt || (v => v);
    return `<div class="ctl"><label for="${id}">${label}<span class="v" id="${id}_v">${FMT[id](+val)}</span></label>` +
      `<input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}">` + (hint ? `<span class="hint">${hint}</span>` : '') + `</div>`;
  }
  const val = id => +$('#' + id).value;
  function setVal(id, v) { const e = $('#' + id); e.value = v; showVal(id); }
  function showVal(id) { const o = $('#' + id + '_v'); if (o) o.textContent = (FMT[id] || (v => v))(val(id)); }
  /* wire a slider: refresh its pill, then call fn */
  function onSl(id, fn) { $('#' + id).addEventListener('input', () => { showVal(id); fn(val(id)); }); }
  /* segmented buttons: <div class="seg" id="..."><button data-v="a">… */
  function seg(id, fn) {
    const root = $('#' + id);
    root.querySelectorAll('button').forEach(b => b.addEventListener('click', () => { setSeg(id, b.dataset.v); fn(b.dataset.v); }));
  }
  function setSeg(id, v) { $('#' + id).querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); }
  const segVal = id => { const b = $('#' + id).querySelector('button[aria-pressed=true]'); return b ? b.dataset.v : null; };
  function verdict(el, cls, html) { const e = typeof el === 'string' ? $('#' + el) : el; e.className = 'verdict ' + cls; e.innerHTML = html; }

  /* ---------- demos, tabs, theme ---------- */
  const demos = {}, order = [];
  let cur = null, rafId = 0;
  function demo(name, d) { demos[name] = d; order.push(name); }
  function render(name = cur) { if (name && demos[name] && demos[name].render) demos[name].render(); }
  function schedule() { cancelAnimationFrame(rafId); rafId = requestAnimationFrame(() => render()); }
  const inited = new Set();
  function show(name, focus) {
    if (!demos[name]) name = order[0];
    const leaving = cur; cur = name;
    if (leaving && leaving !== name && demos[leaving].leave) demos[leaving].leave();
    $$('[role=tab]').forEach(b => { const on = b.dataset.t === name; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; if (on && focus) b.focus(); });
    revealTab();
    $$('[role=tabpanel]').forEach(p => { p.hidden = p.id !== 'p-' + name; });
    try { history.replaceState(null, '', '#' + name); } catch (e) { /* sandboxed */ }
    if (!inited.has(name)) { inited.add(name); if (demos[name].init) demos[name].init(); }
    render(name);
  }
  /* on narrow screens, bring the selected tab into view inside its own bar (never scrolls the page) */
  function revealTab() {
    const b = $('[role=tab][aria-selected=true]'), bar = b && b.parentElement; if (!bar) return;
    const r = b.getBoundingClientRect(), q = bar.getBoundingClientRect();
    if (r.left < q.left || r.right > q.right) bar.scrollLeft += r.left - q.left - (q.width - r.width) / 2;
  }
  function start() {
    const tabs = $$('[role=tab]');
    tabs.forEach((b, i) => {
      b.addEventListener('click', () => show(b.dataset.t));
      b.addEventListener('keydown', e => {
        let n = null;
        if (e.key === 'ArrowRight') n = (i + 1) % tabs.length;
        if (e.key === 'ArrowLeft') n = (i - 1 + tabs.length) % tabs.length;
        if (e.key === 'Home') n = 0;
        if (e.key === 'End') n = tabs.length - 1;
        if (n !== null) { e.preventDefault(); show(tabs[n].dataset.t, true); }
      });
    });
    // every slider built with sl() keeps its value label current, even if a demo only reads it later
    document.addEventListener('input', e => { if (e.target.type === 'range' && FMT[e.target.id]) showVal(e.target.id); });
    const tb = $('#themeBtn');
    if (tb) tb.addEventListener('click', () => { document.documentElement.dataset.theme = isDark() ? 'light' : 'dark'; });
    const reTheme = () => { refresh(); schedule(); };
    new MutationObserver(reTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', reTheme);
    let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => render(), 120); });
    addEventListener('hashchange', () => { const h = location.hash.slice(1); if (demos[h] && h !== cur) show(h); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => schedule());
    const yr = $('#yr'); if (yr) yr.textContent = new Date().getFullYear();
    show(location.hash.slice(1));
  }
  const current = () => cur;
  /* forget cached colours after a theme change */
  function refresh() { cache = {}; LUT = null; }

  return { $, $$, clamp, f1, f2, pct, FONT, C, K, isDark, alpha, hex2rgb, pArr, pCol, rng, randnFrom,
    cv, niceTicks, tfmt, frame, line, vmark, mark, text, pos, NS, svg, svgClear, halo,
    sl, val, setVal, showVal, onSl, seg, setSeg, segVal, verdict, demo, render, schedule, start, current, refresh, revealTab };
})();
