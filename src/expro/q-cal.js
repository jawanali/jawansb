/* ===== EXPRO, part 4: THE CALENDAR. Day, Week, Month and Year: one calendar you zoom in and out of.
   - DAY and WEEK: a top row for what has a day but no time (your tasks first), the hours below. Something that runs past midnight
     goes on in the next day's column.
   - Fixed things are solid, tasks with a guess of when are dashed.
   - Click something: the page goes to its row in the list below. A Google event with no type yet: give it one.
   - Drag things to move them. A task dropped in the hours goes to the nearest gap long enough for it (a dashed box shows where);
     dropped in hours that have passed, it's done: the form opens. Lengths are only changed in the form, never by dragging. --- */

let qView = 'day', qCur = null;
// how tall an hour is, in pixels: the whole day always shows, with no scrolling of its own. It fits your screen until you drag the
// handle at its right side (kept on this device; double-click the handle: fits the screen again). Everything in the hours is placed by --hr.
let qHour = 28, qHourSet = +(localStorage.getItem('qHour') || 0);
const Q_HMIN = 14, Q_HMAX = 160, qHr = min => `calc(var(--hr) * ${+(min / 60).toFixed(4)})`;
const qAcross = () => innerWidth < 700 ? 3 : 7;
const qLogsOn = k => qLogs().filter(l => l.day === k && qStateOf(l) !== 'archived');
const qColorOfLog = l => { if (l.g) return qGColor(l.cal); const t = qGet(l.type); return t ? qColor(t) : (l.tc && Object.values(l.tc)[0]) || '#888888'; };
const qDayExp = k => qLogs().filter(l => l.day === k).reduce((s, l) => s + expOf(l), 0);
const qDayQol = k => qQolOf(qLogs().filter(l => l.day === k), k, k);   // (with the day's own rating: q-mood.js)

function qCalHtml() {
  qCur = qCur || qToday();
  const zoom = [['day', 'Day'], ['week', 'Week'], ['month', 'Month'], ['year', 'Year']];
  const step = {year: 'y', month: 'm', week: qAcross(), day: 1}[qView];
  const label = qView === 'year' ? qCur.slice(0, 4) : qView === 'month' ? qFmt(qCur, {month: 'long', year: 'numeric'})
    : qView === 'day' ? qFmt(qCur, {weekday: 'long', month: 'long', day: 'numeric'}) : `${qFmt(qWeekStart(), {month: 'short', day: 'numeric'})} - ${qFmt(qShift(qWeekStart(), qAcross() - 1), {month: 'short', day: 'numeric'})}`;
  const body = {year: qYearHtml, month: qMonthHtml, week: () => qWeekHtml(), day: () => qDayMeHtml(qCur) + qWeekHtml(true)}[qView]();
  return `<div class="qcal"><div class="qcalbar"><div class="qzoom">${zoom.map(([v, l]) => `<button class="tag${qView === v ? ' on' : ''}" data-act="qczoom" data-v="${v}">${l}</button>`).join('')}</div>
      <div class="qnav"><button class="ib" data-act="qcstep" data-v="-${step}" aria-label="Back">&larr;</button><b>${esc(label)}</b><button class="ib" data-act="qcstep" data-v="${step}" aria-label="Forward">&rarr;</button><button class="link" data-act="qctoday">Today</button></div></div>${qGTogHtml()}
    ${body}</div>`;
}
const qWeekStart = () => qAcross() === 7 ? qMon(qCur) : qShift(qCur, -1 + (qCur === qToday() ? 1 : 0));

/* --- the year: every day colored by how good it was --- */
function qYearHtml() {
  const y = qCur.slice(0, 4), t = qToday();
  return `<div class="qyear">${[...Array(12)].map((_, m) => { const first = `${y}-${p2(m + 1)}-01`, start = qMon(first), cells = [];
    for (let i = 0; i < 42; i++) { const k = qShift(start, i); if (i % 7 === 0 && k.slice(0, 7) > first.slice(0, 7)) break; cells.push(k); }
    return `<div class="qym"><button class="link" data-act="qcgo" data-v="${first}" data-z="month">${qFmt(first, {month: 'long'})}</button><div class="qymg">${cells.map(k => { const q = qDayQol(k), n = qLogsOn(k).length;
      return `<button class="${k.slice(0, 7) !== first.slice(0, 7) ? 'out' : ''}${k === t ? ' now' : ''}" data-act="qcgo" data-v="${k}" data-z="day" style="${q != null ? `--q:${(q / 5).toFixed(2)}` : ''}" title="${qFmt(k, {month: 'short', day: 'numeric'})}${n ? `: ${n} logged` : ''}${q != null ? `, ${q.toFixed(1)} stars` : ''}">${q != null ? '' : n ? '<i></i>' : ''}</button>`; }).join('')}</div></div>`; }).join('')}</div>`;
}
/* --- the month --- */
function qMonthHtml() {
  const first = qCur.slice(0, 8) + '01', start = qMon(first), t = qToday(), cells = [];
  for (let i = 0; i < 42; i++) { const k = qShift(start, i); if (i % 7 === 0 && i >= 28 && k.slice(0, 7) > first.slice(0, 7)) break; cells.push(k); }
  return `<div class="qmonth">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(x => `<small>${x}</small>`).join('')}
    ${cells.map(k => { const l = [...qLogsOn(k), ...qGOnDay(k)].sort(qOrder), x = qDayExp(k);
      return `<div class="qmd${k.slice(0, 7) !== first.slice(0, 7) ? ' out' : ''}${k === t ? ' now' : ''}" data-qdrop="${k}"><button class="qmdn" data-act="qcgo" data-v="${k}" data-z="day"><b>${+k.slice(8)}</b>${(qDayRec(k) || {}).off ? '<small class="qoff">off</small>' : ''}${x ? `<em>${x > 0 ? '+' : ''}${x}</em>` : ''}</button>
        ${l.slice(0, 4).map(qChipHtml).join('')}${l.length > 4 ? `<button class="link qmore" data-act="qcgo" data-v="${k}" data-z="day">+${l.length - 4} more</button>` : ''}</div>`; }).join('')}</div>`;
}
const qOrder = (a, b) => (b.dateOnly ? 1 : 0) - (a.dateOnly ? 1 : 0) || (a.start || '').localeCompare(b.start || '');
const qChipHtml = l => `<button class="qchip ${l.g ? 'gev' : qStateOf(l)}${qTask(l) ? ' task' : ''}" style="--c:${qColorOfLog(l)}" data-act="qcopen" data-v="${esc(l.id)}"${l.g ? '' : ` draggable="true" data-qlog="${l.id}"`}>${l.dateOnly ? '' : `<small>${qClock(qLogMin(l))}</small> `}${esc(l.title)}</button>`;

/* WHERE THINGS GO IN THE HOURS. Anything shorter than half an hour (most are a minute, or have no length) is drawn as half an
   hour, or taller when the day is squeezed, so its name can always be read. Places are worked out from how tall things are
   DRAWN, so nothing ever covers anything else: what's there at the same time goes side by side, and when that would get too narrow,
   the short ones go under each other, like a list, a little lower than their time (two rows at most; four where days are narrow: the week, a phone). Each bunch that
   overlaps splits the width among itself and spreads into the room beside it; everything else is full width. */
const Q_SHORT = 30, Q_ROW = 20;   // minutes; pixels (one line of text)
function qLanes(l, short, fit, rows = 2) {   // l: [{s, e}] in minutes of that day, in order. short: the least it's drawn as. fit: how many side by side. rows: how far down a list can go
  let g = [], ends = [], last = -1;
  const close = () => { const n = ends.length; g.forEach(p => { p.n = n; p.w = 1; while (p.i + p.w < n && !g.some(o => o.i === p.i + p.w && o.a < p.b && p.a < o.b)) p.w++; }); g = []; ends = []; };
  const out = l.map(p => { const h = Math.max(short, p.e - p.s); return {...p, a: Math.min(p.s, 1440 - h), h, tiny: p.e - p.s < short}; }).sort((p, q) => p.a - q.a || p.s - q.s || q.h - p.h);
  out.forEach(p => {
    if (p.a >= last) { close(); last = -1; }
    let i = ends.findIndex(x => x.b <= p.a);
    if (i < 0 && p.tiny && ends.length >= fit) { let k = -1; ends.forEach((x, n) => { if (x.tiny && x.b - p.a <= rows * short && x.b + p.h <= 1440 && (k < 0 || x.b < ends[k].b)) k = n; }); if (k >= 0) { i = k; p.a = ends[k].b; } }
    if (i < 0) i = ends.length;
    p.i = i; p.b = p.a + p.h; ends[i] = p; last = Math.max(last, p.b); g.push(p);
  });
  close(); return out;
}
function qPlace() {   // every day on the page, at the zoom it has now
  const short = Math.max(Q_SHORT, Q_ROW / qHour * 60), one = !!document.querySelector('.qweek.one');
  document.querySelectorAll('.qwc').forEach(c => qLanes([...c.querySelectorAll('.qblk')].map(el => ({el, s: +el.dataset.s, e: +el.dataset.e})), short, Math.max(1, Math.floor((c.clientWidth || 300) / (one ? 105 : 70))), one && innerWidth >= 700 ? 2 : 4).forEach(({el, a, h, i, n, w, tiny}) => {
    el.style.top = qHr(a); el.style.height = `calc(${qHr(h)} - 2px)`; el.style.left = i / n * 100 + '%'; el.style.width = w / n * 100 + '%'; el.classList.toggle('tiny', tiny); }));
}
// what's in a day's hours, as minutes of that day: what starts then, and what's still going from before
function qHoursOn(k) {
  const t = qGTaken(), evs = qGEvents.filter(e => !t.has(e.cal + ':' + e.gid) && (e.day >= qToday() || k >= qToday()));
  return [...qLogs().filter(l => qStateOf(l) !== 'archived'), ...evs].filter(l => !l.dateOnly && l.start && l.day <= k && l.day >= qShift(k, -14)).map(x => { const a = qLogMin(x) - qGap(x.day, k) * 1440, b = a + qLogLen(x); return {x, s: Math.max(0, a), e: Math.min(1440, b), a, b}; })
    .filter(p => p.b > 0 && p.s < 1440).sort((p, q) => p.s - q.s || q.e - p.e);
}
// the gap nearest to that time that's long enough (15-minute steps; not before now, today)
function qSlot(day, min, len, id) {
  const busy = qHoursOn(day).filter(p => p.x.id !== id), from = day === qToday() ? Math.ceil(qMin(new Date().toISOString()) / 15) * 15 : 0, free = m => m >= from && m + len <= 1440 && !busy.some(p => m < p.e && p.s < m + len);
  if (free(min)) return min;
  for (let d = 5; d < 1440; d += 5) { if (free(min - d)) return min - d; if (free(min + d)) return min + d; }
  return min;
}

/* --- the week (and the day, one column of it): a top row (no time) and the hours. Drag things around here. --- */
function qWeekHtml(oneDay) {
  const days = oneDay ? [qCur] : [...Array(qAcross())].map((_, i) => qShift(qWeekStart(), i)), t = qToday(), nowM = qMin(new Date().toISOString());
  const head = days.map(k => `<button class="qwh${k === t ? ' now' : ''}" data-act="qcgo" data-v="${k}" data-z="day"><small>${qFmt(k, {weekday: 'short'}).toUpperCase()}</small><b>${+k.slice(8)}</b>${(x => x ? `<em>${x > 0 ? '+' : ''}${x}</em>` : '')(qDayExp(k))}</button>`).join('');
  const top = days.map(k => `<div class="qwt" data-qdrop="${k}">${[...qGOnDay(k), ...qLogsOn(k)].filter(l => l.dateOnly).sort((a, b) => qTask(b) - qTask(a) || !!a.g - !!b.g || qByType(a, b)).map(l => `<div class="qtopi">${qChipHtml(l)}</div>`).join('')}</div>`).join('');
  const cols = days.map(k => {
    const placed = qHoursOn(k);
    return `<div class="qwc${k === t ? ' now' : ''}" data-qdrop="${k}" data-qhours="1">${k === t ? `<i class="qnow" style="top:${qHr(nowM)}"></i>` : ''}
      ${placed.map(({x, s, e}) => { const st = qStateOf(x), here = x.day === k;
        return `<div class="qblk ${x.g ? 'gev' : st}${qTask(x) ? ' task' : ''}${qPast(x) && !x.g ? ' late' : ''}" data-s="${s}" data-e="${st !== 'running' && !x.end && !x.len && !x.minutes ? s : e}" style="--c:${qColorOfLog(x)}"${x.g || !here ? '' : ` draggable="true" data-qlog="${x.id}"`}>
          <button class="qbb" data-act="qcopen" data-v="${esc(x.id)}"><b>${esc(x.title)}</b><small>${here ? qClock(s) : 'since ' + qUpDay(x.day).toLowerCase()}${st === 'running' ? ', running' : ''}</small></button></div>`; }).join('')}</div>`;
  }).join('');
  const hours = [...Array(24)].map((_, h) => `<span style="top:${qHr(h * 60)}">${h ? qClock(h * 60) : ''}</span>`).join('');
  return `<div class="qweek${oneDay ? ' one' : ''}" style="--n:${days.length};--hr:${qHour}px"><div class="qwrow"><span></span>${head}</div><div class="qwrow qwtop"><span class="qlbl">${oneDay ? 'any time' : ''}</span>${top}</div>
    <div class="qwbody"><div class="qwrow qwgrid" id="qHours"><div class="qhrs">${hours}</div>${cols}</div><div class="qzh" id="qZh" role="slider" tabindex="0" aria-orientation="vertical" aria-label="Zoom of the hours" aria-valuemin="${Q_HMIN}" aria-valuemax="${Q_HMAX}" aria-valuenow="${Math.round(qHour)}" title="Drag to stretch or squeeze the day. Double-click: fit the screen"><i></i></div></div></div>`;
}

/* --- what the buttons do --- */
const qSet = (l, patch, msg) => qPut([{...l, ...patch}], msg);
function qCalClick(a, v, b) {
  const l = qGet(v);
  if (a === 'qczoom') qView = v;
  else if (a === 'qcstep') { const n = v; qCur = n.endsWith('y') ? `${+qCur.slice(0, 4) + (n.startsWith('-') ? -1 : 1)}${qCur.slice(4)}` : n.endsWith('m') ? qMonthShift(qCur, n.startsWith('-') ? -1 : 1) : qShift(qCur, +n); }
  else if (a === 'qctoday') qCur = qToday();
  else if (a === 'qcgo') { qCur = v; qView = b.dataset.z || 'day'; }
  else if (a === 'qcopen') { if (l) qJumpTo = v; else return qGLogIt(qGEvents.find(x => x.id === v)); }   // (a Google event with no type: give it one)
  else if (a === 'qcedit') return openModal('e', l);
  else if (a === 'qcquick') return qQuickDone(l);
  else if (a === 'qcdone') {   // the form, marked done: when it was, how long, the stars
    const now = new Date(), late = !l.dateOnly && +new Date(l.start) < +now, len = l.dateOnly ? l.len || 0 : 0, start = late ? l.start : len ? new Date(+now - len * 6e4).toISOString() : now.toISOString();
    return openModal('e', {...l, state: 'done', day: qDay(new Date(start)), start, end: late || len ? now.toISOString() : null, dateOnly: late || len ? undefined : true}); }
  else if (a === 'qcstart') return qSet(l, {state: 'running', start: new Date().toISOString(), day: qToday(), end: null, dateOnly: undefined, noDue: undefined, planned: l.dateOnly ? undefined : l.start}, `Started ${l.title}`);
  else if (a === 'qcunstart') return qSet(l, {state: 'due', start: l.planned || qAt(l.day, 720), dateOnly: l.planned ? undefined : true, end: l.planned && l.len ? new Date(+new Date(l.planned) + l.len * 6e4).toISOString() : null, planned: undefined}, `${l.title} is due again`);
  else if (a === 'qctmrw') { const d = qShift(l.day > qToday() ? l.day : qToday(), 1), m = qLogMin(l), fix = !qTask(l) && m != null, len = qLogLen(l);
    return qSet(l, {day: d, start: fix ? qAt(d, m) : qAt(d, 720), end: fix ? new Date(+new Date(qAt(d, m)) + len * 6e4).toISOString() : null, dateOnly: fix ? undefined : true, task: qTask(l) || undefined, noDue: undefined, pushes: (l.pushes || 0) + 1}, `${l.title}: ${qUpDay(d).toLowerCase()}`); }
  else if (a === 'qcarch') return qSet(l, {state: 'archived'}, `Archived ${l.title}`);
  else if (a === 'qcfail') return qSet(l, {state: 'failed', len: l.len || qLogLen(l)}, `${l.title} failed: -${Math.max(1, l.len || qLogLen(l))} EXP`);
  else if (a === 'qcreopen') return qSet(l, {state: 'due'}, `${l.title} is due again`);
  else if (a === 'qcdel') { if (!b.dataset.arm) { b.dataset.arm = 1; b.textContent = 'Tap again to delete'; return; } const m = (qCfg().gmap || {})[v]; return qDel([v], `Deleted ${l.title}${m && m.gid && !m.gone ? ". It's still on Google Calendar" : ''}`); }
  renderExpro();
}
const qMonthShift = (k, n) => { const d = new Date(k.slice(0, 8) + '01T12:00'); d.setMonth(d.getMonth() + n); return qDay(d); };

/* --- dragging quests: onto the calendar, and around it --- */
let qDragSrc = null;
document.addEventListener('dragstart', ev => {
  const qe = ev.target.closest && ev.target.closest('[data-qlog]'); if (!qe || page !== 'expro') return;
  if (qe.classList.contains('qblk') && ev.clientY > qe.getBoundingClientRect().bottom - 5) return ev.preventDefault();   // its bottom edge does nothing (no changing lengths by accident)
  qDragSrc = qe.dataset.qlog; ev.dataTransfer.setData('text/plain', qDragSrc); ev.dataTransfer.effectAllowed = 'move';
});
const qDragLen = l => l.dateOnly ? l.len || (qGet(l.type) ? qUsual(qGet(l.type)) : 30) : qLogLen(l);
function qDragMin(t, ev) {   // the time under the pointer; a task goes to the nearest gap that fits (unless that's in the past: then it's done)
  if (!t.dataset.qhours) return null; const l = qGet(qDragSrc), day = t.dataset.qdrop;
  const m = Math.max(0, Math.min(1425, Math.round((ev.clientY - t.getBoundingClientRect().top) / qHour * 4) * 15));
  return l && qTask(l) && +new Date(qAt(day, m)) + 9e5 > Date.now() ? qSlot(day, m, Math.min(1440, qDragLen(l)), l.id) : m;
}
const qDragOff = () => { document.querySelectorAll('.qdrop').forEach(x => x.classList.remove('qdrop')); const g = $('qGhost'); if (g) g.remove(); };
document.addEventListener('dragover', ev => {
  const t = qDragSrc && ev.target.closest && ev.target.closest('[data-qdrop]'); if (!t) return; ev.preventDefault();
  document.querySelectorAll('.qdrop').forEach(x => x !== t && x.classList.remove('qdrop')); if (!t.dataset.qhours) { qDragOff(); t.classList.add('qdrop'); return; }
  const l = qGet(qDragSrc), m = qDragMin(t, ev); let g = $('qGhost'); if (!g) { g = document.createElement('div'); g.id = 'qGhost'; } if (g.parentElement !== t) t.appendChild(g);
  g.style.cssText = `top:${m / 60 * qHour}px;height:${Math.max(16, qDragLen(l) / 60 * qHour - 2)}px;--c:${qColorOfLog(l)}`; g.textContent = qClock(m);
});
document.addEventListener('dragend', () => { qDragSrc = null; qDragOff(); });
document.addEventListener('drop', ev => {
  const t = qDragSrc && ev.target.closest && ev.target.closest('[data-qdrop]'); if (!t) return;
  ev.preventDefault(); const m = qDragMin(t, ev), id = qDragSrc; qDragSrc = null; qDragOff(); qDropAt(id, t.dataset.qdrop, m);
});
function qDropAt(id, day, min) {
  const l = qGet(id); if (!l) return;
  const when = qAt(day, min == null ? 720 : min), len = qDragLen(l), task = qTask(l), end = min == null ? null : new Date(+new Date(when) + len * 6e4).toISOString();
  if (task && (min == null ? day < qToday() : +new Date(when) + 9e5 <= Date.now())) return openModal('e', {...l, state: 'done', day, start: when, end, dateOnly: min == null || undefined});   // in the past: you did it, so say how it went
  const patch = {day, noDue: undefined, task: task || undefined, start: when, dateOnly: min == null || undefined, end, len: min == null && l.dateOnly ? l.len : l.len || len};
  if (qStateOf(l) === 'done' && min != null) patch.minutes = len;   // a done log placed in the hours earns its length
  qSet(l, patch, `${l.title}: ${qUpDay(day).toLowerCase()}${min == null ? '' : (task ? ' around ' : ' at ') + qClock(min)}`);
}
function qCalAfter() {   // after drawing: until you've picked a zoom, the day ends where the screen does
  const g = $('qHours'); if (!g) return;
  qHourTo(qHourSet || Math.max(innerWidth < 700 ? 24 : 18, Math.min(44, (document.documentElement.clientHeight - g.getBoundingClientRect().top - scrollY - 24) / 24)));
}
function qHourTo(px) {
  qHour = Math.max(Q_HMIN, Math.min(Q_HMAX, px)); const w = $('qHours'), z = $('qZh'); if (!w) return;
  w.closest('.qweek').style.setProperty('--hr', qHour.toFixed(2) + 'px'); z.setAttribute('aria-valuenow', Math.round(qHour)); qPlace();
}
const qHourKeep = px => { qHourSet = px ? qHour : 0; try { px ? localStorage.setItem('qHour', qHour.toFixed(2)) : localStorage.removeItem('qHour'); } catch (e) {} };
let qZoomD = null;   // dragging the handle: the hour under it stays under it
document.addEventListener('pointerdown', ev => {
  const z = ev.button === 0 && ev.target.closest && ev.target.closest('#qZh'); if (!z) return;
  ev.preventDefault(); z.focus({preventScroll: true}); z.setPointerCapture(ev.pointerId);
  qZoomD = {y: ev.clientY, h: qHour, at: Math.max(160, ev.clientY - $('qHours').getBoundingClientRect().top)}; z.classList.add('on');
});
document.addEventListener('pointermove', ev => { if (qZoomD) qHourTo(qZoomD.h * (1 + (ev.clientY - qZoomD.y) / qZoomD.at)); });
['pointerup', 'pointercancel'].forEach(t => document.addEventListener(t, () => { if (!qZoomD) return; if (qHour !== qZoomD.h) qHourKeep(1); qZoomD = null; const z = $('qZh'); if (z) z.classList.remove('on'); }));
document.addEventListener('dblclick', ev => { if (ev.target.closest && ev.target.closest('#qZh')) { qHourKeep(0); qCalAfter(); } });
document.addEventListener('keydown', ev => {
  if (ev.target.id !== 'qZh' || !['ArrowUp', 'ArrowDown'].includes(ev.key)) return;
  ev.preventDefault(); qHourTo(qHour * (ev.key === 'ArrowDown' ? 1.1 : 1 / 1.1)); qHourKeep(1);
});

/* --- double-click an empty spot on the calendar: a new log starting there. In the hours: at that time (15-minute steps,
       an hour long to start with). In the top row or on a month's day: that date, no time. --- */
document.addEventListener('dblclick', ev => {
  if (page !== 'expro' || !ev.target.closest) return;
  if (ev.target.closest('.qblk, .qchip, button, a, input')) return;   // on something already there: not a new one
  const t = ev.target.closest('[data-qdrop]'); if (!t) return;
  const day = t.dataset.qdrop;
  if (t.dataset.qhours) {
    const m = Math.max(0, Math.min(1425, Math.floor((ev.clientY - t.getBoundingClientRect().top) / qHour * 4) * 15)), e = Math.min(1439, m + 60);
    openModal('e', null, {day, s: qHM(qAt(day, m)), e: qHM(qAt(day, e)), guess: true, fixed: true});
  } else openModal('e', null, {day});
});
