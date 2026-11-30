/* ===== INP (INPERIENCE): your private writing. Step 1 of docs/JAWANSB.COM V_0.0.5.md.
   - DOCUMENTS: one pile, optionally in folders. Search finds words in any of them.
   - EVERY CHANGE IS KEPT, with the time it happened (to the millisecond), so every character knows when it was written
     (put the cursor anywhere: the side says when), and the whole document can be played back to any moment
     (HISTORY: drag through time, then restore that version if you like; restoring is itself a change, so nothing is lost).
   - Saves as you type. Export any document, or everything, as Markdown.
   Saved: {kind "note", title, folder, cur (the document now), html, text, words, mins (minutes you were typing), created, updated}
   and its changes in chunks {kind "notechg", note, seq, ops: [{t: time, d: the change}]}, about 500 changes a chunk. --- */

let nQ = null, nId = null, nPend = [], nChunk = null, nTimer = 0, nTimes = [], nHist = null, nLastMin = 0, nQ0 = '', nDelArm = '';
const N_CHUNK = 500;
const nNotes = () => all.filter(x => x.kind === 'note' && !x.tag).sort((a, b) => (b.updated || '').localeCompare(a.updated || ''));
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
// a new page (if the one open is still empty and untitled, that one is used instead of making another)
let nMaking = false;
async function nNewPage() {
  const cur = all.find(x => x.id === nId);
  if (cur && !cur.tag && !(cur.text || '').trim() && !(cur.title || '').trim() && nQ && !nQ.getText().trim() && !$('nTitle').value.trim()) { $('nTitle').focus(); return; }
  const n = {id: qId('nt'), kind: 'note', is_public: false, created: new Date().toISOString(), updated: new Date().toISOString(), words: 0, mins: 0};
  if (await nUpsert([n])) { nav('/inp/' + n.id); setTimeout(() => nQ && nQ.focus()); }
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
        <div class="nsbtns"><button class="nsb" data-act="nnew">+ New page</button><button class="nsb" data-act="nnewtag">+ New tag</button></div>
        <input id="nFind" placeholder="Search" autocomplete="off"><div id="nList"></div>
        <button class="nsb nfoot" data-act="nexpall">Export everything</button></aside>
      <section class="nmain"><div class="nbar"><span id="nStat"></span><button class="nsb" data-act="ninfo">Details</button></div>
        <div class="ncol"><div id="nEmpty">Pick a page, or start a new one.</div><input id="nTitle" placeholder="Untitled" autocomplete="off" hidden><div id="nEdWrap" hidden><div id="nEditor"></div></div><div id="nTagView"></div></div></section>
      <aside class="ninfo" id="nInfo" hidden></aside></div><div id="nTagBox" hidden></div>`;
    if (!document.querySelector('link[href*="quill.bubble"]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://cdn.jsdelivr.net/npm/quill@2.0.3/dist/quill.bubble.css'; document.head.appendChild(l); }
    // the formatting bar only appears over words you select (Quill's "bubble" look), so the page stays clean
    nQ = new Quill('#nEditor', {theme: 'bubble', placeholder: 'Write.', modules: {toolbar: [['bold', 'italic', 'underline', 'strike'], [{header: 1}, {header: 2}], ['blockquote', 'link'], [{list: 'bullet'}, {list: 'ordered'}]]}});
    nQ.on('text-change', (d, old, src) => {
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
  // opening INP: straight into the page you last wrote in (or a fresh one, the very first time)
  if (!focus) {
    const last = all.filter(x => x.kind === 'note').sort((a, b) => (b.updated || '').localeCompare(a.updated || ''))[0];
    if (last) { focus = last.id; history.replaceState(null, '', '/inp/' + last.id); }
    else if (!nMaking) { nMaking = true; nNewPage().then(() => { nMaking = false; }); return; }
  }
  const want = focus && all.some(x => x.id === focus && x.kind === 'note') ? focus : null;
  if (want !== nId) nOpen(want);
  nSide(); nInfo(); nTagView();
}
// the list: matches for what you searched, else every document by folder (newest first)
function nSide() {
  const box = $('nList'); if (!box) return;
  const q = key(nQ0.trim()), l = nNotes().filter(n => !q || key(n.title || '').includes(q) || key(n.text || '').includes(q));
  const item = n => { let hit = ''; if (q && n.text) { const i = key(n.text).indexOf(q); if (i >= 0) hit = n.text.slice(Math.max(0, i - 20), i + q.length + 30); }
    return `<button class="nrow${n.id === nId ? ' on' : ''}" data-act="nopen" data-v="${n.id}"><span>${esc(n.title || (n.text || '').slice(0, 40) || 'Untitled')}</span>${hit ? `<small>${esc(hit)}</small>` : ''}</button>`; };
  const t = qToday(), age = n => { const d = qDay(new Date(n.updated || n.created)); return d === t ? 'Today' : d === qShift(t, -1) ? 'Yesterday' : d >= qShift(t, -7) ? 'Previous 7 days' : d >= qShift(t, -30) ? 'Previous 30 days' : 'Older'; };
  const folders = [...new Set(l.map(n => n.folder).filter(Boolean))].sort();
  const groups = [...folders.map(f => ['f:' + f, f, l.filter(n => n.folder === f)]), ...['Today', 'Yesterday', 'Previous 7 days', 'Previous 30 days', 'Older'].map(g => ['a:' + g, g, l.filter(n => !n.folder && age(n) === g)])].filter(g => g[2].length);
  const sec = (id, name, body, n) => `<button class="nsec" data-act="nfold" data-v="${esc(id)}"><span>${nFolded.has(id) ? '+' : '-'}</span>${esc(name)}${n != null ? `<small>${n}</small>` : ''}</button>${nFolded.has(id) ? '' : body}`;
  box.innerHTML = sec('tags', 'Tags', `<div class="ngrp">${nTagTreeHtml(q)}</div>`, nTags().length || null)
    + sec('pages', 'Pages', `<div class="ngrp">${groups.map(([id, name, g]) => `<p class="nsub">${id.startsWith('f:') ? '<i></i>' : ''}${esc(name)}</p>${g.map(item).join('')}`).join('') || `<p class="nnone">${q ? 'Nothing found.' : 'No pages yet.'}</p>`}</div>`, l.length || null);
}
const nFolded = new Set();
function nOpen(id) {
  if (nId && nId !== id) {   // leaving a page: save it, or (if you never wrote anything in it) let it go
    const was = all.find(x => x.id === nId);
    if (was && !was.tag && !nQ.getText().trim() && !$('nTitle').value.trim() && !nChanges(nId).length && !nPend.length) { sb.from('items').delete().eq('id', was.id).then(() => {}); all = all.filter(x => x.id !== was.id); }
    else nFlush();
  }
  nId = id; nHist = null; nPend = []; nChunk = null; nDelArm = '';
  const n = all.find(x => x.id === id), has = !!n;
  $('nEmpty').hidden = has; $('nTitle').hidden = !has; $('nEdWrap').hidden = !has;
  if (!n) { nTimes = []; return; }
  $('nTitle').value = n.title || '';
  document.querySelector('.ncol').classList.toggle('istag', !!n.tag);   // a tag's own writing is usually short: its snippets come right after it
  const ch = nChanges(id);
  nTimes = []; ch.forEach(c => nApplyTimes(nTimes, c.d, c.t));
  nChunk = nChunks(id).pop() || null;
  nQ.enable(true);
  if (n.cur) nQ.setContents(n.cur, 'silent'); else nQ.setText('', 'silent');
  if (nTimes.length !== nQ.getLength() - 1) { nTimes = Array(Math.max(0, nQ.getLength() - 1)).fill(+new Date(n.created)); ch.length = 0; }   // (a document saved before its changes were: everything counts from when it was made)
  nQ.history.clear();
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
  const ch = nChanges(n.id), folders = [...new Set(nNotes().map(x => x.folder).filter(Boolean))];
  box.innerHTML = `<h4 class="qh">${n.tag ? 'THIS TAG' : 'THIS DOCUMENT'}</h4>
    ${n.tag ? '' : `<label>Folder<input id="nFolder" list="nFolders" value="${esc(n.folder || '')}" placeholder="None" autocomplete="off"></label><datalist id="nFolders">${folders.map(f => `<option value="${esc(f)}">`).join('')}</datalist>`}
    <p class="qsmall">Started ${nWhen(n.created)}<br>Last written ${nWhen(n.updated || n.created)}<br>${n.words || 0} words · ${dur(n.mins || 0)} writing · ${ch.length.toLocaleString()} changes</p>
    <p class="qsmall"><span class="mute">Where your cursor is, written</span><br><b id="nAt"></b></p><div id="nHere"></div>
    ${nDocTagsHtml(n)}
    <h4 class="qh">HISTORY</h4>
    ${ch.length ? `<input type="range" id="nHist" min="0" max="${ch.length}" value="${nHist ? nHist.i : ch.length}"><p class="qsmall" id="nHistAt">${nHist ? nWhen(ch[nHist.i - 1] ? ch[nHist.i - 1].t : n.created) : 'Now'}</p>
      ${nHist ? `<div class="xlbtns"><button class="go" data-act="nrestore">RESTORE THIS VERSION</button><button class="go2" data-act="nnow">BACK TO NOW</button></div>` : '<p class="mute qsmall">Drag to play the document back through time.</p>'}` : '<p class="mute qsmall">Its history starts with your first change.</p>'}
    <div class="xlbtns qlinks"><button class="link" data-act="nexp">Export (.md)</button><button class="link qdel" data-act="ndel">${nDelArm === n.id ? 'Tap again to delete it' : 'Delete'}</button></div>`;
  if ($('nFolder')) $('nFolder').addEventListener('change', async () => { await nUpsert([{...all.find(x => x.id === nId), folder: $('nFolder').value.trim() || undefined}]); nSide(); });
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
  nQ.setContents(d, 'silent'); nQ.disable();
  $('nHistAt').textContent = i ? nWhen(ch[i - 1].t) : 'Before the first word';
  if (!document.querySelector('[data-act="nrestore"]')) nInfo();
}
function nHistOff() { if (!nHist) return; nQ.setContents(nHist.now, 'silent'); nQ.enable(true); nHist = null; nInfo(); }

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
const nDocMd = n => `# ${n.title || 'Untitled'}\n\n${n.folder ? `Folder: ${n.folder}  \n` : ''}Started ${nWhen(n.created)}, last written ${nWhen(n.updated || n.created)}\n\n${nMd(n.html)}\n`;

/* --- clicks --- */
document.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-act^="n"]'); if (!b || page !== 'inp') return;
  const a = b.dataset.act, v = b.dataset.v;
  if (a === 'ninfo') { nShowInfo = !nShowInfo; return nInfo(); }
  if (a === 'nfold') { nFolded.has(v) ? nFolded.delete(v) : nFolded.add(v); return nSide(); }
  if (!['nnew', 'nnewtag', 'nopen', 'nrestore', 'nnow', 'nexp', 'nexpall', 'ndel'].includes(a)) return;
  if (a === 'nnew') { await nFlush(); nNewPage(); }
  else if (a === 'nnewtag') { await nFlush(); const t = await nMakeTag(''); if (t) { nav('/inp/' + t.id); setTimeout(() => $('nTitle').focus()); } }
  else if (a === 'nopen') { await nFlush(); nav('/inp/' + v); }
  else if (a === 'nnow') nHistOff();
  else if (a === 'nrestore') {   // the old version comes back as a new change, so the history keeps everything
    const back = nHist.d, now = nHist.now; nQ.setContents(now, 'silent'); nQ.enable(true); nHist = null;
    nQ.updateContents(now.diff(back), 'user'); flash('Restored that version'); nFlush().then(nInfo);
  }
  else if (a === 'nexp') { await nFlush(); const n = all.find(x => x.id === nId); if (n) nSaveFile(n.title || 'Untitled', nDocMd(n)); }
  else if (a === 'nexpall') { await nFlush(); nSaveFile('INP ' + qToday(), nNotes().map(nDocMd).join('\n\n---\n\n')); }
  else if (a === 'ndel') {
    if (nDelArm !== nId) { nDelArm = nId; nInfo(); setTimeout(() => { nDelArm = ''; nInfo(); }, 4000); return; }
    const id = nId, was = all.find(x => x.id === id); nId = null; clearTimeout(nTimer); nPend = [];
    if (was && was.tag) await nUpsert(nTagGone(id));   // a tag: it comes off its passages and pages
    await qDel([id, ...nChunks(id).map(c => c.id), ...(was && !was.tag ? all.filter(x => x.kind === 'snip' && x.note === id).map(x => x.id) : [])], was && was.tag ? 'Deleted the tag' : 'Deleted the document'); nav('/inp');
  }
});
// leaving the page or the tab: save what's waiting
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && nPend.length) nFlush(); });
addEventListener('pagehide', () => { if (nPend.length) nFlush(); });
