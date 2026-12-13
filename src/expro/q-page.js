/* ===== EXPRO, part 5: THE PAGE (loads last). Library on the left, what's open and the calendar in the middle, numbers on the right.
   - LIBRARY: your types, level by level. Drag one onto the calendar, or tap it to log it, start it, plan it or see its history.
     The gear opens its settings. Searching finds types, and your quests by their types, notes or anything in their fields.
   - HISTORY: every time you did a type, or anything under it, newest first. A type in several places shows them all together,
     with how it splits between them; tap a place to see just that one.
   - OPEN: everything due or running, every day until it's done; things with no due date sit at the end until you say so.
     Repeating types show here too while they still need doing.
   - TO SORT: what's still to come on Google Calendar and has no type yet.
   - SETUP: the library, big, for making your types: type a name, Enter. It opens by itself until you've logged something. --- */

const exproTheme = () => { const h = new Date().getHours(); return h >= 5 && h < 17 ? 'xplight' : 'exp'; };   // app.js: light from 5am to 5pm
let qSetup = false, qSetupSeen = false, qNewIn = '', qLibOpen = new Set(), qLibQ = '', qLibPick = null, qThemeT = 0, qWTop = null, qHist = null, qHistQ = '', qHistAt = null;

/* --- the library --- */
const qTextOf = l => key([l.title, ...(l.path || []), l.desc || '', ...Object.values(l.tags || {}).flat(), ...qFields(qGet(l.type)).filter(f => l.f && l.f[f.id] != null).map(f => qValText(f, l.f[f.id])),
  ...qGName1(l), ...(l.parts || []).flatMap(p => [p.label, ...(p.path || []), p.vals || '', p.note || '', ...Object.values(p.tags || {}).flat()])].join(' '));
function qLibHtml(big) {
  const s = key(qLibQ.trim());
  if (s && !big) {   // searching: types by name, then quests by anything in them
    const th = qTypes().filter(t => key(t.name).includes(s)).sort((a, b) => qPath(a).localeCompare(qPath(b))).slice(0, 12), hits = qLogs().filter(l => qTextOf(l).includes(s)).sort((a, b) => (b.start || '').localeCompare(a.start || ''));
    return `${th.map(t => qTypeRow(t, 0, false, true)).join('')}${hits.length ? `<p class="qh qhitsh">QUESTS (${hits.length})</p>${hits.slice(0, 30).map(qHitHtml).join('')}` : th.length ? '' : '<p class="mute qsmall">Nothing by that name.</p>'}`;
  }
  const arch = qTypes().filter(t => t.archived);
  return qKids(null).filter(t => !t.archived).map(t => qTypeRow(t, 0, big)).join('')
    + (arch.length ? `<p class="mute qsmall qarch">Archived: ${arch.map(t => `<button class="link" data-act="qltype" data-v="${t.id}">${esc(t.name)}</button>`).join(', ')}</p>` : '');
}
const qHitHtml = l => `<button class="qhit" style="--c:${qColorOfLog(l)}" data-act="${qNoDue(l) ? 'qcedit' : 'qcgoto'}" data-v="${l.id}"><b>${esc(l.title)}</b><small>${qNote(l) ? esc(qNote(l)) + ' · ' : ''}${qNoDue(l) ? 'no due date' : qFmt(l.day, {month: 'short', day: 'numeric', year: 'numeric'})}</small></button>`;
function qTypeRow(t, d, big, flat) {
  const kids = flat ? [] : qKids(t.id).filter(x => !x.archived), open = !flat && (big || qLibOpen.has(t.id)), L = qLogsOf(t.id).filter(l => qStateOf(l) === 'done'), last = L.reduce((m, l) => l.day > m ? l.day : m, ''), on = qLibPick === t.id && !big;
  return `<div class="qlt" style="--d:${d}"><div class="qltr${on ? ' on' : ''}" draggable="true" data-qtype="${t.id}">${kids.length && !big ? `<button class="qcar" data-act="qltog" data-v="${t.id}" aria-label="${open ? 'Close' : 'Open'}">${open ? '-' : '+'}</button>` : '<span class="qcar"></span>'}
      <button class="qltn" data-act="${big ? 'qltype' : 'qlpick'}" data-v="${t.id}" title="${esc(qPath(t))}${qShared(t) ? esc(' (also in ' + qWheres(qSame(t).filter(x => x.id !== t.id)) + ')') : ''}"><span class="qsw" style="background:${qColor(t)}"></span><b${qShared(t) ? ' class="qsh"' : ''}>${esc(flat ? qPath(t) : t.name)}</b><small>${L.length ? `${L.length}${last ? ', ' + qFmt(last, {month: 'short', day: 'numeric'}) : ''}` : ''}</small></button>
      <button class="ib qgear" data-act="qltype" data-v="${t.id}" title="${esc(t.name)}: settings" aria-label="Settings">${Q_GEAR}</button></div>
    ${on ? `<div class="qlact"><button class="go2" data-act="qllog" data-v="${t.id}">LOG IT</button><button class="go2" data-act="qlstart" data-v="${t.id}">START NOW</button><button class="go2" data-act="qlplan" data-v="${t.id}">PLAN IT</button><button class="go2" data-act="qlhist" data-v="${t.id}">HISTORY</button><button class="link" data-act="qlnewt" data-v="${t.id}">+ Type inside</button>${qShared(t) ? `<small class="mute">Also in ${esc(qWheres(qSame(t).filter(x => x.id !== t.id)))}</small>` : ''}</div>` : ''}
    ${open ? `<div class="qlin">${kids.map(x => qTypeRow(x, d + 1, big)).join('')}${big ? `<div class="qladd qladdin">${qNewIn === t.id ? `<input class="qinew" data-qin="${t.id}" placeholder="Inside ${esc(t.name)}, then Enter" maxlength="40" autocomplete="off" list="qNamesL">` : `<button class="link" data-act="qlin" data-v="${t.id}">+ Inside ${esc(t.name)}</button>`}</div>` : ''}</div>` : ''}</div>`;
}

/* --- history: a type (and everything under it) across the dates --- */
function qHistHtml() {
  const t = qGet(qHist); if (!t) return '';
  const places = qSame(t), at = places.find(p => p.id === qHistAt), u = at ? qUnder(at.id) : qUnderAll(t);
  const done = x => !['due', 'archived'].includes(qStateOf(x)), of = us => qLogs().filter(l => done(l) && qHas(l, us)).map(l => qSlice(l, us));
  const k = key(qHistQ.trim()), L = of(u).filter(l => !k || qTextOf(l).includes(k)).sort((a, b) => (b.start || '').localeCompare(a.start || ''));
  const sum = l => { const d = l.filter(x => qStateOf(x) === 'done'), min = d.reduce((n, x) => n + qSliceMin(x), 0); return {min, s: agg(l)}; }, {s, min} = sum(L);
  // how it splits between the places it's in
  const split = places.length > 1 ? (r => { const top = Math.max(1, ...r.map(x => x.min)); return `<div class="qsplits">${r.map(x => `<button class="qspl${at === x.p ? ' on' : ''}" data-act="qlhistat" data-v="${x.p.id}" style="--c:${qColor(qGet(x.p.parent) || x.p)}"><b>${esc(qWhere(x.p))}</b><i><u style="width:${x.min / top * 100}%"></u></i><small>${qHistSum(x.l, x.s, x.min)}</small></button>`).join('')}</div>`; })(places.map(p => { const l = of(qUnder(p.id)); return {p, l, ...sum(l)}; }).sort((a, b) => b.min - a.min)) : '';
  const home = l => { const c = qChain(qGet(l.type)), i = c.findIndex(x => places.includes(x)); return i < 0 ? [] : places.length > 1 && !at ? [qWhere(c[i]), ...c.slice(i + 1).map(x => x.name)] : c.slice(i + 1).map(x => x.name); };
  // a quest of this type: its own answers; one that has this type inside it: just those parts
  const row = l => { const own = u.has(l.type), parts = (l.parts || []).filter(p => own || u.has(p.type)), vals = own ? qFields(qGet(l.type)).filter(f => l.f && l.f[f.id] != null).map(f => qValText(f, l.f[f.id])).join(', ') : '';
    return `<button class="qhr ${qStateOf(l)}" style="--c:${qColorOfLog(l)}" data-act="qcgoto" data-v="${l.id}"><span>${qFmt(l.day, {month: 'short', day: 'numeric'})}${l.day.slice(0, 4) !== qToday().slice(0, 4) ? ', ' + l.day.slice(0, 4) : ''}</span>
      <span><b>${esc(l.title)}</b>${own && home(l).length ? `<small>${esc(home(l).join(' / '))}</small>` : !own && places.length > 1 && !at ? `<small>${esc((l.path || []).join(' / '))}</small>` : ''}${vals ? `<small>${esc(vals)}</small>` : ''}${parts.map(p => `<small><i>${esc(p.label)}</i> ${esc([p.min ? dur(p.min) : '', p.vals, p.note].filter(Boolean).join(' · '))}</small>`).join('')}${own && l.desc ? `<small>${esc(l.desc.slice(0, 160))}</small>` : ''}</span>
      <span>${own ? (l.dateOnly && !l.minutes ? '' : dur(minsOf(l))) : l.slice ? dur(l.slice) : ''}${l.rating ? `<br>${l.rating} / 5` : ''}</span></button>`; };
  return `<div class="qhist" style="--c:${qColor(t)}"><div class="qboxh"><h4>${esc(places.length > 1 ? t.name + (at ? ', in ' + qWhere(at) : ', everywhere') : qPath(t))}</h4><button class="link" data-act="qlhistx">Close</button></div>${split}
    <p class="mute qsmall" id="qHistN">${qHistSum(L, s, min)}</p><input id="qHistQ" placeholder="Search in ${esc(t.name)}" value="${esc(qHistQ)}" autocomplete="off">
    <div class="qhl" id="qHistL">${L.map(row).join('') || '<p class="mute qsmall">Nothing yet.</p>'}</div></div>`;
}
const qHistSum = (L, s, min) => `${L.length} time${L.length === 1 ? '' : 's'}${min ? ', ' + dur(min) : ''}, ${s.exp} EXP${s.qol ? `, ${s.qol.toFixed(2)} quality of life` : ''}`;

/* --- open: due, running, repeating ones not done yet, and things with no due date --- */
function qOpenHtml() {
  const t = qToday(), l = qOpen(), reps = qTypes().filter(q => q.repeat && !q.archived && qSame(q)[0] === q).map(q => {
    const from = q.repeat.per === 'd' ? t : qMon(t), u = qUnderAll(q), n = qLogs().filter(x => qHas(x, u) && qStateOf(x) === 'done' && x.day >= from && x.day <= t).length;
    return n < q.repeat.n ? {q, n} : null; }).filter(Boolean);
  if (!l.length && !reps.length) return '';
  const when = x => qStateOf(x) === 'running' ? 'running since ' + qClock(qLogMin(x)) : qNoDue(x) ? 'since ' + qFmt(x.day, {month: 'short', day: 'numeric'}) : x.day < t ? 'overdue, ' + qFmt(x.day, {month: 'short', day: 'numeric'}) : x.day === t ? 'today' + (x.dateOnly ? '' : ', ' + qClock(qLogMin(x))) : 'due ' + qFmt(x.day, {weekday: 'short', month: 'short', day: 'numeric'});
  const work = x => { const m = qLogs().filter(y => y.of === x.id && qStateOf(y) === 'done').reduce((s, y) => s + (y.minutes || 0), 0); return m ? dur(m) + ' so far' : ''; };
  // clicking a row opens it in the form; its box marks it done; + shows what's inside
  const row = x => { const n = (x.parts || []).length, adds = qStateOf(x) === 'running' && qKids(x.type).length, open = qOpenKids.has(x.id) || (adds && !qOpenShut.has(x.id));
    return `<div class="qop ${qStateOf(x)}${x.day < t && qStateOf(x) === 'due' && !qNoDue(x) ? ' over' : ''}${qNoDue(x) ? ' nd' : ''}" style="--c:${qColorOfLog(x)}" draggable="true" data-qlog="${x.id}">
      <button class="qtickb" data-act="qcdone" data-v="${x.id}" title="Done" aria-label="Mark ${esc(x.title)} done"></button>
      <button class="qopn" data-act="qcedit" data-v="${x.id}"><b>${esc(x.title)}</b><small>${[esc(qNote(x) || qGName1(x)), when(x), (x.path || []).length > 1 ? esc(x.path.slice(0, -1).join(' / ')) : '', n ? `${qPartsDone(x)} of ${n} done` : '', work(x), x.bonus ? `+${x.bonus} EXP bonus` : ''].filter(Boolean).join(' · ')}</small></button>
      ${n || adds ? `<button class="qcar" data-act="qotog" data-v="${x.id}" data-k="${open ? 1 : ''}" aria-label="${open ? 'Hide' : 'Show'} what's inside">${open ? '-' : '+'}</button>` : ''}</div>
      ${open ? `<div class="qopkids">${qPartsHtml(x)}${qAddHtml(x)}</div>` : ''}`; };
  const due = l.filter(x => !qNoDue(x)), nd = l.filter(qNoDue);
  return `<div class="qopen">${due.length || reps.length ? `<h4 class="qh">OPEN</h4><div class="qopl">${due.map(row).join('')}
    ${reps.map(({q, n}) => `<div class="qop rep" style="--c:${qColor(q)}"><button class="qtickb" data-act="qllog" data-v="${q.id}" title="Log it" aria-label="Log ${esc(q.name)}"></button><button class="qopn" data-act="qllog" data-v="${q.id}"><b>${esc(q.name)}</b><small>${n} of ${q.repeat.n} ${q.repeat.per === 'd' ? 'today' : 'this week'}</small></button></div>`).join('')}</div>` : ''}
    ${nd.length ? `<h4 class="qh qndh">NO DUE DATE</h4><div class="qopl">${nd.map(row).join('')}</div>` : ''}</div>`;
}
const qOpenKids = new Set(), qOpenShut = new Set();

/* --- numbers --- */
function qNumsHtml() {
  const t = qToday(), L = qLogs(), rows = [['Today', t, t], ['This week', qMon(t), t], ['This month', t.slice(0, 8) + '01', t], ['All time', '0000', '9999']];
  return `<div class="qnums">${rows.map(([n, a, b]) => { const s = agg(L.filter(l => l.day >= a && l.day <= b));
    return `<div><small>${n.toUpperCase()}</small><b>${s.exp > 0 ? '+' : ''}${s.exp.toLocaleString()}</b><span>EXP</span><b>${s.qol ? s.qol.toFixed(2) : '-'}</b><span>QUALITY OF LIFE</span></div>`; }).join('')}</div>`;
}

/* --- the page --- */
function renderExpro() {
  const el = $('pgExpro'); if (!el) return;
  if (!owner) { el.innerHTML = loaded ? '<p class="mute">Log in to use EXPRO.</p>' : ''; return; }
  if (!loaded) return;
  if (qOldThings()) { el.innerHTML = `<p class="mute">${qConvertErr ? 'Clearing the old quests failed: ' + esc(qConvertErr) + '. Reload to try again.' : 'Clearing the old quests...'}</p>`; return; }
  clearInterval(qThemeT); qThemeT = setInterval(() => { if (page === 'expro' && document.documentElement.dataset.page !== exproTheme()) render(); }, 60e3);
  const ws = $('qWScroll'); if (ws) qWTop = ws.scrollTop;
  qStreakMemo = null; qGOnRender();
  const first = !qTypes().length; if (first || (!qSetupSeen && !qLogs().length)) qSetup = true;   // nothing here yet: start with the types (until you press Done)
  qSetupSeen = true;
  const setup = qSetup;
  const top = `<div class="qtop"><button class="go qlogbtn" data-act="qlnew">+ QUEST</button><button class="go2 qmoodbtn" data-act="qmood"${qMoodBtnStyle()}>LOG MOOD</button><button class="go2" data-act="qpsetup">${setup ? 'DONE SETTING UP' : 'SET UP'}</button></div>`;
  const sheets = `${qMoodF ? qMoodHtml() : ''}${qGPick ? qGPickHtml() : ''}`;
  if (setup) {
    const egs = ['Health', 'Exercise', 'Lift', 'Bench'];
    el.innerHTML = `<div class="qpage qsetup${first ? ' qfirst' : ''}">${first ? '' : top}<h2>${first ? 'Start with your types' : 'Your types'}</h2>
      <p class="mute">Type 1 is the broadest, and each one opens into narrower ones, as deep as you like. Something that belongs in two places can be in both: use the same name.</p>
      ${first ? `<p class="qeg">${egs.map((n, i) => `<span class="chip" style="--k:${i}">${n}</span>`).join('')}</p>` : ''}
      <input class="qinew qinew1" data-qin="" placeholder="${first ? 'Your first Type 1' : 'Another Type 1'}, then Enter" maxlength="40" autocomplete="off" list="qNamesL">
      <datalist id="qNamesL">${[...new Set(qTypes().filter(x => !x.archived).map(x => x.name))].sort().map(x => `<option value="${esc(x)}">`).join('')}</datalist>
      ${first ? '' : `<div class="qlibbig">${qLibHtml(true)}</div><div class="xlbtns"><button class="go" data-act="qpsetup">DONE</button><button class="go2" data-act="qvnew">+ NEW VIDEO GAME</button></div>`}</div>${sheets}`;
    return;
  }
  el.innerHTML = `<div class="qpage">${top}<div class="qcols">
    <aside class="qlib"><h4 class="qh">LIBRARY</h4><input id="qLibQ" placeholder="Find a type or quest" value="${esc(qLibQ)}" autocomplete="off"><div class="qtree">${qLibHtml()}</div>
      <div class="qladd"><button class="link" data-act="qlnewt" data-v="">+ Type 1</button></div></aside>
    <div class="qmid">${qHistHtml()}${qSortHtml()}${qOpenHtml()}${qCalHtml()}${qGLineHtml()}</div>
    <aside class="qright">${qNumsHtml()}${qMoodBoxHtml()}${qStreaksHtml()}${qGamesHtml()}</aside></div></div>${sheets}`;
  if (qZoomTo) { const id = qZoomTo; qZoomTo = null; setTimeout(() => { const r = document.querySelector(`.qday [data-qrow="${CSS.escape(id)}"]`); if (r) r.scrollIntoView({block: 'center', behavior: 'smooth'}); }); }
  const s = $('qWScroll'); if (s) { if (qWTop != null && qScrolled) s.scrollTop = qWTop; else qCalAfter(); s.addEventListener('scroll', () => { qWTop = s.scrollTop; }); }
}

/* --- clicks --- */
document.addEventListener('click', ev => {
  if (page !== 'expro' || ev.target.closest('#qSheet') || !$('modal').hidden) return;
  const b = ev.target.closest('[data-act^="q"]'); if (!b) return;
  const a = b.dataset.act, v = b.dataset.v;
  if (a.startsWith('qc')) {
    if (a === 'qcgoto') { const l = qGet(v); qCur = l.day; qView = 'list'; qOpened.add(v); qZoomTo = v; qScrolled = false; renderExpro(); return; }
    return qCalClick(a, v, b);
  }
  if (a === 'qotog') { if (b.dataset.k) { qOpenKids.delete(v); qOpenShut.add(v); } else { qOpenKids.add(v); qOpenShut.delete(v); } return renderExpro(); }
  if (a === 'qlnew') return openModal('e');
  if (a === 'qlsort') { qSortAll = !qSortAll; return renderExpro(); }
  if (a === 'qlin') { qNewIn = v; renderExpro(); return qInFocus(); }
  if (a === 'qpsetup') { qSetup = !qSetup; return renderExpro(); }
  if (a === 'qltog') { qLibOpen.has(v) ? qLibOpen.delete(v) : qLibOpen.add(v); return renderExpro(); }
  if (a === 'qltype') return qTypeOpen(v);
  if (a === 'qlnewt') return qTypeOpen(null, t => { if (t.parent) qLibOpen.add(t.parent); renderExpro(); }, {parent: v || ''});
  if (a === 'qlpick') { qLibPick = qLibPick === v ? null : v; return renderExpro(); }
  if (a === 'qlhist') { qHist = v; qHistQ = ''; qHistAt = null; renderExpro(); const h = document.querySelector('.qhist'); if (h) h.scrollIntoView({block: 'nearest', behavior: 'smooth'}); return; }
  if (a === 'qlhistat') { qHistAt = qHistAt === v ? null : v; return renderExpro(); }
  if (a === 'qlhistx') { qHist = null; return renderExpro(); }
  if (a === 'qllog') return openModal('e', null, b.closest('.qop.rep') && qShared(qGet(v)) ? {find: qGet(v).name, done: true} : {type: v, done: true});   // (a repeating one in several places: you pick which)
  if (a === 'qlstart') return openModal('e', null, {type: v, mode: 'now'});
  if (a === 'qlplan') return openModal('e', null, {type: v, day: qShift(qToday(), 1), mode: 'due'});
});
// setting up: type a name, Enter, and the box stays for the next one
const qInFocus = () => { const i = document.querySelector(`[data-qin="${qNewIn}"]`); if (i) i.focus(); };
document.addEventListener('keydown', async ev => {
  const i = ev.target, w = i.dataset && i.dataset.qin; if (w == null) return;
  if (ev.key === 'Escape') { qNewIn = ''; return renderExpro(); }
  if (ev.key !== 'Enter' || !i.value.trim() || i.disabled) return;
  ev.preventDefault(); i.disabled = true; qNewIn = w;
  if (!await qTypeMake(i.value, w || null)) { i.disabled = false; return; }
  renderExpro(); qInFocus();
});
document.addEventListener('input', ev => {   // searching a history: only its list is redrawn, so you keep typing
  if (ev.target.id !== 'qHistQ') return; qHistQ = ev.target.value;
  const d = document.createElement('div'); d.innerHTML = qHistHtml(); $('qHistL').innerHTML = d.querySelector('#qHistL').innerHTML; $('qHistN').textContent = d.querySelector('#qHistN').textContent;
});
document.addEventListener('input', ev => {
  if (ev.target.id !== 'qLibQ') return;
  qLibQ = ev.target.value; const box = document.querySelector('.qlib .qtree'); if (box) box.innerHTML = qLibHtml();
});
addEventListener('resize', () => { if (page === 'expro' && qView === 'week' && document.querySelector('.qweek') && +getComputedStyle(document.querySelector('.qweek')).getPropertyValue('--n') !== qAcross()) renderExpro(); });
