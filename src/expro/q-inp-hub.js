/* ===== INP, step 3: THE DOCHUB and LEVELS (docs/JAWANSB.COM V_0.0.5.md, "Rethink" and "Decided").
   - THE DOCHUB: one endless page that every word goes into. INP opens on it, at the end, so you just keep writing.
     Each new day is marked in the margin (and the time, after a break of a few hours).
     The pages written before it poured into it once, in the order they were started, each under its title, with every
     character keeping the time it was written (their whole history comes along, so playback still works).
     The old pages are kept, hidden ({poured: "nhub"}), so nothing is ever lost.
   - LEVELS: level 1 is untagged writing in the Dochub; a tag is level 2; a tag holding level 2s is level 3, and so on.
     That's only the suggestion: any tag's level can be set by hand (a new idea can be level 5 straight away). A level set
     by hand stays; if something inside catches up with it, its page points that out. Levels can be given names
     (Details on the Dochub, or double-click a level in the sidebar). Saved: tag.level (by hand), hub.levels {n: name}.
   - DRAGGING: select words and drag them onto a tag in the sidebar to tag them. Drag a tag onto another tag to put it
     inside, or onto a level to set its level.
   - A TAG'S PAGE: each tag inside it is a section that folds (folded: a clean list; unfolded: everything in it).
     Two orders: when each was written (the default) or your own (drag things into place). Your order is kept while you
     look at the other one. Saved: tag.sort ("custom"), tag.order [snippet and tag ids]. --- */

const N_HUB = 'nhub';
const nHub = () => all.find(x => x.id === N_HUB);
const N_LVL_DEF = {1: 'id', 2: 'stanzas'};
const nLvlName = n => { const h = nHub(); return ((h && h.levels) || N_LVL_DEF)[n] || ''; };
const nLvlLabel = n => `Level ${n}${nLvlName(n) ? ' · ' + nLvlName(n) : ''}`;
function nLevelAuto(t, seen = new Set()) { if (seen.has(t.id)) return 2; seen.add(t.id); const ks = nKids(t.id); return ks.length ? 1 + Math.max(...ks.map(k => nLevel(k, new Set(seen)))) : 2; }
const nLevel = (t, seen) => t.level || nLevelAuto(t, seen);

/* --- a document's plain text and where each snippet sits in it (worked out from the saved document, kept until it changes) --- */
const nTextMemo = new WeakMap(), nPosMemo = new WeakMap();
function nDocText(n) {
  const c = n.cur || []; if (nTextMemo.has(c)) return nTextMemo.get(c);
  const t = c.map(o => typeof o.insert === 'string' ? o.insert : ' ').join(''); nTextMemo.set(c, t); return t;
}
function nSnipPos(n) {
  const c = n.cur || []; if (nPosMemo.has(c)) return nPosMemo.get(c);
  const p = new Map(); let i = 0;
  c.forEach(o => { const len = typeof o.insert === 'string' ? o.insert.length : 1, s = o.attributes && o.attributes.snip;
    if (s) s.split(' ').forEach(id => { const r = p.get(id); if (r) r[1] = i + len; else p.set(id, [i, i + len]); }); i += len; });
  nPosMemo.set(c, p); return p;
}
// two documents with the same content (however their parts happen to be written down)
const nSame = (a, b) => { const f = ops => JSON.stringify(ops.map(o => [o.insert, o.attributes ? Object.keys(o.attributes).sort().map(k => [k, o.attributes[k]]) : 0])); return f(a) === f(b); };
const nOpsLen = ops => ops.reduce((s, o) => s + (o.insert != null ? (typeof o.insert === 'string' ? o.insert.length : 1) : o.delete != null ? -o.delete : 0), 0);
// the change that marks some words as a snippet (keeping any snippet already on them: overlaps carry both ids)
function nSnipDelta(doc, at, len, id) {
  const D = nDelta(); let d = new D().retain(at);
  doc.slice(at, at + len).ops.forEach(o => { const l = typeof o.insert === 'string' ? o.insert.length : 1, had = o.attributes && o.attributes.snip; d = d.retain(l, {snip: had ? had + ' ' + id : id}); });
  return d;
}

/* --- making the Dochub (once): the pages written so far pour into it --- */
let nHubBusy = null;
const nHubEnsure = () => nHub() ? Promise.resolve() : nHubBusy || (nHubBusy = nHubMake().finally(() => { nHubBusy = null; }));
async function nHubMake() {
  const D = nDelta(), now = Date.now(), NL = () => new D([{insert: '\n'}]);
  const pages = all.filter(x => x.kind === 'note' && !x.tag && !x.hub && !x.poured).sort((a, b) => (a.created || '').localeCompare(b.created || ''));
  // each page's own changes, checked against the page as it is now; if they don't add up, it comes in whole, at the time it was started
  const blocks = pages.map(p => {
    const fin = new D(p.cur || [{insert: (p.text || '') + '\n'}]); let ops = nChanges(p.id).map(c => ({t: c.t, d: c.d}));
    let d = NL(); ops.forEach(c => { d = d.compose(new D(c.d)); });
    const t0 = +new Date(p.created) || now;
    if (!nSame(d.ops, fin.ops)) ops = [{t: t0, d: NL().diff(fin).ops}];
    const head = p.title ? [{insert: p.title}, {insert: '\n', attributes: {header: 2}}] : [];
    return {p, fin, ops, head, hl: p.title ? p.title.length + 1 : 0, len: 0, made: false, t0: Math.min(t0, ...ops.map(c => c.t))};
  });
  const want = blocks.reduce((w, b) => w.concat(new D(b.head)).concat(b.fin), new D()).insert('\n');
  // every change from every page, in the order they happened, moved to where its page sits in the Dochub
  const ev = []; blocks.forEach((b, k) => { ev.push({t: b.t0, k, o: -1}); b.ops.forEach((c, o) => ev.push({t: c.t, k, o, d: c.d})); });
  ev.sort((a, b) => a.t - b.t || a.k - b.k || a.o - b.o);
  const start = k => blocks.slice(0, k).reduce((s, b) => s + (b.made ? b.hl + b.len + 1 : 0), 0);
  let hist = [], doc = NL();
  const push = (t, d) => { hist.push({t, d: d.ops}); doc = doc.compose(d); };
  for (const e of ev) { const b = blocks[e.k], at = start(e.k);
    if (e.o < 0) { b.made = true; push(e.t, new D().retain(at).concat(new D([...b.head, {insert: '\n'}]))); }
    else { push(e.t, new D().retain(at + b.hl).concat(new D(e.d))); b.len += nOpsLen(e.d); } }
  if (!nSame(doc.ops, want.ops)) {   // (if the replay doesn't come out exactly right: each page comes in whole, at its start time)
    hist = []; doc = NL(); let at = 0;
    blocks.forEach(b => { push(b.t0, new D().retain(at).concat(new D(b.head)).concat(b.fin)); at += b.hl + b.fin.length(); });
    doc = want;
  }
  // a page that was tagged as a whole: its words become a snippet with those tags
  const rows = [], snipRows = []; let at = 0;
  blocks.forEach(b => {
    const L = b.hl + b.fin.length();
    if ((b.p.tags || []).length && L > 1) {
      const text = doc.slice(at, at + L - 1).ops.map(o => typeof o.insert === 'string' ? o.insert : '').join('');
      const s = {id: qId('sn'), kind: 'snip', is_public: false, note: N_HUB, tags: [...b.p.tags], created: b.p.created || new Date(now).toISOString(), text, versions: [{t: now, text}]};
      push(now, nSnipDelta(doc, at, L - 1, s.id)); snipRows.push(s);
    }
    at += L;
  });
  for (let i = 0; i < hist.length; i += N_CHUNK) rows.push({id: `nc-${N_HUB}-${i / N_CHUNK}`, kind: 'notechg', is_public: false, note: N_HUB, seq: i / N_CHUNK, ops: hist.slice(i, i + N_CHUNK)});
  const text = nDocText({cur: doc.ops}).trim(), ids = new Set(pages.map(p => p.id));
  rows.push({id: N_HUB, kind: 'note', hub: true, is_public: false, cur: doc.ops, text, words: text ? text.split(/\s+/).length : 0, mins: pages.reduce((s, p) => s + (p.mins || 0), 0),
    created: pages.length ? pages[0].created : new Date(now).toISOString(), updated: new Date(now).toISOString(), levels: {...N_LVL_DEF}});
  rows.push(...snipRows, ...nSnips().filter(s => ids.has(s.note)).map(s => ({...s, note: N_HUB})), ...pages.map(p => ({...p, poured: N_HUB})));
  if (await nUpsert(rows) && pages.length) flash(`Your ${pages.length} page${pages.length > 1 ? 's are' : ' is'} now in the Dochub`);
}

/* --- landing: the end of the Dochub, or a passage you asked for (a search result, a snippet's source) --- */
let nJump = null;
function nLand() {
  if (!nQ || nHist) return;
  const j = nJump; nJump = null;
  let at = null, len = 0;
  if (j && j.snip) { const p = nSnipPos({cur: nQ.getContents().ops}).get(j.snip); if (p) { at = p[0]; len = p[1] - p[0]; } }
  else if (j && j.i != null) { at = j.i; len = j.len || 0; }
  if (at == null && nId !== N_HUB) return;
  if (at == null) { at = nQ.getLength() - 1; }
  nQ.setSelection(at, len, 'silent'); nQ.focus();
  const b = nQ.getBounds(at), top = nQ.container.getBoundingClientRect().top + scrollY + b.top;
  scrollTo(0, j ? top - innerHeight / 3 : document.documentElement.scrollHeight);
  nCursor(at); nHere(at);
}

/* --- the days in the margin --- */
let nDayT = 0;
const nDays = () => { clearTimeout(nDayT); nDayT = setTimeout(nDaysNow, 250); };
function nDaysNow() {
  const box = $('nDays'); if (!box || !nQ) return;
  if (nId !== N_HUB || nHist) { box.innerHTML = ''; return; }
  const side = document.querySelector('.nside'), room = nQ.container.getBoundingClientRect().left - (side ? side.getBoundingClientRect().right : 0);
  box.hidden = room < 130; if (box.hidden) return;   // (only when there's room for them beside the writing)
  const yr = new Date().getFullYear(); let last = '', lastT = 0, html = '';
  nQ.getLines().forEach(line => {
    const i = nQ.getIndex(line), t = nTimes[i]; if (!t) return;
    const d = qDay(new Date(t)), when = new Date(t);
    if (d !== last) html += `<div class="nday" style="top:${nQ.getBounds(i).top}px">${when.toLocaleDateString([], {weekday: 'short', month: 'short', day: 'numeric', year: when.getFullYear() === yr ? undefined : 'numeric'})}<small>${when.toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'})}</small></div>`;
    else if (t - lastT > 3 * 36e5) html += `<div class="nday ntime" style="top:${nQ.getBounds(i).top}px"><small>${when.toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'})}</small></div>`;
    if (d !== last || t > lastT) { last = d; lastT = t; }
  });
  box.innerHTML = html;
}
addEventListener('resize', () => { if (page === 'inp') nDays(); });

/* --- the sidebar's tags: by level (highest first), most recent, or A to Z (as a tree) --- */
let nSort = (() => { try { return localStorage.getItem('nSort') || 'level'; } catch (e) { return 'level'; } })();
const nCount = id => { const u = nUnderTag(id); return nSnips().filter(s => !s.gone && s.tags.some(x => u.has(x))).length; };
const nTagRow = (t, pad = 10) => `<button class="nrow ntrow${t.id === nId ? ' on' : ''}" style="padding-left:${pad}px" draggable="true" data-act="nopen" data-v="${t.id}" data-drop="tag"><i style="background:${nTagColor(t)}"></i><span>${esc(nTagName(t))}</span><small>${nCount(t.id) || ''}</small></button>`;
function nTagsHtml() {
  const ts = nTags();
  const bar = `<div class="nsorts">${[['level', 'Level'], ['recent', 'Recent'], ['az', 'A to Z']].map(([k, l]) => `<button class="${nSort === k ? 'on' : ''}" data-act="nsort" data-v="${k}">${l}</button>`).join('')}<button class="nadd" data-act="nnewtag">+ Tag</button></div>`;
  if (!ts.length) return bar + '<p class="nnone">No tags yet. Select words and press Tab.</p>';
  if (nSort === 'level') {
    const by = new Map(); ts.forEach(t => { const l = nLevel(t); by.set(l, [...(by.get(l) || []), t]); });
    let html = '';
    for (let l = Math.max(...by.keys()) + 1; l >= 2; l--) { const g = (by.get(l) || []).sort((a, b) => nTagName(a).localeCompare(nTagName(b)));
      html += `<div class="nlvl${g.length ? '' : ' empty'}" data-drop="level" data-v="${l}"><span>Level ${l}</span><em>${esc(nLvlName(l))}</em></div>${g.map(t => nTagRow(t)).join('')}`; }
    return bar + html;
  }
  if (nSort === 'recent') {
    const last = t => nSnips().filter(s => s.tags.includes(t.id)).reduce((m, s) => s.created > m ? s.created : m, t.updated || t.created || '');
    return bar + ts.sort((a, b) => last(b).localeCompare(last(a))).map(t => nTagRow(t)).join('');
  }
  const tree = (t, d, seen) => seen.has(t.id) ? '' : nTagRow(t, 10 + d * 14) + nKids(t.id).sort((a, b) => nTagName(a).localeCompare(nTagName(b))).map(k => tree(k, d + 1, new Set([...seen, t.id]))).join('');
  return bar + ts.filter(t => !(t.parents || []).some(p => ts.some(x => x.id === p))).sort((a, b) => nTagName(a).localeCompare(nTagName(b))).map(t => tree(t, 0, new Set())).join('');
}
// searching: tags by name or their writing, and every place in the Dochub the words appear
function nFindHtml(q) {
  const ts = nTags().filter(t => key(nTagName(t)).includes(q) || key(t.text || '').includes(q));
  const h = nHub(), txt = h ? (nId === N_HUB && nQ ? nQ.getText() : nDocText(h)) : '', low = key(txt), hits = [];
  for (let i = low.indexOf(q); i >= 0 && hits.length < 50; i = low.indexOf(q, i + q.length)) hits.push(i);
  return (ts.length ? `<p class="nsub">Tags</p>${ts.map(t => nTagRow(t)).join('')}` : '')
    + (hits.length ? `<p class="nsub">In the Dochub (${hits.length}${hits.length === 50 ? '+' : ''})</p>${hits.map(i => `<button class="nrow nhit" data-act="njump" data-v="${i}" data-k="${q.length}"><small>${esc(txt.slice(Math.max(0, i - 24), i))}<b>${esc(txt.slice(i, i + q.length))}</b>${esc(txt.slice(i + q.length, i + q.length + 40))}</small></button>`).join('')}` : '')
    || '<p class="nnone">Nothing found.</p>';
}

/* --- dragging: words onto a tag (tags them), a tag onto a tag (puts it inside), a tag onto a level (sets it),
       and things on a tag's page into your own order --- */
let nDrag = null;
async function nPutInside(t, into) {
  if (t.id === into.id || nUnderTag(t.id).has(into.id)) return flash("A tag can't go inside itself or one of its own tags");
  await nUpsert([{...t, parents: [...new Set([...(t.parents || []), into.id])]}]); flash(`${nTagName(t)} is now inside ${nTagName(into)}`);
}
const nDropOk = (el, d) => d && (el.dataset.drop === 'tag' ? d.kind === 'words' || (d.kind === 'tag' && d.id !== el.dataset.v) : el.dataset.drop === 'level' ? d.kind === 'tag' : el.dataset.drop === 'item' && d.kind === 'item' && d.owner === el.dataset.owner && d.id !== el.dataset.v);
document.addEventListener('dragstart', ev => {
  if (page !== 'inp') return;
  const el = ev.target.nodeType === 1 ? ev.target : ev.target.parentElement;
  const tr = el && el.closest('.ntrow'), it = el && el.closest('[data-drop="item"][draggable="true"]');
  if (tr) { nDrag = {kind: 'tag', id: tr.dataset.v}; ev.dataTransfer.setData('text/plain', tr.textContent.trim()); ev.dataTransfer.effectAllowed = 'move'; }
  else if (it) { ev.stopPropagation(); nDrag = {kind: 'item', owner: it.dataset.owner, id: it.dataset.v}; ev.dataTransfer.setData('text/plain', ''); ev.dataTransfer.effectAllowed = 'move'; }
  else if (nQ && el && nQ.root.contains(el)) { const r = nQ.getSelection(); nDrag = r && r.length ? {kind: 'words', r} : null; }
  else return;
  document.body.classList.add('ndragging');
}, true);
document.addEventListener('dragend', () => { nDrag = null; document.body.classList.remove('ndragging'); document.querySelectorAll('.ndrop').forEach(x => x.classList.remove('ndrop')); });
document.addEventListener('dragover', ev => {
  if (!nDrag || page !== 'inp') return;
  const el = ev.target.nodeType === 1 && ev.target.closest('[data-drop]');
  document.querySelectorAll('.ndrop').forEach(x => x !== el && x.classList.remove('ndrop'));
  if (!el || !nDropOk(el, nDrag)) return;
  ev.preventDefault(); ev.dataTransfer.dropEffect = nDrag.kind === 'words' ? 'copy' : 'move';   // (copy: the words stay where they are)
  el.classList.add('ndrop');
});
document.addEventListener('drop', async ev => {
  const d = nDrag, el = d && ev.target.nodeType === 1 && ev.target.closest('[data-drop]');
  if (!el || !nDropOk(el, d)) return;
  ev.preventDefault(); nDrag = null; document.body.classList.remove('ndragging'); el.classList.remove('ndrop');
  const v = el.dataset.v, t = all.find(x => x.id === (d.id || v));
  if (el.dataset.drop === 'tag' && d.kind === 'words') { const to = all.find(x => x.id === v); await nTagRange(d.r.index, d.r.length, [v]); flash(`Tagged ${nTagName(to)}`); }
  else if (el.dataset.drop === 'tag') await nPutInside(t, all.find(x => x.id === v));
  else if (el.dataset.drop === 'level') { await nUpsert([{...t, level: +v}]); flash(`${nTagName(t)} is now ${nLvlLabel(+v)}`); }
  else if (el.dataset.drop === 'item') {
    const o = all.find(x => x.id === d.owner), ids = nItems(o, 'custom').map(x => x.id).filter(x => x !== d.id), r = el.getBoundingClientRect();
    ids.splice(ids.indexOf(v) + (ev.clientY > r.top + r.height / 2 ? 1 : 0), 0, d.id);
    await nUpsert([{...o, order: ids}]);
  }
  nSide(); nInfo(); nTagView();
});
// double-click a level in the sidebar to name it
document.addEventListener('dblclick', ev => {
  const h = page === 'inp' && ev.target.closest('.nlvl'); if (!h || h.querySelector('input')) return;
  const l = h.dataset.v; h.querySelector('em').outerHTML = `<input value="${esc(nLvlName(l))}" placeholder="Name it" autocomplete="off">`;
  const i = h.querySelector('input'); i.focus(); i.select();
  const done = () => nLvlSave(l, i.value);
  i.addEventListener('keydown', e => { if (e.key === 'Enter') i.blur(); if (e.key === 'Escape') { i.value = nLvlName(l); i.blur(); } });
  i.addEventListener('blur', done, {once: true});
});
async function nLvlSave(l, name) {
  const h = nHub(); if (!h) return;
  const levels = {...(h.levels || N_LVL_DEF), [l]: name.trim() || undefined};
  if (await nUpsert([{...h, levels}])) { nSide(); nInfo(); nTagView(); }
}

/* --- a tag's page: its level, then everything in it (its snippets, and each tag inside as a section that folds) --- */
const nSecOpen = new Set();
function nItems(t, mode) {
  const first = k => [...nUnderTag(k.id)].flatMap(id => nSnips().filter(s => s.tags.includes(id)).map(s => s.created)).concat(k.created || '').filter(Boolean).sort()[0] || '';
  const l = [...nSnips().filter(s => s.tags.includes(t.id)).map(s => ({id: s.id, s, t: s.created || ''})), ...nKids(t.id).map(k => ({id: k.id, k, t: first(k)}))];
  l.sort((a, b) => a.t.localeCompare(b.t));
  if (mode === 'custom') { const ord = t.order || []; l.sort((a, b) => { const i = ord.indexOf(a.id), j = ord.indexOf(b.id); return (i < 0 ? 1e9 : i) - (j < 0 ? 1e9 : j); }); }
  return l;
}
function nSnipCard(s, owner, drag) {
  const d = all.find(x => x.id === s.note), v = (s.versions || []).filter((x, i, l) => i === 0 || x.text !== l[i - 1].text), open = nOpenVer.has(s.id);
  const also = s.tags.filter(x => x !== owner.id).map(x => all.find(y => y.id === x)).filter(Boolean);
  let p = esc(s.text);
  if (d && !s.gone) { const pos = (d.id === nId && nQ ? nSnipPos({cur: nQ.getContents().ops}) : nSnipPos(d)).get(s.id), txt = d.id === nId && nQ ? nQ.getText() : nDocText(d);
    if (pos) { const [a, b] = pos; p = `<span class="nctx">${a > 60 ? '...' : ''}${esc(txt.slice(Math.max(0, a - 60), a))}</span><mark>${esc(txt.slice(a, b))}</mark><span class="nctx">${esc(txt.slice(b, b + 60))}${b + 60 < txt.length ? '...' : ''}</span>`; } }
  return `<div class="nsn${s.gone ? ' gone' : ''}" data-drop="item" data-owner="${owner.id}" data-v="${s.id}"${drag ? ' draggable="true"' : ''}><p>${p}</p>
    <small>${d ? `<button class="link" data-act="nsrc" data-v="${s.id}">${d.hub ? 'Dochub' : esc(nTagName(d))}</button> · ` : ''}${nWhen(s.created)}${also.length ? ' · also ' + also.map(x => esc(nTagName(x))).join(', ') : ''}${s.gone ? ' · its words were deleted' : ''}
      ${v.length > 1 ? ` · <button class="link" data-act="nver" data-v="${s.id}">${open ? 'hide' : `changed ${v.length - 1} time${v.length > 2 ? 's' : ''}`}</button>` : ''}</small>
    ${open ? `<ol class="nvers">${v.map((x, i) => `<li class="${i < v.length - 1 ? 'old' : ''}"><small>${nWhen(x.t)}</small> ${esc(x.text)}</li>`).join('')}</ol>` : ''}</div>`;
}
function nListHtml(t, mode, path, seen) {
  const drag = mode === 'custom', s2 = new Set([...seen, t.id]);
  return nItems(t, mode).map(it => {
    if (it.s) return nSnipCard(it.s, t, drag);
    const k = it.k, p = path + '>' + k.id, open = nSecOpen.has(p), n = nCount(k.id);
    return `<div class="nsecn${open ? ' open' : ''}" data-drop="item" data-owner="${t.id}" data-v="${k.id}"${drag ? ' draggable="true"' : ''}>
      <div class="nsech"><button class="nfoldb" data-act="nsec" data-v="${esc(p)}">${open ? '-' : '+'}</button><i style="background:${nTagColor(k)}"></i><button class="nsecname" data-act="nopen" data-v="${k.id}">${esc(nTagName(k))}</button>
        <small>${nLvlLabel(nLevel(k))} · ${n} snippet${n === 1 ? '' : 's'}</small></div>
      ${open ? `<div class="nsecb">${(k.text || '').trim() ? `<p class="nown">${esc(k.text)}</p>` : ''}${s2.has(k.id) ? '' : nListHtml(k, mode, p, s2) || '<p class="mute qsmall">Nothing in it yet.</p>'}</div>` : ''}</div>`;
  }).join('');
}
const nPaths = (t, path, seen) => nKids(t.id).flatMap(k => seen.has(k.id) ? [] : [path + '>' + k.id, ...nPaths(k, path + '>' + k.id, new Set([...seen, t.id]))]);
function nTagView() {
  const box = $('nTagView'), head = $('nTagHead'); if (!box) return;
  const t = all.find(x => x.id === nId);
  if (!t || !t.tag) { box.innerHTML = ''; if (head) head.innerHTML = ''; return; }
  const auto = nLevelAuto(t), lvl = nLevel(t), over = t.level ? nKids(t.id).filter(k => nLevel(k) >= t.level) : [];
  if (head && !head.contains(document.activeElement)) head.innerHTML = `<select id="nLvl" aria-label="Level"><option value="">${esc(nLvlLabel(auto))} (automatic)</option>${Array.from({length: Math.max(9, lvl + 1) - 1}, (_, i) => i + 2).map(l => `<option value="${l}"${t.level === l ? ' selected' : ''}>${esc(nLvlLabel(l))}</option>`).join('')}</select>
    ${over.length ? `<small class="nwarn">${over.map(k => esc(nTagName(k))).join(', ')} inside it ${over.length > 1 ? 'are' : 'is'} level ${Math.max(...over.map(k => nLevel(k)))}, as high as this</small>` : ''}`;
  const mode = t.sort === 'custom' ? 'custom' : 'chrono', paths = nPaths(t, t.id, new Set()), n = nCount(t.id);
  box.innerHTML = `<div class="ntv"><div class="ntvh"><h4 class="qh">INSIDE (${n} snippet${n === 1 ? '' : 's'})</h4>
      <div class="nsorts"><button class="${mode === 'chrono' ? 'on' : ''}" data-act="nmode" data-v="chrono">When written</button><button class="${mode === 'custom' ? 'on' : ''}" data-act="nmode" data-v="custom">Your order</button>
        ${paths.length ? `<button data-act="nfoldall" data-v="${paths.every(p => nSecOpen.has(p)) ? '0' : '1'}">${paths.every(p => nSecOpen.has(p)) ? 'Fold all' : 'Unfold all'}</button>` : ''}</div></div>
    ${mode === 'custom' ? '<p class="mute qsmall">Drag anything into place.</p>' : ''}
    ${nListHtml(t, mode, t.id, new Set()) || '<p class="mute qsmall">Nothing tagged with it yet. Select words anywhere and press Tab, or drag them onto it in the sidebar.</p>'}</div>`;
}
document.addEventListener('change', async ev => {
  if (page !== 'inp') return;
  if (ev.target.id === 'nLvl') { const t = all.find(x => x.id === nId), v = ev.target.value; ev.target.blur(); await nUpsert([{...t, level: v ? +v : undefined}]); nSide(); nTagView(); }
  else if (ev.target.dataset.lvl) nLvlSave(ev.target.dataset.lvl, ev.target.value);
});
document.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-act]'); if (!b || page !== 'inp') return;
  const a = b.dataset.act, v = b.dataset.v;
  if (a === 'nsort') { nSort = v; try { localStorage.setItem('nSort', v); } catch (e) {} nSide(); }
  else if (a === 'nsec') { nSecOpen.has(v) ? nSecOpen.delete(v) : nSecOpen.add(v); nTagView(); }
  else if (a === 'nfoldall') { const t = all.find(x => x.id === nId); nPaths(t, t.id, new Set()).forEach(p => v === '1' ? nSecOpen.add(p) : nSecOpen.delete(p)); nTagView(); }
  else if (a === 'nmode') { const t = all.find(x => x.id === nId); await nUpsert([{...t, sort: v === 'custom' ? 'custom' : undefined}]); nTagView(); }
  else if (a === 'njump' || a === 'nsrc') {
    const s = a === 'nsrc' && all.find(x => x.id === v), to = s ? s.note : N_HUB;
    nJump = s ? {snip: s.id} : {i: +v, len: +b.dataset.k};
    if (to === nId) nLand(); else { await nFlush(); nav(to === N_HUB ? '/inp' : '/inp/' + to); }
  }
});
