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
    hold: kind === 'clock' ? 600 : kind === 'type' ? 1500 : LD_RISE + LD_HOLD};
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
  if (L.done) return;
  const early = L.kind === 'type' ? LD_TYPEMIN - (performance.now() - L.t0) : 0;   // (the typewriter always types a while first)
  if (early > 0) { if (!L.wait) { L.wait = true; ldNote(L); setTimeout(() => { L.wait = false; if (LD === L) ldEnd(); }, early); } return; }
  L.done = performance.now(); L.from = L.shown; L.fill = LD_FILL + 550 * (1 - L.shown);   // (more left to light: a little longer, so they still come in one by one)
  const took = L.ready || L.done - L.t0, was = ldNum('ldDur'); localStorage.setItem('ldDur', String(Math.round(was ? was * .6 + took * .4 : took)));
}
// INP's page is heavy to build: it waits behind the typewriter (ldHold), and builds after the carriage return, under its last frame
const LD_TYPEMIN = 1700, ldHold = () => !!(LD && LD.kind === 'type' && !LD.released);
function ldNote(L) { if (!L.ready) L.ready = performance.now() - L.t0; }
function ldRelease(L) { if (L.released) return; L.released = true; try { if (typeof render === 'function' && loaded) render(); } catch (e) { console.error(e); } }
function ldFade(L) { if (L.fading) return; ldRelease(L); L.fading = true; L.el.classList.add('out'); setTimeout(() => { cancelAnimationFrame(L.raf); L.el.remove(); if (LD === L) LD = null; }, LD_FADE); }
const ldCol = {inp: [205, 85, 72], expro: [168, 70, 62], blog: [330, 60, 72], exp: [42, 90, 64]};
function ldFrame(now) {
  const L = LD; if (!L) return;
  const cv = L.cv, dpr = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
  if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
  // the bar: by time while loading (toward 90%, slowing down), then quickly to the end
  const expect = Math.max(L.kind === 'type' ? LD_TYPEMIN : 700, Math.min(8000, ldNum('ldDur') || 1600));
  if (!L.done) L.shown = .9 * (1 - Math.exp(-2.2 * (now - L.t0) / expect));
  else { const k = Math.min(1, (now - L.done) / L.fill); L.shown = L.from + (1 - L.from) * (1 - (1 - k) ** 2); if (now - L.done > L.fill + L.hold && !L.ending) { L.ending = true; setTimeout(() => ldFade(L), 0); } }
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

/* ===== INP: THE TYPEWRITER, in 8-bit (drawn small, then blown up with no smoothing so every pixel shows).
   The keys sit in the middle of the screen; two hands reach up from the bottom edge and type on them: each keystroke presses
   a key down and steps the paper up. The paper flows out of the top of the carriage and up into the dark, one endless page,
   swaying more and fading the higher it gets. How many lines go by follows the words in INP, on a log scale (100 words: 6,
   10,000: 24, a million: 42, never more than 80).
   THE CARRIAGE IS THE PROGRESS BAR: it starts on the right and slides left as loading goes, like a real one moving along a
   line. At 100% it has reached the end: the bell dings, the left hand leaves the keys, takes the return lever and shoves the
   carriage all the way back to the start (the paper feeds one more line), and it fades into INP. */
const LDP = {bg: '#0b0b10', body: '#3a3a4c', hi: '#5b5b74', lo: '#24242f', key: '#8e8ea8', keyTop: '#b4b4c8', keyOn: '#f2e27a', roll: '#17171f', knob: '#6a6a80',
  paper: '#ebe5d2', paperLo: '#c9c2ab', ink: '#5d5747', hand: '#f4f4f8', handLo: '#b8b8c8', cuff: '#6b3fc0', cuffHi: '#9a6ee8', star: '#ffd84a', line: '#2a2a36', bell: '#c9a640', ding: '#ffe86a', lever: '#a8a8bc'};
function ldTypeMake(v) {
  const lines = Math.max(6, Math.min(80, Math.round(6 + 9 * Math.log10(Math.max(100, v) / 100))));
  const lo = document.createElement('canvas');
  return {lines, lo, stepK: -1, stepV: 0};
}
const ldHash = n => { let x = (n | 0) * 374761393 + 668265263; x = (x ^ (x >>> 13)) * 1274126177; return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };
const LD_FONT = {D: ['110', '101', '101', '101', '110'], I: ['111', '010', '010', '010', '111'], N: ['1001', '1101', '1011', '1001', '1001'], G: ['011', '100', '101', '101', '011'], '!': ['1', '1', '1', '0', '1']};
function ldType(c, W, H, L, now, calm) {
  const P = Math.max(3, Math.round(Math.min(W, H) / 170)), w = Math.ceil(W / P), h = Math.ceil(H / P), lo = L.lo;
  if (lo.width !== w || lo.height !== h) { lo.width = w; lo.height = h; }
  const g = lo.getContext('2d'), R = (x, y, ww, hh, col) => { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), Math.round(ww), Math.round(hh)); };
  g.clearRect(0, 0, w, h); R(0, 0, w, h, LDP.bg);
  const cx = Math.round(w / 2), kbY = Math.round(h * .55), after = L.done ? now - L.done - L.fill : -1, typing = after < 0;
  // keystrokes: 12 a second while loading; the paper and the carriage move a step with each one
  const k = calm ? 0 : Math.floor((now - L.t0) / 1000 * 12), frac = calm ? 0 : ((now - L.t0) / 1000 * 12) % 1, press = typing && frac < .5;
  if (k !== L.stepK || !typing) { L.stepK = k; L.stepV = L.shown; }
  const ease = t => 1 - (1 - t) ** 3, ding = after >= 0 ? Math.min(1, after / 300) : 0, reach = after > 300 ? Math.min(1, (after - 300) / 380) : 0, push = after > 680 ? Math.min(1, (after - 680) / 420) : 0;
  const A = 16, car = push ? Math.round(-A + 2 * A * ease(push)) : Math.round(A - 2 * A * L.stepV);   // (right to left as it loads; shoved back at the end)
  const rowH = 3, rollY = kbY - 24, feed = push ? ease(push) * rowH : 0, scroll = L.stepV * L.lines * rowH + feed;
  // the paper, from the carriage up into the dark: one endless page, swaying and fading as it rises
  const pw = 38, px0 = cx + car - pw / 2;
  for (let y = rollY - 1; y >= 0; y--) {
    const up = (rollY - y) / rollY, sway = calm ? 0 : Math.round(Math.sin((y + scroll) / 14 + (now - L.t0) / 900) * up * up * 6), x = px0 + sway;
    R(x, y, pw, 1, LDP.paper); R(x, y, 1, 1, LDP.paperLo); R(x + pw - 1, y, 1, 1, LDP.paperLo);
    // the writing on it: rows of 2-pixel letters in words (the row at the roller is the one being typed)
    const n = (scroll - (rollY - 3 - y)) / rowH, row = Math.floor(n), inRow = Math.floor((n - row) * rowH);   // (older rows higher up)
    if (inRow < 2 && rollY - y > 3) {
      const typedRows = scroll / rowH, cur = Math.floor(typedRows), part = typedRows - cur;
      const done = row < cur ? 1 : row === cur ? part : 0, end = Math.floor(4 + (pw - 8) * (.6 + ldHash(row) * .4) * done);
      for (let q = 4, wd = 0; q < end; q++) { if (wd <= 0) { wd = 2 + Math.floor(ldHash(row * 31 + q) * 6); q++; if (q >= end) break; } if ((q & 1) === 0 || inRow === 1) R(x + q, y, 1, 1, LDP.ink); wd--; }
    }
  }
  // fade into the dark at the top: dithered bands
  for (let y = 0; y < Math.min(rollY, 40); y++) for (let x = 0; x < w; x++) if (ldHash(x * 7 + y * 131) < (1 - y / 40) * .85) R(x, y, 1, 1, LDP.bg);
  // the carriage: roller, knobs, the return lever on its left
  R(cx + car - 44, rollY, 88, 6, LDP.roll); R(cx + car - 44, rollY, 88, 1, LDP.lo);
  R(cx + car - 49, rollY - 1, 5, 8, LDP.knob); R(cx + car + 44, rollY - 1, 5, 8, LDP.knob);
  const lvX = cx + car - 49, lvY = rollY + 1; for (let i = 0; i < 9; i++) R(lvX - 2 - i, lvY - Math.floor(i * .6), 2, 2, LDP.lever);
  // the body (stacked steps, narrower at the top) and the bell
  [[-40, kbY - 18, 4], [-44, kbY - 14, 4], [-48, kbY - 10, 26], [-52, kbY + 16, 4]].forEach(([dx, y, hh]) => { R(cx + dx, y, -dx * 2, hh, LDP.body); R(cx + dx, y, -dx * 2, 1, LDP.hi); });
  R(cx - 52, kbY + 20, 104, 2, LDP.lo);
  const bx = cx + 40, by = kbY - 21, ringing = ding > 0 && ding < 1 || (after > 0 && after < 500 && Math.floor(after / 80) % 2 === 0);
  R(bx, by, 6, 3, ringing ? LDP.ding : LDP.bell); R(bx + 2, by - 1, 2, 1, ringing ? LDP.ding : LDP.bell);
  if (ding) {   // DING!
    const ty = by - 8 - Math.round(ding * 5), alpha = Math.max(0, 1 - Math.max(0, after - 700) / 400); g.globalAlpha = alpha;
    let tx = bx - 6; for (const ch of 'DING!') { LD_FONT[ch].forEach((r, yy) => [...r].forEach((b, xx) => { if (b === '1') R(tx + xx, ty + yy, 1, 1, LDP.ding); })); tx += LD_FONT[ch][0].length + 1; }
    g.globalAlpha = 1;
  }
  // the keys: three rows in the middle of the screen; the one being struck goes down and lights up
  const rows = [[kbY - 6, 10], [kbY + 1, 9], [kbY + 8, 8]], strike = typing ? [Math.floor(ldHash(k) * 3), ldHash(k + 999)] : null, pos = [];
  rows.forEach(([y, n], ri) => { const sp = 9, x0 = cx - (n * sp) / 2; for (let q = 0; q < n; q++) { const x = x0 + q * sp + 2, on = strike && press && strike[0] === ri && Math.floor(strike[1] * n) === q;
    R(x, y + (on ? 1 : 0), 5, 4, on ? LDP.keyOn : LDP.key); R(x, y + (on ? 1 : 0), 5, 1, on ? LDP.ding : LDP.keyTop); pos.push({ri, q, x, y, on}); } });
  // the hands, from the bottom edge: forearms, palms, fingers up on the keys; the one striking reaches to its key
  const hit = pos.find(p => p.on);
  // the hands: floating white gloves with a wizard's flared purple cuffs (a gold star on each), bobbing over the keys
  const drawHand = (hx, hy, side, reachTo, bob) => {   // hx, hy: the palm's top left; side -1 = left hand (thumb on its right)
    hy += bob;
    R(hx - 3, hy + 7, 17, 5, LDP.line); R(hx - 2, hy + 8, 15, 3, LDP.cuff); R(hx - 2, hy + 8, 15, 1, LDP.cuffHi); R(hx + 4, hy + 9, 1, 1, LDP.star); R(hx + 3, hy + 9, 3, 1, LDP.star); R(hx + 4, hy + 8, 1, 3, LDP.star);
    R(hx - 1, hy - 1, 13, 9, LDP.line); R(hx, hy, 11, 7, LDP.hand); R(hx, hy + 6, 11, 1, LDP.handLo);
    [0, 3, 6, 9].forEach((fx, i) => { const reachF = reachTo && reachTo.f === i, top = hy - (i === 0 || i === 3 ? 5 : 6) - (reachF ? reachTo.up : 0);
      R(hx + fx - 1, top - 1, 4, hy - top + 1, LDP.line); R(hx + fx, top, 2, hy - top + 1, LDP.hand); R(hx + fx + 1, top + 1, 1, hy - top - 1, LDP.handLo); });
    const tx = side < 0 ? hx + 10 : hx - 3; R(tx - 1, hy, 5, 4, LDP.line); R(tx, hy + 1, 3, 2, LDP.hand);
  };
  const leftActive = hit && hit.x < cx, f = hit ? Math.min(3, Math.max(0, Math.floor(((hit.x - (leftActive ? cx - 40 : cx)) / 40) * 4))) : 0;
  // the left hand: on the keys, or (at the end) up to the lever and along with it
  let lhx = cx - 30, lhy = kbY + 12;
  if (reach || push) { const tx = lvX - 16, ty = lvY + 5, e = ease(reach); lhx = Math.round(lhx + (tx - lhx) * e); lhy = Math.round(lhy + (ty - lhy) * e); }
  const bob = i => calm ? 0 : Math.round(Math.sin((now - L.t0) / 420 + i * 2));
  drawHand(lhx, lhy, -1, leftActive && typing ? {f, up: 2} : null, reach || push ? 0 : bob(0));
  drawHand(cx + 19, kbY + 12, 1, hit && !leftActive && typing ? {f, up: 2} : null, bob(1));
  c.imageSmoothingEnabled = false; c.drawImage(lo, 0, 0, w * P, h * P);
}
ldStart();
