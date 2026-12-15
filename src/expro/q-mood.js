/* ===== EXPRO: MOOD. Log how you feel as often as you like: stars, plus words from a grid of feelings laid out by energy
   (top = most) and pleasantness (right = most), in four colors: red (high energy, unpleasant), yellow (high energy,
   pleasant), blue (low energy, unpleasant), green (low energy, pleasant). The first word you pick suggests the stars.
   Your mood for a day, week or month is the average of its mood logs. EXPRO also keeps score of what you did in the
   3 hours before each mood log: which types and quests tend to come before a better mood than usual, and which a worse one.
   A mood log: {kind "mood", day, at (time), rating, words: [..], note}. Private: never on EXP or Google. --- */

const Q_MOOD_GRID = [
  ['Enraged', 'Panicked', 'Stressed', 'Surprised', 'Excited', 'Ecstatic'],
  ['Furious', 'Anxious', 'Restless', 'Energized', 'Inspired', 'Elated'],
  ['Frustrated', 'Irritated', 'Tense', 'Upbeat', 'Motivated', 'Joyful'],
  ['Ashamed', 'Lonely', 'Bored', 'Content', 'Grateful', 'Fulfilled'],
  ['Hopeless', 'Sad', 'Tired', 'At ease', 'Calm', 'Peaceful'],
  ['Depressed', 'Exhausted', 'Drained', 'Sleepy', 'Relaxed', 'Serene']
];
const Q_MOOD_COL = ['#d9483b', '#e8b52e', '#4f7fcf', '#4ea872'];   // red, yellow, blue, green
const Q_MOOD_STARS = [1, 1.5, 2.5, 3.5, 4, 5];   // what a word's column suggests
const qMoodQuad = (r, c) => (r < 3 ? 0 : 2) + (c < 3 ? 0 : 1);
const qMoodColor = (r, c) => { const d = Math.max(Math.abs(r - 2.5), Math.abs(c - 2.5)); return {bg: Q_MOOD_COL[qMoodQuad(r, c)], a: .45 + d / 2.5 * .55}; };   // stronger toward the corners
const qMoodPos = w => { for (let r = 0; r < 6; r++) { const c = Q_MOOD_GRID[r].indexOf(w); if (c >= 0) return [r, c]; } return null; };
const qMoodWordColor = w => { const p = qMoodPos(w); return p ? Q_MOOD_COL[qMoodQuad(...p)] : '#888'; };
const qMoods = () => all.filter(x => x.kind === 'mood');
const qMoodAvg = l => { l = l.filter(m => m.rating); return l.length ? l.reduce((s, m) => s + m.rating, 0) / l.length : null; };
const qMoodsOn = k => qMoods().filter(m => m.day === k).map(m => ({...m, mood: true, title: 'Mood', start: m.at, dateOnly: false}));

/* --- the sheet --- */
let qMoodF = null;
function qMoodOpen() { qMoodF = {at: qHM(new Date().toISOString()), rating: 0, words: [], note: '', touched: false}; }
function qMoodHtml() {
  const f = qMoodF;
  return `<div class="qov"><div class="qcard qmoodcard"><h2>How do you feel?</h2>
    <div class="qmgrid"><span class="qmax qmy">more energy</span>
      ${Q_MOOD_GRID.map((row, r) => row.map((w, c) => { const col = qMoodColor(r, c);
        return `<button class="qmw${f.words.includes(w) ? ' on' : ''}" data-act="qmword" data-v="${esc(w)}" style="--mc:${col.bg};--ma:${col.a}">${esc(w)}</button>`; }).join('')).join('')}
      <span class="qmax qmx">more pleasant</span></div>
    <label>Mood</label><div class="qmstars" data-qmstar="1">${stars(f.rating)}</div>
    <div class="qrowin"><label class="qmat">When<input type="time" id="qmAt" value="${f.at}"></label></div>
    <textarea id="qmNote" rows="2" placeholder="What's going on? (optional)">${esc(f.note)}</textarea>
    <div class="xlbtns"><button class="go" data-act="qmsave">SAVE</button><button class="go2" data-act="qmx">CANCEL</button></div></div></div>`;
}
function qMoodRead() { if ($('qmAt')) qMoodF.at = $('qmAt').value || qMoodF.at; if ($('qmNote')) qMoodF.note = $('qmNote').value; }
function qMoodSave() {
  qMoodRead(); const f = qMoodF;
  if (!f.rating) return flash('Pick how good your mood is (stars)');
  let at = new Date(`${qToday()}T${f.at}`); if (at - Date.now() > 3 * 36e5) at = new Date(+at - 864e5);   // "11:50pm" just after midnight: last night
  const m = {id: qId('md'), kind: 'mood', is_public: false, day: qDay(at), at: at.toISOString(), rating: f.rating, words: f.words.length ? f.words : undefined, note: f.note.trim() || undefined, created: new Date().toISOString()};
  qMoodF = null;
  qPut([m], `Mood logged: ${f.rating} stars${f.words.length ? ', ' + f.words.join(', ').toLowerCase() : ''}`);
}

/* --- what comes before a better or worse mood: each mood log is compared to your usual mood, and the difference is
       credited to every type you finished in the 3 hours before it --- */
function qMoodLinks() {
  const ms = qMoods().filter(m => m.rating && m.at); if (ms.length < 3) return null;
  const mean = qMoodAvg(ms), by = new Map(), done = qLogs().filter(l => qStateOf(l) === 'done' && l.start);
  for (const m of ms) {
    const t = +new Date(m.at), seen = new Set();
    done.filter(l => { const e = +new Date(l.end || l.start); return e <= t && e > t - 3 * 36e5; }).forEach(l => {
      (l.types || []).map(n => [key(n), n]).forEach(([k, n]) => {
        if (seen.has(k)) return; seen.add(k);
        const o = by.get(k) || {n, d: []}; o.d.push(m.rating - mean); by.set(k, o);
      });
    });
  }
  const avg = l => l.reduce((a, b) => a + b, 0) / l.length;
  const l = [...by.values()].filter(o => o.d.length >= 2).map(o => ({n: o.n, d: avg(o.d)}));
  return {up: l.filter(o => o.d >= .25).sort((a, b) => b.d - a.d).slice(0, 4), down: l.filter(o => o.d <= -.25).sort((a, b) => a.d - b.d).slice(0, 4)};
}

/* --- the MOOD box (right column) --- */
function qMoodBoxHtml() {
  const t = qToday(), wk = qMon(t), mo = t.slice(0, 8) + '01', ms = qMoods(), hide = qCfg().hideMood;
  const head = `<div class="qboxh"><h4 class="qh">MOOD</h4><button class="link" data-act="qmfold">${hide ? 'Show' : 'Hide'}</button></div>`;
  if (hide) return `<div class="qmoodbox">${head}</div>`;
  if (!ms.length) return `<div class="qmoodbox">${head}<p class="mute qsmall">Nothing yet: LOG MOOD at the top.</p></div>`;
  const words = new Map(); ms.filter(m => m.day >= wk).forEach(m => (m.words || []).forEach(w => words.set(w, (words.get(w) || 0) + 1)));
  const top = [...words.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6), links = qMoodLinks();
  return `<div class="qmoodbox">${head}${[['Today', ms.filter(m => m.day === t)], ['This week', ms.filter(m => m.day >= wk)], ['This month', ms.filter(m => m.day >= mo)], ['All time', ms]].map(([n, l]) => { const a = qMoodAvg(l); return `<p class="qmrow"><small>${n.toUpperCase()}</small><b>${a != null ? a.toFixed(2) : '-'}</b></p>`; }).join('')}
    ${top.length ? `<p class="qchips">${top.map(([w, c]) => `<span class="chip" style="background:${qMoodWordColor(w)};color:${ink(qMoodWordColor(w))}">${esc(w)}${c > 1 ? ' ' + c : ''}</span>`).join('')}</p>` : ''}
    ${links && (links.up.length || links.down.length) ? `<div class="qmlinks">${links.up.length ? `<small>BEFORE A BETTER MOOD</small>${links.up.map(o => `<p class="good">${esc(o.n)} <em>+${o.d.toFixed(1)}</em></p>`).join('')}` : ''}
      ${links.down.length ? `<small>BEFORE A WORSE MOOD</small>${links.down.map(o => `<p class="bad">${esc(o.n)} <em>${o.d.toFixed(1)}</em></p>`).join('')}` : ''}</div>` : ''}</div>`;
}
// a mood log as a row in the day's list
const qMoodRow = m => `<div class="qrow qmoodrow" style="--c:${m.words && m.words.length ? qMoodWordColor(m.words[0]) : '#888'}"><div class="qrh"><span class="qrt">${qClock(qMin(m.at))}</span>
  <span class="qrb"><b>Mood</b><small>${(m.words || []).map(esc).join(', ')}${m.note ? (m.words ? ' · ' : '') + esc(m.note) : ''}</small></span>
  <span class="qrs">${stars(m.rating)}<button class="link" data-act="qmdel" data-v="${m.id}">Delete</button></span></div></div>`;
// LOG MOOD takes the average color of today's feelings
function qMoodBtnStyle() {
  const ws = qMoods().filter(m => m.day === qToday()).flatMap(m => m.words || []); if (!ws.length) return '';
  const rgb = ws.map(w => { const c = qMoodColor(...qMoodPos(w)); return [1, 3, 5].map(i => parseInt(c.bg.slice(i, i + 2), 16) * c.a + 255 * (1 - c.a)); });
  const hex = '#' + [0, 1, 2].map(i => Math.round(rgb.reduce((s, x) => s + x[i], 0) / rgb.length).toString(16).padStart(2, '0')).join('');
  return ` style="background:${hex};border-color:${hex};color:${ink(hex)}" title="Today's feelings: ${esc([...new Set(ws)].join(', '))}"`;
}

/* --- clicks --- */
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-act^="qm"]'); if (!b || page !== 'expro') return;
  const a = b.dataset.act, v = b.dataset.v;
  if (a === 'qmood') { qMoodOpen(); renderExpro(); }
  else if (a === 'qmx') { qMoodF = null; renderExpro(); }
  else if (a === 'qmsave') qMoodSave();
  else if (a === 'qmfold') qCfgSave({hideMood: qCfg().hideMood ? undefined : true});
  else if (a === 'qmdel') { if (!b.dataset.arm) { b.dataset.arm = 1; b.textContent = 'Tap again'; return; } qDel([v], 'Mood log deleted'); }
  else if (a === 'qmword' && qMoodF) {
    qMoodRead(); const f = qMoodF;
    f.words = f.words.includes(v) ? f.words.filter(w => w !== v) : [...f.words, v].slice(-4);
    const p = qMoodPos(v); if (p && !f.touched && f.words.includes(v)) f.rating = Q_MOOD_STARS[p[1]];
    renderExpro();
  }
});
// the mood's stars: tap or slide, half stars
document.addEventListener('pointerdown', ev => {
  const box = ev.target.closest && ev.target.closest('[data-qmstar]'); if (!box || !qMoodF) return;
  ev.preventDefault();
  const set = e2 => { const r = box.firstElementChild.getBoundingClientRect(); qMoodF.rating = Math.min(5, Math.max(.5, Math.ceil((e2.clientX - r.left) / r.width * 10) / 2)); qMoodF.touched = true; box.innerHTML = stars(qMoodF.rating); };
  set(ev); const mv = e2 => set(e2), up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); };
  addEventListener('pointermove', mv); addEventListener('pointerup', up);
});

/* ===== THE DAY ITSELF, on the Day and List views:
   - TOOK THE DAY OFF: a box to tick. Not "did nothing": the day you decided not to stay on top of things. Counted for the
     week, month, year and all time beside EXP and quality of life.
   - DAY RATING: stars for the whole day, once it's over (or tonight). It counts toward quality of life weighted by a tenth
     of the EXP earned that day (Q_DAYW): a 1000 EXP day rated 2.5 counts like 100 rated minutes at 2.5, beside the
     minutes of every quest you rated. A day with no EXP earned has no weight. Quality of life for days, weeks and months
     uses it; EXP's own numbers (by type) don't, since a day isn't one type.
   Saved: {kind "qday", id "qd-<day>", day, off, rate}. Private: never on EXP or Google. --- */
const Q_DAYW = .1;
const qDays = () => all.filter(x => x.kind === 'qday');
const qDayRec = k => all.find(x => x.id === 'qd-' + k);
const qDaysOff = (a, b) => qDays().filter(d => d.off && d.day >= a && d.day <= b).length;
// quality of life of some logs: each rated quest by its minutes, plus each rated day (between a and b) by a tenth of its EXP
function qQolOf(L, a, b) {
  const d = L.filter(e => (e.state || 'done') === 'done'); let w = 0, s = 0;
  d.filter(e => e.rating).forEach(e => { const m = minsOf(e); w += m; s += e.rating * m; });
  const ex = new Map(); L.forEach(e => ex.set(e.day, (ex.get(e.day) || 0) + expOf(e)));
  qDays().filter(r => r.rate && r.day >= a && r.day <= b).forEach(r => { const x = Math.max(0, ex.get(r.day) || 0) * Q_DAYW; w += x; s += r.rate * x; });
  return w ? s / w : null;
}
function qDaySet(k, patch) {
  const r = {id: 'qd-' + k, kind: 'qday', is_public: false, day: k, ...(qDayRec(k) || {}), ...patch};
  return qPut([r], patch.off != null ? (patch.off ? 'Took the day off' : 'Not a day off') : patch.rate ? `Rated the day ${patch.rate} / 5` : 'Day rating cleared');
}
function qDayMeHtml(k) {
  const r = qDayRec(k) || {}, past = k <= qToday();
  return `<div class="qdayme"><label class="chk"><input type="checkbox" data-qdoff="${k}"${r.off ? ' checked' : ''}> Took the day off</label>
    ${past ? `<span class="qdrate"><small>DAY RATING</small><span class="qmstars" data-qdstar="${k}">${stars(r.rate || 0)}</span>${r.rate ? `<b>${r.rate}</b><button class="link" data-act="qdrx" data-v="${k}">Clear</button>` : ''}</span>` : ''}</div>`;
}
document.addEventListener('change', ev => { const k = ev.target.dataset && ev.target.dataset.qdoff; if (k) qDaySet(k, {off: ev.target.checked || undefined}); });
document.addEventListener('click', ev => { const b = ev.target.closest && ev.target.closest('[data-act="qdrx"]'); if (b) qDaySet(b.dataset.v, {rate: undefined}); });
// the day's stars: tap or slide, half stars; saved when you let go
document.addEventListener('pointerdown', ev => {
  const box = ev.target.closest && ev.target.closest('[data-qdstar]'); if (!box) return;
  ev.preventDefault(); let v = 0;
  const set = e2 => { const r = box.firstElementChild.getBoundingClientRect(); v = Math.min(5, Math.max(.5, Math.ceil((e2.clientX - r.left) / r.width * 10) / 2)); box.innerHTML = stars(v); };
  set(ev); const mv = e2 => set(e2), up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); qDaySet(box.dataset.qdstar, {rate: v}); };
  addEventListener('pointermove', mv); addEventListener('pointerup', up);
});
