/* ===== INP: THE DOCHUB, A TAG'S PAGE AS A VIEW OF IT, INDENTATION, THE SIDEBAR, DRAGGING.
   - THE DOCHUB is level 0 and holds every word, in the order written. INP opens on it, at the end. Each new day is marked
     in the margin (and the time, after a break of a few hours), when there's room beside the writing.
   - INDENTATION shows levels. In the Dochub, untagged writing sits at the left edge and anything that has become part of
     an idea steps right, one step per level. On a tag's page, writing at the tag's own level (one below the tag) sits at
     the left and anything smaller steps right, like an outline. (On both: how far a line is from the page's own level.)
   - A TAG'S PAGE is its passages and the tags inside it (as names you can expand), in the order they were written or in
     your own order (Option + up/down moves the line you're on). It's plain text you edit like any page:
       typing inside a passage, or on the same line at its end, edits those words where they are in the Dochub;
       writing on a new line is new writing: it goes to the end of the Dochub, tagged with this tag (and stays where you
       wrote it on this page). Tab on a line makes it smaller; Shift+Tab bigger again (Tab on an empty line first sets
       the level of what you're about to write).
   - Sidebar: the Dochub, then tags by level (highest first), most recent, or A to Z. Drag words onto a tag to tag them,
     a tag onto a tag to put it inside, a tag onto a level to set it. --- */

const N_HUB = 'nhub', N_STEP = 28;
const nHub = () => all.find(x => x.id === N_HUB);

/* --- a document's plain text and where each passage sits in it (worked out once per version of the document) --- */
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
// the change that marks some words as a passage (keeping any passage already on them: overlaps carry both ids; line breaks stay unmarked)
function nSnipDelta(doc, at, len, id) {
  let d = new (nDelta())().retain(at);
  doc.slice(at, at + len).ops.forEach(o => {
    if (typeof o.insert !== 'string') { d = d.retain(1); return; }
    const had = o.attributes && o.attributes.snip, v = had ? (had.split(' ').includes(id) ? had : had + ' ' + id) : id;
    o.insert.split('\n').forEach((p, k, l) => { if (p) d = d.retain(p.length, {snip: v}); if (k < l.length - 1) d = d.retain(1); });
  });
  return d;
}

/* --- making the Dochub (the first time INP opens) --- */
let nHubBusy = null;
const nHubEnsure = () => nHub() ? Promise.resolve() : nHubBusy || (nHubBusy = nUpsert([{id: N_HUB, kind: 'note', hub: true, is_public: false, cur: [{insert: '\n'}], text: '', words: 0, mins: 0, created: new Date().toISOString(), updated: new Date().toISOString()}]).finally(() => { nHubBusy = null; }));

/* --- landing: the end of the Dochub, or a passage you asked for (a search result, "See it in the Dochub") --- */
let nJump = null;
function nLand() {
  if (!nQ || nHist) return;
  const j = nJump; nJump = null;
  let at = null, len = 0;
  if (j && j.snip) { const p = nSnipPos({cur: nQ.getContents().ops}).get(j.snip); if (p) { at = p[0]; len = p[1] - p[0]; } }
  else if (j && j.i != null) { at = j.i; len = j.len || 0; }
  if (at == null) at = nQ.getLength() - 1;
  nQ.setSelection(at, len, 'silent'); nQ.focus();
  if (j || !nView) { const b = nQ.getBounds(at), top = nQ.container.getBoundingClientRect().top + scrollY + b.top; scrollTo(0, j ? top - innerHeight / 3 : document.documentElement.scrollHeight); }
  else scrollTo(0, 0);
  nCursor(at); nHere(at);
}

/* --- what's drawn around the writing: indentation for levels, and the days in the Dochub's margin --- */
let nDecT = 0;
const nDecor = () => { clearTimeout(nDecT); nDecT = setTimeout(() => { nIndent(); nDaysNow(); }, 120); };
function nIndent() {
  if (!nQ) return;
  const st = $('nLvStyle') || document.head.appendChild(Object.assign(document.createElement('style'), {id: 'nLvStyle'}));
  const lv = []; let cur = -1;   // each line's level: the biggest of the words on it (-1: nothing on it)
  nQ.getContents().ops.forEach(o => {
    if (typeof o.insert !== 'string') { if (o.insert.ntag) lv.push({kid: o.insert.ntag}); else cur = Math.max(cur, 0); return; }
    const L = o.attributes && o.attributes.snip ? nCharLevel(o.attributes.snip) : 0;
    o.insert.split('\n').forEach((p, k, l) => { if (p) cur = Math.max(cur, L); if (k < l.length - 1) { lv.push({l: cur}); cur = -1; } });
  });
  const base = nView ? nViewBase() : 0, r = nQ.getSelection(), here = r ? nQ.getLine(r.index)[0] : null, idx = new Map();
  [...nQ.root.children].forEach((c, i) => { idx.set(c, i + 1); if (/^(OL|UL)$/.test(c.tagName)) [...c.children].forEach((li, j) => idx.set(li, j + 1)); });
  const sel = n => n.parentNode === nQ.root ? `#nEditor .ql-editor > :nth-child(${idx.get(n)})` : `#nEditor .ql-editor > :nth-child(${idx.get(n.parentNode)}) > :nth-child(${idx.get(n)})`;
  const css = [];
  nQ.getLines().forEach((line, i) => {
    const x = lv[i]; if (!x || !idx.has(line.domNode)) return;
    let d;
    if (x.kid) { const k = all.find(y => y.id === x.kid); d = k ? base - nLevel(k) : 0; }
    else if (x.l < 0) d = nView && line === here && nView.nextLvl != null ? base - nView.nextLvl : 0;
    else d = nView ? base - x.l : x.l;
    if (d > 0) css.push(`${sel(line.domNode)}{margin-left:${d * N_STEP}px}`);
  });
  st.textContent = css.join('\n');
}
function nDaysNow() {
  const box = $('nDays'); if (!box || !nQ) return;
  if (nId !== N_HUB || nHist) { box.innerHTML = ''; return; }
  const side = document.querySelector('.nside'), room = nQ.container.getBoundingClientRect().left - (side ? side.getBoundingClientRect().right : 0);
  box.hidden = room < 130; if (box.hidden) return;   // (only when there's room for them beside the writing)
  const yr = new Date().getFullYear(); let last = '', lastT = 0, html = '';
  nQ.getLines().forEach(line => {
    const i = nQ.getIndex(line), t = nTimes[i]; if (!t) return;
    const d = qDay(new Date(t)), when = new Date(t), clock = when.toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'});
    if (d !== last) html += `<div class="nday" style="top:${nQ.getBounds(i).top}px">${when.toLocaleDateString([], {weekday: 'short', month: 'short', day: 'numeric', year: when.getFullYear() === yr ? undefined : 'numeric'})}<small>${clock}</small></div>`;
    else if (t - lastT > 3 * 36e5) html += `<div class="nday" style="top:${nQ.getBounds(i).top}px"><small>${clock}</small></div>`;
    if (d !== last || t > lastT) { last = d; lastT = t; }
  });
  box.innerHTML = html;
}
addEventListener('resize', () => { if (page === 'inp') nDecor(); });

/* --- a tag's page as a view of the Dochub --- */
let nView = null;   // {tag, segs: [{snip, vs (where it starts on this page), len, a (where it starts in the Dochub)} | {kid, vs, len: 1}], nextLvl}
const nViewBase = () => { const t = nView && all.find(x => x.id === nView.tag); return t ? nLevel(t) - 1 : 0; };
const nSegId = x => x.kid || x.snip;
function nItems(t, mode) {
  mode = mode || (t.sort === 'custom' ? 'custom' : 'chrono');
  const pos = nSnipPos({cur: nDoc.ops}), when = s => { const p = pos.get(s.id); return (p && nTimes[p[0]]) || +new Date(s.created); };
  const first = k => Math.min(+new Date(k.created) || Infinity, ...[...nUnderTag(k.id)].flatMap(id => nSnips().filter(s => s.tags.includes(id) && pos.has(s.id)).map(when)));
  const l = [...nSnips().filter(s => s.tags.includes(t.id) && pos.has(s.id)).map(s => ({id: s.id, s, t: when(s)})), ...nKids(t.id).map(k => ({id: k.id, k, t: first(k)}))];
  l.sort((a, b) => a.t - b.t);
  if (mode === 'custom') { const ord = t.order || [], at = id => { const i = ord.indexOf(id); return i < 0 ? 1e9 : i; }; l.sort((a, b) => at(a.id) - at(b.id)); }
  return l;
}
function nViewBuild() {
  const t = all.find(x => x.id === nId), pos = nSnipPos({cur: nDoc.ops}), segs = []; let d = new (nDelta())();
  nItems(t).forEach(it => {
    if (it.k) { segs.push({kid: it.k.id, vs: d.length(), len: 1}); d = d.insert({ntag: it.k.id}); return; }
    const [a, b] = pos.get(it.s.id);
    segs.push({snip: it.s.id, vs: d.length(), len: b - a, a});
    d = d.concat(nDoc.slice(a, b)).insert('\n');
  });
  if (segs.length) d = d.insert('\n');   // (an empty line at the end, for new writing)
  nView = {tag: t.id, segs};
  nQ.setContents(d, 'silent'); nDecor();
}
const nSegAt = i => nView && nView.segs.find(x => !x.kid && x.vs <= i && i <= x.vs + x.len);
function nRebuild() {
  const r = nQ.getSelection(), s = r && nSegAt(r.index), id = s && nSegId(s), off = s ? r.index - s.vs : 0;
  nViewBuild();
  const ns = id && nView.segs.find(x => nSegId(x) === id); if (r) nQ.setSelection(ns ? ns.vs + Math.min(off, ns.len) : Math.min(r.index, nQ.getLength() - 1), 0, 'silent');
}
const nViewToHub = i => { const s = nSegAt(i); return s ? s.a + i - s.vs : null; };
function nViewRange(i, len) { const s = nView.segs.find(x => !x.kid && x.vs <= i && i < x.vs + x.len); if (!s) return null; const e = Math.min(i + len, s.vs + s.len); return [s.a + i - s.vs, s.a + e - s.vs]; }
// an edit on a tag's page, made to the Dochub too (returns the Dochub's change, already applied to it)
function nViewChange(d) {
  const V = nView; if (!V) return null;
  const D = nDelta(), fresh = []; let p = 0, total = new D();
  const hub = (hd, cur) => { if (!hd.ops.length) return; nDoc = nDoc.compose(hd); total = total.compose(hd); V.segs.forEach(s => { if (!s.kid && s !== cur) s.a = hd.transformPosition(s.a); }); };
  for (const op of d.ops) {
    if (op.retain != null) {
      const n = typeof op.retain === 'number' ? op.retain : 1;
      if (op.attributes) V.segs.forEach(s => {   // formatting (bold and so on) on words in passages
        if (s.kid) return; const from = Math.max(p, s.vs), to = Math.min(p + n, s.vs + s.len); if (to <= from) return;
        const at = {...op.attributes}; delete at.snip; if (Object.keys(at).length) hub(new D().retain(s.a + from - s.vs).retain(to - from, at), s); });
      p += n;
    } else if (op.delete != null) {
      const end = p + op.delete;
      V.segs = V.segs.filter(s => !(s.kid && s.vs >= p && s.vs < end));   // (a tag inside, deleted from this page: it comes back next time)
      V.segs.forEach(s => { if (s.kid) return; const from = Math.max(p, s.vs), to = Math.min(end, s.vs + s.len); if (to > from) hub(new D().retain(s.a + from - s.vs).delete(to - from), s); });
      V.segs.forEach(s => { const from = Math.max(p, s.vs), to = Math.min(end, s.vs + s.len); s.len -= Math.max(0, to - from); s.vs -= Math.max(0, Math.min(end, s.vs) - p); });
    } else if (op.insert != null) {
      const str = typeof op.insert === 'string' ? op.insert : null, len = str ? str.length : 1, words = str && /[^\n]/.test(str);
      let s = null;
      if (str) {
        s = V.segs.find(x => !x.kid && x.vs < p && p < x.vs + x.len)   // inside a passage
          || (!str.startsWith('\n') && V.segs.find(x => !x.kid && p === x.vs + x.len))   // at its end, on the same line
          || (words && V.segs.find(x => !x.kid && p === x.vs));   // at its start
        if (!s && words) s = nNewSeg(p, hub);   // a line of its own: new writing
      }
      if (s) {
        const at = s.a + (p - s.vs), near = nDoc.slice(Math.max(s.a, at - 1), Math.max(s.a, at - 1) + 1).ops[0], had = near && near.attributes && near.attributes.snip;
        const mark = had && had.split(' ').includes(s.snip) ? had : s.snip, attrs = {...(op.attributes || {})}; delete attrs.snip;
        let hd = new D().retain(at);
        str.split('\n').forEach((part, k, l) => { if (part) hd = hd.insert(part, {...attrs, snip: mark}); if (k < l.length - 1) hd = hd.insert('\n', Object.fromEntries(Object.entries(attrs).filter(([key]) => ['header', 'list', 'blockquote', 'code-block'].includes(key)))); });
        hub(hd, s); s.len += len; if (s.fresh) fresh.push(s);
      }
      V.segs.forEach(x => { if (x !== s && x.vs >= p) x.vs += len; });
      p += len;
    }
  }
  if (fresh.length) setTimeout(() => fresh.forEach(s => nQ.formatText(s.vs, s.len, 'snip', s.snip, 'silent')));   // (so it can be hovered too)
  return total.ops.length ? total : null;
}
// new writing on a tag's page: a new passage at the end of the Dochub, tagged with this tag, kept where you wrote it here
function nNewSeg(p, hub) {
  const V = nView, t = all.find(x => x.id === V.tag), D = nDelta(), L = nDoc.length(), txt = nDocText({cur: nDoc.ops});
  let a = L - 1;
  if (L > 1 && txt[L - 2] !== '\n') { hub(new D().retain(L - 1).insert('\n')); a = L; }   // (a line of its own in the Dochub too)
  const s = {id: qId('sn'), kind: 'snip', is_public: false, note: N_HUB, tags: [t.id], created: new Date().toISOString(), text: '', versions: [], lvl: V.nextLvl != null && V.nextLvl < nViewBase() ? V.nextLvl : undefined};
  all.push(s); nUpsert([s]);
  const order = [...V.segs].sort((x, y) => x.vs - y.vs), before = order.filter(x => x.vs < p), after = order.filter(x => x.vs >= p);
  if (t.sort === 'custom' || after.length) nUpsert([{...t, sort: 'custom', order: [...before.map(nSegId), s.id, ...after.map(nSegId)]}]).then(nOrderBar);   // (not at the end: it's your order now)
  const seg = {snip: s.id, vs: p, len: 0, a, fresh: true}; V.segs.push(seg); V.nextLvl = undefined;
  return seg;
}
// Tab / Shift+Tab on a line of a tag's page: its passage one level smaller or bigger (never bigger than its tag allows)
async function nLineLevel(i, dir) {
  const V = nView, s = nSegAt(i), base = nViewBase();
  if (!s) { V.nextLvl = Math.max(0, Math.min(base, (V.nextLvl != null ? V.nextLvl : base) + dir)); nDecor(); return; }
  const sn = all.find(x => x.id === s.snip); if (!sn) return;
  const auto = nSnipLevel({...sn, lvl: undefined}), now = nSnipLevel(sn), next = Math.max(0, Math.min(auto, now + dir));
  if (next !== now) { await nUpsert([{...sn, lvl: next >= auto ? undefined : next}]); nDecor(); }
}
// Option + up/down: move the line's passage (or tag) one place on this page
async function nMoveItem(i, dir) {
  const V = nView, t = all.find(x => x.id === V.tag), order = [...V.segs].sort((x, y) => x.vs - y.vs);
  const s = nSegAt(i) || order.find(x => x.kid && (x.vs === i || x.vs === i - 1)); if (!s) return;
  const k = order.indexOf(s), j = k + dir; if (j < 0 || j >= order.length) return;
  [order[k], order[j]] = [order[j], order[k]];
  const off = i - s.vs, id = nSegId(s);
  await nUpsert([{...t, sort: 'custom', order: order.map(nSegId)}]);
  nViewBuild(); const ns = nView.segs.find(x => nSegId(x) === id); if (ns) nQ.setSelection(ns.vs + Math.min(off, ns.len), 0, 'silent');
  nOrderBar();
}
// the order of a tag's page (top bar) and its level (under its name)
function nOrderBar() {
  const el = $('nOrder'); if (!el) return;
  const t = nView && all.find(x => x.id === nView.tag);
  el.innerHTML = t ? `<button class="${t.sort !== 'custom' ? 'on' : ''}" data-act="nmode" data-v="chrono">When written</button><button class="${t.sort === 'custom' ? 'on' : ''}" data-act="nmode" data-v="custom">Your order</button>` : '';
}
function nTagHead() {
  const head = $('nTagHead'); if (!head) return;
  const t = all.find(x => x.id === nId);
  if (!t || !t.tag) { head.innerHTML = ''; return; }
  const lvl = nLevel(t), over = t.level ? nKids(t.id).filter(k => nLevel(k) >= t.level) : [];
  head.innerHTML = `<span class="nlvn">Level ${lvl}</span><button data-act="nlvd" aria-label="Smaller">-</button><button data-act="nlvu" aria-label="Bigger">+</button>${t.level ? '<button data-act="nlva">automatic</button>' : ''}
    ${over.length ? `<small class="nwarn">${over.map(k => esc(nTagName(k))).join(', ')} inside it ${over.length > 1 ? 'are' : 'is'} level ${Math.max(...over.map(k => nLevel(k)))}</small>` : ''}`;
}

/* --- the sidebar --- */
let nSort = (() => { try { return localStorage.getItem('nSort') || 'level'; } catch (e) { return 'level'; } })();
function nSide() {
  const box = $('nList'); if (!box) return;
  const q = key(nQ0.trim());
  box.innerHTML = `<button class="nrow nhubrow${nId === N_HUB ? ' on' : ''}" data-act="nopen" data-v="${N_HUB}"><span>Dochub</span><small>0</small></button>` + (q ? nFindHtml(q) : nTagsHtml());
}
const nTagRow = (t, pad = 10) => `<button class="nrow ntrow${t.id === nId ? ' on' : ''}" style="padding-left:${pad}px" draggable="true" data-act="nopen" data-v="${t.id}" data-drop="tag"><i style="background:${nTagColor(t)}"></i><span>${esc(nTagName(t))}</span><small>${nCount(t.id) || ''}</small></button>`;
function nTagsHtml() {
  const ts = nTags();
  const bar = `<div class="nsorts">${[['level', 'Level'], ['recent', 'Recent'], ['az', 'A to Z']].map(([k, l]) => `<button class="${nSort === k ? 'on' : ''}" data-act="nsort" data-v="${k}">${l}</button>`).join('')}<button class="nadd" data-act="nnewtag">+ Tag</button></div>`;
  if (!ts.length) return bar + '<p class="nnone">No tags yet. Select words and press Tab.</p>';
  if (nSort === 'level') {
    const by = new Map(); ts.forEach(t => { const l = nLevel(t); by.set(l, [...(by.get(l) || []), t]); });
    let html = '';
    for (let l = Math.max(...by.keys()) + 1; l >= 1; l--) { const g = (by.get(l) || []).sort((a, b) => nTagName(a).localeCompare(nTagName(b)));
      html += `<div class="nlvl${g.length ? '' : ' empty'}" data-drop="level" data-v="${l}">Level ${l}</div>${g.map(t => nTagRow(t)).join('')}`; }
    return bar + html;
  }
  if (nSort === 'recent') {
    const last = t => nSnips().filter(s => s.tags.includes(t.id)).reduce((m, s) => s.created > m ? s.created : m, t.updated || t.created || '');
    return bar + ts.sort((a, b) => last(b).localeCompare(last(a))).map(t => nTagRow(t)).join('');
  }
  const tree = (t, d, seen) => seen.has(t.id) ? '' : nTagRow(t, 10 + d * 14) + nKids(t.id).sort((a, b) => nTagName(a).localeCompare(nTagName(b))).map(k => tree(k, d + 1, new Set([...seen, t.id]))).join('');
  return bar + ts.filter(t => !(t.parents || []).some(p => ts.some(x => x.id === p))).sort((a, b) => nTagName(a).localeCompare(nTagName(b))).map(t => tree(t, 0, new Set())).join('');
}
// searching: tags by name, and every place in the Dochub the words appear
function nFindHtml(q) {
  const ts = nTags().filter(t => key(nTagName(t)).includes(q));
  const txt = nId === N_HUB && nQ ? nQ.getText() : nDoc ? nDocText({cur: nDoc.ops}) : '', low = key(txt), hits = [];
  for (let i = low.indexOf(q); i >= 0 && hits.length < 50; i = low.indexOf(q, i + q.length)) hits.push(i);
  return (ts.length ? `<p class="nsub">Tags</p>${ts.map(t => nTagRow(t)).join('')}` : '')
    + (hits.length ? `<p class="nsub">In the Dochub (${hits.length}${hits.length === 50 ? '+' : ''})</p>${hits.map(i => `<button class="nrow nhit" data-act="njump" data-v="${i}" data-k="${q.length}"><small>${esc(txt.slice(Math.max(0, i - 24), i))}<b>${esc(txt.slice(i, i + q.length))}</b>${esc(txt.slice(i + q.length, i + q.length + 40))}</small></button>`).join('')}` : '')
    || '<p class="nnone">Nothing found.</p>';
}

/* --- dragging: words onto a tag (tags them), a tag onto a tag (puts it inside), a tag onto a level (sets it) --- */
let nDrag = null;
const nDropOk = (el, d) => d && (el.dataset.drop === 'tag' ? d.kind === 'words' || (d.kind === 'tag' && d.id !== el.dataset.v) : el.dataset.drop === 'level' && d.kind === 'tag');
document.addEventListener('dragstart', ev => {
  if (page !== 'inp') return;
  const el = ev.target.nodeType === 1 ? ev.target : ev.target.parentElement, tr = el && el.closest('.ntrow');
  if (tr) { nDrag = {kind: 'tag', id: tr.dataset.v}; ev.dataTransfer.setData('text/plain', tr.textContent.trim()); ev.dataTransfer.effectAllowed = 'move'; }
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
  if (el.dataset.drop === 'tag' && d.kind === 'words') { if (await nTagSel(d.r.index, d.r.length, [v])) flash(`Tagged ${nTagName(all.find(x => x.id === v))}`); }
  else if (el.dataset.drop === 'tag') await nPutInside(t, all.find(x => x.id === v));
  else if (el.dataset.drop === 'level') { await nUpsert([{...t, level: +v}]); flash(`${nTagName(t)} is now level ${v}`); }
  nSide(); nInfo(); nTagHead(); nDecor();
});

/* --- clicks --- */
document.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-act]'); if (!b || page !== 'inp') return;
  const a = b.dataset.act, v = b.dataset.v, t = all.find(x => x.id === nId);
  if (a === 'nsort') { nSort = v; try { localStorage.setItem('nSort', v); } catch (e) {} nSide(); }
  else if (a === 'nmode' && nView) { await nUpsert([{...t, sort: v === 'custom' ? 'custom' : undefined, order: v === 'custom' && !t.order ? nItems(t).map(x => x.id) : t.order}]); nRebuild(); nOrderBar(); }
  else if ((a === 'nlvd' || a === 'nlvu' || a === 'nlva') && t && t.tag) {
    const next = a === 'nlva' ? null : Math.max(1, nLevel(t) + (a === 'nlvu' ? 1 : -1));
    await nUpsert([{...t, level: next == null || (!t.level && next === nLevelAuto(t)) ? undefined : next}]);
    nTagHead(); nSide(); nInfo(); nQ.root.querySelectorAll(':scope > .ntref').forEach(nRefDraw); nDecor();
  }
  else if (a === 'njump' || a === 'nsrc') {
    nJump = a === 'nsrc' ? {snip: v} : {i: +v, len: +b.dataset.k}; nHovHide();
    if (nId === N_HUB) nLand(); else { await nFlush(); nav('/inp'); }
  }
});
