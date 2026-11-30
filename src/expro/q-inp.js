/* ===== INP (INPERIENCE): your private writing. Step 1 of docs/JAWANSB.COM V_0.0.5.md.
   - Everything is written in the DOCHUB, one endless page (q-inp-hub.js); tags are pages too (q-inp-tags.js).
     Search finds words anywhere.
   - EVERY CHANGE IS KEPT, with the time it happened (to the millisecond), so every character knows when it was written
     (put the cursor anywhere: the side says when), and the whole document can be played back to any moment
     (HISTORY: drag through time, then restore that version if you like; restoring is itself a change, so nothing is lost).
   - Saves as you type. Export any document, or everything, as Markdown.
   Saved: {kind "note", title, cur (the document now), html, text, words, mins (minutes you were typing), created, updated}
   and its changes in chunks {kind "notechg", note, seq, ops: [{t: time, d: the change}]}, about 500 changes a chunk. --- */

let nQ = null, nId = null, nPend = [], nChunk = null, nTimer = 0, nTimes = [], nHist = null, nLastMin = 0, nQ0 = '', nDelArm = '';
const N_CHUNK = 500;
const nNotes = () => all.filter(x => x.kind === 'note' && !x.tag && !x.hub && !x.poured).sort((a, b) => (b.updated || '').localeCompare(a.updated || ''));
const nChunks = id => all.filter(x => x.kind === 'notechg' && x.note === id).sort((a, b) => a.seq - b.seq);
const nChanges = id => nChunks(id).flatMap(c => c.ops || []);
const nWhen = t => new Date(t).toLocaleString([], {weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit'});
const nDelta = () => Quill.import('delta');

/* --- saving straight to the database, without reloading the whole site each time (it happens every few seconds) --- */
async function nUpsert(rows) {
  const {error} = await sb.from('items').upsert(rows.map(row));
  if (error) { flash('INP could not save: ' + error.message); return false; }
  rows.forEach(r => { const i = all.findIndex(x => x.id === r.id); if (i >= 0) all[i] = r; else all.push(r); });
  return true;
}
async function nFlush() {
  clearTimeout(nTimer); if (!nId || !nQ || nHist) return;
  const n = all.find(x => x.id === nId); if (!n) return;
  const title = ($('nTitle') || {}).value || '', text = nQ.getText().trim();
  const rows = [{...n, title: title.trim() || undefined, cur: nQ.getContents().ops, html: nQ.root.innerHTML, text, words: text ? text.split(/\s+/).length : 0, updated: new Date().toISOString(), mins: n.mins || 0}];
  if (nPend.length) {
    const ch = nChunk && nChunk.note === nId && (nChunk.ops.length + nPend.length) <= N_CHUNK ? nChunk : {id: `nc-${nId}-${(nChunks(nId).pop() || {seq: -1}).seq + 1}`, kind: 'notechg', is_public: false, note: nId, seq: (nChunks(nId).pop() || {seq: -1}).seq + 1, ops: []};
    nChunk = {...ch, ops: [...ch.ops, ...nPend]}; nPend = [];
    rows.push(nChunk);
  }
  rows.push(...nSnipSync());   // tagged passages: their current wording (and a new version when it changed)
  if (await nUpsert(rows)) { nSide(); nTagView(); nInfo(); }
}
const nSoon = () => { clearTimeout(nTimer); nTimer = setTimeout(nFlush, 1500); };

/* --- every character's time: replay the changes, keeping a time for each character alongside the text --- */
function nApplyTimes(times, ops, t) {
  let i = 0;
  for (const op of ops) {
    if (op.retain != null) i += op.retain;
    else if (op.delete != null) times.splice(i, op.delete);
    else if (op.insert != null) { const n = typeof op.insert === 'string' ? op.insert.length : 1; times.splice(i, 0, ...Array(n).fill(t)); i += n; }
  }
}

/* --- the page --- */
function renderInp() {
  const el = $('pgInp'); if (!el) return;
  if (!owner) { el.innerHTML = loaded ? '<p class="mute">Log in to use INP.</p>' : ''; return; }
  if (!loaded || !window.Quill) return;
  if (!$('nEditor')) {
    el.innerHTML = `<div class="npage"><aside class="nside">
        <input id="nFind" placeholder="Search" autocomplete="off"><div id="nList"></div>
        <button class="nsb nfoot" data-act="nexpall">Export everything</button></aside>
      <section class="nmain"><div class="nbar"><span id="nStat"></span><button class="nsb" data-act="ninfo">Details</button></div>
        <div class="ncol"><input id="nTitle" placeholder="Name this tag" autocomplete="off" hidden><div id="nTagHead"></div><div id="nEdWrap"><div id="nDays"></div><div id="nEditor"></div></div><div id="nTagView"></div></div></section>
      <aside class="ninfo" id="nInfo" hidden></aside></div><div id="nTagBox" hidden></div>`;
    if (!document.querySelector('link[href*="quill.bubble"]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://cdn.jsdelivr.net/npm/quill@2.0.3/dist/quill.bubble.css'; document.head.appendChild(l); }
    // the formatting bar only appears over words you select (Quill's "bubble" look), so the page stays clean
    nQ = new Quill('#nEditor', {theme: 'bubble', placeholder: 'Write.', modules: {toolbar: [['bold', 'italic', 'underline', 'strike'], [{header: 1}, {header: 2}], ['blockquote', 'link'], [{list: 'bullet'}, {list: 'ordered'}]]}});
    nQ.on('text-change', (d, old, src) => {
      nDays();
      if (src !== 'user' || nHist || !nId) return;
      const t = Date.now(); nPend.push({t, d: d.ops}); nApplyTimes(nTimes, d.ops, t); nKeepSnips(d, old);
      const m = Math.floor(t / 6e4); if (m !== nLastMin) { nLastMin = m; const n = all.find(x => x.id === nId); if (n) n.mins = (n.mins || 0) + 1; }   // a minute you were typing in
      nSoon();
    });
    nQ.on('selection-change', r => { if (r) { nCursor(r.index); nHere(r.index); } });
    nQ.root.addEventListener('keydown', nTabKey, true);   // Tab with words selected: tag them (before the editor's own Tab)
    $('nTitle').addEventListener('keydown', nTabKey, true);   // Tab with part of the title selected: tag the whole page
    $('nTitle').addEventListener('input', nSoon);
    $('nFind').addEventListener('input', () => { nQ0 = $('nFind').value; nSide(); });
  }
  // opening INP: the Dochub, at the end (made the first time, from the pages written before it)
  if (!nHub()) { nHubEnsure().then(() => { if (page === 'inp') renderInp(); }); return; }
  const want = focus && all.some(x => x.id === focus && x.kind === 'note' && !x.poured) ? focus : N_HUB;
  if (focus && want !== focus) history.replaceState(null, '', '/inp');
  if (want !== nId) { nOpen(want); setTimeout(nLand); if (want === N_HUB && !nHub().html) nFlush(); }
  else if (nJump) setTimeout(nLand);
  nSide(); nInfo(); nTagView();
}
// the sidebar: the Dochub, then the tags (or, while searching, what was found)
function nSide() {
  const box = $('nList'); if (!box) return;
  const q = key(nQ0.trim());
  box.innerHTML = `<button class="nrow nhubrow${nId === N_HUB ? ' on' : ''}" data-act="nopen" data-v="${N_HUB}"><span>Dochub</span><small>${esc(nLvlLabel(1))}</small></button>` + (q ? nFindHtml(q) : nTagsHtml());
}
function nOpen(id) {
  if (nId && nId !== id) nFlush();   // leaving a page: save it
  nId = id; nHist = null; nPend = []; nChunk = null; nDelArm = '';
  const n = all.find(x => x.id === id), has = !!n;
  $('nTitle').hidden = !has || !n.tag; $('nEdWrap').hidden = !has;
  if (!n) { nTimes = []; return; }
  $('nTitle').value = n.title || '';
  document.querySelector('.ncol').classList.toggle('istag', !!n.tag);   // a tag's own writing is usually short: its snippets come right after it
  const ch = nChanges(id);
  nTimes = []; ch.forEach(c => nApplyTimes(nTimes, c.d, c.t));
  nChunk = nChunks(id).pop() || null;
  nQ.enable(true);
  if (n.cur) nQ.setContents(n.cur, 'silent'); else nQ.setText('', 'silent');
  if (nTimes.length !== nQ.getLength() - 1) { nTimes = Array(Math.max(0, nQ.getLength() - 1)).fill(+new Date(n.created)); ch.length = 0; }   // (a document saved before its changes were: everything counts from when it was made)
  nQ.history.clear(); nDays();
}
function nCursor(i) {
  const c = $('nAt'); if (!c) return;
  const t = nTimes[Math.max(0, i - 1)]; c.textContent = t ? nWhen(t) : '';
}
// the side panel: the document's details, its history, export
let nShowInfo = false;
function nInfo() {
  const box = $('nInfo'); if (!box) return;
  const n = all.find(x => x.id === nId), st = $('nStat');
  if (st) st.textContent = n ? `${n.words || 0} words${n.mins ? ' · ' + dur(n.mins) + ' writing' : ''} · ${nPend.length ? 'saving' : 'saved'}` : '';
  box.hidden = !nShowInfo || !n; document.querySelector('.npage').classList.toggle('withinfo', nShowInfo && !!n);
  if (!n) { box.innerHTML = ''; return; }
  const ch = nChanges(n.id);
  const top = Math.max(2, ...nTags().map(t => nLevel(t))) + 1;
  box.innerHTML = `<h4 class="qh">${n.hub ? 'THE DOCHUB' : 'THIS TAG'}</h4>
    <p class="qsmall">Started ${nWhen(n.created)}<br>Last written ${nWhen(n.updated || n.created)}<br>${n.words || 0} words · ${dur(n.mins || 0)} writing · ${ch.length.toLocaleString()} changes</p>
    <p class="qsmall"><span class="mute">Where your cursor is, written</span><br><b id="nAt"></b></p><div id="nHere"></div>
    ${nDocTagsHtml(n)}
    ${n.hub ? `<h4 class="qh">LEVEL NAMES</h4><div class="nlvln">${Array.from({length: top}, (_, i) => i + 1).map(l => `<label>Level ${l}<input data-lvl="${l}" value="${esc(nLvlName(l))}" placeholder="${l === 1 ? 'Untagged writing' : 'Name it'}" autocomplete="off"></label>`).join('')}</div>` : ''}
    <h4 class="qh">HISTORY</h4>
    ${ch.length ? `<input type="range" id="nHist" min="0" max="${ch.length}" value="${nHist ? nHist.i : ch.length}"><p class="qsmall" id="nHistAt">${nHist ? nWhen(ch[nHist.i - 1] ? ch[nHist.i - 1].t : n.created) : 'Now'}</p>
      ${nHist ? `<div class="xlbtns"><button class="go" data-act="nrestore">RESTORE THIS VERSION</button><button class="go2" data-act="nnow">BACK TO NOW</button></div>` : '<p class="mute qsmall">Drag to play the document back through time.</p>'}` : '<p class="mute qsmall">Its history starts with your first change.</p>'}
    <div class="xlbtns qlinks"><button class="link" data-act="nexp">Export (.md)</button>${n.hub ? '' : `<button class="link qdel" data-act="ndel">${nDelArm === n.id ? 'Tap again to delete it' : 'Delete'}</button>`}</div>`;
  const r = $('nHist'); if (r) r.addEventListener('input', () => nHistAt(+r.value));
}
// play the document back to just after change i (0 = before anything was written)
function nHistAt(i) {
  const ch = nChanges(nId), Delta = nDelta();
  nFlush();
  if (i >= ch.length) return nHistOff();
  let d = new Delta(); for (let k = 0; k < i; k++) d = d.compose(new Delta(ch[k].d));
  if (!nHist) nHist = {now: nQ.getContents()};
  nHist.i = i; nHist.d = d;
  nQ.setContents(d, 'silent'); nQ.disable(); nDays();
  $('nHistAt').textContent = i ? nWhen(ch[i - 1].t) : 'Before the first word';
  if (!document.querySelector('[data-act="nrestore"]')) nInfo();
}
function nHistOff() { if (!nHist) return; nQ.setContents(nHist.now, 'silent'); nQ.enable(true); nHist = null; nInfo(); nDays(); }

/* --- Markdown --- */
function nMd(html) {
  const box = document.createElement('div'); box.innerHTML = html || '';
  const inl = el => [...el.childNodes].map(c => c.nodeType === 3 ? c.textContent : c.nodeName === 'STRONG' ? `**${inl(c)}**` : c.nodeName === 'EM' ? `*${inl(c)}*` : c.nodeName === 'S' ? `~~${inl(c)}~~` : c.nodeName === 'A' ? `[${inl(c)}](${c.getAttribute('href')})` : c.nodeName === 'BR' ? '' : inl(c)).join('');
  return [...box.children].map(b => { const t = inl(b);
    if (/^H[1-3]$/.test(b.nodeName)) return '#'.repeat(+b.nodeName[1]) + ' ' + t;
    if (b.nodeName === 'BLOCKQUOTE') return '> ' + t;
    if (b.nodeName === 'OL') return [...b.children].map((li, i) => (li.dataset.list === 'bullet' ? '- ' : `${i + 1}. `) + inl(li)).join('\n');
    if (b.nodeName === 'UL') return [...b.children].map(li => '- ' + inl(li)).join('\n');
    return t; }).join('\n\n');
}
const nSaveFile = (name, text) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], {type: 'text/markdown'})); a.download = name.replace(/[\\/:*?"<>|]+/g, '-') + '.md'; document.body.appendChild(a); a.click(); a.remove(); };
const nDocMd = n => `# ${n.hub ? 'Dochub' : n.title || 'Untitled'}\n\n${n.tag ? `Tag, ${nLvlLabel(nLevel(n))}  \n` : ''}Started ${nWhen(n.created)}, last written ${nWhen(n.updated || n.created)}\n\n${nMd(n.html)}\n`;

/* --- clicks --- */
document.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-act^="n"]'); if (!b || page !== 'inp') return;
  const a = b.dataset.act, v = b.dataset.v;
  if (a === 'ninfo') { nShowInfo = !nShowInfo; return nInfo(); }
  if (!['nnewtag', 'nopen', 'nrestore', 'nnow', 'nexp', 'nexpall', 'ndel'].includes(a)) return;
  if (a === 'nnewtag') { await nFlush(); const t = await nMakeTag(''); if (t) { nav('/inp/' + t.id); setTimeout(() => $('nTitle').focus()); } }
  else if (a === 'nopen') { await nFlush(); nav(v === N_HUB ? '/inp' : '/inp/' + v); }
  else if (a === 'nnow') nHistOff();
  else if (a === 'nrestore') {   // the old version comes back as a new change, so the history keeps everything
    const back = nHist.d, now = nHist.now; nQ.setContents(now, 'silent'); nQ.enable(true); nHist = null;
    nQ.updateContents(now.diff(back), 'user'); flash('Restored that version'); nFlush().then(nInfo);
  }
  else if (a === 'nexp') { await nFlush(); const n = all.find(x => x.id === nId); if (n) nSaveFile(n.hub ? 'Dochub ' + qToday() : n.title || 'Untitled', nDocMd(n)); }
  else if (a === 'nexpall') { await nFlush(); nSaveFile('INP ' + qToday(), [nHub(), ...nTags()].filter(Boolean).map(nDocMd).join('\n\n---\n\n')); }
  else if (a === 'ndel') {
    if (nDelArm !== nId) { nDelArm = nId; nInfo(); setTimeout(() => { nDelArm = ''; nInfo(); }, 4000); return; }
    const id = nId, was = all.find(x => x.id === id); if (!was || was.hub) return; nId = null; clearTimeout(nTimer); nPend = [];
    await nUpsert(nTagGone(id));   // a tag: it comes off its passages and pages
    await qDel([id, ...nChunks(id).map(c => c.id)], 'Deleted the tag'); nav('/inp');
  }
});
// leaving the page or the tab: save what's waiting
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && nPend.length) nFlush(); });
addEventListener('pagehide', () => { if (nPend.length) nFlush(); });
