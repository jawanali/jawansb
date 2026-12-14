/* ===== EXPRO, part 4: THE CALENDAR. Year, Month, Week and Day: one calendar you zoom in and out of.
   - WEEK: a top row for things with a date but no time, the hours below.
   - DAY: the day as a list, every log big enough to read.
   - Click a quest to open it in place: what it is, what's inside it, and what you can do with it. Click a Google event with
     no type yet to give it one (only what's still to come shows: the past is done).
   - Drag a type from the library onto a day or an hour to plan it (in the past: log it). Drag a quest to move it,
     between the top row and the hours too; drag its bottom edge to change its length. --- */

// the things opened on the day (as many as you like; clicking one again closes it)
const qOpened = new Set(), qIsOpen = id => qOpened.has(id);
let qView = 'week', qCur = null, qMove = null, qScrolled = false, qZoomTo = null;
const Q_HOUR = 44;   // pixels for an hour in the week
const qAcross = () => innerWidth < 700 ? 3 : 7;
const qLogsOn = k => qLogs().filter(l => l.day === k && qStateOf(l) !== 'archived' && !qNoDue(l));
const qColorOfLog = l => { if (l.g) return qGColor(l.cal); const t = qGet(l.type); return t ? qColor(t) : (l.tc && Object.values(l.tc)[0]) || '#888888'; };
const qDayExp = k => qLogs().filter(l => l.day === k).reduce((s, l) => s + expOf(l), 0);
const qDayQol = k => { const a = agg(qLogs().filter(l => l.day === k)); return a.n && a.qol ? a.qol : null; };
const qLate = l => qStateOf(l) === 'due' && !l.dateOnly && +new Date(l.start) <= Date.now();   // its start time came and went: started?

function qCalHtml() {
  qCur = qCur || qToday();
  const zoom = [['year', 'Year'], ['month', 'Month'], ['week', 'Week'], ['day', 'Day'], ['list', 'List']];
  const step = {year: 'y', month: 'm', week: qAcross(), day: 1, list: 1}[qView];
  const label = qView === 'year' ? qCur.slice(0, 4) : qView === 'month' ? qFmt(qCur, {month: 'long', year: 'numeric'})
    : qView === 'day' || qView === 'list' ? qFmt(qCur, {weekday: 'long', month: 'long', day: 'numeric'}) : `${qFmt(qWeekStart(), {month: 'short', day: 'numeric'})} - ${qFmt(qShift(qWeekStart(), qAcross() - 1), {month: 'short', day: 'numeric'})}`;
  const body = {year: qYearHtml, month: qMonthHtml, week: () => qWeekHtml(), day: () => qWeekHtml(true), list: qDayHtml}[qView]();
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
      return `<div class="qmd${k.slice(0, 7) !== first.slice(0, 7) ? ' out' : ''}${k === t ? ' now' : ''}" data-qdrop="${k}"><button class="qmdn" data-act="qcgo" data-v="${k}" data-z="day"><b>${+k.slice(8)}</b>${x ? `<em>${x > 0 ? '+' : ''}${x}</em>` : ''}</button>
        ${l.slice(0, 4).map(qChipHtml).join('')}${l.length > 4 ? `<button class="link qmore" data-act="qcgo" data-v="${k}" data-z="day">+${l.length - 4} more</button>` : ''}</div>`; }).join('')}</div>`;
}
const qOrder = (a, b) => (b.dateOnly ? 1 : 0) - (a.dateOnly ? 1 : 0) || (a.start || '').localeCompare(b.start || '');
const qChipHtml = l => `<button class="qchip ${l.g ? 'gev' : qStateOf(l)}" style="--c:${qColorOfLog(l)}" data-act="qcopen" data-v="${esc(l.id)}"${l.g ? '' : ` draggable="true" data-qlog="${l.id}"`}>${l.dateOnly ? '' : `<small>${qClock(qLogMin(l))}</small> `}${esc(l.title)}</button>`;

// things share a day's width only while they're really at the same time: each bunch that overlaps splits it among themselves
// (and spreads into whatever room is free beside it); everything else is full width
function qLanes(l) {
  const out = []; let g = [], ends = [], last = -1;
  const close = () => { const n = ends.length; g.forEach(p => { p.n = n; p.w = 1; while (p.i + p.w < n && !g.some(o => o.i === p.i + p.w && o.s < p.e && p.s < o.e)) p.w++; }); g = []; ends = []; };
  l.forEach(x => {
    const s = qLogMin(x), e = s + qLogLen(x); if (s >= last) { close(); last = -1; }
    let i = ends.findIndex(t => t <= s); if (i < 0) i = ends.length; ends[i] = e; last = Math.max(last, e);
    const p = {x, s, e, i}; g.push(p); out.push(p);
  });
  close(); return out;
}

/* --- the week (and the day, one column of it): a top row (no time) and the hours. Drag things around here. --- */
function qWeekHtml(oneDay) {
  const days = oneDay ? [qCur] : [...Array(qAcross())].map((_, i) => qShift(qWeekStart(), i)), t = qToday(), nowM = qMin(new Date().toISOString());
  const head = days.map(k => `<button class="qwh${k === t ? ' now' : ''}" data-act="qcgo" data-v="${k}" data-z="day"><small>${qFmt(k, {weekday: 'short'}).toUpperCase()}</small><b>${+k.slice(8)}</b>${(x => x ? `<em>${x > 0 ? '+' : ''}${x}</em>` : '')(qDayExp(k))}</button>`).join('');
  const top = days.map(k => `<div class="qwt" data-qdrop="${k}">${[...qGOnDay(k), ...qLogsOn(k)].filter(l => l.dateOnly).map(l => `<div class="qtopi">${qChipHtml(l)}</div>`).join('')}</div>`).join('');
  const cols = days.map(k => {
    const placed = qLanes([...qLogsOn(k), ...qGOnDay(k)].filter(l => !l.dateOnly).sort(qOrder));
    return `<div class="qwc${k === t ? ' now' : ''}" data-qdrop="${k}" data-qhours="1">${k === t ? `<i class="qnow" style="top:${nowM / 60 * Q_HOUR}px"></i>` : ''}
      ${placed.map(({x, s, e, i, n, w}) => { const st = qStateOf(x), h = Math.max(20, (e - s) / 60 * Q_HOUR - 2);
        return `<div class="qblk ${x.g ? 'gev' : st}${qLate(x) ? ' late' : ''}" style="top:${s / 60 * Q_HOUR}px;height:${h}px;left:${i / n * 100}%;width:${w / n * 100}%;--c:${qColorOfLog(x)}"${x.g ? '' : ` draggable="true" data-qlog="${x.id}"`}>
          <button class="qbb" data-act="qcopen" data-v="${esc(x.id)}"><b>${esc(x.title)}</b><small>${qClock(s)}${st === 'running' ? ', running' : qLate(x) ? ', started?' : ''}</small></button>${st !== 'running' && !x.g ? `<i class="qrz" data-qrz="${x.id}"></i>` : ''}</div>`; }).join('')}</div>`;
  }).join('');
  const hours = [...Array(24)].map((_, h) => `<span style="top:${h * Q_HOUR}px">${h ? qClock(h * 60) : ''}</span>`).join('');
  return `<div class="qweek" style="--n:${days.length}"><div class="qwrow"><span></span>${head}</div><div class="qwrow qwtop"><span class="qlbl"></span>${top}</div>
    <div class="qwscroll" id="qWScroll"><div class="qwrow qwgrid" style="height:${24 * Q_HOUR}px"><div class="qhrs">${hours}</div>${cols}</div></div></div>`;
}

/* --- the list: one day, every thing big enough to read and open (moving things in time happens on the calendar) --- */
function qDayHtml() {
  const k = qCur, l = [...qLogsOn(k), ...qGOnDay(k), ...qMoodsOn(k)].sort(qOrder);
  const q = qDayQol(k), x = qDayExp(k);
  const row = qDayRow;
  const band = l.filter(i => i.dateOnly), rest = l.filter(i => !i.dateOnly);
  return `<div class="qday"><p class="mute qsmall">${[x ? `${x > 0 ? '+' : ''}${x} EXP` : '', q != null ? `quality of life ${q.toFixed(2)}` : ''].filter(Boolean).join(', ') || 'Nothing logged yet.'}</p>
    ${band.length ? `<div class="qdband">${band.map(row).join('')}</div>` : ''}${rest.map(row).join('')}
    <button class="qdayadd" data-act="qcnew" data-v="${k}">+ Log something on ${qFmt(k, {weekday: 'long'})}</button></div>`;
}

// one line per thing; opening it turns that line itself into its details
function qDayRow(it) {
  if (it.mood) return qMoodRow(it);
  const st = it.g ? 'gev' : qStateOf(it), open = qIsOpen(it.id) && !it.g, n = (it.parts || []).length;
  const attrs = `data-qrow="${esc(it.id)}" class="qrow ${st}${qLate(it) ? ' late' : ''}${open ? ' open' : ''}${it.dateOnly && !it.len ? ' notime' : ''}" style="--c:${qColorOfLog(it)}"`;
  if (open) return `<div ${attrs}>${qCardHtml(it)}</div>`;
  return `<div ${attrs}><button class="qrh" data-act="qcopen" data-v="${esc(it.id)}">
      ${it.dateOnly ? (it.len ? `<span class="qrt">${dur(it.len)}</span>` : '') : `<span class="qrt">${qClock(qLogMin(it))}${it.end ? '<br>' + qClock(qMin(it.end)) : ''}</span>`}
      <span class="qrb"><b>${esc(it.title)}</b><small>${[it.g ? 'Google: ' + esc(qGName(it.cal)) + ', no type yet' : esc((it.path || []).slice(0, -1).join(' / ')), it.g ? '' : esc(qNote(it) || qGName1(it)), it.g || st === 'done' ? '' : st === 'due' && qLate(it) ? 'started?' : st, n ? it.parts.map(p => esc(p.label)).slice(0, 4).join(', ') + (n > 4 ? ` +${n - 4}` : '') : ''].filter(Boolean).join(' · ')}</small></span>
      <span class="qrs">${it.rating ? stars(it.rating) : ''}${(e => e ? `<em>${e > 0 ? '+' : ''}${e}</em>` : '')(it.g ? 0 : expOf(it))}</span></button></div>`;
}

// what's inside a quest, each with a box to tick
const qPartsHtml = l => !(l.parts || []).length ? '' : `<div class="qkids">${l.parts.map(p => `<div class="qpr${p.done ? ' done' : ''}" style="--c:${qColor(qGet(p.type) || qGet(l.type))}"><input type="checkbox" data-qtick="${l.id}" data-k="${p.k}"${p.done ? ' checked' : ''} aria-label="${esc(p.label)}">
  <span><b>${esc(p.label)}</b>${[p.at && !l.dateOnly ? qClock(qMin(p.at)) : '', p.min ? dur(p.min) : '', p.vals ? esc(p.vals) : '', ...Object.values(p.tags || {}).map(v => esc(v.join(', '))), p.note ? esc(p.note) : ''].filter(Boolean).map(x => `<small>${x}</small>`).join('')}</span></div>`).join('')}</div>`;
// the next level's types, one tap to add one inside (a quest that's open, or today's)
const qAddHtml = l => { const t = qGet(l.type); if (!t || !(['due', 'running'].includes(qStateOf(l)) || l.day === qToday())) return '';
  return `<div class="qlevb qaddin">${qKids(t.id).filter(x => !x.archived).map(x => `<button class="chip" style="${qChipStyle(x)}" data-act="qcadd" data-v="${l.id}" data-k="${x.id}">+ ${esc(x.name)}</button>`).join('')}</div>`; };

/* --- a log opened in place --- */
function qCardHtml(l) {
  const st = qStateOf(l), t = qGet(l.type), nd = qNoDue(l);
  const vals = qFields(t).filter(f => l.f && l.f[f.id] != null).map(f => `<p><small>${esc(f.name)}</small> ${esc(qValText(f, l.f[f.id]))}</p>`).join('');
  const when = nd ? 'No due date, since ' + qFmt(l.day, {month: 'short', day: 'numeric'}) : l.dateOnly ? qFmt(l.day, {weekday: 'short', month: 'short', day: 'numeric'}) + (l.len ? ', ' + dur(l.len) : '') : `${qFmt(l.day, {weekday: 'short', month: 'short', day: 'numeric'})}, ${qClock(qLogMin(l))}${l.end ? ' - ' + qClock(qMin(l.end)) : ''}`;
  const btn = (act, label, go) => `<button class="${go ? 'go' : 'go2'}" data-act="${act}" data-v="${l.id}">${label}</button>`;
  const acts = st === 'running' ? btn('qcdone', 'DONE', 1) + btn('qcunstart', 'NOT STARTED')
    : st === 'due' ? (qLate(l) ? btn('qcstarted', 'STARTED ON TIME', 1) + btn('qcdone', 'DONE') + `<span class="qat"><input type="time" id="qcAt-${l.id}" value="${qHM(new Date().toISOString())}"><button class="go2" data-act="qcstartat" data-v="${l.id}">STARTED AT</button></span>` : nd ? btn('qcdone', 'DONE', 1) + btn('qcstart', 'START NOW') : btn('qcstart', 'START NOW', 1) + btn('qcdone', 'DONE'))
    : '';
  const later = st === 'due' || st === 'running' ? `<div class="qlater">${qMove === l.id ? `<input type="date" id="qcMvD-${l.id}" value="${nd ? qToday() : qShift(l.day, 1)}"><input type="time" id="qcMvT-${l.id}" value="${l.dateOnly ? '' : qHM(l.start)}"><button class="go2" data-act="qcmove" data-v="${l.id}">MOVE IT</button>`
      : `<button class="link" data-act="qclater" data-v="${l.id}">${nd ? 'Give it a date' : 'Procrastinate'}</button><button class="link" data-act="qcarch" data-v="${l.id}">Archive</button><button class="link bad" data-act="qcfail" data-v="${l.id}">Failed</button>`}</div>` : '';
  return `<div class="qcard2"><button class="qx" data-act="qcclose" data-v="${l.id}" aria-label="Close">x</button>
    <button class="qch" data-act="qcopen" data-v="${l.id}" title="Close"><span class="qchips">${qChain(t).map(t => `<span class="chip" style="${qChipStyle(t)}">${esc(t.name)}</span>`).join('') || esc(l.title)}</span></button>
    <p class="qsmall">${when} · <b>${nd ? 'open' : {done: l.worked ? 'worked on' : 'done', due: 'due', running: 'running', failed: 'failed', archived: 'archived'}[st]}</b>${(e => e ? ` · ${e > 0 ? '+' : ''}${e} EXP` : '')(expOf(l))}${l.bonus && (st === 'due' || st === 'running') ? ` · +${l.bonus} EXP bonus when finished` : ''}${l.pushes ? ` · put off ${l.pushes} time${l.pushes > 1 ? 's' : ''}` : ''}</p>
    ${l.rating ? `<div class="rt">${stars(l.rating)}</div>` : ''}${vals}
    ${qPartsHtml(l)}${qAddHtml(l)}${qGName1(l) ? `<p class="mute qsmall">On Google Calendar: ${esc(qGName1(l))}</p>` : ''}
    ${l.desc ? `<p class="qsmall">${esc(l.desc.slice(0, 200))}</p>` : ''}
    ${acts ? `<div class="xlbtns">${acts}</div>` : ''}${later}
    <div class="xlbtns qlinks">${st === 'due' || st === 'running' ? `<button class="link" data-act="qcwork" data-v="${l.id}">Work on it</button>` : ''}<button class="link" data-act="qcedit" data-v="${l.id}">Edit</button>${t ? `<button class="link" data-act="qlhist" data-v="${t.id}">History</button>` : ''}${st === 'failed' || st === 'archived' ? `<button class="link" data-act="qcreopen" data-v="${l.id}">Make it due again</button>` : ''}<button class="link" data-act="qcdel" data-v="${l.id}">Delete</button></div></div>`;
}

/* --- what the buttons do --- */
const qSet = (l, patch, msg) => qPut([{...l, ...patch}], msg);
function qCalClick(a, v, b) {
  const l = qGet(v);
  if (a === 'qczoom') { qView = v; }
  else if (a === 'qcstep') { const n = v; qCur = n.endsWith('y') ? `${+qCur.slice(0, 4) + (n.startsWith('-') ? -1 : 1)}${qCur.slice(4)}` : n.endsWith('m') ? qMonthShift(qCur, n.startsWith('-') ? -1 : 1) : qShift(qCur, +n); }
  else if (a === 'qctoday') { qCur = qToday(); qScrolled = false; }
  else if (a === 'qcgo') { qCur = v; qView = b.dataset.z || 'day'; }
  else if (a === 'qcopen') {
    const it = l || qGEvents.find(x => x.id === v); qMove = null;
    if (it && it.g) return qGLogIt(it);   // a Google event with no type: give it one
    if (qView !== 'list' && it) { qView = 'list'; qCur = it.day; qOpened.add(v); qZoomTo = v; }   // anywhere on the calendar: its day's list, with it open there
    else qIsOpen(v) ? qOpened.delete(v) : qOpened.add(v);
  }
  else if (a === 'qcclose') { qOpened.delete(v); qMove = null; }
  else if (a === 'qcadd') return openModal('e', l, {add: [b.dataset.k]});
  else if (a === 'qcnew') return openModal('e', null, {day: v});
  else if (a === 'qcedit') return openModal('e', l);
  else if (a === 'qcwork') return openModal('e', null, {type: l.type, of: l.id, mode: 'worked', day: qToday()});
  else if (a === 'qcdone') { const now = new Date(), start = l.dateOnly || +new Date(l.start) > +now ? null : l.start;
    return openModal('e', {...l, state: 'done', worked: undefined, noDue: undefined, day: start ? l.day : qToday(), start: start || now.toISOString(), end: start ? now.toISOString() : null, dateOnly: start ? undefined : true}); }
  else if (a === 'qcstart') return qSet(l, {state: 'running', start: new Date().toISOString(), day: qToday(), end: null, dateOnly: undefined, noDue: undefined, planned: l.start, wasNoDue: l.noDue}, `Started ${l.title}`);
  else if (a === 'qcstarted') return qSet(l, {state: 'running', end: null}, `Started ${l.title}`);
  else if (a === 'qcstartat') { const m = qHMmin($('qcAt-' + v).value); if (m == null) return; return qSet(l, {state: 'running', start: qAt(l.day, m), end: null, planned: l.start}, `Started ${l.title} at ${qClock(m)}`); }
  else if (a === 'qcunstart') return qSet(l, {state: 'due', start: l.planned || l.start, ...(l.wasNoDue ? {noDue: true, dateOnly: true, wasNoDue: undefined} : {})}, `${l.title} is due again`);
  else if (a === 'qclater') qMove = v;
  else if (a === 'qcmove') {
    const d = $('qcMvD-' + v).value, m = qHMmin($('qcMvT-' + v).value); if (!d) return;
    const len = qLogLen(l); qMove = null;
    return qSet(l, {state: 'due', noDue: undefined, day: d, start: m == null ? qAt(d, 720) : qAt(d, m), end: m == null ? null : new Date(+new Date(qAt(d, m)) + len * 6e4).toISOString(), dateOnly: m == null || undefined, len: m == null && l.dateOnly ? l.len : len, pushes: l.noDue ? l.pushes : (l.pushes || 0) + 1}, `${l.noDue ? 'Set' : 'Put off'} ${l.title} to ${qFmt(d, {weekday: 'short', month: 'short', day: 'numeric'})}`);
  }
  else if (a === 'qcarch') return qSet(l, {state: 'archived'}, `Archived ${l.title}`);
  else if (a === 'qcfail') return qSet(l, {state: 'failed', len: l.len || qLogLen(l)}, `${l.title} failed: -${Math.max(1, l.len || qLogLen(l))} EXP`);
  else if (a === 'qcreopen') return qSet(l, {state: 'due'}, `${l.title} is due again`);
  else if (a === 'qcdel') { if (!b.dataset.arm) { b.dataset.arm = 1; b.textContent = 'Tap again to delete'; return; } const m = (qCfg().gmap || {})[v]; return qDel([v], `Deleted ${l.title}${m && m.gid && !m.gone ? ". It's still on Google Calendar" : ''}`); }
  renderExpro();
}
const qMonthShift = (k, n) => { const d = new Date(k.slice(0, 8) + '01T12:00'); d.setMonth(d.getMonth() + n); return qDay(d); };

/* --- dragging: types from the library, quests on the calendar --- */
let qDragSrc = null;
document.addEventListener('dragstart', ev => {
  const qe = ev.target.closest && ev.target.closest('[data-qtype],[data-qlog]'); if (!qe || page !== 'expro') return;
  qDragSrc = qe.dataset.qtype ? {type: qe.dataset.qtype} : {log: qe.dataset.qlog};
  ev.dataTransfer.setData('text/plain', qe.dataset.qtype || qe.dataset.qlog); ev.dataTransfer.effectAllowed = 'move';
});
document.addEventListener('dragover', ev => { const t = qDragSrc && ev.target.closest && ev.target.closest('[data-qdrop]'); if (!t) return; ev.preventDefault(); document.querySelectorAll('.qdrop').forEach(x => x !== t && x.classList.remove('qdrop')); t.classList.add('qdrop'); });
document.addEventListener('dragend', () => { qDragSrc = null; document.querySelectorAll('.qdrop').forEach(x => x.classList.remove('qdrop')); });
document.addEventListener('drop', ev => {
  const t = qDragSrc && ev.target.closest && ev.target.closest('[data-qdrop]'); if (!t) return;
  ev.preventDefault(); const src = qDragSrc; qDragSrc = null; t.classList.remove('qdrop');
  const day = t.dataset.qdrop, min = t.dataset.qhours ? Math.max(0, Math.min(1425, Math.round((ev.clientY - t.getBoundingClientRect().top) / Q_HOUR * 4) * 15)) : null;
  qDropAt(src, day, min);
});
function qDropAt(src, day, min) {
  const when = min == null ? qAt(day, 720) : qAt(day, min), past = min == null ? day < qToday() : +new Date(when) < Date.now();
  if (src.type) {
    const t = qGet(src.type), len = min == null ? 0 : qUsual(t);
    if (past) return openModal('e', null, {type: t.id, day, s: min == null ? '' : qHM(when), len, done: true, guess: min != null});   // in the past: you did it, so rate it
    const l = {id: qId('lg'), is_public: qTypePub(t), logged: new Date().toISOString(), ...qStamp({type: t.id}), day, start: when, end: min == null ? null : new Date(+new Date(when) + len * 6e4).toISOString(), dateOnly: min == null || undefined, len: len || undefined, state: 'due'};
    return qPut([l], `Planned ${t.name} for ${qFmt(day, {weekday: 'short', month: 'short', day: 'numeric'})}${min == null ? '' : ' at ' + qClock(min)}`);
  }
  const l = qGet(src.log); if (!l) return;
  const len = l.dateOnly ? (l.len || (qGet(l.type) ? qUsual(qGet(l.type)) : 60)) : qLogLen(l);   // from the top row into the hours: it takes its length
  const patch = {day, noDue: undefined, start: when, dateOnly: min == null || undefined, end: min == null ? null : l.end || qStateOf(l) !== 'running' ? new Date(+new Date(when) + len * 6e4).toISOString() : null, len: l.len || (min == null ? undefined : len)};
  if (qStateOf(l) === 'done' && min != null) patch.minutes = len;   // a done log placed in the hours earns its length
  qSet(l, patch, `Moved ${l.title}`);
}
// a log's bottom edge: drag to change its length (15-minute steps)
let qRz = null;
document.addEventListener('pointerdown', ev => {
  const h = ev.target.closest && ev.target.closest('[data-qrz]'); if (!h) return;
  ev.preventDefault(); ev.stopPropagation(); const blk = h.parentElement;
  qRz = {id: h.dataset.qrz, blk, y: ev.clientY, h0: blk.offsetHeight}; h.setPointerCapture(ev.pointerId);
});
document.addEventListener('pointermove', ev => { if (!qRz) return; qRz.blk.style.height = Math.max(Q_HOUR / 4, qRz.h0 + ev.clientY - qRz.y) + 'px'; });
document.addEventListener('pointerup', () => {
  if (!qRz) return; const {id, blk} = qRz; qRz = null;
  const l = qGet(id), len = Math.max(15, Math.round(blk.offsetHeight / Q_HOUR * 4) * 15), end = new Date(+new Date(l.start) + len * 6e4).toISOString();
  qSet(l, {end, len, ...(qStateOf(l) === 'done' ? {minutes: len} : {})}, `${l.title}: ${dur(len)}`);
});
function qCalAfter() {   // after drawing: the week opens around 7am (or now)
  const s = $('qWScroll'); if (!s || qScrolled) return;
  qScrolled = true; s.scrollTop = Math.max(0, (qCur === qToday() ? Math.min(qMin(new Date().toISOString()) / 60 - 2, 17) : 7) * Q_HOUR);
}

/* --- double-click an empty spot on the calendar: a new log starting there. In the hours: at that time (15-minute steps,
       an hour long to start with). In the top row or on a month's day: that date, no time. --- */
document.addEventListener('dblclick', ev => {
  if (page !== 'expro' || !ev.target.closest) return;
  if (ev.target.closest('.qblk, .qchip, .qcard2, button, a, input')) return;   // on something already there: not a new one
  const t = ev.target.closest('[data-qdrop]'); if (!t) return;
  const day = t.dataset.qdrop;
  if (t.dataset.qhours) {
    const m = Math.max(0, Math.min(1425, Math.floor((ev.clientY - t.getBoundingClientRect().top) / Q_HOUR * 4) * 15)), e = Math.min(1439, m + 60);
    openModal('e', null, {day, s: qHM(qAt(day, m)), e: qHM(qAt(day, e)), guess: true});
  } else openModal('e', null, {day});
});
// ticking something inside a quest: saved right away
document.addEventListener('change', ev => {
  const x = ev.target; if (!x.dataset || !x.dataset.qtick) return;
  const l = qGet(x.dataset.qtick); if (!l) return;
  qSet(l, {parts: l.parts.map(p => p.k !== x.dataset.k ? p : {...p, done: x.checked || undefined, at: x.checked ? p.at || new Date().toISOString() : undefined})});
});
