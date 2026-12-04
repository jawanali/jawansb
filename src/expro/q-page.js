/* ===== EXPRO, part 5: THE PAGE (loads last). Library on the left, what's open and the calendar in the middle, numbers on the right.
   - LIBRARY: every quest in its type folders (Type > Type > Quest > Sidequest). Drag a quest onto the calendar, or tap it
     to log it or plan it. The gear on a type or quest opens its settings.
   - OPEN: everything due or running, on every day until it's done, so you can work on it (or its sidequests) any time.
     Repeating quests show here too while they still need doing.
   - SETUP: the library, big, for making your types and quests. It opens by itself until you have a type. --- */

const exproTheme = () => { const h = new Date().getHours(); return h >= 5 && h < 17 ? 'xplight' : 'exp'; };   // app.js: light from 5am to 5pm
let qSetup = false, qLibOpen = new Set(), qLibQ = '', qLibPick = null, qThemeT = 0, qWTop = null;

/* --- the library --- */
function qLibHtml(big) {
  const s = key(qLibQ.trim());
  if (s) {   // searching: a flat list with where each one lives
    const hits = qQuests().filter(q => key(q.title).includes(s)).sort((a, b) => a.title.localeCompare(b.title)).slice(0, 40);
    const th = qTypes().filter(t => key(t.name).includes(s)).slice(0, 10);
    return `${th.map(t => qTypeRow(t, 0, big)).join('')}${hits.map(q => qQuestRow(q, 0, [q.title, ...qTypesOf(q).map(qPath)].slice(1).join(' · '))).join('') || (th.length ? '' : '<p class="mute qsmall">Nothing by that name.</p>')}`;
  }
  const loose = qQuests().filter(q => !qTypeIds(q).length && !(q.parents || []).length);
  return qKids(null).map(t => qTypeRow(t, 0, big)).join('') + (loose.length ? `<div class="qlt"><div class="qltr"><span class="qsw" style="background:#888"></span><b>No type</b></div>${loose.map(q => qQuestRow(q, 1)).join('')}</div>` : '');
}
function qTypeRow(t, d, big) {
  const open = qLibOpen.has(t.id) || big, inside = qQuests().filter(q => (q.types || []).includes(t.id) && !(q.parents || []).length).sort((a, b) => a.title.localeCompare(b.title));
  const n = qQuests().filter(q => qTypeIds(q).some(id => qUnder(t.id).has(id))).length;
  return `<div class="qlt" style="--d:${d}"><div class="qltr"><button class="qltn" data-act="qltog" data-v="${t.id}"><span class="qcar">${open ? '-' : '+'}</span><span class="qsw" style="background:${qColor(t)}"></span><b>${esc(t.name)}</b><small>${n || ''}</small></button>
      <button class="ib qgear" data-act="qltype" data-v="${t.id}" title="${esc(t.name)}: settings" aria-label="Settings">${Q_GEAR}</button></div>
    ${open ? `<div class="qlin">${qKids(t.id).map(x => qTypeRow(x, d + 1, big)).join('')}${inside.filter(q => !q.archived).map(q => qQuestRow(q, d + 1)).join('')}
      ${inside.some(q => q.archived) ? `<p class="mute qsmall qarch">Archived: ${inside.filter(q => q.archived).map(q => `<button class="link" data-act="qlquest" data-v="${q.id}">${esc(q.title)}</button>`).join(', ')}</p>` : ''}
      <div class="qladd qladdin"><button class="link" data-act="qlnewq" data-v="${t.id}">+ Quest in ${esc(t.name)}</button><button class="link" data-act="qlnewt" data-v="${t.id}">+ Type inside ${esc(t.name)}</button></div></div>` : ''}</div>`;
}
function qQuestRow(q, d, where) {
  const subs = qSubs(q.id).filter(x => !x.archived), open = qLibOpen.has(q.id), last = qLogsOf(q.id).filter(l => qStateOf(l) === 'done').sort((a, b) => (b.start || '').localeCompare(a.start || ''))[0];
  return `<div class="qlq" style="--d:${d}"><div class="qlqr${qLibPick === q.id ? ' on' : ''}" draggable="true" data-qquest="${q.id}">
      ${subs.length ? `<button class="qcar" data-act="qltog" data-v="${q.id}" aria-label="Sidequests">${open ? '-' : '+'}</button>` : '<span class="qcar"></span>'}
      <button class="qlqn" data-act="qlpick" data-v="${q.id}"><b>${esc(q.title)}</b><small>${where ? esc(where) : last ? 'last ' + qFmt(last.day, {month: 'short', day: 'numeric'}) : ''}${q.drain ? ' · drains' : ''}${q.repeat ? ` · ${q.repeat.n} a ${q.repeat.per === 'd' ? 'day' : 'week'}` : ''}</small></button>
      <button class="ib qgear" data-act="qlquest" data-v="${q.id}" title="${esc(q.title)}: settings" aria-label="Settings">${Q_GEAR}</button></div>
    ${qLibPick === q.id ? `<div class="qlact"><button class="go2" data-act="qllog" data-v="${q.id}">LOG IT</button><button class="go2" data-act="qlstart" data-v="${q.id}">START NOW</button><button class="go2" data-act="qlplan" data-v="${q.id}">PLAN IT</button><button class="link" data-act="qlsub" data-v="${q.id}">+ Sidequest</button></div>` : ''}
    ${open ? subs.map(x => qQuestRow(x, d + 1)).join('') : ''}</div>`;
}

/* --- open: due, running, and repeating ones not done yet --- */
function qOpenHtml() {
  const t = qToday(), l = qOpen(), ids = new Set(l.map(x => x.id)), reps = qQuests().filter(q => q.repeat && !q.archived).map(q => {
    const from = q.repeat.per === 'd' ? t : qMon(t), n = qLogsOf(q.id).filter(x => qStateOf(x) === 'done' && x.day >= from && x.day <= t).length;
    return n < q.repeat.n ? {q, n} : null; }).filter(Boolean);
  if (!l.length && !reps.length) return '';
  // a quest's open sidequests sit under it, folded away until you open them
  // (a sidequest whose quest is already done still sits under that quest, shown as done)
  const kidsOf = x => l.filter(y => y.parentLog === x.id), heads = [...new Set(l.filter(x => x.parentLog && !ids.has(x.parentLog)).map(x => x.parentLog))].map(qGet).filter(Boolean);
  const tops = [...heads, ...l.filter(x => !x.parentLog || !(ids.has(x.parentLog) || heads.some(h => h.id === x.parentLog)))].sort((a, b) => (a.day || '').localeCompare(b.day || ''));
  const subsOf = x => { const q = qGet(x.quest), s = q ? qSubs(q.id) : []; if (!s.length) return ''; const k = qLogs().filter(y => y.parentLog === x.id || y.of === x.id); const done = s.filter(sq => k.some(y => y.quest === sq.id && qStateOf(y) === 'done')).length; return `${done} of ${s.length} sidequests done`; };
  const when = x => qStateOf(x) === 'running' ? 'running since ' + qClock(qLogMin(x)) : x.day < t ? 'overdue, ' + qFmt(x.day, {month: 'short', day: 'numeric'}) : x.day === t ? 'today' + (x.dateOnly ? '' : ', ' + qClock(qLogMin(x))) : 'due ' + qFmt(x.day, {weekday: 'short', month: 'short', day: 'numeric'});
  const work = x => { const m = qLogs().filter(y => y.of === x.id && qStateOf(y) === 'done').reduce((s, y) => s + (y.minutes || 0), 0); return m ? dur(m) + ' so far' : ''; };
  // clicking a row opens it in the Log form as it is (Mark as done there when it's done)
  // sidequests are rows like any quest (due date, their own sidequests, time so far), just set in under their quest
  const row = (x, kid, seen = new Set()) => { const k = seen.has(x.id) ? [] : kidsOf(x), open = qOpenKids.has(x.id), s2 = new Set([...seen, x.id]);
    return `<div class="qop ${qStateOf(x)}${x.day < t && qStateOf(x) === 'due' ? ' over' : ''}${kid ? ' kid' : ''}" style="--c:${qColorOfLog(x)}" draggable="true" data-qlog="${x.id}">
      ${k.length ? `<button class="qcar" data-act="qotog" data-v="${x.id}" aria-label="${open ? 'Hide' : 'Show'} its sidequests">${open ? '-' : '+'}</button>` : '<span class="qcar"></span>'}
      <button class="qopn" data-act="qcedit" data-v="${x.id}" title="Open it in the Log form"><b>${esc(x.title)}</b><small>${[qStateOf(x) === 'done' ? 'done' : when(x), subsOf(x), work(x)].filter(Boolean).join(' · ')}</small></button></div>
      ${k.length && open ? `<div class="qopkids">${k.map(y => row(y, true, s2)).join('')}</div>` : ''}`; };
  return `<div class="qopen"><h4 class="qh">OPEN</h4><div class="qopl">${tops.map(x => row(x)).join('')}
    ${reps.map(({q, n}) => `<div class="qop rep" style="--c:${qTypesOf(q)[0] ? qColor(qTypesOf(q)[0]) : '#888'}"><span class="qcar"></span><button class="qopn" data-act="qllog" data-v="${q.id}" title="Log it"><b>${esc(q.title)}</b><small>${n} of ${q.repeat.n} ${q.repeat.per === 'd' ? 'today' : 'this week'}</small></button></div>`).join('')}</div></div>`;
}
let qOpenKids = new Set();

/* --- numbers --- */
function qNumsHtml() {
  const t = qToday(), L = qLogs(), rows = [['Today', t, t], ['This week', qMon(t), t], ['This month', t.slice(0, 8) + '01', t], ['All time', '0000', '9999']];
  return `<div class="qnums">${rows.map(([n, a, b]) => { const s = agg(L.filter(l => l.day >= a && l.day <= b));
    return `<div><small>${n.toUpperCase()}</small><b>${s.exp > 0 ? '+' : ''}${s.exp.toLocaleString()}</b><span>EXP</span><b>${s.qol ? s.qol.toFixed(2) : '-'}</b><span>QUALITY OF LIFE</span></div>`; }).join('')}</div>`;
}

/* --- the page --- */
let qAdoptTried = new Set();
function renderExpro() {
  const el = $('pgExpro'); if (!el) return;
  const fix = qAdoptFix().filter(l => !qAdoptTried.has(l.id + (l.parentLog || '')));   // sidequests' logs tied under their quest's (once each, so a failed save can't loop)
  if (fix.length) { fix.forEach(l => qAdoptTried.add(l.id + (l.parentLog || ''))); qPut(fix); }
  if (!owner) { el.innerHTML = loaded ? '<p class="mute">Log in to use EXPRO.</p>' : ''; return; }
  if (!loaded) return;
  clearInterval(qThemeT); qThemeT = setInterval(() => { if (page === 'expro' && document.documentElement.dataset.page !== exproTheme()) render(); }, 60e3);
  const ws = $('qWScroll'); if (ws) qWTop = ws.scrollTop;
  qStreakMemo = null; qGOnRender();
  const first = !qTypes().length; if (first) qSetup = true;   // no types yet: set up first (it stays open until you press Done)
  const setup = qSetup;
  const top = `<div class="qtop"><button class="go qlogbtn" data-act="qlnew">+ LOG</button><button class="go2 qmoodbtn" data-act="qmood"${qMoodBtnStyle()}>LOG MOOD</button><button class="go2" data-act="qpsetup">${setup ? 'DONE SETTING UP' : 'SET UP'}</button></div>`;
  const sheets = `${qMoodF ? qMoodHtml() : ''}${qGPick ? qGPickHtml() : ''}`;
  if (setup) {
    el.innerHTML = `<div class="qpage qsetup">${top}${qFreshHtml()}<h2>Set up</h2>
      <p class="mute">Make the types you do things in, nested as deep as you like, and the quests you know you'll do. Each type's gear sets its color, its fields and whether its logs are public.</p>
      <div class="qlibbig">${qLibHtml(true)}</div><div class="xlbtns"><button class="go" data-act="qlnewt" data-v="">+ NEW TYPE</button><button class="go2" data-act="qvnew">+ NEW VIDEO GAME</button>${first ? '' : '<button class="go2" data-act="qpsetup">DONE</button>'}</div></div>${sheets}`;
    return;
  }
  el.innerHTML = `<div class="qpage">${top}${qFreshHtml()}<div class="qcols">
    <aside class="qlib"><h4 class="qh">LIBRARY</h4><input id="qLibQ" placeholder="Find a quest or type" value="${esc(qLibQ)}" autocomplete="off"><div class="qtree">${qLibHtml()}</div>
      <div class="qladd"><button class="link" data-act="qlnewt" data-v="">+ Type</button><button class="link" data-act="qlnewq" data-v="">+ Quest</button></div></aside>
    <div class="qmid">${qOpenHtml()}${qCalHtml()}${qGLineHtml()}</div>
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
  if (a === 'qotog') { qOpenKids.has(v) ? qOpenKids.delete(v) : qOpenKids.add(v); return renderExpro(); }
  if (a === 'qlnew') return openModal('e');
  if (a === 'qpsetup') { qSetup = !qSetup; return renderExpro(); }
  if (a === 'qltog') { qLibOpen.has(v) ? qLibOpen.delete(v) : qLibOpen.add(v); return renderExpro(); }
  if (a === 'qltype') return qTypeOpen(v);
  if (a === 'qlquest') return qQuestOpen(v);
  if (a === 'qlnewt') return qTypeOpen(null, t => { if (t.parent) qLibOpen.add(t.parent); qLibOpen.add(t.id); }, {parent: v || ''});
  if (a === 'qlnewq') return qQuestOpen(null, q => { if (v) qLibOpen.add(v); }, {types: v ? [v] : []});
  if (a === 'qlsub') return qQuestOpen(null, () => qLibOpen.add(v), {parents: [v]});
  if (a === 'qlpick') { qLibPick = qLibPick === v ? null : v; return renderExpro(); }
  if (a === 'qllog') return openModal('e', null, {quest: v, done: true});
  if (a === 'qlstart') return openModal('e', null, {quest: v, mode: 'now'});
  if (a === 'qlplan') return openModal('e', null, {quest: v, day: qShift(qToday(), 1), mode: 'due'});
});
document.addEventListener('input', ev => {
  if (ev.target.id !== 'qLibQ') return;
  qLibQ = ev.target.value; const box = document.querySelector('.qlib .qtree'); if (box) box.innerHTML = qLibHtml();
});
addEventListener('resize', () => { if (page === 'expro' && qView === 'week' && document.querySelector('.qweek') && +getComputedStyle(document.querySelector('.qweek')).getPropertyValue('--n') !== qAcross()) renderExpro(); });
