/* ===== EXPRO: the rest of the morning (loads after expro.js, which it adds to).
   "What else happened this morning?" Six quick logs, each an activity with stars like everything else:
     bathroom (pee / poop / both, how long), freshening up (teeth, shower, shave, trim, hair, minox), outfit (the pieces you
     wore; every piece is remembered), exercise (run / swim / bike: distance and time; lift: weight and reps per set),
     breakfast (what you ate; calories estimated from a built-in food list) and time with family.
   Exercise counts 2x toward quality of life. Two days without it, or three without a shower, shave or doing your hair,
   and EXPRO says so at the top. Exercise and a shower not done yet today wait in "Still to do today"; push one to tomorrow
   and tomorrow it's marked as put off until you do it.
   Activity details are kept in "x": bm {t}, fresh {did}, outfit {pieces}, exercise {kind, bike, dist, unit, sets: [{lift, w, reps}]},
   breakfast {text, kcal, items: [{n, q, kcal}]}. Put-off things are kept on the day: xpday.putOff = ['exercise', 'shower']. */

XP_W.exercise = 2;
const XP_QUICK = [['bm', 'Bathroom'], ['fresh', 'Freshen up'], ['outfit', 'Outfit'], ['exercise', 'Exercise'], ['breakfast', 'Breakfast'], ['family', 'Family time']];
const XP_FRESH = [['teeth', 'Brushed teeth'], ['shower', 'Showered'], ['shave', 'Shaved'], ['trim', 'Trimmed'], ['hair', 'Made hair'], ['minox', 'Minox']];
const XP_EX = [['run', 'Run'], ['swim', 'Swim'], ['lift', 'Lift'], ['bike', 'Bike']];
const XP_UNITS = ['mi', 'km', 'm', 'yd'];

/* --- looking things up by day (rebuilt whenever the page draws) --- */
let xpIdx = null;
const xpDayActs = k => { if (!xpIdx) { xpIdx = new Map(); xpActs().forEach(a => { if (!xpIdx.has(a.day)) xpIdx.set(a.day, []); xpIdx.get(a.day).push(a); }); } return xpIdx.get(k) || []; };
const xpFreshOn = (k, d) => xpDayActs(k).some(a => a.what === 'fresh' && ((a.x || {}).did || []).includes(d));
const xpExOn = k => xpDayActs(k).some(a => a.what === 'exercise');
const xpUsedDay = k => xpDayActs(k).length > 0 || !!xpMorning(k);
const xpSince = test => { for (let i = 0; i < 400; i++) if (test(xpShift(xpToday(), -i))) return i; return null; };   // days since you last did it (0 = today)
const xpGaps = test => {   // the average number of days between times you did it
  const l = [...new Set(xpActs().map(a => a.day))].filter(test).sort();
  return l.length > 1 ? (new Date(l[l.length - 1] + 'T12:00') - new Date(l[0] + 'T12:00')) / 864e5 / (l.length - 1) : null;
};
// habits that come from what you log rather than the morning questions: a day you used EXPRO without doing it counts as "not"
const xpActHabit = (id, n, test) => ({id, n, tone: 1, f: (r, k) => test(k) ? true : k === xpToday() || !xpUsedDay(k) ? null : false});
XP_HABITS.push(xpActHabit('exercise', 'Exercised', xpExOn), xpActHabit('teeth', 'Brushed teeth', k => xpFreshOn(k, 'teeth')), xpActHabit('shower', 'Showered', k => xpFreshOn(k, 'shower')),
  xpActHabit('hair', 'Made hair', k => xpFreshOn(k, 'hair')), xpActHabit('minox', 'Minox', k => xpFreshOn(k, 'minox')));

/* --- bathroom numbers --- */
function xpBath() {
  const days = new Map(); xpActs().filter(a => a.what === 'bm').forEach(a => { if (!days.has(a.day)) days.set(a.day, []); days.get(a.day).push(a); });
  const past = [...days.entries()].filter(([k]) => k !== xpToday()).map(([, l]) => l), all1 = past.flat(), today = days.get(xpToday()) || [];
  return {days: past.length, perDay: past.length ? all1.length / past.length : null, min: xpAvg(all1.map(a => a.minutes)), rating: xpAvg(all1.map(a => a.rating)),
    today: today.length, todayMin: xpAvg(today.map(a => a.minutes))};
}

/* --- warnings at the top --- */
function xpAlerts() {
  const l = [], t = xpToday(), used = xpActs().length > 0;
  if (!used) return l;
  const ex = xpSince(xpExOn); if (ex == null || ex >= 2) l.push(ex == null ? 'No exercise logged yet' : `No exercise in ${ex} days`);
  for (const [d, n] of [['shower', 'No shower'], ['shave', 'No shave'], ['hair', 'Hair not done']]) { const s = xpSince(k => xpFreshOn(k, d)); if (s != null && s >= 3) l.push(`${n} in ${s} days`); }
  const b = xpBath();
  if (b.days >= 5) {
    if (b.today > Math.ceil(b.perDay)) l.push(`Bathroom ${b.today} times today, usually ${b.perDay.toFixed(1)}`);
    if (b.todayMin != null && b.todayMin > b.min * 1.25) l.push(`Bathroom trips taking ${Math.round(b.todayMin)}m today, usually ${Math.round(b.min)}m`);
  }
  xpPending().filter(p => p.hound).forEach(p => l.push(`${p.n}: you put it off yesterday`));
  return l;
}
// exercise and a shower not done yet today; ones you put off yesterday are marked
function xpPending() {
  const t = xpToday(), r = xpDayRec(t), y = xpDayRec(xpShift(t, -1)), off = (r && r.putOff) || [], yOff = (y && y.putOff) || [];
  if (!xpMorning(t) || xpView !== t) return [];
  return [['exercise', 'Exercise', xpExOn(t)], ['shower', 'Shower', xpFreshOn(t, 'shower')]].filter(([k, , done]) => !done && !off.includes(k))
    .map(([k, n]) => ({k, n, hound: yOff.includes(k)}));
}

/* --- the quick-log menu and its forms --- */
let xpForm = null;
function xpQuickHtml() {
  if (xpForm) return xpFormHtml();
  const pend = xpPending(), am = xpView === xpToday() && new Date().getHours() < 12;
  return `${pend.length ? `<div class="xlpend"><h4>STILL TO DO TODAY</h4>${pend.map(p => `<div class="${p.hound ? 'hound' : ''}"><b>${p.n}</b>${p.hound ? '<em>put off yesterday</em>' : ''}
      <button class="go2" data-act="xlform" data-v="${p.k === 'shower' ? 'fresh' : 'exercise'}">LOG IT</button>${p.hound ? '' : `<button class="link" data-act="xloff" data-v="${p.k}">Tomorrow</button>`}</div>`).join('')}</div>` : ''}
    <h4 class="xlqh">${am ? 'WHAT ELSE HAPPENED THIS MORNING?' : 'QUICK LOG'}</h4>
    <div class="xlquick">${XP_QUICK.map(([k, n]) => `<button class="tag" data-act="xlform" data-v="${k}">${n}</button>`).join('')}</div>`;
}
const xpNowHM = () => { const n = new Date(); return p2(n.getHours()) + ':' + p2(n.getMinutes()); };
function xpFormOpen(w) {
  const last = [...xpActs()].reverse().find(a => a.what === w), lx = (last && last.x) || {};
  xpForm = {w, at: xpNowHM(), rating: 0, h: 0, m: {bm: 5, fresh: 20, breakfast: 15, family: 60, exercise: 30}[w] || 0,
    t: null, did: [], pieces: [], kind: lx.kind || 'run', bike: lx.bike || 'real', dist: '', unit: lx.unit || 'mi', sets: [{lift: '', w: '', reps: ''}], text: '', manual: {}};
  if (xpForm.m >= 60) { xpForm.h = Math.floor(xpForm.m / 60); xpForm.m %= 60; }
  if (w === 'exercise' && last && lx.kind === 'lift') xpForm.sets = lx.sets.map(s => ({...s}));   // last lift day's sets, to beat
}
const xpTogs = (k, opts, cur, multi) => `<div class="xltogs">${opts.map(([v, n]) => `<button class="tag${(multi ? (cur || []).includes(v) : cur === v) ? ' on' : ''}" data-act="xltog" data-k="${k}" data-v="${v}"${multi ? ' data-multi="1"' : ''}>${n}</button>`).join('')}</div>`;
const xpTimeFields = (f, label = 'Took') => `<div class="xlrow2"><label>Ended<input type="time" data-xv="at" value="${f.at}"></label>
  <label>${label}<span class="xlhm"><input type="number" min="0" max="23" inputmode="numeric" data-xv="h" value="${f.h}"><small>hours</small><input type="number" min="0" max="59" inputmode="numeric" data-xv="m" value="${f.m}"><small>minutes</small></span></label></div>`;
function xpFormHtml() {
  const f = xpForm, name = XP_QUICK.find(x => x[0] === f.w)[1];
  let body = '';
  if (f.w === 'bm') body = `${xpTogs('t', [['pee', 'Pee'], ['poop', 'Poop'], ['both', 'Both']], f.t)}${xpTimeFields(f)}<label>How was it?</label>`;
  if (f.w === 'fresh') body = `${xpTogs('did', XP_FRESH, f.did, 1)}${xpTimeFields(f)}<label>How do you feel?</label>`;
  if (f.w === 'family') body = `${xpTimeFields(f, 'How long')}<label>How was it?</label>`;
  if (f.w === 'outfit') {
    const known = xpPieces().filter(p => !f.pieces.some(x => key(x) === key(p.n)));
    body = `<div class="xldchips">${f.pieces.map(p => `<span class="chip">${esc(p)}<button class="xldx" data-act="xlpiecex" data-v="${esc(p)}" aria-label="Remove ${esc(p)}">x</button></span>`).join('') || '<span class="mute">Tap what you wore, or add a piece.</span>'}</div>
      <div class="xlrowin"><input id="xlPiece" placeholder="Add a piece (e.g. black jeans)" maxlength="60" autocomplete="off"><button class="go2" data-act="xlpiece">ADD</button></div>
      ${known.length ? `<div class="xltogs xlknown">${known.slice(0, 40).map(p => `<button class="tag" data-act="xlpiecep" data-v="${esc(p.n)}">${esc(p.n)}</button>`).join('')}</div>` : ''}
      ${xpBestOutfits().length ? `<label>Wear again</label><div class="xltogs">${xpBestOutfits().map(o => `<button class="tag" data-act="xloutfit" data-v="${esc(JSON.stringify(o.pieces))}">${esc(o.pieces.join(', '))} <small>${o.rating}</small></button>`).join('')}</div>` : ''}
      <label>How do you like it?</label>`;
  }
  if (f.w === 'exercise') {
    body = xpTogs('kind', XP_EX, f.kind) + (f.kind === 'bike' ? xpTogs('bike', [['real', 'Real'], ['stationary', 'Stationary']], f.bike) : '');
    if (f.kind === 'lift') {
      const lifts = [...new Set(xpActs().flatMap(a => a.what === 'exercise' && a.x && a.x.sets ? a.x.sets.map(s => s.lift) : []).filter(Boolean))];
      body += `<datalist id="xlLifts">${lifts.map(n => `<option value="${esc(n)}">`).join('')}</datalist>
        <div class="xlsets"><div class="xlsetsh"><span>Lift</span><span>Weight (lb)</span><span>Reps</span><span></span></div>${f.sets.map((s, i) => `<div><input list="xlLifts" data-xset="${i}:lift" value="${esc(s.lift)}" placeholder="Bench press" autocomplete="off"><input type="number" inputmode="decimal" data-xset="${i}:w" value="${s.w}"><input type="number" inputmode="numeric" data-xset="${i}:reps" value="${s.reps}"><button class="link" data-act="xlsetx" data-v="${i}" aria-label="Remove set">x</button></div>`).join('')}</div>
        <button class="link" data-act="xlset">+ Another set</button>`;
    } else body += `<div class="xlrow2"><label>Distance<span class="xlhm"><input type="number" min="0" step="0.01" inputmode="decimal" data-xv="dist" value="${f.dist}"><select data-xv="unit">${XP_UNITS.map(u => `<option${u === f.unit ? ' selected' : ''}>${u}</option>`).join('')}</select></span></label></div>`;
    body += `${xpTimeFields(f)}<label>How was it?</label>`;
  }
  if (f.w === 'breakfast') {
    const e = xpFood(f.text, f.manual);
    body = `<textarea id="xlFood" data-xv="text" rows="2" placeholder="2 eggs, toast with butter, half an avocado, coffee with milk">${esc(f.text)}</textarea>
      ${e.items.length ? `<ul class="xlfood">${e.items.map(i => `<li><span>${esc(i.part)}</span>${i.kcal != null && !i.manual ? `<b>${Math.round(i.kcal)}</b>` : `<input type="number" inputmode="numeric" data-xkcal="${esc(i.part)}" value="${i.manual ? i.kcal : ''}" placeholder="cal">`}</li>`).join('')}<li class="tot"><span>About</span><b>${Math.round(e.kcal)} cal</b></li></ul>` : ''}
      ${xpTimeFields(f)}<label>How was it?</label>`;
  }
  return `<div class="xlform"><h4 class="xlqh">${name.toUpperCase()}</h4>${body}${xpStarPick('form', f.rating)}
    <div class="xlbtns"><button class="go" data-act="xlformsave">SAVE</button><button class="link" data-act="xlformx">Cancel</button></div></div>`;
}
function xpFormSave() {
  const f = xpForm, min = (+f.h || 0) * 60 + (+f.m || 0);
  const err = f.w === 'bm' && !f.t ? 'Pee, poop or both?' : f.w === 'fresh' && !f.did.length ? 'What did you do?' : f.w === 'outfit' && !f.pieces.length ? 'Add what you wore'
    : f.w === 'exercise' && f.kind === 'lift' && !f.sets.some(s => s.lift && +s.reps) ? 'Add a lift with its reps' : f.w === 'breakfast' && !f.text.trim() ? 'What did you eat?'
    : f.w !== 'outfit' && !(min > 0) ? 'How long did it take?' : !f.rating ? 'Pick a star rating' : '';
  if (err) return flash(err);
  const mins = f.w === 'outfit' ? 1 : min;
  let end = new Date(`${xpView === xpToday() ? xpKey(new Date()) : xpView}T${f.at || '12:00'}`);
  if (end - Date.now() > 3 * 36e5) end = new Date(+end - 864e5);   // after midnight, "11:30pm" means last night
  const start = new Date(+end - mins * 6e4);
  const kinds = Object.fromEntries(XP_EX), d = f.dist ? `${+f.dist} ${f.unit}` : '';
  let title = 'Time with family', x = {}, types = ['Family'], desc;
  if (f.w === 'bm') { title = `Bathroom (${f.t})`; x = {t: f.t}; types = ['Bathroom']; }
  if (f.w === 'fresh') { title = 'Freshened up'; x = {did: f.did}; types = ['Grooming']; desc = XP_FRESH.filter(([k]) => f.did.includes(k)).map(x => x[1]).join(', '); }
  if (f.w === 'outfit') { title = 'Outfit'; x = {pieces: f.pieces}; types = ['Outfit']; desc = f.pieces.join(', '); }
  if (f.w === 'exercise') {
    const sets = f.sets.filter(s => s.lift && +s.reps).map(s => ({lift: s.lift.trim(), w: +s.w || 0, reps: +s.reps}));
    x = f.kind === 'lift' ? {kind: 'lift', sets} : {kind: f.kind, dist: +f.dist || null, unit: f.unit, ...(f.kind === 'bike' ? {bike: f.bike} : {})};
    title = f.kind === 'lift' ? 'Lift' : `${kinds[f.kind]}${f.kind === 'bike' && f.bike === 'stationary' ? ' (stationary)' : ''}${d ? ' ' + d : ''}`;
    types = ['Exercise']; desc = f.kind === 'lift' ? sets.map(s => `${s.lift}: ${s.w ? s.w + ' lb x ' : ''}${s.reps}`).join('\n') : undefined;
  }
  if (f.w === 'breakfast') { const e = xpFood(f.text, f.manual); title = 'Breakfast'; x = {text: f.text.trim(), kcal: Math.round(e.kcal), items: e.items.map(i => ({n: i.part, kcal: i.kcal != null ? Math.round(i.kcal) : null}))}; types = ['Food']; desc = `${f.text.trim()}\nAbout ${Math.round(e.kcal)} calories`; }
  const a = {id: xpId('a'), kind: 'act', is_public: false, what: f.w, x, title, desc, day: xpView, start: start.toISOString(), end: end.toISOString(), minutes: mins, rating: f.rating,
    types, people: [], places: [], created: new Date().toISOString()};
  xpForm = null;
  xpSave([a], `Logged "${title}"`);
}

/* --- clothes: every piece you've worn, and the outfits you liked most --- */
function xpPieces() {
  const m = new Map();
  xpActs().filter(a => a.what === 'outfit').forEach(a => ((a.x || {}).pieces || []).forEach(p => { const k = key(p), o = m.get(k) || {n: p, worn: 0, r: [], last: ''}; o.worn++; o.r.push(a.rating); if (a.day > o.last) { o.last = a.day; o.n = p; } m.set(k, o); }));
  return [...m.values()].sort((a, b) => b.worn - a.worn || b.last.localeCompare(a.last));
}
function xpBestOutfits() {
  const m = new Map();
  xpActs().filter(a => a.what === 'outfit' && a.x && a.x.pieces).forEach(a => { const k = a.x.pieces.map(key).sort().join('|'), o = m.get(k) || {pieces: a.x.pieces, r: []}; o.r.push(a.rating); m.set(k, o); });
  return [...m.values()].map(o => ({...o, rating: Math.round(xpAvg(o.r) * 10) / 10})).filter(o => o.rating >= 3.5).sort((a, b) => b.rating - a.rating || b.r.length - a.r.length).slice(0, 4);
}

/* --- the numbers below the streaks --- */
function xpAmStats() {
  const acts = xpActs(), ex = acts.filter(a => a.what === 'exercise'), wk = xpShift(xpToday(), -6), mo = xpShift(xpToday(), -29), out = [];
  if (ex.length) {
    const lifts = new Map();
    ex.filter(a => a.x && a.x.sets).sort((a, b) => a.day.localeCompare(b.day)).forEach(a => a.x.sets.forEach(s => { const k = key(s.lift), o = lifts.get(k) || {n: s.lift, first: s, best: s, last: s, lastDay: a.day}; if (s.w * s.reps > o.best.w * o.best.reps) o.best = s; o.last = s; o.lastDay = a.day; lifts.set(k, o); }));
    const dist = k => { const l = ex.filter(a => a.x && a.x.kind === k && a.x.dist && a.day >= mo); return l.length ? `${XP_EX.find(x => x[0] === k)[1]}: ${Math.round(l.reduce((s, a) => s + a.x.dist, 0) * 10) / 10} ${l[l.length - 1].x.unit} in ${l.length} times` : ''; };
    const days = new Set(ex.map(a => a.day));
    out.push(['EXERCISE', [`${[...days].filter(k => k >= wk).length} days this week, ${[...days].filter(k => k >= mo).length} in the last 30`, ...['run', 'swim', 'bike'].map(dist).filter(Boolean).map(x => x + ' (30 days)'),
      ...[...lifts.values()].map(o => `${o.n}: best ${o.best.w ? o.best.w + ' lb x ' : ''}${o.best.reps}, last ${o.last.w ? o.last.w + ' lb x ' : ''}${o.last.reps}${o.last.w > o.first.w ? `, up from ${o.first.w}` : ''}`)]]);
  }
  const b = xpBath();
  if (b.days) out.push(['BATHROOM', [`${b.perDay.toFixed(1)} times a day, ${Math.round(b.min)}m each, ${b.rating.toFixed(1)} stars on average`, `Today: ${b.today}${b.todayMin != null ? `, ${Math.round(b.todayMin)}m each` : ''}`]]);
  const g = [['shave', 'Shave'], ['trim', 'Trim']].map(([d, n]) => { const v = xpGaps(k => xpFreshOn(k, d)), s = xpSince(k => xpFreshOn(k, d)); return s == null ? '' : `${n}: ${v ? `every ${v.toFixed(1)} days, ` : ''}last ${s ? s + ' day' + (s > 1 ? 's' : '') + ' ago' : 'today'}`; }).filter(Boolean);
  const sh = xpSince(k => xpFreshOn(k, 'shower')); if (sh != null) g.unshift(`Shower: last ${sh ? sh + ' day' + (sh > 1 ? 's' : '') + ' ago' : 'today'}`);
  if (g.length) out.push(['GROOMING', g]);
  const p = xpPieces(); if (p.length) out.push(['CLOSET', [...p.slice(0, 8).map(o => `${o.n}: worn ${o.worn}x, ${xpAvg(o.r).toFixed(1)} stars`), ...xpBestOutfits().slice(0, 2).map(o => `Best outfit: ${o.pieces.join(', ')} (${o.rating})`)]]);
  const bf = acts.filter(a => a.what === 'breakfast' && a.x && a.x.kcal); if (bf.length) out.push(['BREAKFAST', [`About ${Math.round(xpAvg(bf.map(a => a.x.kcal)))} calories on average (${bf.length} logged)`]]);
  return out.length ? `<div class="xlstats">${out.map(([h, l]) => `<div><h4>${h}</h4>${l.map(x => `<p>${esc(x)}</p>`).join('')}</div>`).join('')}</div>` : '';
}

/* --- clicks and typing for the forms --- */
document.addEventListener('click', ev => {
  if (page !== 'expro') return;
  const b = ev.target.closest('[data-act^="xl"]'); if (!b) return;
  const a = b.dataset.act, v = b.dataset.v, f = xpForm;
  if (a === 'xlform') { xpLog = null; xpFormOpen(v); renderExpro(); }
  else if (a === 'xlformx') { xpForm = null; renderExpro(); }
  else if (a === 'xlformsave') xpFormSave();
  else if (a === 'xltog' && f) { const k = b.dataset.k; if (b.dataset.multi) f[k] = f[k].includes(v) ? f[k].filter(x => x !== v) : [...f[k], v]; else f[k] = v; renderExpro(); }
  else if (a === 'xlpiece' && f) xpAddPiece();
  else if (a === 'xlpiecep' && f) { f.pieces.push(v); renderExpro(); }
  else if (a === 'xlpiecex' && f) { f.pieces = f.pieces.filter(x => x !== v); renderExpro(); }
  else if (a === 'xloutfit' && f) { f.pieces = JSON.parse(v); renderExpro(); }
  else if (a === 'xlset' && f) { const l = f.sets[f.sets.length - 1] || {}; f.sets.push({lift: l.lift || '', w: l.w || '', reps: l.reps || ''}); renderExpro(); }
  else if (a === 'xlsetx' && f) { f.sets.splice(+v, 1); if (!f.sets.length) f.sets.push({lift: '', w: '', reps: ''}); renderExpro(); }
  else if (a === 'xloff') {   // not today: tomorrow it's marked as put off
    const t = xpToday(), r = xpDayRec(t);
    xpSave([{...r, putOff: [...new Set([...((r && r.putOff) || []), v])]}], `${v === 'shower' ? 'Shower' : 'Exercise'} moved to tomorrow`);
  }
});
function xpAddPiece() {
  const n = ($('xlPiece').value || '').trim(); if (!n) return;
  if (!xpForm.pieces.some(x => key(x) === key(n))) xpForm.pieces.push((xpPieces().find(p => key(p.n) === key(n)) || {n}).n);
  renderExpro(); setTimeout(() => $('xlPiece') && $('xlPiece').focus({preventScroll: true}));
}
document.addEventListener('input', ev => {
  if (page !== 'expro' || !xpForm) return;
  const e = ev.target, f = xpForm;
  if (e.dataset.xv) f[e.dataset.xv] = e.value;
  if (e.dataset.xset) { const [i, k] = e.dataset.xset.split(':'); f.sets[+i][k] = e.value; }
  if (e.dataset.xkcal != null) { if (e.value === '') delete f.manual[e.dataset.xkcal]; else f.manual[e.dataset.xkcal] = +e.value; xpFoodRedraw(); }
  if (e.id === 'xlFood') { clearTimeout(xpFoodT); xpFoodT = setTimeout(xpFoodRedraw, 400); }
});
document.addEventListener('change', ev => { if (page === 'expro' && xpForm && ev.target.dataset.xv === 'unit') xpForm.unit = ev.target.value; });
let xpFoodT = 0;
function xpFoodRedraw() {   // redraw just the calorie list, keeping the cursor where it is
  const old = document.querySelector('.xlfood'), box = document.createElement('div'), e = xpFood(xpForm.text, xpForm.manual), foc = document.activeElement && document.activeElement.dataset.xkcal;
  box.innerHTML = e.items.length ? `<ul class="xlfood">${e.items.map(i => `<li><span>${esc(i.part)}</span>${i.kcal != null && !i.manual ? `<b>${Math.round(i.kcal)}</b>` : `<input type="number" inputmode="numeric" data-xkcal="${esc(i.part)}" value="${i.manual ? i.kcal : ''}" placeholder="cal">`}</li>`).join('')}<li class="tot"><span>About</span><b>${Math.round(e.kcal)} cal</b></li></ul>` : '';
  if (foc != null) { const t = old && old.querySelector('.tot b'); if (t) t.textContent = Math.round(e.kcal) + ' cal'; return; }
  if (old) old.replaceWith(...(box.firstChild ? [box.firstChild] : [])); else if (box.firstChild) $('xlFood').after(box.firstChild);
}
document.addEventListener('keydown', ev => {
  if (page !== 'expro') return;
  if (ev.key === 'Enter' && ev.target.id === 'xlPiece') { ev.preventDefault(); xpAddPiece(); }
});
