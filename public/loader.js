/* ===== THE LOADING SCREENS (V0.0.8). EXPRO: a clock (ldClockMake). INP: a typewriter (ldTypeMake). The rest: a dark field of glass towers, after the PlayStation 2's start-up screen. They light up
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
  const kind = mode === 'expro' ? 'clock' : mode === 'inp' ? 'type' : 'towers';
  if (kind === 'clock') { el.classList.add(new Date().getHours() >= 5 && new Date().getHours() < 17 ? 'ld-day' : 'ld-night'); }
  LD = {mode, kind, v, ...(kind === 'clock' ? ldClockMake(v) : kind === 'type' ? ldTypeMake(v) : ldTowers(v)), p: 0, shown: 0, done: false, t0: performance.now(), el, cv: el.querySelector('canvas'), lit: new Map(),
    hold: kind === 'clock' ? 600 : kind === 'type' ? 1550 : LD_RISE + LD_HOLD};
  if (kind === 'clock') el.querySelector('.ldcount').textContent = v ? `${v.toLocaleString()} EXP · a dash is ${ldClockUnit(LD.unit)}` : '';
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
  else { const k = Math.min(1, (now - L.done) / L.fill); L.shown = L.from + (1 - L.from) * (1 - (1 - k) ** 2); if (now - L.done > L.fill + L.hold) ldFade(L); }
  L.el.querySelector('.ldbar i').style.width = (L.shown * 100).toFixed(1) + '%';
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, t = calm ? 0 : (now - L.t0) / 1000;
  if (L.kind !== 'towers') { (L.kind === 'clock' ? ldClock : ldType)(c, W, H, L, now, calm); L.raf = requestAnimationFrame(ldFrame); return; }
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
  const ink = a => day ? `rgba(20,20,20,${a})` : `rgba(235,235,235,${a})`, sec = Math.floor((now - L.t0) / 1000);
  L.clocks.forEach((k, i) => {
    const r = Math.floor(i / cols), inRow = r === rows - 1 ? C - r * cols : cols;
    const cx = W / 2 + (i % cols - (inRow - 1) / 2) * cellW, cy = H * .42 + (r - (rows - 1) / 2) * cellH;
    c.lineWidth = Math.max(1, R / 70); c.strokeStyle = ink(.55); c.beginPath(); c.arc(cx, cy, R, 0, 7); c.stroke();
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
    hand(sa, R * .9, Math.max(1, R / 110), .9, 'rgba(200,60,50,.9)');
    c.fillStyle = ink(.9); c.beginPath(); c.arc(cx, cy, Math.max(2, R / 28), 0, 7); c.fill();
  });
}

/* ===== INP: THE TYPEWRITER. Two floating hands type; the paper streams up out of the roller and off the top of the screen,
   one continuous page. How many lines it types follows the words in INP, on a log scale (100 words: 6 lines, 10,000: 24,
   a million: 42, never more than 80). At 100% the bell dings, a hand pushes the return lever, the carriage slides back. */
function ldTypeMake(v) {
  const lines = Math.max(6, Math.min(80, Math.round(6 + 9 * Math.log10(Math.max(100, v) / 100))));
  let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, text = [];
  for (let i = 0; i < lines + 30; i++) { const w = []; let x = 0, end = .55 + rnd() * .45; while (x < end) { const l = .04 + rnd() * .12; w.push([x, Math.min(end, x + l)]); x += l + .025; } text.push(w); }
  return {lines, text, keys: [...Array(400)].map(() => [Math.floor(rnd() * 3), rnd()])};
}
function ldType(c, W, H, L, now, calm) {
  const S = Math.min(W * .9, H * .62, 560), cx = W / 2, base = H * .6, ink = '#e9e5db', body = '#2a2a2d', after = L.done ? now - L.done - L.fill : -1;
  // the end: ding (0-350ms), the hand reaches the lever (350-800), pushes (800-1150): the carriage slides back and the paper moves up a line
  const ding = after >= 0 ? Math.min(1, after / 350) : 0, reach = after > 350 ? Math.min(1, (after - 350) / 450) : 0, push = after > 800 ? Math.min(1, (after - 800) / 350) : 0;
  const ease = k => 1 - (1 - k) ** 3, car = push ? Math.sin(Math.PI * push) * S * .07 : 0;   // (a push to the right, and it springs back)
  const rollY = base - S * .2, pw = S * .46, lh = S * .034, typed = L.shown * L.lines, cur = Math.min(L.lines, Math.floor(typed)), part = typed - cur;
  const carX = cx + car;   // (the carriage: roller and paper)
  // the paper, streaming up from the roller
  const lift = (typed + (push ? ease(push) : 0)) * lh, top = -10;
  c.fillStyle = ink; c.fillRect(carX - pw / 2, top, pw, rollY - top);
  c.fillStyle = 'rgba(0,0,0,.08)'; c.fillRect(carX - pw / 2, top, 3, rollY - top);
  for (let i = 0; i <= cur; i++) {
    const y = rollY - S * .03 - (cur - i) * lh - (part * lh) - (lift - typed * lh); if (y < top - lh) continue; if (y > rollY - 4) continue;
    const ws = L.text[i], upto = i < cur ? 1 : part;
    c.fillStyle = 'rgba(40,40,40,.55)';
    ws.forEach(([a, b]) => { const end = Math.min(b, upto * (ws[ws.length - 1][1])); if (a >= end) return; c.fillRect(carX - pw / 2 + pw * (.08 + a * .84), y - lh * .25, pw * .84 * (end - a), lh * .32); });
  }
  // the roller, its knobs and the return lever (left)
  const rr = S * .045, rw = S * .62;
  c.fillStyle = '#1b1b1d'; c.fillRect(carX - rw / 2, rollY - rr, rw, rr * 2);
  c.fillStyle = 'rgba(255,255,255,.08)'; c.fillRect(carX - rw / 2, rollY - rr, rw, rr * .5);
  c.fillStyle = '#3a3a3e'; [-1, 1].forEach(sd => { c.beginPath(); c.arc(carX + sd * (rw / 2 + rr * .6), rollY, rr * .9, 0, 7); c.fill(); });
  const lvx = carX - rw / 2 - rr * .6, lvy = rollY - rr * .2, lex = lvx - S * .12, ley = lvy - S * .07;
  c.strokeStyle = '#8a8a90'; c.lineWidth = S * .012; c.lineCap = 'round'; c.beginPath(); c.moveTo(lvx, lvy); c.lineTo(lex, ley); c.stroke();
  // the body and its keys
  c.fillStyle = body; c.beginPath(); c.moveTo(cx - S * .38, base - S * .14); c.lineTo(cx + S * .38, base - S * .14); c.lineTo(cx + S * .47, base + S * .2); c.lineTo(cx - S * .47, base + S * .2); c.closePath(); c.fill();
  c.fillStyle = 'rgba(255,255,255,.06)'; c.fillRect(cx - S * .38, base - S * .14, S * .76, S * .012);
  // the bell (right), ringing
  const bx = cx + S * .33, by = base - S * .1; c.fillStyle = ding && ding < 1 ? '#e8d27a' : '#77716a'; c.beginPath(); c.arc(bx, by, S * .022, Math.PI, 0); c.fill();
  if (ding) { c.globalAlpha = Math.max(0, 1 - Math.max(0, after - 500) / 700); c.fillStyle = '#f0e6c0'; c.font = `${Math.round(S * .045)}px Georgia, serif`; c.textAlign = 'center'; c.fillText('ding', bx + S * .02, by - S * .05 - ding * S * .03); c.globalAlpha = 1; }
  const rowsY = [base - S * .05, base + S * .03, base + S * .11], kr = S * .024, typing = !L.done || after < 0, stroke = calm ? 0 : (now - L.t0) / 1000 * 12, k = Math.floor(stroke), dip = typing ? Math.sin(Math.PI * (stroke - k)) : 0, key = L.keys[k % L.keys.length];
  rowsY.forEach((y, ri) => { const n = 10 - ri, span = S * (.66 + ri * .06); for (let q = 0; q < n; q++) {
    const x = cx - span / 2 + span * (q + .5) / n, on = typing && key[0] === ri && Math.floor(key[1] * n) === q && dip > .3;
    c.fillStyle = on ? '#d9d6cf' : '#4a4a50'; c.beginPath(); c.arc(x, y + (on ? 2 : 0), kr, 0, 7); c.fill(); c.strokeStyle = 'rgba(255,255,255,.15)'; c.lineWidth = 1; c.stroke(); } });
  // the hands: floating, ghostly; the one that's typing dips onto its key
  const hand = (x, y, flip, press) => {
    c.save(); c.translate(x, y); c.scale(flip, 1); c.fillStyle = 'rgba(236,236,240,.82)'; c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = 1;
    const u = S * .02;
    c.beginPath(); c.roundRect(-u * 2.6, -u * 4.6, u * 5.2, u * 4.2, u * 1.4); c.fill();   // palm
    [[-2.2, 2.6], [-.9, 3.2], [.4, 3.1], [1.6, 2.4]].forEach(([fx, fl], i) => { c.beginPath(); c.roundRect(u * fx, -u * 1.2, u * 1, u * fl + (i === 1 ? press * u * 1.2 : 0), u * .5); c.fill(); });
    c.beginPath(); c.roundRect(u * 2.2, -u * 3.6, u * 2.4, u * .95, u * .45); c.fill();   // thumb
    c.restore();
  };
  const lhX = cx - S * .17 + (reach ? (lex - (cx - S * .17)) * ease(reach) : 0), lhY = base - S * .09 + (reach ? (ley - (base - S * .09)) * ease(reach) : 0);
  const left = k % 2 === 0;
  hand(lhX, lhY + (typing && left ? dip * S * .02 : 0), 1, typing && left ? dip : 0);
  hand(cx + S * .17, base - S * .09 + (typing && !left ? dip * S * .02 : 0), -1, typing && !left ? dip : 0);
}
ldStart();
