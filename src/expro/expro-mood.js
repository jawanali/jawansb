/* ===== EXPRO: MOOD (loads last). Log how you feel as often as you like: stars (how good it is) plus words from a grid of
   feelings laid out by energy (top = most energy) and pleasantness (right = most pleasant), in four colors:
   red (high energy, unpleasant), yellow (high energy, pleasant), blue (low energy, unpleasant), green (low energy, pleasant).
   Your day's mood is the average of that day's mood logs (also this week, this month). In the background EXPRO looks at
   what you did in the 3 hours before each mood log and keeps score: which things (and tags) tend to come before a better
   mood than usual, and which before a worse one.
   A mood log: {kind "mood", day, at (time), rating, words: [..], note}. Private; never sent to Google or EXP. */

// the grid, row by row from the most energy to the least, column by column from the least pleasant to the most
const XP_MOOD_GRID = [
  ['Enraged', 'Panicked', 'Stressed', 'Surprised', 'Excited', 'Ecstatic'],
  ['Furious', 'Anxious', 'Restless', 'Energized', 'Inspired', 'Elated'],
  ['Frustrated', 'Irritated', 'Tense', 'Upbeat', 'Motivated', 'Joyful'],
  ['Ashamed', 'Lonely', 'Bored', 'Content', 'Grateful', 'Fulfilled'],
  ['Hopeless', 'Sad', 'Tired', 'At ease', 'Calm', 'Peaceful'],
  ['Depressed', 'Exhausted', 'Drained', 'Sleepy', 'Relaxed', 'Serene']
];
const XP_MOOD_COL = ['#d9483b', '#e8b52e', '#4f7fcf', '#4ea872'];   // red, yellow, blue, green
const XP_MOOD_STARS = [1, 1.5, 2.5, 3.5, 4, 5];   // what a word's column suggests for stars
const xpMoodQuad = (r, c) => (r < 3 ? 0 : 2) + (c < 3 ? 0 : 1);
const xpMoodColor = (r, c) => { const q = xpMoodQuad(r, c), d = Math.max(Math.abs(r - 2.5), Math.abs(c - 2.5)); return {bg: XP_MOOD_COL[q], a: .45 + d / 2.5 * .55}; };   // stronger toward the corners
const xpMoodPos = w => { for (let r = 0; r < 6; r++) { const c = XP_MOOD_GRID[r].indexOf(w); if (c >= 0) return [r, c]; } return null; };
const xpMoodWordColor = w => { const p = xpMoodPos(w); return p ? XP_MOOD_COL[xpMoodQuad(...p)] : '#888'; };

const xpMoods = () => all.filter(x => x.kind === 'mood');
const xpMoodAvg = l => { l = l.filter(m => m.rating); return l.length ? l.reduce((s, m) => s + m.rating, 0) / l.length : null; };
const xpDayMood = k => xpMoodAvg(xpMoods().filter(m => m.day === k));

/* --- the sheet --- */
let xpMoodF = null;
function xpMoodOpen() { const n = new Date(); xpMoodF = {at: p2(n.getHours()) + ':' + p2(n.getMinutes()), rating: 0, words: [], note: '', touched: false}; }
function xpMoodHtml() {
  const f = xpMoodF;
  return `<div class="xlwiz xlsheet"><div class="xlcard xlmoodcard">
    <h2>How do you feel?</h2>
    <div class="xlmgrid"><span class="xlmax xlmy">more energy</span>
      ${XP_MOOD_GRID.map((row, r) => row.map((w, c) => { const col = xpMoodColor(r, c), on = f.words.includes(w);
        return `<button class="xlmw${on ? ' on' : ''}" data-act="xlmoodw" data-v="${esc(w)}" style="--mc:${col.bg};--ma:${col.a}">${esc(w)}</button>`; }).join('')).join('')}
      <span class="xlmax xlmx">more pleasant</span></div>
    <label>Mood</label>${xpStarPick('mood', f.rating)}
    <div class="xlrow2"><label>When<input type="time" id="xmAt" value="${f.at}"></label></div>
    <textarea id="xmNote" class="xldesc" rows="2" placeholder="What's going on? (optional)">${esc(f.note)}</textarea>
    <div class="xlbtns"><button class="go" data-act="xlmoodsave">SAVE</button><button class="go2" data-act="xlmoodx">CANCEL</button></div>
  </div></div>`;
}
function xpMoodSave() {
  const f = xpMoodF;
  if (!f.rating) return flash('Pick how good your mood is (stars)');
  const t = xpView > xpToday() ? xpToday() : xpView;
  let at = new Date(`${t === xpToday() ? xpKey(new Date()) : t}T${$('xmAt').value || f.at}`); if (at - Date.now() > 3 * 36e5) at = new Date(+at - 864e5);
  const m = {id: xpId('m'), kind: 'mood', is_public: false, day: t, at: at.toISOString(), rating: f.rating, words: f.words.length ? f.words : undefined, note: ($('xmNote').value || '').trim() || undefined, created: new Date().toISOString()};
  xpMoodF = null;
  xpSave([m], `Mood logged: ${f.rating} stars${f.words.length ? ', ' + f.words.join(', ').toLowerCase() : ''}`);
}

/* --- what comes before a better or worse mood: each mood log is compared to your usual mood, and the difference is credited
       to everything you did (and every tag) in the 3 hours before it --- */
function xpMoodLinks() {
  const ms = xpMoods().filter(m => m.rating && m.at); if (ms.length < 3) return null;
  const mean = xpMoodAvg(ms), by = new Map();
  const acts = xpActs().filter(a => a.end && a.what !== 'procrast');
  for (const m of ms) {
    const t = +new Date(m.at), seen = new Set();
    acts.filter(a => { const e = +new Date(a.end); return e <= t && e > t - 3 * 36e5; }).forEach(a => {
      [[key(a.title), a.title], ...tagsOf(a, 'types').filter(g => !XP_AUTO_TAGS.includes(key(g))).map(g => ['#' + key(g), g + ' (tag)'])].forEach(([k, n]) => {
        if (seen.has(k)) return; seen.add(k);
        const o = by.get(k) || {n, d: [], r: []}; o.n = n; o.d.push(m.rating - mean); o.r.push(a.rating || 0); by.set(k, o);
      });
    });
  }
  const l = [...by.values()].filter(o => o.d.length >= 2).map(o => ({n: o.n, d: xpAvg(o.d), c: o.d.length}));
  return {mean, up: l.filter(o => o.d >= .25).sort((a, b) => b.d - a.d).slice(0, 4), down: l.filter(o => o.d <= -.25).sort((a, b) => a.d - b.d).slice(0, 4)};
}

/* --- the MOOD box (right column) and the mood line in Today --- */
function xpMoodBoxHtml() {
  const t = xpToday(), wk = xpMon(t), mo = t.slice(0, 8) + '01', ms = xpMoods();
  const rows = [['Today', ms.filter(m => m.day === t)], ['This week', ms.filter(m => m.day >= wk)], ['This month', ms.filter(m => m.day >= mo)], ['All time', ms]];
  const words = new Map(); ms.filter(m => m.day >= wk).forEach(m => (m.words || []).forEach(w => words.set(w, (words.get(w) || 0) + 1)));
  const top = [...words.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6), links = xpMoodLinks();
  return `<div class="xlmoodbox"><h4 class="xlqh">MOOD</h4>${rows.map(([n, l]) => { const a = xpMoodAvg(l); return `<div class="xlmrow"><small>${n.toUpperCase()}</small><b>${a != null ? a.toFixed(2) : '-'}</b></div>`; }).join('')}
    ${top.length ? `<p class="xlmtop">${top.map(([w, c]) => `<span class="chip" style="background:${xpMoodWordColor(w)};color:${ink(xpMoodWordColor(w))}">${esc(w)}${c > 1 ? ' ' + c : ''}</span>`).join('')}</p>` : ''}
    ${links && (links.up.length || links.down.length) ? `<div class="xlmlinks">${links.up.length ? `<small>BEFORE A BETTER MOOD</small>${links.up.map(o => `<p class="good">${esc(o.n)} <em>+${o.d.toFixed(1)}</em></p>`).join('')}` : ''}
      ${links.down.length ? `<small>BEFORE A WORSE MOOD</small>${links.down.map(o => `<p class="bad">${esc(o.n)} <em>${o.d.toFixed(1)}</em></p>`).join('')}` : ''}</div>` : ''}
  </div>`;
}
// a mood log as a row in your day's list
const xpMoodRow = m => `<li class="xlrow xlmoodrow"><span class="xltm">${xpClock(m.at)}</span><span class="xlti"><b>Mood</b>${(m.words || []).length ? `<span class="xltagrow">${m.words.map(w => `<span class="chip xlchip" style="background:${xpMoodWordColor(w)};color:${ink(xpMoodWordColor(w))}">${esc(w)}</span>`).join('')}</span>` : ''}${m.note ? `<small>${esc(m.note)}</small>` : ''}</span>
  <span class="rt xlst">${stars(m.rating)}</span><button class="xldx" data-act="xlmooddel" data-v="${m.id}" aria-label="Delete this mood log">x</button></li>`;

/* --- clicks --- */
document.addEventListener('click', ev => {
  if (page !== 'expro') return;
  const b = ev.target.closest('[data-act^="xlmood"]'); if (!b) return;
  const a = b.dataset.act, v = b.dataset.v;
  if (a === 'xlmood') { xpMoodOpen(); renderExpro(); }
  else if (a === 'xlmoodstats') { const c = xpCfg(); xpSave([{...c, showMood: c.showMood ? undefined : true}]); }   // folded in the quality of life box (remembered on every device)
  else if (a === 'xlmoodx') { xpMoodF = null; renderExpro(); }
  else if (a === 'xlmoodsave') xpMoodSave();
  else if (a === 'xlmooddel') xpDelete([v], 'Mood log deleted');
  else if (a === 'xlmoodw' && xpMoodF) {   // a word: on or off; the first word picked suggests stars (you can change them)
    const f = xpMoodF; if ($('xmAt')) f.at = $('xmAt').value || f.at; if ($('xmNote')) f.note = $('xmNote').value;
    f.words = f.words.includes(v) ? f.words.filter(w => w !== v) : [...f.words, v].slice(-4);
    const p = xpMoodPos(v); if (p && !f.touched && f.words.includes(v)) f.rating = XP_MOOD_STARS[p[1]];
    renderExpro();
  }
});

// LOG MOOD takes the average color of the feelings you've picked today (each word's grid color, as strong as on the grid)
function xpMoodBtnStyle() {
  const ws = xpMoods().filter(m => m.day === xpToday()).flatMap(m => m.words || []); if (!ws.length) return '';
  const rgb = ws.map(w => { const p = xpMoodPos(w), c = xpMoodColor(...p), h = c.bg; return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) * c.a + 255 * (1 - c.a)); });
  const avg = [0, 1, 2].map(i => Math.round(rgb.reduce((s, x) => s + x[i], 0) / rgb.length)), hex = '#' + avg.map(v => v.toString(16).padStart(2, '0')).join('');
  return ` style="background:${hex};border-color:${hex};color:${ink(hex)}" title="Today's feelings: ${esc([...new Set(ws)].join(', '))}"`;
}
