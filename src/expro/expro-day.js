/* ===== EXPRO: one calendar (loads last).
   - THE DAY is the calendar zoomed all the way in: everything that day in time order, each big enough to read (a one-minute
     thing too), free stretches marked and tappable.
   - TAP A THING anywhere on the calendar: it opens in its day as a quest card (its sidequests, what you did on it before,
     what's next). The pencil in the corner is the only way into editing.
   - ABOVE THE CALENDAR: what has a day but no time yet. Drag it onto the calendar, or tap it and start it. */

let xdFocus = null, xdOpenCard = '';
const XD_PEN = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>';
const xdMins = n => n >= 60 ? `${Math.floor(n / 60)}h${n % 60 ? ' ' + (n % 60) + 'm' : ''}` : `${n}m`;
const xdOf = d => d.getHours() * 60 + d.getMinutes();

function xdItems(k) {
  const logged = xpLoggedOn(k), l = logged.map(b => ({key: 'log:' + b.id + ':' + b.start, kind: 'log', id: b.id, o: b.a, title: b.title, start: b.start, len: b.len, rating: b.a.rating}));
  xpEventsOn(k).filter(e => !xpCovered(e, logged)).forEach(e => l.push({key: 'ev:' + e.id, kind: 'ev', id: e.id, o: e, title: e.title, start: e.allDay ? -1 : e.start, len: e.allDay ? 0 : e.len}));
  xlgRuns().filter(r => xpKey(new Date(r.start)) === k).forEach(r => l.push({key: 'run:' + r.id, kind: 'run', id: r.id, o: r, title: r.title, start: xdOf(new Date(r.start)), len: Math.max(1, Math.round((Date.now() - new Date(r.start)) / 6e4))}));
  xpMoods().filter(m => xpKey(new Date(m.at)) === k).forEach(m => l.push({key: 'mood:' + m.id, kind: 'mood', id: m.id, o: m, title: 'Mood' + ((m.words || []).length ? ': ' + m.words.join(', ').toLowerCase() : ''), start: xdOf(new Date(m.at)), len: 1, rating: m.rating}));
  return l.sort((a, b) => a.start - b.start || a.len - b.len);
}
function xvDayHtml() {
  const k = xpView, t = xpToday(), m = xtModel(), l = xdItems(k), now = new Date(), nowM = k === xpKey(now) ? xdOf(now) : -1;
  const q = k <= t ? xpDayQol(k) : null, mood = xpDayMood(k), vr = xpMorning(k);
  const meta = [q != null ? `quality of life ${q.toFixed(2)}` : '', mood != null ? `mood ${mood.toFixed(1)}` : '', vr && vr.sleepMin != null ? `slept ${dur(vr.sleepMin)}` : '', vr && vr.wake ? `up ${xpClock(vr.wake)}` : ''].filter(Boolean).join(', ');
  const gap = (a, b) => `<button class="xdgap" data-act="xdgap" data-v="${a}" data-day="${k}">${b == null ? '+ log or plan something' : xdMins(b - a) + ' free'}</button>`;
  const NOW = '<div class="xdnow"><span>NOW</span></div>';
  let html = '', end = null, nowDone = nowM < 0;
  for (const it of l) {
    if (it.start >= 0 && end != null && it.start - end >= 30) {
      if (!nowDone && nowM >= end && nowM < it.start) { html += gap(end, nowM) + NOW + gap(nowM, it.start); nowDone = true; } else html += gap(end, it.start);
    }
    if (!nowDone && it.start > nowM) { html += NOW; nowDone = true; }
    const open = xdFocus === it.key, color = it.kind === 'mood' ? null : xpTagColor(it.o);
    html += `<div class="xdrow ${it.kind}${open ? ' open' : ''}" data-xdkey="${it.key}"><span class="xdt">${it.start < 0 ? 'All day' : xpMinTxt(it.start)}</span>
      <div class="xdb"${color ? ` style="--c:${color}"` : ''}><button class="xdh" data-act="xdrow" data-v="${it.key}" style="min-height:${Math.min(150, Math.max(44, it.len * .9))}px"><b>${esc(it.title)}</b>
        <small>${it.kind === 'run' ? 'running ' + xdMins(it.len) : it.kind === 'ev' ? (it.len ? 'planned, ' + xdMins(it.len) : 'planned') : it.len > 1 ? xdMins(it.len) : ''}</small>${it.rating ? `<span class="rt">${stars(it.rating)}</span>` : ''}</button>${open ? xdCard(m, it, k) : ''}</div></div>`;
    if (it.start >= 0) end = Math.max(end ?? 0, it.start + it.len);
  }
  if (!nowDone) html += end != null && nowM - end >= 30 ? gap(end, nowM) + NOW : NOW;
  html += gap(Math.max(end ?? 9 * 60, nowM), null);
  return `<div class="xlday">${xvNav(xpDayName(k), 1)}${meta || vr === null ? `<p class="mute xlmeta">${esc(meta)}${k <= t ? ` <button class="link" data-act="xlwiz" data-v="${k}">${vr && !vr.skipped ? 'Redo morning' : 'Log the morning'}</button>` : ''}</p>` : ''}<div class="xdlist">${html}</div></div>`;
}
// the quest a thing belongs to, and everything under its top quest
function xdQuest(m, o) {
  const id = (m.links(o) || [])[0] || (o.quests || [])[0] || (xlgFind(m, o.title || '') || {}).id;
  const chain = id ? xlgChain(m, id) : [], ids = new Set();
  if (chain.length) (function walk(i) { if (ids.has(i)) return; ids.add(i); xlgSubsOf(m, i).forEach(s => walk(s.id)); })(chain[0]);
  return {id, chain, root: chain.length ? m.quests.get(chain[0]) : null, ids};
}
function xdCard(m, it, k) {
  const pen = `<button class="xdpen" data-act="xdpen" data-v="${it.key}" aria-label="Edit" title="Edit">${XD_PEN}</button>`;
  if (it.kind === 'mood') return `<div class="xdcard">${it.o.note ? `<p>${esc(it.o.note)}</p>` : ''}<button class="link" data-act="xlmooddel" data-v="${it.id}">Delete this mood log</button></div>`;
  const {chain, root, ids} = xdQuest(m, it.o), t = xpToday(), today = xpDayActs(t);
  const subs = root ? xlgSubsOf(m, root.id) : [];
  const mine = a => m.links(a).some(i => ids.has(i)) || key(a.title || '') === key(it.title || '');
  const before = xpActs().filter(a => a.id !== it.id && a.start && mine(a)).sort((a, b) => b.start.localeCompare(a.start)), total = before.reduce((s, a) => s + (a.minutes || 0), it.kind === 'log' ? it.o.minutes || 0 : 0);
  const next = []; for (let i = 0; i < 45 && next.length < 3; i++) { const d = xpShift(t, i); xpEventsOn(d).filter(e => e.id !== it.id && ((e.quests || []).some(q => ids.has(q)) || key(e.title) === key(it.title))).forEach(e => next.push({e, d})); }
  const line = (title, sub, day, kk) => `<button class="xdline" data-act="xdgo" data-day="${day}" data-v="${kk}"><span>${esc(title)}</span><small>${esc(sub)}</small></button>`;
  return `<div class="xdcard">${pen}
    ${chain.length > 1 ? `<p class="xdpath">${chain.map(i => esc(m.quests.get(i).title)).join(' / ')}</p>` : ''}
    <p>${xpChips(tagsOf(it.o, 'types'))}${it.o.onExp || (!it.o.kind && it.o.is_public) ? ' <small class="mute">on EXP</small>' : ''}</p>
    ${it.o.desc || it.o.notes ? `<p class="xdesc">${esc(it.o.desc || it.o.notes)}</p>` : ''}
    ${subs.length ? `<h4 class="xlqh">SIDEQUESTS</h4><div class="xdsubs">${subs.map(s => { const done = s.done || today.some(a => m.links(a).includes(s.id)); return `<button class="tag${done ? ' on' : ''}" data-act="xnq" data-v="${s.id}" title="${done ? 'Done. Tap to log it again' : 'Tap to log it'}">${esc(s.title)}${done ? ' (done)' : ''}</button>`; }).join('')}</div>` : ''}
    ${next.length ? `<h4 class="xlqh">NEXT</h4>${next.map(n => line(n.e.title, `${xpDayName(n.d)}${n.e.allDay ? '' : ', ' + xpMinTxt(n.e.start)}`, n.d, 'ev:' + n.e.id)).join('')}` : ''}
    ${before.length ? `<h4 class="xlqh">ALSO IN THIS QUEST${total ? `, ${dur(total)} IN ALL` : ''}</h4>${before.slice(0, 5).map(a => line(a.title, `${xpDayName(a.day)}${a.minutes > 1 ? ', ' + dur(a.minutes) : ''}${a.rating ? ', ' + a.rating + ' stars' : ''}`, xpKey(new Date(a.start)), 'log:' + a.id)).join('')}` : ''}
    <div class="xdacts">${it.kind === 'run' ? `<button class="go" data-act="xgend" data-v="${it.id}">DONE</button>` : it.kind === 'ev' ? `<button class="go" data-act="xgevgo" data-v="${it.id}">START NOW</button>` : `<button class="go2" data-act="xdagain" data-v="${it.key}">LOG IT AGAIN</button>`}
      ${root ? `<button class="link" data-act="xnedit" data-v="${root.id}">Edit quest</button>` : ''}</div></div>`;
}
function xdShow(day, k) {   // open a thing in its day
  xpView = day; xpLevel = 'day'; xdFocus = k; renderExpro();
  const r = document.querySelector('.xdrow.open') || [...document.querySelectorAll('[data-xdkey]')].find(x => x.dataset.xdkey.startsWith(k));
  if (r) r.scrollIntoView({block: 'center', behavior: 'smooth'});
}
const xdKeyOf = (day, kind, id) => (xdItems(day).find(i => i.kind === kind && i.id === id) || {}).key;

/* --- above the calendar: this week's things with no time yet --- */
function xnStripHtml() {
  const t = xpToday(), runs = xlgRuns(), going = new Set(runs.map(r => r.ev || r.plan)), todo = xpTodo();
  const when = d => !d ? 'No day yet' : d < t ? 'Overdue' : d === t ? 'Today' : d === xpShift(t, 1) ? 'Tomorrow' : d <= xpShift(t, 6) ? xpFmt(d, {weekday: 'long'}) : xpFmt(d, {month: 'short', day: 'numeric'});
  const due = d => d ? 'due ' + xpFmt(d, {month: 'short', day: 'numeric'}) : '';
  const items = [];
  runs.forEach(r => items.push({key: 'run:' + r.id, day: '0', label: 'Running', title: r.title, sub: xlgSince(r.start), color: xpTagColor(r), main: ['xgend', r.id, 'DONE'], more: [['xgdrop', r.id, xlgArm === r.id ? 'Remove?' : 'Remove']]}));
  todo.filter(i => i.am).forEach(i => items.push({key: 'am:' + i.am, day: t, label: 'Today', title: i.n, sub: i.note, main: ['xnq', XN_DUE[i.am], 'LOG'], more: [['xllater', i.key, 'Later']]}));
  all.filter(x => x.kind === 'plan' && !going.has(x.id)).forEach(p => {
    const days = p.days || [], wk = days.length ? [...Array(7)].map((_, i) => xpShift(t, i)).find(d => days.includes(new Date(d + 'T12:00').getDay())) : null, day = wk || p.due || '';
    items.push({key: 'plan:' + p.id, drag: 'plan:' + p.id, day, label: when(day), title: p.title, sub: due(p.due), color: xpTagColor(p), main: ['xgplango', p.id, 'START'], more: [['xntime', p.id, 'Set a time'], ['xgdrop', p.id, xlgArm === p.id ? 'Remove?' : 'Remove']]});
  });
  const m = xtModel();
  xpWork().forEach(q => {
    const now = todo.find(i => i.id === q.id), day = now ? t : (q.days || []).filter(d => d >= t).sort()[0] || q.due || '';
    const spent = xpActs().filter(a => (a.quests || []).includes(q.id) || (q.goal && a.goal === q.goal)).reduce((s, a) => s + (a.minutes || 0), 0), names = xtQuestTypes(m, q.id);
    items.push({key: 'q:' + q.id, drag: 'q:' + q.id, day, label: when(day), title: q.title, sub: [q.repeat === 'w' ? `${xpWeekCount(q).size} of ${q.times || 1} this week` : due(q.due), spent ? dur(spent) + ' so far' : ''].filter(Boolean).join(', '), color: names.length ? tcol('types', names[0]) : null,
      main: ['xdqstart', q.id, 'START'], more: [['xdqtime', q.id, 'Set a time'], ['xnq', q.id, 'Log it'], ['xnedit', q.id, 'Edit'], ...(now ? [['xllater', q.id, 'Later']] : [])], warn: q.due && q.due < t});
  });
  items.sort((a, b) => (a.day || '9').localeCompare(b.day || '9'));
  return `<div class="xnstrip"><h4 class="xlqh">THIS WEEK, NO TIME YET</h4><div class="xncards">${items.map(i => { const open = xdOpenCard === i.key;
    return `<div class="xnc${open ? ' open' : ''}${i.warn ? ' warn' : ''}"${i.color ? ` style="border-left-color:${i.color}"` : ''}${i.drag ? ` data-xndrag="${i.drag}"` : ''}><button class="xncm" data-act="xdstrip" data-v="${i.key}"><small>${esc(i.label)}</small><b>${esc(i.title)}</b>${i.sub ? `<em>${esc(i.sub)}</em>` : ''}</button>
      ${open ? `<div class="xnca"><button class="go2" data-act="${i.main[0]}" data-v="${i.main[1]}">${i.main[2]}</button>${i.more.map(([a, v, label]) => `<button class="link" data-act="${a}" data-v="${esc(v)}">${label}</button>`).join('')}</div>` : ''}</div>`; }).join('') || '<p class="mute">Nothing waiting.</p>'}</div></div>`;
}

/* --- clicks --- */
// a thing tapped on the week, month, board or timeline: open it in its day (this runs before the older "open the editor" handlers)
document.addEventListener('click', ev => {
  if (page !== 'expro' || xvDragged || xpEvDragged) return;
  const b = ev.target.closest('.xlover [data-act="xledit"], .xlover [data-act="xlev"]'); if (!b) return;
  ev.stopPropagation(); ev.preventDefault();
  const id = b.dataset.v, kind = b.dataset.act === 'xlev' ? 'ev' : 'log', o = all.find(x => x.id === id);
  const day = b.dataset.day || (o && (o.start ? xpKey(new Date(o.start)) : o.day)) || xpToday();
  xdShow(day, xdKeyOf(day, kind, id) || kind + ':' + id);
}, true);
document.addEventListener('click', ev => {
  if (page !== 'expro') return;
  const b = ev.target.closest('[data-act^="xd"]'); if (!b) return;
  const a = b.dataset.act, v = b.dataset.v, nextHour = Math.min(23, new Date().getHours() + 1) * 60;
  if (a === 'xdrow') { xdFocus = xdFocus === v ? null : v; renderExpro(); }
  else if (a === 'xdgap') xlgAt(b.dataset.day, +v);
  else if (a === 'xdgo') { const [kind, id] = v.split(':'); xdShow(b.dataset.day, xdKeyOf(b.dataset.day, kind, id) || v); }
  else if (a === 'xdpen') { const [kind, id] = v.split(':'), o = all.find(x => x.id === id); if (!o) return; if (kind === 'ev') { xpEvOpen(id, xpView); renderExpro(); } else if (kind === 'run') xlgEnd(id); else openModal('e', o); }
  else if (a === 'xdagain') { const o = all.find(x => x.id === v.split(':')[1]); if (o) xlgLike({title: o.title, types: tagsOf(o, 'types'), quests: o.quests, mins: o.minutes}); }
  else if (a === 'xdstrip') { xdOpenCard = xdOpenCard === v ? '' : v; renderExpro(); }
  else if (a === 'xdqstart' || a === 'xdqtime') {
    const m = xtModel(), q = m.quests.get(v); if (!q) return; const types = xtQuestTypes(m, v); xdOpenCard = '';
    if (a === 'xdqstart') return xlgStart({title: q.title, quests: [v], types});
    xpEvOpen(null, xpToday(), nextHour); Object.assign(xpEv, {title: q.title, types, quests: [v]}); renderExpro();
  }
});
// drag something with no time onto the calendar: a day column in the week, or a free stretch in the day
let xdDrag = null;
const xdDrop = ev => { const u = document.elementFromPoint(ev.clientX, ev.clientY); return u && u.closest('.xlcol, .xdgap'); };
document.addEventListener('pointerdown', ev => {
  if (page !== 'expro' || ev.button || ev.pointerType === 'touch' || ev.target.closest('.xnca')) return;
  const c = ev.target.closest('[data-xndrag]'); if (c) xdDrag = {id: c.dataset.xndrag, title: c.querySelector('b').textContent, x: ev.clientX, y: ev.clientY, moved: false};
});
document.addEventListener('pointermove', ev => {
  const d = xdDrag; if (!d || (!d.moved && Math.hypot(ev.clientX - d.x, ev.clientY - d.y) < 6)) return;
  d.moved = true; ev.preventDefault();
  let gh = $('xlGhost'); if (!gh) { gh = document.createElement('div'); gh.id = 'xlGhost'; gh.className = 'xlghost'; document.body.appendChild(gh); }
  gh.textContent = d.title; gh.style.left = ev.clientX + 12 + 'px'; gh.style.top = ev.clientY + 12 + 'px';
  document.querySelectorAll('.drop').forEach(c => c.classList.remove('drop'));
  const o = xdDrop(ev); if (o) o.classList.add('drop');
});
document.addEventListener('pointerup', ev => {
  const d = xdDrag; xdDrag = null; if (!d || !d.moved) return;
  xvDragged = true; setTimeout(() => { xvDragged = false; });
  const gh = $('xlGhost'); if (gh) gh.remove();
  document.querySelectorAll('.drop').forEach(c => c.classList.remove('drop'));
  const o = xdDrop(ev); if (!o) return;
  let min;
  if (o.matches('.xlcol')) { const g = o.closest('.xlgrid'); min = Math.round((+g.dataset.lo + (ev.clientY - o.getBoundingClientRect().top) / +g.dataset.px * 60) / 15) * 15; } else min = +o.dataset.v;
  min = Math.max(0, Math.min(1380, min));
  const [kind, id] = [d.id.slice(0, d.id.indexOf(':')), d.id.slice(d.id.indexOf(':') + 1)], m = xtModel(), x = kind === 'plan' ? all.find(i => i.id === id) : m.quests.get(id); if (!x) return;
  const e = {id: xpId('ev'), kind: 'event', is_public: false, created: new Date().toISOString(), title: x.title, types: kind === 'plan' ? x.types : xtQuestTypes(m, id), quests: kind === 'plan' ? x.quests : [id], notes: x.desc, day: o.dataset.day, start: min, len: 60};
  xpSave([e], `"${x.title}" is at ${xpMinTxt(min)}`).then(ok => ok && kind === 'plan' && xpDelete([id], false));
});
