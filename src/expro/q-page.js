/* ===== EXPRO, part 5: THE PAGE (loads last). Library on the left, what's coming up and the calendar in the middle, numbers on the right.
   - LIBRARY: your types, level by level. Drag one onto the calendar, or tap it to log it, start it, plan it or see its history.
     The gear opens its settings. Searching finds types, and your quests by their types, notes or anything in their fields.
   - HISTORY: every time you did a type, or anything under it, newest first. A type in several places shows them all together,
     with how it splits between them; tap a place to see just that one.
   - UPCOMING, two ways. BY TIME: what's running, then the next few things, day by day (the calendar is for looking further).
     What's past and never marked done, what repeats and what has no due date each fold away under their own heading.
     BY TYPE: the same things inside their types, level by level, opened and closed as you like.
   - TO SORT: what's still to come on Google Calendar and has no type yet.
   - SETUP: the library, big, for making your types: type a name, Enter. It opens by itself until you've logged something. --- */

const exproTheme = () => { const h = new Date().getHours(); return h >= 5 && h < 17 ? 'xplight' : 'exp'; };   // app.js: light from 5am to 5pm
// SETUP: which nests you closed or opened (on this device). Types 3 levels down and deeper start closed when they hold anything.
const qSetShut = new Set(JSON.parse(localStorage.getItem('qSetShut') || '[]')), qSetOpen = new Set(JSON.parse(localStorage.getItem('qSetOpen') || '[]'));
const qSetIsOpen = (t, d) => qSetShut.has(t.id) ? false : qSetOpen.has(t.id) ? true : d < 2;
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
  const kids = flat ? [] : qKids(t.id).filter(x => !x.archived), open = !flat && (big ? !kids.length || qSetIsOpen(t, d) : qLibOpen.has(t.id)), L = qLogsOf(t.id).filter(l => qStateOf(l) === 'done'), last = L.reduce((m, l) => l.day > m ? l.day : m, ''), on = qLibPick === t.id && !big;
  return `<div class="qlt" style="--d:${d}"><div class="qltr${on ? ' on' : ''}" draggable="true" data-qtype="${t.id}">${kids.length ? `<button class="qcar" data-act="${big ? 'qstog' : 'qltog'}" data-v="${t.id}" data-d="${d}" aria-label="${open ? 'Close' : 'Open'}">${open ? '-' : '+'}</button>` : '<span class="qcar"></span>'}
      <button class="qltn" data-act="${big ? 'qltype' : 'qlpick'}" data-v="${t.id}" title="${esc(qPath(t))}${qShared(t) ? esc(' (also in ' + qWheres(qSame(t).filter(x => x.id !== t.id)) + ')') : ''}"><span class="qsw" style="background:${qColor(t)}"></span><b${qShared(t) ? ' class="qsh"' : ''}>${esc(flat ? qPath(t) : t.name)}</b><small>${big && kids.length && !open ? `${qUnder(t.id).size - 1} inside${L.length ? ' · ' : ''}` : ''}${L.length ? `${L.length}${last ? ', ' + qFmt(last, {month: 'short', day: 'numeric'}) : ''}` : ''}</small></button>
      <button class="ib qgear" data-act="qltype" data-v="${t.id}" title="${esc(t.name)}: settings" aria-label="Settings">${Q_GEAR}</button></div>
    ${on ? `<div class="qlact"><button class="go2" data-act="qllog" data-v="${t.id}">LOG IT</button><button class="go2" data-act="qlstart" data-v="${t.id}">START NOW</button><button class="go2" data-act="qlplan" data-v="${t.id}">PLAN IT</button><button class="go2" data-act="qlhist" data-v="${t.id}">HISTORY</button><button class="link" data-act="qlnewt" data-v="${t.id}">+ Type inside</button>${qShared(t) ? `<small class="mute">Also in ${esc(qWheres(qSame(t).filter(x => x.id !== t.id)))}</small>` : ''}</div>` : ''}
    ${open ? `<div class="qlin">${kids.map(x => qTypeRow(x, d + 1, big)).join('')}${big ? `<div class="qladd qladdin">${qNewIn === t.id ? `<span class="qenrow"><input enterkeyhint="done" class="qinew" data-qin="${t.id}" placeholder="Inside ${esc(t.name)}, then Enter" maxlength="40" autocomplete="off" list="qNamesL">${Q_ENTER}</span>` : `<button class="link" data-act="qlin" data-v="${t.id}">+ Inside ${esc(t.name)}</button>`}</div>` : ''}</div>` : ''}</div>`;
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

/* --- upcoming: by time (the next few) or by type (a tree). How you left it is remembered on this device. --- */
const Q_UPN = 7;   // how many at first, and how many more each time
let qUp = {by: 'time', sort: 'soon', open: [], shut: []}, qUpMore = {};
try { qUp = {...qUp, ...JSON.parse(localStorage.getItem('qUp') || '{}')}; } catch (e) {}
const qUpSave = patch => { qUp = {...qUp, ...patch}; try { localStorage.setItem('qUp', JSON.stringify(qUp)); } catch (e) {} };
const qUpShut = (id, def) => qUp.shut.includes(id) || (!!def && !qUp.open.includes(id));   // def: folded until you open it
// a heading you can fold
const qFoldH = (id, name, n, def) => { const c = qUpShut(id, def); return `<h4 class="qh qfold"><button data-act="qufold" data-v="${id}" data-k="${c ? '' : 1}" aria-expanded="${!c}"><span>${c ? '+' : '-'}</span>${name}${n ? ` <small>${n}</small>` : ''}</button></h4>`; };
// the first few of a list, then a button for more
const qUpCut = (id, l, draw) => { const n = Q_UPN + (qUpMore[id] || 0), more = l.length - n;
  return `${draw(l.slice(0, n))}${more > 0 || n > Q_UPN ? `<p class="qupm">${more > 0 ? `<button class="link" data-act="qumore" data-v="${id}">Show ${Math.min(10, more)} more</button><small>${more} left</small>` : ''}${n > Q_UPN ? `<button class="link" data-act="quless" data-v="${id}">Show fewer</button>` : ''}</p>` : ''}`; };
const qPast = x => qStateOf(x) === 'due' && !qNoDue(x) && (x.day < qToday() || (!x.dateOnly && +new Date(x.start) + qLogLen(x) * 6e4 < Date.now()));
const qUpDay = k => { const n = qGap(qToday(), k); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : qFmt(k, {weekday: 'short', month: 'short', day: 'numeric'}); };
const qUpWhen = x => qStateOf(x) === 'running' ? 'Running since ' + qClock(qLogMin(x)) : qNoDue(x) ? 'No due date' : qUpDay(x.day) + (x.dateOnly ? '' : ', ' + qClock(qLogMin(x)));
const qUpRank = x => qStateOf(x) === 'running' ? 0 : qNoDue(x) ? 2 : 1;
const qUpOrder = (a, b) => qUpRank(a) - qUpRank(b) || (a.day || '').localeCompare(b.day || '') || qOrder(a, b);
// repeating types that still need doing
const qReps = () => { const t = qToday(); return qTypes().filter(q => q.repeat && !q.archived && qSame(q)[0] === q).map(q => {
  const from = q.repeat.per === 'd' ? t : qMon(t), u = qUnderAll(q), n = qLogs().filter(x => qHas(x, u) && qStateOf(x) === 'done' && x.day >= from && x.day <= t).length;
  return n < q.repeat.n ? {q, n} : null; }).filter(Boolean); };
const qRepRow = ({q, n}) => `<div class="qop rep" style="--c:${qColor(q)}"><button class="qtickb" data-act="qllog" data-v="${q.id}" title="Log it" aria-label="Log ${esc(q.name)}"></button><button class="qopn" data-act="qllog" data-v="${q.id}"><b>${esc(q.name)}</b><small>${n} of ${q.repeat.n} ${q.repeat.per === 'd' ? 'today' : 'this week'}</small></button></div>`;
// clicking a row opens it in the form; its circle marks it done; + shows what's inside. Under its type ("in"), the date leads: the type is right above it
function qUpRow(x, how) {
  const n = (x.parts || []).length, adds = qStateOf(x) === 'running' && qKids(x.type).length, open = qOpenKids.has(x.id) || (adds && !qOpenShut.has(x.id));
  const m = qLogs().filter(y => y.of === x.id && qStateOf(y) === 'done').reduce((s, y) => s + (y.minutes || 0), 0);
  const when = how === 'day' ? (x.dateOnly ? '' : qClock(qLogMin(x))) : how === 'nd' ? 'since ' + qFmt(x.day, {month: 'short', day: 'numeric'}) : qUpWhen(x);
  const own = x.nm || (x.parts || []).map(p => p.label).filter(Boolean).join(', ');   // its name, or else what's inside it
  const more = [how === 'in' || !own || x.nm ? '' : esc(own), esc(qNote(x) || qGName1(x)), how !== 'in' && (x.path || []).length > (x.nm ? 0 : 1) ? esc(x.path.slice(0, x.nm ? undefined : -1).join(' / ')) : '', how === 'in' && qPast(x) ? 'not marked done' : '', n ? `${qPartsDone(x)} of ${n} done` : '', m ? dur(m) + ' so far' : '', x.bonus ? `+${x.bonus} EXP bonus` : ''];
  return `<div class="qop ${qStateOf(x)}${qPast(x) ? ' over' : ''}${qNoDue(x) ? ' nd' : ''}" style="--c:${qColorOfLog(x)}" draggable="true" data-qlog="${x.id}">
      <button class="qtickb" data-act="qcdone" data-v="${x.id}" title="Done" aria-label="Mark ${esc(x.title)} done"></button>
      <button class="qopn" data-act="qcedit" data-v="${x.id}"><b>${how === 'in' ? esc(own) || when : esc(x.title)}</b><small>${[how === 'in' && !own ? '' : when, ...more].filter(Boolean).join(' · ')}</small></button>
      ${n || adds ? `<button class="qcar" data-act="qotog" data-v="${x.id}" data-k="${open ? 1 : ''}" aria-label="${open ? 'Hide' : 'Show'} what's inside">${open ? '-' : '+'}</button>` : ''}</div>
      ${open ? `<div class="qopkids">${qPartsHtml(x)}${qAddHtml(x)}</div>` : ''}`;
}
function qUpTime(l, reps) {
  const rows = (x, how) => `<div class="qopl">${x.map(y => qUpRow(y, how)).join('')}</div>`, run = l.filter(x => qStateOf(x) === 'running'), past = l.filter(qPast).reverse(), nd = l.filter(qNoDue), next = l.filter(x => qStateOf(x) === 'due' && !qNoDue(x) && !qPast(x));
  const byDay = x => { const d = new Map(); x.forEach(y => d.set(y.day, [...(d.get(y.day) || []), y])); return [...d].map(([k, y]) => `<h5>${qUpDay(k)}</h5>${rows(y, 'day')}`).join(''); };
  const sec = (id, name, n, def, body) => n ? `<div class="qupsec">${qFoldH(id, name, n, def)}${qUpShut(id, def) ? '' : body()}</div>` : '';
  return `${run.length ? `<h5>Now</h5>${rows(run)}` : ''}${next.length ? qUpCut('next', next, byDay) : run.length ? '' : '<p class="mute qsmall">Nothing coming up.</p>'}
    ${sec('past', 'NOT MARKED DONE', past.length, true, () => qUpCut('past', past, x => rows(x)))}
    ${sec('reps', 'REPEATING', reps.length, false, () => `<div class="qopl">${reps.map(qRepRow).join('')}</div>`)}
    ${sec('nd', 'NO DUE DATE', nd.length, false, () => qUpCut('nd', nd, x => rows(x, 'nd')))}`;
}
// every type that has something coming up, at any level: {t, own (right in it), kids, all, next}
function qUpTree(l, reps) {
  const node = t => { const own = l.filter(x => x.type === t.id), kids = qKids(t.id).map(node).filter(Boolean), rp = reps.filter(r => r.q === t), all = [...own, ...kids.flatMap(k => k.all)].sort(qUpOrder);
    const n = all.length + rp.length + kids.reduce((s, k) => s + k.n - k.all.length, 0); return n ? {t, own, kids, rp, all, n, next: all.find(x => !qPast(x))} : null; };
  const by = {soon: (a, b) => !a.next - !b.next || (a.next && b.next ? qUpOrder(a.next, b.next) : 0), most: (a, b) => b.n - a.n, az: () => 0}[qUp.sort] || (() => 0);
  const sort = x => { x.sort(by); x.forEach(k => sort(k.kids)); return x; };
  return sort(qKids(null).map(node).filter(Boolean));
}
const qUpIds = x => x.flatMap(k => ['t:' + k.t.id, ...qUpIds(k.kids)]);
function qUpTypes(l, reps) {
  const tree = qUpTree(l, reps), lost = l.filter(x => !qGet(x.type)), ids = qUpIds(tree), all = ids.length && ids.every(id => qUp.open.includes(id));
  const draw = k => { const id = 't:' + k.t.id, open = qUp.open.includes(id);
    return `<div class="qupt" style="--c:${qColor(k.t)}"><button class="qupth" data-act="qutype" data-v="${id}" aria-expanded="${open}"><span class="qcar">${open ? '-' : '+'}</span><b>${esc(k.t.name)}</b><em title="${k.n} coming up">${k.n}</em><small>${k.next ? qUpWhen(k.next) : ''}</small></button>
      ${open ? `<div class="quptin">${k.kids.map(draw).join('')}${k.rp.length ? `<div class="qopl">${k.rp.map(qRepRow).join('')}</div>` : ''}${k.own.length ? qUpCut(id, k.own, x => `<div class="qopl">${x.map(y => qUpRow(y, 'in')).join('')}</div>`) : ''}</div>` : ''}</div>`; };
  return `<div class="qupbar">${[['soon', 'Soonest'], ['most', 'Most'], ['az', 'A to Z']].map(([v, n]) => `<button class="link${qUp.sort === v ? ' on' : ''}" data-act="qusort" data-v="${v}" aria-pressed="${qUp.sort === v}">${n}</button>`).join('')}<button class="link qupall" data-act="quall" data-k="${all ? 1 : ''}">${all ? 'Close all' : 'Open all'}</button></div>
    ${tree.map(draw).join('')}${lost.length ? `<div class="qopl">${lost.map(x => qUpRow(x)).join('')}</div>` : ''}`;
}
function qUpHtml() {
  const l = qOpen().sort(qUpOrder), reps = qReps(); if (!l.length && !reps.length) return '';
  const shut = qUpShut('up');
  return `<div class="qopen qup"><div class="quph">${qFoldH('up', 'UPCOMING', shut ? l.length : 0)}${shut ? '' : `<div class="qzoom">${[['time', 'By time'], ['type', 'By type']].map(([v, n]) => `<button class="tag${qUp.by === v ? ' on' : ''}" data-act="quby" data-v="${v}" aria-pressed="${qUp.by === v}">${n}</button>`).join('')}</div>`}</div>
    ${shut ? '' : qUp.by === 'type' ? qUpTypes(l, reps) : qUpTime(l, reps)}</div>`;
}
function qUpClick(a, v, b) {
  const flip = (id, open) => qUpSave({open: open ? [...new Set([...qUp.open, id])] : qUp.open.filter(x => x !== id), shut: open ? qUp.shut.filter(x => x !== id) : [...new Set([...qUp.shut, id])]});
  if (a === 'quby') qUpSave({by: v});
  else if (a === 'qusort') qUpSave({sort: v});
  else if (a === 'qufold') flip(v, !b.dataset.k);
  else if (a === 'qutype') flip(v, !qUp.open.includes(v));
  else if (a === 'quall') { const ids = qUpIds(qUpTree(qOpen(), qReps())), rest = l => l.filter(x => !ids.includes(x)); qUpSave({open: b.dataset.k ? rest(qUp.open) : [...rest(qUp.open), ...ids], shut: rest(qUp.shut)}); }
  else if (a === 'qumore') qUpMore[v] = (qUpMore[v] || 0) + 10;
  else if (a === 'quless') delete qUpMore[v];
  renderExpro();
}
const qOpenKids = new Set(), qOpenShut = new Set();

/* --- numbers --- */
function qNumsHtml() {
  const t = qToday(), L = qLogs(), rows = [['Today', t, t], ['This week', qMon(t), t], ['This month', t.slice(0, 8) + '01', t], ['This year', t.slice(0, 5) + '01-01', t], ['All time', '0000', '9999']];
  return `<div class="qnums">${rows.map(([n, a, b]) => { const l = L.filter(x => x.day >= a && x.day <= b), s = agg(l), q = qQolOf(l, a, b), off = qDaysOff(a, b);
    return `<div><small>${n.toUpperCase()}</small><b>${s.exp > 0 ? '+' : ''}${s.exp.toLocaleString()}</b><span>EXP</span><b>${q ? q.toFixed(2) : '-'}</b><span>QUALITY OF LIFE</span>${a === b ? (off ? '<b>Off</b><span>DAY OFF</span>' : '') : `<b>${off}</b><span>DAY${off === 1 ? '' : 'S'} OFF</span>`}</div>`; }).join('')}</div>`;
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
      <div class="qenrow qenrow1"><input enterkeyhint="done" class="qinew qinew1" data-qin="" placeholder="${first ? 'Your first Type 1' : 'Another Type 1'}, then Enter" maxlength="40" autocomplete="off" list="qNamesL">${Q_ENTER}</div>
      <datalist id="qNamesL">${[...new Set(qTypes().filter(x => !x.archived).map(x => x.name))].sort().map(x => `<option value="${esc(x)}">`).join('')}</datalist>
      ${first ? '' : `<div class="qlibbig">${qLibHtml(true)}</div><div class="xlbtns"><button class="go" data-act="qpsetup">DONE</button><button class="go2" data-act="qvnew">+ NEW VIDEO GAME</button></div>`}</div>${sheets}`;
    return;
  }
  el.innerHTML = `<div class="qpage">${top}<div class="qcols">
    <aside class="qlib"><h4 class="qh">LIBRARY</h4><input id="qLibQ" placeholder="Find a type or quest" value="${esc(qLibQ)}" autocomplete="off"><div class="qtree">${qLibHtml()}</div>
      <div class="qladd"><button class="link" data-act="qlnewt" data-v="">+ Type 1</button></div></aside>
    <div class="qmid">${qHistHtml()}${qSortHtml()}${qUpHtml()}${qCalHtml()}${qGLineHtml()}</div>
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
  if (a.startsWith('qu')) return qUpClick(a, v, b);
  if (a === 'qotog') { if (b.dataset.k) { qOpenKids.delete(v); qOpenShut.add(v); } else { qOpenKids.add(v); qOpenShut.delete(v); } return renderExpro(); }
  if (a === 'qlnew') return openModal('e');
  if (a === 'qlsortall') return qGLogIt(qGEvents.find(x => x.id === v), true);
  if (a === 'qlsort') { qSortAll = !qSortAll; return renderExpro(); }
  if (a === 'qlin') { qNewIn = v; renderExpro(); return qInFocus(); }
  if (a === 'qpsetup') { qSetup = !qSetup; return renderExpro(); }
  if (a === 'qstog') { const d = +b.dataset.d, now = !qSetIsOpen(qGet(v), d); qSetShut.delete(v); qSetOpen.delete(v); if (now !== d < 2) (now ? qSetOpen : qSetShut).add(v); localStorage.setItem('qSetShut', JSON.stringify([...qSetShut])); localStorage.setItem('qSetOpen', JSON.stringify([...qSetOpen])); return renderExpro(); }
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
// phones: their keyboards often show Next instead of Enter, so the boxes that take a name and Enter have an ADD button beside them that does the same
const Q_ENTER = '<button type="button" class="go qenter">ADD</button>';
document.addEventListener('pointerdown', ev => { if (ev.target.closest && ev.target.closest('.qenter')) ev.preventDefault(); });   // (the box keeps focus, so the keyboard stays up)
document.addEventListener('click', ev => {
  const b = ev.target.closest && ev.target.closest('.qenter'); if (!b) return;
  const i = b.parentElement.querySelector('input'); if (!i) return;
  ev.preventDefault(); ev.stopPropagation(); i.focus();
  i.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', bubbles: true, cancelable: true}));
}, true);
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
