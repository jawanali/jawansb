/* ===== EXPRO, part 5: THE PAGE (loads last). First a new quest, then the calendar on today, then the list (q-list.js). Your types
   on the left (q-stat.js), numbers on the right. A type's stats take the middle and the right when open.
   - SETUP: your types, big, for making them: type a name, Enter. It opens by itself until you've logged something. --- */

const exproTheme = () => { const h = new Date().getHours(); return h >= 5 && h < 17 ? 'xplight' : 'exp'; };   // app.js: light from 5am to 5pm
// SETUP: which nests you closed or opened (on this device). Types 3 levels down and deeper start closed when they hold anything.
const qSetShut = new Set(JSON.parse(localStorage.getItem('qSetShut') || '[]')), qSetOpen = new Set(JSON.parse(localStorage.getItem('qSetOpen') || '[]'));
const qSetIsOpen = (t, d) => qSetShut.has(t.id) ? false : qSetOpen.has(t.id) ? true : d < 2;
let qSetup = false, qSetupSeen = false, qNewIn = '', qThemeT = 0, qWTop = null;

function qSetHtml() {
  const arch = qTypes().filter(t => t.archived);
  return qKids(null).filter(t => !t.archived).map(t => qTypeRow(t, 0)).join('') + (arch.length ? `<p class="mute qsmall qarch">Archived: ${arch.map(t => `<button class="link" data-act="qltype" data-v="${t.id}">${esc(t.name)}</button>`).join(', ')}</p>` : '');
}
function qTypeRow(t, d) {
  const kids = qKids(t.id).filter(x => !x.archived), open = !kids.length || qSetIsOpen(t, d), n = qLogsOf(t.id).filter(l => qStateOf(l) === 'done').length;
  return `<div class="qlt" style="--d:${d}"><div class="qltr" data-ty="${t.id}">${kids.length ? `<button class="qcar" data-act="qstog" data-v="${t.id}" data-d="${d}" aria-label="${open ? 'Close' : 'Open'}">${open ? '-' : '+'}</button>` : '<span class="qcar"></span>'}
      <button class="qltn" data-act="qltype" data-v="${t.id}" title="${esc(qPath(t))}${qShared(t) ? esc(' (also in ' + qWheres(qSame(t).filter(x => x.id !== t.id)) + ')') : ''}"><span class="qsw" style="background:${qColor(t)}"></span><b${qShared(t) ? ' class="qsh"' : ''}>${esc(t.name)}</b><small>${[kids.length && !open ? `${qUnder(t.id).size - 1} inside` : '', n ? `${n} done` : ''].filter(Boolean).join(' · ')}</small></button>
      <button class="ib qgear" data-act="qltype" data-v="${t.id}" title="${esc(t.name)}: settings" aria-label="Settings">${Q_GEAR}</button></div>
    ${open ? `<div class="qlin">${kids.map(x => qTypeRow(x, d + 1)).join('')}<div class="qladd qladdin">${qNewIn === t.id ? `<span class="qenrow"><input enterkeyhint="done" class="qinew" data-qin="${t.id}" placeholder="Inside ${esc(t.name)}, then Enter" maxlength="40" autocomplete="off" list="qNamesL">${Q_ENTER}</span>` : `<button class="link" data-act="qlin" data-v="${t.id}">+ Inside ${esc(t.name)}</button>`}</div></div>` : ''}</div>`;
}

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
  clearInterval(qThemeT); qThemeT = setInterval(() => { if (page === 'expro' && document.documentElement.dataset.page !== exproTheme()) render(); if (qRolls().length && $('modal').hidden) qRoll(); }, 60e3);
  const ws = $('qWScroll'); if (ws) qWTop = ws.scrollTop;
  qStreakMemo = null; qGOnRender();
  const first = !qTypes().length; if (first || (!qSetupSeen && !qLogs().length)) qSetup = true;   // nothing here yet: start with the types (until you press Done)
  qSetupSeen = true;
  const setup = qSetup;
  // the types you used last, one tap to do them again (point at one: its tree)
  const recent = []; if (!setup) qLogs().sort((a, b) => (b.logged || '').localeCompare(a.logged || '')).some(l => { const x = qGet(l.type); if (x && !x.archived && !recent.includes(x)) recent.push(x); return recent.length >= 6; });
  const small = `<span class="qtop2"><button class="link" data-act="qmood"${qMoodBtnStyle()}>Log mood</button><button class="link" data-act="qpsetup">${setup ? 'Done setting up' : 'Set up types'}</button></span>`;
  const top = `<div class="qtop"><button class="go qlogbtn" data-act="qlnew">+ NEW QUEST</button>${recent.length ? `<span class="qrecent">${recent.map(t => `<span class="qhov">${qNode(t, {act: 'qlplan'})}${qPeek(t, true, 'qlplan')}</span>`).join('')}</span>` : ''}${small}</div>`;
  const sheets = `${qMoodF ? qMoodHtml() : ''}${qGPick ? qGPickHtml() : ''}`;
  if (setup) {
    const egs = ['Health', 'Exercise', 'Lift', 'Bench'];
    el.innerHTML = `<div class="qpage qsetup${first ? ' qfirst' : ''}">${first ? '' : top}<h2>${first ? 'Start with your types' : 'Your types'}</h2>
      <p class="mute">Type 1 is the broadest, and each one opens into narrower ones, as deep as you like. Something that belongs in two places can be in both: use the same name.</p>
      ${first ? `<p class="qeg">${egs.map((n, i) => `<span class="chip" style="--k:${i}">${n}</span>`).join('')}</p>` : ''}
      <div class="qenrow qenrow1"><input enterkeyhint="done" class="qinew qinew1" data-qin="" placeholder="${first ? 'Your first Type 1' : 'Another Type 1'}, then Enter" maxlength="40" autocomplete="off" list="qNamesL">${Q_ENTER}</div>
      <datalist id="qNamesL">${[...new Set(qTypes().filter(x => !x.archived).map(x => x.name))].sort().map(x => `<option value="${esc(x)}">`).join('')}</datalist>
      ${first ? '' : `<div class="qlibbig">${qSetHtml()}</div><div class="xlbtns"><button class="go" data-act="qpsetup">DONE</button><button class="go2" data-act="qvnew">+ NEW VIDEO GAME</button></div>`}</div>${sheets}`;
    return;
  }
  const st = qStatId();
  el.innerHTML = `<div class="qpage">${top}<div class="qcols${st ? ' instat' : ''}">
    <aside class="qlib"><h4 class="qh">YOUR TYPES</h4><input id="qLibQ" placeholder="Find a type or quest" value="${esc(qLibQ)}" autocomplete="off"><div class="qtree">${qLibHtml()}</div></aside>
    <div class="qmid">${st ? qStatHtml(st) : qCalHtml() + qGLineHtml() + qListHtml()}</div>
    ${st ? '' : `<aside class="qright">${qNumsHtml()}${qMoodBoxHtml()}${qStreaksHtml()}${qGamesHtml()}</aside>`}</div></div>${sheets}`;
  const s = $('qWScroll'); if (s) { if (qWTop != null && qScrolled) s.scrollTop = qWTop; else qCalAfter(); s.addEventListener('scroll', () => { qWTop = s.scrollTop; }); }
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
addEventListener('resize', () => { if (page === 'expro' && qView === 'week' && document.querySelector('.qweek') && +getComputedStyle(document.querySelector('.qweek')).getPropertyValue('--n') !== qAcross()) renderExpro(); });
