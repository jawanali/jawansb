/* ===== EXPRO, part 5: THE PAGE (loads last). First a new quest, then the calendar on today, then the list (q-list.js). Your types
   on the left (q-stat.js), numbers on the right. A type's stats take the middle and the right when open.
   - SETUP: your types, big, for making them: type a name, Enter. It opens by itself until you've logged something. --- */

const exproTheme = () => { const h = new Date().getHours(); return h >= 5 && h < 17 ? 'xplight' : 'exp'; };   // app.js: light from 5am to 5pm
// SETUP: which nests you closed or opened (on this device). Types 3 levels down and deeper start closed when they hold anything.
const qSetShut = new Set(JSON.parse(localStorage.getItem('qSetShut') || '[]')), qSetOpen = new Set(JSON.parse(localStorage.getItem('qSetOpen') || '[]'));
const qSetIsOpen = (t, d) => qSetShut.has(t.id) ? false : qSetOpen.has(t.id) ? true : d < 2;
let qSetup = false, qSetupSeen = false, qNewIn = '', qThemeT = 0;

function qSetHtml() {
  const arch = qTypes().filter(t => t.archived);
  return qKids(null).filter(t => !t.archived).map(t => qTypeRow(t, 0)).join('') + (arch.length ? `<p class="mute qsmall qarch">Archived: ${arch.map(t => `<button class="link" data-act="qltype" data-v="${t.id}">${esc(t.name)}</button>`).join(', ')}</p>` : '');
}
function qTypeRow(t, d) {
  const kids = qKids(t.id).filter(x => !x.archived), open = !kids.length || qSetIsOpen(t, d), n = qLogsOf(t.id).filter(l => qStateOf(l) === 'done').length;
  return `<div class="qlt" style="--d:${d}"><div class="qltr" data-ty="${t.id}">${kids.length ? `<button class="qcar" data-act="qstog" data-v="${t.id}" data-d="${d}" aria-label="${open ? 'Close' : 'Open'}">${open ? '-' : '+'}</button>` : '<span class="qcar"></span>'}
      <button class="qltn" data-act="qltype" data-v="${t.id}" title="${esc(qPath(t))}${qShared(t) ? esc(' (also in ' + qWheres(qSame(t).filter(x => x.id !== t.id)) + ')') : ''}"><span class="qsw" style="background:${qColor(t)}"></span><b${qShared(t) ? ' class="qsh"' : ''}>${esc(t.name)}</b><small>${[kids.length && !open ? `${qUnder(t.id).size - 1} inside` : '', n ? `${n} done` : ''].filter(Boolean).join(' · ')}</small></button>
      <button class="ib qgear" data-act="qltype" data-v="${t.id}" title="${esc(t.name)}: settings" aria-label="Settings">${Q_GEAR}</button></div>
    ${open ? `<div class="qlin">${kids.map(x => qTypeRow(x, d + 1)).join('')}<div class="qladd qladdin">${qNewIn === t.id ? `<span class="qenrow"><input enterkeyhint="done" class="qinew" data-qin="${t.id}" placeholder="Inside ${esc(t.name)}, then Enter" autocomplete="off" list="qNamesL">${Q_ENTER}</span>` : `<button class="link" data-act="qlin" data-v="${t.id}">+ Inside ${esc(t.name)}</button>`}</div></div>` : ''}</div>`;
}

/* --- numbers --- */
function qNumsHtml() {
  const t = qToday(), L = qLogs(), rows = [['Today', t, t], ['This week', qMon(t), t], ['This month', t.slice(0, 8) + '01', t], ['This year', t.slice(0, 5) + '01-01', t], ['All time', '0000', '9999']];
  return `<div class="qnums">${rows.map(([n, a, b]) => { const l = L.filter(x => x.day >= a && x.day <= b), s = agg(l), q = qQolOf(l, a, b), off = qDaysOff(a, b);
    return `<div><small>${n.toUpperCase()}</small><b>${s.exp > 0 ? '+' : ''}${s.exp.toLocaleString()}</b><span>EXP</span><b>${q ? q.toFixed(2) : '-'}</b><span>QUALITY OF LIFE</span>${a === b ? (off ? '<b>Off</b><span>DAY OFF</span>' : '') : `<b>${off}</b><span>DAY${off === 1 ? '' : 'S'} OFF</span>`}</div>`; }).join('')}</div>`;
}

/* --- beside + NEW QUEST, and at the top of its form until you pick a type: quests one tap away, picked one of three ways (the switch
   next to them, kept with your account; it's one switch, so changing it in either place changes both):
   TYPES: your Type 1s; tap one and its whole tree opens, tap what you're doing.
   MOST LOGGED: what you've logged the most in the last 3 months.
   RIGHT NOW: what you usually do around this time of day. Every quest with a time counts, more the closer it was to now, the more
   recent it is, and if it was the same kind of day (weekday or weekend, a bit more for the same weekday). What you've already
   done today as often as you usually do steps back. --- */
const Q_QUICK = [['types', 'Types'], ['most', 'Most logged'], ['now', 'Right now']], Q_QUICKN = 7;
let qQuickOpen = null, qQuickSet = null, qQuickLine = Promise.resolve();   // (qQuickOpen: in TYPES, the Type 1 whose tree is open; the form's own is qF.qk. qQuickSet: just switched, still saving)
const qQuickMode = () => { const m = qQuickSet || qCfg().quick; return Q_QUICK.some(x => x[0] === m) ? m : 'now'; };
const qQuickOne = t => qSame(t)[0] || t;   // (a type in several places counts once)
function qQuickRank(score) {
  const m = new Map(); qLogs().forEach(l => { const t = qGet(l.type), v = t && !t.archived && ['done', 'running'].includes(qStateOf(l)) ? score(l) : 0; if (!v) return; const k = qQuickOne(t).id, x = m.get(k) || {t, v: 0, at: ''}; x.v += v; if ((l.start || l.logged || '') > x.at) { x.at = l.start || l.logged || ''; x.t = t; } m.set(k, x); });
  return [...m.values()].sort((a, b) => b.v - a.v || b.at.localeCompare(a.at));
}
const qQuickMost = () => { const from = qShift(qToday(), -90), l = qQuickRank(x => x.day >= from ? 1 : 0); return (l.length ? l : qQuickRank(() => 1)).slice(0, Q_QUICKN).map(x => x.t); };
function qQuickNow() {
  const now = new Date(), at = qMin(now.toISOString()), today = qToday(), wd = k => new Date(k + 'T12:00').getDay(), w0 = wd(today), end = k => k === 0 || k === 6, days = new Map(), did = new Map();
  qLogs().forEach(l => { const t = qGet(l.type); if (!t || !['done', 'running'].includes(qStateOf(l))) return; const k = qQuickOne(t).id; if (l.day === today) did.set(k, (did.get(k) || 0) + 1); else { const d = days.get(k) || new Map(); d.set(l.day, (d.get(l.day) || 0) + 1); days.set(k, d); } });
  const l = qQuickRank(x => { if (!x.start || x.dateOnly || x.day >= today) return 0; const off = Math.abs(qMin(x.start) - at), gap = Math.min(off, 1440 - off), ago = (Date.parse(today) - Date.parse(x.day)) / 864e5, w = wd(x.day);
    return gap > 210 ? 0 : Math.exp(-(gap * gap) / (2 * 75 * 75)) * Math.pow(.5, ago / 45) * (w === w0 ? 1.4 : end(w) === end(w0) ? 1 : .5); });
  l.forEach(x => { const k = qQuickOne(x.t).id, d = days.get(k), usual = d ? Math.max(1, Math.round([...d.values()].reduce((a, b) => a + b, 0) / d.size)) : 1; if ((did.get(k) || 0) >= usual) x.v *= .15; });
  const top = l.sort((a, b) => b.v - a.v), out = top.filter(x => x.v > .05 && x.v > top[0].v * .04).slice(0, Q_QUICKN).map(x => x.t);
  return out.length ? out : qQuickMost();
}
function qQuickHtml(form) {   // form: in New quest, a tap picks the type there
  const m = qQuickMode(), on = form ? qF.qk : qQuickOpen, act = form ? 'qgset' : 'qlplan', tops = qKids(null).filter(t => !t.archived);
  if (m === 'types') return tops.map(t => `<button type="button" class="chip${on === t.id ? ' on' : ''}" style="${qChipStyle(t)}" data-act="${form ? 'qgqt' : 'qkt'}" data-v="${t.id}" aria-expanded="${on === t.id}">${esc(t.name)}</button>`).join('') + (on && tops.some(t => t.id === on) ? qQuickTree(qGet(on), act) : '');
  return (m === 'most' ? qQuickMost() : qQuickNow()).map(t => `<span class="qhov">${qNode(t, {act})}${qPeek(t, true, act)}</span>`).join('');
}
function qQuickIcon(v, id) {   // your Type 1s' own colors in a circle; n to the n; the sparkles every "smart" button has
  if (v === 'most') return '<i class="qkn">n<sup>n</sup></i>';
  if (v === 'now') return '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9b5cff"/><stop offset="1" stop-color="#2f8dff"/></linearGradient></defs><path fill="url(#${id})" d="M7 3.2c.7 4 1.9 5.2 5.9 5.9v.4c-4 .7-5.2 1.9-5.9 5.9h-.4c-.7-4-1.9-5.2-5.9-5.9v-.4c4-.7 5.2-1.9 5.9-5.9zM13.9.8c.35 2 .95 2.6 2.95 2.95v.3c-2 .35-2.6.95-2.95 2.95h-.3c-.35-2-.95-2.6-2.95-2.95v-.3c2-.35 2.6-.95 2.95-2.95z"/></svg>';
  const c = [...new Set(qKids(null).filter(t => !t.archived).map(t => qColor(t)))], l = c.length > 1 ? c : ['#f04bf5', '#4b7bff', '#66d9c0', '#66f03c', '#ffd23c', '#ff6a3c'], w = 100 / l.length;
  return `<i class="qkc" style="background:conic-gradient(${l.map((x, i) => `${x} ${(i * w).toFixed(2)}% ${((i + 1) * w).toFixed(2)}%`).join(',')})"></i>`;
}
const qQuickTog = form => `<span class="qkseg" role="group" aria-label="What shows here">${Q_QUICK.map(([v, n]) => `<button type="button" class="${qQuickMode() === v ? 'on' : ''}" data-act="${form ? 'qgqm' : 'qkm'}" data-v="${v}" title="${n}" aria-label="${n}" aria-pressed="${qQuickMode() === v}">${qQuickIcon(v, form ? 'qkGf' : 'qkG')}</button>`).join('')}</span>`;
function qQuickTree(t, act) {
  const li = x => { const k = qKids(x.id).filter(y => !y.archived); return `<li>${qNode(x, {act})}${k.length ? `<ul>${k.map(li).join('')}</ul>` : ''}</li>`; };
  return `<div class="qkpop"><ul class="qtr">${li(t)}</ul></div>`;
}
function qQuickDraw(form) {   // (only this row)
  const el = $(form ? 'qFQuick' : 'qQuick'); if (!el || (form && !qF)) return; const h = qQuickHtml(form); if (el.dataset.h !== h) { el.innerHTML = h; el.dataset.h = h; }
  const p = el.querySelector('.qkpop'), c = p && el.querySelector('.chip.on'), top = p && el.closest('.qtop, .qfq'); if (p && c) { const a = c.getBoundingClientRect(), b = top.getBoundingClientRect(); p.style.top = a.bottom - b.top + 6 + 'px'; p.style.left = Math.max(0, Math.min(a.left - b.left, b.width - p.offsetWidth)) + 'px'; }
}
const qQuickShut = () => { if (qQuickOpen) { qQuickOpen = null; qQuickDraw(); } if (qF && qF.qk) { qF.qk = null; qQuickDraw(true); } };
function qQuickTo(v) {   // switched, in either place: shown at once, saved behind (one save at a time, so the last one tapped is the one kept)
  if (qQuickMode() === v) return; qQuickSet = v; qQuickOpen = null; if (qF) qF.qk = null;
  const show = () => { if (page === 'expro') renderExpro(); const s = document.querySelector('.qfq .qkseg'); if (s && qF) { s.outerHTML = qQuickTog(true); qQuickDraw(true); } };
  show(); qQuickLine = qQuickLine.then(async () => { if (qQuickSet === v && await qCfgSave({quick: v}) && qQuickSet === v) qQuickSet = null; }).catch(() => {});
}
document.addEventListener('pointerdown', ev => { if ((qQuickOpen || (qF && qF.qk)) && !(ev.target.closest && ev.target.closest('.qkpop, #qQuick .chip, #qFQuick .chip'))) qQuickShut(); });
document.addEventListener('keydown', ev => { if (ev.key === 'Escape') qQuickShut(); });

/* --- the page --- */
function renderExpro() {
  const el = $('pgExpro'); if (!el) return;
  if (!owner) { el.innerHTML = loaded ? '<p class="mute">Log in to use EXPRO.</p>' : ''; return; }
  if (!loaded) return;
  if (qOldThings()) { el.innerHTML = `<p class="mute">${qConvertErr ? 'Clearing the old quests failed: ' + esc(qConvertErr) + '. Reload to try again.' : 'Clearing the old quests...'}</p>`; return; }
  clearInterval(qThemeT); qThemeT = setInterval(() => { if (page === 'expro' && document.documentElement.dataset.page !== exproTheme()) render(); if (qRolls().length && $('modal').hidden) qRoll(); if (page === 'expro' && qQuickMode() === 'now' && !document.querySelector('#qQuick:hover')) qQuickDraw(); }, 60e3);
  qStreakMemo = null; qGOnRender();
  const first = !qTypes().length; if (first || (!qSetupSeen && !qLogs().length)) qSetup = true;   // nothing here yet: start with the types (until you press Done)
  qSetupSeen = true;
  const setup = qSetup;
  const small = `<span class="qtop2"><button class="link" data-act="qmood"${qMoodBtnStyle()}>Log mood</button><button class="link" data-act="qpsetup">${setup ? 'Done setting up' : 'Set up types'}</button></span>`;
  const top = `<div class="qtop"><button class="go qlogbtn" data-act="qlnew">+ NEW QUEST</button>${setup ? '' : `${qQuickTog()}<span class="qrecent" id="qQuick">${qQuickHtml()}</span>`}${small}</div>`;
  const sheets = `${qMoodF ? qMoodHtml() : ''}${qGPick ? qGPickHtml() : ''}`;
  if (setup) {
    const egs = ['Health', 'Exercise', 'Lift', 'Bench'];
    el.innerHTML = `<div class="qpage qsetup${first ? ' qfirst' : ''}">${first ? '' : top}<h2>${first ? 'Start with your types' : 'Your types'}</h2>
      <p class="mute">Type 1 is the broadest, and each one opens into narrower ones, as deep as you like. Something that belongs in two places can be in both: use the same name.</p>
      ${first ? `<p class="qeg">${egs.map((n, i) => `<span class="chip" style="--k:${i}">${n}</span>`).join('')}</p>` : ''}
      <div class="qenrow qenrow1"><input enterkeyhint="done" class="qinew qinew1" data-qin="" placeholder="${first ? 'Your first Type 1' : 'Another Type 1'}, then Enter" autocomplete="off" list="qNamesL">${Q_ENTER}</div>
      <datalist id="qNamesL">${[...new Set(qTypes().filter(x => !x.archived).map(x => x.name))].sort().map(x => `<option value="${esc(x)}">`).join('')}</datalist>
      ${first ? '' : `<div class="qlibbig">${qSetHtml()}</div><div class="xlbtns"><button class="go" data-act="qpsetup">DONE</button><button class="go2" data-act="qvnew">+ NEW VIDEO GAME</button></div>`}</div>${sheets}`;
    return;
  }
  const st = qStatId();
  el.innerHTML = `<div class="qpage">${top}<div class="qcols${st ? ' instat' : ''}">
    <aside class="qlib"><h4 class="qh">YOUR TYPES</h4><input id="qLibQ" placeholder="Find a type or quest" value="${esc(qLibQ)}" autocomplete="off"><div class="qtree">${qLibHtml()}</div></aside>
    <div class="qmid">${st ? qStatHtml(st) : qCalHtml() + qGLineHtml() + qListHtml()}</div>
    ${st ? '' : `<aside class="qright">${qNumsHtml()}${qMoodBoxHtml()}${qStreaksHtml()}${qGamesHtml()}</aside>`}</div></div>${sheets}`;
  qCalAfter(); if (qQuickOpen) qQuickDraw();
  if (qJumpTo && !st) qJump();
}

/* --- clicks --- */
// started now, with no form: what it was comes when you press Done
function qStartNow(id) { const t = qGet(id), now = new Date().toISOString(); return qPut([{id: qId('lg'), is_public: qTypePub(t), logged: now, ...qStamp({type: t.id}), day: qToday(), start: now, end: null, state: 'running'}], `Started ${t.name}`); }
document.addEventListener('click', ev => {
  if (page !== 'expro' || ev.target.closest('#qSheet') || !$('modal').hidden) return;
  const b = ev.target.closest('[data-act^="q"]'); if (!b) return;
  const a = b.dataset.act, v = b.dataset.v;
  if (a.startsWith('qc')) return qCalClick(a, v, b);
  if (a.startsWith('qu')) return qUpClick(a, v, b);
  if (a === 'qstat') return qStatOpen(v);
  if (a === 'qstatx') return qStatClose();
  if (a === 'qstplace') { qStatAt = v || null; return renderExpro(); }
  if (a === 'qstmore') { qStatN += 20; return renderExpro(); }
  if (a === 'qgojump') { qJumpTo = v; if (qStatId()) history.pushState(null, '', '/expro'); return renderExpro(); }
  if (a === 'qlnew') return openModal('e');
  if (a === 'qlsortall') return qGLogIt(qGEvents.find(x => x.id === v), true);
  if (a === 'qlsort') { qSortAll = !qSortAll; return renderExpro(); }
  if (a === 'qlin') { qNewIn = v; renderExpro(); return qInFocus(); }
  if (a === 'qpsetup') { qSetup = !qSetup; return renderExpro(); }
  if (a === 'qstog') { const d = +b.dataset.d, now = !qSetIsOpen(qGet(v), d); qSetShut.delete(v); qSetOpen.delete(v); if (now !== d < 2) (now ? qSetOpen : qSetShut).add(v); localStorage.setItem('qSetShut', JSON.stringify([...qSetShut])); localStorage.setItem('qSetOpen', JSON.stringify([...qSetOpen])); return renderExpro(); }
  if (a === 'qltog') { qLibOpen.has(v) ? qLibOpen.delete(v) : qLibOpen.add(v); try { localStorage.setItem('qLibOpen', JSON.stringify([...qLibOpen])); } catch (e) {} return renderExpro(); }
  if (a === 'qltype') return qTypeOpen(v);
  if (a === 'qlnewt') return qTypeOpen(null, () => renderExpro(), {parent: v || ''});
  if (a === 'qllog') return openModal('e', null, qShared(qGet(v)) ? {find: qGet(v).name, done: true} : {type: v, done: true});   // (one in several places: you pick which)
  if (a === 'qlstart') return qStartNow(v);
  if (a === 'qkt') { qQuickOpen = qQuickOpen === v ? null : v; return qQuickDraw(); }
  if (a === 'qkm') { qQuickShut(); return qQuickTo(v); }
  if (a === 'qlplan') qQuickShut();
  if (a === 'qlplan') return openModal('e', null, {type: v});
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
addEventListener('resize', () => { if (page === 'expro') { if (!qHourSet && innerWidth >= 700) qCalAfter(); else qPlace(); } if (page === 'expro' && qView === 'week' && document.querySelector('.qweek') && +getComputedStyle(document.querySelector('.qweek')).getPropertyValue('--n') !== qAcross()) renderExpro(); });
