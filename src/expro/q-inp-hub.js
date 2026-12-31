/* ===== INP: THE DOCHUB, A TAG'S PAGE AS A VIEW OF IT, INDENTATION, THE SIDEBAR, DRAGGING.
   - THE DOCHUB is level 0 and holds every word, in the order written. INP opens on it, at the end. Each new day is marked
     in the margin (and the time, after a break of a few hours), when there's room beside the writing.
   - INDENTATION shows levels, the same way everywhere: the biggest thing on the page sits at the left edge and each level
     smaller steps further in (on a tag's page, the biggest is the tag's own level, one below the tag; in the Dochub, the
     biggest level written so far). Small, raw writing drifts inward; that's fine, it gets rewritten into bigger ideas.
   - A TAG'S PAGE is its passages and the tags inside it (as names you can expand), in the order they were written or in
     your own order (Option + up/down moves the line you're on). It's plain text you edit like any page:
       writing on a new line is new writing: it goes to the end of the Dochub, tagged with this tag (and stays where you
       wrote it on this page), and while you're still on the page it keeps going into the Dochub as you write;
       changing a passage that was already there changes it in the Dochub too (one copy of every word; each change is
       kept with its time). Right-clicking tagged words shows their level, tags and edit history, and tags selected words.
       Tab and Shift+Tab indent and un-indent, as anywhere. Drag the handle at a line's left (or Option + up/down) to move it.
       Right-clicking a blank line (or words you just typed) finds a tag by its name or by words inside it and puts it
       inside this tag, right there.
   Older data: passages once had their own edited copy (cur); nFoldBack puts those words back into the Dochub (keeping the old copy as was).
   - Sidebar: the Dochub, then tags by level (highest first; within one, the latest changed first), most recent, or A to Z. Drag words onto a tag to tag them,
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
  // a passage that touches a table takes the whole table (all its cells, empty ones too, and its last line break)
  const tb = []; let at = 0, ls = 0;
  c.forEach(o => { const str = typeof o.insert === 'string' ? o.insert : null, len = str ? str.length : 1, tbl = o.attributes && o.attributes.table;
    if (str) for (let k = 0; k < len; k++) if (str[k] === '\n') { const nl = at + k; if (tbl) { const l = tb[tb.length - 1]; if (l && l[1] === ls - 1) l[1] = nl; else tb.push([ls, nl]); } ls = nl + 1; }
    at += len; });
  const own = tb.length ? nSnips().filter(s => s.tb && !p.has(s.id)) : [];   // a table with no words in it has nothing to carry the passage's mark: found by its rows
  if (own.length) { const rows = tb.map(() => new Set()); let a = 0; c.forEach(o => { const id = o.attributes && o.attributes.table, len = typeof o.insert === 'string' ? o.insert.length : 1; if (id) { const k = tb.findIndex(([ts, te]) => a >= ts && a <= te); if (k >= 0) rows[k].add(id); } a += len; });
    own.forEach(s => { const k = rows.findIndex(r => s.tb.some(id => r.has(id))); if (k >= 0) p.set(s.id, [tb[k][0], tb[k][1] + 1]); }); }
  if (tb.length) p.forEach(r => tb.forEach(([ts, te]) => { if (r[0] > ts && r[0] <= te) r[0] = ts; if (r[1] > ts && r[1] <= te + 1) r[1] = te + 1; }));
  // a whole voice memo that was tagged: the passage starts at its player
  const mp = new Map(); let mi = 0; c.forEach(o => { if (o.insert && o.insert.nmemo) mp.set(o.insert.nmemo.id, mi); mi += typeof o.insert === 'string' ? o.insert.length : 1; });
  if (mp.size) p.forEach((r, id) => { const s = all.find(x => x.id === id); if (s && s.memo && mp.has(s.memo) && mp.get(s.memo) < r[0]) r[0] = mp.get(s.memo); });
  nPosMemo.set(c, p); return p;
}
// the change that marks some words as a passage (keeping any passage already on them: overlaps carry both ids; line breaks stay unmarked)
function nSnipDelta(doc, at, len, id) {
  let d = new (nDelta())().retain(at);
  doc.slice(at, at + len).ops.forEach(o => {
    if (typeof o.insert !== 'string' && !nPic(o)) { d = d.retain(1); return; }
    const had = o.attributes && o.attributes.snip, v = had ? (had.split(' ').includes(id) ? had : had + ' ' + id) : id;
    if (nPic(o)) { d = d.retain(1, {snip: v}); return; }
    o.insert.split('\n').forEach((p, k, l) => { if (p) d = d.retain(p.length, {snip: v}); if (k < l.length - 1) d = d.retain(1); });
  });
  return d;
}

// where a passage's words are: the Dochub, or (if it was tagged inside an edited version) that edited version
const nSrcDoc = s => { if (!s.in) return nDoc; const p = all.find(x => x.id === s.in); return new (nDelta())((p && p.cur) || []); };
const nSrcRange = s => nSnipPos({cur: s.in ? ((all.find(x => x.id === s.in) || {}).cur || []) : nDoc.ops}).get(s.id) || null;

/* --- making the Dochub (the first time INP opens) --- */
let nHubBusy = null;
async function nHubMake(h) {   // (only ever added, never put over one that's there)
  if (!inpLoaded || offline) return; const {error} = await sb.from('items').insert(row(h)); if (error) return flash('INP could not start its Dochub: ' + error.message); all.push(h);
}
const nHubEnsure = () => nHub() ? Promise.resolve() : nHubBusy || (nHubBusy = nHubMake({id: N_HUB, kind: 'note', hub: true, is_public: false, cur: [{insert: '\n'}], text: '', words: 0, mins: 0, created: new Date().toISOString(), updated: new Date().toISOString()}).finally(() => { nHubBusy = null; }));

/* --- landing: the end of the Dochub, or a passage you asked for (a search result, "See it in the Dochub") --- */
let nJump = null;
function nLand() {
  if (!nQ || nHist) return;
  const j = nJump; nJump = null;
  let at = null, len = 0;
  if (N_VIEW[nPg]) { const w = nWere.get(nPg); if (w) scrollTo(0, w.y); return; }
  if (nDocOn()) { if (nInId) return; const w = nWere.get(N_DOC); if (w && !nPhone()) scrollTo(0, w.y); nNewFocus(!w || nPhone()); return; }
  const were = !j && nWere.get(nPg);   // (back on a page you were on: where you were)
  if (were && were.sel) { nQ.setSelection(Math.min(were.sel.index, nQ.getLength() - 1), 0, 'silent'); nQ.focus({preventScroll: true}); scrollTo(0, were.y); if (nSpotAt(were.sel.index)) nIdeaSee(were.sel.index); nCursor(were.sel.index); nHere(were.sel.index); return; }
  if (!nView) {   // the Dochub: places are counted in the whole Dochub; if one is tucked away, its day opens
    nArchOff();
    let h = null; if (j && j.snip) { const p = nSnipPos({cur: nDoc.ops}).get(j.snip); if (p) { h = p[0]; len = p[1] - p[0]; } } else if (j && j.i != null) { h = j.i; len = j.len || 0; }
    if (h != null) { if (h < nWin.a || h >= nWinB()) { nWinShow(nWinAt(h)); nWinBar(); nDecor(); } at = h - nWin.a; }
  }
  else if (j && j.snip) { const p = nSnipPos({cur: nQ.getContents().ops}).get(j.snip); if (p) { at = p[0]; len = p[1] - p[0]; } }
  if (at == null) at = nQ.getLength() - 1;
  if (!len && nSpotAt(at)) { nIdeaSee(at); if (!j && nView.segs.length) scrollTo(0, 0); return; }   // (a Level 3 or more: the new line)
  nQ.setSelection(at, len, 'silent'); nQ.focus();
  if (j || !nView) { const b = nQ.getBounds(at), top = nQ.container.getBoundingClientRect().top + scrollY + b.top; scrollTo(0, top - innerHeight * (j ? 1 / 3 : 0.55)); }   // (the end of your writing sits mid-screen, not at the very bottom)
  else scrollTo(0, 0);
  nCursor(at); nHere(at);
}

/* --- what's drawn around the writing: tag colors in the Dochub, and the days in the Dochub's margin --- */
let nDecT = 0;
const nDecor = () => { clearTimeout(nDecT); nDecT = setTimeout(() => { nIndent(); nDaysNow(); nGrips(); nToolsNow(); nNewPlace(); }, 120); };
const nWashOf = (v, page) => {   // the tag whose color washes a passage's words
  const c = [];   // every tag on these words, with when it was put on (a tie between levels goes to the one tagged first)
  v.split(' ').forEach(id => { const sn = all.find(x => x.id === id); if (sn && !sn.gone) (sn.tags || []).forEach((tid, k) => { const t = tid !== page && all.find(x => x.id === tid); if (t) c.push({t, l: nLevel(t), w: sn.created || '', k}); }); });
  c.sort((a, b) => a.l - b.l || a.w.localeCompare(b.w) || a.k - b.k); return c[0] && c[0].t;
};
function nIndent() {   // tagged words get a faint wash in the color of the smallest tag they're in (on a tag's page: of their other tags)
  const st = $('nLvStyle') || document.head.appendChild(Object.assign(document.createElement('style'), {id: 'nLvStyle'}));
  if (!nQ || nHist) { st.textContent = ''; return; }
  const page = nView && nView.tag;
  const seen = new Set(), css = [];
  nQ.getContents().ops.forEach(o => { const v = o.attributes && o.attributes.snip; if (!v || seen.has(v)) return; seen.add(v);
    const best = nWashOf(v, page);
    if (best) css.push(`#nEditor .nsnip[data-s="${v}"]{background:color-mix(in srgb, ${nTagColor(best)} 16%, transparent)}`); });
  // the tags opened up on this page: their words are washed as on their own pages
  nQ.root.querySelectorAll('.ntref>.ntrb').forEach(b => { const own = b.parentElement.dataset.v, did = new Set(); b.querySelectorAll('.nsnip').forEach(w => { const v = w.dataset.s; if (did.has(v) || w.closest('.ntrb') !== b) return; did.add(v); const c = nWashOf(v, own); css.push(`#nEditor .ntref[data-v="${own}"]>.ntrb>:not(.ntref) .nsnip[data-s="${v}"]{background:${c ? `color-mix(in srgb, ${nTagColor(c)} 16%, transparent)` : 'none'}}`); }); });
  st.textContent = css.join('\n');
}
function nDaysNow() {
  const box = $('nDays'); if (!box || !nQ) return;
  if (nId !== N_HUB || nHist || nArch) { box.innerHTML = ''; return; }
  const side = document.querySelector('.nside'), room = nQ.container.getBoundingClientRect().left - (side ? side.getBoundingClientRect().right : 0);
  box.hidden = room < 130; if (box.hidden) return;   // (only when there's room for them beside the writing)
  const yr = new Date().getFullYear(); let last = '', lastT = 0, html = '';
  nQ.getLines().forEach(line => {
    const i = nQ.getIndex(line), t = nTimes[i + nWin.a]; if (!t) return;
    const d = qDay(new Date(t)), when = new Date(t), clock = when.toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'});
    if (d !== last) html += `<div class="nday" style="top:${nQ.getBounds(i).top}px">${when.toLocaleDateString([], {weekday: 'short', month: 'short', day: 'numeric', year: when.getFullYear() === yr ? undefined : 'numeric'})}<small>${clock}</small></div>`;
    else if (t - lastT > 3 * 36e5) html += `<div class="nday" style="top:${nQ.getBounds(i).top}px"><small>${clock}</small></div>`;
    if (d !== last || t > lastT) { last = d; lastT = t; }
  });
  box.innerHTML = html;
}
addEventListener('resize', () => { if (page === 'inp') nDecor(); });

/* --- a tag's page as a view of the Dochub --- */
let nView = null, nFresh = new Set(), nOwnDirty = new Set();   // nFresh: passages written new on this visit to the page   // {tag, segs: [{snip, vs (where it starts on this page), len, a (where it starts in the Dochub)} | {kid, vs, len: 1}], nextLvl}
const nViewBase = () => { const t = nView && all.find(x => x.id === nView.tag); return t ? nLevel(t) - 1 : 0; };
const nSegId = x => x.kid || x.snip;
function nItems(t, mode) {
  mode = mode || (t.sort === 'custom' ? 'custom' : 'chrono');
  const pos = nSnipPos({cur: nDoc.ops}), when = s => { const p = !s.in && pos.get(s.id); const c = +new Date(s.created) || Infinity; return Math.min((p && nTimes[p[0]]) || c, c); }, has = s => s.cur || (s.in ? nSrcRange(s) : pos.has(s.id));
  const first = k => Math.min(+new Date(k.created) || Infinity, ...[...nUnderTag(k.id)].flatMap(id => nSnips().filter(s => s.tags.includes(id) && has(s)).map(when)));
  const l = [...nSnips().filter(s => s.tags.includes(t.id) && has(s)).map(s => ({id: s.id, s, t: when(s)})), ...nKids(t.id).map(k => ({id: k.id, k, t: first(k)}))];
  l.sort((a, b) => a.t - b.t);
  if (t.graveyard) l.sort((a, b) => (Date.parse(b.s && b.s.died) || 0) - (Date.parse(a.s && a.s.died) || 0));   // (the graveyard: what you deleted last comes first)
  if (mode === 'custom') { const ord = t.order || [], at = id => { const i = ord.indexOf(id); return i < 0 ? 1e9 : i; }; l.sort((a, b) => at(a.id) - at(b.id)); }
  return l;
}
// a line's own formatting (numbered list, heading, quote...): it lives on the newline that ends the line
const N_BLK = ['list', 'header', 'blockquote', 'code-block', 'indent', 'align', 'table'];
const nBlk = at => { const o = {}; N_BLK.forEach(k => { if (at && at[k] != null) o[k] = at[k]; }); return o; };
const nBlkSame = (x, y) => N_BLK.every(k => (x[k] == null ? null : x[k]) === (y[k] == null ? null : y[k]));
const nNlMemo = new WeakMap();   // (every line's end, found once for each version of the text)
function nNlAt(doc, i) {   // the first newline at or after i, and its formatting
  let l = nNlMemo.get(doc.ops);
  if (!l) { l = []; let p = 0; doc.ops.forEach(o => { if (typeof o.insert !== 'string') { p++; return; } for (let k = o.insert.indexOf('\n'); k >= 0; k = o.insert.indexOf('\n', k + 1)) l.push([p + k, o.attributes]); p += o.insert.length; }); nNlMemo.set(doc.ops, l); }
  let a = 0, b = l.length; while (a < b) { const m = (a + b) >> 1; if (l[m][0] < i) a = m + 1; else b = m; }
  return a < l.length ? {at: l[a][0], a: nBlk(l[a][1])} : null;
}
// the formatting of the line a passage ends on: its edited version's own, or its source's
function nSegNl(s) {
  const plain = !s.own && !s.inSrc, sn = plain ? null : all.find(x => x.id === s.snip); if (!plain && !sn) return {};
  if (plain) { if (s.len && nDocText({cur: nDoc.ops})[s.a + s.len - 1] === '\n') return {}; const n = nNlAt(nDoc, s.a + s.len); return n ? n.a : {}; }
  if (s.len && (s.own ? nDocText({cur: sn.cur}) : nDocText({cur: nSrcDoc({in: s.inSrc}).ops}).slice(s.a, s.a + s.len)).endsWith('\n')) return {};   // (ends with a table: the line after it is plain)
  if (s.own) return nBlk(sn.nl);
  if (s.inSrc) { const par = all.find(x => x.id === s.inSrc), n = nNlAt(nSrcDoc({in: s.inSrc}), s.a + s.len); return n ? n.a : nBlk(par && par.nl); }
}
const nNlFmt = sg => { const f = nSegNl(sg); return Object.keys(f).length ? f : undefined; };
function nViewMake(id = nId) {   // what a tag's page holds right now: {tag, segs, d}
  const t = all.find(x => x.id === id), pos = nSnipPos({cur: nDoc.ops}), segs = [], glue = t.glue || {}, gaps = t.gaps || {}; let d = new (nDelta())(), nl = null, prev = null;
  const lineEnd = () => { if (nl) { d = d.insert('\n', nl.f); if (nl.gap) d = d.insert('\n'.repeat(nl.gap)); } nl = null; };   // (then the blank lines you left after it on this page)
  const put = (sg, words) => {   // a passage; joined onto the line before it if you joined them on this page
    if (nl && prev && glue[sg.snip] === prev && !nl.tbl && !(words.ops[0] && words.ops[0].attributes && words.ops[0].attributes.table)) nl = null; else lineEnd();   // (never two tables side by side: they'd merge)
    sg.vs = d.length(); segs.push(sg); d = d.concat(words); const lo = words.ops[words.ops.length - 1]; nl = {f: nNlFmt(sg), tbl: !!(lo && lo.attributes && lo.attributes.table), gap: gaps[sg.snip] || 0}; prev = sg.snip;
  };
  // passages whose words overlap (two passages in one table, say) show once, as one stretch: never the same words twice
  const its = nItems(t), cl = new Map();
  its.filter(it => it.s && !it.s.cur && !it.s.in && pos.get(it.s.id)).map(it => ({id: it.s.id, a: pos.get(it.s.id)[0], b: pos.get(it.s.id)[1]})).sort((x, y) => x.a - y.a)
    .reduce((g, r) => { const last = g[g.length - 1]; if (last && r.a < last.b) { last.b = Math.max(last.b, r.b); last.ids.push(r.id); } else g.push({a: r.a, b: r.b, ids: [r.id]}); return g; }, [])
    .forEach(g => g.ids.forEach(id => cl.set(id, g)));
  its.forEach(it => {
    if (it.k) { lineEnd(); prev = null; segs.push({kid: it.k.id, vs: d.length(), len: 1}); d = d.insert({ntag: it.k.id}); if (gaps[it.k.id]) d = d.insert('\n'.repeat(gaps[it.k.id])); return; }   // (and the blank lines you left after it)
    if (it.s.cur) {   // an edited version: its own words
      const c = new (nDelta())(it.s.cur);
      return put({snip: it.s.id, len: c.length(), own: true}, c.compose(nSnipDelta(c, 0, c.length(), it.s.id)));
    }
    if (it.s.in) {   // tagged inside an edited version: its words, from there
      const r = nSrcRange(it.s); if (!r) return;
      return put({snip: it.s.id, len: r[1] - r[0], a: r[0], inSrc: it.s.in}, nSrcDoc(it.s).slice(r[0], r[1]));
    }
    const g = cl.get(it.s.id); if (!g || g.shown) return; g.shown = true;
    put({snip: it.s.id, len: g.b - g.a, a: g.a, fresh: nFresh.has(it.s.id) || undefined}, nDoc.slice(g.a, g.b));
  });
  lineEnd();
  if (segs.length) d = d.insert('\n');   // (an empty line at the end, for new writing)
  return {tag: t.id, segs, d};
}
function nViewBuild() { const {tag, segs, d} = nViewMake(); nView = {tag, segs}; nQ.setContents(d, 'silent'); nNewPlace(); nDecor(); }
// something was saved elsewhere: the page is only drawn again if its own words changed (was: nViewMake from before)
function nReview(was, pos0) {
  if (!was || was.tag !== nId) return nRebuild();
  const now = nViewMake(), pos = nSnipPos({cur: nDoc.ops});
  if (JSON.stringify(now.d.ops) === JSON.stringify(was.d.ops) && nView.segs.every(s => s.kid || s.own || s.inSrc || (pos0.has(s.snip) && pos.has(s.snip)))) {
    nView.segs.forEach(s => { if (!s.kid && !s.own && !s.inSrc) s.a += pos.get(s.snip)[0] - pos0.get(s.snip)[0]; }); return;   // (the same words, further along in the Dochub)
  }
  nRebuild(); nQ.history.clear();   // (undo would undo the wrong words)
}
const nSegAt = i => nView && nView.segs.find(x => !x.kid && x.vs <= i && i <= x.vs + x.len);
function nRebuild() {
  const r = nQ.getSelection(), s = r && nSegAt(r.index), id = s && nSegId(s), off = s ? r.index - s.vs : 0;
  nViewBuild();
  const ns = id && nView.segs.find(x => nSegId(x) === id); if (r) nQ.setSelection(ns ? ns.vs + Math.min(off, ns.len) : Math.min(r.index, nQ.getLength() - 1), 0, 'silent');
}
const nViewToHub = i => { const s = nSegAt(i); return s && !s.own && !s.inSrc ? s.a + i - s.vs : null; };
// some words on a tag's page, where they really are: in the Dochub (src none) or in a passage's edited version (src: its id)
function nViewRange(i, len) {
  const s = nView.segs.find(x => !x.kid && x.vs <= i && i < x.vs + x.len); if (!s) return null;
  const e = Math.min(i + len, s.vs + s.len), base = s.own ? 0 : s.a;
  return {a: base + i - s.vs, b: base + e - s.vs, src: s.own ? s.snip : s.inSrc};
}
// an edit on a tag's page is the same edit in the Dochub (returns the Dochub's change, already applied to it);
// new writing goes to the end of the Dochub. (Each change is kept with its time, so the history is there to the minute.)
const nTbDue = new Set();
function nTblKeep(s) {   // a passage that's an empty table remembers its rows, so it stays on its page (see nSnipPos)
  if (s.kid || s.own || s.inSrc || !s.len) return; const sn = all.find(x => x.id === s.snip); if (!sn) return;
  const ops = nDoc.slice(s.a, s.a + s.len).ops, rows = [...new Set(ops.map(o => o.attributes && o.attributes.table).filter(Boolean))]; if (!rows.length || (!sn.tb && ops.some(o => o.attributes && String(o.attributes.snip || '').split(' ').includes(sn.id)))) return;
  if (JSON.stringify(rows) !== JSON.stringify(sn.tb)) { sn.tb = rows; nTbDue.add(sn.id); nPosMemo.delete(nDoc.ops); }
}
function nViewChange(d, old) {
  const V = nView; if (!V) return null;
  const D = nDelta(), touched = new Set(); let p = 0, total = new D(), own = false;
  const hub = (hd, cur) => { if (!hd.ops.length) return; nDoc = nDoc.compose(hd); total = total.compose(hd); V.segs.forEach(s => { if (!s.kid && !s.own && !s.inSrc && s !== cur) s.a = hd.transformPosition(s.a); }); };
  // a table's rows or columns changed: Quill describes it loosely (it may turn the line under the table into a cell and add
  // a fresh line after it), so the whole table is copied over from this page into the Dochub instead
  if (old && d.ops.some(o => o.attributes && 'table' in o.attributes)) {
    let q = 0, at = null;
    for (const o of d.ops) { if (o.attributes && 'table' in o.attributes) { at = q; break; } if (o.retain != null) q += typeof o.retain === 'number' ? o.retain : 1; else if (o.delete != null) q += o.delete; }
    const os = nTblSpans(old), oi = os.findIndex(([a, b]) => a <= at && at <= b), ot = os[oi], s = ot && V.segs.find(x => !x.kid && !x.own && !x.inSrc && x.vs <= ot[0] && ot[1] <= x.vs + x.len);
    if (ot && s) {
      const nd = nQ.getContents(), ns = nTblSpans(nd), np = d.transformPosition(ot[0]), nt = ns.length === os.length ? ns[oi] : nTblSpans(nd).find(([a, b]) => a <= np && np < b) || nTblSpans(nd).find(([a, b]) => a <= ot[0] && ot[0] < b);
      if (nt) {
        let put = new D();
        nd.slice(nt[0], nt[1]).ops.forEach(o => { const a = {...(o.attributes || {})}, had = a.snip; delete a.snip;
          const mark = had ? (had.split(' ').includes(s.snip) ? had : had + ' ' + s.snip) : s.snip;
          if (typeof o.insert !== 'string') { if (nPic(o)) a.snip = mark; put = put.insert(o.insert, Object.keys(a).length ? a : undefined); return; }
          o.insert.split('\n').forEach((x, k, l) => { if (x) put = put.insert(x, {...a, snip: mark}); if (k < l.length - 1) put = put.insert('\n', Object.keys(a).length ? a : undefined); }); });
        const grow = (nt[1] - nt[0]) - (ot[1] - ot[0]);
        const ha = s.a + ot[0] - s.vs; hub(new D().retain(ha).concat(nDoc.slice(ha, ha + ot[1] - ot[0]).diff(put)), s);   // (only what's different: the cells that stay keep the time they were written)
        s.len += grow; V.segs.forEach(x => { if (x !== s && x.vs >= ot[1]) x.vs += grow; }); nTblKeep(s);
        return total.ops.length ? total : null;
      }
    }
  }
  const edit = (s, local) => {   // a change to one passage, counted from its start
    if (!local.ops.length) return;
    if (!s.own && !s.inSrc) hub(new D().retain(s.a).concat(local), s);   // (the same words in the Dochub change)
    else { nOwnApply(s, local); own = true; }
    touched.add(s);
  };
  for (const op of d.ops) {
    if (op.retain != null) {
      const n = typeof op.retain === 'number' ? op.retain : 1;
      if (op.attributes) V.segs.forEach(s => {   // formatting (bold and so on) on words in passages
        if (s.kid) return; const from = Math.max(p, s.vs), to = Math.min(p + n, s.vs + s.len); if (to <= from) return;
        const at = {...op.attributes}; delete at.snip; if (Object.keys(at).length) edit(s, new D().retain(from - s.vs).retain(to - from, at)); });
      p += n;
    } else if (op.delete != null) {
      const end = p + op.delete, joins = [];
      for (let k = p; k < end; k++) { const X = V.segs.find(x => !x.kid && x.vs + x.len === k), Y = X && V.segs.find(y => !y.kid && y !== X && y.vs === k + 1); if (X && Y) joins.push([X, Y]); }   // (a line break between two passages)
      V.segs = V.segs.filter(s => !(s.kid && s.vs >= p && s.vs < end));   // (a tag inside, deleted from this page: it comes back next time)
      V.segs.forEach(s => { if (s.kid) return; const from = Math.max(p, s.vs), to = Math.min(end, s.vs + s.len); if (to > from) edit(s, new D().retain(from - s.vs).delete(to - from)); });
      V.segs.forEach(s => { const from = Math.max(p, s.vs), to = Math.min(end, s.vs + s.len); s.len -= Math.max(0, to - from); s.vs -= Math.max(0, Math.min(end, s.vs) - p); });
      joins.forEach(([X, Y]) => { if (X.len > 0 && Y.len > 0 && X.vs + X.len === Y.vs) nGlue(Y.snip, X.snip); });
    } else if (op.insert != null) {
      const str = typeof op.insert === 'string' ? op.insert : null, len = str ? str.length : 1, pic = nPic(op), words = pic || (str && /[^\n]/.test(str));
      let s = null;
      if (str && str.includes('\n')) V.segs.forEach(Y => { const g = nView.tag && (all.find(x => x.id === V.tag).glue || {})[Y.snip]; if (g && Y.vs === p && V.segs.some(X => X.snip === g && X.vs + X.len === p)) nGlue(Y.snip, null); });
      const tblNl = str && !words && op.attributes && op.attributes.table;   // (rows of a table, as Quill adds them)
      if (str || pic) {
        s = (tblNl && V.segs.find(x => !x.kid && x.len && p === x.vs + x.len && nQ.getText(p - 1, 1) === '\n' && nQ.getFormat(p - 1, 1).table))   // more rows at a table's end
          || V.segs.find(x => !x.kid && x.vs < p && p < x.vs + x.len)   // inside a passage
          || ((pic || !str.startsWith('\n')) && V.segs.find(x => !x.kid && p === x.vs + x.len))   // at its end, on the same line
          || (words && V.segs.find(x => !x.kid && p === x.vs));   // at its start
        if (!s && (words || (op.attributes && op.attributes.table))) s = nNewSeg(p, hub);   // a line of its own (or a new table): new writing
      }
      if (s) {
        const off = p - s.vs, attrs = {...(op.attributes || {})}; delete attrs.snip;
        const blk = Object.fromEntries(Object.entries(attrs).filter(([k]) => N_BLK.includes(k)));
        const ins = mark => { let x = new D().retain(off); if (pic) return x.insert(op.insert, mark ? {...attrs, snip: mark} : attrs); str.split('\n').forEach((part, k, l) => { if (part) x = x.insert(part, mark ? {...attrs, snip: mark} : attrs); if (k < l.length - 1) x = x.insert('\n', blk); }); return x; };
        if (!s.own && !s.inSrc) {
          const at = s.a + off, near = nDoc.slice(Math.max(s.a, at - 1), Math.max(s.a, at - 1) + 1).ops[0], had = near && near.attributes && near.attributes.snip;
          hub(new D().retain(s.a).concat(ins(had && had.split(' ').includes(s.snip) ? had : s.snip)), s); touched.add(s);
        } else { const c = s.own && all.find(x => x.id === s.snip).cur, nb = c && new D(c).slice(Math.max(0, off - 1), Math.max(0, off - 1) + 1).ops[0]; edit(s, ins((nb && nb.attributes && nb.attributes.snip) || null)); }   // (keeps any passage tagged inside it)
        s.len += len;
      }
      V.segs.forEach(x => { if (x !== s && x.vs >= p) x.vs += len; });
      p += len;
    }
  }
  // a line's formatting changed on this page (a numbered list, say): the Dochub's line changes too
  const vd = nQ.getContents();
  V.segs.forEach(s => {
    if (s.kid) return; const vn = nNlAt(vd, s.vs + s.len); if (!vn || vn.at !== s.vs + s.len) return;
    const have = nSegNl(s); if (nBlkSame(vn.a, have)) return;
    if (!s.own && !s.inSrc) { const hn = nNlAt(nDoc, s.a + s.len); if (!hn) return; const ch = {}; N_BLK.forEach(k => { if ((vn.a[k] == null ? null : vn.a[k]) !== (have[k] == null ? null : have[k])) ch[k] = vn.a[k] == null ? null : vn.a[k]; }); hub(new D().retain(hn.at).retain(1, ch), s); return; }
    const sn = all.find(x => x.id === s.snip); sn.nl = Object.keys(vn.a).length ? vn.a : undefined; nOwnDirty.add(sn.id); own = true;
  });
  if (touched.size) setTimeout(() => touched.forEach(s => { let i = s.vs;   // (marks what was just typed, so it can be hovered too)
    nQ.getContents(s.vs, s.len).ops.forEach(o => { const l = typeof o.insert === 'string' ? o.insert.length : 1; if (!(o.attributes && o.attributes.snip)) nQ.formatText(i, l, 'snip', s.snip, 'silent'); i += l; }); }));
  if (d.ops.some(o => o.delete != null || (o.attributes && o.attributes.table))) V.segs.forEach(nTblKeep); else touched.forEach(nTblKeep);
  if (own) { nDirty = true; nSoon(); }
  nGapScan();
  return total.ops.length ? total : null;
}
// a passage newly tagged (from the Dochub or anywhere): on that tag's page it starts as a chunk of its own, with a blank line
// before it (and after it, if it lands between two others). Only the tag's page changes: never the Dochub.
async function nGapNew(tagId, snipIds) {   // (one passage, or many tagged at once: then they come in as one chunk, a blank line around it)
  const t = all.find(x => x.id === tagId); if (!t || (nView && nView.tag === tagId)) return;
  const ids = [].concat(snipIds), its = nItems(t), at = ids.map(id => its.findIndex(x => x.id === id)).filter(i => i >= 0); if (!at.length) return;
  const g = {...(t.gaps || {})}, first = Math.min(...at), last = Math.max(...at), prev = its[first - 1], next = its[last + 1];
  if (prev && prev.s && !g[prev.id]) g[prev.id] = 1;
  if (next && !g[its[last].id]) g[its[last].id] = 1;
  if (JSON.stringify(g) !== JSON.stringify(t.gaps || {})) await nUpsert([{...t, gaps: g}]);
}
// blank lines between passages on a tag's page: they aren't in any passage, so the page remembers how many follow each one
// (t.gaps = {passage id: blank lines}). Counted from the page as it is after every change.
let nGapT = 0;
function nGapScan() {
  const V = nView, t = V && all.find(x => x.id === V.tag); if (!t) return;
  const txt = nDocText({cur: nQ.getContents().ops}), starts = new Set(V.segs.map(x => x.vs)), g = {...(t.gaps || {})};
  V.segs.forEach(x => {
    const end = x.vs + x.len; let n = 0;   // (a tag inside is a line of its own, with no line break of its own after it)
    if (x.kid ? txt[end] === '\n' && !starts.has(end) : txt[end] === '\n') { let i = x.kid ? end : end + 1; while (txt[i] === '\n' && !starts.has(i)) { n++; i++; } if (i >= txt.length) n = Math.max(0, n - 1); }   // (the last line is the one for new writing)
    const id = nSegId(x); if (n) g[id] = n; else delete g[id];
  });
  if (JSON.stringify(g) === JSON.stringify(t.gaps || {})) return;
  t.gaps = Object.keys(g).length ? g : undefined;
  clearTimeout(nGapT); nGapT = setTimeout(() => { const tt = all.find(x => x.id === t.id); if (tt) nUpsert([{...tt}]); }, 800);
}
// the first change to a passage on a tag's page: it gets its own copy of its words (the Dochub keeps the original)
function nFork(s) {
  const sn = all.find(x => x.id === s.snip); let c = new (nDelta())();
  (s.inSrc ? nSrcDoc({in: s.inSrc}) : nDoc).slice(s.a, s.a + s.len).ops.forEach(o => { const a = {...(o.attributes || {})}; delete a.snip; c = c.insert(o.insert, Object.keys(a).length ? a : undefined); });
  const nl = nSegNl(s); sn.nl = Object.keys(nl).length ? nl : undefined;
  sn.cur = c.ops; sn.edits = []; sn.forked = new Date().toISOString(); s.own = true;
}
function nOwnApply(s, local) {
  const sn = all.find(x => x.id === s.snip);
  sn.cur = new (nDelta())(sn.cur).compose(local).ops; sn.edits = [...(sn.edits || []), {t: Date.now(), d: local.ops}]; nOwnDirty.add(sn.id);
}
// new writing on a tag's page: a new passage at the end of the Dochub, tagged with this tag, kept where you wrote it here
function nNewSeg(p, hub) {
  const V = nView, t = all.find(x => x.id === V.tag), D = nDelta(), L = nDoc.length(), txt = nDocText({cur: nDoc.ops});
  let a = L - 1;
  if (L > 1 && txt[L - 2] !== '\n') { const f = nNlAt(nDoc, L - 1); hub(new D().retain(L - 1).insert('\n', f && Object.keys(f.a).length ? f.a : undefined)); a = L; }   // (the line before keeps its own look)   // (a line of its own in the Dochub too)
  const s = {id: qId('sn'), kind: 'snip', is_public: false, note: N_HUB, tags: [t.id], created: new Date().toISOString(), text: '', versions: [], lvl: V.nextLvl != null && V.nextLvl < nViewBase() ? V.nextLvl : nViewBase() > 1 && nLnLv(t.id) === 1 ? 1 : undefined};
  all.push(s); nUpsert([s]);
  const order = [...V.segs].sort((x, y) => x.vs - y.vs), before = order.filter(x => x.vs < p), after = order.filter(x => x.vs >= p);
  if (t.sort === 'custom' || after.length) nUpsert([{...t, sort: 'custom', order: [...before.map(nSegId), s.id, ...after.map(nSegId)]}]).then(nOrderBar);   // (not at the end: it's your order now)
  const seg = {snip: s.id, vs: p, len: 0, a, fresh: true}; V.segs.push(seg); V.nextLvl = undefined; nFresh.add(s.id);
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
  el.innerHTML = t && !nArch ? `<button class="${t.sort !== 'custom' ? 'on' : ''}" data-act="nmode" data-v="chrono">${t.graveyard ? 'When deleted' : 'When written'}</button><button class="${t.sort === 'custom' ? 'on' : ''}" data-act="nmode" data-v="custom">Your order</button>` : '';
}
function nTagHead() {
  const head = $('nTagHead'); if (!head) return;
  const t = all.find(x => x.id === nId);
  if (!t || !t.tag || nDocOn()) { head.innerHTML = ''; return; }
  const lvl = nLevel(t), over = t.level ? nKids(t.id).filter(k => nLevel(k) >= t.level) : [];
  head.innerHTML = `<span class="nlvn">Level ${lvl}</span><button data-act="nlvd" aria-label="Smaller">-</button><button data-act="nlvu" aria-label="Bigger">+</button>${t.level ? '<button data-act="nlva">automatic</button>' : ''}
    ${over.length ? `<small class="nwarn">${over.map(k => esc(nTagName(k))).join(', ')} inside it ${over.length > 1 ? 'are' : 'is'} level ${Math.max(...over.map(k => nLevel(k)))}</small>` : ''}`
    + (nKids(t.id).length > 1 ? `<button data-act="nrefall">${nKids(t.id).some(k => nRefIsOpen(k)) ? 'Collapse all' : 'Expand all'}</button>` : '') + nRelHtml(t);
}
// a tag's place among the others, at a glance: the tags it's inside (they open) and the tags inside it (they take you to where it sits on this page)
const nRelChip = (t, act) => `<button class="nrelc" style="--tc:${nTagColor(t)}" data-act="${act}" data-v="${t.id}"><i></i>${esc(nTagName(t))}</button>`;
// tags whose words meet count as one inside the other too: words that carry a bigger tag and a smaller one (one passage
// with both, or a passage inside or overlapping another in the Dochub) put the smaller in the bigger (same level: neither).
// {up: bigger tags, down: smaller tags} (ids, besides the ones put inside by hand)
const nPairMemo = {k: null, v: null};
function nTagPairs() {   // every two tags whose words meet, as "a b" (worked out once per version of the Dochub and its passages)
  const sn = nSnips().filter(s => !s.gone), k = [nDoc && nDoc.ops, sn.map(s => s.id + ':' + s.tags.join(',')).join('|')];
  if (nPairMemo.k && nPairMemo.k[0] === k[0] && nPairMemo.k[1] === k[1]) return nPairMemo.v;
  const P = new Set(), add = (x, y) => x.forEach(a => y.forEach(b => { if (a !== b) { P.add(a + ' ' + b); P.add(b + ' ' + a); } }));
  sn.forEach(s => add(s.tags, s.tags));
  sn.forEach(s => { const p = s.in && all.find(x => x.id === s.in); if (p && p.tags) add(s.tags, p.tags); });   // (tagged inside another passage's own words)
  const pos = nDoc ? nSnipPos({cur: nDoc.ops}) : new Map(), rs = sn.filter(s => !s.cur && !s.in && pos.has(s.id)).map(s => ({a: pos.get(s.id)[0], b: pos.get(s.id)[1], tags: s.tags})).sort((x, y) => x.a - y.a);
  for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length && rs[j].a < rs[i].b; j++) add(rs[i].tags, rs[j].tags);
  nPairMemo.k = k; nPairMemo.v = P; return P;
}
function nShared(id) {
  const t = all.find(x => x.id === id), up = new Set(), down = new Set(); if (!t) return {up: [], down: []};
  const l = nLevel(t);
  nTagPairs().forEach(p => { const [a, o] = p.split(' '); if (a !== id) return; const k = all.find(x => x.id === o); if (!k || !k.tag) return; const kl = nLevel(k); if (kl > l) up.add(o); else if (kl < l) down.add(o); });
  (t.parents || []).forEach(p => up.delete(p)); nKids(id).forEach(k => down.delete(k.id));
  return {up: [...up], down: [...down]};
}
function nRelHtml(t) {
  const sh = nShared(t.id), byLv = (a, b) => nLevel(b) - nLevel(a) || nTagName(a).localeCompare(nTagName(b));
  const up = [...(t.parents || []), ...sh.up].map(id => all.find(x => x.id === id)).filter(Boolean).sort(byLv);
  const on = [...(nView && nView.tag === t.id ? nView.segs.filter(x => x.kid).sort((a, b) => a.vs - b.vs).map(x => all.find(y => y.id === x.kid)).filter(Boolean) : nKids(t.id)),
    ...sh.down.map(id => all.find(x => x.id === id)).filter(Boolean).sort(byLv)];
  return `<div class="nrel"><button class="nminib" data-act="nmini" aria-label="Where it sits on the map" aria-expanded="false">${N_MINI}Map</button>${up.length ? `<span><small>Inside</small>${up.map(x => nRelChip(x, 'nopen')).join('')}</span>` : ''}${on.length ? `<span><small>Holds</small>${on.map(x => nRelChip(x, 'nrefgo')).join('')}</span>` : ''}</div>`;
}

/* --- moving lines on a tag's page by dragging the handle at their left --- */
function nGrips() {
  nBackBtns();   // (the graveyard's Put it back: q-inp-back.js)
  const box = $('nGrips'); if (!box) return;
  if (!nView || nHist) { box.innerHTML = ''; return; }
  box.innerHTML = [...nView.segs].sort((a, b) => a.vs - b.vs).map(s => `<div class="ngrip" draggable="true" data-v="${nSegId(s)}" style="top:${nQ.getBounds(Math.min(s.vs, nQ.getLength() - 1)).top}px"></div>`).join('');
}
function nGripAt(y) {   // where a dragged line would land: before item i
  const order = [...nView.segs].sort((a, b) => a.vs - b.vs), top0 = nQ.container.getBoundingClientRect().top, tops = order.map(s => nQ.getBounds(Math.min(s.vs, nQ.getLength() - 1)).top);
  let i = 0; while (i < order.length && (i + 1 < order.length ? (tops[i] + tops[i + 1]) / 2 : tops[i] + 14) < y - top0) i++;
  return {order, i, at: i < order.length ? tops[i] : (tops[order.length - 1] || 0) + 28};
}
document.addEventListener('dragover', ev => {
  if (!nDrag || nDrag.kind !== 'item' || !ev.target.closest || !ev.target.closest('#nEdWrap')) return;
  ev.preventDefault(); ev.stopPropagation(); ev.dataTransfer.dropEffect = 'move';
  const ln = $('nGripLine'); ln.hidden = false; ln.style.top = (nGripAt(ev.clientY).at - 3) + 'px';
}, true);
document.addEventListener('drop', async ev => {
  if (!nDrag || nDrag.kind !== 'item') return;
  ev.preventDefault(); ev.stopPropagation();
  const d = nDrag; nDrag = null; $('nGripLine').hidden = true; document.body.classList.remove('ndragging');
  if (!ev.target.closest || !ev.target.closest('#nEdWrap') || !nView) return;
  const {order, i} = nGripAt(ev.clientY), ids = order.map(nSegId), from = ids.indexOf(d.id), t = all.find(x => x.id === nView.tag);
  if (from < 0 || i === from || i === from + 1) return;
  ids.splice(from, 1); ids.splice(i > from ? i - 1 : i, 0, d.id);
  await nUpsert([{...t, sort: 'custom', order: ids}]); nViewBuild(); nOrderBar();
}, true);

/* --- the sidebar --- */
let nSort = (() => { try { return localStorage.getItem('nSort2') || 'tree'; } catch (e) { return 'tree'; } })();
function nSide() { if (typeof nFxSoon === 'function') nFxSoon();
  nTabsDraw(); nDocSoon(); nMapSoon();
  const box = $('nList'); if (!box || PANE) return;
  const q = key(nQ0.trim());
  box.innerHTML = `<button class="nrow nhubrow${nDocOn() ? ' on' : ''}" data-act="nopen" data-v="${N_DOC}"><span>Dochub</span></button>${Object.keys(N_VIEW).map(k => `<button class="nrow${nPg === k || (k === 'calendar' && nPg === N_HUB) ? ' on' : ''}" data-act="nopen" data-v="${k}"><span>${N_VIEW[k].name}</span></button>`).join('')}` + nGathHtml() + (q ? nFindHtml(q) : nTagsHtml());
}
const nTagRow = (t, n, l) => nGath ? `<button class="nrow ntrow ngp${nGath.ids.has(t.id) ? ' on' : ''}" data-act="ngpick" data-v="${t.id}"><b class="ngbox"></b><i style="background:${nTagColor(t)}"></i><span>${esc(nTagName(t))}</span><small>${n || ''}</small></button>`
  : `<button class="nrow ntrow${nOnNow(t.id) ? ' on' : ''}" draggable="true" data-act="nopen" data-v="${t.id}" data-drop="tag"><i style="background:${nTagColor(t)}"></i><span>${esc(nTagName(t))}</span><small>${l ? 'L' + l + ' ' : ''}${n || ''}</small></button>`;
function nTagsHtml() {
  const X = nTreeIdx(), ts = X.ts;
  const bar = `<div class="nsorts">${[['tree', 'Tree'], ['level', 'Level'], ['recent', 'Recent']].map(([k, l]) => `<button class="${nSort === k ? 'on' : ''}" data-act="nsort" data-v="${k}">${l}</button>`).join('')}<button class="nadd" data-act="ngather">${nGath ? 'Stop gathering' : 'Gather'}</button></div>`;
  if (!ts.length) return bar + '<p class="nnone">Nothing yet. Every line you write in the Dochub shows up here.</p>';
  const late = l => l.map(t => [X.last(t.id), t]).sort((a, b) => b[0].localeCompare(a[0])).map(x => x[1]);
  if (nSort === 'level') {
    const by = new Map(); ts.forEach(t => { const l = X.level(t.id); by.set(l, [...(by.get(l) || []), t]); });
    let html = '';
    for (let l = Math.max(...by.keys()) + 1; l >= 2; l--) { const g = late(by.get(l) || []);   // (within a level: the latest changed first)
      html += `<div class="nlvl${g.length ? '' : ' empty'}" data-drop="level" data-v="${l}">Level ${l}</div>${g.map(t => nTagRow(t, X.count(t.id))).join('')}`; }
    return bar + html;
  }
  return bar + (nSort === 'recent' ? late(ts).map(t => nTagRow(t, X.count(t.id), X.level(t.id))).join('') : nTreeSide(X));
}
// searching: tags by name, and every place in the Dochub the words appear
function nFindHtml(q) {
  const ts = nTags().filter(t => key(nTagName(t)).includes(q));
  const txt = nDoc ? nDocText({cur: nDoc.ops}) : '', low = key(txt), hits = [];
  for (let i = low.indexOf(q); i >= 0 && hits.length < 50; i = low.indexOf(q, i + q.length)) hits.push(i);
  return (ts.length ? `<p class="nsub">Tags</p>${ts.map(t => nTagRow(t, nCount(t.id))).join('')}` : '')
    + (hits.length ? `<p class="nsub">In the Dochub (${hits.length}${hits.length === 50 ? '+' : ''})</p>${hits.map(i => `<button class="nrow nhit" data-act="njump" data-v="${i}" data-k="${q.length}"><small>${esc(txt.slice(Math.max(0, i - 24), i))}<b>${esc(txt.slice(i, i + q.length))}</b>${esc(txt.slice(i + q.length, i + q.length + 40))}</small></button>`).join('')}` : '')
    || '<p class="nnone">Nothing found.</p>';
}

/* --- dragging: words onto a tag (tags them), a tag onto a tag (puts it inside), a tag onto a level (sets it) --- */
let nDrag = null;
const nDropOk = (el, d) => d && (el.dataset.drop === 'tag' ? d.kind === 'words' || (d.kind === 'tag' && d.id !== el.dataset.v) : el.dataset.drop === 'level' && d.kind === 'tag');
document.addEventListener('dragstart', ev => {
  if (page !== 'inp') return;
  const el = ev.target.nodeType === 1 ? ev.target : ev.target.parentElement, tr = el && el.closest('.ntrow');
  const gr = el && el.closest('.ngrip');
  if (gr) { nDrag = {kind: 'item', id: gr.dataset.v}; ev.dataTransfer.setData('text/plain', ''); ev.dataTransfer.effectAllowed = 'move'; }
  else if (tr) { nDrag = {kind: 'tag', id: tr.dataset.v}; ev.dataTransfer.setData('text/plain', tr.textContent.trim()); ev.dataTransfer.effectAllowed = 'move'; }
  else if (nQ && el && nQ.root.contains(el)) { const r = nQ.getSelection(); nDrag = r && r.length ? {kind: 'words', r} : null; }
  else return;
  document.body.classList.add('ndragging');
}, true);
document.addEventListener('dragend', () => { nDrag = null; if ($('nGripLine')) $('nGripLine').hidden = true; document.body.classList.remove('ndragging'); document.querySelectorAll('.ndrop').forEach(x => x.classList.remove('ndrop')); });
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
  if (a === 'nsort') { nSort = v; try { localStorage.setItem('nSort2', v); } catch (e) {} nSide(); }
  else if (a === 'nmode' && nView) { await nUpsert([{...t, sort: v === 'custom' ? 'custom' : undefined, order: v === 'custom' && !t.order ? nItems(t).map(x => x.id) : t.order}]); nRebuild(); nOrderBar(); }
  else if ((a === 'nlvd' || a === 'nlvu' || a === 'nlva') && t && t.tag) {
    const next = a === 'nlva' ? null : Math.max(1, nLevel(t) + (a === 'nlvu' ? 1 : -1));
    await nUpsert([{...t, level: next == null || (!t.level && next === nLevelAuto(t)) ? undefined : next}]);
    nTagHead(); nSide(); nInfo(); nQ.root.querySelectorAll(':scope > .ntref').forEach(nRefDraw); nDecor();
  }
  else if (a === 'nedv') {   // from the Dochub: to the edited version, on its tag's page
    const sn = all.find(x => x.id === v); nJump = {snip: v}; nHovHide(); await nFlush(); nav('/inp/' + (b.dataset.k || sn.tags[0]));
  }
  else if (a === 'njump' || a === 'nsrc') {
    const j = a === 'nsrc' ? {snip: v} : {i: +v, len: +b.dataset.k}, w = a === 'njump' && nBeside(); nHovHide();
    if (w) w.nJumpGo(j); else nJumpGo(j);
  }
});

/* --- the Dochub opens with only its recent writing (about the last N_KEEP characters, whole days);
       everything before is tucked away in the Calendar: every day you wrote, with a preview, opened a day at a time.
       The editor holds the Dochub from nWin.a up to the last nWin.after characters; edits are shifted to their real place. --- */
const N_KEEP = 20000;
let nWin = {a: 0, after: 0}, nArch = false;
const nWinB = () => nDoc.length() - nWin.after;
function nRuns() {   // the Dochub's lines, grouped by the day they were written: [{day, a, b}]
  const txt = nDocText({cur: nDoc.ops}), runs = []; let ls = 0, last = null;
  while (ls < txt.length) {
    let le = txt.indexOf('\n', ls); if (le < 0) le = txt.length - 1;
    const t = nTimes[ls], day = le > ls && t ? qDay(new Date(t)) : last ? last.day : t ? qDay(new Date(t)) : qToday();
    if (last && last.day === day) last.b = le + 1; else runs.push(last = {day, a: ls, b: le + 1});
    ls = le + 1;
  }
  return runs;
}
function nWinTail() {
  const L = nDoc.length(), runs = nRuns(); let a = L;
  for (let k = runs.length - 1; k >= 0 && L - a < N_KEEP; k--) a = runs[k].a;
  if (L - a > 3 * N_KEEP) { const i = nDocText({cur: nDoc.ops}).indexOf('\n', L - N_KEEP); if (i >= 0 && i + 1 < L) a = i + 1; }   // (one enormous day: cut it at a line)
  return {a: Math.max(0, Math.min(a, L - 1)), after: 0, tail: true};
}
function nWinDay(day) {
  const rs = nRuns().filter(r => r.day === day); if (!rs.length) return nWinTail();
  const t = nWinTail(), a = rs[0].a, b = rs[rs.length - 1].b;
  if (b > t.a) return t;   // (a day that's still in the recent part)
  return {a, after: nDoc.length() - b, day};
}
function nWinAt(h) { const t = nWinTail(); if (h >= t.a) return t; const r = nRuns().find(x => h >= x.a && h < x.b); return r ? nWinDay(r.day) : t; }
function nWinShow(w) {
  nWin = w; const B = nWinB();
  nQ.setContents(nDoc.slice(w.a, B), 'silent');
  nHubSync();
  nQ.history.clear();
}
// above the writing: a way to earlier days (from the recent part), or where you are (on an old day)
function nWinBar() {
  const box = $('nWinBar'); if (!box) return;
  if (nId !== N_HUB || nArch || !nDoc || (!nWin.day && !nWin.a)) { box.innerHTML = ''; return; }
  const days = [...new Set(nRuns().map(r => r.day))], tail = nWinTail(), past = days.filter(d => nWinDay(d).day), i = nWin.day ? past.indexOf(nWin.day) : past.length;
  const prev = past[i - 1], next = nWin.day ? past[i + 1] : null;
  box.innerHTML = `<div class="nwin">${nWin.day ? `<b>${qFmt(nWin.day, {weekday: 'short', month: 'short', day: 'numeric', year: 'numeric'})}</b>` : ''}
    ${prev ? `<button class="nsb" data-act="nwday" data-v="${prev}">Earlier day</button>` : ''}${next ? `<button class="nsb" data-act="nwday" data-v="${next}">Later day</button>` : ''}
    <button class="nsb" data-act="nopen" data-v="calendar">Calendar</button>${nWin.day ? `<button class="nsb" data-act="nopen" data-v="${N_HUB}">Back to now</button>` : ''}</div>`;
}
async function nJumpGo(j) { nJump = j; if (nPg === N_HUB) nLand(); else { await nFlush(); nav(nPath(N_HUB)); } }
function nArchOff() { if (!nArch || N_VIEW[nPg]) return;   // (leaving the Map, the Calendar...: once another page is open)
  nArch = false; $('nArch').hidden = true; $('nArch').innerHTML = ''; $('nEdWrap').hidden = nDocOn() && !nInId;
  const n = all.find(x => x.id === nId); $('nTitle').hidden = !(n && n.tag) || nDocOn(); nTitleFit(); if (nDocOn()) nDocSoon(); nTagHead(); nWinBar(); nSide(); nToolsNow(); nOrderBar(); nDecor(); }
function nCalDraw() {
  const runs = nRuns(), txt = nDocText({cur: nDoc.ops}), days = new Map();
  runs.forEach(r => { const d = days.get(r.day) || {day: r.day, text: ''}; d.text += txt.slice(r.a, r.b); days.set(r.day, d); });
  const months = [...new Set([...days.keys()].map(d => d.slice(0, 7)))].sort().reverse();
  const cell = d => { const x = days.get(d), n = +d.slice(8); if (!x || !x.text.trim()) return `<div class="ncal0">${n}</div>`;
    const t = x.text.replace(/\s+/g, ' ').trim(), w = t.split(' ').length;
    return `<button class="ncald" data-act="nwday" data-v="${d}" title="${esc(t.slice(0, 600))}"><b>${n}</b><span>${esc(t.slice(0, 90))}</span><small>${w} word${w === 1 ? '' : 's'}</small></button>`; };
  const month = m => { const [y, mo] = m.split('-').map(Number), first = new Date(y, mo - 1, 1), len = new Date(y, mo, 0).getDate(), pad = (first.getDay() + 6) % 7;
    return `<h3>${first.toLocaleDateString(undefined, {month: 'long', year: 'numeric'})}</h3><div class="ncal">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(x => `<small class="ncalh">${x}</small>`).join('')}${'<div></div>'.repeat(pad)}${Array.from({length: len}, (_, i) => cell(`${m}-${String(i + 1).padStart(2, '0')}`)).join('')}</div>`; };
  $('nArch').innerHTML = `<div class="narch">${months.map(month).join('') || '<p class="mute">Nothing written yet.</p>'}</div>`;
}
async function nDayGo(day) {   // a day from the Calendar, in the Timeline
  await nFlush(); if (nPg !== N_HUB) nav(nPath(N_HUB));
  nArchOff(); const w = nWinDay(day); nWinShow(w); nWinBar(); nDecor();
  if (w.tail) { const h = nRuns().find(r => r.day === day); nJump = h ? {i: h.a, len: 0} : null; nLand(); } else { nQ.setSelection(0, 0, 'silent'); scrollTo(0, 0); }
}
document.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-act]'); if (!b || page !== 'inp') return;
  const a = b.dataset.act;
  if (a === 'nwday') (nBeside() || window).nDayGo(b.dataset.v);
  else if (a === 'ntop') { if (b.dataset.v === 'end') nLand(); else scrollTo({top: 0, behavior: 'smooth'}); }
});
// a button to the top (or back to the end of your writing), when you've scrolled away
addEventListener('scroll', () => {
  const b = $('nTop'); if (!b || page !== 'inp') return;
  const far = document.documentElement.scrollHeight - scrollY - innerHeight;
  const v = scrollY > innerHeight * 0.8 ? 'top' : (nId === N_HUB || nDocOn()) && !nArch && far > innerHeight * .5 ? 'end' : '';
  b.hidden = !v; b.dataset.v = v; b.textContent = v === 'top' ? 'To the top' : 'To the end';
}, {passive: true});

// two passages joined onto one line on a tag's page (or split apart again): kept with the tag, so the page comes back the same
function nGlue(y, x) {
  const t = nView && all.find(z => z.id === nView.tag); if (!t) return;
  const g = {...(t.glue || {})}; if (x) g[y] = x; else delete g[y];
  t.glue = Object.keys(g).length ? g : undefined; nUpsert([{...t}]);
}

/* --- once: passages that had their own edited copy (how tag pages used to work) get those words put back into the Dochub,
       in place of the old wording, so there's one copy of everything. The old copy stays on the passage, as "was". --- */
function nFoldBack() {
  const D = nDelta(), rows = new Map();
  for (let pass = 0; pass < 6; pass++) {
    const todo = nSnips().filter(s => s.cur && !s.grave && !(s.in && (all.find(x => x.id === s.in) || {}).cur)); if (!todo.length) break;
    todo.forEach(sn => {
      const pos = nSnipPos({cur: nDoc.ops}), r = sn.in ? null : pos.get(sn.id), t = ((sn.edits || []).slice(-1)[0] || {}).t || Date.parse(sn.forked) || Date.now();
      const outer = r ? [...pos.entries()].filter(([id, q]) => id !== sn.id && q[0] <= r[0] && q[1] >= r[1]).map(([id]) => id) : [];
      let rep = new D();
      new D(sn.cur).ops.forEach(o => {
        const a = {...(o.attributes || {})}; delete a.snip;
        if (typeof o.insert !== 'string') { rep = rep.insert(o.insert, Object.keys(a).length ? a : undefined); return; }
        const mark = [...new Set([...(o.attributes && o.attributes.snip ? o.attributes.snip.split(' ') : []), sn.id, ...outer])].join(' ');
        o.insert.split('\n').forEach((p, k, l) => { if (p) rep = rep.insert(p, {...a, snip: mark}); if (k < l.length - 1) rep = rep.insert('\n', Object.keys(nBlk(a)).length ? nBlk(a) : undefined); });
      });
      let hd;
      if (r) hd = new D().retain(r[0]).delete(r[1] - r[0]).concat(rep);
      else { const L = nDoc.length(), txt = nDocText({cur: nDoc.ops}); hd = new D().retain(L - 1); if (L > 1 && txt[L - 2] !== '\n') hd = hd.insert('\n'); hd = hd.concat(rep); }
      nHubApply(hd, t);
      if (sn.nl) { const at = r ? r[0] + rep.length() : nDoc.length() - 1, n = nNlAt(nDoc, at); if (n && n.at === at) nHubApply(new D().retain(at).retain(1, sn.nl), t); }
      nSnips().filter(x => x.in === sn.id).forEach(x => { x.in = undefined; rows.set(x.id, x); });
      Object.assign(sn, {was: sn.cur, cur: undefined, nl: undefined, in: undefined}); rows.set(sn.id, sn);
    });
  }
  if (rows.size) { nUpsert([...rows.values()]); nDirty = true; nSoon(); }
}

/* --- on load: a table row with fewer cells than the rest of its table gets empty cells at its end, so every table is a
       full grid (rows had lost cells when a table showed twice on a tag page). --- */
function nFixTables() {
  const rows = []; let at = 0, prevTbl = false;   // rows: [{tbl, id, n, end}]   (end: just after the row's last line break)
  nDoc.ops.forEach(o => {
    const str = typeof o.insert === 'string' ? o.insert : null, id = o.attributes && o.attributes.table;
    if (!str) { at += 1; if (!nPic(o)) prevTbl = false; return; }   // (a picture sits inside its cell)
    for (let k = 0; k < str.length; k++) if (str[k] === '\n') {
      if (id) { const r = rows[rows.length - 1]; if (prevTbl && r && r.id === id) { r.n++; r.end = at + k + 1; } else rows.push({tbl: prevTbl && r ? r.tbl : rows.length, id, n: 1, end: at + k + 1}); prevTbl = true; }
      else prevTbl = false;
    }
    at += str.length;
  });
  const most = new Map(); rows.forEach(r => most.set(r.tbl, Math.max(most.get(r.tbl) || 0, r.n)));
  const D = nDelta(); let d = new D(), cur = 0;
  rows.forEach(r => { const miss = most.get(r.tbl) - r.n; if (miss > 0) { d = d.retain(r.end - cur); for (let i = 0; i < miss; i++) d = d.insert('\n', {table: r.id}); cur = r.end; } });
  if (d.ops.length) nHubApply(d);
}

// where the tables are in a document: [[start of the first cell, just after the last cell's line break]]
function nTblSpans(doc) {
  const r = []; let at = 0, ls = 0;
  doc.ops.forEach(o => { const str = typeof o.insert === 'string' ? o.insert : null, len = str ? str.length : 1, tb = o.attributes && o.attributes.table;
    if (str) for (let k = 0; k < len; k++) if (str[k] === '\n') { const nl = at + k; if (tb) { const l = r[r.length - 1]; if (l && l[1] === ls) l[1] = nl + 1; else r.push([ls, nl + 1]); } ls = nl + 1; }
    at += len; });
  return r;
}

// the editor (showing part of the Dochub) back into the Dochub. If the editor quietly changed anything (it tidies some
// tables and lists on its own), that's recorded as a repair, so the history always ends in exactly the Dochub.
function nHubSync() {
  const B = nWinB(), was = nDoc.slice(nWin.a, B), now = nQ.getContents();
  if (JSON.stringify(was.ops) === JSON.stringify(now.ops)) return;
  let ch; try { ch = was.diff(now); } catch (e) { ch = null; }
  if (!ch || !ch.ops.length) return;
  const hd = nWin.a ? new (nDelta())().retain(nWin.a).concat(ch) : ch;
  nDoc = nDoc.compose(hd); nPend.push({t: 0, d: hd.ops}); nApplyTimes(nTimes, hd.ops, 0); nDirty = true;
}

/* --- the GRAVEYARD. Words you delete and don't write over go to a tag called "graveyard", exactly as they last were,
       with the times they were written. Deleting and then typing in the same spot is revising (the history keeps that);
       deleting and then going somewhere else (a new line, another place, another page) is burying.
       "Put it back" returns them to where they were (q-inp-back.js).
       Small fixes (under a dozen letters) aren't burials, and words cut and pasted elsewhere, or brought back with undo, aren't dead. --- */
let nGrave = null;   // the deletion not yet decided: {a: where it was in the Dochub, del: its words, times, vi: the cursor on the page}
function nGraveSee(hd, oldDoc, oldTimes) {   // every change to the Dochub you make, before it's applied
  if (!oldDoc) return;
  let p = 0; const dels = [], ins = [];
  for (const o of hd.ops) {
    if (o.retain != null) p += typeof o.retain === 'number' ? o.retain : 1;
    else if (o.delete != null) { dels.push({a: p, n: o.delete}); p += o.delete; }
    else if (o.insert != null) ins.push({p, s: typeof o.insert === 'string' ? o.insert : '\u0001'});
  }
  if (!dels.length && !ins.length) return;   // (formatting only)
  if (ins.length) nGraveUndo(ins.map(x => x.s).join(''));
  const G = nGrave;
  if (G) {
    const one = dels.length === 1 && !ins.length ? dels[0] : null;
    if (!dels.length && ins.length && ins[0].p === G.a && ins[0].s[0] !== '\n') { nGrave = null; return; }   // typing where the words were: a revision
    if (one && one.a + one.n === G.a) {   // still deleting backwards
      nGrave = {...G, a: one.a, del: oldDoc.slice(one.a, G.a).concat(G.del), times: [...oldTimes.slice(one.a, G.a), ...G.times], vi: null}; nGraveCtx(); return; }
    if (one && one.a === G.a) {   // still deleting forwards
      nGrave = {...G, del: G.del.concat(oldDoc.slice(one.a, one.a + one.n)), times: [...G.times, ...oldTimes.slice(one.a, one.a + one.n)], vi: null}; nGraveCtx(); return; }
    nGrave = null; nBury(G);   // went somewhere else
  }
  if (dels.length > 1 && !ins.length) { const ctx = nDocText({cur: oldDoc.ops}); setTimeout(async () => { for (const d of dels) await nBury({a: d.a, del: oldDoc.slice(d.a, d.a + d.n), times: oldTimes.slice(d.a, d.a + d.n), ctx}); }); return; }   // (taken out in several places at once: each is buried)
  if (dels.length !== 1 || ins.some(x => x.p === dels[0].a || x.p === dels[0].a + dels[0].n)) return;   // (typed over a selection: a revision)
  const d = dels[0];
  nGrave = {a: d.a, del: oldDoc.slice(d.a, d.a + d.n), times: oldTimes.slice(d.a, d.a + d.n), vi: null, ctx: nDocText({cur: oldDoc.ops})};
  nGraveCtx();
}
function nGraveCtx() { setTimeout(() => { const r = nQ && nQ.getSelection(); if (nGrave && r) nGrave.vi = r.index; }); }
function nGraveMoved(r) {   // the cursor went elsewhere (backspace moves it too, a moment before its letter goes: so it waits a moment, and if more was deleted there it isn't over)
  if (nGrave && r && nGrave.vi != null && r.index !== nGrave.vi) { const G = nGrave; setTimeout(() => { if (nGrave === G) { nGrave = null; nBury(G); } }, 150); }
}
function nGraveNow() { const G = nGrave; nGrave = null; if (G) return nBury(G); }   // leaving the page
async function nBury(G) {
  const D = nDelta(), txt = nDocText({cur: G.del.ops});
  let a = 0, b = txt.length; while (a < b && txt[a] === '\n') a++; while (b > a && txt[b - 1] === '\n') b--;   // (not the empty lines around it)
  const del = G.del.slice(a, b), times = G.times.slice(a, b), text = txt.slice(a, b);
  const letters = (text.match(/[\p{L}\p{N}]/gu) || []).length, here = o => { const k = nJ(o.insert); return nDoc.ops.some(x => typeof x.insert === 'object' && nJ(x.insert) === k); }, embed = del.ops.some(o => typeof o.insert === 'object' && !here(o));   // (a drawing you moved isn't gone)
  if (letters < 12 && !embed) return;
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length >= 12 && nDocText({cur: nDoc.ops}).replace(/\s+/g, ' ').includes(flat)) return;   // moved, not gone
  const had = new Set(); let cur = new D();
  del.ops.forEach(o => { const at = {...(o.attributes || {})}; if (at.snip) { at.snip.split(' ').forEach(id => { const s = all.find(x => x.id === id); if (s) s.tags.forEach(t => had.add(t)); }); delete at.snip; }
    cur = cur.insert(o.insert, Object.keys(at).length ? at : undefined); });
  let gy = nTags().find(t => t.graveyard) || nTags().find(t => key(nTagName(t)) === 'graveyard');
  if (!gy) { gy = await nMakeTag('graveyard'); if (!gy) return; }
  if (!gy.graveyard) { gy = {...gy, graveyard: true}; await nUpsert([gy]); }
  const ts = times.filter(Boolean), now = G.died || Date.now(), rle = [];
  times.forEach(t => { const l = rle[rle.length - 1]; if (l && l[0] === t) l[1]++; else rle.push([t, 1]); });
  const s = {id: G.id || qId('sn'), kind: 'snip', is_public: false, note: N_HUB, tags: [gy.id], cur: cur.ops, text, grave: true,
    created: new Date(ts.length ? Math.min(...ts) : now).toISOString(), died: new Date(now).toISOString(), wrote: ts.length ? [Math.min(...ts), Math.max(...ts)] : undefined,
    times: rle, had: had.size ? [...had] : undefined, before: (G.ctx || '').slice(Math.max(0, G.a - 80), G.a).split('\n').pop() || undefined, versions: [{t: now, text}]};
  if (await nUpsert([s])) { nSide(); if (nView && nView.tag === gy.id) nRebuild(); return true; }
}
async function nGraveUndo(ins) {   // words that come back (undo, or pasted back) leave the graveyard again
  const flat = ins.replace(/\s+/g, ' ').trim(); if (flat.length < 12) return;
  const back = nSnips().filter(s => s.grave && Date.now() - Date.parse(s.died) < 36e5 && (t => t.length >= 12 && flat.includes(t))(s.text.replace(/\s+/g, ' ').trim()));
  for (const s of back) { const {error} = await sb.from('items').delete().eq('id', s.id); if (!error) { const i = all.indexOf(s); if (i >= 0) all.splice(i, 1); } }
  if (back.length) nSide();
}
addEventListener('pagehide', () => { if (nGrave) nGraveNow(); });

/* --- the map: every tag and what's inside what, at a glance, on the whole screen. Each family of tags is a tree of its own,
       from its biggest tag on the left to what's inside it on the right; the families are fitted together to fill the screen,
       and the tags on their own are at the bottom. Every tag has its own row inside its family's space, so nothing is ever
       drawn over anything else. The more words a tag holds, the bigger it is. Pointing at a tag lights up everything it's in
       and everything in it (and, dashed, the tags it shares passages with); clicking opens it; its arrow is a quick look inside.
       Drag to move around; the buttons or a pinch zoom. --- */
let nMapZ = null, nMapPop = null, nMapM = null, nMapAt = null, nMapSig = '';   // zoom (null: fitted), the tag whose preview is open, what's drawn, where you are on it, what it was drawn from
const nTagWords = id => nSnipWords([...nUnderTag(id)]);
function nSnipWords(ids) { const u = new Set(ids); return nSnips().filter(s => !s.gone && s.tags.some(x => u.has(x))).reduce((n, s) => n + (nDocText({cur: nSnipDoc(s).ops}).match(/\S+/g) || []).length, 0); }
const nMapNow = () => nTags().map(t => [t.id, nTagName(t), nTagColor(t), t.level || '', (t.parents || []).join()].join('|')).join('\n') + nSnips().filter(s => !s.gone).length;
function nMapDraw() {
  const a = $('nArch'); if (nPg !== 'map' || !a) return;
  a.innerHTML = `<div class="nmap nmapp"><div class="nmapbar"><button data-act="nmapz" data-v="-1" aria-label="Zoom out">-</button><button data-act="nmapz" data-v="1" aria-label="Zoom in">+</button><button data-act="nmapz" data-v="0">Fit</button></div>
    <div class="nmapv"><div class="nmaps"><div class="nmapz"></div></div></div><div class="nmpop" hidden></div></div>`;
  const v = a.querySelector('.nmapv'); nMapFill();
  if (nMapAt && nMapZ) { v.scrollLeft = nMapAt.x; v.scrollTop = nMapAt.y; }
  v.addEventListener('scroll', () => { nMapAt = {x: v.scrollLeft, y: v.scrollTop}; nMapPopAt(); }, {passive: true});
  let w = v.offsetWidth, h = v.offsetHeight, k = 0;   // (the sidebar folded, a page opened beside, the window resized: fitted again)
  new ResizeObserver(() => { if (!v.isConnected || (v.offsetWidth === w && v.offsetHeight === h)) return; clearTimeout(k); k = setTimeout(() => { if (!v.isConnected) return; w = v.offsetWidth; h = v.offsetHeight; nMapFill(); }, 60); }).observe(v);
}
function nMapFill() {
  const v = document.querySelector('.nmapp .nmapv'); if (!v) return; nMapSig = nMapNow();
  nMapM = nMapLayout(v.offsetWidth - 12, v.offsetHeight - 2);   // (room for a scroll bar)
  if (!nMapM) { v.innerHTML = '<p class="mute nmapno">Nothing yet. Every line you write in the Dochub shows up here.</p>'; return; }
  if (!v.querySelector('.nmapz')) v.innerHTML = '<div class="nmaps"><div class="nmapz"></div></div>';
  v.querySelector('.nmapz').innerHTML = nMapM.svg; nMapSize(nMapZ || nMapM.z); nMapHere(); if (nMapPop) nMapPreview(nMapPop);
}
let nMapT = 0;
const nMapSoon = () => { if (nPg !== 'map') return; clearTimeout(nMapT); nMapT = setTimeout(() => { if (nPg === 'map' && nMapSig !== nMapNow()) nMapFill(); }, 400); };   // (a tag was made, renamed or moved)
function nMapSize(z, px, py) {   // px, py: the spot that stays where it is
  const v = document.querySelector('.nmapp .nmapv'), s = v && v.firstElementChild, b = s && s.firstElementChild, m = nMapM; if (!b || !m) return;
  const vw = v.offsetWidth, vh = v.offsetHeight, z0 = +b.dataset.z || z, off = (n, k) => Math.max(0, (n - k) / 2);
  if (px == null) { px = vw / 2; py = vh / 2; }
  const cx = (v.scrollLeft + px - off(vw, m.W * z0)) / z0, cy = (v.scrollTop + py - off(vh, m.H * z0)) / z0, ox = off(vw, m.W * z), oy = off(vh, m.H * z);
  s.style.width = (m.W * z > vw ? Math.floor(m.W * z) + 'px' : '100%'); s.style.height = (m.H * z > vh ? Math.floor(m.H * z) + 'px' : '100%');
  b.style.cssText = `width:${m.W}px;height:${m.H}px;transform:translate(${ox}px,${oy}px) scale(${z})`; b.dataset.z = z;
  v.classList.toggle('pan', m.W * z > vw + 1 || m.H * z > vh + 1); v.scrollLeft = cx * z + ox - px; v.scrollTop = cy * z + oy - py;
  document.querySelector('.nmapbar [data-v="0"]').classList.toggle('on', !nMapZ); nMapPopAt();
}
function nMapHere() { const id = nPg === 'map' && nBesideId(); document.querySelectorAll('.nmapp .nmn').forEach(g => g.classList.toggle('here', g.dataset.v === id)); }   // the tag that's open beside it
function nMapLayout(vw, vh, only) {   // only: just these tags (a set of ids). z: the zoom that fits it in vw by vh (never too small to read)
  const X = nTreeIdx(), inn = id => !only || only.has(id), ts = X.ts.filter(t => inn(t.id)); if (!ts.length) return null;
  const ctx = document.createElement('canvas').getContext('2d'); ctx.font = '600 13px system-ui, -apple-system, sans-serif';
  const words = new Map(), own = new Map(), GAP = 9, STEP = 46, PAD = 26, AIR = 46;
  nSnips().forEach(s => { if (s.gone) return; words.set(s.id, (nDocText({cur: nSnipDoc(s).ops}).match(/\S+/g) || []).length); s.tags.forEach(t => own.set(t, [...(own.get(t) || []), s.id])); });
  const big = (a, b) => X.level(b.id) - X.level(a.id) || X.last(b.id).localeCompare(X.last(a.id)), met = new Set(), nodes = [], edges = [];
  const make = (t, path = []) => {
    const again = met.has(t.id), l = X.level(t.id), full = nTagName(t); met.add(t.id);   // (a tag in two places: drawn in both, dashed the second time, with what's in it drawn once)
    const kids = again ? [] : X.kids.get(t.id).filter(k => inn(k.id) && k.id !== t.id && !path.includes(k.id)).sort(big).map(k => make(k, [...path, t.id]));
    const ids = new Set(); X.under(t.id).forEach(id => (own.get(id) || []).forEach(s => ids.add(s)));
    const w = [...ids].reduce((n, s) => n + words.get(s), 0), s = Math.min(1.55, .95 + .16 * Math.log10(1 + w)), name = full.length > 52 ? full.slice(0, 50).trimEnd() + '...' : full, tail = [l > 2 ? 'L' + l : '', ids.size || ''].filter(Boolean).join('  ');
    const d = {t, kids, again, words: w, s, name, tail, h: Math.round(29 * s), w: Math.ceil((ctx.measureText(name).width + 24 + (tail ? tail.length * 6.4 + 12 : 0) + 34) * s)};
    return d;
  };
  // two ways to draw a family: what's in a tag to its right, or (stack: narrower, for a phone or half the screen) under it, stepped in like the sidebar
  const IN = 30, dim = (d, st) => { d.kids.forEach(k => dim(k, st)); const kh = d.kids.reduce((n, k) => n + k.sh, 0) + GAP * Math.max(0, d.kids.length - 1), kw = Math.max(0, ...d.kids.map(k => k.sw)); d.kh = kh;
    d.sh = !d.kids.length ? d.h : st ? d.h + GAP + kh : Math.max(d.h, kh); d.sw = !d.kids.length ? d.w : st ? Math.max(d.w, IN + kw) : d.w + STEP + kw; };
  const stack = (d, x, y) => {
    d.x = x; d.y = y; nodes.push(d); let at = y + d.h + GAP; const tx = x + 14 * d.s, col = nTagColor(d.t);
    d.kids.forEach(k => { stack(k, x + IN, at); const y2 = k.y + k.h / 2; edges.push(`<path class="nme" data-a="${d.t.id}" data-b="${k.t.id}" d="M${tx},${y + d.h} V${y2 - 5} Q${tx},${y2} ${Math.min(tx + 5, x + IN)},${y2} H${x + IN}" stroke="${col}"/>`); at += k.sh + GAP; });
  };
  const place = (d, x, y) => {   // each tag's whole branch has its own strip of the height; the lines stay in the space between a tag and what's in it
    d.x = x; let at = y + (d.sh - d.kh) / 2; const kx = x + d.w + STEP;
    d.kids.forEach(k => { place(k, kx, at); at += k.sh + GAP; });
    const f = d.kids[0], e = d.kids[d.kids.length - 1], c = f ? (f.y + f.h / 2 + e.y + e.h / 2) / 2 : y + d.sh / 2; d.y = Math.max(y, Math.min(y + d.sh - d.h, c - d.h / 2)); nodes.push(d);
    const cy = d.y + d.h / 2, tx = x + d.w + 20, col = nTagColor(d.t);
    d.kids.forEach(k => { const y2 = k.y + k.h / 2, r = Math.min(8, Math.abs(y2 - cy) / 2), g = y2 > cy ? 1 : -1;
      edges.push(`<path class="nme" data-a="${d.t.id}" data-b="${k.t.id}" d="M${x + d.w},${cy} ${r < .5 ? `H${kx}` : `H${tx - r} Q${tx},${cy} ${tx},${cy + g * r} V${y2 - g * r} Q${tx},${y2} ${tx + r},${y2} H${kx}`}" stroke="${col}"/>`); });
  };
  const tops = ts.filter(t => !X.up(t.id).some(inn)).sort(big), fam = [], lone = [];
  tops.forEach(t => { const d = make(t); (d.kids.length ? fam : lone).push(d); });
  ts.forEach(t => { if (!met.has(t.id)) { const d = make(t); (d.kids.length ? fam : lone).push(d); } });   // (tags put in a circle by hand)
  // the families side by side: each goes to the highest spot it fits, in the width that lets the whole map be biggest on this screen
  const pack = W => { let sky = [{x: 0, y: 0, w: W}], H = 0; const at = [];
    [...fam].sort((a, b) => b.sh - a.sh || b.sw - a.sw).forEach(d => { const w = Math.min(W, d.sw + AIR); let best = null;
      sky.forEach(s => { if (s.x + d.sw > W + 1) return; const y = Math.max(...sky.filter(o => o.x < s.x + w && o.x + o.w > s.x).map(o => o.y)); if (!best || y < best.y - .5) best = {x: s.x, y}; });
      best = best || {x: 0, y: H ? H + AIR * .7 : 0}; at.push([d, best.x, best.y]); H = Math.max(H, best.y + d.sh); const x2 = best.x + w, y2 = best.y + d.sh + AIR * .7;
      sky = [...sky.flatMap(o => [o.x < best.x ? {x: o.x, y: o.y, w: Math.min(o.x + o.w, best.x) - o.x} : null, o.x + o.w > x2 ? {x: Math.max(o.x, x2), y: o.y, w: o.x + o.w - Math.max(o.x, x2)} : null].filter(Boolean)), {x: best.x, y: y2, w}].sort((a, b) => a.x - b.x); });
    const wide = Math.max(0, ...at.map(([d, x]) => x + d.sw)), LW = Math.max(wide, only ? 0 : W * .8, ...lone.map(d => d.w)), rows = []; let r = null;
    lone.forEach(d => { if (!r || r.w + 12 + d.w > LW) rows.push(r = {w: -12, h: 0, l: []}); r.l.push([d, r.w + 12]); r.w += 12 + d.w; r.h = Math.max(r.h, d.h); });
    const top = at.length && rows.length ? H + 64 : rows.length && !only ? 24 : 0; let y = top; rows.forEach(q => { q.y = y; y += q.h + 11; });
    return {at, rows, top, W: Math.max(wide, ...rows.map(q => q.w)) + PAD * 2, H: (rows.length ? y - 11 : H) + PAD * 2}; };
  const LOW = .62, best = st => { [...fam, ...lone].forEach(d => dim(d, st)); const min = Math.max(1, ...fam.map(d => d.sw), ...lone.map(d => d.w)); let P = null;
  for (let k = 0; k < 34; k++) { const p = pack(min * 1.11 ** k); p.fit = Math.min(1.25, vw / p.W, vh / p.H);
    p.z = Math.max(p.fit, Math.min(1, LOW)); p.over = p.fit >= LOW ? 0 : Math.max(0, p.W * p.z - vw) * 3 + Math.max(0, p.H * p.z - vh);   // (too many tags to show at a readable size: then it scrolls, down rather than sideways)
    if (!P || p.over < P.over - 1 || (Math.abs(p.over - P.over) <= 1 && p.fit > P.fit + .001)) P = p; if (p.W > vw * 6 && k > 6) break; }
  P.st = st; return P; };
  let P = best(false); if (fam.length && !only) { const Q2 = best(true); if (Q2.over < P.over - 1 || (Q2.over <= P.over + 1 && Q2.fit > P.fit * 1.12)) P = Q2; else [...fam, ...lone].forEach(d => dim(d, false)); }
  if (P.over && vw / P.W < P.z && vw / P.W > .45) P.z = vw / P.W;
  P.at.forEach(([d, x, y]) => (P.st ? stack : place)(d, x + PAD, y + PAD)); P.rows.forEach(q => q.l.forEach(([d, x]) => { d.x = x + PAD; d.y = q.y + PAD + (q.h - d.h) / 2; nodes.push(d); }));
  // tags that share passages: only drawn while you point at one of them, behind everything
  const first = new Map(); nodes.forEach(d => { if (!d.again) first.set(d.t.id, d); });
  nTagPairs().forEach(p => { const [a, b] = p.split(' '), x = first.get(a), y = first.get(b); if (a >= b || !x || !y || X.under(a).has(b) || X.under(b).has(a)) return;
    edges.unshift(`<path class="nme shared" data-a="${a}" data-b="${b}" d="M${x.x + x.w / 2},${x.y + x.h / 2} L${y.x + y.w / 2},${y.y + y.h / 2}" stroke="#d8d8d8"/>`); });
  const boxes = nodes.map(d => { const c = nTagColor(d.t), s = d.s, h = d.h, v = d.t.id;
    return `<g class="nmn${v === nId ? ' here' : ''}${d.again ? ' again' : ''}" data-act="nopen" data-v="${v}" transform="translate(${d.x},${d.y})"><title>${esc(nTagName(d.t))}: ${d.words} word${d.words === 1 ? '' : 's'}${d.again ? ' (also in another place)' : ''}</title><rect class="nmb" width="${d.w}" height="${h}" rx="${h / 2}"/><rect class="nmf" width="${d.w}" height="${h}" rx="${h / 2}" fill="${c}" fill-opacity=".16" stroke="${c}" stroke-width="${s}"/>
      <circle cx="${14 * s}" cy="${h / 2}" r="${4 * s}" fill="${c}"/><text x="${24 * s}" y="${h / 2 + 4.5 * s}" style="font-size:${13 * s}px">${esc(d.name)}</text>${d.tail ? `<text class="nmc" x="${d.w - 32 * s}" y="${h / 2 + 4 * s}" text-anchor="end" style="font-size:${11 * s}px" xml:space="preserve">${d.tail}</text>` : ''}
      <g class="nmx" data-act="nmapx" data-v="${v}"><circle cx="${d.w - 16 * s}" cy="${h / 2}" r="${9 * s}"/><path d="M${d.w - 20 * s},${h / 2 - 2 * s} l${4 * s},${4 * s} l${4 * s},${-4 * s}"/></g></g>`; }).join('');
  return {W: P.W, H: P.H, z: P.z, nodes, svg: `<svg width="${P.W}" height="${P.H}" viewBox="0 0 ${P.W} ${P.H}">${P.rows.length && P.at.length ? `<text class="nml" x="${PAD}" y="${P.top + PAD - 16}">On their own</text>` : ''}<g>${edges.join('')}</g>${boxes}</svg>`};
}
// a quick look inside a tag from the map: its passages (the first few, cut short) and the tags inside it
function nMapPreview(id) {
  const pop = document.querySelector('.nmapp .nmpop'), g = document.querySelector(`.nmapp .nmn[data-v="${id}"]`), t = all.find(x => x.id === id);
  document.querySelectorAll('.nmapp .nmx').forEach(x => x.classList.toggle('open', x.dataset.v === id));
  if (!pop || !g || !t) { nMapPop = null; if (pop) pop.hidden = true; return; }
  const its = nItems(t), shown = its.slice(0, 8), words = nTagWords(id);
  pop.innerHTML = `<div class="nmph"><i style="background:${nTagColor(t)}"></i><b>${esc(nTagName(t))}</b><small>Level ${nLevel(t)} · ${words} word${words === 1 ? '' : 's'}</small></div>
    ${shown.map(it => it.k ? `<button class="nrelc" style="--tc:${nTagColor(it.k)}" data-act="nmapx" data-v="${it.k.id}"><i></i>${esc(nTagName(it.k))}</button>`
      : (x => x ? `<p>${esc(x.length > 220 ? x.slice(0, 220).replace(/\s+\S*$/, '') + '...' : x)}</p>` : '')(nDocText({cur: nSnipDoc(it.s).ops}).replace(/\s+/g, ' ').trim())).join('') || '<p class="mute">Nothing in it yet.</p>'}
    ${its.length > shown.length ? `<small class="mute">and ${its.length - shown.length} more</small>` : ''}<span class="nmpl"><button class="link" data-act="nopen" data-v="${id}">Open</button>${PANE || nSp || innerWidth < 900 ? '' : `<button class="link" data-act="nsplit" data-v="${id}">Open beside the map</button>`}</span>`;
  pop.hidden = false; nMapPopAt();
}
function nMapPopAt() {   // under its tag (above it when there's no room), inside the map
  const pop = document.querySelector('.nmapp .nmpop'), g = nMapPop && document.querySelector(`.nmapp .nmn[data-v="${nMapPop}"]`); if (!pop || !g || pop.hidden) return;
  const mb = pop.parentElement.getBoundingClientRect(), r = g.querySelector('.nmf').getBoundingClientRect(), under = r.bottom - mb.top + 8, over = r.top - mb.top - pop.offsetHeight - 8;
  pop.style.left = Math.max(8, Math.min(mb.width - pop.offsetWidth - 8, r.left - mb.left)) + 'px';
  pop.style.top = (under + pop.offsetHeight < mb.height - 8 || over < 8 ? Math.min(under, Math.max(8, mb.height - pop.offsetHeight - 8)) : over) + 'px';
}
document.addEventListener('click', ev => {
  if (page !== 'inp' || nPg !== 'map') return;
  if (nMapMoved) { nMapMoved = false; if (ev.target.closest && ev.target.closest('.nmapv')) { ev.preventDefault(); ev.stopImmediatePropagation(); return; } }   // (the end of a drag isn't a click)
  const b = ev.target.closest && ev.target.closest('[data-act="nmapx"],[data-act="nmapz"]');
  if (!b) { if (nMapPop && !(ev.target.closest && ev.target.closest('.nmpop'))) { nMapPop = null; nMapPreview(null); } return; }
  ev.stopPropagation();
  if (b.dataset.act === 'nmapz') { const v = +b.dataset.v; nMapZ = v ? nMapLim(nMapCur() * (v > 0 ? 1.25 : .8)) : null; nMapSize(nMapZ || (nMapM ? nMapM.z : 1)); return; }
  nMapPop = nMapPop === b.dataset.v ? null : b.dataset.v; nMapPreview(nMapPop);
}, true);
const nMapLim = z => Math.max(.15, Math.min(2.5, z)), nMapCur = () => +((document.querySelector('.nmapp .nmapz') || {}).dataset || {}).z || 1;
// pinch (or Ctrl + scroll) zooms, around the pointer
document.addEventListener('wheel', ev => {
  const v = ev.ctrlKey && nPg === 'map' && ev.target.closest && ev.target.closest('.nmapp .nmapv'); if (!v) return;
  ev.preventDefault(); const r = v.getBoundingClientRect(); nMapZ = nMapLim(nMapCur() * Math.exp(-ev.deltaY / 150)); nMapSize(nMapZ, ev.clientX - r.left, ev.clientY - r.top);
}, {passive: false});
// dragging moves the map (fingers scroll it by themselves)
let nMapMoved = false;
document.addEventListener('pointerdown', ev => {
  nMapMoved = false; const v = ev.pointerType === 'mouse' && ev.button === 0 && ev.target.closest && ev.target.closest('.nmapp .nmapv.pan'); if (!v) return;
  const x = ev.clientX, y = ev.clientY, l = v.scrollLeft, t = v.scrollTop;
  const mv = e => { if (!nMapMoved && Math.hypot(e.clientX - x, e.clientY - y) < 5) return; nMapMoved = true; v.classList.add('drag'); v.scrollLeft = l - (e.clientX - x); v.scrollTop = t - (e.clientY - y); };
  const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); v.classList.remove('drag'); };
  addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
});
// pointing at a tag on the map: it, every tag it's inside and every tag inside it stay lit; the rest fade
document.addEventListener('mouseover', ev => {
  const g = ev.target.closest && ev.target.closest('.nmap .nmn:not(.nmx)'), svg = ev.target.closest && ev.target.closest('.nmap svg'); if (!svg) return;
  if (!g) { svg.classList.remove('focus'); return; }
  const id = g.dataset.v, all1 = [...svg.querySelectorAll('.nme')], es = all1.filter(e => !e.classList.contains('shared')).map(e => [e.dataset.a, e.dataset.b]), lit = new Set([id]);   // (following the lines: up from it, and down from it)
  [[0, 1], [1, 0]].forEach(([from, to]) => { const go = [id], seen = new Set([id]); while (go.length) { const u = go.pop(); es.forEach(e => { if (e[to] === u && !seen.has(e[from])) { seen.add(e[from]); lit.add(e[from]); go.push(e[from]); } }); } });
  const ties = new Set(); all1.forEach(e => { const {a, b} = e.dataset, sh = e.classList.contains('shared'), on = sh ? a === id || b === id : lit.has(a) && lit.has(b); e.classList.toggle('lit', on); if (sh && on) ties.add(a === id ? b : a); });
  svg.classList.add('focus'); svg.querySelectorAll('.nmn').forEach(n => n.classList.toggle('lit', lit.has(n.dataset.v) || ties.has(n.dataset.v)));
});

/* --- the mini map: point at Map (beside Inside and Holds, under a tag's name) to see where this tag sits. On top, the tags
       it's inside, all the way up, and the tags inside it, drawn like the map; under that the whole map, small, with the same
       tags lit. Pointing at a tag traces its lines in both; clicking opens it. It only reads: nothing is saved from here. --- */
const N_MINI = '<svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><path d="M7 4.2 3 9.8M7 4.2l4 5.6"/><circle cx="7" cy="2.8" r="1.8"/><circle cx="2.8" cy="11.2" r="1.8"/><circle cx="11.2" cy="11.2" r="1.8"/></svg>';
const nMiniTies = id => { const t = all.find(x => x.id === id), sh = nShared(id); return {up: [...((t && t.parents) || []), ...sh.up], down: [...nKids(id).map(k => k.id), ...sh.down]}; };
function nMiniNear(id) {   // this tag, everything above it and everything below it (only the nearest, if that's a crowd)
  const walk = dir => { const near = nMiniTies(id)[dir], far = new Set(near), go = [...near]; while (go.length) nMiniTies(go.pop())[dir].forEach(x => { if (x !== id && !far.has(x)) { far.add(x); go.push(x); } }); return {near, far: [...far]}; };
  const u = walk('up'), d = walk('down'), ups = u.far.length > 12 ? u.near : u.far;
  return new Set([id, ...ups, ...(ups.length + d.far.length > 24 ? d.near : d.far)]);
}
let nMiniT = 0, nMiniPin = false;   // pinned: opened by a click or tap, so it stays until you click elsewhere
const nMiniBtn = () => document.querySelector('#nTagHead .nminib');
function nMiniHide() { clearTimeout(nMiniT); nMiniT = 0; nMiniPin = false; const p = $('nMini'); if (p) p.remove(); const b = nMiniBtn(); if (b) b.setAttribute('aria-expanded', 'false'); }
function nMiniShow() {
  clearTimeout(nMiniT); nMiniT = 0; const b = nMiniBtn(), t = all.find(x => x.id === nId); if (!b || !t || !t.tag || $('nMini')) return;
  const near = nMiniNear(nId), wide = Math.min(640, innerWidth - 24), m = nMapLayout(wide - 26, 360, near), whole = near.size < nTags().length ? nMapLayout(1100, 330) : null; if (!m) return;
  const z = Math.max(0.6, Math.min(1, (wide - 26) / m.W)), p = document.createElement('div'); p.id = 'nMini'; p.style.width = wide + 'px';
  p.innerHTML = `<div class="nmap nminin"><div class="nmapv"><div style="width:${m.W * z}px;height:${m.H * z}px"><div class="nmapz" style="width:${m.W}px;height:${m.H}px;transform:scale(${z})">${m.svg}</div></div></div></div>
    ${whole ? `<div class="nminiw"><small>Whole map</small>${whole.svg}</div>` : ''}`;
  document.body.appendChild(p); b.setAttribute('aria-expanded', 'true');
  p.querySelectorAll('.nminiw .nmn').forEach(g => { g.classList.toggle('near', near.has(g.dataset.v)); g.querySelector('title').remove(); });
  p.querySelectorAll('.nminiw .nme').forEach(e => e.classList.toggle('near', near.has(e.dataset.a) && near.has(e.dataset.b)));
  const r = b.getBoundingClientRect(), under = innerHeight - r.bottom - 20, over = r.top - 20, up = p.offsetHeight > under && over > under;
  p.style.maxHeight = Math.max(160, up ? over : under) + 'px';
  p.style.left = Math.max(12, Math.min(innerWidth - wide - 12, r.left)) + 'px';
  if (up) p.style.bottom = (innerHeight - r.top + 6) + 'px'; else p.style.top = (r.bottom + 6) + 'px';
  const v = p.querySelector('.nmapv'), h = p.querySelector('.nminin .nmn.here'); if (h) { const a = h.getBoundingClientRect(), c = v.getBoundingClientRect(); v.scrollLeft += a.left + a.width / 2 - c.left - c.width / 2; v.scrollTop += a.top + a.height / 2 - c.top - c.height / 2; }
}
document.addEventListener('pointerover', ev => {
  if (page !== 'inp' || ev.pointerType === 'touch' || !ev.target.closest) return;
  const p = $('nMini');
  if (ev.target.closest('#nMini')) { clearTimeout(nMiniT); nMiniT = 0;
    const g = ev.target.closest('.nmn'), id = g && g.dataset.v; p.querySelectorAll('.nmn').forEach(n => n.classList.toggle('pt', n.dataset.v === id));
    p.querySelectorAll('.nminiw .nme').forEach(e => e.classList.toggle('pt', e.dataset.a === id || e.dataset.b === id));
    const nm = p.querySelector('.nminiw small'); if (nm) nm.textContent = id ? nTagName(all.find(x => x.id === id)) : 'Whole map'; return; }
  if (ev.target.closest('.nminib')) { clearTimeout(nMiniT); nMiniT = p ? 0 : setTimeout(nMiniShow, 140); return; }
  if (!p) { clearTimeout(nMiniT); nMiniT = 0; } else if (!nMiniPin && !nMiniT) nMiniT = setTimeout(nMiniHide, 300);
});
document.addEventListener('click', ev => {
  if (page !== 'inp' || !ev.target.closest) return;
  if (ev.target.closest('.nminib')) { if (nMiniPin) return nMiniHide(); nMiniShow(); nMiniPin = true; return; }
  if ($('nMini') && (!ev.target.closest('#nMini') || ev.target.closest('.nmn'))) setTimeout(nMiniHide);   // (after the click has opened the tag)
});
document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && $('nMini')) nMiniHide(); });
addEventListener('scroll', ev => { if ($('nMini') && !(ev.target.closest && ev.target.closest('#nMini'))) nMiniHide(); }, true);
addEventListener('popstate', nMiniHide); addEventListener('resize', nMiniHide);
