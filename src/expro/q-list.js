/* ===== EXPRO: THE LIST under the calendar, and what everything shares: the little trees and the right-click menu.
   - One row per quest, called by its deepest type. The squares are the types it's inside; open it to see them as a tree, with its
     pieces (the types under it, and the time each has had).
   - A FIXED thing whose time is up: DONE (it went as planned: just the stars are left) or EDIT.
   - A TASK: DONE opens the form, to say when and how long. START runs it from now.
   - The bell on something coming up: it's also on today's list, every day until its day comes (daily: true on the quest).
   - TODAY, DONE TODAY and COMING UP can each show one type only: tap a type, then a narrower one inside it; tap it again to go back up.
   - Clicking something on the calendar brings you to its row here. If it isn't in the list, its day is added on top.
     Never for today, whatever day that is: today is already here, so the part it's in opens instead (TODAY or DONE TODAY). --- */

const qOpened = new Set();   // rows opened
let qJumpTo = null, qDayShow = null, qRateId = null, qJumpOpen = null, qArchShow = null;   // (qJumpOpen: its part was opened, once; qArchShow: an archived one from today you asked for, shown in DONE TODAY)
const Q_UPN = 7;   // how many coming up at first; 10 more each time
let qUp = {open: [], shut: []}, qUpMore = 0, qUpType = {};   // (qUpType: the type TODAY, DONE TODAY and COMING UP each show; until you reload)
try { qUp = {...qUp, ...JSON.parse(localStorage.getItem('qUp') || '{}')}; } catch (e) {}
const qUpSave = patch => { qUp = {...qUp, ...patch}; try { localStorage.setItem('qUp', JSON.stringify({open: qUp.open, shut: qUp.shut})); } catch (e) {} };
const qUpShut = (id, def) => qUp.shut.includes(id) || (!!def && !qUp.open.includes(id));   // def: folded until you open it
const qFoldH = (id, name, n, def) => { const c = qUpShut(id, def); return `<h4 class="qh qfold"><button data-act="qufold" data-v="${id}" data-k="${c ? '' : 1}" aria-expanded="${!c}"><span>${c ? '+' : '-'}</span>${name}${n ? ` <em>${n}</em>` : ''}</button></h4>`; };
const qPast = x => qStateOf(x) === 'due' && !qTask(x) && (x.day < qToday() || (!x.dateOnly && +new Date(x.start) + qLogLen(x) * 6e4 < Date.now()));   // its time is up
const qUpDay = k => { const n = qGap(qToday(), k); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : qFmt(k, {weekday: 'short', month: 'short', day: 'numeric', ...(k.slice(0, 4) !== qToday().slice(0, 4) ? {year: 'numeric'} : {})}); };

/* --- trees: a type as a node; the branches are drawn by the lists around it (.qtr in style.css) --- */
const qNode = (t, o = {}) => `<button type="button" class="chip${o.big ? ' big' : ''}${o.off ? ' qfade' : ''}" style="${qChipStyle(t)}" data-act="${o.act || 'qstat'}" data-v="${t.id}" data-ty="${t.id}"${o.k ? ` data-k="${o.k}"` : ''}>${esc(o.name || t.name)}${o.inner || ''}</button>`;
// nested lists from the top type down; inner(last) goes under the last one
const qBranch = (chain, node, inner = '') => chain.length ? `<ul class="qtr">${chain.reduceRight((into, t, i) => `<li style="--c:${qColor(t)}">${node(t, i)}${into ? (into.startsWith('<ul') ? into : `<ul>${into}</ul>`) : ''}</li>`, inner)}</ul>` : '';
// what pops up while you point at a type: what's inside it (and, with up, what it's inside)
function qPeek(t, up, act) {
  const kids = qByUse(qKids(t.id).filter(x => !x.archived), qUses()), more = kids.length - 9;
  const inner = kids.slice(0, 9).map(x => `<li style="--c:${qColor(x)}">${qNode(x, {act})}</li>`).join('') + (more > 0 ? `<li><small>${more} more</small></li>` : '');
  if (!inner && !up) return '';
  return `<div class="qpeek${up ? ' up' : ''}">${up ? qBranch(qChain(t), x => qNode(x, {act}), inner) : `<ul class="qtr">${inner}</ul>`}</div>`;
}
// a quest as a tree: its types, the one that's its title big, then its pieces
function qItemTree(l) {
  const t = qGet(l.type); if (!t) return '';
  const chain = qChain(t), names = l.nm ? [] : [l.title], parts = (l.parts || []), multi = parts.length > 0, live = ['due', 'running'].includes(qStateOf(l));
  const spent = x => { const u = qUnder(x.id), m = qLogs().filter(y => qStateOf(y) === 'done' && qHas(y, u)).reduce((n, y) => n + qSliceMin(qSlice(y, u)), 0); return m; };
  const kids = live && chain.length > 1 ? qKids(t.id).filter(x => !x.archived).map(x => ({x, m: spent(x)})).filter(k => k.m).sort((a, b) => b.m - a.m).slice(0, 8) : [];
  const inner = [...parts.map(p => { const x = qGet(p.type), info = [p.min ? dur(p.min) : '', p.vals, p.note].filter(Boolean).join(' · '); return x ? `<li style="--c:${qColor(x)}">${qNode(x, {big: !l.nm})}${info ? `<small>${esc(info)}</small>` : ''}</li>` : ''; }),
    ...kids.filter(k => !parts.some(p => p.type === k.x.id)).map(k => `<li style="--c:${qColor(k.x)}">${qNode(k.x)}<small>${dur(k.m)}</small></li>`),
    l.nm ? `<li><span class="chip big own">${esc(l.nm)}</span></li>` : ''].join('');
  return qBranch(chain, x => qNode(x, {big: !multi && !l.nm && (names.includes(x.name) || (x === t && !chain.some(y => names.includes(y.name))))}), inner);
}

/* --- a row --- */
const Q_BELL = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0-6 6v4.5L4 17h16l-2-3.5V9a6 6 0 0 0-6-6z"/><path d="M10 20.5h4" stroke-linecap="round"/></svg>';
const qAhead = x => qStateOf(x) === 'due' && x.day > qToday();
const qBellHtml = x => qAhead(x) ? `<button class="ib qbell${x.daily ? ' on' : ''}" data-act="qudaily" data-v="${x.id}" aria-pressed="${!!x.daily}" aria-label="Remind me every day" title="${x.daily ? 'On today\'s list every day until then. Click to stop' : 'Remind me every day'}">${Q_BELL}</button>` : '';
const qItWhen = (x, day) => { const st = qStateOf(x), g = qTask(x) && !x.dateOnly;
  return [st === 'running' ? 'Running since ' + qClock(qLogMin(x)) : [day ? (day === 'r' ? 'Due ' + (n => n === 1 ? 'tomorrow' : `in ${n} days, ${qUpDay(x.day)}`)(qGap(qToday(), x.day)) : qUpDay(x.day)) : '', x.dateOnly ? '' : (g ? 'around ' : '') + qClock(qLogMin(x)) + (x.end ? ' - ' + qClock(qMin(x.end)) : '')].filter(Boolean).join(', '),
    x.dateOnly && x.len ? (st === 'done' ? '' : 'about ') + dur(x.len) : '', qTask(x) && x.since && x.since < x.day ? 'since ' + qFmt(x.since, {month: 'short', day: 'numeric'}) : '', st === 'failed' ? 'failed' : st === 'archived' ? 'archived' : ''].filter(Boolean); };
function qItem(x, day) {   // day: say its day too ('r': a daily reminder of it, on today's list; it opens apart from its own row)
  if (x.mood) return qMoodRow(x);
  const st = qStateOf(x), rid = (day === 'r' ? 'r:' : '') + x.id, open = qOpened.has(rid), task = qTask(x), up = qChain(qGet(x.type)).slice(0, -1), started = st === 'running' || task || (x.dateOnly ? x.day <= qToday() : +new Date(x.start) <= Date.now());
  const e = expOf(x), note = qNote(x) || qGName1(x), b = (act, label, go) => `<button class="${go ? 'go' : 'go2'}" data-act="${act}" data-v="${x.id}">${label}</button>`;
  const side = qRateId === x.id ? `<span class="qitstar"><span class="qmstars" data-qrate="${x.id}">${stars(x.rating || 0)}</span><button class="link" data-act="quratex">Close</button></span>`
    : ['due', 'running'].includes(st) ? `${qBellHtml(x)}${started ? b(qPast(x) ? 'qcquick' : 'qcdone', 'DONE', 1) : ''}${b('qcedit', 'EDIT')}`
    : `<span class="qitdone">${x.rating ? stars(x.rating) : ''}${e ? `<em>${e > 0 ? '+' : ''}${e}</em>` : ''}</span>`;
  return `<div class="qit ${st}${task ? ' task' : ''}${qPast(x) ? ' over' : ''}${open ? ' open' : ''}" style="--c:${qColorOfLog(x)}" data-qrow="${rid}" ${['due', 'done'].includes(st) ? `draggable="true" data-qlog="${x.id}"` : ''}>
    <div class="qith"><button class="qitn" data-act="qutree" data-v="${rid}" aria-expanded="${open}" title="${esc((x.path || []).join(' / '))}">
        <span class="qitt"><b>${esc(x.title)}</b>${up.length ? `<i class="qitc">${up.map(t => `<u style="background:${qColor(t)}"></u>`).join('')}</i>` : ''}</span><small>${[...qItWhen(x, day), esc(note), x.bonus && st !== 'done' ? `+${x.bonus} EXP bonus` : ''].filter(Boolean).join(' · ')}</small></button>
      <span class="qitb">${side}</span></div>${open ? qItemBody(x) : ''}</div>`;
}
function qItemBody(l) {
  const st = qStateOf(l), t = qGet(l.type), gn = qGName1(l), k = (act, label, bad) => `<button class="link${bad ? ' bad' : ''}" data-act="${act}" data-v="${l.id}">${label}</button>`;
  const vals = qFields(t).filter(f => l.f && l.f[f.id] != null).map(f => `<p class="qsmall"><span class="mute">${esc(f.name)}</span> ${esc(qValText(f, l.f[f.id]))}</p>`).join('');
  return `<div class="qitm">${qItemTree(l)}${vals}${gn ? `<p class="mute qsmall">On Google Calendar: ${esc(gn)}</p>` : ''}${l.desc && key(l.desc.trim()) !== key(gn.trim()) ? `<p class="qsmall">${esc(l.desc.slice(0, 400))}</p>` : ''}
    <div class="qitl">${st === 'due' ? k('qcstart', 'Start now') : st === 'running' ? k('qcunstart', 'Not started') : k('qcedit', 'Edit')}${st === 'due' ? k('qctmrw', 'Tomorrow') : ''}${t ? `<button class="link" data-act="qstat" data-v="${t.id}">Stats</button>` : ''}
      ${st === 'due' || st === 'running' ? k('qcarch', 'Archive') + k('qcfail', 'Failed', 1) : ''}${st === 'failed' || st === 'archived' ? k('qcreopen', 'Make it due again') : ''}${k('qcdel', 'Delete')}</div></div>`;
}

/* --- repeating types that still need doing --- */
const qReps = () => { const t = qToday(); return qTypes().filter(q => q.repeat && !q.archived && qSame(q)[0] === q).map(q => {
  const from = q.repeat.per === 'd' ? t : qMon(t), u = qUnderAll(q), n = qLogs().filter(x => qHas(x, u) && qStateOf(x) === 'done' && x.day >= from && x.day <= t).length;
  return n < q.repeat.n ? {q, n} : null; }).filter(Boolean); };
const qRepRow = ({q, n}) => `<div class="qit rep" style="--c:${qColor(q)}"><div class="qith"><button class="qitn" data-act="qstat" data-v="${q.id}" data-ty="${q.id}"><span class="qitt"><b>${esc(q.name)}</b></span><small>${n} of ${q.repeat.n} ${q.repeat.per === 'd' ? 'today' : 'this week'}</small></button>
  <span class="qitb"><button class="go" data-act="qllog" data-v="${q.id}" data-k="rep">DONE</button></span></div></div>`;

/* --- the types TODAY, DONE TODAY and COMING UP can show (each its own): the one you picked (and what it's inside), then the ones inside it that have something there --- */
const qUpIn = (l, t) => { const u = qUnderAll(t); return l.filter(x => qHas(x, u)); };
const qUpPick = (l, w) => { const t = qGet(qUpType[w]), some = t ? qUpIn(l, t) : []; if (!some.length) qUpType[w] = null; return some.length ? {on: t, l: some} : {on: null, l}; };   // (nothing of that type left: everything again)
function qUpFiltHtml(next, on, w) {
  const chain = on ? qChain(on) : [], kids = qKids(on ? on.id : null).map(t => ({t, n: qUpIn(next, t).length})).filter(k => k.n).sort((a, b) => b.n - a.n);
  if (!on && (next.length < 2 || !kids.length)) return '';
  const chip = (t, n, c) => `<button type="button" class="chip${c}" style="${qChipStyle(t)}" data-act="quftype" data-k="${w}" data-v="${t.id}" data-ty="${t.id}" aria-pressed="${t === on}">${esc(t.name)}${n ? ` <small>${n}</small>` : ''}</button>`;
  return `<div class="qupf" role="group" aria-label="Show one type">${`<button type="button" class="chip qall${on ? '' : ' on'}" data-act="quftype" data-k="${w}" data-v="" aria-pressed="${!on}">All</button>`}${chain.map(t => chip(t, 0, ' on')).join('<i>/</i>')}${on && kids.length ? '<i>/</i>' : ''}${kids.map(k => chip(k.t, k.n, '')).join('')}</div>`;
}

/* --- the whole list --- */
const qByTime = (a, b) => (a.day || '').localeCompare(b.day || '') || qOrder(a, b);
function qListHtml() {
  const t = qToday(), l = qOpen(), rows = (x, day) => `<div class="qits">${x.map(y => qItem(y, day)).join('')}</div>`;
  const today = [...l.filter(x => qStateOf(x) === 'running'), ...l.filter(x => qStateOf(x) === 'due' && x.day === t).sort((a, b) => qTask(b) - qTask(a) || (qTask(a) && qTask(b) && a.day === b.day && qByType(a, b)) || qByTime(a, b))];
  const late = l.filter(x => qPast(x) && x.day < t).sort(qByTime).reverse(), soon = l.filter(x => qStateOf(x) === 'due' && x.day > t).sort((a, b) => a.day.localeCompare(b.day) || qTask(b) - qTask(a) || (qTask(a) && qTask(b) && a.day === b.day && qByType(a, b)) || qByTime(a, b));
  const {on, l: next} = qUpPick(soon, 'next'), daily = soon.filter(x => x.daily);
  const done = [...qLogs().filter(x => x.day === t && !['due', 'running'].includes(qStateOf(x)) && (qStateOf(x) !== 'archived' || x.id === qArchShow)), ...qMoodsOn(t)].sort(qByTime), rated = qGet(qRateId), reps = qReps(), n = Q_UPN + qUpMore;
  if (rated && !today.includes(rated) && rated.day === t) { today.push(rated); today.sort((a, b) => (qStateOf(b) === 'running') - (qStateOf(a) === 'running') || qTask(b) - qTask(a) || (qTask(a) && qTask(b) && a.day === b.day && qByType(a, b)) || qByTime(a, b)); }
  if (rated && rated.day < t) { late.push(rated); late.sort(qByTime).reverse(); }
  const tdAll = [...today, ...daily], td = qUpPick(tdAll, 'today'), inTd = x => td.l.includes(x) || x === rated, dnAll = done.filter(x => x !== rated), dn = qUpPick(dnAll, 'done');
  const days = new Map(); next.slice(0, n).forEach(x => days.set(x.day, [...(days.get(x.day) || []), x]));
  const sec = (id, name, num, def, body) => num ? `<section>${qFoldH(id, name, num, def)}${qUpShut(id, def) ? '' : body()}</section>` : '';
  const dayOn = [qDayShow, qView === 'day' ? qCur : null].find(k => k && k !== t);   // (another day: it's listed too. Never today, even one left open past midnight)
  const that = dayOn ? [...qLogs().filter(x => x.day === dayOn), ...qMoodsOn(dayOn)].sort(qOrder) : [];
  return `<div class="qlist">${that.length ? `<section class="qthat"><div class="quph"><h4 class="qh">${esc(qFmt(dayOn, {weekday: 'long', month: 'long', day: 'numeric'}))}</h4>${qDayShow === dayOn ? '<button class="link" data-act="qudayx">Close</button>' : ''}</div>${rows(that)}</section>` : ''}
    ${sec('today', 'TODAY', td.on ? `${td.l.length} of ${tdAll.length}` : tdAll.length, false, () => qUpFiltHtml(tdAll, td.on, 'today') + rows(today.filter(inTd)) + (daily.some(inTd) ? `<h5>Coming up, reminding you daily</h5>${rows(daily.filter(inTd), 'r')}` : ''))}${!today.length && !next.length && !late.length ? '<p class="mute qsmall">Nothing on your list.</p>' : ''}
    ${sec('done', 'DONE TODAY', dn.on ? `${dn.l.length} of ${dnAll.length}` : dnAll.length, true, () => qUpFiltHtml(dnAll, dn.on, 'done') + rows(dn.l))}
    ${sec('past', 'NOT MARKED DONE', late.length, true, () => rows(late, true))}
    ${sec('reps', 'REPEATING', reps.length, false, () => `<div class="qits">${reps.map(qRepRow).join('')}</div>`)}
    ${sec('next', 'COMING UP', next.length < soon.length ? `${next.length} of ${soon.length}` : soon.length, false, () => qUpFiltHtml(soon, on, 'next') + [...days].map(([k, x]) => `<h5>${qUpDay(k)}</h5>${rows(x)}`).join('') + (next.length > n || qUpMore ? `<p class="qupm">${next.length > n ? `<button class="link" data-act="qumore">Show ${Math.min(10, next.length - n)} more</button><small>${next.length - n} left</small>` : ''}${qUpMore ? '<button class="link" data-act="quless">Show fewer</button>' : ''}</p>` : ''))}
    ${qSortHtml()}</div>`;
}
function qUpClick(a, v, b) {
  if (a === 'qufold') { const open = !b.dataset.k; qUpSave({open: open ? [...new Set([...qUp.open, v])] : qUp.open.filter(x => x !== v), shut: open ? qUp.shut.filter(x => x !== v) : [...new Set([...qUp.shut, v])]}); }
  else if (a === 'qutree') qOpened.has(v) ? qOpened.delete(v) : qOpened.add(v);
  else if (a === 'quftype') { const x = qGet(v), w = b.dataset.k; qUpType[w] = !x ? null : v === qUpType[w] ? x.parent || null : v; if (w === 'next') qUpMore = 0; }   // (the one that's on: back up a level)
  else if (a === 'qudaily') { const l = qGet(v); if (l) qPut([{...l, daily: l.daily ? undefined : true}], l.daily ? `${l.title}: no more daily reminder` : `${l.title}: on your list every day until ${qUpDay(l.day).replace('Tomorrow', 'tomorrow')}`); return; }
  else if (a === 'quratex') qRateId = null;
  else if (a === 'qudayx') qDayShow = null;
  else if (a === 'qumore') qUpMore += 10;
  else if (a === 'quless') qUpMore = 0;
  renderExpro();
}
// after drawing: go to the row that was asked for
function qJump() {
  const id = qJumpTo, l = qGet(id); if (!id) return; qJumpTo = null; if (!l) return;
  const find = () => document.querySelector(`.qlist [data-qrow="${CSS.escape(id)}"]`);
  if (!find()) {
    if (qJumpOpen === id) { qJumpOpen = null; return; }
    qJumpOpen = qJumpTo = id; const st = qStateOf(l);
    if (l.day !== qToday() && st !== 'running') { qDayShow = l.day; return renderExpro(); }
    const part = ['due', 'running'].includes(st) || id === qRateId ? 'today' : 'done';
    qUpSave({open: [...new Set([...qUp.open, part])], shut: qUp.shut.filter(x => x !== part)});
    if (qGet(qUpType[part]) && !qUpIn([l], qGet(qUpType[part])).length) qUpType[part] = null;
    if (st === 'archived') qArchShow = id;
    return renderExpro();
  }
  qJumpOpen = null;
  if (!qOpened.has(id)) { qOpened.add(id); qJumpTo = id; return renderExpro(); }
  setTimeout(() => { const r = find(); if (!r) return; r.scrollIntoView({block: 'center', behavior: 'smooth'}); r.classList.add('hit'); setTimeout(() => r.classList.remove('hit'), 1600); });
}
// it went as planned: done at its own times, and only the stars are left to give
async function qQuickDone(l) {
  if (qTask(l) && l.day > qToday()) l = {...l, day: qToday(), start: qAt(qToday(), 720), end: null, dateOnly: true};   // done before its day: it was today
  let end = l.end || (l.dateOnly ? null : new Date(+new Date(l.start) + qLogLen(l) * 6e4).toISOString());
  if (qTask(l) && end && +new Date(end) > Date.now()) {   // done before the time you guessed: it ended now
    const start = new Date(Date.now() - (new Date(end) - new Date(l.start))); end = new Date().toISOString(); l = {...l, start: start.toISOString(), day: qDay(start)};
  }
  qRateId = l.id;
  if (!await qPut([{...l, state: 'done', task: undefined, end, minutes: l.dateOnly ? l.len : Math.max(1, Math.round((new Date(end) - new Date(l.start)) / 6e4)), num: l.num || nextNum(all.filter(isLog))}], `${l.title} is done`)) qRateId = null;
  renderExpro();
}
document.addEventListener('pointerdown', ev => {   // the stars on a row: press, or slide across them
  const box = ev.target.closest && ev.target.closest('[data-qrate]'); if (!box) return;
  ev.preventDefault(); let v = 0; const id = box.dataset.qrate;
  const set = e2 => { const r = box.firstElementChild.getBoundingClientRect(); v = Math.min(5, Math.max(.5, Math.ceil((e2.clientX - r.left) / r.width * 10) / 2)); box.innerHTML = stars(v); };
  set(ev); const up = () => { removeEventListener('pointermove', set); removeEventListener('pointerup', up); const l = qGet(id); qRateId = null; if (l) qPut([{...l, rating: v}], `${l.title}: ${v} / 5`); };
  addEventListener('pointermove', set); addEventListener('pointerup', up);
});
document.addEventListener('dragstart', ev => { if (ev.target.closest && ev.target.closest('[data-qrate]')) ev.preventDefault(); }, true);

/* --- the right-click menu (on a phone: press and hold) --- */
let qMenuFns = null;
function qMenuShow(x, y, items) {
  qMenuHide(); qMenuFns = items.map(i => i[1]);
  const m = document.createElement('div'); m.id = 'qMenu'; m.setAttribute('role', 'menu'); m.dataset.at = Date.now();
  m.innerHTML = items.map(([n], i) => `<button type="button" role="menuitem" data-qm1="${i}">${esc(n)}</button>`).join(''); document.body.appendChild(m);
  m.style.left = Math.max(8, Math.min(x, innerWidth - m.offsetWidth - 8)) + 'px'; m.style.top = Math.max(8, Math.min(y, innerHeight - m.offsetHeight - 8)) + 'px';
}
const qMenuHide = () => { const m = $('qMenu'); if (m) m.remove(); qMenuFns = null; };
function qMenuFor(el, x, y) {
  const t = qGet(el.dataset.ty); if (!t) return false;
  const inForm = el.closest('#modal'), items = [];
  if (inForm && el.dataset.on) items.push(...qTitleMenu(t));
  if (!inForm) items.push(['View stats', () => qStatOpen(t.id)], ['New quest', () => openModal('e', null, {type: t.id})]);
  items.push(['Settings', () => qTypeOpen(t.id, inForm ? () => qFormDraw() : undefined)]);
  if (!inForm) items.push(['+ Type inside', () => qTypeOpen(null, () => renderExpro(), {parent: t.id})]);
  qMenuShow(x, y, items); return true;
}
document.addEventListener('contextmenu', ev => {
  const el = ev.target.closest && ev.target.closest('[data-ty]'); if (!el || el.closest('#qSheet') || (page !== 'expro' && !el.closest('#modal'))) return;
  ev.preventDefault(); if (!$('qMenu') || Date.now() - $('qMenu').dataset.at > 700) qMenuFor(el, ev.clientX, ev.clientY);
});
let qHold = 0, qHeld = false;
document.addEventListener('pointerdown', ev => {
  qHeld = false; if ($('qMenu') && !ev.target.closest('#qMenu')) qMenuHide();
  const el = ev.pointerType === 'touch' && ev.target.closest && ev.target.closest('[data-ty]'); if (!el || el.closest('#qSheet')) return;
  const x = ev.clientX, y = ev.clientY; clearTimeout(qHold); qHold = setTimeout(() => { if (qMenuFor(el, x, y)) qHeld = true; }, 480);
  const off = e2 => { if (e2.type === 'pointermove' && Math.hypot(e2.clientX - x, e2.clientY - y) < 10) return; clearTimeout(qHold); ['pointermove', 'pointerup', 'pointercancel'].forEach(k => removeEventListener(k, off)); };
  ['pointermove', 'pointerup', 'pointercancel'].forEach(k => addEventListener(k, off));
}, true);
document.addEventListener('click', ev => {
  if (qHeld) { qHeld = false; ev.preventDefault(); ev.stopPropagation(); return; }   // (the finger lifting after a hold isn't a tap)
  const b = ev.target.closest && ev.target.closest('[data-qm1]'); if (!b) return;
  ev.preventDefault(); ev.stopPropagation(); const f = qMenuFns && qMenuFns[+b.dataset.qm1]; qMenuHide(); if (f) f();
}, true);
document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && $('qMenu')) { ev.stopPropagation(); qMenuHide(); } }, true);
addEventListener('scroll', () => qMenuHide(), true);
