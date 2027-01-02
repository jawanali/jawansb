/* ===== THE LOADING SCREENS (V0.0.8). EXPRO: a clock (ldClockMake). INP: a typewriter (ldTypeEngine). The rest: a dark field of glass towers, after the PlayStation 2's start-up screen. They light up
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
function ldStart(sw) {   // (sw: switching pages on the site, not a first load)
  if (LD || matchMedia('print').matches) return;
  const p0 = (location.pathname.split('/')[1] || '').toLowerCase();   // (the tab's name, right away; app.js keeps it up as you move around)
  document.title = {inp: "Jawan's INP", expro: "Jawan's EXPRO", blog: "Jawan's Blog", newsletter: "Jawan's Blog", exp: "Jawan's EXP", stats: "Jawan's EXP", settings: "Jawan's EXP", changelog: 'Changelog'}[p0] || 'Strictly Business';
  const mode = ldMode(), v = mode === 'inp' ? ldNum('ldWords') : ldNum('ldExp');
  const el = document.createElement('div'); el.id = 'ld'; el.className = 'ld-' + mode;
  el.innerHTML = `<canvas></canvas><div class="ldbox"><div class="ldname">${{inp: 'INP', expro: 'EXPRO', blog: 'BLOG', exp: 'EXP'}[mode]}</div><div class="ldbar"><i></i></div><div class="ldcount">${v ? (mode === 'inp' ? `${v.toLocaleString()} words` : `${v.toLocaleString()} EXP`) : ''}</div></div>`;
  document.body.appendChild(el);
  const kind = mode === 'expro' ? 'clock' : mode === 'inp' ? 'type' : 'towers';
  if (kind === 'clock') { el.classList.add(new Date().getHours() >= 5 && new Date().getHours() < 17 ? 'ld-day' : 'ld-night'); }
  LD = {sw: !!sw, mode, kind, v, ...(kind === 'clock' ? ldClockMake(v) : kind === 'type' ? {} : ldTowers(v)), p: 0, shown: 0, done: false, t0: performance.now(), el, cv: el.querySelector('canvas'), lit: new Map(),
    hold: kind === 'clock' ? 150 : kind === 'type' ? 1000 : LD_RISE + LD_HOLD};
  if (kind === 'clock') el.querySelector('.ldcount').textContent = v ? `${v.toLocaleString()} EXP · a dash is ${ldClockUnit(LD.unit)}` : '';
  if (kind === 'type') ldTypeStart(LD); else LD.raf = requestAnimationFrame(ldFrame);
  const L = LD; el.addEventListener('click', ldEnd); setTimeout(() => { if (LD === L) ldFade(L); }, 20000);   // (a click, or 20 seconds, always lets you in)
}
/* PACING: the towers move by time, not by data. Each visit remembers how long loading took (ldDur, averaged), and the bar
   glides toward 90% over about that long, slowing as it goes, so it never stalls on one tower or rushes the rest. When loading
   is really done, the rest fill in (a quarter second, up to most of a second if many are left), the last towers finish rising, and everything holds for about half a
   second, so you can see them all, before it fades. A click (or 20 seconds) skips straight to the fade. */
const LD_FILL = 250, LD_RISE = 400, LD_HOLD = 120, LD_FADE = 300;   // (the end: just a flash of the finished screen, then in)
function ldSet(p) { if (LD && !LD.done) LD.p = Math.max(LD.p, Math.min(.97, p)); }   // (how much has really arrived: kept, but the towers go by time)
function ldEnd(ev) {
  const L = LD; if (!L) return;
  if (ev && ev.type === 'click' || L.quick) return ldFade(L);
  if (L.kind === 'type') {   // (the typewriter takes it from here: it finishes its line, dings, returns, then says when to fade)
    if (L.ready) return; L.ready = true; const took = performance.now() - L.t0, was = ldNum('ldDur');
    if (!L.sw) localStorage.setItem('ldDur', String(Math.round(was ? was * .6 + took * .4 : took))); return L.post({ready: 1});
  }
  if (L.done) return;
  L.done = performance.now(); L.from = L.shown; L.fill = LD_FILL + 350 * (1 - L.shown);   // (more left to light: a little longer, so they still come in one by one)
  const took = L.done - L.t0, was = ldNum('ldDur'); if (!L.sw) localStorage.setItem('ldDur', String(Math.round(was ? was * .6 + took * .4 : took)));
}
function ldFade(L) { if (L.fading) return; L.fading = true; if (L.post) setTimeout(() => { L.post({stop: 1}); if (L.worker) L.worker.terminate(); removeEventListener('resize', L.onSize); }, LD_FADE); L.el.classList.add('out'); setTimeout(() => { cancelAnimationFrame(L.raf); L.el.remove(); if (LD === L) LD = null; }, LD_FADE); }
/* INP's typewriter is drawn in a worker of its own (a separate thread, with the canvas handed over to it), so it keeps typing
   while the page is busy loading and building INP behind it. (Where a browser can't do that, it draws here as before.) */
function ldTypeStart(L) {
  const cv = L.cv, dpr = Math.min(2, devicePixelRatio || 1), at = () => ({W: L.cv.clientWidth || innerWidth, H: L.cv.clientHeight || innerHeight, dpr});
  const init = {init: 1, ...at(), v: L.v, expect: ldNum('ldDur') || 1600, min: 0, calm: false};   // (always animated, even with Reduce Motion on: it's short, gentle, and the point of the screen)
  const here = canvas => { const S = {send: m => ldTypeMsg(L, m), raf: f => requestAnimationFrame(() => f())}; ldTypeEngine(S); S.onmsg({...init, canvas}); L.post = m => S.onmsg(m); };
  try {
    if (!cv.transferControlToOffscreen || typeof Worker === 'undefined') throw 0;
    const src = `const S={send:m=>postMessage(m),raf:f=>self.requestAnimationFrame?requestAnimationFrame(()=>f()):setTimeout(f,16)};(${ldTypeEngine})(S);onmessage=e=>S.onmsg(e.data);`;
    const wk = new Worker(URL.createObjectURL(new Blob([src], {type: 'text/javascript'}))), off = cv.transferControlToOffscreen();
    wk.onmessage = e => ldTypeMsg(L, e.data);
    wk.onerror = () => { const n = document.createElement('canvas'); L.cv.replaceWith(n); L.cv = n; L.worker = null; here(n); };   // (the worker failed: draw here instead)
    wk.postMessage({...init, canvas: off}, [off]); L.worker = wk; L.post = m => wk.postMessage(m);
  } catch (e) { here(cv); }
  L.onSize = () => L.post({size: 1, ...at()}); addEventListener('resize', L.onSize);
}
function ldTypeMsg(L, m) { if (m.fin && LD === L) ldFade(L); }
const ldCol = {inp: [205, 85, 72], expro: [168, 70, 62], blog: [330, 60, 72], exp: [42, 90, 64]};
function ldFrame(now) {
  const L = LD; if (!L) return;
  const cv = L.cv, dpr = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
  if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
  // the bar: by time while loading (toward 90%, slowing down), then quickly to the end
  const expect = Math.max(300, Math.min(8000, ldNum('ldDur') || 1600));
  if (!L.done) L.shown = .9 * (1 - Math.exp(-2.2 * (now - L.t0) / expect));
  else { const k = Math.min(1, (now - L.done) / L.fill); L.shown = L.from + (1 - L.from) * (1 - (1 - k) ** 2); if (now - L.done > L.fill + L.hold && !L.ending) { L.ending = true; setTimeout(() => ldFade(L), 0); } }
  L.el.querySelector('.ldbar i').style.width = (L.shown * 100).toFixed(1) + '%';
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, t = calm ? 0 : (now - L.t0) / 1000;
  if (L.kind === 'clock') { ldClock(c, W, H, L, now, calm); L.raf = requestAnimationFrame(ldFrame); return; }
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
  if (owner && page === 'inp' && !inpLoaded) return ldSet(.9);   // (INP's writing still on its way)
  ldEnd();
}

/* ===== EXPRO: THE CLOCK. Each dash on a clock is 10 hours of EXP (600 EXP); a clock holds 60 dashes (600 hours), then another
   clock starts. Past 30 clocks a dash stands for more hours (doubling), so the screen never crowds. All the clocks fill at once.
   The minutes hand sweeps clockwise to a random empty minute and leaves a dash there as it moves on: how far it has to go is
   set by how loading goes, so it's slow while loading is slow and whips around when it speeds up. The seconds hand just
   ticks, once a second. */
function ldClockMake(v) {
  let unit = 600; const D0 = Math.max(1, Math.floor(v / unit)); let D = D0;
  while (Math.ceil(D / 60) > 30) { unit *= 2; D = Math.max(1, Math.floor(v / unit)); }
  const clocks = [];
  for (let left = D; left > 0; left -= 60) {
    const n = Math.min(60, left), slots = [...Array(60).keys()].sort(() => Math.random() - .5).slice(0, n);
    let at = 0; const path = slots.map(sl => { let g = ((sl - at) % 60 + 60) % 60 || 60; at += g; return at; });   // (in minutes, always forward)
    clocks.push({n, slots, path, seen: new Map()});
  }
  return {clocks, unit};
}
const ldClockUnit = u => { const h = u / 60; return h >= 24 && h % 24 === 0 ? `${h / 24} days` : `${Math.round(h)} hours`; };
function ldClock(c, W, H, L, now, calm) {
  const C = L.clocks.length, cols = Math.max(1, Math.round(Math.sqrt(C * W / H))), rows = Math.ceil(C / cols);
  const cellW = W / cols, cellH = H * .78 / rows, R = Math.min(170, Math.min(cellW, cellH) * .38), day = L.el.classList.contains('ld-day');
  const ink = a => day ? `rgba(20,20,20,${a})` : `rgba(255,255,255,${Math.min(1, a * 1.4)})`, sec = Math.floor((now - L.t0) / 1000);
  L.clocks.forEach((k, i) => {
    const r = Math.floor(i / cols), inRow = r === rows - 1 ? C - r * cols : cols;
    const cx = W / 2 + (i % cols - (inRow - 1) / 2) * cellW, cy = H * .42 + (r - (rows - 1) / 2) * cellH;
    c.lineWidth = Math.max(day ? 1 : 1.6, R / (day ? 70 : 50)); c.strokeStyle = ink(day ? .55 : .85); c.beginPath(); c.arc(cx, cy, R, 0, 7); c.stroke();
    // where the minutes hand is: x dashes along its path
    const x = L.shown * k.n, j = Math.min(k.n - 1, Math.floor(x)), f = x - j, prev = j > 0 ? k.path[j - 1] : 0, m = x >= k.n ? k.path[k.n - 1] : prev + (k.path[j] - prev) * f;
    // the dashes it has left
    for (let d = 0; d < k.n; d++) {
      if (x < d + 1) break;
      const since = k.seen.get(d) ?? (k.seen.set(d, now), now), al = Math.min(1, (now - since) / 180), ang = k.slots[d] * Math.PI / 30 - Math.PI / 2, big = k.slots[d] % 5 === 0;
      const r1 = R * (big ? .82 : .88), r2 = R * .95;
      c.strokeStyle = ink(.85 * al); c.lineWidth = Math.max(1, R / (big ? 38 : 60)); c.beginPath(); c.moveTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1); c.lineTo(cx + Math.cos(ang) * r2, cy + Math.sin(ang) * r2); c.stroke();
    }
    const hand = (ang, len, w, a, col) => { c.strokeStyle = col || ink(a); c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(cx - Math.cos(ang) * len * .12, cy - Math.sin(ang) * len * .12); c.lineTo(cx + Math.cos(ang) * len, cy + Math.sin(ang) * len); c.stroke(); };
    hand(m * Math.PI / 30 - Math.PI / 2, R * .78, Math.max(1.5, R / 34), .9);
    const tick = calm ? 1 : Math.min(1, ((now - L.t0) % 1000) / 90), sa = (sec - 1 + tick) * Math.PI / 30 - Math.PI / 2;   // (a quick tick, then still)
    hand(sa, R * .9, Math.max(day ? 1 : 1.6, R / (day ? 110 : 80)), .9, day ? 'rgba(200,60,50,.9)' : '#ff5a48');
    c.fillStyle = ink(.9); c.beginPath(); c.arc(cx, cy, Math.max(2, R / 28), 0, 7); c.fill();
  });
}

/* ===== INP: THE TYPEWRITER, in 8-bit (drawn small, then blown up with no smoothing so every pixel shows). It runs on its own
   (ldTypeEngine, in a worker where it can), so nothing the page is doing can freeze it.
   A wizard types: two floating white gloves with purple cuffs hammer away at the keys in the middle of the screen, taking turns,
   hopping from key to key; each key they strike goes down and lights up, and the paper steps up. The paper flows out of the
   top of the carriage and up into the dark, one endless page, swaying more and fading the higher it gets. How many lines go by
   follows the words in INP, on a log scale (100 words: 6, 10,000: 24, a million: 42, never more than 80).
   IT GOES BY TIME, not by data: it always types for at least 1.7 seconds, paced to how long loading usually takes here.
   THE CARRIAGE IS THE PROGRESS BAR (and there's a pixel bar under the typewriter too): it starts on the right and slides left as
   it goes. When loading is done it reaches the end: the bell dings, the left glove takes the return lever and shoves the
   carriage back to the start (the paper feeds a line), and the wizard starts the next line as it fades into INP. */
function ldTypeEngine(S) {
  const C = {bg: '#0b0b10', body: '#3a3a4c', hi: '#5b5b74', lo: '#24242f', key: '#8e8ea8', keyTop: '#b4b4c8', keyOn: '#f2e27a', roll: '#17171f', knob: '#6a6a80',
    paper: '#ebe5d2', paperLo: '#c9c2ab', ink: '#5d5747', hand: '#f4f4f8', handLo: '#b8b8c8', cuff: '#6b3fc0', cuffHi: '#9a6ee8', star: '#ffd84a',
    line: '#2a2a36', bell: '#c9a640', ding: '#ffe86a', lever: '#a8a8bc'};
  const hash = n => { let x = (n | 0) * 374761393 + 668265263; x = (x ^ (x >>> 13)) * 1274126177; return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };
  const FONT = {D: ['110', '101', '101', '101', '110'], I: ['111', '010', '010', '010', '111'], N: ['1001', '1101', '1011', '1001', '1001'], G: ['011', '100', '101', '101', '011'], '!': ['1', '1', '1', '0', '1']};
  const mk = (w, h) => typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), {width: w, height: h});
  const ease = t => 1 - (1 - t) ** 3;
  let cv = null, W = 0, H = 0, dpr = 1, st = null, lo = null;
  const size = () => { if (cv) { cv.width = Math.max(1, Math.round(W * dpr)); cv.height = Math.max(1, Math.round(H * dpr)); } };
  S.onmsg = m => {
    if (m.init) {
      cv = m.canvas; W = m.W; H = m.H; dpr = m.dpr; size();
      st = {t0: performance.now(), last: performance.now(), lines: Math.max(6, Math.min(80, Math.round(6 + 9 * Math.log10(Math.max(100, m.v) / 100)))),
        expect: Math.max(300, Math.min(8000, m.expect)), min: m.min, calm: m.calm, ready: false, done: 0, from: 0, fill: 0, shown: 0, stepK: -1, stepV: 0, hands: null, fin: false};
      S.raf(frame);
    } else if (m.size) { W = m.W; H = m.H; dpr = m.dpr; size(); }
    else if (m.ready && st) st.ready = true;
    else if (m.stop && st) st.stop = true;
  };
  function frame() { if (!st || st.stop) return; try { draw(performance.now()); } catch (e) {} S.raf(frame); }
  function draw(now) {
    const L = st, RATE = Math.max(9, Math.min(22, 9 * 1600 / L.expect)), el = now - L.t0, calm = L.calm, dt = Math.min(100, now - L.last); L.last = now;
    // the pace: by time, toward 90% while loading (slowing down), then on to the end once loading is done (and 1.7s have gone by)
    if (!L.done && L.ready && el >= L.min) { L.done = now; L.from = L.shown; L.f = Math.max(.4, Math.min(1, el / 2500)); L.fill = (120 + 300 * (1 - L.shown)) * L.f; }   // (f: a quick load gets a quick ending)
    if (!L.done) L.shown = .9 * (1 - Math.exp(-2.2 * el / L.expect));
    else { const k = Math.min(1, (now - L.done) / L.fill); L.shown = L.from + (1 - L.from) * (1 - (1 - k) ** 2); }
    const f = L.f || 1, after = L.done ? (now - L.done - L.fill) / f : -1;   // (the ending's clock, sped up by f)
    if (after > 1000 && !L.fin) { L.fin = true; S.send({fin: 1}); }
    const P = Math.max(3, Math.round(Math.min(W, H) / 170)), w = Math.ceil(W / P), h = Math.ceil(H / P);
    if (!lo) lo = mk(w, h); if (lo.width !== w || lo.height !== h) { lo.width = w; lo.height = h; }
    const g = lo.getContext('2d'), R = (x, y, ww, hh, col) => { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), Math.round(ww), Math.round(hh)); };
    R(0, 0, w, h, C.bg);
    const cx = Math.round(w / 2), kbY = Math.round(h * .52);
    const ding = after >= 0 ? Math.min(1, after / 250) : 0, reach = after > 200 ? Math.min(1, (after - 200) / 300) : 0, push = after > 500 ? Math.min(1, (after - 500) / 380) : 0;
    const back = after > 900, typing = after < 0 || back;   // (typing, except while it dings and returns)
    // keystrokes: the gloves take turns; each one lifts, hops to its key and strikes it
    const tk = calm ? 0 : el / 1000 * RATE, k = Math.floor(tk), frac = tk - k, press = typing && !calm && frac > .3 && frac < .8;
    if (k !== L.stepK && after < 0) { L.stepK = k; L.stepV = L.shown; }
    if (after >= 0) L.stepV = 1;
    const n2 = back ? Math.floor((after - 900) / 1000 * RATE) : 0;   // (keys struck on the new line, after the return)
    const A = 16, car = push && !back ? Math.round(-A + 2 * A * ease(push)) : back ? A - Math.min(2 * A, n2) : Math.round(A - 2 * A * L.stepV);
    const rowH = 3, rollY = kbY - 24, feed = push ? ease(push) * rowH : 0, scroll = L.stepV * L.lines * rowH + feed;
    // the paper, from the carriage up into the dark: one endless page, swaying and fading as it rises
    const pw = 38, px0 = cx + car - pw / 2, typedRows = scroll / rowH, cur = Math.floor(typedRows), part = back ? Math.min(1, n2 / 26) : typedRows - cur;
    for (let y = rollY - 1; y >= 0; y--) {
      const up = (rollY - y) / rollY, sway = calm ? 0 : Math.round(Math.sin((y + scroll) / 14 + el / 900) * up * up * 6), x = px0 + sway;
      R(x, y, pw, 1, C.paper); R(x, y, 1, 1, C.paperLo); R(x + pw - 1, y, 1, 1, C.paperLo);
      const n = (scroll - (rollY - 3 - y)) / rowH, row = Math.floor(n), inRow = Math.floor((n - row) * rowH);   // (older rows higher up)
      if (inRow < 2 && rollY - y > 3) {
        const done = row < cur ? 1 : row === cur ? part : 0, end = Math.floor(4 + (pw - 8) * (.6 + hash(row) * .4) * done);
        for (let q = 4, wd = 0; q < end; q++) { if (wd <= 0) { wd = 2 + Math.floor(hash(row * 31 + q) * 6); q++; if (q >= end) break; } if ((q & 1) === 0 || inRow === 1) R(x + q, y, 1, 1, C.ink); wd--; }
      }
    }
    for (let y = 0; y < Math.min(rollY, 40); y++) for (let x = 0; x < w; x++) if (hash(x * 7 + y * 131) < (1 - y / 40) * .85) R(x, y, 1, 1, C.bg);   // (dithered into the dark)
    // the carriage: roller, knobs, the return lever on its left
    R(cx + car - 44, rollY, 88, 6, C.roll); R(cx + car - 44, rollY, 88, 1, C.lo);
    R(cx + car - 49, rollY - 1, 5, 8, C.knob); R(cx + car + 44, rollY - 1, 5, 8, C.knob);
    const lvX = cx + car - 49, lvY = rollY + 1; for (let i = 0; i < 9; i++) R(lvX - 2 - i, lvY - Math.floor(i * .6), 2, 2, C.lever);
    // the body and the bell
    [[-40, kbY - 18, 4], [-44, kbY - 14, 4], [-48, kbY - 10, 26], [-52, kbY + 16, 4]].forEach(([dx, y, hh]) => { R(cx + dx, y, -dx * 2, hh, C.body); R(cx + dx, y, -dx * 2, 1, C.hi); });
    R(cx - 52, kbY + 20, 104, 2, C.lo);
    const bx = cx + 40, by = kbY - 21, ringing = after >= 0 && after < 400 && Math.floor(after / 80) % 2 === 0;
    R(bx, by, 6, 3, ringing ? C.ding : C.bell); R(bx + 2, by - 1, 2, 1, ringing ? C.ding : C.bell);
    if (ding && after < 900) {   // DING!
      const ty = by - 8 - Math.round(ding * 5); g.globalAlpha = Math.max(0, 1 - Math.max(0, after - 550) / 350);
      let tx = bx - 6; for (const ch of 'DING!') { FONT[ch].forEach((r, yy) => [...r].forEach((b, xx) => { if (b === '1') R(tx + xx, ty + yy, 1, 1, C.ding); })); tx += FONT[ch][0].length + 1; }
      g.globalAlpha = 1;
    }
    // the keys: three rows in the middle; which one this keystroke hits (left glove on the left half, right glove on the right)
    const rows = [[kbY - 6, 10], [kbY + 1, 9], [kbY + 8, 8]], side = k % 2, ri = Math.floor(hash(k) * 3), nn = rows[ri][1], half = Math.floor(nn / 2);
    const q0 = side ? half + Math.floor(hash(k + 999) * (nn - half)) : Math.floor(hash(k + 999) * half);
    let tgt = null;
    rows.forEach(([y, n], r) => { const x0 = cx - (n * 9) / 2; for (let q = 0; q < n; q++) { const x = x0 + q * 9 + 2, hit = typing && r === ri && q === q0, on = hit && press;
      if (hit) tgt = {x, y}; R(x, y + (on ? 1 : 0), 5, 4, on ? C.keyOn : C.key); R(x, y + (on ? 1 : 0), 5, 1, on ? C.ding : C.keyTop); } });
    // the gloves: where each is headed, then glide there (quickly; they're pixels, so they snap to the grid)
    const rest = [{x: cx - 30, y: kbY + 14}, {x: cx + 19, y: kbY + 14}];
    if (!L.hands) L.hands = rest.map(p => ({...p}));
    const goal = L.hands.map((p, i) => ({x: p.x, y: p.y, up: 0}));
    if (typing && tgt && !calm) { goal[side] = {x: tgt.x - 1, y: tgt.y + (press ? 11 : 14), up: press ? 3 : 1}; goal[1 - side].y = Math.min(goal[1 - side].y, rest[1 - side].y + 4); }
    if (calm) goal.forEach((p, i) => Object.assign(p, rest[i]));
    if (reach && !back) { goal[0] = {x: lvX - 15, y: lvY + 6, up: 0}; }
    const a = 1 - Math.exp(-dt / 35);
    L.hands.forEach((p, i) => { if (reach && !back && i === 0 && push) { p.x = goal[0].x; p.y = goal[0].y; } else { p.x += (goal[i].x - p.x) * a; p.y += (goal[i].y - p.y) * a; } });
    const glove = (hx, hy, left, up) => {   // the palm's top left; the striking finger reaches up
      hx = Math.round(hx); hy = Math.round(hy);
      R(hx - 3, hy + 7, 17, 5, C.line); R(hx - 2, hy + 8, 15, 3, C.cuff); R(hx - 2, hy + 8, 15, 1, C.cuffHi); R(hx + 3, hy + 9, 3, 1, C.star); R(hx + 4, hy + 8, 1, 3, C.star);
      R(hx - 1, hy - 1, 13, 9, C.line); R(hx, hy, 11, 7, C.hand); R(hx, hy + 6, 11, 1, C.handLo);
      [0, 3, 6, 9].forEach((fx, i) => { const top = hy - (i === 0 || i === 3 ? 5 : 6) - (i === 1 ? up : 0);
        R(hx + fx - 1, top - 1, 4, hy - top + 1, C.line); R(hx + fx, top, 2, hy - top + 1, C.hand); R(hx + fx + 1, top + 1, 1, hy - top - 1, C.handLo); });
      const tx = left ? hx + 10 : hx - 3; R(tx - 1, hy, 5, 4, C.line); R(tx, hy + 1, 3, 2, C.hand);
    };
    const bob = i => calm ? 0 : Math.round(Math.sin(el / 380 + i * 2) * .8);
    L.hands.forEach((p, i) => glove(p.x, p.y + (typing && side === i ? 0 : bob(i)), i === 0, typing && side === i ? goal[i].up : 0));
    // the progress bar under it
    const barY = kbY + 34; R(cx - 41, barY - 1, 82, 5, C.line); R(cx - 40, barY, 80, 3, C.lo); R(cx - 40, barY, Math.round(80 * L.shown), 3, C.keyOn);
    const c = cv.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.imageSmoothingEnabled = false; c.clearRect(0, 0, cv.width, cv.height); c.drawImage(lo, 0, 0, w * P * dpr, h * P * dpr);
  }
}
if (!(window.parent !== window && /[?&]pane\b/.test(location.search))) ldStart();   // (not in INP's page beside another one)
