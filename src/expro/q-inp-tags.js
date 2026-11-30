/* ===== INP, step 2: TAGGING.
   - A TAG is a page you can write in, like a document (same editor, same history). Its title is its name.
   - Select words (Shift + Option + arrows) and press TAB: the tag box opens. Type a tag and Enter (a new name makes the tag);
     Tab or Enter again adds another; Escape closes. The tagged words are a SNIPPET.
   - A snippet stays on its words as you write around it or rewrite inside it, and keeps every version of its wording,
     so a tag page can show how each idea changed. Snippets can overlap.
   - Select part of a page's TITLE and press Tab: the whole page is tagged. On a tag's own page that puts the tag inside
     the other one ("Moiz and Nyla" inside "my movies"), and everything in it counts for the bigger tag too.
   Saved: a tag {kind "note", tag: true, title, parents: [tag ids]}; a snippet {kind "snip", note (its page), tags: [ids],
   text (its wording now), versions: [{t, text}], gone (its words were deleted)}; a page's own tags: note.tags. --- */

// the snippet mark in the editor: a span carrying its snippet ids ("a b" where two overlap)
{
  const Inline = Quill.import('blots/inline');
  class NSnip extends Inline {
    static create(v) { const n = super.create(); n.dataset.s = v; return n; }
    static formats(n) { return n.dataset.s; }
    format(name, v) { if (name === 'snip' && v) this.domNode.dataset.s = v; else super.format(name, v); }
  }
  NSnip.blotName = 'snip'; NSnip.tagName = 'SPAN'; NSnip.className = 'nsnip';
  Quill.register(NSnip, true);
}

const nTags = () => all.filter(x => x.kind === 'note' && x.tag);
const nTagName = t => (t && t.title) || 'Untitled tag';
const nSnips = () => all.filter(x => x.kind === 'snip');
const nTagColor = t => auto('ntag' + key(nTagName(t)));
const nKids = id => nTags().filter(t => (t.parents || []).includes(id));
function nUnderTag(id) { const out = new Set([id]); let grew = true; while (grew) { grew = false; nTags().forEach(t => { if (!out.has(t.id) && (t.parents || []).some(p => out.has(p))) { out.add(t.id); grew = true; } }); } return out; }   // a tag and every tag inside it
async function nMakeTag(name) {
  const t = {id: qId('ng'), kind: 'note', tag: true, is_public: false, title: name.trim() || undefined, created: new Date().toISOString(), updated: new Date().toISOString(), words: 0, mins: 0};
  return await nUpsert([t]) ? t : null;
}
const nTagChip = (t, extra = '') => { const c = nTagColor(t); return `<button class="chip ntchip" style="background:${c};color:${ink(c)}" data-act="nopen" data-v="${t.id}">${esc(nTagName(t))}${extra}</button>`; };

/* --- the sidebar: tags as a tree (a tag inside another sits under it), with how many snippets each holds --- */
function nTagTreeHtml(q) {
  const ts = nTags(); if (!ts.length) return '<p class="nnone">No tags yet. Select words and press Tab.</p>';
  const count = id => { const u = nUnderTag(id); return nSnips().filter(s => !s.gone && s.tags.some(x => u.has(x))).length; };
  const row = (t, d, seen) => { if (seen.has(t.id)) return ''; const s2 = new Set([...seen, t.id]);
    return `<button class="nrow ntrow${t.id === nId ? ' on' : ''}" style="padding-left:${10 + d * 14}px" data-act="nopen" data-v="${t.id}"><i style="background:${nTagColor(t)}"></i><span>${esc(nTagName(t))}</span><small>${count(t.id) || ''}</small></button>${nKids(t.id).map(k => row(k, d + 1, s2)).join('')}`; };
  const list = q ? ts.filter(t => key(nTagName(t)).includes(q)).map(t => row(t, 0, new Set())).join('') : ts.filter(t => !(t.parents || []).some(p => ts.some(x => x.id === p))).sort((a, b) => nTagName(a).localeCompare(nTagName(b))).map(t => row(t, 0, new Set())).join('');
  return list || '<p class="nnone">No tags by that name.</p>';
}

/* --- TAB: open the tag box on the selected words (or the selected part of the title) --- */
let nTB = null;
function nTabKey(ev) {
  if (ev.key !== 'Tab' || ev.shiftKey || nHist) return;
  if (ev.target.id === 'nTitle') {
    const i = ev.target; if (i.selectionStart === i.selectionEnd) return;
    ev.preventDefault(); ev.stopPropagation(); nTBOpen({target: 'title'}, i.getBoundingClientRect());
    return;
  }
  const r = nQ.getSelection(); if (!r || !r.length) return;   // nothing selected: Tab works as usual
  ev.preventDefault(); ev.stopImmediatePropagation();
  const b = nQ.getBounds(r.index, r.length), box = nQ.root.getBoundingClientRect();
  nTBOpen({target: 'text', index: r.index, length: r.length}, {left: box.left + b.left, bottom: box.top + b.bottom, top: box.top + b.top});
}
function nTBOpen(o, at) {
  nTB = {...o, snip: null, added: [], q: '', hi: -1};
  const el = $('nTagBox'); el.hidden = false;
  el.style.left = Math.max(8, Math.min(innerWidth - 330, at.left)) + 'px'; el.style.top = (at.bottom + 6) + 'px';
  nTBDraw(); setTimeout(() => { const i = $('nTBIn'); if (i) i.focus(); });
}
function nTBClose(back = true) {
  const el = $('nTagBox'); el.hidden = true; el.innerHTML = '';
  const o = nTB; nTB = null;
  if (back && o) { if (o.target === 'text') { nQ.focus(); nQ.setSelection(o.index + o.length, 0, 'silent'); } else $('nTitle').focus(); }
}
function nTBList() {
  const q = key(nTB.q.trim()), used = new Map(); nSnips().forEach(s => s.tags.forEach(t => used.set(t, (used.get(t) || 0) + 1)));
  let l = nTags().filter(t => !nTB.added.includes(t.id) && t.id !== (nTB.target === 'title' ? nId : ''));
  l = q ? l.filter(t => key(nTagName(t)).includes(q)).sort((a, b) => (key(nTagName(b)).startsWith(q) - key(nTagName(a)).startsWith(q)) || ((used.get(b.id) || 0) - (used.get(a.id) || 0))) : l.sort((a, b) => (used.get(b.id) || 0) - (used.get(a.id) || 0) || (b.updated || '').localeCompare(a.updated || ''));
  l = l.slice(0, 8);
  const fresh = q && !nTags().some(t => key(nTagName(t)) === q);
  return [...l.map(t => ({id: t.id, html: `<i class="qsw" style="background:${nTagColor(t)}"></i>${esc(nTagName(t))}`})), ...(fresh ? [{fresh: nTB.q.trim(), html: `+ New tag "${esc(nTB.q.trim())}"`}] : [])];
}
function nTBDraw() {
  const el = $('nTagBox'); if (!nTB) return;
  const items = nTBList(), hi = nTB.hi < 0 || !items.length ? -1 : nTB.hi % items.length;
  const what = nTB.target === 'title' ? (all.find(x => x.id === nId) || {}).tag ? 'Put this tag inside' : 'Tag this whole page' : 'Tag these words';
  el.innerHTML = `<small class="ntbh">${what}${nTB.added.length ? ': ' + nTB.added.map(id => esc(nTagName(all.find(x => x.id === id)))).join(', ') : ''}</small>
    <input id="nTBIn" value="${esc(nTB.q)}" placeholder="Tag name, then Enter" autocomplete="off" spellcheck="false">
    <div class="ntbl">${items.map((it, i) => `<button class="${i === hi ? 'hi' : ''}" data-ntb="${it.id || ''}" data-new="${esc(it.fresh || '')}">${it.html}</button>`).join('') || '<small class="mute">Type a name for a new tag.</small>'}</div>
    <small class="ntbk">Enter adds · Tab adds and stays · Esc closes</small>`;
  const i = $('nTBIn'); i.focus(); i.setSelectionRange(i.value.length, i.value.length);
}
async function nTBPick(id, fresh) {
  let t = id ? all.find(x => x.id === id) : null;
  if (!t && fresh) { t = all.find(x => x.kind === 'note' && x.tag && key(nTagName(x)) === key(fresh)) || await nMakeTag(fresh); }
  if (!t || !nTB) return;
  if (nTB.target === 'title') {
    const p = all.find(x => x.id === nId);
    if (p.tag) { if (t.id === p.id || nUnderTag(p.id).has(t.id)) return flash("A tag can't go inside itself or one of its own tags");
      await nUpsert([{...p, parents: [...new Set([...(p.parents || []), t.id])]}]); flash(`${nTagName(p)} is now inside ${nTagName(t)}`); }
    else { await nUpsert([{...p, tags: [...new Set([...(p.tags || []), t.id])]}]); flash(`Tagged this page ${nTagName(t)}`); }
  } else {
    if (!nTB.snip) {   // the first tag makes the snippet and marks its words (an overlap gets both snippets' ids)
      const s = {id: qId('sn'), kind: 'snip', is_public: false, note: nId, tags: [t.id], created: new Date().toISOString(), text: nQ.getText(nTB.index, nTB.length), versions: [{t: Date.now(), text: nQ.getText(nTB.index, nTB.length)}]};
      let pos = nTB.index;
      for (const op of nQ.getContents(nTB.index, nTB.length).ops) {
        const len = typeof op.insert === 'string' ? op.insert.length : 1, had = op.attributes && op.attributes.snip;
        nQ.formatText(pos, len, 'snip', had ? had + ' ' + s.id : s.id, 'user'); pos += len;
      }
      nTB.snip = s.id; await nUpsert([s]);
    } else { const s = all.find(x => x.id === nTB.snip); await nUpsert([{...s, tags: [...new Set([...s.tags, t.id])]}]); }
  }
  nTB.added.push(t.id); nTB.q = ''; nTB.hi = -1;
  nSide(); nInfo(); nTagView(); nTBDraw();
}
document.addEventListener('keydown', ev => {
  if (!nTB || ev.target.id !== 'nTBIn') return;
  const items = nTBList();
  if (ev.key === 'Escape') { ev.preventDefault(); return nTBClose(); }
  if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); nTB.hi = Math.max(-1, nTB.hi + (ev.key === 'ArrowDown' ? 1 : -1)); return nTBDraw(); }
  if (ev.key === 'Enter' || ev.key === 'Tab') {
    ev.preventDefault(); const v = nTB.q.trim(), stay = ev.key === 'Tab';
    if (!v && nTB.hi < 0) return stay ? null : nTBClose();   // nothing typed: Enter is done
    const it = nTB.hi >= 0 ? items[nTB.hi % items.length] : (nTags().find(t => key(nTagName(t)) === key(v)) ? {id: nTags().find(t => key(nTagName(t)) === key(v)).id} : {fresh: v});
    nTBPick(it.id, it.fresh).then(() => { if (!stay && nTB) nTBClose(); });
  }
});
document.addEventListener('input', ev => { if (nTB && ev.target.id === 'nTBIn') { nTB.q = ev.target.value; nTB.hi = -1; const p = ev.target.selectionStart; nTBDraw(); const i = $('nTBIn'); i.setSelectionRange(p, p); } });
document.addEventListener('mousedown', ev => {
  if (!nTB) return;
  const b = ev.target.closest('[data-ntb]');
  if (b) { ev.preventDefault(); nTBPick(b.dataset.ntb || null, b.dataset.new || null); return; }
  if (!ev.target.closest('#nTagBox')) nTBClose(false);
});

/* --- typing over tagged words: what you type takes over their tag (so rewriting a tagged phrase is a new version of it,
       not the end of it) --- */
function nKeepSnips(d, old) {
  let oldPos = 0, newPos = 0; const ins = [], del = [];
  for (const op of d.ops) {
    if (op.retain != null) { oldPos += op.retain; newPos += op.retain; }
    else if (op.insert != null) { const len = typeof op.insert === 'string' ? op.insert.length : 1; if (!(op.attributes && op.attributes.snip)) ins.push({at: newPos, len}); newPos += len; }
    else if (op.delete != null) { const gone = old.slice(oldPos, oldPos + op.delete).ops.find(o => o.attributes && o.attributes.snip); if (gone) del.push({at: newPos, snip: gone.attributes.snip}); oldPos += op.delete; }
  }
  ins.forEach(i => { const m = del.find(x => x.at === i.at || x.at === i.at + i.len); if (m) setTimeout(() => nQ.formatText(i.at, i.len, 'snip', m.snip, 'user')); });
}

/* --- keeping snippets in step with the writing: their wording now, and a new version whenever it changed --- */
function nSnipSync() {
  if (!nId || !nQ) return [];
  const found = new Map();
  nQ.getContents().ops.forEach(op => { const s = op.attributes && op.attributes.snip; if (!s || typeof op.insert !== 'string') return; s.split(' ').forEach(id => found.set(id, (found.get(id) || '') + op.insert)); });
  return nSnips().filter(s => s.note === nId).map(s => {
    const text = found.get(s.id) || '', gone = !found.has(s.id);
    if (text === s.text && !!s.gone === gone) return null;
    return {...s, text: gone ? s.text : text, gone: gone || undefined, versions: gone ? s.versions : [...(s.versions || []), {t: Date.now(), text}]};
  }).filter(Boolean);
}

/* --- the side panel: the tags on the passage your cursor is in, and on this page --- */
function nHere(i) {
  const box = $('nHere'); if (!box) return;
  const f = nQ.getFormat(i, 0).snip || (i > 0 && nQ.getFormat(i - 1, 1).snip);
  const ids = f ? f.split(' ') : [];
  box.innerHTML = ids.length ? `<p class="qsmall mute">This passage is tagged</p><p class="qchips">${ids.map(id => { const s = all.find(x => x.id === id); return s ? s.tags.map(tid => { const t = all.find(x => x.id === tid); return t ? `<span class="nchipw">${nTagChip(t)}<button class="x" data-act="nuntag" data-v="${s.id}" data-k="${tid}" aria-label="Take this tag off">x</button></span>` : ''; }).join('') : ''; }).join('')}</p>` : '';
}
function nDocTagsHtml(n) {
  const ts = n.tag ? (n.parents || []) : (n.tags || []);
  if (!ts.length) return `<p class="mute qsmall">${n.tag ? 'Select part of its name and press Tab to put it inside another tag.' : 'Select part of the title and press Tab to tag the whole page.'}</p>`;
  return `<p class="qsmall mute">${n.tag ? 'Inside' : 'This page is tagged'}</p><p class="qchips">${ts.map(id => { const t = all.find(x => x.id === id); return t ? `<span class="nchipw">${nTagChip(t)}<button class="x" data-act="nunpage" data-v="${id}" aria-label="Take it off">x</button></span>` : ''; }).join('')}</p>`;
}

/* --- a tag's page, under its own writing: what's in it --- */
let nOpenVer = new Set(), nWithInside = true;
function nTagView() {
  const box = $('nTagView'); if (!box) return;
  const t = all.find(x => x.id === nId);
  if (!t || !t.tag) { box.innerHTML = ''; return; }
  const kids = nKids(t.id), under = nWithInside ? nUnderTag(t.id) : new Set([t.id]);
  const snips = nSnips().filter(s => s.tags.some(x => under.has(x))).sort((a, b) => (b.created || '').localeCompare(a.created || ''));
  const pages = all.filter(x => x.kind === 'note' && (x.tags || []).some(id => under.has(id)));
  const ctx = s => { const d = all.find(x => x.id === s.note); if (!d || !d.text || s.gone) return esc(s.text); const i = d.text.indexOf(s.text); if (i < 0) return esc(s.text);
    return `<span class="nctx">${i > 60 ? '...' : ''}${esc(d.text.slice(Math.max(0, i - 60), i))}</span><mark>${esc(s.text)}</mark><span class="nctx">${esc(d.text.slice(i + s.text.length, i + s.text.length + 60))}${i + s.text.length + 60 < d.text.length ? '...' : ''}</span>`; };
  const vers = s => (s.versions || []).filter((v, i, l) => i === 0 || v.text !== l[i - 1].text);
  box.innerHTML = `<div class="ntv">
    ${kids.length ? `<h4 class="qh">TAGS INSIDE IT</h4><p class="qchips">${kids.map(k => nTagChip(k)).join('')}</p>` : ''}
    <div class="ntvh"><h4 class="qh">SNIPPETS (${snips.length})</h4>${kids.length ? `<label class="chk"><input type="checkbox" data-act="nwithin"${nWithInside ? ' checked' : ''}> with the tags inside it</label>` : ''}</div>
    ${snips.map(s => { const d = all.find(x => x.id === s.note), v = vers(s), open = nOpenVer.has(s.id), via = s.tags.filter(x => under.has(x) && x !== t.id).map(x => all.find(y => y.id === x)).filter(Boolean);
      return `<div class="nsn${s.gone ? ' gone' : ''}"><p>${ctx(s)}</p>
        <small>${d ? `<button class="link" data-act="nopen" data-v="${d.id}">${esc(d.title || (d.tag ? 'Untitled tag' : 'Untitled'))}</button>` : ''} · ${nWhen(s.created)}${via.length ? ' · via ' + via.map(x => esc(nTagName(x))).join(', ') : ''}${s.gone ? ' · its words were deleted' : ''}
          ${v.length > 1 ? ` · <button class="link" data-act="nver" data-v="${s.id}">${open ? 'hide' : `changed ${v.length - 1} time${v.length > 2 ? 's' : ''}`}</button>` : ''}</small>
        ${open ? `<ol class="nvers">${v.map((x, i) => `<li class="${i < v.length - 1 ? 'old' : ''}"><small>${nWhen(x.t)}</small> ${esc(x.text)}</li>`).join('')}</ol>` : ''}</div>`; }).join('') || '<p class="mute qsmall">Nothing tagged with it yet. Select words anywhere and press Tab.</p>'}
    ${pages.length ? `<h4 class="qh">PAGES TAGGED WITH IT</h4>${pages.map(p => `<button class="nrow" data-act="nopen" data-v="${p.id}"><b>${esc(p.title || 'Untitled')}</b></button>`).join('')}` : ''}</div>`;
}
// a tag that's deleted comes off everything
function nTagGone(id) {
  return [...nSnips().filter(s => s.tags.includes(id)).map(s => ({...s, tags: s.tags.filter(x => x !== id)})),
    ...all.filter(x => x.kind === 'note' && ((x.parents || []).includes(id) || (x.tags || []).includes(id))).map(x => ({...x, parents: x.parents && x.parents.filter(p => p !== id), tags: x.tags && x.tags.filter(p => p !== id)}))];
}

/* --- clicks --- */
document.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-act]'); if (!b || page !== 'inp') return;
  const a = b.dataset.act, v = b.dataset.v, k = b.dataset.k;
  if (a === 'nver') { nOpenVer.has(v) ? nOpenVer.delete(v) : nOpenVer.add(v); nTagView(); }
  else if (a === 'nwithin') { nWithInside = b.checked; nTagView(); }
  else if (a === 'nunpage') { const p = all.find(x => x.id === nId); await nUpsert([p.tag ? {...p, parents: (p.parents || []).filter(x => x !== v)} : {...p, tags: (p.tags || []).filter(x => x !== v)}]); nSide(); nInfo(); nTagView(); }
  else if (a === 'nuntag') {
    const s = all.find(x => x.id === v); if (!s) return;
    const left = s.tags.filter(x => x !== k);
    if (left.length) await nUpsert([{...s, tags: left}]);
    else {   // its last tag: the words aren't a snippet any more
      let pos = 0;
      for (const op of nQ.getContents().ops) { const len = typeof op.insert === 'string' ? op.insert.length : 1, had = op.attributes && op.attributes.snip;
        if (had && had.split(' ').includes(v)) { const rest = had.split(' ').filter(x => x !== v).join(' '); nQ.formatText(pos, len, 'snip', rest || false, 'user'); } pos += len; }
      await qDel([v], 'Took the tag off');
    }
    const r = nQ.getSelection(); nHere(r ? r.index : 0); nSide(); nTagView();
  }
});
