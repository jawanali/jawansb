/* ===== INP and EXPRO (V0.0.8). Two things:
   - WRITING LOGS ITSELF. When you start typing in INP, a quest of the type Arts > Creation > Writing > INP starts running in
     EXPRO, like START NOW (it's saved once you've been at it 2 minutes, so a stray word logs nothing). It ends 5 minutes after
     your last keystroke, ending at that keystroke, or when you go to another page in INP. Pauses under 5 minutes count as writing.
     On a tag's page: once you've written there 10 minutes in one go, the quest becomes Arts > Creation > Writing > INP > <the tag>
     (INP makes that type the first time, and uses it from then on). If INP is missing from your types, it makes the chain.
     Each writing quest carries inp: {page, last (your last keystroke)}; a session cut short (the tab closed) is finished
     the next time the site is open, ending at its last keystroke. If you delete a running writing quest in EXPRO, that session stops.
     Google Calendar treats it like any quest of its type (a type's gear can say "don't send").
   - THE LIFELEDGER: a page in INP's sidebar, under the Dochub: every quest you've finished, public and private, in one big
     table, newest first. It only reads EXPRO: nothing in it can be edited, so nothing in EXPRO changes from here. --- */

const N_IDLE = 5 * 6e4, N_MINLOG = 2 * 6e4, N_SUBT = 10 * 6e4;
let nWS = null, nWSaving = false, nWSaveT = 0;   // nWS: {page, start, last, id, sub}
const nIso = t => new Date(t).toISOString();
function nInpType() {   // Arts > Creation > Writing > INP (the one under Writing, if there are several)
  const ts = qTypes().filter(t => !t.archived && key(t.name) === 'inp');
  return ts.find(t => key((qGet(t.parent) || {}).name || '') === 'writing') || ts[0] || null;
}
const nNewType = (name, parent) => ({id: qId('ty'), kind: 'type', is_public: false, created: new Date().toISOString(), name, parent: parent || undefined, fields: []});
async function nInpTypeMake() {
  let t = nInpType(); if (t) return t;
  let parent = null;
  for (const name of ['Arts', 'Creation', 'Writing', 'INP']) {
    let x = qKids(parent).find(k => key(k.name) === key(name));
    if (!x) { x = nNewType(name, parent); if (!await nUpsert([x])) return null; }
    parent = x.id; t = x;
  }
  return t;
}
async function nInpSub(tag) {   // INP > the tag's name (made the first time)
  const inp = await nInpTypeMake(); if (!inp || !tag) return inp;
  const name = nTagName(tag).replace(/\s+/g, ' ').trim().slice(0, 40); if (!name) return inp;
  let x = qKids(inp.id).find(k => key(k.name) === key(name));
  if (x) { if (x.archived) { x = {...x, archived: undefined}; await nUpsert([x]); } return x; }
  const twin = qNamed(name, inp.id); x = twin ? qPlaceRec(twin, inp.id) : nNewType(name, inp.id);   // (same name elsewhere: the same type)
  return await nUpsert([x]) ? x : inp;
}
function nWriteTick() {   // (every keystroke that changes the writing)
  if (PANE) return window.parent.nWriteTick();   // (two pages side by side: one session, kept by the main one)
  const now = Date.now();
  if (nWS && (nWS.page !== nWPage() || now - nWS.last > N_IDLE)) nWriteEnd();
  if (!nWS) nWS = {page: nWPage(), start: now, last: now};
  nWS.last = now; localStorage.setItem('nWS', JSON.stringify(nWS));
  const due = now - nWS.start >= N_MINLOG && (!nWS.id || now - (nWS.saved || 0) > 6e4 || (!nWS.sub && nWS.page !== N_HUB && now - nWS.start >= N_SUBT));
  if (due) nWriteSave();
}
// the quest as it stands: running while you write, done when you stop
async function nWriteSave(done) {
  if (nWSaving) { clearTimeout(nWSaveT); nWSaveT = setTimeout(() => nWriteSave(done), 400); return; }
  const s = done || nWS; if (!s) return;
  if (s.last - s.start < N_MINLOG && !s.id) return;   // (too short to log)
  nWSaving = true;
  try {
    const old = s.id && all.find(x => x.id === s.id);
    if (s.id && !old) { if (nWS === s) nWS = null; localStorage.removeItem('nWS'); return; }   // (you deleted it in EXPRO: that session stops)
    const tag = s.page !== N_HUB && all.find(x => x.id === s.page && x.tag);
    const t = tag && s.last - s.start >= N_SUBT ? await nInpSub(tag) : (old && qGet(old.type)) || await nInpTypeMake(); if (!t) return;
    if (tag && t.parent) s.sub = true;
    const id = s.id || Date.now().toString(36) + Math.random().toString(36).slice(2, 6), mins = Math.max(1, Math.round((s.last - s.start) / 6e4));
    const q = {...(old || {}), id, is_public: old ? old.is_public : qTypePub(t), ...qStamp({type: t.id, parts: old && old.parts}), day: qDay(new Date(s.start)), start: nIso(s.start),
      inp: {page: s.page, last: nIso(s.last)}, logged: (old && old.logged) || new Date().toISOString(), created: (old && old.created) || new Date().toISOString()};
    Object.assign(q, done ? {state: 'done', end: nIso(s.last), minutes: mins, num: (old && old.num) || nextNum(all.filter(isLog))} : {state: 'running', end: null, minutes: undefined});
    if (await nUpsert([q])) { s.id = id; s.saved = Date.now(); if (nWS === s) localStorage.setItem('nWS', JSON.stringify(nWS)); }
  } finally { nWSaving = false; }
}
function nWriteEnd() {
  const s = nWS; if (!s) return; nWS = null; localStorage.removeItem('nWS');
  if (s.id || s.last - s.start >= N_MINLOG) nWriteSave(s);
}
// sessions nobody finished (the tab was closed, or another device stopped writing): done, ending at their last keystroke
async function nWriteMend() {
  if (!loaded || !Array.isArray(all) || !all.some(x => x.kind === 'type')) return;
  const ls = JSON.parse(localStorage.getItem('nWS') || 'null');
  if (ls && (!nWS || nWS.start !== ls.start) && Date.now() - ls.last > N_IDLE) { localStorage.removeItem('nWS'); if (ls.id || ls.last - ls.start >= N_MINLOG) await nWriteSave(ls); }
  const stale = qLogs().filter(l => l.inp && qStateOf(l) === 'running' && (!nWS || nWS.id !== l.id) && Date.now() - new Date(l.inp.last) > N_IDLE);
  for (const l of stale) await nWriteSave({id: l.id, page: l.inp.page, start: +new Date(l.start), last: +new Date(l.inp.last), sub: true});
}
setInterval(() => { if (nWS && Date.now() - nWS.last > N_IDLE) nWriteEnd(); nWriteMend(); }, 30000);
addEventListener('pagehide', () => { if (nWS && nWS.id) nWriteSave({...nWS}); });

/* --- THE LIFELEDGER --- */
let nLed = {q: '', by: 'start', dir: -1, n: 300};
const N_LEDCOLS = [['start', 'When'], ['len', 'Length'], ['path', 'Type'], ['note', 'Notes'], ['exp', 'EXP'], ['rating', 'Rating'], ['pub', '']];
function nLedgerOpen() {
  nHovHide(); nPickClose(false); nArch = 'ledger';
  $('nEdWrap').hidden = true; $('nTitle').hidden = true; $('nWinBar').innerHTML = ''; $('nTagHead').innerHTML = '';
  const a = $('nArch'); a.hidden = false; a.innerHTML = nLedgerHtml();
  scrollTo(0, 0); nSide(); nToolsNow(); nOrderBar();
}
const nLedVal = (l, k) => k === 'start' ? (l.dateOnly ? l.day + 'T' : l.start || l.day) : k === 'len' ? (l.dateOnly && !l.minutes ? 0 : minsOf(l)) : k === 'path' ? (l.path || []).join(' / ') : k === 'note' ? qNote(l) : k === 'exp' ? expOf(l) : k === 'rating' ? l.rating || 0 : k === 'pub' ? !!l.is_public : '';
function nLedRows() {
  const k = key(nLed.q.trim()), L = qLogs().filter(l => qStateOf(l) === 'done' && (!k || qTextOf(l).includes(k)));
  const by = nLed.by, d = nLed.dir;
  return L.sort((a, b) => { const x = nLedVal(a, by), y = nLedVal(b, by); return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y))) * d || (b.start || '').localeCompare(a.start || ''); });
}
function nLedgerHtml() {
  const L = nLedRows(), s = agg(L), min = L.reduce((n, l) => n + (l.dateOnly && !l.minutes ? 0 : minsOf(l)), 0), first = L.reduce((m, l) => !m || l.day < m ? l.day : m, '');
  const when = l => `${qFmt(l.day, {month: 'short', day: 'numeric', year: 'numeric'})}${l.dateOnly ? '' : `<small>${qClock(qMin(l.start))}${l.end ? ' - ' + qClock(qMin(l.end)) : ''}</small>`}`;
  const row = l => `<tr data-act="nledgo" data-v="${l.id}"><td>${when(l)}</td><td>${l.dateOnly && !l.minutes ? '' : dur(minsOf(l))}</td><td><span class="nledp">${(l.path || []).map((p, i) => `<i style="--c:${(l.tc || {})[p] || '#888'}">${esc(p)}</i>`).join('<b>/</b>')}</span>${(l.parts || []).length ? `<small>${esc(l.parts.map(p => p.label).join(', '))}</small>` : ''}</td><td>${esc(qNote(l))}</td><td class="nledn">${expOf(l)}</td><td class="nledn">${l.rating ? l.rating : ''}</td><td>${l.is_public ? '<small>public</small>' : ''}</td></tr>`;
  return `<div class="nledger"><div class="nledh"><h2>LifeLedger</h2><input id="nLedQ" placeholder="Search everything you've done" value="${esc(nLed.q)}" autocomplete="off" spellcheck="false"></div>
    <p class="mute qsmall">${L.length} thing${L.length === 1 ? '' : 's'} done${first ? ' since ' + qFmt(first, {month: 'long', day: 'numeric', year: 'numeric'}) : ''} · ${dur(min || 0)} · ${s.exp} EXP${s.qol ? ` · ${s.qol.toFixed(2)} quality of life` : ''}. From EXPRO, public and private. Click a row to open it there.</p>
    <div class="nledw"><table class="nledt"><thead><tr>${N_LEDCOLS.map(([k, n]) => `<th data-act="nledby" data-v="${k}"${nLed.by === k ? ` class="on"` : ''}>${n}${nLed.by === k ? (nLed.dir < 0 ? ' ↓' : ' ↑') : ''}</th>`).join('')}</tr></thead>
    <tbody>${L.slice(0, nLed.n).map(row).join('')}</tbody></table></div>
    ${L.length > nLed.n ? `<button class="link" data-act="nledmore">Show ${Math.min(500, L.length - nLed.n)} more</button>` : ''}${L.length ? '' : '<p class="mute">Nothing yet.</p>'}</div>`;
}
function nLedDraw(keepFocus) {
  const a = $('nArch'); if (nArch !== 'ledger' || !a) return;
  const p = keepFocus && $('nLedQ') ? $('nLedQ').selectionStart : null;
  a.innerHTML = nLedgerHtml();
  if (p != null) { const i = $('nLedQ'); i.focus(); i.setSelectionRange(p, p); }
}
let nLedT = 0;
document.addEventListener('input', ev => { if (ev.target.id !== 'nLedQ') return; nLed.q = ev.target.value; nLed.n = 300; clearTimeout(nLedT); nLedT = setTimeout(() => nLedDraw(true), 150); });
document.addEventListener('click', ev => {
  const b = ev.target.closest && ev.target.closest('[data-act]'); if (!b || page !== 'inp') return;
  const a = b.dataset.act, v = b.dataset.v;
  if (a === 'nledger') nArch === 'ledger' ? nArchOff() : nLedgerOpen();
  else if (a === 'nledby') { if (nLed.by === v) nLed.dir = -nLed.dir; else { nLed.by = v; nLed.dir = ['path', 'note'].includes(v) ? 1 : -1; } nLedDraw(); }
  else if (a === 'nledmore') { nLed.n += 500; nLedDraw(); }
  else if (a === 'nledgo') { const l = qGet(v); if (!l) return; qJumpTo = v; nav('/expro'); }
});

/* --- COMMAND+S (or Ctrl+S): save right now, and back up. It leaves a request (the "bkask" item: when you pressed it); your
       Mac sees it within a few seconds, makes a backup named for that moment (in INP Backup/data/saves), and says so here.
       The status line then shows when the last backup was made. --- */
let nBkAsk = null, nBkLast = null;
document.addEventListener('keydown', ev => {
  if (page !== 'inp' || !(ev.metaKey || ev.ctrlKey) || ev.altKey || ev.shiftKey || (ev.key || '').toLowerCase() !== 's') return;
  ev.preventDefault(); ev.stopPropagation(); nBackupNow();
}, true);
async function nBackupNow() {
  if (offline || nOffOpen) return nOffSaveNow(true);   // (the Offline Dochub: saved on this computer)
  if (!owner || !inpLoaded || !nDoc) return flash('INP is still loading');
  await nFlush();
  if (nFails) return flash('Not saved yet, so no backup was made. It keeps trying; press Command+S again once it says saved.');
  const asked = new Date().toISOString();
  const {error} = await sb.from('items').upsert(row({id: 'bkask', kind: 'bkask', is_public: false, asked}));
  if (error) return flash('Saved. The backup could not be asked for: ' + error.message);
  nBkAsk = asked; flash('Saved. Backing up...');
  const t0 = Date.now(), tick = async () => {
    if (nBkAsk !== asked) return;
    const {data} = await sb.from('items').select('data').eq('id', 'bkask');
    const d = (data && data[0] && data[0].data) || {};
    if (d.done === asked) { nBkAsk = null; nBkLast = new Date(); flash('Backed up: ' + (d.file || 'done')); return nStatusSoon(); }
    if (Date.now() - t0 > 45000) { nBkAsk = null; return flash('Saved. Your Mac hasn\'t made the backup yet; it will as soon as it\'s on and online.'); }
    setTimeout(tick, 1500);
  };
  setTimeout(tick, 1200);
}
const nStatusSoon = () => { try { nInfo(); } catch (e) {} };
const nBkText = () => nBkLast ? ` · backed up ${nBkLast.toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'})}` : '';
