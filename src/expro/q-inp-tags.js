/* ===== INP: TAGGING, LEVELS, HOVERING.
   - Select words and press SHIFT+ENTER: the tag box opens. Type a tag and Enter (a new name makes the tag); Shift+Enter
     adds it and stays, for another; Escape closes. (Tab and Shift+Tab only indent, as in any writing.) The tagged words are a PASSAGE (saved as a "snip"). Or drag the words onto a tag.
   - A passage stays on its words as you write around it or rewrite inside it, and keeps every version of its wording.
     Passages can overlap. Tagged words look like any other words until you hover over them.
   - LEVELS: the Dochub is level 0, and so is anything untagged. A tag is level 2 to start with, and one more than the
     biggest tag inside it; or whatever you set by hand. Words in a tag are one level below it (in a level 3 tag they're
     level 2), unless you make them smaller (- and + on their right-click menu).
   - A new tag made on a tag's page goes inside that tag, right where you made it (a Level 2 that holds a tag is a Level 3).
   - On a tag's page, select part of its name and press Shift+Enter to put it inside another tag (or drag it there in the sidebar).
     A tag inside shows on the bigger tag's page as just its name; hover and Expand to see everything in it right there.
   Saved: a tag {kind "note", tag: true, title, parents: [tag ids], level (by hand), sort, order}; a passage {kind "snip",
   note "nhub", tags: [ids], lvl (by hand), text (its wording now), versions: [{t, text}], gone (its words were deleted)}. --- */

// the passage mark in the editor: a span carrying its passage ids ("a b" where two overlap)
{
  const Inline = Quill.import('blots/inline');
  class NSnip extends Inline {
    static create(v) { const n = super.create(); n.dataset.s = v; return n; }
    static formats(n) { return n.dataset.s; }
    format(name, v) { if (name === 'snip' && v) this.domNode.dataset.s = v; else super.format(name, v); }
  }
  NSnip.blotName = 'snip'; NSnip.tagName = 'SPAN'; NSnip.className = 'nsnip';
  Quill.register(NSnip, true);
  // a tag inside the tag whose page this is: just its name, until you expand it
  const BlockEmbed = Quill.import('blots/block/embed');
  class NTagRef extends BlockEmbed {
    static create(v) { const n = super.create(); n.dataset.v = v; n.setAttribute('contenteditable', 'false'); nRefDraw(n); return n; }
    static value(n) { return n.dataset.v; }
  }
  NTagRef.blotName = 'ntag'; NTagRef.tagName = 'DIV'; NTagRef.className = 'ntref';
  Quill.register(NTagRef, true);
}

const nTags = () => all.filter(x => x.kind === 'note' && x.tag);
const nTagName = t => (t && t.title) || 'Untitled tag';
const nSnips = () => all.filter(x => x.kind === 'snip' && x.note === N_HUB);
const nTagColor = t => auto('ntag' + key(nTagName(t)));
const nKids = id => nTags().filter(t => (t.parents || []).includes(id));
function nUnderTag(id) { const out = new Set([id]); let grew = true; while (grew) { grew = false; nTags().forEach(t => { if (!out.has(t.id) && (t.parents || []).some(p => out.has(p))) { out.add(t.id); grew = true; } }); } return out; }   // a tag and every tag inside it
const nCount = id => { const u = nUnderTag(id); return nSnips().filter(s => !s.gone && s.tags.some(x => u.has(x))).length; };
const nBornIn = () => { const t = nView && all.find(x => x.id === nView.tag); return t && !t.untagged && !t.graveyard ? t.id : null; };   // (a new tag made while you're in a tag goes inside it, where you are)
async function nMakeTag(name, into) {
  const t = {id: qId('ng'), kind: 'note', tag: true, is_public: false, title: name.trim() || undefined, created: new Date().toISOString(), updated: new Date().toISOString(), ...nBornAs(into)};
  return await nUpsert([t]) ? t : null;
}
const nTagChip = t => { const c = nTagColor(t); return `<button class="chip ntchip" style="background:${c};color:${ink(c)}" data-act="nopen" data-v="${t.id}">${esc(nTagName(t))}</button>`; };

/* --- levels --- */
function nLevelAuto(t, seen = new Set()) { if (seen.has(t.id)) return 2; seen.add(t.id); const ks = nKids(t.id); return Math.max(t.least || 2, ks.length ? 1 + Math.max(...ks.map(k => nLevel(k, new Set(seen)))) : 2); }
const nLevel = (t, seen) => t.level || nLevelAuto(t, seen);
// a passage: one below its biggest tag, or what you set
function nSnipLevel(s) {
  const auto = Math.max(0, ...s.tags.map(id => { const t = all.find(x => x.id === id); return t ? nLevel(t) - 1 : 0; }));
  return s.lvl != null ? Math.min(s.lvl, auto) : auto;
}
const nCharLevel = attr => Math.max(0, ...String(attr).split(' ').map(id => { const s = all.find(x => x.id === id); return s ? nSnipLevel(s) : 0; }));

/* --- KEYS. Shift+Enter: tag the selected words (or the selected part of a tag's name); with nothing selected, the menu
       to tag what you just wrote or go into a tag (q-inp-words.js). Tab / Shift+Tab: indent / un-indent, the selected lines or the line you're on (in a table: the
       next / previous cell). Option + up/down moves a line on a tag's page. --- */
let nTB = null;
const nShEnter = ev => ev.key === 'Enter' && ev.shiftKey && !ev.metaKey && !ev.ctrlKey && !ev.altKey;
function nIndentLines(r, dir) {
  nQ.getLines(r.index, r.length).forEach(line => { if (line.formats().table) return; const at = nQ.getIndex(line), n = Math.max(0, Math.min(8, (+line.formats().indent || 0) + dir)); nQ.formatLine(at, 1, 'indent', n || false, 'user'); });
  nQ.setSelection(r.index, r.length, 'silent');
}
function nTabKey(ev) {
  if (nHist) return;
  if (ev.target.id !== 'nTitle' && nDocKey(ev)) { ev.preventDefault(); ev.stopImmediatePropagation(); return; }
  if (ev.target.id === 'nTitle') {
    if (!nShEnter(ev)) return;
    const i = ev.target; if (i.selectionStart === i.selectionEnd) return;
    ev.preventDefault(); ev.stopPropagation(); nTBOpen({target: 'title'}, i.getBoundingClientRect());
    return;
  }
  const r = nQ.getSelection(); if (!r) return;
  if (ev.altKey && (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') && nView) { ev.preventDefault(); ev.stopImmediatePropagation(); nMoveItem(r.index, ev.key === 'ArrowUp' ? -1 : 1); return; }
  if (nShEnter(ev)) {
    ev.preventDefault(); ev.stopImmediatePropagation();
    if (!r.length) return nPickOpen();   // (nothing selected: the menu, q-inp-words.js)
    const b = nQ.getBounds(r.index, r.length), box = nQ.root.getBoundingClientRect();
    nTBOpen({target: 'text', index: r.index, length: r.length}, {left: box.left + b.left, bottom: box.top + b.bottom, top: box.top + b.top});
    return;
  }
  if (ev.key !== 'Tab' || ev.metaKey || ev.ctrlKey || ev.altKey) return;
  const tb = nQ.getModule('table'), [tt, , tc] = tb ? tb.getTable(r) : [];
  if (tt && tc) { ev.preventDefault(); ev.stopImmediatePropagation(); if (!r.length) nTblTab(tt, tc, ev.shiftKey); return; }   // in a table: the next cell (or a new row)
  if (r.length) { ev.preventDefault(); ev.stopImmediatePropagation(); nIndentLines(r, ev.shiftKey ? -1 : 1); return; }   // selected lines: in or out
  if (ev.shiftKey) { ev.preventDefault(); ev.stopImmediatePropagation(); nIndentLines(r, -1); }   // (Tab with nothing selected: Quill's own, a tab or a list's next level)
}
// the lines in a selection that have words (a table counts as one): selecting many lines tags each on its own
function nSelLines(index, length) {
  const out = []; let i = index;
  nQ.getLines(index, length).forEach(line => {
    const at = nQ.getIndex(line), a = Math.max(index, at), b = Math.min(index + length, at + line.length() - 1), tbl = line.formats && line.formats().table;
    if (b > a && /\S/.test(nQ.getText(a, b - a))) { const last = out[out.length - 1]; if (tbl && last && last.tbl && last.b + 1 >= at) last.b = b; else out.push({a, b, tbl: !!tbl}); }
  });
  return out.map(x => [x.a, x.b - x.a]);
}
function nTBOpen(o, at) {
  const lines = o.target === 'text' && o.length && !o.memo ? nSelLines(o.index, o.length) : [];
  nTB = {...o, snip: null, added: [], q: '', hi: -1, lines: lines.length > 1 ? lines : null, each: lines.length > 1, snips: []};
  if (nTBList()[0]?.call) nTB.hi = 0;   // (the words are a tag's name: Enter calls it)
  const el = $('nTagBox'); el.hidden = false;
  el.style.left = Math.max(8, Math.min(innerWidth - 330, at.left)) + 'px'; el.style.top = (at.bottom + 6) + 'px';
  nTBDraw(); const low = el.offsetHeight + at.bottom + 14 - innerHeight; if (low > 0) el.style.top = Math.max(8, at.bottom + 6 - low) + 'px';   // (never past the bottom of the window)
  setTimeout(() => { const i = $('nTBIn'); if (i) i.focus(); });
}
function nTBClose(back = true) {
  const el = $('nTagBox'); el.hidden = true; el.innerHTML = '';
  const o = nTB; nTB = null; if (o && o.born && nView) setTimeout(() => { if (nView) { nRebuild(); nTagHead(); } });   // (the tags just made in here show on the page)
  if (back && o) { if (o.target === 'text') { nQ.focus(); nQ.setSelection(o.index + o.length, 0, 'silent'); } else if (o.target === 'tag') { if (nDocOn() && !nInId && !nPhone()) $('nNew').focus({preventScroll: true}); } else $('nTitle').focus(); }
}
function nTBList() {
  const q = key(nTB.q.trim()), used = new Map(); nSnips().forEach(s => s.tags.forEach(t => used.set(t, (used.get(t) || 0) + 1)));
  let l = nTags().filter(t => !nTB.added.includes(t.id) && t.id !== (nTB.target === 'title' ? nId : ''));
  if (nTB.target === 'tag') { const own = nUnderTag(nTB.id), up = all.find(x => x.id === nTB.id)?.parents || []; l = l.filter(t => !own.has(t.id) && !up.includes(t.id)); }   // (not itself, not what's in it, not where it already is)
  l = q ? l.filter(t => key(nTagName(t)).includes(q)).sort((a, b) => (key(nTagName(b)).startsWith(q) - key(nTagName(a)).startsWith(q)) || ((used.get(b.id) || 0) - (used.get(a.id) || 0))) : l.sort((a, b) => (used.get(b.id) || 0) - (used.get(a.id) || 0) || (b.updated || '').localeCompare(a.updated || ''));
  l = l.slice(0, 8);
  const fresh = q && !nTags().some(t => key(nTagName(t)) === q);
  const called = !q && nTB.target === 'text' && nTB.length && nTagNames().get(nNoApos(nWordsOf(nQ.getText(nTB.index, nTB.length)).join(' ')));   // (the words are a tag's name: call it)
  return [...(called && called.id !== (nView && nView.tag) ? [{call: called.id, html: `<i class="qsw" style="background:${nTagColor(called)}"></i>Call <b>${esc(nTagName(called))}</b><small>write in it</small>`}] : []),...l.map(t => ({id: t.id, html: `<i class="qsw" style="background:${nTagColor(t)}"></i>${esc(nTagName(t))}`})), ...(fresh ? [{fresh: nTB.q.trim(), html: q === 'meta' && nTB.target === 'text' ? '+ New tag named after these words' : `+ New tag "${esc(nTB.q.trim())}"`}] : [])];
}
function nTBDraw() {
  const el = $('nTagBox'); if (!nTB) return;
  const items = nTBList(), hi = nTB.hi < 0 || !items.length ? -1 : nTB.hi % items.length;
  const me = nTB.target === 'tag' && all.find(x => x.id === nTB.id), ups = me ? (me.parents || []).map(id => all.find(x => x.id === id)).filter(Boolean) : [];
  const what = me ? `Tag <b>${esc(nTagName(me))}</b> with` : nTB.target === 'title' ? 'Put this tag inside' : nTB.lines && nTB.each ? `Tag these ${nTB.lines.length} lines` : 'Tag these words';
  const mode = nTB.lines && !nTB.snip && !nTB.snips.length ? `<div class="ntbm"><button class="${nTB.each ? 'on' : ''}" data-ntbm="each">Each line on its own</button><button class="${nTB.each ? '' : 'on'}" data-ntbm="one">As one passage</button></div>` : '';
  el.innerHTML = `<small class="ntbh">${what}${nTB.added.length && !me ? ': ' + nTB.added.map(id => esc(nTagName(all.find(x => x.id === id)))).join(', ') : ''}</small>
    ${ups.length ? `<div class="ntbu">${ups.map(p => `<span style="--tc:${nTagColor(p)}"><i></i>${esc(nTagName(p))}<button data-ntbx="${p.id}" title="Take it out" aria-label="Take it out of ${esc(nTagName(p))}">x</button></span>`).join('')}</div>` : ''}${mode}<input id="nTBIn" value="${esc(nTB.q)}" placeholder="Tag name, then Enter" autocomplete="off" spellcheck="false">
    <div class="ntbl">${items.map((it, i) => `<button class="${i === hi ? 'hi' : ''}" data-ntb="${it.id || ''}" data-new="${esc(it.fresh || '')}"${it.call ? ` data-call="${it.call}"` : ''}>${it.html}</button>`).join('') || '<small class="mute">Type a name for a new tag.</small>'}</div>
    <small class="ntbk">Enter adds · Shift+Enter adds and stays · Esc closes</small>`;
  const i = $('nTBIn'); i.focus(); i.setSelectionRange(i.value.length, i.value.length);
}
// some words become a passage with these tags (on a tag's page: the same words in the Dochub)
async function nTagSel(index, length, tags, memo, put) {   // (memo: the whole voice memo, its recording included; put: save it later, with others)
  let a = index, b = index + length, src = null;
  if (nView) { const r = nViewRange(index, length); if (!r) { flash('Only words you have written can be tagged'); return null; } ({a, b, src} = r); }
  const par = src && all.find(x => x.id === src), pd = par && new (nDelta())(par.cur || []);
  const text = (pd ? nDocText({cur: pd.ops}) : nView ? nDocText({cur: nDoc.ops}) : nQ.getContents().ops.map(o => typeof o.insert === 'string' ? o.insert : ' ').join('')).slice(a, b);   // (a voice memo's player counts as one place, as in the editor)
  const s = {id: qId('sn'), kind: 'snip', is_public: false, note: N_HUB, in: src || undefined, memo: memo || undefined, tags, created: new Date().toISOString(), text, versions: [{t: Date.now(), text}]};
  if (put) { put.push(s); all.push(s); } else if (!await nUpsert([s])) return null;
  if (!nView) nQ.updateContents(nSnipDelta(nQ.getContents(), a, b - a, s.id), 'user');
  else if (pd) {   // words in an edited version: the new passage lives there (marked in that version's words)
    par.cur = pd.compose(nSnipDelta(pd, a, b - a, s.id)).ops; nOwnDirty.add(par.id); nDirty = true; nSoon();
    nQ.updateContents(nSnipDelta(nQ.getContents(), index, b - a, s.id), 'silent'); nDecor();
  }
  else { nHubApply(nSnipDelta(nDoc, a, b - a, s.id)); nQ.updateContents(nSnipDelta(nQ.getContents(), index, b - a, s.id), 'silent'); nDecor(); }
  const yu = nYu(); if (yu && !src && !tags.includes(yu.id)) { const o = nView ? 0 : nWin.a; if (nYuCut(a + o, b + o)) { if (nView) nRebuild(); else { const sel = nQ.getSelection(), y = scrollY; nWinShow(nWin); if (sel) nQ.setSelection(sel.index, sel.length, 'silent'); scrollTo(0, y); } } }   // (they leave Yet Untagged)
  return s.id;
}
async function nPutInside(t, into) {
  if (t.id === into.id || nUnderTag(t.id).has(into.id)) return flash("A tag can't go inside itself or one of its own tags");
  await nUpsert([{...t, parents: [...new Set([...(t.parents || []), into.id])]}]); flash(`${nTagName(t)} is now inside ${nTagName(into)}`);
}
// "meta" isn't a tag: typing it names a new tag after the selected words themselves (each line's own words, when tagging
// many lines one by one), and tags them with it
async function nTBMeta() {
  const name = (i, l) => nQ.getText(i, l).replace(/\s+/g, ' ').trim().slice(0, 300), tagOf = async (n, at) => nTags().find(x => key(nTagName(x)) === key(n)) || await nTBBorn(n, at), B = nTB;
  if (nTB.lines && nTB.each) {
    const put = [], made = [];
    for (const [i, l] of nTB.lines) { const n = name(i, l), t = n && await tagOf(n, i + l); if (!t) continue; const id = await nTagSel(i, l, [t.id], null, put); if (id) { made.push([t, id]); nTB.snips.push(id); nTB.added.push(t.id); } }
    if (put.length) await nUpsert(put);
    for (const [t, id] of made) await nGapNew(t.id, id);
    flash(`${made.length} new tag${made.length === 1 ? '' : 's'}, named after ${made.length === 1 ? 'its line' : 'their lines'}`);
  } else {
    const n = name(nTB.index, nTB.length), t = n && await tagOf(n, nTB.index + nTB.length); if (!t) return;
    if (!nTB.snip) nTB.snip = await nTagSel(nTB.index, nTB.length, [t.id], nTB.memo);
    else { const s = all.find(x => x.id === nTB.snip); await nUpsert([{...s, tags: nWithTag(s.tags, t.id)}]); }
    if (nTB.snip) await nGapNew(t.id, nTB.snip);
    nTB.added.push(t.id); flash(`"${n.length > 60 ? n.slice(0, 57) + '...' : n}" is a tag now`);
  }
  await nTBSit(B); if (nTB) { nTB.q = ''; nTB.hi = -1; } nSide(); nInfo(); nTagHead(); nDecor(); nTBDraw();
}
async function nTBBorn(name, at) {   // a new tag for these words: on a tag's page it goes inside that tag, right after these words (once they carry it: nTBSit)
  const B = nTB, into = nBornIn(), after = into && nAfterAt(at), t = await nMakeTag(name, into); if (!t || !into) return t;
  B.born = true; B.into = into; B.sits = [...(B.sits || []), [t.id, after]]; return t;
}
async function nTBSit(B) { const l = B && B.sits; if (!l || !l.length) return; B.sits = []; await nBornSit(B.into, l); }
// the item on this page that something put at i comes after (null: nothing's before it)
const nAfterAt = i => { const s = nSegAt(i) || [...nView.segs].filter(x => x.vs < i).sort((a, b) => b.vs - a.vs)[0]; return s ? nSegId(s) : null; };
// tags just made inside a tag, put in their place on its page: [[tag, what it comes after]]
async function nBornSit(into, put) {
  const t = all.find(x => x.id === into); if (!t) return;
  const was = nItems(t).map(x => x.id), ids = was.filter(id => !put.some(p => p[0] === id)), last = new Map(), g = {...(t.gaps || {})};
  put.forEach(([k, a]) => { const from = last.get(a) || a, i = from ? ids.indexOf(from) : -1; ids.splice(!from ? 0 : i < 0 ? ids.length : i + 1, 0, k); last.set(a, k); });
  put.forEach(([k]) => { const i = ids.indexOf(k); if (i > 0 && !g[ids[i - 1]]) g[ids[i - 1]] = 1; if (i < ids.length - 1 && !g[k]) g[k] = 1; });   // (a blank line before and after it)
  const own = t.sort === 'custom' || was.join() !== ids.join();   // (not where it would fall by date: it's your order now)
  await nUpsert([{...t, gaps: Object.keys(g).length ? g : undefined, ...(own ? {sort: 'custom', order: ids} : {})}]);
  flash(`${put.length > 1 ? `${put.length} new tags are` : `${nTagName(all.find(x => x.id === put[0][0]))} is`} inside ${nTagName(t)}, now level ${nLevel(all.find(x => x.id === into))}`); nOrderBar();
}
async function nTBPick(id, fresh) {
  if (nTB && nTB.target === 'text' && key(((fresh || '') || nTagName(all.find(x => x.id === id))).trim()) === 'meta') return nTBMeta();
  let t = id ? all.find(x => x.id === id) : null;
  if (!t && fresh) { t = all.find(x => x.kind === 'note' && x.tag && key(nTagName(x)) === key(fresh)) || await (nTB.target === 'text' ? nTBBorn(fresh, nTB.index + nTB.length) : nMakeTag(fresh)); }
  if (!t || !nTB) return; const B = nTB;
  if (nTB.target === 'title' || nTB.target === 'tag') await nPutInside(all.find(x => x.id === (nTB.target === 'tag' ? nTB.id : nId)), t);
  else if (nTB.lines && nTB.each) {   // many lines: each its own passage (all saved at once)
    if (!nTB.snips.length) { const put = []; for (const [i, l] of nTB.lines) { const id = await nTagSel(i, l, [t.id], null, put); if (id) nTB.snips.push(id); } if (put.length) await nUpsert(put); }
    else await nUpsert(nTB.snips.map(id => all.find(x => x.id === id)).filter(Boolean).map(s => ({...s, tags: nWithTag(s.tags, t.id)})));
    await nGapNew(t.id, nTB.snips);
  }
  else if (!nTB.snip) nTB.snip = await nTagSel(nTB.index, nTB.length, [t.id], nTB.memo);   // the first tag makes the passage
  else { const s = all.find(x => x.id === nTB.snip); await nUpsert([{...s, tags: nWithTag(s.tags, t.id)}]); }
  if (nTB.target === 'text' && nTB.snip) await nGapNew(t.id, nTB.snip);   // (a blank line before it on the tag's page)
  await nTBSit(B); if (nTB) { nTB.added.push(t.id); nTB.q = ''; nTB.hi = -1; }
  nSide(); nInfo(); nTagHead(); nDecor(); nTBDraw();
}
document.addEventListener('keydown', ev => {
  if (!nTB || ev.target.id !== 'nTBIn') return;
  const items = nTBList();
  if (ev.key === 'Escape') { ev.preventDefault(); return nTBClose(); }
  if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); nTB.hi = Math.max(-1, nTB.hi + (ev.key === 'ArrowDown' ? 1 : -1)); return nTBDraw(); }
  if (ev.key === 'Enter') {
    ev.preventDefault(); const v = nTB.q.trim(), stay = ev.shiftKey;
    if (!v && nTB.hi < 0) return stay ? null : nTBClose();   // nothing typed: Enter is done
    if (nTB.hi >= 0 && items[nTB.hi % items.length].call) { const o = nTB, c = items[nTB.hi % items.length].call; nTBClose(false); return nCall(all.find(x => x.id === c), o.index, o.length); }
    const it = nTB.hi >= 0 ? items[nTB.hi % items.length] : (nTags().find(t => key(nTagName(t)) === key(v)) ? {id: nTags().find(t => key(nTagName(t)) === key(v)).id} : {fresh: v});
    nTBPick(it.id, it.fresh).then(() => { if (!stay && nTB) nTBClose(); });
  }
});
document.addEventListener('input', ev => { if (nTB && ev.target.id === 'nTBIn') { nTB.q = ev.target.value; nTB.hi = -1; const p = ev.target.selectionStart; nTBDraw(); const i = $('nTBIn'); i.setSelectionRange(p, p); } });
document.addEventListener('mousedown', ev => {
  if (!nTB) return;
  const b = ev.target.closest('[data-ntb]');
  if (b && b.dataset.call) { ev.preventDefault(); const o = nTB; nTBClose(false); nCall(all.find(x => x.id === b.dataset.call), o.index, o.length); return; }
  if (b) { ev.preventDefault(); nTBPick(b.dataset.ntb || null, b.dataset.new || null); return; }
  const x = ev.target.closest('[data-ntbx]'); if (x) { ev.preventDefault(); const p = all.find(z => z.id === nTB.id); nTB.added = nTB.added.filter(z => z !== x.dataset.ntbx); nUpsert([{...p, parents: (p.parents || []).filter(z => z !== x.dataset.ntbx)}]).then(() => { nSide(); nTagHead(); nTBDraw(); }); return; }
  const m = ev.target.closest('[data-ntbm]'); if (m) { ev.preventDefault(); nTB.each = m.dataset.ntbm === 'each'; nTBDraw(); return; }
  if (!ev.target.closest('#nTagBox')) nTBClose(false);
});

/* --- typing over tagged words in the Dochub: what you type takes over their tag (so rewriting a tagged phrase is a new
       version of it, not the end of it) --- */
function nKeepSnips(d, old) {
  let oldPos = 0, newPos = 0; const ins = [], del = [];
  for (const op of d.ops) {
    if (op.retain != null) { oldPos += op.retain; newPos += op.retain; }
    else if (op.insert != null) { const len = typeof op.insert === 'string' ? op.insert.length : 1; if (!(op.attributes && op.attributes.snip)) ins.push({at: newPos, len}); newPos += len; }
    else if (op.delete != null) { const gone = old.slice(oldPos, oldPos + op.delete).ops.find(o => o.attributes && o.attributes.snip); if (gone) del.push({at: newPos, snip: gone.attributes.snip}); oldPos += op.delete; }
  }
  ins.forEach(i => { const m = del.find(x => x.at === i.at || x.at === i.at + i.len); if (m) setTimeout(() => nQ.formatText(i.at, i.len, 'snip', m.snip, 'user')); });
}

/* --- keeping passages in step with the writing: their wording now, and a new version whenever it changed --- */
function nSnipSync() {
  if (!nDoc) return [];
  const all1 = nDocText({cur: nDoc.ops}), found = new Map(), end = new Map(); let pos = 0;
  nDoc.ops.forEach(op => { const s = op.attributes && op.attributes.snip, len = typeof op.insert === 'string' ? op.insert.length : 1;
    if (s && op.insert && op.insert.image) s.split(' ').forEach(id => { if (!found.has(id)) found.set(id, ''); });
    if (s && (typeof op.insert === 'string' || op.insert.ndraw)) s.split(' ').forEach(id => {   // (the line breaks between its paragraphs belong to it too)
      const gap = end.has(id) ? all1.slice(end.get(id), pos) : ''; found.set(id, (found.get(id) || '') + (/^\n+$/.test(gap) ? gap : '') + (typeof op.insert === 'string' ? op.insert : ' ')); end.set(id, pos + len); });
    pos += len; });
  return nSnips().map(s => {
    if (s.in && !s.cur) {   // tagged inside an edited version: its words there
      const r = nSrcRange(s), gone = !r, text = r ? nDocText({cur: nSrcDoc(s).slice(r[0], r[1]).ops}) : s.text;
      if (text === s.text && !!s.gone === gone) return null;
      return {...s, text, gone: gone || undefined, versions: gone ? s.versions : [...(s.versions || []), {t: Date.now(), text}]};
    }
    if (s.cur) {   // an edited version: its own words are what count
      const text = nDocText({cur: s.cur}); if (text === s.text && !nOwnDirty.has(s.id)) return null;
      nOwnDirty.delete(s.id); return {...s, text, gone: undefined, versions: text === s.text ? s.versions : [...(s.versions || []), {t: Date.now(), text}]};
    }
    const text = found.get(s.id) || '', gone = !found.has(s.id) && !(s.tb && nSnipPos({cur: nDoc.ops}).has(s.id)), rows = nTbDue.delete(s.id);
    if (text === s.text && !!s.gone === gone && !rows) return null;
    return {...s, text: gone ? s.text : text, gone: gone || undefined, versions: gone || (rows && text === s.text) ? s.versions : [...(s.versions || []), {t: Date.now(), text}]};
  }).filter(Boolean);
}
// a passage's words, as a document of their own
const nSnipDoc = s => { if (s.cur) return new (nDelta())(s.cur); const p = nSrcRange(s); return p ? nSrcDoc(s).slice(p[0], p[1]) : new (nDelta())(); };
// taking a passage's mark off its words
function nSnipOffDelta(doc, id) {
  let d = new (nDelta())();
  doc.ops.forEach(o => { const l = typeof o.insert === 'string' ? o.insert.length : 1, had = o.attributes && o.attributes.snip;
    d = had && had.split(' ').includes(id) ? d.retain(l, {snip: had.split(' ').filter(x => x !== id).join(' ') || null}) : d.retain(l); });
  return d;
}

/* --- Details: the tags on the passage your cursor is in, and the tags this tag is inside --- */
function nHere(i) {
  const box = $('nHere'); if (!box) return;
  const f = nQ.getFormat(i, 0).snip || (i > 0 && nQ.getFormat(i - 1, 1).snip);
  const ids = f ? f.split(' ') : [];
  box.innerHTML = ids.length ? `<p class="qsmall mute">This passage is tagged</p><p class="qchips">${ids.map(id => { const s = all.find(x => x.id === id); return s ? s.tags.map(tid => { const t = all.find(x => x.id === tid); return t ? `<span class="nchipw">${nTagChip(t)}<button class="x" data-act="nuntag" data-v="${s.id}" data-k="${tid}" aria-label="Take this tag off">x</button></span>` : ''; }).join('') : ''; }).join('')}</p>` : '';
}
function nDocTagsHtml(n) {
  if (n.hub) return '';
  const ts = n.parents || [];
  if (!ts.length) return '<p class="mute qsmall">Select part of its name and press Shift+Enter to put it inside another tag.</p>';
  return `<p class="qsmall mute">Inside</p><p class="qchips">${ts.map(id => { const t = all.find(x => x.id === id); return t ? `<span class="nchipw">${nTagChip(t)}<button class="x" data-act="nunpage" data-v="${id}" aria-label="Take it out">x</button></span>` : ''; }).join('')}</p>`;
}
// a tag that's deleted comes off everything
function nTagGone(id) {
  return [...nSnips().filter(s => s.tags.includes(id)).map(s => ({...s, tags: s.tags.filter(x => x !== id)})),
    ...nTags().filter(x => (x.parents || []).includes(id)).map(x => ({...x, parents: x.parents.filter(p => p !== id)}))];
}

/* --- right-clicking in the writing: a small menu. On tagged words: they light up, and it shows their level, their tags
       and their edit history (and, on a tag's page, a way to them in the Dochub). With words selected: tag them. --- */
let nHovKey = '', nHovSpan = null, nMenuAt = null;
const nHovOpen = new Set();
function nHovCard(id) {
  const s = all.find(x => x.id === id), p = nSnipPos({cur: nDoc.ops}).get(id), t = p ? nTimes[p[0]] : null;
  const tags = s.tags.filter(x => x !== nId).map(x => all.find(y => y.id === x)).filter(Boolean), v = (s.versions || []).filter((x, i, l) => i === 0 || x.text !== l[i - 1].text);
  let h = `<small>Level ${nSnipLevel(s)} <button class="link nlvb" data-act="nslv" data-v="${id}" data-k="-1">−</button><button class="link nlvb" data-act="nslv" data-v="${id}" data-k="1">+</button> · written ${nWhen(t || s.created)}</small>${tags.length ? `<p class="qchips">${tags.map(nTagChip).join('')}</p>` : ''}`;
  if (v.length > 1) h += `<button class="link" data-act="nhver" data-v="${id}">${nHovOpen.has(id) ? 'Hide the edit history' : `Edit history (${v.length - 1} change${v.length > 2 ? 's' : ''})`}</button>`
    + (nHovOpen.has(id) ? `<ol class="nvers">${v.map((x, i) => `<li class="${i < v.length - 1 ? 'old' : ''}"><small>${i === 0 ? 'When tagged' : i === v.length - 1 ? 'Now' : 'Edited'} · ${nWhen(x.t)}</small><span>${esc(x.text)}</span></li>`).join('')}</ol>` : '');
  if (nView && p) h += `<button class="link" data-act="nsrc" data-v="${id}">See it in the Dochub</button>`;
  return `<div class="nhovs">${h}</div>`;
}
function nMenuDraw() {
  const m = nMenuAt; if (!m) return;
  const ids = (m.ids || []).filter(id => all.some(x => x.id === id));
  const st = $('nHovStyle') || document.head.appendChild(Object.assign(document.createElement('style'), {id: 'nHovStyle'}));
  st.textContent = ids.length ? ids.map(id => `#nEditor .nsnip[data-s~="${id}"]`).join(',') + '{background:rgba(232,181,46,.16)!important;box-shadow:0 1px 0 rgba(232,181,46,.6)}' : '';
  $('nHov').innerHTML = nStatHtml(m) + (m.memo ? '<div class="nhovs"><button class="link" data-act="nmtag">Tag this memo</button><small>The recording and its whole transcript</small></div>' : '') + (m.sel && m.sel.length ? '<div class="nhovs"><button class="link" data-act="ntagsel">Tag these words</button></div>' : '') + ids.map(nHovCard).join('')
    + (m.ref ? `<div class="nhovs nrefs"><input id="nRefQ" placeholder="Put a tag here" value="${esc(m.q || '')}" autocomplete="off" spellcheck="false"><div id="nRefRes">${nRefFind(m.q)}</div></div>` : '');
}
/* --- putting a tag here: right-click on a tag's page (on a blank line, or on words you typed to find it), type a tag's name
       or words from inside one, pick it: it goes inside this tag, at that spot --- */
function nRefFind(q) {
  const here = nView && nView.tag; q = (q || '').trim().toLowerCase(); if (!here || !q) return '';
  const ok = k => k.id !== here && !nUnderTag(k.id).has(here), inside = new Set(nKids(here).map(k => k.id));
  const row = (k, sub) => `<button class="nrefpick" data-act="nrefput" data-v="${k.id}"><span>${esc(nTagName(k))}${inside.has(k.id) ? ' <small>already inside: moves it here</small>' : ''}</span>${sub || ''}</button>`;
  const named = nTags().filter(k => ok(k) && key(nTagName(k)).includes(q))
    .sort((a, b) => (key(nTagName(a)).startsWith(q) ? 0 : 1) - (key(nTagName(b)).startsWith(q) ? 0 : 1) || nTagName(a).localeCompare(nTagName(b))).slice(0, 8);
  const seen = new Set(named.map(k => k.id)), hits = [];
  if (q.length > 1) for (const sn of nSnips()) {   // words inside a tag: that tag
    if (hits.length >= 6) break; if (sn.gone) continue;
    const txt = nDocText({cur: nSnipDoc(sn).ops}).replace(/\s+/g, ' '), i = txt.toLowerCase().indexOf(q); if (i < 0) continue;
    sn.tags.forEach(tid => { const k = all.find(x => x.id === tid); if (k && ok(k) && !seen.has(tid) && hits.length < 6) { seen.add(tid); hits.push(row(k, `<small class="nrefx">${i > 24 ? '...' : ''}${esc(txt.slice(Math.max(0, i - 24), i))}<b>${esc(txt.slice(i, i + q.length))}</b>${esc(txt.slice(i + q.length, i + q.length + 40))}</small>`)); } });
  }
  return named.map(k => row(k)).join('') + hits.join('') || '<small>No tag found</small>';
}
async function nRefPut(kid) {
  const m = nMenuAt, V = nView, t = V && all.find(x => x.id === V.tag), k = all.find(x => x.id === kid); nHovHide();
  if (!m || !t || !k) return;
  if (kid === t.id || nUnderTag(kid).has(t.id)) return flash("A tag can't go inside itself or one of its own tags");
  let at = m.at, gone = null;
  // the words you typed to find it, if that's all they were (just written, the whole line): they make way for the tag
  const s = m.sel && nSegAt(m.sel.index);
  if (s && !s.own && !s.inSrc && nFresh.has(s.snip) && nQ.getText(m.sel.index, m.sel.length).trim() === nQ.getText(s.vs, s.len).trim()) {
    at = s.vs; gone = s.snip; nQ.deleteText(s.vs, s.len, 'user');
  }
  if (!(k.parents || []).includes(t.id)) await nUpsert([{...k, parents: [...(k.parents || []), t.id]}]);
  if (gone) { const sn = all.find(x => x.id === gone); if (sn && !(sn.tags || []).some(x => x !== t.id)) { await sb.from('items').delete().eq('id', gone); all = all.filter(x => x.id !== gone); } }
  const order = [...nView.segs].sort((a, b) => a.vs - b.vs).filter(x => nSegId(x) !== kid && !(x.snip && x.snip === gone)).map(nSegId);
  const want = [...order.filter((id, i, l) => { const x = nView.segs.find(y => nSegId(y) === id); return x.vs < at || (!x.kid && x.vs <= at && at <= x.vs + x.len); }), kid];
  const ids = [...want, ...order.filter(id => !want.includes(id))], tt = all.find(x => x.id === t.id), g = {...(tt.gaps || {})}, i = ids.indexOf(kid);
  if (i > 0 && !g[ids[i - 1]]) g[ids[i - 1]] = 1; if (i < ids.length - 1 && !g[kid]) g[kid] = 1;   // (a chunk of its own: a blank line before and after it)
  const custom = tt.sort === 'custom' || nItems(tt).map(x => x.id).join() !== ids.join();   // (not where it would fall by date: it's your order now)
  await nUpsert([{...tt, gaps: Object.keys(g).length ? g : undefined, ...(custom ? {sort: 'custom', order: ids} : {})}]);
  nRebuild(); nSide(); nInfo(); nTagHead(); nOrderBar(); nDecor();
}
document.addEventListener('input', ev => { if (ev.target.id !== 'nRefQ' || !nMenuAt) return; nMenuAt.q = ev.target.value; $('nRefRes').innerHTML = nRefFind(nMenuAt.q); });
document.addEventListener('keydown', ev => { if (ev.target.id !== 'nRefQ' || ev.key !== 'Enter') return; ev.preventDefault(); const b = document.querySelector('#nRefRes [data-act="nrefput"]'); if (b) nRefPut(b.dataset.v); });
function nMenuShow(x, y) {
  nMenuDraw(); const c = $('nHov'); if (!c.innerHTML) return nHovHide();
  c.hidden = false;
  c.style.left = Math.max(8, Math.min(innerWidth - c.offsetWidth - 8, x)) + 'px';
  c.style.top = Math.max(8, y + 4 + c.offsetHeight > innerHeight ? y - c.offsetHeight - 4 : y + 4) + 'px';
}
function nHovShow() { if (nMenuAt) nMenuDraw(); }   // (redraws the open menu)
function nHovHide() { const c = $('nHov'); if (c) c.hidden = true; nHovKey = ''; nHovSpan = null; nMenuAt = null; const st = $('nHovStyle'); if (st) st.textContent = ''; }
document.addEventListener('contextmenu', ev => {
  if (page !== 'inp' || !nQ || nHist || !ev.target.closest || !ev.target.closest('#nEditor')) return;
  const sp = ev.target.closest('#nEditor .nsnip'), r = nQ.getSelection(), sel = r && r.length ? {index: r.index, length: r.length} : null;
  const shown = sel ? nQ.getText(sel.index, sel.length).replace(/\s+/g, ' ').trim() : nWordUnder(ev.clientX, ev.clientY), words = nWordsOf(shown);
  const stat = words.length && words.length <= 8 && !(words.length === 1 && N_STOP.has(words[0])) && !nAllStop(words) ? {words, shown} : null;
  if (!sp && !sel && !nView && !(stat && nFindAll(words, 3).length >= 3)) return;   // (in the Dochub, nothing tagged, selected or often written here: the usual menu)
  if (ev.target.closest('.ntref')) return;
  ev.preventDefault();
  let at = sel ? sel.index : null;   // (where you right-clicked: a tag put here goes there)
  if (at == null) { const cr = document.caretRangeFromPoint && document.caretRangeFromPoint(ev.clientX, ev.clientY), bl = cr && Quill.find(cr.startContainer, true); if (bl && bl.offset) at = bl.offset(nQ.scroll) + (cr.startContainer.nodeType === 3 ? cr.startOffset : 0); }
  if (at == null) at = r ? r.index : nQ.getLength() - 1;
  const q = sel ? nQ.getText(sel.index, sel.length).replace(/\s+/g, ' ').trim().slice(0, 60) : '';
  nMenuAt = {ids: sp ? sp.dataset.s.split(' ') : [], sel, at, ref: !!nView, q, stat, x: ev.clientX, y: ev.clientY, when: Date.now()}; nHovSpan = sp; nPickClose(false);
  nMenuShow(ev.clientX, ev.clientY);
  const i = $('nRefQ'); if (i && (!sp || sel)) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
});
document.addEventListener('mousedown', ev => { if (page === 'inp' && nMenuAt && !(ev.target.closest && ev.target.closest('#nHov'))) nHovHide(); }, true);
document.addEventListener('keydown', ev => { if (page === 'inp' && nMenuAt && ev.key === 'Escape') { ev.preventDefault(); nHovHide(); } else if (page === 'inp' && nMenuAt && !(ev.target.closest && ev.target.closest('#nHov'))) nHovHide(); });
addEventListener('scroll', ev => { if (nMenuAt && Date.now() - nMenuAt.when > 400 && !(ev.target.closest && ev.target.closest('#nHov'))) nHovHide(); }, true);   // (scrolling the page closes it)
document.addEventListener('click', ev => {
  const b = ev.target.closest && ev.target.closest('[data-act="ntagsel"]'); if (!b || page !== 'inp' || !nMenuAt || !nMenuAt.sel) return;
  const {sel, x, y} = nMenuAt; nHovHide();
  nQ.focus(); nQ.setSelection(sel.index, sel.length, 'silent');
  nTBOpen({target: 'text', index: sel.index, length: sel.length}, {left: x, bottom: y, top: y});
});

/* --- a tag inside a tag: a chapter. Opened up it's an exact copy of the tag's own page (tables, dropdowns, headings, pictures,
       the tags inside it), in a solid border of its color; collapsed it's its name. Level 2s start open, bigger tags closed (with
       their branches); what you open and close is remembered on this device. It's for reading: its name opens the page. --- */
let nRefSet = {}; try { nRefSet = JSON.parse(localStorage.getItem('nRefSet') || '{}'); } catch (e) {}
const nRefIsOpen = k => nRefSet[k.id] != null ? !!nRefSet[k.id] : nLevel(k) <= 2;
const nRefPutOpen = (ids, on) => { ids.forEach(id => { nRefSet[id] = on ? 1 : 0; }); try { localStorage.setItem('nRefSet', JSON.stringify(nRefSet)); } catch (e) {} };
let nRQ = null, nRefMute = false;   // (an editor nobody sees: it turns a tag's words into the very same page)
function nRefPage(id) {
  if (!nRQ) nRQ = new Quill(document.createElement('div'), {modules: {toolbar: false, table: true, history: {maxStack: 0}}});
  const {d} = nViewMake(id); nRefMute = true; try { nRQ.setContents(d, 'silent'); } finally { nRefMute = false; }
  const b = document.createElement('div'); b.className = 'ntrb'; b.innerHTML = nRQ.root.innerHTML; const l = b.lastElementChild; if (l && b.children.length > 1 && l.tagName === 'P' && !l.textContent && !l.querySelector('img')) l.remove(); return b;   // (without the empty line for new writing)
}
function nBranches(k, seen) {   // what's inside a tag that's inside this one, as a tree (names only)
  if (!nKids(k.id).length || seen.has(k.id)) return ''; const X = nTreeIdx();
  return `<div class="ntrk">${nTreeRows(X, [k], nBorn, new Set()).slice(1).map(r => `<div class="ntrkr">${nGuides(r)}${nDotHtml(r)}<button data-act="nopen" data-v="${r.t.id}">${esc(nTagName(r.t))}</button></div>`).join('')}</div>`;
}
function nRefFill(n, seen) {
  const k = all.find(x => x.id === n.dataset.v); if (!k) { n.innerHTML = ''; return; } n.style.setProperty('--tc', nTagColor(k));
  if (!nView) { n.innerHTML = `<div class="ntrh"><span class="ntrn">${esc(nTagName(k))}</span></div>`; return; }
  const loop = seen.has(k.id), open = !loop && nRefIsOpen(k); n.classList.toggle('open', open);
  n.innerHTML = `<div class="ntrh"><button class="ntrn" data-act="nopen" data-v="${k.id}">${esc(nTagName(k))}</button>${nLevel(k) > 2 ? `<small class="ntrl">Level ${nLevel(k)}</small>` : ''}${loop ? '' : `<button class="ntrx" data-act="nrefx" data-v="${k.id}" aria-expanded="${open}">${open ? 'Collapse' : 'Expand'}</button>`}</div>${open ? '' : nBranches(k, seen)}`;
  if (!open) return; const b = nRefPage(k.id), s2 = new Set([...seen, k.id]); if (!b.textContent.trim() && !b.querySelector('img, .ntref, .nmemo, table')) b.innerHTML = '<p class="mute">Nothing in it yet.</p>';
  n.appendChild(b); b.querySelectorAll('.ntref').forEach(x => nRefFill(x, s2)); b.querySelectorAll('.nmemo').forEach(nMemoDraw);
}
function nRefDraw(n) { if (!nRefMute) nRefFill(n, new Set([nId])); }
const nRefRedraw = () => { nQ.root.querySelectorAll(':scope > .ntref').forEach(nRefDraw); nDecor(); nFxSoon(); };

/* --- clicks --- */
document.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-act]'); if (!b || page !== 'inp') return;
  const a = b.dataset.act, v = b.dataset.v, k = b.dataset.k;
  if (a === 'nslv') { const sn = all.find(x => x.id === v); if (sn) { const auto = nSnipLevel({...sn, lvl: undefined}), now = nSnipLevel(sn), nx = Math.max(0, Math.min(auto, now + +k)); if (nx !== now) { await nUpsert([{...sn, lvl: nx >= auto ? undefined : nx}]); nDecor(); } nHovShow(); } }
  if (a === 'nhver') { nHovOpen.has(v) ? nHovOpen.delete(v) : nHovOpen.add(v); nHovShow(); }
  else if (a === 'nrefput') nRefPut(v);
  else if (a === 'nrefgo') {   // to where it sits on this page (a tag that shares passages with this one: the first of them)
    let el = nQ.root.querySelector(`:scope > .ntref[data-v="${v}"]`);
    if (!el) { const ids = new Set(nSnips().filter(s => s.tags.includes(v)).map(s => s.id)); el = [...nQ.root.querySelectorAll('.nsnip')].find(x => x.dataset.s.split(' ').some(id => ids.has(id))); el = el && el.closest('p, li, h1, h2, h3, blockquote, td') || el; }
    if (el) { el.scrollIntoView({block: 'center', behavior: 'smooth'}); const k = all.find(x => x.id === v);   // (a glow laid over it for a moment: the writing itself is left alone)
      setTimeout(() => { const r = el.getBoundingClientRect(), f = document.body.appendChild(Object.assign(document.createElement('div'), {className: 'nglow'}));
        Object.assign(f.style, {left: r.left - 6 + 'px', top: r.top - 3 + scrollY + 'px', width: r.width + 12 + 'px', height: r.height + 6 + 'px'}); f.style.setProperty('--tc', k ? nTagColor(k) : '#888'); setTimeout(() => f.remove(), 1400); }, 450); } }
  else if (a === 'nrefx') { const t = all.find(x => x.id === v), y = b.getBoundingClientRect().top; if (!t) return; nRefPutOpen([v], !nRefIsOpen(t)); nRefRedraw(); nTagHead(); const b2 = nQ.root.querySelector(`.ntrx[data-v="${v}"]`); if (b2) scrollBy(0, b2.getBoundingClientRect().top - y); }
  else if (a === 'nrefall') { const ks = nKids(nId); nRefPutOpen(ks.map(x => x.id), !ks.some(nRefIsOpen)); nRefRedraw(); nTagHead(); }
  else if (a === 'nunpage') { const p = all.find(x => x.id === nId); await nUpsert([{...p, parents: (p.parents || []).filter(x => x !== v)}]); nSide(); nInfo(); nTagHead(); }
  else if (a === 'nuntag') {
    const s = all.find(x => x.id === v); if (!s) return;
    const left = s.tags.filter(x => x !== k);
    if (left.length) await nUpsert([{...s, tags: left}]);
    else {   // its last tag: the words aren't a passage any more
      if (s.in) { const par = all.find(x => x.id === s.in); if (par && par.cur) { const pd = new (nDelta())(par.cur); par.cur = pd.compose(nSnipOffDelta(pd, v)).ops; nOwnDirty.add(par.id); nDirty = true; } if (nView) nQ.updateContents(nSnipOffDelta(nQ.getContents(), v), 'silent'); }
      else if (!nView) nQ.updateContents(nSnipOffDelta(nQ.getContents(), v), 'user');
      else { nHubApply(nSnipOffDelta(nDoc, v)); nQ.updateContents(nSnipOffDelta(nQ.getContents(), v), 'silent'); }
      await nFlush(); await qDel([v], 'Took the tag off');
    }
    if (nView) nRebuild();
    const r = nQ.getSelection(); nHere(r ? r.index : 0); nSide(); nDecor();
  }
});

// "meta" used to be a real tag as well; it comes off every passage and tag, and goes (once, when INP opens)
let nMetaDone = false;
async function nMetaClean() {
  if (nMetaDone) return; nMetaDone = true;
  const m = nTags().filter(t => key(nTagName(t).trim()) === 'meta'); if (!m.length) return;
  const ids = new Set(m.map(t => t.id)), keep = [];
  const rows = [...nSnips().filter(s => s.tags.some(x => ids.has(x))).flatMap(s => { const left = s.tags.filter(x => !ids.has(x)); if (!left.length) { s.tags.filter(x => ids.has(x)).forEach(x => keep.push(x)); return []; } return [{...s, tags: left}]; }),
    ...nTags().filter(t => (t.parents || []).some(p => ids.has(p))).map(t => ({...t, parents: t.parents.filter(p => !ids.has(p))}))];
  if (rows.length && !await nUpsert(rows)) return;
  const gone = [...ids].filter(x => !keep.includes(x));   // (words tagged only "meta" keep it, so they stay a passage)
  if (gone.length) { const {error} = await sb.from('items').delete().in('id', gone); if (!error) all = all.filter(x => !gone.includes(x.id)); }
  if (page === 'inp') { nSide(); nTagHead(); nDecor(); }
}
