/* ===== INP (INPERIENCE): your private writing. Plan and decisions: docs/JAWANSB.COM V_0.0.5.md.
   ONE STREAM. Everything you ever write lives in the DOCHUB (level 0), in the order it was written, and every character
   knows when it was written (put the cursor anywhere: Details says when). The Dochub's whole history can be played back.
   A tag's page is a view of the same writing: the passages tagged with it, as plain text you can edit. Editing there
   edits the same words in the Dochub; writing something new there adds it to the end of the Dochub, tagged with it.
   Files: q-inp.js (the stream, saving, the page, Details, export), q-inp-tags.js (tagging, levels, hovering, the tags
   inside a tag), q-inp-hub.js (making the Dochub, a tag's page as a view, indentation, days, sidebar, dragging).
   Saved: the Dochub {kind "note", id "nhub", hub: true, cur (the document), text, words, mins, created, updated} and its
   changes in chunks {kind "notechg", note "nhub", seq, ops: [{t: time, d: the change}]}, about 500 changes a chunk. --- */

let nQ = null, nId = null, nPend = [], nChunk = null, nTimer = 0, nTimes = [], nHist = null, nLastMin = 0, nQ0 = '', nDelArm = '', nDoc = null, nDirty = false;
const N_CHUNK = 500;
const nChunks = id => all.filter(x => x.kind === 'notechg' && x.note === id).sort((a, b) => a.seq - b.seq);
const nChT = (ch, i) => { for (let k = i - 1; k >= 0; k--) if (ch[k].t) return ch[k].n || ch[k].t; return 0; };   // (a repair has no time of its own)
const nChanges = id => nMended(nChunks(id), id === N_HUB && all.find(x => x.id === N_MEND));   // (q-inp-mend.js: December 19's missing stretch, in its place)
const nWhen = t => new Date(t).toLocaleString([], {weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit'});
const nDelta = () => Quill.import('delta');

// the Dochub in memory: its document (nDoc) and each character's time (nTimes), loaded once
function nLoadHub() {
  const h = nHub(); nAcked = 0; nBaseIs(h); nTailFold(h);   // (q-inp-guard.js)
  const ch = nChanges(N_HUB), D = nDelta(); nDoc = new D(h.cur || [{insert: '\n'}]);
  // each character's time: the history played back. If the history doesn't end in exactly the saved Dochub (something
  // changed it without being recorded), the difference is recorded now as a repair and everything else keeps its time.
  const got = nTimesOf(nDoc, ch); nTimes = got.times;
  if (got.fix) { nPend.push({t: 0, d: got.fix, fix: true}); nDirty = true; }
  nChunk = null;   // (this visit starts a chunk of its own)
  nFoldBack(); nFixTables(); if (typeof nTblCss === "function") nTblCss();
}
function nTimesOf(doc, ch) {   // {times: a time for every character, fix: the repair to record, if there is one}
  const D = nDelta(), was = nPlayText(ch), now = nDocText({cur: doc.ops}), n = doc.length() - 1; let times = was.times, out = null;
  if (was.text !== now || times.length !== n + 1) {
    let fix = null; if (was.whole) try { fix = nPlayed(new D([{insert: '\n'}]), ch).diff(doc); } catch (e) {}
    if (fix && fix.ops.length) { nApplyTimes(times, fix.ops, 0); out = fix.ops; }
    else nApplyTimes(times, new D().insert(was.text).diff(new D().insert(now)).ops, 0);   // (changes are missing from the history, so it can't be played through: the times are lined up with the words, here only; nothing is saved)
  }
  times = times.slice(0, n);
  return {times: times.length === n ? times : Array(Math.max(0, n)).fill(+new Date((nHub() || {}).created || Date.now())), fix: out};   // (last resort)
}
// the history's words and their times, letter by letter. whole: every change landed inside the document (none are missing)
function nPlayText(ch) {
  const c = ['\n'], times = [0]; let whole = true;
  ch.forEach(({d, t}) => { let i = 0;
    for (const o of d) {
      if (o.retain != null) i += typeof o.retain === 'number' ? o.retain : 1;
      else if (o.delete != null) { if (i + o.delete > c.length) whole = false; c.splice(i, o.delete); times.splice(i, o.delete); }
      else if (o.insert != null) { if (i > c.length) { whole = false; i = c.length; } const w = typeof o.insert === 'string' ? o.insert.split('') : [' ']; c.splice(i, 0, ...w); times.splice(i, 0, ...Array(w.length).fill(t || times[i - 1] || times[i] || 0)); i += w.length; }
    }
    if (i > c.length) whole = false; });
  return {text: c.join(''), times, whole};
}
// a document with a run of changes played onto it. The changes are put together in small groups first, and each group goes on at
// once: the same result as one at a time, and many times quicker (the whole document isn't rebuilt for every letter)
function nPlayed(doc, ch, size = 200) {
  const D = nDelta();
  for (let i = 0; i < ch.length; i += size) {
    const g = ch.slice(i, i + size);
    try { doc = doc.compose(g.slice(1).reduce((d, c) => d.compose(new D(c.d)), new D(g[0].d))); }
    catch (e) { g.forEach(c => { try { doc = doc.compose(new D(c.d)); } catch (e2) {} }); }   // (one that can't be played is left out, the others aren't)
  }
  return doc;
}
// a change to the Dochub made from somewhere other than the Dochub's own editor (a tag's page)
function nHubApply(hd, t = Date.now()) {
  if (!hd.ops.length) return;
  nDoc = nDoc.compose(hd); nPend.push({t, d: hd.ops}); nApplyTimes(nTimes, hd.ops, t); nDirty = true; nSoon();
}
/* Saving sends the whole Dochub, so it goes ONE SAVE AT A TIME: the next one waits for this one to finish (saves piling up
   on each other is what made the database give up with "statement timeout"), and the slower saves are, the longer it waits
   between them. Nothing counts as saved until the site says so: a save that fails keeps everything and tries again by itself. */
let nSaving = null, nQueued = null, nSaveMs = 0, nFails = 0, nLastEdit = 0, nSnipAt = 0, nSnipDue = false;
const nTitles = new Map();   // names typed for tags, not saved yet
const nUnsaved = () => !!(nIdeaQ.size || nPend.length || nDirty || nSaving || nTitles.size || nChDue.size || nInk.size || nPicQ.length);
const nSaveWord = () => nFails ? 'not saved yet, trying again' : nPend.length || nDirty || nIdeaQ.size || nInk.size ? 'saving' : 'saved';
function nFlush(soft) {   // soft: a save while you're still typing
  clearTimeout(nTimer); nTimer = 0;
  const t = nDoc && !nHist && all.find(x => x.id === nId);   // (what's on the page now is noted now, even if the save has to wait)
  if (t && t.tag && !$('nTitle').hidden) { const v = $('nTitle').value.trim() || undefined; if (nTitles.has(t.id) || v !== t.title) nTitles.set(t.id, v); }
  if (t && nId === N_HUB && nQ && !nArch) nHubSync();
  if (nSaving) return nQueued || (nQueued = nSaving.then(() => { nQueued = null; return nFlush(); }));
  nSaving = nSave(soft).catch(() => false).then(ok => {
    nSaving = null;
    if (ok === false && !offline) { nDirty = true; if (!nFails++) flash('Not saved yet: saving failed. Your words are still here, and it keeps trying. Leave this page open.'); }
    else if (ok && nFails) { nFails = 0; flash('Saved'); }
    if (ok !== undefined) { nSide(); nInfo(); }
    if ((nPend.length || nDirty || nSnipDue || nTitles.size || nChDue.size || nIdeaQ.size || nInk.size) && !offline) nSoon(true);
  });
  return nSaving;
}
async function nSave(soft) {   // true: saved, false: failed, undefined: nothing to save
  if (!nDoc || nHist) return;
  if (!nHub()) return;
  const t0 = Date.now(); let did = false;
  if (nDirty || nPend.length) {
    nSnipDue = true; did = true;
    nForeign = false;
    for (let k = 0; ; k++) {   // the Dochub first, only on top of the version this page knows (q-inp-guard.js)
      nDirty = false; const r = await nHubSave(); if (r === true) break;
      if (r === false || k > 4) { nDirty = true; return false; }
      try { const since = Date.now(), f = await nFresh4(); nTake(f, since); } catch (e) { console.warn('INP: could not take in newer writing yet', e); nDirty = true; return false; }   // (saved elsewhere meanwhile: take that in, and save on top of it)
      if (nPend.length === 0) { nDirty = false; break; }
    }
    if (nChDue.size) await nChSave();
    if (nForeign && !nPeerWin()) flash('Took in writing from your other open INP');
  }
  else if (nChDue.size) { did = true; if (!await nChSave()) return false; }
  let rows = []; const own = [...nOwnDirty], names = [...nTitles], ideas = [...nIdeaQ.keys()], inks = nInkRows();
  rows.push(...inks.map(x => x.row));   // drawings (q-inp-draw.js)
  ideas.forEach(id => { const t = all.find(x => x.id === id); if (t) rows.push(t); else nIdeaQ.delete(id); });   // new ideas (q-inp-doc.js)
  names.forEach(([id, title]) => { const t = all.find(x => x.id === id); if (!t) nTitles.delete(id); else rows.push({...t, title, updated: new Date().toISOString()}); });
  // tagged passages: their current wording (and a new version when it changed). They carry every earlier version, so while
  // you're typing they wait for a pause (or half a minute); the words themselves are already in the Dochub's save
  const snips = nSnipDue && !(soft && !own.length && t0 - nLastEdit < 4000 && t0 - nSnipAt < 30000);
  if (snips) { rows.push(...nSnipSync(), ...nMemoLearn()); nSnipDue = false; nSnipAt = t0; }
  if (rows.length) {
    rows = [...new Map(rows.map(r => [r.id, r])).values()];   // (each row once)
    did = true; let ok = false; try { ok = await nUpsert(rows, true); } catch (e) {}
    if (!ok) { own.forEach(id => nOwnDirty.add(id)); if (snips) nSnipDue = true; return false; }
    names.forEach(([id, title]) => { if (nTitles.get(id) === title) nTitles.delete(id); });
    if (ideas.length) { ideas.forEach(id => nIdeaQ.delete(id)); nIdeaKeep(); }
    if (inks.length) nInkDone(inks);
  }
  if (!did) return;
  nSaveMs = Date.now() - t0;
  return true;
}
// saving: one second after a change, even while you keep typing (Google Docs style), and right away when you leave or hide the tab
const nSoon = again => {
  if (!again) nLastEdit = Date.now();
  if (nTimer || nSaving) return;   // (a save that's running looks for more when it's done)
  nTimer = setTimeout(() => { nTimer = 0; nFlush(true); }, nFails ? Math.min(60000, 2000 * 2 ** nFails) : Math.min(15000, Math.max(1000, nSaveMs * 3)));
};
addEventListener('beforeunload', ev => { nNewKeep(); if (nUnsaved() && !offline) { nFlush(); ev.preventDefault(); ev.returnValue = ''; } });   // (unsaved words: the browser asks before leaving)

/* --- every character's time: replay the changes, keeping a time for each character alongside the text --- */
function nApplyTimes(times, ops, t) {   // (t 0: a repair, not writing: its words take the time of the words beside them)
  let i = 0;
  for (const op of ops) {
    if (op.retain != null) i += typeof op.retain === 'number' ? op.retain : 1;
    else if (op.delete != null) times.splice(i, op.delete);
    else if (op.insert != null) { const n = typeof op.insert === 'string' ? op.insert.length : 1, v = t || times[i - 1] || times[i] || Date.now(); times.splice(i, 0, ...Array(n).fill(v)); i += n; }
  }
}

/* --- the page --- */
function renderInp() {
  const el = $('pgInp'); if (!el) return;
  if (!owner) { el.innerHTML = loaded ? '<p class="mute">Log in to use INP.</p>' : ''; return; }
  if (!loaded || !window.Quill) return;
  if (!$('nEditor')) {
    el.innerHTML = `<div class="npage"><nav id="nTabs" aria-label="Open pages"></nav><aside class="nside">
        <input id="nFind" placeholder="Search" autocomplete="off"><div id="nList"></div>
        <button class="nsb nfoot" data-act="nexpall">Export everything</button></aside>
      <section class="nmain"><div class="nbar"><span id="nStat"></span><span id="nOrder"></span><button class="nsb" data-act="ninfo">Details</button></div><div id="nTools"></div>
        <div class="ncol"><div id="nWinBar"></div><div id="nArch" hidden></div>${nDocFrame()}<textarea id="nTitle" rows="1" placeholder="Name it" autocomplete="off" hidden></textarea><div id="nTagHead"></div><div id="nEdHome" hidden></div><div id="nEdWrap"><div id="nDays"></div><div id="nGrips"></div><div id="nBacks"></div><div id="nGripLine" hidden></div><div id="nEditor"></div></div></div></section>
      <aside class="ninfo" id="nInfo" hidden></aside></div><button id="nTop" data-act="ntop" hidden></button><div id="nTagBox" hidden></div><div id="nHov" hidden></div>`;
    if (!document.querySelector('link[href*="quill.bubble"]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://cdn.jsdelivr.net/npm/quill@2.0.3/dist/quill.bubble.css'; document.head.appendChild(l); }
    // the formatting bar only appears over words you select (Quill's "bubble" look), so the page stays clean
    try { const TM = Quill.import('modules/table'); if (TM && !TM.nNoBal) { TM.prototype.listenBalanceCells = function () {}; TM.nNoBal = true; } } catch (e) {}   // (Quill would quietly add cells to rows it thinks are short; that edited tables on its own)
    nQ = new Quill('#nEditor', {theme: 'bubble', placeholder: 'Write.', modules: {toolbar: false, table: true}});   // (formatting: the bar above the writing, nTools)
    pasteClean(nQ, 'inp');   // (public/app.js: pasted text takes INP's own look)
    nTblGuard(); nToolsInit(); nTblAddInit(); nTblSizeInit(); nFxInit(); nDrawInit();
    nQ.on('text-change', (d, old, src) => {
      if (src === 'user' && !nHist && nTblTorn(d, old)) return;
      if (src === 'user' && nQ.history.ignoreChange) nTblMetaUndo();
      nDecor(); if (src === 'user') { setTimeout(nHintSee); setTimeout(nNewPlace); }
      if (src !== 'user' || nHist || !nId || !nDoc) return;
      const t = Date.now();
      const od = nDoc, ot = nTimes.slice();   // (the graveyard looks at what each change took away)
      if (nId === N_HUB) { const hd = nWin.a ? new (nDelta())().retain(nWin.a).concat(d) : d; nGraveSee(hd, od, ot); nDoc = nDoc.compose(hd); nPend.push({t, d: hd.ops}); nApplyTimes(nTimes, hd.ops, t); nKeepSnips(d, old); }   // (the editor shows part of the Dochub, from nWin.a)
      else { const hd = nViewChange(d, old); if (!hd) return; nGraveSee(hd, od, ot); nPend.push({t, d: hd.ops}); nApplyTimes(nTimes, hd.ops, t); }   // (a tag's page: the same change, made to the Dochub)
      nDirty = true;
      const m = Math.floor(t / 6e4); if (m !== nLastMin) { nLastMin = m; const h = nHub(); if (h) h.mins = (h.mins || 0) + 1; }   // a minute you were writing in
      nSoon(); nWriteTick();
    });
    nQ.on('selection-change', r => { nGraveMoved(r); if (nHint) nHintSee(); if (r) { nCursor(r.index); nHere(r.index); if (nView && nView.nextLvl != null) nDecor(); if (!r.length && nQ.hasFocus() && !nTB && !nPk) nIdeaSee(r.index); } nLvPlace(); });
    nQ.root.addEventListener('focus', () => setTimeout(nLvPlace));
    nLineInit();
    nQ.root.addEventListener('keydown', nTabKey, true);   // Shift+Enter: take the hint, or tag the selected words; Tab / Shift+Tab: indent
    $('nTitle').addEventListener('keydown', nTabKey, true);   // Shift+Enter with part of a tag's name selected: put it inside another tag
    $('nTitle').addEventListener('input', () => { nDirty = true; nSoon(); });
    $('nFind').addEventListener('input', () => { nQ0 = $('nFind').value; nSide(); });
  }
  // opening INP: the Dochub, at the end (made the first time)
  if (!nHub()) { nHubEnsure().then(() => { if (page === 'inp' && nHub()) renderInp(); }); return; }
  if (!nDoc) { nLoadHub(); nIdeaBack(); setTimeout(nYetUntagged, 4000); setTimeout(nGraveLate, 1500); nMendSoon(); }
  nMetaClean();
  const want = focus && (N_VIEW[focus] || all.some(x => x.id === focus && x.kind === 'note' && x.tag)) ? focus : focus === 'timeline' ? N_HUB : N_DOC;
  if (focus && want === N_DOC) history.replaceState(null, '', '/inp' + (PANE ? '?pane' : ''));
  if (want !== nPg) { nOpen(want); setTimeout(nLand); }
  else if (nJump) setTimeout(nLand);
  nSide(); nInfo(); nOffBar();
  if (nDocOn()) nDocDraw();
  if (!PANE && !nSp && !nSpTried) { nSpTried = true; let s = null; try { s = JSON.parse(localStorage.getItem('nSplit') || 'null'); } catch (e) {} if (s && s.id && innerWidth >= 900 && (s.id === N_DOC || nPgThere(s.id))) nSplitOpen(s.id); }   // (the page that was beside this one last time)
}
let nSpTried = false;
const nWere = new Map();   // where you were on each page: {y, sel}
function nOpen(id) {
  if (nHist) nHistOff();
  if (nPg !== id) { nNewKeep(); if (nView) nLnDrop(nView.tag); nLnDrop(nNewIn); if (nDocOn()) nNewDraft = $('nNew').value; nNewIn = nNewAt = null; $('nNew').value = id === N_DOC ? nNewDraft : ''; nNewHi = -1; $('nNewS').hidden = true; if (nBackTo && nBackTo.id !== id) nBackTo = null; }
  if (nPg && nPg !== id) { nWere.set(nPg, {y: scrollY, sel: !nInId && !nNavOn() && nQ.getSelection()}); nGraveNow(); nFlush(); }   // leaving a page: save it (and words deleted there are buried)
  nHintOff(); nInId = null; nInPark(); nTabSee(id, nPg); nPg = id; if (PANE) window.parent.nPaneIs(id);
  document.querySelector('.npage').dataset.pg = N_VIEW[id] ? id : id === N_DOC ? 'doc' : id === N_HUB ? 'time' : 'tag'; $('nOut').hidden = id !== N_DOC; $('nEdWrap').hidden = nNavOn();
  if (N_VIEW[id]) { nId = id; nView = null; nHovHide(); nPickClose(false); nArch = id; $('nArch').hidden = false; $('nTop').hidden = true; $('nTitle').hidden = true; nTagHead(); nWinBar(); N_VIEW[id].draw(); nToolsNow(); nOrderBar(); nTabsDraw(); return; }   // (Map, Calendar, LifeLedger, Words)
  if (id === N_DOC) { nId = N_DOC; nView = null; nHovHide(); nArchOff(); nPickClose(false); $('nTitle').hidden = true; nTagHead(); nWinBar(); nDocDraw(); nToolsNow(); nOrderBar(); nTabsDraw(); return; }
  nId = id; nDelArm = ''; nHovHide(); nArchOff(); nPickClose(false);
  const n = all.find(x => x.id === id);
  $('nTitle').hidden = !n.tag; $('nTitle').value = n.tag ? n.title || '' : ''; nTitleFit();
  nQ.enable(!offline);   // (offline: read-only)
  nFresh = new Set();
  if (n.hub) { nView = null; nWinShow(nWinTail()); }
  else nViewBuild();
  nQ.history.clear(); nTagHead(); nWinBar(); nDecor(); nTabsDraw(); setTimeout(nTitleFit);
}
function nCursor(i) {
  const c = $('nAt'); if (!c) return;
  const h = nId === N_HUB ? i + nWin.a : nViewToHub(i), t = h == null ? null : nTimes[Math.max(0, h - 1)];
  c.textContent = t ? nWhen(t) : '';
}
// Details: the Dochub's numbers and history, or the tag's
let nShowInfo = false;
function nInfo() {
  const box = $('nInfo'); if (!box) return;
  const n = all.find(x => x.id === nId), st = $('nStat');
  if (st) st.textContent = nNavOn() && !nInId ? `${nTags().length} pages · ${((nHub() || {}).words || 0).toLocaleString()} words · ${nSaveWord()}${nBkText()}` : !n ? '' : n.hub ? `${n.words || 0} words${n.mins ? ' · ' + dur(n.mins) + ' writing' : ''} · ${nSaveWord()}${nBkText()}`
    : `${nCount(n.id)} passage${nCount(n.id) === 1 ? '' : 's'} · ${nSaveWord()}${nBkText()}`;
  nOrderBar();
  box.hidden = !nShowInfo || !n; document.querySelector('.npage').classList.toggle('withinfo', nShowInfo && !!n);
  if (!n) { box.innerHTML = ''; return; }
  const ch = n.hub ? nChanges(N_HUB) : [];
  box.innerHTML = `<h4 class="qh">${n.hub ? 'THE DOCHUB' : 'THIS TAG'}</h4>
    <p class="qsmall">${n.hub ? `Started ${nWhen(n.created)}<br>Last written ${nWhen(n.updated || n.created)}<br>${n.words || 0} words · ${dur(n.mins || 0)} writing · ${(ch.length + nPend.length).toLocaleString()} changes`
      : `Made ${nWhen(n.created)}<br>Level ${nLevel(n)}${n.level ? ' (set by hand)' : ''} · ${nCount(n.id)} passages`}</p>
    <p class="qsmall"><span class="mute">Where your cursor is, written</span><br><b id="nAt"></b></p><div id="nHere"></div>
    ${nDocTagsHtml(n)}
    ${n.hub ? `<h4 class="qh">HISTORY</h4>
    ${ch.length ? `<input type="range" id="nHist" min="0" max="${ch.length}" value="${nHist ? nHist.i : ch.length}"><p class="qsmall" id="nHistAt">${nHist ? nWhen(nChT(ch, nHist.i) || n.created) : 'Now'}</p>
      ${nHist ? `<div class="xlbtns"><button class="go" data-act="nrestore">RESTORE THIS VERSION</button><button class="go2" data-act="nnow">BACK TO NOW</button></div>` : '<p class="mute qsmall">Drag to play the Dochub back through time.</p>'}` : '<p class="mute qsmall">Its history starts with your first change.</p>'}` : ''}
    <div class="xlbtns qlinks"><button class="link" data-act="nexp">Export (.md)</button>${n.hub ? '' : `<button class="link qdel" data-act="ndel">${nDelArm === n.id ? 'Tap again to delete the tag' : 'Delete the tag'}</button>`}</div>`;
  const r = $('nHist'); if (r) r.addEventListener('input', () => nHistAt(+r.value));
}
// play the Dochub back to just after change i (0 = before anything was written)
async function nHistAt(i) {
  if ((nPend.length || nDirty) && !nHist) await nFlush();
  const ch = nChanges(N_HUB), D = nDelta();
  if (i >= ch.length) return nHistOff();
  const d = nPlayed(new D([{insert: '\n'}]), ch.slice(0, i));
  if (!nHist) nHist = {now: nQ.getContents()};
  nHist.i = i; nHist.d = d;
  nQ.setContents(d, 'silent'); nQ.disable(); nDecor();
  $('nHistAt').textContent = i ? nWhen(nChT(ch, i) || nHub().created) : 'Before the first word';
  if (!document.querySelector('[data-act="nrestore"]')) nInfo();
}
function nHistOff() { if (!nHist) return; nQ.setContents(nHist.now, 'silent'); nQ.enable(!offline); nHist = null; nInfo(); nDecor(); }

/* --- Markdown, straight from the document --- */
function nDeltaMd(ops) {
  const out = []; let line = '', n = 0;
  const wrap = (s, a) => !a ? s : a.bold ? `**${a.italic ? `*${s}*` : s}**` : a.italic ? `*${s}*` : a.strike ? `~~${s}~~` : a.link ? `[${s}](${a.link})` : s;
  ops.forEach(o => {
    if (typeof o.insert !== 'string') { if (nPic(o)) line += '[Picture]'; return; }
    o.insert.split('\n').forEach((p, k, l) => {
      if (p) line += wrap(p, o.attributes);
      if (k < l.length - 1) { const a = o.attributes || {};
        n = a.list === 'ordered' ? n + 1 : 0;
        out.push(a.header ? '#'.repeat(a.header) + ' ' + line : a.blockquote ? '> ' + line : a.list === 'bullet' ? '- ' + line : a.list === 'ordered' ? `${n}. ${line}` : line);
        line = ''; }
    });
  });
  if (line) out.push(line);
  return out.join('\n\n').replace(/\n{3,}/g, '\n\n');
}
const nSaveFile = (name, text) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], {type: 'text/markdown'})); a.download = name.replace(/[\\/:*?"<>|]+/g, '-') + '.md'; document.body.appendChild(a); a.click(); a.remove(); };
const nHubMd = () => `# Dochub\n\nStarted ${nWhen(nHub().created)}, last written ${nWhen(nHub().updated || nHub().created)}\n\n${nDeltaMd(nDoc.ops)}\n`;
function nTagMd(t, depth = 1, seen = new Set()) {
  if (seen.has(t.id)) return ''; seen = new Set([...seen, t.id]);
  return `${'#'.repeat(Math.min(6, depth))} ${nTagName(t)}\n\nLevel ${nLevel(t)}\n\n` + nItems(t).map(it => it.k ? nTagMd(it.k, depth + 1, seen) : nDeltaMd(nSnipDoc(it.s).ops)).join('\n\n') + '\n';
}

/* --- clicks --- */
document.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-act^="n"]'); if (!b || page !== 'inp') return;
  const a = b.dataset.act, v = b.dataset.v;
  if (a === 'ninfo') { nShowInfo = !nShowInfo; return nInfo(); }
  if (!['nnewtag', 'nopen', 'nrestore', 'nnow', 'nexp', 'nexpall', 'ndel'].includes(a)) return;
  if (a === 'nnewtag') { await nFlush(); const t = await nMakeTag(''); if (t) { nav('/inp/' + t.id); setTimeout(() => $('nTitle').focus()); } }
  else if (a === 'nopen' && v === N_HUB && nId === N_HUB) { await nFlush(); nArchOff(); nWinShow(nWinTail()); nWinBar(); nLand(); }
  else if (a === 'nopen') { await nFlush(); nArchOff(); nav(nPath(v)); }
  else if (a === 'nnow') nHistOff();
  else if (a === 'nrestore') {   // the old version comes back as a new change, so the history keeps everything
    const back = nHist.d; nQ.enable(!offline); nHist = null;
    nHubApply(nDoc.diff(back)); nWinShow(nWinTail()); nWinBar(); flash('Restored that version'); nFlush().then(nInfo);
  }
  else if (a === 'nexp') { await nFlush(); const n = all.find(x => x.id === nId); if (n) nSaveFile(n.hub ? 'Dochub ' + qToday() : nTagName(n), n.hub ? nHubMd() : nTagMd(n)); }
  else if (a === 'nexpall') { await nFlush(); nSaveFile('INP ' + qToday(), [nHubMd(), ...nTags().map(t => nTagMd(t))].join('\n\n---\n\n')); }
  else if (a === 'ndel') {
    if (nDelArm !== nId) { nDelArm = nId; nInfo(); setTimeout(() => { nDelArm = ''; nInfo(); }, 4000); return; }
    const id = nId, was = all.find(x => x.id === id); if (!was || !was.tag) return;
    await nUpsert(nTagGone(id));   // it comes off its passages and out of other tags; the words stay in the Dochub
    nId = null; await qDel([id, ...nChunks(id).map(c => c.id)], 'Deleted the tag'); nav('/inp');
  }
});
// leaving the page or the tab: save what's waiting
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && (nUnsaved() || nSnipDue)) nFlush(); });
addEventListener('pagehide', () => { nNewKeep(); if (nUnsaved() || nSnipDue) nFlush(); });

/* --- the formatting bar: always above the writing, like a word processor's (headings, bold..., lists, quote, link, tables) --- */
const N_ICON = {
  bullet: '<svg width="16" height="16" viewBox="0 0 16 16"><circle cx="3" cy="4" r="1.3" fill="currentColor"/><circle cx="3" cy="8" r="1.3" fill="currentColor"/><circle cx="3" cy="12" r="1.3" fill="currentColor"/><path d="M6.5 4h7M6.5 8h7M6.5 12h7" stroke="currentColor" stroke-width="1.4"/></svg>',
  ordered: '<svg width="16" height="16" viewBox="0 0 16 16"><text x="0.5" y="6" font-size="5.5" fill="currentColor" font-family="sans-serif">1</text><text x="0.5" y="13.5" font-size="5.5" fill="currentColor" font-family="sans-serif">2</text><path d="M6.5 4h7M6.5 11.5h7" stroke="currentColor" stroke-width="1.4"/></svg>',
  check: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="1.5" y="2.5" width="4" height="4"/><path d="M2.3 11.2l1.2 1.2 2-2.4M8 4.5h6M8 11.5h6"/></svg>',
  outdent: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M2 3h12M7 6.5h7M7 10h7M2 13.5h12M4.5 6.5L2 8.3l2.5 1.7"/></svg>',
  indent: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M2 3h12M7 6.5h7M7 10h7M2 13.5h12M2 6.5l2.5 1.8L2 10"/></svg>',
  quote: '<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path d="M2 9.5C2 6.5 3.5 4.5 6 4v1.6C4.8 6 4.2 7 4.1 8H6v4H2zM9 9.5C9 6.5 10.5 4.5 13 4v1.6c-1.2.4-1.8 1.4-1.9 2.4H13v4H9z"/></svg>',
  link: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M6.8 9.2a2.8 2.8 0 004 0l2.3-2.3a2.8 2.8 0 00-4-4L8 4M9.2 6.8a2.8 2.8 0 00-4 0L2.9 9.1a2.8 2.8 0 004 4L8 12"/></svg>',
  table: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><rect x="1.5" y="2.5" width="13" height="11"/><path d="M1.5 6.2h13M1.5 9.8h13M5.8 2.5v11M10.2 2.5v11"/></svg>',
  draw: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><path d="M2.5 13.5l.8-3.2 7.6-7.6a1.3 1.3 0 011.8 0l.6.6a1.3 1.3 0 010 1.8l-7.6 7.6zM9.7 3.9l2.4 2.4"/></svg>',
  pic: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"><rect x="1.5" y="2.5" width="13" height="11"/><circle cx="5.2" cy="6" r="1.2"/><path d="M2 12l3.6-3.4 2.4 2.2 2.8-3.4 3.4 4"/></svg>',
  clean: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M3 3.5h9M7.5 3.5L5.5 13M10 10l4 4M14 10l-4 4"/></svg>'
};
function nToolsInit() {
  const b = (v, k, label, title) => `<button class="ntb" data-act="nfmt" data-v="${v}"${k != null ? ` data-k="${k}"` : ''} title="${title}" aria-label="${title}">${label}</button>`;
  $('nTools').innerHTML = `<div class="ntools">
    <select id="nStyle" title="Text style" aria-label="Text style"><option value="">Normal text</option><option value="1">Heading 1</option><option value="2">Heading 2</option><option value="3">Heading 3</option></select>
    <i class="ntsep"></i>${b('bold', null, '<b>B</b>', 'Bold')}${b('italic', null, '<i>I</i>', 'Italic')}${b('underline', null, '<u>U</u>', 'Underline')}${b('strike', null, '<s>S</s>', 'Strikethrough')}
    <i class="ntsep"></i>${b('list', 'bullet', N_ICON.bullet, 'Bulleted list')}${b('list', 'ordered', N_ICON.ordered, 'Numbered list')}${b('list', 'check', N_ICON.check, 'Checklist')}${b('indent', '-1', N_ICON.outdent, 'Less indent')}${b('indent', '+1', N_ICON.indent, 'More indent')}
    <i class="ntsep"></i>${b('blockquote', null, N_ICON.quote, 'Quote')}${b('link', null, N_ICON.link, 'Link')}<button class="ntb ntbtag" data-act="npick" title="Tag (Shift+Enter)" aria-label="Tag">Tag</button>${b('table', null, N_ICON.table, 'Insert a table')}<button class="ntb" data-act="ndraw" title="Draw" aria-label="Draw">${N_ICON.draw}</button><button class="ntb" data-act="npicin" title="Insert a picture" aria-label="Insert a picture">${N_ICON.pic}</button>${b('clean', null, N_ICON.clean, 'Clear formatting')}
  </div><div class="ntools ntable" id="nTblBar" hidden><small>Table</small>${b('trow', 'above', 'Row above', 'Add a row above')}${b('trow', 'below', 'Row below', 'Add a row below')}${b('tcol', 'left', 'Column left', 'Add a column to the left')}${b('tcol', 'right', 'Column right', 'Add a column to the right')}<i class="ntsep"></i>${b('tdel', 'row', 'Delete row', 'Delete this row')}${b('tdel', 'col', 'Delete column', 'Delete this column')}${b('tdel', 'table', 'Delete table', 'Delete the table')}<i class="ntsep"></i><button class="ntb" data-act="ncalc" data-k="drop" title="Make this column a dropdown (or ordinary again)">Dropdown column</button><button class="ntb" data-act="ncalc" data-k="total" title="A row of totals at the bottom">Total row</button><small class="nfxh">=SUM(B2:B9), =B2*3</small></div>`;
  $('nTools').addEventListener('mousedown', ev => { if (ev.target.closest('button')) ev.preventDefault(); });   // (keeps your place in the writing)
  $('nStyle').addEventListener('change', ev => { const r = nQ.getSelection(true); nQ.formatLine(r.index, r.length, 'header', +ev.target.value || false, 'user'); nQ.focus(); nToolsNow(); });
  nQ.on('editor-change', () => nToolsNow());
}
function nToolsNow() {
  const box = $('nTools'); if (!box || !nQ) return;
  box.hidden = !!(nHist || nArch);
  const r = nQ.getSelection(); if (!r) return;
  const f = nQ.getFormat(r);
  box.querySelectorAll('.ntb[data-act="nfmt"]').forEach(x => { const v = x.dataset.v, k = x.dataset.k; x.classList.toggle('on', v === 'list' ? f.list === k : ['bold', 'italic', 'underline', 'strike', 'blockquote', 'link'].includes(v) && !!f[v]); });
  $('nStyle').value = f.header ? String(f.header) : '';
  const tb = nQ.getModule('table'), [t] = tb ? tb.getTable(r) : [null]; $('nTblBar').hidden = !t;
}
function nTblNew() {   // a table on a line of its own (never swallowing the line you're on)
  const r = nQ.getSelection(true), tb = nQ.getModule('table'); if (tb.getTable(r)[0]) return;
  const [ln, off] = nQ.getLine(r.index); let at = r.index;
  if (ln && ln.length() > 1) { at = r.index - off + ln.length() - 1; nQ.insertText(at, '\n', 'user'); at += 1; nQ.formatLine(at, 1, {list: false, header: false, blockquote: false, indent: false}, 'user'); }
  nQ.setSelection(at, 0, 'silent'); tb.insertTable(3, 3); nQ.setSelection(at, 0, 'silent');
}
const nOnNew = () => nIdeas() && document.activeElement === $('nNew');   // (on the new line of a Level 3 or more: what's put there is a Level 2)
document.addEventListener('click', ev => {
  const x = ev.target.closest('[data-act="nfmt"]'); if (!x || page !== 'inp' || !nQ || nHist) return;
  if (x.dataset.v === 'table' && nOnNew()) return nNewThing('table');
  const v = x.dataset.v, k = x.dataset.k, r = nQ.getSelection(true), f = nQ.getFormat(r), tb = nQ.getModule('table');
  if (['bold', 'italic', 'underline', 'strike'].includes(v)) nQ.format(v, !f[v], 'user');
  else if (v === 'list') nQ.format('list', f.list === k ? false : k, 'user');
  else if (v === 'blockquote') nQ.format('blockquote', !f.blockquote, 'user');
  else if (v === 'indent') nQ.format('indent', k, 'user');
  else if (v === 'link') { if (f.link) nQ.format('link', false, 'user'); else { const u = prompt('Link to'); if (u) { if (!r.length) { nQ.insertText(r.index, u, {link: u}, 'user'); } else nQ.format('link', /^[a-z]+:/i.test(u) ? u : 'https://' + u, 'user'); } } }
  else if (v === 'clean') { if (r.length) nQ.removeFormat(r.index, r.length, 'user'); else nQ.formatLine(r.index, 1, {header: false, list: false, blockquote: false, indent: false}, 'user'); }
  else if (v === 'table') nTblNew();
  else if (v === 'trow') k === 'above' ? tb.insertRowAbove() : tb.insertRowBelow();
  else if (v === 'tcol') k === 'left' ? tb.insertColumnLeft() : tb.insertColumnRight();
  else if (v === 'tdel') k === 'row' ? tb.deleteRow() : k === 'col' ? tb.deleteColumn() : tb.deleteTable();
  nQ.focus(); nToolsNow();
});
/* --- Tables, quickly: a faint + along a table's right edge adds a column at the end, one along its bottom adds a row;
       Tab moves to the next cell (and from the last cell starts a new row), Shift+Tab goes back. --- */
let nTblT = null, nTblHT = 0;
function nTblAddInit() {
  const h = document.createElement('div'); h.id = 'nTblAdd'; h.hidden = true;
  h.innerHTML = '<button class="ntadd ntaddc" data-act="ntadd" data-k="col" title="Add a column" aria-label="Add a column">+</button><button class="ntadd ntaddr" data-act="ntadd" data-k="row" title="Add a row" aria-label="Add a row">+</button>';
  document.body.appendChild(h);
  h.addEventListener('mousedown', ev => ev.preventDefault());   // (keeps your place in the writing)
  h.addEventListener('mouseenter', () => clearTimeout(nTblHT));
  h.addEventListener('mouseleave', nTblHide);
  nQ.root.addEventListener('mousemove', ev => { const t = ev.target.closest && ev.target.closest('table'); if (t && !nHist && !t.closest('.ntref')) nTblShow(t); else nTblHide(); });
  nQ.root.addEventListener('mouseleave', nTblHide);
  nQ.on('editor-change', () => { if (nTblT) { if (nTblT.isConnected) nTblShow(nTblT); else { nTblT = null; h.hidden = true; } } });
}
function nTblShow(t) {
  clearTimeout(nTblHT); nTblT = t;
  const h = $('nTblAdd'), b = t.getBoundingClientRect();
  Object.assign(h.style, {left: b.left + scrollX + 'px', top: b.top + scrollY + 'px', width: b.width + 'px', height: b.height + 'px'}); h.hidden = false;
}
function nTblHide() { clearTimeout(nTblHT); nTblHT = setTimeout(() => { const h = $('nTblAdd'); if (h) h.hidden = true; nTblT = null; }, 300); }
const nTblCellAt = td => { const c = Quill.find(td); return c ? nQ.getIndex(c) + c.length() - 1 : null; };   // the end of a cell's writing
function nTblEnd(t, k) {   // a row at the bottom, or a column at the right; the cursor goes into the new cell
  const tb = nQ.getModule('table'), rows = t.rows, last = rows[rows.length - 1], at = nTblCellAt(last.cells[last.cells.length - 1]);
  if (at == null) return;
  nQ.setSelection(at, 0, 'silent');
  k === 'row' ? tb.insertRowBelow() : tb.insertColumnRight();
  const [tbl] = tb.getTable(nQ.getSelection(true)); if (!tbl) return;
  const R = tbl.domNode.rows, td = k === 'row' ? R[R.length - 1].cells[0] : R[0].cells[R[0].cells.length - 1];
  const i = nTblCellAt(td); if (i != null) nQ.setSelection(i, 0, 'user');
  nQ.focus(); nToolsNow();
}
function nTblTab(t, c, back) {
  const tds = [...t.domNode.querySelectorAll('td')], j = tds.indexOf(c.domNode) + (back ? -1 : 1);
  if (j < 0) return;
  if (j >= tds.length) return nTblEnd(t.domNode, 'row');
  const i = nTblCellAt(tds[j]); if (i != null) nQ.setSelection(i, 0, 'user');
}
/* --- Tables: drag a line between columns to change their widths, or a row's bottom line to change its height.
       Sizes are kept on the Dochub (tbl: {w: {row id: [% per column]}, h: {row id: px}}) and drawn with a style sheet,
       so the writing itself never changes. Widths sit under every row id of the table, so they survive rows coming and going. --- */
let nTD = null;
const nTW = () => { const h = nHub(); return h ? (h.tbl = h.tbl || {w: {}, h: {}}) : {w: {}, h: {}}; };
function nTblCss() {
  const t = nTW(), st = $('nTblCss') || document.head.appendChild(Object.assign(document.createElement('style'), {id: 'nTblCss'})), q = id => CSS.escape(id);
  let css = '';
  Object.entries(t.w).forEach(([id, ws]) => ws.forEach((w, j) => { css += `#nEditor tr:first-child>td[data-row="${q(id)}"]:nth-child(${j + 1}){width:${w.toFixed(2)}%}`; }));
  Object.entries(t.h).forEach(([id, px]) => { css += `#nEditor td[data-row="${q(id)}"]{height:${px}px}`; });
  st.textContent = css;
}
function nTblEdge(ev) {   // the mouse on a line between columns or under a row
  const td = ev.target.closest && ev.target.closest('#nEditor td'); if (!td || td.closest('.ntref')) return null;
  const r = td.getBoundingClientRect(), tr = td.parentElement, tb = td.closest('table'), j = [...tr.children].indexOf(td), E = 6;
  if (r.right - ev.clientX <= E && td.nextElementSibling) return {k: 'col', tb, j};
  if (ev.clientX - r.left <= E && td.previousElementSibling) return {k: 'col', tb, j: j - 1};
  if (r.bottom - ev.clientY <= E) return {k: 'row', tb, tr};
  if (ev.clientY - r.top <= E && tr.previousElementSibling) return {k: 'row', tb, tr: tr.previousElementSibling};
  return null;
}
const nTblCur = k => { document.documentElement.classList.toggle('ncolrs', k === 'col'); document.documentElement.classList.toggle('nrowrs', k === 'row'); };
function nTblSizeInit() {
  nTblCss();
  nQ.root.addEventListener('mousemove', ev => { if (!nTD) { const e = nHist ? null : nTblEdge(ev); nTblCur(e && e.k); } });
  nQ.root.addEventListener('mouseleave', () => { if (!nTD) nTblCur(null); });
  nQ.root.addEventListener('mousedown', ev => {
    const e = !nHist && ev.button === 0 && nTblEdge(ev); if (!e) return;
    ev.preventDefault(); ev.stopPropagation();
    if (e.k === 'col') nTD = {...e, x: ev.clientX, ws: [...e.tb.rows[0].cells].map(c => c.getBoundingClientRect().width)};
    else nTD = {...e, y: ev.clientY, h0: e.tr.getBoundingClientRect().height};
  }, true);
  document.addEventListener('mousemove', ev => {
    if (!nTD) return; ev.preventDefault();
    const t = nTW();
    if (nTD.k === 'col') {
      const ws = [...nTD.ws], j = nTD.j, m = 48, dx = Math.max(m - ws[j], Math.min(ws[j + 1] - m, ev.clientX - nTD.x));
      ws[j] += dx; ws[j + 1] -= dx; const sum = ws.reduce((a, b) => a + b, 0), pct = ws.map(w => w / sum * 100);
      [...nTD.tb.rows].forEach(r => { const id = r.cells[0] && r.cells[0].dataset.row; if (id) t.w[id] = pct; });
    } else { const id = nTD.tr.cells[0] && nTD.tr.cells[0].dataset.row; if (id) t.h[id] = Math.max(24, Math.round(nTD.h0 + ev.clientY - nTD.y)); }
    nTblCss(); if (nTblT) nTblShow(nTblT);
  });
  document.addEventListener('mouseup', () => { if (!nTD) return; if (nTD.tb.rows[0]) nTblMetaDrop(nTD.tb); nTD = null; nTblCur(null); nDirty = true; nSoon(); });
}
document.addEventListener('click', ev => {
  const x = ev.target.closest('[data-act="ntadd"]'); if (!x || page !== 'inp' || !nQ || !nTblT || nHist) return;
  nTblEnd(nTblT, x.dataset.k);
});
