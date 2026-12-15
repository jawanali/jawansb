/* ===== THE LOADING SCREEN (V0.0.8). A dark field of glass towers, after the PlayStation 2's start-up screen. They light up
   and rise as the site loads, over a thin progress bar that follows what has really arrived (the rows from the database,
   then EXPRO's code).
   HOW MANY TOWERS: INP's screen counts the words you've written in INP; EXP's, EXPRO's (and the rest's) count your total EXP.
   The more there is, the more towers, and the taller they stack, on a log scale: 100 makes 8, 10,000 makes 32, a million 56,
   a hundred million 80 (never more than 120). So it keeps growing for years without ever getting heavy.
   The totals are remembered on this device from the last visit (ldWords, ldExp), since they're known only once loading is done.
   Only the first load shows it; saving later reloads quietly. --- */
let LD = null;   // {mode, v, n, towers, p (where loading is, 0 to 1), shown, done, t0, raf, el, cv}
const ldNum = k => +(localStorage.getItem(k) || 0) || 0;
function ldMode() {
  const p = (location.pathname.split('/')[1] || '').toLowerCase();
  return p === 'inp' ? 'inp' : p === 'expro' ? 'expro' : p === 'blog' ? 'blog' : 'exp';
}
function ldTowers(v) {
  const n = Math.max(8, Math.min(120, Math.round(8 + 12 * Math.log10(Math.max(1, v) / 100)))), levels = Math.max(1, Math.min(6, 1 + Math.floor(Math.log10(Math.max(1, v)) / 1.5)));
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;   // (the same towers every time)
  const side = Math.ceil(Math.sqrt(n)), out = [];
  for (let k = 0; k < side * side && out.length < n; k++) out.push({i: k % side, j: Math.floor(k / side), h: 1 + Math.floor(rnd() * levels), o: rnd()});
  out.sort((a, b) => a.o - b.o).forEach((t, k) => { t.at = k / out.length; });   // the order they light up in
  return {list: out.sort((a, b) => (a.i + a.j) - (b.i + b.j)), side, levels};   // (drawn back to front)
}
function ldStart() {
  if (LD || matchMedia('print').matches) return;
  const mode = ldMode(), v = mode === 'inp' ? ldNum('ldWords') : ldNum('ldExp');
  const el = document.createElement('div'); el.id = 'ld'; el.className = 'ld-' + mode;
  el.innerHTML = `<canvas></canvas><div class="ldbox"><div class="ldname">${{inp: 'INP', expro: 'EXPRO', blog: 'BLOG', exp: 'EXP'}[mode]}</div><div class="ldbar"><i></i></div><div class="ldcount">${v ? (mode === 'inp' ? `${v.toLocaleString()} words` : `${v.toLocaleString()} EXP`) : ''}</div></div>`;
  document.body.appendChild(el);
  LD = {mode, v, ...ldTowers(v), p: 0, shown: 0, done: false, t0: performance.now(), el, cv: el.querySelector('canvas'), lit: new Map()};
  LD.raf = requestAnimationFrame(ldFrame);
  const L = LD; el.addEventListener('click', ldEnd); setTimeout(() => { if (LD === L) ldFade(L); }, 20000);   // (a click, or 20 seconds, always lets you in)
}
/* PACING: the towers move by time, not by data. Each visit remembers how long loading took (ldDur, averaged), and the bar
   glides toward 90% over about that long, slowing as it goes, so it never stalls on one tower or rushes the rest. When loading
   is really done, the rest fill in (a quarter second, up to most of a second if many are left), the last towers finish rising, and everything holds for about half a
   second, so you can see them all, before it fades. A click (or 20 seconds) skips straight to the fade. */
const LD_FILL = 250, LD_RISE = 450, LD_HOLD = 450, LD_FADE = 450;
function ldSet(p) { if (LD && !LD.done) LD.p = Math.max(LD.p, Math.min(.97, p)); }   // (how much has really arrived: kept, but the towers go by time)
function ldEnd(ev) {
  const L = LD; if (!L) return;
  if (ev && ev.type === 'click' || L.quick) return ldFade(L);
  if (L.done) return; L.done = performance.now(); L.from = L.shown; L.fill = LD_FILL + 550 * (1 - L.shown);   // (more left to light: a little longer, so they still come in one by one)
  const took = L.done - L.t0, was = ldNum('ldDur'); localStorage.setItem('ldDur', String(Math.round(was ? was * .6 + took * .4 : took)));
}
function ldFade(L) { if (L.fading) return; L.fading = true; L.el.classList.add('out'); setTimeout(() => { cancelAnimationFrame(L.raf); L.el.remove(); if (LD === L) LD = null; }, LD_FADE); }
const ldCol = {inp: [205, 85, 72], expro: [168, 70, 62], blog: [330, 60, 72], exp: [42, 90, 64]};
function ldFrame(now) {
  const L = LD; if (!L) return;
  const cv = L.cv, dpr = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
  if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
  // the bar: by time while loading (toward 90%, slowing down), then quickly to the end
  const expect = Math.max(700, Math.min(8000, ldNum('ldDur') || 1600));
  if (!L.done) L.shown = .9 * (1 - Math.exp(-2.2 * (now - L.t0) / expect));
  else { const k = Math.min(1, (now - L.done) / L.fill); L.shown = L.from + (1 - L.from) * (1 - (1 - k) ** 2); if (now - L.done > L.fill + LD_RISE + LD_HOLD) ldFade(L); }
  L.el.querySelector('.ldbar i').style.width = (L.shown * 100).toFixed(1) + '%';
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, t = calm ? 0 : (now - L.t0) / 1000;
  const [hu, sa, li] = ldCol[L.mode], col = a => `hsla(${hu},${sa}%,${li}%,${a})`;
  const a = Math.max(7, Math.min(30, W * .32 / L.side, H * .5 / (L.side + L.levels * 2))), cx = W / 2 + Math.sin(t * .25) * a * .6, cy = H * .44 - (L.side * a * .5) / 2 + a * L.levels * .5;
  // faint motes drifting up
  for (let k = 0; k < 28; k++) { const y = H - ((t * (8 + k % 5 * 3) + k * 53) % (H + 40)); c.fillStyle = col(.05 + (k % 4) * .03); c.beginPath(); c.arc((k * 211) % W, y, 1 + k % 3, 0, 7); c.fill(); }
  for (const tw of L.list) {
    const on = L.shown >= tw.at, since = on ? (L.lit.get(tw) ?? (L.lit.set(tw, now), now)) : 0, rise = on ? Math.min(1, (now - since) / LD_RISE) : 0, e = 1 - (1 - rise) ** 3;
    const x = cx + (tw.i - tw.j) * a, y = cy + (tw.i + tw.j) * a * .5, w = a * .78, d = w * .5, h = a * (.25 + tw.h * .75 * (on ? e : .15)) + (calm ? 0 : Math.sin(t * 1.3 + tw.o * 6) * a * .05 * e);
    const A = on ? .25 + .45 * e : .05;
    // left face, right face, top
    c.fillStyle = col(A * .55); c.beginPath(); c.moveTo(x - w, y); c.lineTo(x, y + d); c.lineTo(x, y + d - h); c.lineTo(x - w, y - h); c.closePath(); c.fill();
    c.fillStyle = col(A * .35); c.beginPath(); c.moveTo(x + w, y); c.lineTo(x, y + d); c.lineTo(x, y + d - h); c.lineTo(x + w, y - h); c.closePath(); c.fill();
    c.fillStyle = col(A * (on ? 1.3 : .8)); c.beginPath(); c.moveTo(x, y - h - d); c.lineTo(x + w, y - h); c.lineTo(x, y - h + d); c.lineTo(x - w, y - h); c.closePath(); c.fill();
    if (on) { c.strokeStyle = col(.35 * e); c.lineWidth = 1; c.beginPath(); c.moveTo(x - w, y - h); c.lineTo(x, y - h - d); c.lineTo(x + w, y - h); c.moveTo(x, y + d - h); c.lineTo(x, y + d); c.stroke(); }
  }
  L.raf = requestAnimationFrame(ldFrame);
}
// what to remember for next time (a few seconds after each load, at most every 10 minutes)
let ldMemT = 0;
function ldRemember() {
  if (Date.now() - ldMemT < 6e5) return; ldMemT = Date.now();
  try {
    if (typeof agg === 'function' && typeof ents === 'function' && loaded) localStorage.setItem('ldExp', String(Math.max(0, agg(ents()).exp || 0)));
    if (typeof nDoc !== 'undefined' && nDoc && typeof nDocText === 'function') { const m = nDocText({cur: nDoc.ops}).match(/\S+/g); localStorage.setItem('ldWords', String(m ? m.length : 0)); }
  } catch (e) {}
}
// done once the page you're on has what it needs (EXPRO and INP also need EXPRO's code, for you)
function ldCheck() {
  if (!LD || LD.done || !loaded) return;
  if (owner && ['inp', 'expro'].includes(page) && typeof renderExpro !== 'function') return ldSet(.9);
  ldEnd();
}
ldStart();
