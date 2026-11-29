/* ===== EXPRO: step 5 of the redesign (loads last). Ways to look at the calendar:
   HOUR (one day, tall, by the quarter hour), DAY, WEEK (scrolls day by day, starting wherever you like, 3 or 7 across),
   MONTH (big), BOARD (waiting, planned, running, done), TIMELINE (each quest a row across three weeks) and YEAR.
   WIDE gives the calendar the whole page. The view you're on is remembered on this device. */

const XV = [['hour', 'Hour'], ['day', 'Day'], ['week', 'Week'], ['month', 'Month'], ['board', 'Board'], ['time', 'Timeline'], ['year', 'Year']];
const xvKeep = (() => { try { return JSON.parse(localStorage.getItem('xpView') || '{}'); } catch (e) { return {}; } })();
const xvRemember = () => { try { localStorage.setItem('xpView', JSON.stringify(xvKeep)); } catch (e) {} };
if (XV.some(v => v[0] === xvKeep.level)) xpLevel = xvKeep.level;
const xvAcross = () => xvKeep.across || (innerWidth < 700 ? 3 : 7);
let xvLeft = null, xvTop = null, xvFrom = null, xvSeen = '', xvScrollT = 0;
const xvShort = k => xpFmt(k, {month: 'short', day: 'numeric'});

function xvHtml() {
  if (xvSeen !== xpView) { xvSeen = xpView; xvLeft = null; xvFrom = null; }   // you picked another day: the views go there
  const body = {hour: xvHourHtml, day: () => xpSchedHtml(xpView), week: xvWeekHtml, month: xvMonthHtml, board: xvBoardHtml, time: xvTimeHtml, year: xpYearHtml}[xpLevel]();
  return `<div class="xlover"><div class="xvbar"><div class="xltabs">${XV.map(([l, n]) => `<button class="tag${xpLevel === l ? ' on' : ''}" data-act="xvlevel" data-v="${l}">${n}</button>`).join('')}</div>
    <button class="link" data-act="xvwide">${xvKeep.wide ? 'Narrow' : 'Wide'}</button></div>${body}</div>`;
}
const xvNav = (label, step, more = '') => `<div class="xlnav"><button class="ib" data-act="xvstep" data-v="-${step}" aria-label="Back">&larr;</button><b>${esc(label)}</b><button class="ib" data-act="xvstep" data-v="${step}" aria-label="Forward">&rarr;</button><button class="link" data-act="xvstep" data-v="0">Today</button>${more}</div>`;

/* --- hour by hour --- */
function xvHourHtml() {
  return `<div class="xlday">${xvNav(xpDayName(xpView), 1)}<div class="xvhour">${xpGridHtml([xpView], 160)}</div><div class="xlbtns"><button class="go2" data-act="xlevnew" data-v="${xpView}">+ PLAN</button></div></div>`;
}
/* --- the week that scrolls: five weeks drawn, 3 or 7 days across; near an end it draws further along --- */
function xvWeekHtml() {
  xvLeft = xvLeft || xpShift(xpView, -1);
  if (!xvFrom || xpGap(xvFrom, xvLeft) < 4 || xpGap(xvFrom, xvLeft) > 24) xvFrom = xpShift(xvLeft, -14);
  const days = [...Array(35)].map((_, i) => xpShift(xvFrom, i)), n = xvAcross();
  return `<div class="xlday">${xvNav(`${xvShort(xvLeft)} - ${xvShort(xpShift(xvLeft, n - 1))}`, 7, `<button class="link" data-act="xvacross">${n === 7 ? '3 days' : '7 days'}</button>`)}
    <div class="xvweek" style="--across:${n};--days:35" data-from="${xvFrom}">${xpGridHtml(days, 36)}</div><div class="xlbtns"><button class="go2" data-act="xlevnew" data-v="${xpView}">+ PLAN</button></div></div>${xpPlotHtml()}`;
}
/* --- a big month: what's on each day; drag an event or a plan to another day --- */
const xvChip = (cls, title, color, attrs) => `<span class="xvm ${cls}"${color ? ` style="border-left-color:${color}"` : ''} ${attrs}>${esc(title)}</span>`;
function xvMonthHtml() {
  const first = xpView.slice(0, 8) + '01', start = xpMon(first), t = xpToday(), cells = [];
  for (let i = 0; i < 42; i++) { const k = xpShift(start, i); if (i % 7 === 0 && i >= 28 && k.slice(0, 7) > first.slice(0, 7)) break; cells.push(k); }
  const plans = all.filter(x => x.kind === 'plan' && x.due), goals = xpGoals().filter(g => !g.done && g.due);
  return `<div class="xlday">${xvNav(xpFmt(first, {month: 'long', year: 'numeric'}), 'm')}
    <div class="xvmonth">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(x => `<small>${x}</small>`).join('')}
    ${cells.map(k => { const q = k <= t ? xpDayQol(k) : null, ev = xpEventsOn(k);
      const l = [...ev.map(e => xvChip('ev', (e.allDay ? '' : xpMinTxt(e.start) + ' ') + e.title, xpTagColor(e), `data-act="xlev" data-v="${e.id}" data-day="${k}"${e.rep ? '' : ` data-xvc="ev:${e.id}"`}`)),
        ...plans.filter(p => p.due === k).map(p => xvChip('due', 'Due: ' + p.title, xpTagColor(p), `data-act="xntime" data-v="${p.id}" data-xvc="plan:${p.id}"`)),
        ...goals.filter(g => g.due === k).map(g => xvChip('due', 'Due: ' + g.title, xpTagColor(g), `data-act="xlgoal" data-v="${g.id}"`))];
      return `<div class="xvd${k.slice(0, 7) !== first.slice(0, 7) ? ' out' : ''}${k === t ? ' now' : ''}" data-act="xlgoday" data-v="${k}" data-xvday="${k}"><b>${+k.slice(8)}${q != null ? `<em class="${xpQcls(q).trim()}">${q.toFixed(1)}</em>` : ''}</b>${l.slice(0, 4).join('')}${l.length > 4 ? `<small>+${l.length - 4} more</small>` : ''}</div>`; }).join('')}</div></div>`;
}
/* --- the board --- */
function xvBoardHtml() {
  const t = xpToday(), runs = xlgRuns(), going = new Set(runs.map(r => r.ev || r.plan));
  const plans = all.filter(x => x.kind === 'plan' && !going.has(x.id)).sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
  const goals = xpGoals().filter(g => !g.done);
  const coming = []; for (let i = 0; i < 14; i++) { const k = xpShift(t, i), logged = xpLoggedOn(k); xpEventsOn(k).filter(e => !going.has(e.id) && !xpCovered(e, logged) && !coming.some(c => c.e.id === e.id)).forEach(e => coming.push({e, k})); }
  const done = xpActs().filter(a => a.day === t && a.what !== 'procrast').sort((a, b) => (b.start || '').localeCompare(a.start || ''));
  const card = (id, title, sub, color, btns, attrs = '') => `<div class="xvcard"${color ? ` style="border-left-color:${color}"` : ''}${id ? ` data-xvc="${id}"` : ''}><button class="xltdn" ${attrs}><b>${esc(title)}</b><small>${esc(sub)}</small></button>${btns ? `<span>${btns}</span>` : ''}</div>`;
  const due = d => d ? (d < t ? 'overdue' : d === t ? 'due today' : 'due ' + xvShort(d)) : 'no date';
  const cols = [
    ['wait', 'Waiting', [...plans.map(p => card('plan:' + p.id, p.title, due(p.due), xpTagColor(p), `<button class="link" data-act="xgplango" data-v="${p.id}">Start</button><button class="link" data-act="xntime" data-v="${p.id}">Set time</button>`)),
      ...goals.map(g => card('', g.title, g.due ? due(g.due) : 'goal', xpTagColor(g), `<button class="link" data-act="xlgoallog" data-v="${g.id}">Log</button>`, `data-act="xlgoal" data-v="${g.id}"`))]],
    ['plan', 'Planned', coming.map(({e, k}) => card('ev:' + e.id, e.title, `${k === t ? 'Today' : xpFmt(k, {weekday: 'short', month: 'short', day: 'numeric'})}${e.allDay ? '' : ' ' + xpMinTxt(e.start)}`, xpTagColor(e), `<button class="link" data-act="xgevgo" data-v="${e.id}">Start</button>`, `data-act="xlev" data-v="${e.id}" data-day="${k}"`))],
    ['run', 'Running', runs.map(r => card('run:' + r.id, r.title, 'running ' + xlgSince(r.start), xpTagColor(r), `<button class="link" data-act="xgend" data-v="${r.id}">Done</button>`))],
    ['done', 'Done today', done.map(a => card('', a.title, `${a.minutes > 1 ? dur(a.minutes) : xpClock(a.start)}`, xpTagColor(a), '', `data-act="xledit" data-v="${a.id}"`))]];
  return `<div class="xlday"><div class="xvboard">${cols.map(([id, name, l]) => `<div class="xvcol" data-xvcol="${id}"><h4 class="xlqh">${name.toUpperCase()} ${l.length}</h4>${l.join('') || '<p class="mute">Nothing.</p>'}</div>`).join('')}</div>
    <div class="xlbtns"><button class="go2" data-act="xllog">+ LOG</button></div></div>`;
}
/* --- the timeline: a row a quest, three weeks across. Solid = done, dotted = planned, a bar runs up to a due date --- */
function xvTimeHtml() {
  const t = xpToday(); xvLeft = xvLeft || xpShift(t, -7);
  const days = [...Array(21)].map((_, i) => xpShift(xvLeft, i)), last = days[20], m = xtModel(), rows = new Map();
  const rowOf = (x, title) => {
    const id = m.links(x)[0], root = id && xlgChain(m, id)[0], q = root && m.quests.get(root);
    if (q && q.repeat && !xvKeep.routines) return null;
    const k = q ? q.id : 't:' + key(title), r = rows.get(k) || {q, title: q ? q.title : title, cells: {}, color: null, next: '9', last: ''};
    r.color = r.color || xpTagColor(x); rows.set(k, r); return r;
  };
  const mark = (r, k, kind, id, tip) => { if (!r || k < days[0] || k > last) return; (r.cells[k] = r.cells[k] || []).push({kind, id, tip}); if (kind === 'done') { if (k > r.last) r.last = k; } else if (k >= t && k < r.next) r.next = k; };
  xpActs().filter(a => a.day >= days[0] && a.day <= last && a.what !== 'procrast' && !['sleep', 'wake'].includes(a.what)).forEach(a => mark(rowOf(a, a.title), a.day, 'done', a.id, `${a.title}, ${dur(a.minutes || 0)}`));
  days.forEach(k => xpEventsOn(k).forEach(e => { if (k >= t) mark(rowOf(e, e.title), k, 'plan', e.id, `${e.title}${e.allDay ? '' : ', ' + xpMinTxt(e.start)}`); }));
  [...all.filter(x => x.kind === 'plan' && x.due), ...xpGoals().filter(g => !g.done && g.due)].forEach(p => {
    const r = rowOf(p, p.title); if (!r) return;
    for (let k = t > days[0] ? t : days[0]; k < p.due && k <= last; k = xpShift(k, 1)) (r.cells[k] = r.cells[k] || []).push({kind: 'span'});
    mark(r, p.due < t ? t : p.due, 'due', p.id, `${p.title}, ${p.due < t ? 'overdue' : 'due ' + xvShort(p.due)}`);
  });
  const l = [...rows.values()].filter(r => Object.keys(r.cells).length).sort((a, b) => a.next.localeCompare(b.next) || b.last.localeCompare(a.last) || a.title.localeCompare(b.title));
  const act = {done: 'xledit', plan: 'xlev', due: 'xvdue'};
  return `<div class="xlday">${xvNav(`${xvShort(days[0])} - ${xvShort(last)}`, 7, `<button class="link" data-act="xvroutines">${xvKeep.routines ? 'Hide routines' : 'Show routines'}</button>`)}
    <div class="xvtime"><div class="xvtr xvth"><span></span>${days.map(k => `<button class="${k === t ? 'now' : ''}" data-act="xlgoday" data-v="${k}"><small>${xpFmt(k, {weekday: 'narrow'})}</small>${+k.slice(8)}</button>`).join('')}</div>
    ${l.map(r => `<div class="xvtr"><button class="xvname" ${r.q ? `data-act="xvquest" data-v="${r.q.id}"` : ''}>${esc(r.title)}</button>${days.map(k => { const c = r.cells[k] || [], top = c.find(x => x.kind === 'due') || c.find(x => x.kind === 'done') || c.find(x => x.kind === 'plan');
      return `<span class="xvc${k === t ? ' now' : ''}${c.some(x => x.kind === 'span') ? ' span' : ''}" data-xvcell="${k}" data-title="${esc(r.title)}"${r.q ? ` data-q="${r.q.id}"` : ''}>${top ? `<button class="${top.kind}"${r.color ? ` style="--c:${r.color}"` : ''} data-act="${act[top.kind]}" data-v="${top.id}" data-day="${k}" title="${esc(c.filter(x => x.tip).map(x => x.tip).join('\n'))}">${c.filter(x => x.tip).length > 1 ? c.filter(x => x.tip).length : ''}</button>` : ''}</span>`; }).join('')}</div>`).join('') || '<p class="mute">Nothing in these weeks.</p>'}</div></div>`;
}

/* --- after drawing: put the scrolling views back where they were --- */
function xvAfter() {
  const x = document.querySelector('.xl.xl3'); if (x) x.classList.toggle('wide', !!xvKeep.wide);   // first: it changes how wide a day is
  const w = document.querySelector('.xvweek');
  if (w) {
    const step = () => { const c = w.querySelectorAll('.xlcol'); return c[1].offsetLeft - c[0].offsetLeft; };   // one day across, measured each time
    w.scrollLeft = xpGap(w.dataset.from, xvLeft) * step();
    w.addEventListener('scroll', () => {
      clearTimeout(xvScrollT); xvScrollT = setTimeout(() => {
        const k = xpShift(w.dataset.from, Math.round(w.scrollLeft / step())); if (k === xvLeft || !w.isConnected) return;
        xvLeft = k; const i = xpGap(w.dataset.from, k);
        if (i < 4 || i > 24) return renderExpro();   // near an end: draw further along
        const b = w.parentElement.querySelector('.xlnav b'); if (b) b.textContent = `${xvShort(k)} - ${xvShort(xpShift(k, xvAcross() - 1))}`;
      }, 160);
    });
  }
  const h = document.querySelector('.xvhour');
  if (h) { const g = h.querySelector('.xlgrid'), n = new Date(); h.scrollTop = xvTop ?? Math.max(0, ((n.getHours() - 1) * 60 - +g.dataset.lo) / 60 * 160); h.addEventListener('scroll', () => { xvTop = h.scrollTop; }); }
  const tl = document.querySelector('.xvtime'); if (tl && tl.scrollWidth > tl.clientWidth) { const now = tl.querySelector('.xvth .now'); if (now) tl.scrollLeft = now.offsetLeft - 200; }
}

/* --- clicks --- */
document.addEventListener('click', ev => {
  if (page !== 'expro') return;
  const cell = ev.target.closest('[data-xvcell]');
  if (cell && !ev.target.closest('button')) {   // an empty square on the timeline: plan or log it there
    const k = cell.dataset.xvcell; xlgAt(k, null);
    if (k < xpToday() && draft.lg) { draft.lg.mode = 'done'; $('s').value = k + 'T12:00'; $('e').value = k + 'T13:00'; updExp(); }
    $('t').value = cell.dataset.title; if (cell.dataset.q && draft.lg) draft.types = xtQuestTypes(xtModel(), cell.dataset.q); return drawDraft();
  }
  const b = ev.target.closest('[data-act^="xv"]'); if (!b) return;
  const a = b.dataset.act, v = b.dataset.v;
  if (a === 'xvlevel') { xpLevel = xvKeep.level = v; xvLeft = xvFrom = xvTop = null; xvRemember(); renderExpro(); }
  else if (a === 'xvwide') { xvKeep.wide = !xvKeep.wide; xvRemember(); renderExpro(); }
  else if (a === 'xvacross') { xvKeep.across = xvAcross() === 7 ? 3 : 7; xvRemember(); renderExpro(); }
  else if (a === 'xvroutines') { xvKeep.routines = !xvKeep.routines; xvRemember(); renderExpro(); }
  else if (a === 'xvquest') xlgFor(v, 'plan');
  else if (a === 'xvdue') { const o = all.find(x => x.id === v); if (!o) return; if (o.kind === 'goal') { xpGoalOpen(v); renderExpro(); } else xlgStart({title: o.title, quests: o.quests, types: o.types, desc: o.desc, plan: o.id}); }
  else if (a === 'xvstep') {
    const n = v === '0' ? 0 : v.endsWith('m') ? (v[0] === '-' ? -1 : 1) : +v;
    if (xpLevel === 'week') { xvLeft = v === '0' ? xpShift(xpToday(), -1) : xpShift(xvLeft, n); xpView = v === '0' ? xpToday() : xpView; xvSeen = xpView; }
    else if (xpLevel === 'time') xvLeft = v === '0' ? xpShift(xpToday(), -7) : xpShift(xvLeft, n);
    else if (xpLevel === 'month') { if (v === '0') xpView = xpToday(); else { const d = new Date(xpView.slice(0, 8) + '15T12:00'); d.setMonth(d.getMonth() + n); xpView = xpKey(d); } }
    else { xpView = v === '0' ? xpToday() : xpShift(xpView, n); xvTop = null; }
    renderExpro();
  }
});
/* --- dragging a card on the board, or an event or plan to another day in the month --- */
let xvDrag = null, xvDragged = false;
const xvOver = ev => { const u = document.elementFromPoint(ev.clientX, ev.clientY); return u && u.closest('[data-xvcol],[data-xvday]'); };
document.addEventListener('pointerdown', ev => {
  if (page !== 'expro' || ev.button || ev.pointerType === 'touch' || ev.target.closest('.link')) return;
  const c = ev.target.closest('[data-xvc]'); if (c) xvDrag = {c, id: c.dataset.xvc, x: ev.clientX, y: ev.clientY, moved: false};
});
document.addEventListener('pointermove', ev => {
  const d = xvDrag; if (!d || (!d.moved && Math.hypot(ev.clientX - d.x, ev.clientY - d.y) < 6)) return;
  d.moved = true; ev.preventDefault();
  let gh = $('xlGhost'); if (!gh) { gh = document.createElement('div'); gh.id = 'xlGhost'; gh.className = 'xlghost'; document.body.appendChild(gh); }
  gh.textContent = (d.c.querySelector('b') || d.c).textContent; gh.style.left = ev.clientX + 12 + 'px'; gh.style.top = ev.clientY + 12 + 'px';
  document.querySelectorAll('.xvover').forEach(x => x.classList.remove('xvover'));
  const o = xvOver(ev); if (o) o.classList.add('xvover');
});
document.addEventListener('pointerup', ev => {
  const d = xvDrag; xvDrag = null; if (!d || !d.moved) return;
  xvDragged = true; setTimeout(() => { xvDragged = false; });
  const gh = $('xlGhost'); if (gh) gh.remove();
  document.querySelectorAll('.xvover').forEach(x => x.classList.remove('xvover'));
  const o = xvOver(ev), [kind, id] = d.id.split(':'), x = all.find(i => i.id === id); if (!o || !x) return;
  const day = o.dataset.xvday, col = o.dataset.xvcol;
  if (day) {
    if (kind === 'ev' && x.day !== day) xpSave([{...x, day}], `"${x.title}" moved to ${xvShort(day)}`);
    if (kind === 'plan' && x.due !== day) xpSave([{...x, due: day}], `"${x.title}" is due ${xvShort(day)}`);
    return;
  }
  const start = o2 => xlgStart({title: x.title, quests: x.quests || [], types: x.types || [], ...o2});
  if (col === 'run' && kind === 'plan') start({desc: x.desc, plan: x.id});
  else if (col === 'run' && kind === 'ev') start({ev: x.id});
  else if (col === 'done' && kind === 'run') xlgEnd(x.id);
  else if (col === 'plan' && kind === 'plan') document.querySelector(`[data-act="xntime"][data-v="${x.id}"]`).click();
});
document.addEventListener('click', ev => { if (xvDragged) { ev.stopPropagation(); ev.preventDefault(); } }, true);   // a drag isn't a click
