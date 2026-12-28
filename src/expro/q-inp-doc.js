/* ===== INP: THE DOCHUB AS IDEAS, THE TREE, PAGES IN TABS, TWO PAGES SIDE BY SIDE (V0.1.0).
   - THE DOCHUB is a list of ideas: every line is a tag (Level 2 and up), in the order they came, with what's inside a tag
     drawn as branches under it. Type a line, Enter: it's a Level 2, and you're on the next line.
     Tab (after typing one, or on the empty line for the last one) goes INSIDE it: a box opens under it, and what you write
     there is its Level 1. Escape or Shift+Tab comes back out. Clicking an idea opens it as a page.
     Typing the name of a tag that exists offers it: Enter or Tab goes into that one.
   - WHAT YOU TYPE IS ONE LEVEL BELOW WHERE YOU ARE. In a Level 2 it's writing (Level 1). In a Level 3 every new line is a
     Level 2 inside it, in a Level 4 a Level 3, and so on. In the Dochub, going inside a Level 3 or more moves the new line
     into the tree, under it (nNewIn); on its page, any blank line is the new line (nNewAt: it lies over the blank line).
     Writing that's already in such a tag stays writing, and can still be edited.
   - UNLESS YOU PICK ANOTHER LEVEL for the line (nLnAt): "Level 1 2 3" on the new line itself, or Option+1, 2, 3. 1 is plain
     words, wherever you are; the most is one below the tag you're in (in a Level 2: a Level 2 inside it, which makes it a
     Level 3). It holds for that tag's new lines until you pick again.
   - Its Level 1 is only drawn when you go inside something. All the words still live in one place (the "nhub" row, with its
     history, as before); by day, they're in the Calendar, whose days open in the TIMELINE (/inp/timeline).
   - THE TREE (the sidebar): lines run from a tag down to the tags that feed it; tags on their own are listed apart.
   - PAGES: every page you open gets a tab at the top. On this device only (localStorage "nTabs").
   - SIDE BY SIDE: a second INP beside the first (an iframe of the same site, "?pane"). The two hand each other what they
     save, through the guard (q-inp-guard.js), so either can be written in. While the Dochub or a view is on one side,
     clicking a tag there (or a day in the Calendar) opens it on the other side.
   - VIEWS: the LifeLedger, Calendar, Map and Words are pages too, with addresses (/inp/map) and tabs (N_VIEW).
   - The sidebar folds away (Command+\; kept on this device).
   - YET UNTAGGED: whole lines with no tag go into one Level 2 of that name (only marks are added: not a letter changes, and
     a copy of the Dochub from before is put aside first, in the "inpsafe" row).
   Words made on this page: a tag {title (the idea), created, idea: true}; Yet Untagged {untagged: true}; least: the level it was made
   at (3 and up), so an empty Level 3 is one before anything is in it. --- */
const N_DOC = 'ndoc';
let nPg = null, nInId = null;   // the page that's open (N_DOC, N_HUB for the Timeline, or a tag); the tag whose inside is open in the Dochub
const N_VIEW = {ledger: {name: 'LifeLedger', draw: () => { $('nArch').innerHTML = nLedgerHtml(); }}, calendar: {name: 'Calendar', draw: () => nCalDraw()}, map: {name: 'Map', draw: () => nMapDraw()}, words: {name: 'Words', draw: () => nWordsDraw()}};
const nDocOn = () => nPg === N_DOC, nNavOn = () => nPg === N_DOC || !!N_VIEW[nPg];   // (nNavOn: a page to get around from, not one you write a tag in)
function nPgNow() { return nPg; }
const nPath = id => id === N_DOC ? '/inp' : id === N_HUB ? '/inp/timeline' : '/inp/' + id;
const nPgName = id => N_VIEW[id] ? N_VIEW[id].name : id === N_DOC ? 'Dochub' : id === N_HUB ? 'Timeline' : nTagName(all.find(x => x.id === id));
const nPhone = () => innerWidth <= 700 && !PANE;   // (the page beside is narrow, but it's not a phone)
const nWPage = () => nNavOn() || nSp ? N_HUB : nId;   // (for the writing log: hopping between ideas, or between two pages side by side, is one session)

/* --- the tree: every tag once under each tag it's in: [{t, key, d, guides, kids, open, lone}] --- */
const nShut = new Set((() => { try { return JSON.parse(localStorage.getItem('nShut') || '[]'); } catch (e) { return []; } })());   // branches folded away (this device)
function nTreeIdx() {
  const ts = nTags(), by = new Map(ts.map(t => [t.id, t])), kids = new Map(ts.map(t => [t.id, []])), lv = new Map(), own = new Map(), last = new Map();
  ts.forEach(t => (t.parents || []).forEach(p => { if (p !== t.id && kids.has(p)) kids.get(p).push(t); }));
  nSnips().forEach(s => { if (s.gone) return; s.tags.forEach(id => { own.set(id, [...(own.get(id) || []), s.id]); if ((s.created || '') > (last.get(id) || '')) last.set(id, s.created); }); });
  const level = (id, seen = new Set()) => { if (lv.has(id)) return lv.get(id); const t = by.get(id); if (t.level) return t.level; if (seen.has(id)) return 2; seen.add(id); const ks = kids.get(id), l = Math.max(t.least || 2, ks.length ? 1 + Math.max(...ks.map(k => level(k.id, seen))) : 2); lv.set(id, l); return l; };
  const under = (id, seen = new Set()) => { if (!seen.has(id)) { seen.add(id); kids.get(id).forEach(k => under(k.id, seen)); } return seen; };
  const count = id => { const s = new Set(); under(id).forEach(x => (own.get(x) || []).forEach(y => s.add(y))); return s.size; };
  const up = id => (by.get(id).parents || []).filter(p => by.has(p) && p !== id);
  return {ts, by, kids, level, under, count, up, last: id => { const t = by.get(id); return [last.get(id) || '', t.updated || '', t.created || ''].sort().pop(); }};
}
const nBorn = (a, b) => String(a.created || '').localeCompare(String(b.created || '')) || a.id.localeCompare(b.id);
function nTreeRows(X, tops, sort, shut) {
  const out = [], met = new Set();
  const walk = (t, d, guides, path) => {
    const kids = path.includes(t.id) ? [] : [...X.kids.get(t.id)].sort(sort), open = !shut || !shut.has(t.id); met.add(t.id);
    out.push({t, key: [...path, t.id].join('/'), d, guides, kids: kids.length, open, lone: !d && !kids.length});
    if (open) kids.forEach((k, i) => { const end = i === kids.length - 1;
      walk(k, d + 1, [...guides.map(g => ({c: g.c, k: g.k === 'l' || g.k === 'e' ? 'e' : 'v', of: g.of})), {c: nTagColor(t), k: end ? 'l' : 't', of: t.id}], [...path, t.id]); });
    else X.under(t.id).forEach(id => met.add(id));
  };
  tops.forEach(t => walk(t, 0, [], []));
  X.ts.forEach(t => { if (!met.has(t.id) && !shut) walk(t, 0, [], []); });   // (never leave one out, even if tags were put in a circle)
  return out;
}
const nGuides = r => r.guides.map(g => `<b class="ngd ${g.k}" style="--gc:${g.c}" data-of="${g.of}"></b>`).join('');
const nDotHtml = (r, fold) => `<span class="ndt${r.kids ? ' has' : ''}${r.open ? '' : ' shut'}"${r.kids && fold ? ` data-act="nfold" data-v="${r.t.id}" title="${r.open ? 'Fold' : 'Unfold'}"` : ''}><i style="--tc:${nTagColor(r.t)}"></i></span>`;
function nTreeSide(X) {   // the sidebar's tree: what's joined together first (the biggest first), then the ones on their own
  const tops = X.ts.filter(t => !X.up(t.id).length), big = (a, b) => X.level(b.id) - X.level(a.id) || X.last(b.id).localeCompare(X.last(a.id));
  const joined = tops.filter(t => X.kids.get(t.id).length).sort(big), lone = tops.filter(t => !X.kids.get(t.id).length).sort((a, b) => X.last(b.id).localeCompare(X.last(a.id)));
  const row = r => { const g = nGath, on = g ? g.ids.has(r.t.id) : nOnNow(r.t.id), n = X.count(r.t.id);
    return `<button class="nrow ntrow ntr${r.lone ? ' lone' : ''}${g ? ' ngp' : ''}${on ? ' on' : ''}" draggable="${!g}" data-act="${g ? 'ngpick' : 'nopen'}" data-v="${r.t.id}"${g ? '' : ' data-drop="tag"'}>${nGuides(r)}${g ? '<b class="ngbox"></b>' : nDotHtml(r, true)}<span class="ntn">${esc(nTagName(r.t))}</span><small>${r.lone ? '' : 'L' + X.level(r.t.id)}${n ? ` ${n}` : ''}</small></button>`; };
  const met = new Set(joined.flatMap(t => [...X.under(t.id)])), lost = X.ts.filter(t => X.up(t.id).length && !met.has(t.id));   // (put in a circle by hand: shown all the same)
  return (joined.length ? nTreeRows(X, joined, big, nShut).map(row).join('') : '') + (lone.length || lost.length ? `<div class="nlvl nlone">On their own</div>${[...lost, ...lone].map(t => row({t, d: 0, guides: [], kids: 0, open: true, lone: true})).join('')}` : '');
}
// pointing at a tag (in the tree or the Dochub): everything it feeds and everything that feeds it stays lit
document.addEventListener('mouseover', ev => {
  if (page !== 'inp' || !ev.target.closest) return;
  const r = ev.target.closest('.ntr, .norh'), box = $('pgInp'); if (!box) return;
  const id = r && r.dataset.v; if (nLitId === id) return; nLitId = id;
  if (!id || nDrag) { box.classList.remove('ntrace'); return; }
  const X = nTreeIdx(); if (!X.by.has(id)) return;
  const lit = new Set(X.under(id)), go = [id]; while (go.length) X.up(go.pop()).forEach(p => { if (!lit.has(p)) { lit.add(p); go.push(p); } });
  box.classList.toggle('ntrace', lit.size > 1); if (lit.size < 2) return;
  box.querySelectorAll('.ntr, .norh').forEach(x => { x.classList.toggle('lit', lit.has(x.dataset.v)); });
});
let nLitId = null;

/* --- the Dochub's page --- */
const nMade = new Set();   // ideas from this visit (on a phone, only these are shown)
let nNewHi = -1, nDocT = 0;
function nDocFrame() {   // (made once, in renderInp)
  return `<div id="nOut" hidden><div id="nRows"></div>
    <div id="nNewW"><div class="nnew"><span id="nNewG"></span><span class="ndt"><i></i></span><textarea id="nNew" rows="1" placeholder="A new idea" autocomplete="off" enterkeyhint="done" aria-label="A new idea"></textarea><span class="nlnl" id="nNewL"></span><span class="nnt"><button data-act="nnewt" title="A new table" aria-label="A new table">${N_ICON.table}<b>Table</b></button><button data-act="nnewd" title="A new drawing" aria-label="A new drawing">${N_ICON.draw}<b>Drawing</b></button></span></div>
    <div id="nNewS" hidden></div><p class="nnk" id="nNewK"></p></div></div>`;
}
function nDocRows() {
  const X = nTreeIdx(), tops = X.ts.filter(t => !X.up(t.id).length && !t.graveyard).sort(nBorn);
  if (nNewIn && nLnLv(nNewIn) < 2) nNewIn = null;
  if (nNewIn) { const f = {id: 'new', level: 2, created: '9'}; X.by.set('new', f); X.kids.set('new', []); X.kids.get(nNewIn).push(f); }   // (the new line, as the last thing in the tag it's in)
  let rows = nTreeRows(X, tops, nBorn, nShut); const seen = new Set(rows.map(r => r.t.id));
  X.ts.forEach(t => { if (!seen.has(t.id) && !t.graveyard && !X.up(t.id).some(p => X.under(p).has(p) && seen.has(p))) { const near = X.up(t.id).some(p => seen.has(p)); if (!near && ![...X.ts].some(q => nShut.has(q.id) && X.under(q.id).has(t.id))) rows.push({t, key: t.id, d: 0, guides: [], kids: 0, open: true, lone: true}); } });
  if (nPhone()) { const few = X.ts.filter(t => nMade.has(t.id) || t.id === nInId || t.id === nNewIn).sort(nBorn); rows = nTreeRows(X, few.filter(t => !few.some(f => f !== t && X.under(f.id).has(t.id))), nBorn, nShut); }
  let one = false; rows = rows.filter(r => r.t.id !== 'new' || (!one && (one = true))); if (!one) nNewIn = null;   // (a tag in two places: the line is in the first)
  return {X, rows};
}
function nDocDraw() {   // rows are kept and only what changed is redrawn, so the line you're writing in is never touched
  const box = $('nRows'); if (!box || !nDocOn()) return;
  const {X, rows} = nDocRows(), have = new Map([...box.children].map(el => [el.dataset.k, el]));
  const W = $('nNewW'); if (!rows.some(r => r.t.id === 'new') && W.parentElement !== $('nOut')) { box.after(W); delete W.dataset.k; have.delete('new'); }
  let at = box.firstElementChild;
  const want = new Set(rows.map(r => r.key));
  have.forEach((el, k) => { if (!want.has(k) && el !== W) { if (el.contains($('nEdWrap'))) nInPark(); if (at === el) at = el.nextElementSibling; el.remove(); } });
  rows.forEach(r => {
    if (r.t.id === 'new') { W.dataset.k = 'new'; if (W === at) at = at.nextElementSibling; else { const on = document.activeElement === $('nNew'); box.insertBefore(W, at); if (on) $('nNew').focus({preventScroll: true}); } return; }
    const n = X.count(r.t.id), lv = X.level(r.t.id), inside = r.t.id === nInId || r.t.id === nNewIn;
    const html = `${nGuides(r)}${nDotHtml(r, true)}<button class="norn" data-act="nopen" data-v="${r.t.id}">${esc(nTagName(r.t))}</button>
      <span class="norm">${r.t.what && N_ICON[r.t.what] ? `<i class="nwhat" title="${r.t.what === 'table' ? 'Table' : 'Drawing'}">${N_ICON[r.t.what]}</i>` : ''}${lv > 2 ? `<small>Level ${lv}</small>` : ''}${n ? `<small>${n}</small>` : ''}<button class="norw" data-act="nin" data-v="${r.t.id}" title="Write inside it" aria-label="Write inside ${esc(nTagName(r.t))}">${inside ? 'Done' : 'Write inside'}</button></span>`;
    let el = have.get(r.key);
    if (!el) { el = document.createElement('div'); el.className = 'nor'; el.dataset.k = r.key; el.innerHTML = '<div class="norh ntrow" data-drop="tag" draggable="true"></div><div class="nori" hidden></div>'; }
    const h = el.firstElementChild; if (h.nHtml !== html) { h.innerHTML = html; h.nHtml = html; }
    h.dataset.v = r.t.id; el.dataset.v = r.t.id; el.style.setProperty('--tc', nTagColor(r.t)); el.style.setProperty('--d', r.d);
    el.classList.toggle('big', lv > 2); el.classList.toggle('huge', lv > 3); el.classList.toggle('lone', !!r.lone); el.classList.toggle('in', r.t.id === nInId);
    if (el === at) at = at.nextElementSibling; else box.insertBefore(el, at);
  });
  $('nOut').classList.toggle('inon', !!nInId);
  const nr = rows.find(r => r.t.id === 'new'), g = nr ? nGuides(nr) : '', G = $('nNewG'); if (G.nHtml !== g) { G.innerHTML = g; G.nHtml = g; }
  W.classList.remove('over'); W.style.cssText = `--d:${nr ? nr.d : 0}`; nNewWords();
  const k = $('nNewK'), some = nMade.size || rows.length; k.textContent = nNewIn && nPhone() ? 'Enter saves it' : nNewIn ? 'Enter: next one · Tab: go inside it · Esc: back out' : nPhone() ? 'Enter saves it. "Trees" has everything else.' : some ? 'Enter: next idea · Tab: write inside it' : 'Each line is an idea. Enter saves it and starts the next one; Tab writes inside it.';
  W.hidden = k.hidden = !!offline; if (nInId) nInHead();
}
const nDocSoon = () => { if (!nDocOn()) return; clearTimeout(nDocT); nDocT = setTimeout(nDocDraw, 40); };
function nNewFit() { const i = $('nNew'); if (i) { i.style.height = 'auto'; i.style.height = i.scrollHeight + 'px'; $('nNewW').classList.toggle('tall', i.scrollHeight > 44); } }
const nIdeaT0 = {t: 0};

/* ideas are kept on this device from the moment you press Enter until the site has them */
const nIdeaQ = new Map();
const nIdeaKeep = () => { try { nIdeaQ.size ? localStorage.setItem('nIdeas', JSON.stringify([...nIdeaQ.values()])) : localStorage.removeItem('nIdeas'); } catch (e) {} };
function nIdeaBack() {   // (a page that closed before its last ideas were saved)
  let l = []; try { l = JSON.parse(localStorage.getItem('nIdeas') || '[]'); } catch (e) {}
  l.filter(t => t && t.id && t.tag && !all.some(x => x.id === t.id) && Date.now() - Date.parse(t.created) > 8000).forEach(t => { all.push(t); nIdeaQ.set(t.id, t); });
  if (nIdeaQ.size) nSoon(true);
}
const nBornAs = into => { const up = into && all.find(x => x.id === into), pick = up ? nLnLv(into) : 2, l = pick > 1 ? pick : nLevel(up) - 1; return up ? {parents: [into], ...(l > 2 ? {least: l} : {})} : {}; };   // (one level below the tag it's made in, or the level you picked there)
function nIdea(name, into, x) {
  const now = new Date().toISOString(), t = {id: qId('ng'), kind: 'note', tag: true, idea: true, is_public: false, title: name.replace(/\s+/g, ' ').trim(), created: now, updated: now, ...nBornAs(into), ...x};
  all.push(t); nMade.add(t.id); nIdeaQ.set(t.id, t); nIdeaKeep(); nSoon(); nWriteTick(); nSide(); nDocDraw(); return t;
}
// recordings, tables and drawings are named by their day and time until you name them (two in one minute: "... (2)")
const nStamp = t => { const w = new Date(t || Date.now()); return w.toLocaleDateString([], {weekday: 'short', month: 'short', day: 'numeric'}) + ', ' + w.toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'}); };
const nFreeName = v => { let n = v, k = 2; while (nTagByName(n)) n = `${v} (${k++})`; return n; };
// a new table or drawing: always a Level 2 (inside the tag the new line is in), titled with what's typed on the line, or the day and time; opened, ready to fill in
function nNewThing(what) {
  if (offline || nHist || nArch || !nQ) return; const c = nNewCtx(), v = $('nNew').value.replace(/\s+/g, ' ').trim(), t = nIdea(nFreeName(v || nStamp()), c, {what, least: undefined});
  nNewClear(); if (c && !nDocOn()) nNewSit(t.id); nGoIn(t.id); if (nId !== t.id) return;
  nQ.setSelection(nQ.getLength() - 1, 0, 'silent'); if (what === 'table') nTblNew(); else nDrawNew();
}
document.addEventListener('mousedown', ev => { if (ev.target.closest && ev.target.closest('.nnt, .nlnl')) ev.preventDefault(); });   // (what's typed on the line, and your place in it, stay)
// the title at the top of an open idea, in the Dochub
function nInName(v) {
  const k = all.findIndex(x => x.id === nInId), t = all[k]; if (!t) return; v = v.replace(/\s+/g, ' ').trim(); if (!v || v === t.title) return;
  const row = {...t, title: v}; if (t.title && !nTitleHad.has(t.id)) { nTitleHad.add(t.id); row.names = [...(t.names || []), {t: Date.now(), title: t.title}]; }
  all[k] = row; if (nIdeaQ.has(t.id)) { nIdeaQ.set(t.id, row); nIdeaKeep(); } nTitles.set(t.id, v); nSoon(); nDocDraw(); nSide();
}
document.addEventListener('input', ev => { if (ev.target.id === 'nInT') nInName(ev.target.value); });
const nInBack = () => { const i = $('nInT'), t = all.find(x => x.id === nInId); if (i && t) i.value = t.title || ''; };
document.addEventListener('focusout', ev => { if (ev.target.id === 'nInT') nInBack(); });   // (left empty: it keeps the title it had)
document.addEventListener('keydown', ev => { if (ev.target.id !== 'nInT' || ev.isComposing) return; if (ev.key === 'Enter' || (ev.key === 'Tab' && !ev.shiftKey)) { ev.preventDefault(); nInBack(); nQ.focus(); } else if (ev.key === 'Escape') { ev.preventDefault(); nInClose(); } });
const nTagByName = v => { const q = key(v.replace(/\s+/g, ' ').trim()); return q ? nTags().find(t => key(nTagName(t)) === q) : null; };
function nNewList() {
  const q = key($('nNew').value.replace(/\s+/g, ' ').trim()); if (q.length < 2) return [];
  const c = nNewCtx(); return nTags().filter(t => !t.graveyard && key(nTagName(t)).includes(q) && !(c && nUnderTag(t.id).has(c))).sort((a, b) => key(nTagName(b)).startsWith(q) - key(nTagName(a)).startsWith(q) || nTagName(a).length - nTagName(b).length).slice(0, 5);
}
function nNewDraw() {
  const c = nNewCtx(), el = $('nNewS'), l = nNewList(), v = $('nNew').value, same = nTagByName(v); if (nNewHi >= l.length) nNewHi = l.length - 1;
  el.hidden = !l.length; el.innerHTML = l.map((t, i) => `<button class="${i === nNewHi || (nNewHi < 0 && same && same.id === t.id) ? 'hi' : ''}" data-act="nin" data-v="${t.id}"><i style="background:${nTagColor(t)}"></i>${esc(nTagName(t))}<small>${same && same.id === t.id ? c && !(t.parents || []).includes(c) ? 'Enter: put it in here' : 'Enter: go into it' : 'already here'}</small></button>`).join('');
}
const nNewClear = () => { $('nNew').value = ''; nNewHi = -1; nNewFit(); nNewDraw(); };
function nNewFocus(scroll = true) { const i = $('nNew'); if (!i || offline) return; i.focus({preventScroll: true}); if (scroll) { const b = $('nNewW').getBoundingClientRect(); if (b.bottom > innerHeight * .8 || b.top < 120) scrollTo(0, scrollY + b.top - innerHeight * .6); } }

/* --- the level of the next line, picked by you: on the new line (or, for plain words, beside the blank line you're on) --- */
const nLnAt = new Map();   // tag: the level picked for its new lines (this visit)
const nLnTag = id => id && all.find(x => x.id === id && x.tag);
function nLnMax(id) { const t = nLnTag(id); return !t ? 1 : t.untagged || t.graveyard ? Math.max(1, nLevel(t) - 1) : Math.max(2, nLevel(t) - 1); }
function nLnLv(id) { const t = nLnTag(id); return !t || id === nInId ? 1 : Math.min(nLnMax(id), nLnAt.get(id) || Math.max(1, nLevel(t) - 1)); }   // (open for writing in the Dochub: plain words)
const nLnDrop = id => { if (id && !nBig(id)) nLnAt.delete(id); };   // (a Level 2 you leave without putting a tag in it holds writing again)
const nLnCtx = () => nDocOn() ? nInId || nNewIn : nView && nView.tag;
const nLvHtml = id => { const m = nLnMax(id), l = nLnLv(id); return m < 2 ? '' : '<small>Level</small>' + Array.from({length: m}, (_, i) => i + 1).map(n => `<button data-act="nlnlv" data-v="${n}" class="${n === l ? 'on' : ''}" aria-pressed="${n === l}" title="${n === 1 ? 'Plain words' : `A new Level ${n}`} (Option+${n})" aria-label="${n === 1 ? 'Level 1, plain words' : `Level ${n}`}">${n}</button>`).join(''); };
function nLvPlace() {   // where new lines are plain words: beside the blank line the cursor is on
  let L = $('nLvP'); const id = nView && nView.tag, r = id && !nHist && !nArch && !offline && nLnLv(id) === 1 && nLnMax(id) > 1 && nQ.hasFocus() ? nQ.getSelection() : null, on = r && !r.length && nBlankAt(r.index);
  if (!on) { if (L) L.hidden = true; return; }
  if (!L) L = $('nEdWrap').appendChild(Object.assign(document.createElement('div'), {id: 'nLvP', className: 'nlnl'}));
  const h = nLvHtml(id), b = nQ.getBounds(r.index); if (L.nHtml !== h) { L.innerHTML = h; L.nHtml = h; }
  L.hidden = false; L.style.top = nQ.container.offsetTop + b.top + b.height / 2 + 'px';
}
async function nLvSet(n) {
  const id = nLnCtx(); if (!id || offline || nHist) return; const was = nLnLv(id), v = $('nNew').value.trim(); n = Math.max(1, Math.min(nLnMax(id), n));
  if (nDocOn()) {
    if (n === was) return was > 1 ? nNewFocus(false) : nQ.focus();
    if (was === 1) { nInClose(false); nLnAt.set(id, n); return nNewInto(id); }   // (from writing in it to the line under it)
    nLnAt.set(id, n); if (n > 1) { nNewWords(); return nNewFocus(false); }
    nNewClear(); nNewIn = null; await nInOpen(id); if (v && nInId === id) { nQ.insertText(nQ.getLength() - 1, v, 'user'); nQ.setSelection(nQ.getLength() - 1, 0, 'user'); } return;
  }
  const r = nQ.getSelection(), i = was > 1 ? nNewIdx() : r ? r.index : nQ.getLength() - 1; nLnAt.set(id, n);
  if (n > 1) { if (was > 1 || !nIdeaSee(i)) { nNewPlace(); nNewFocus(false); } return; }
  if (was > 1) { nNewClear(); nNewAt = null; }   // (what was typed on it becomes plain words, right there)
  nNewPlace(); nQ.focus({preventScroll: true}); nQ.setSelection(i, 0, 'user'); if (was > 1 && v) { nQ.insertText(i, v, 'user'); nQ.setSelection(i + v.length, 0, 'user'); } nLvPlace();
}
document.addEventListener('keydown', ev => {   // Option+1, 2, 3 on a new line
  const m = page === 'inp' && ev.altKey && !ev.metaKey && !ev.ctrlKey && !ev.shiftKey && /^Digit([1-9])$/.exec(ev.code || ''), id = m && nLnCtx(); if (!id || nHist || offline || +m[1] > nLnMax(id) || nLnMax(id) < 2) return;
  const r = ev.target.id !== 'nNew' && nQ && nQ.hasFocus() && nQ.getSelection(); if (ev.target.id !== 'nNew' && !(r && !r.length && nBlankAt(r.index))) return;
  ev.preventDefault(); ev.stopImmediatePropagation(); nLvSet(+m[1]);
}, true);

/* --- the new line inside a Level 3 or more --- */
let nNewIn = null, nNewAt = null, nBackTo = null, nNewDraft = '';   // in the Dochub: the tag it's in (null: none). On a page: {prev: what's before it, k: how many blank lines after that} (null: the end). The page Tab came from. What was typed in the Dochub's line when you left
const nBig = id => { const t = id && all.find(x => x.id === id); return !!t && !!t.tag && nLevel(t) > 2; };
const nIdeas = () => !!nView && !nDocOn() && !nHist && !nArch && !offline && nLnLv(nView.tag) > 1;   // (a page whose new lines are tags)
const nNewCtx = () => nDocOn() ? nNewIn : nIdeas() ? nView.tag : null;
function nNewWords() { const c = nNewCtx(), i = $('nNew'), w = c ? `A new Level ${nLnLv(c)}` : 'A new idea', L = $('nNewL'), h = c ? nLvHtml(c) : ''; if (i.placeholder !== w) { i.placeholder = w; i.setAttribute('aria-label', w); } if (L.nHtml !== h) { L.innerHTML = h; L.nHtml = h; } }
// in the Dochub: the line goes into the tree, under this tag (null: back to the bottom)
function nNewInto(id) {
  if (nInId) nInClose(false); if (nNewIn !== id) nLnDrop(nNewIn); nNewIn = id || null;
  if (id) { nMade.add(id); nShut.forEach(s => { if (nUnderTag(s).has(id)) nShut.delete(s); }); nSide(); }
  nDocDraw(); nNewDraw(); nNewFocus();
}
const nNewOut = () => { const t = all.find(x => x.id === nNewIn); nNewInto(((t && t.parents) || []).find(p => nLnLv(p) > 1)); };
// on a page: is this place a blank line of its own (not part of any writing)?
const nSegEnd = s => s.vs + (s.kid ? 1 : s.len + 1);   // (where the line after it starts)
const nSpotAt = i => nIdeas() ? nBlankAt(i) : null;
function nBlankAt(i) {
  if (!nView || i < 0 || nQ.getText(i, 1) !== '\n' || nSegAt(i)) return null;
  const [line, off] = nQ.getLine(i); if (!line || off || line.length() !== 1 || !line.formats || line.formats().table) return null;
  if (i === nQ.getLength() - 1) return {end: true};
  const p = nView.segs.filter(x => x.vs < i).sort((a, b) => b.vs - a.vs)[0]; return p ? {prev: nSegId(p), k: i - nSegEnd(p)} : {end: true};
}
function nNewIdx() {
  const p = nNewAt && nView.segs.find(x => nSegId(x) === nNewAt.prev), i = p ? nSegEnd(p) + nNewAt.k : -1, s = p && nSpotAt(i);
  if (s && !s.end) return i; nNewAt = null; return nQ.getLength() - 1;
}
function nNewPlace() {   // the line lies over the blank line it stands for
  const W = $('nNewW'), E = $('nEdWrap'), on = nIdeas(); if (!W) return; E.classList.toggle('ideas', on); nLvPlace(); if (nDocOn()) return;
  if (!on) { W.hidden = true; return; }
  if (W.parentElement !== E) { E.appendChild(W); delete W.dataset.k; $('nNewG').innerHTML = $('nNewG').nHtml = ''; }
  const i = nNewIdx(), b = nQ.getBounds(i), blank = !!nSpotAt(i);
  W.classList.add('over'); W.hidden = false; $('nNewK').hidden = true; nNewWords(); nNewFit();
  W.style.cssText = `--d:0;top:${nQ.container.offsetTop + (blank ? b.top + (b.height - 32) / 2 : b.bottom)}px`;
}
function nIdeaSee(i) {   // the cursor came to a blank line: that's the new line now. true: it did
  const s = nSpotAt(i); if (!s) return false;
  if ($('nNew').value.trim() && JSON.stringify(s.end ? null : s) !== JSON.stringify(nNewAt)) { nNewMake($('nNew').value); nNewAt = null; }   // (something was typed on it elsewhere: that's kept, there)
  else nNewAt = s.end ? null : s;
  nNewPlace(); nNewFocus(false); const r = $('nNewW').getBoundingClientRect(); if (r.top < 90 || r.bottom > innerHeight - 20) scrollTo(0, scrollY + r.top - innerHeight * .5);
  return true;
}
// a tag just made (or put) inside this page's tag sits where the line is, and the line moves on under it
function nNewSit(id) {
  if (!nIdeas()) return; const k = all.findIndex(x => x.id === nView.tag), t = all[k], i = nNewIdx(), order = [...nView.segs].sort((x, y) => x.vs - y.vs).filter(x => nSegId(x) !== id);
  const before = order.filter(x => x.vs < i).map(nSegId), after = order.filter(x => x.vs >= i).map(nSegId), g = {...(t.gaps || {})}, at = nNewAt;
  if (at) { const n = Math.max(g[at.prev] || 0, at.k + 1); at.k ? g[at.prev] = at.k : delete g[at.prev]; if (after.length) g[id] = n - at.k; }   // (the blank line it was typed on is the one under it now)
  const row = {...t, gaps: Object.keys(g).length ? g : undefined, ...(t.sort === 'custom' || after.length ? {sort: 'custom', order: [...before, id, ...after]} : {})};
  nNewAt = at && after.length ? {prev: id, k: 0} : null;
  if (JSON.stringify(row) !== JSON.stringify(t)) { all[k] = row; nUpsert([row]).then(nOrderBar); }
  nRebuild(); nQ.history.clear(); nTagHead();
}
function nNewMake(v) { const c = nNewCtx(), t = nIdea(v, c); nNewClear(); if (c && !nDocOn()) nNewSit(t.id); return t; }
const nNewKeep = () => { if (nIdeas() && $('nNew').value.trim()) nNewMake($('nNew').value); };   // (leaving the page with something on the line: it's kept)
function nLineInit() {   // (typing that lands on a blank line of the page all the same, as from a keyboard's own suggestions: onto the new line)
  const go = (ev, txt) => { const r = nQ.getSelection(); if (!r || r.length || !nSpotAt(r.index)) return; ev.preventDefault(); ev.stopImmediatePropagation(); nIdeaSee(r.index); return txt; };
  const put = txt => { const i = $('nNew'); i.setRangeText(txt, i.selectionStart, i.selectionEnd, 'end'); i.dispatchEvent(new Event('input', {bubbles: true})); };
  nQ.root.addEventListener('beforeinput', ev => { if (!/^insert(Text|CompositionText|ReplacementText)$/.test(ev.inputType)) return; const t = go(ev, ev.data || ''); if (t) put(t); }, true);
  nQ.root.addEventListener('paste', ev => { if (nPicFiles((ev.clipboardData || {}).files).length) return; const t = go(ev, (ev.clipboardData || {getData: () => ''}).getData('text/plain')); if (t && !nPasteAsk(t)) put(t); }, true);
}
async function nNewTake(t) {   // the name of a tag there already: it goes in here (or, if it's in here, you go into it). true: put in
  const c = nNewCtx(), C = c && all.find(x => x.id === c); nNewClear();
  if (!C || (t.parents || []).includes(c)) { nGoIn(t.id); return false; }
  if (nUnderTag(t.id).has(c)) { flash("A tag can't go inside itself or one of its own tags"); return false; }
  const row = {...t, parents: [...(t.parents || []), c]}, k = all.findIndex(x => x.id === t.id); all[k] = row; nMade.add(t.id);
  if (!nDocOn()) nNewSit(t.id); nDocDraw(); nSide(); nNewFocus(); await nUpsert([row]); flash(`${nTagName(t)} is inside ${nTagName(C)}`); return true;
}
function nGoIn(id) { if (nDocOn()) return nInOpen(id); const from = nPg; nFlush(); nav(nPath(id)); if (nPg === id) nBackTo = {id, from}; }
function nGoBack() { const b = nBackTo; if (!b || b.id !== nPg || !all.some(x => x.id === b.from)) return false; nBackTo = null; nFlush(); nWere.delete(b.from); nav(nPath(b.from)); return true; }
function nNewLeave(i, dir) {   // out of the empty line, into the writing before or after it
  while (i >= 0 && i < nQ.getLength() && nQ.getText(i, 1) === '') i += dir;   // (over the tags inside)
  if (i < 0 || i >= nQ.getLength()) return; nQ.focus({preventScroll: true}); nQ.setSelection(i, 0, 'user'); nIdeaSee(i);
}
document.addEventListener('focusout', ev => { if (ev.target.id === 'nNew' && !nDocOn()) setTimeout(() => { if (nNewAt && document.activeElement !== $('nNew') && !$('nNew').value.trim() && !nPk) { nNewAt = null; nNewPlace(); } }, 150); });
document.addEventListener('keydown', ev => {
  if (page !== 'inp' || ev.target.id !== 'nNew' || ev.isComposing || ev.keyCode === 229) return;
  const el = $('nNew'), v = el.value.trim(), l = nNewList(), hi = nNewHi >= 0 ? l[nNewHi] : null, was = hi || nTagByName(v), k = ev.key, c = nNewCtx(), pg = !nDocOn(), cmd = ev.metaKey || ev.ctrlKey;
  if (k === 'Enter' && !cmd) {
    ev.preventDefault();
    if (pg && !v && ev.shiftKey) { const i = nNewIdx(); nQ.focus({preventScroll: true}); nQ.setSelection(i, 0, 'silent'); return nPickOpen(); }
    if (was) return nNewTake(was);
    if (!v) { if (pg && nNewAt) { const i = nNewIdx(); if (nNewAt) { nQ.insertText(i, '\n', 'user'); nNewAt.k++; nNewPlace(); } } return; }   // (a blank line between things stays a blank line)
    nNewMake(v); nNewFocus();
  }
  else if (k === 'Tab' && !ev.shiftKey) {
    let last = null;
    if (!v) { if (pg) { const i = nNewIdx(), p = nView.segs.filter(x => x.vs < i).sort((a, b) => b.vs - a.vs)[0]; last = p && p.kid; }
      else if (c) last = (nKids(c).sort(nBorn).pop() || {}).id;
      else last = [...nMade].filter(id => all.some(x => x.id === id)).pop() || ($('nRows').lastElementChild || {dataset: {}}).dataset.v; }
    if (!v && !last) { if (c) ev.preventDefault(); return; }
    ev.preventDefault(); if (was) return nNewTake(was).then(put => { if (put) nGoIn(was.id); });
    if (v) last = nNewMake(v).id; nGoIn(last);
  }
  else if ((k === 'ArrowDown' || k === 'ArrowUp') && l.length) { ev.preventDefault(); nNewHi = k === 'ArrowDown' ? (nNewHi + 1) % l.length : nNewHi <= 0 ? -1 : nNewHi - 1; nNewDraw(); }
  else if (k === 'Escape' && !$('nNewS').hidden) { ev.preventDefault(); nNewHi = -1; $('nNewS').hidden = true; }
  else if (k === 'Escape' || (k === 'Tab' && ev.shiftKey)) { if (!pg && nNewIn) { ev.preventDefault(); nNewOut(); } else if (pg) { ev.preventDefault(); nNewKeep(); if (!nGoBack() && k === 'Escape') el.blur(); } }
  else if (pg && !v && !el.value) {   // the empty line on a page: the keys work as they would on a blank line of the writing
    const i = nNewIdx();
    if (cmd && k.toLowerCase() === 'a') { ev.preventDefault(); nQ.focus(); nQ.setSelection(0, nQ.getLength() - 1, 'user'); }
    else if (cmd && k.toLowerCase() === 'z') { ev.preventDefault(); ev.shiftKey ? nQ.history.redo() : nQ.history.undo(); }
    else if (cmd || ev.altKey) return;
    else if (k === 'ArrowUp' || k === 'ArrowLeft') { ev.preventDefault(); nNewLeave(i - 1, -1); }
    else if (k === 'ArrowDown' || k === 'ArrowRight') { ev.preventDefault(); nNewLeave(i + 1, 1); }
    else if (k === 'Backspace') { ev.preventDefault(); if (nNewAt) nQ.deleteText(i, 1, 'user'); nNewLeave(i - 1, -1); }
  }
});
document.addEventListener('input', ev => { if (ev.target.id !== 'nNew') return; nNewHi = -1; nNewFit(); nNewDraw(); });
// several lines pasted at once: an idea each, or the writing inside one; you say which
document.addEventListener('paste', ev => {
  if (ev.target.id !== 'nNew') return;
  if (nPasteAsk((ev.clipboardData || {getData: () => ''}).getData('text/plain'))) ev.preventDefault();
});
function nPasteAsk(t) {
  const l = t.split(/\r?\n/).map(x => x.trim()).filter(Boolean); if (l.length < 2) return false;
  nPaste = {l, text: t.replace(/\r/g, '').replace(/\n+$/, '')};
  const el = $('nNewS'); el.hidden = false; el.innerHTML = `<button data-act="npaste" data-v="each">${l.length} ideas, one for each line</button><button data-act="npaste" data-v="one">One idea ("${esc(l[0].slice(0, 40))}${l[0].length > 40 ? '...' : ''}"), the rest written inside it</button>`; return true;
}
let nPaste = null;

/* --- going inside an idea, right there in the Dochub: the writing page itself moves under it --- */
function nInPark() { const e = $('nEdWrap'), h = $('nEdHome'); if (e && h && e.parentElement !== h.parentElement) h.after(e); e.hidden = true; document.querySelectorAll('#nRows .nori').forEach(x => { x.hidden = true; x.innerHTML = ''; }); }
function nInHead() { const i = $('nInT'), t = all.find(x => x.id === nInId); if (i && t && document.activeElement !== i && i.value !== (t.title || '')) i.value = t.title || ''; }
async function nInOpen(id) {
  if (!nDocOn()) return nav(nPath(id));
  if (nInId === id) { nQ.focus(); return; }
  if (nLnLv(id) > 1) return nNewInto(id);   // (inside a Level 3 or more: tags, not writing, unless you picked Level 1)
  nInClose(false); const t = all.find(x => x.id === id); if (!t) return;
  const row = [...$('nRows').children].find(x => x.dataset.v === id);
  if (!row) {   // (folded away, or not listed on a phone: shown)
    nMade.add(id); nShut.forEach(s => { if (nUnderTag(s).has(id) && s !== id) nShut.delete(s); });
  }
  nInId = id; nDocDraw(); const el = row || [...$('nRows').children].find(x => x.dataset.v === id); if (!el) { nInId = null; return nav(nPath(id)); }
  const box = el.lastElementChild; box.innerHTML = '<div class="norl"><input id="nInT" placeholder="Title" aria-label="Title" title="Change the title" autocomplete="off" enterkeyhint="done"><button data-act="nopen" data-v="' + id + '">Open as a page</button><button data-act="ninx">Done (Esc)</button></div>'; box.hidden = false; box.appendChild($('nEdWrap')); $('nEdWrap').hidden = false; nInHead();
  nId = id; nFresh = new Set(); nQ.enable(!offline); nViewBuild(); nQ.history.clear(); nSide(); nInfo(); nToolsNow();
  nQ.focus(); nQ.setSelection(nQ.getLength() - 1, 0, 'silent');
  const b = nQ.getBounds(nQ.getLength() - 1), y = nQ.container.getBoundingClientRect().top + b.top; if (y > innerHeight * .75 || y < 140) scrollTo(0, scrollY + y - innerHeight * .5);
}
function nInClose(back = true) {
  if (!nInId) return; const id = nInId;
  nGraveNow(); nFlush(); nHovHide(); nPickClose(false); nLnAt.delete(id); nInId = null; nId = N_DOC; nView = null; nInPark(); nHintOff();
  nDocDraw(); nSide(); nInfo(); nToolsNow(); nOrderBar(); if (back) { nMade.add(id); nNewFocus(); }
}

/* --- in the writing: a whole line that is another tag's name (or begins one) offers to put that tag there: Tab --- */
let nHint = null;
function nHintOff() { nHint = null; const h = $('nHint'); if (h) h.remove(); }
function nHintSee() {
  if (page !== 'inp' || !nView || nHist || nArch || offline) return nHintOff();
  const r = nQ.getSelection(); if (!r || r.length) return nHintOff();
  const [line, off] = nQ.getLine(r.index); if (!line || !line.formats || line.formats().table) return nHintOff();
  const at = r.index - off, len = line.length() - 1, q = key(nQ.getText(at, len).replace(/\s+/g, ' ').trim()); if (q.length < 3 || off < len) return nHintOff();
  const here = nView.tag, ok = t => t.id !== here && !t.graveyard && !nUnderTag(t.id).has(here), l = nTags().filter(t => key(nTagName(t)).startsWith(q) && ok(t)).sort((a, b) => nTagName(a).length - nTagName(b).length), t = l[0];
  if (!t || (key(nTagName(t)) !== q && q.length < 4)) return nHintOff();
  nHint = {t, at, len}; let h = $('nHint'); if (!h) h = document.body.appendChild(Object.assign(document.createElement('button'), {id: 'nHint'}));
  h.innerHTML = `<b>Tab</b> puts <i style="background:${nTagColor(t)}"></i>${esc(nTagName(t))} here`; const b = nQ.getBounds(r.index), c = nQ.container.getBoundingClientRect();
  h.style.left = Math.min(innerWidth - h.offsetWidth - 10, c.left + b.left + 14) + scrollX + 'px'; h.style.top = c.top + b.bottom + scrollY + 4 + 'px';
}
async function nHintGo() {
  const o = nHint; nHintOff(); if (!o || !nView) return;
  nMenuAt = {ids: [], sel: {index: o.at, length: o.len}, at: o.at, ref: true, q: '', when: Date.now()}; const here = nView.tag; await nRefPut(o.t.id);
  if (!nView || nView.tag !== here) return; const s = nView.segs.find(x => x.kid === o.t.id); if (s) { nQ.focus(); nQ.setSelection(Math.min(nQ.getLength() - 1, s.vs + 1), 0, 'silent'); }
  const T = all.find(x => x.id === here); flash(`${nTagName(o.t)} is inside ${nTagName(T)}, now level ${nLevel(T)}`); nDocSoon();
}
document.addEventListener('mousedown', ev => { if (ev.target.closest && ev.target.closest('#nHint')) { ev.preventDefault(); nHintGo(); } });
function nDocKey(ev) {   // (from the writing's own keys, first) true: handled
  if (ev.key === 'Tab' && !ev.shiftKey && !ev.metaKey && !ev.ctrlKey && !ev.altKey && nHint) { nHintGo(); return true; }
  if (ev.key === 'Escape' && nHint) { nHintOff(); return true; }
  if (!nInId) { if (nView && nBackTo && nBackTo.id === nPg && !nTB && !nPk && !nMenuAt) { const r = nQ.getSelection(), [ln] = r ? nQ.getLine(r.index) : [], f = ln && ln.formats ? ln.formats() : {}; if ((ev.key === 'Escape' || (ev.key === 'Tab' && ev.shiftKey && r && !r.length && !f.indent && !f.list && !f.table)) && nGoBack()) return true; } return false; }   // (Tab brought you to this page: back out)
  if (ev.key === 'Escape' && !nTB && !nPk && !nMenuAt) { nInClose(); return true; }
  if (ev.key === 'Tab' && ev.shiftKey) { const r = nQ.getSelection(), [ln] = r ? nQ.getLine(r.index) : [], f = ln && ln.formats ? ln.formats() : {}; if (r && !r.length && !f.indent && !f.list && !f.table) { nInClose(); return true; } }
  return false;
}

/* --- the sidebar folds away --- */
const N_SIDEI = '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><rect x="1.5" y="2.5" width="13" height="11"/><path d="M6 2.5v11"/></svg>';
const nSideOff = () => document.documentElement.classList.contains('nsideoff');
try { document.documentElement.classList.toggle('nsideoff', localStorage.getItem('nSideOff') === '1'); } catch (e) {}
function nSideFold(off = !nSideOff()) {
  document.documentElement.classList.toggle('nsideoff', off); try { off ? localStorage.setItem('nSideOff', '1') : localStorage.removeItem('nSideOff'); } catch (e) {}
  nTabsDraw(); nTitleFit(); nDecor();
}
function nSideShow() { if (nPhone()) document.documentElement.classList.add('ntreeson'); else if (nSideOff()) nSideFold(false); }   // (something needs it)
document.addEventListener('keydown', ev => { if (page !== 'inp' || ev.key !== '\\' || !(ev.metaKey || ev.ctrlKey) || ev.shiftKey || ev.altKey) return; ev.preventDefault(); (PANE ? window.parent : window).nSideFold(); }, true);

/* --- right-click a tag (in the Dochub, the sidebar or the map): put it inside others, or take it out --- */
document.addEventListener('contextmenu', ev => {
  if (page !== 'inp' || offline || nGath || !ev.target.closest) return;
  const r = ev.target.closest('.norh, #nList .ntrow, .nmapp .nmn'), t = r && all.find(x => x.id === r.dataset.v); if (!t || !t.tag) return;
  ev.preventDefault(); nTBOpen({target: 'tag', id: t.id}, {left: ev.clientX, bottom: ev.clientY, top: ev.clientY});
});

/* --- pages in tabs --- */
let nTabs = (() => { try { return JSON.parse(localStorage.getItem('nTabs') || '[]').filter(x => typeof x === 'string'); } catch (e) { return []; } })(), nTabUse = new Map(), nTabHtml = '';
const nTabsKeep = () => { if (!PANE) try { localStorage.setItem('nTabs', JSON.stringify(nTabs)); } catch (e) {} };
const nPgThere = id => id === N_HUB || !!N_VIEW[id] || all.some(x => x.id === id && x.kind === 'note' && x.tag);
function nTabSee(id, from) {   // a page was opened: it has a tab (beside the one it was opened from)
  nTabUse.set(id, Date.now()); if (id === N_DOC || nTabs.includes(id)) return;
  const i = nTabs.indexOf(from); nTabs.splice(i < 0 ? nTabs.length : i + 1, 0, id);
  while (nTabs.length > 16) { const old = [...nTabs].filter(x => x !== id && x !== nPg).sort((a, b) => (nTabUse.get(a) || 0) - (nTabUse.get(b) || 0))[0]; nTabs = nTabs.filter(x => x !== old); }   // (past 16, the one you haven't looked at the longest gives up its tab; the page itself stays)
  nTabsKeep();
}
const N_SPLIT = '<svg width="13" height="13" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><rect x="1.5" y="2" width="11" height="10"/><path d="M7 2v10"/></svg>';
function nTabsDraw() {
  const box = $('nTabs'); if (!box || PANE) return;
  if (nTabs.some(id => !nPgThere(id))) { nTabs = nTabs.filter(nPgThere); nTabsKeep(); }
  const tab = id => { const t = all.find(x => x.id === id), cur = id === nPg;
    return `<div class="ntab${cur ? ' cur' : ''}${nSp && nSp.id === id ? ' side' : ''}" draggable="${id !== N_DOC}" data-tab="${id}"><button class="ntabn" data-act="nopen" data-v="${id}" title="${esc(nPgName(id))}">${t && t.tag ? `<i style="background:${nTagColor(t)}"></i>` : ''}<span>${esc(nPgName(id))}</span></button>${id === nPg ? '' : `<button class="ntabi ntabs2" data-act="nsplit" data-v="${id}" title="Open beside this page" aria-label="Open ${esc(nPgName(id))} beside this page">${N_SPLIT}</button>`}${id === N_DOC ? '' : `<button class="ntabi" data-act="ntabx" data-v="${id}" title="Close the tab" aria-label="Close ${esc(nPgName(id))}">x</button>`}</div>`; };
  const html = `<button class="ntabi nsidet" data-act="nsidet" title="${nSideOff() ? 'Show' : 'Hide'} the sidebar (Command+\\)" aria-label="Sidebar" aria-expanded="${!nSideOff()}">${N_SIDEI}</button><button class="ntrees" data-act="ntrees">Trees</button><div class="ntabl">${[N_DOC, ...nTabs].map(tab).join('')}</div><button class="ntabi ntabnew" data-act="nnewtag" title="A new page (a new Level 2)" aria-label="A new page">+</button>`;
  if (html === nTabHtml && box.firstChild) return; nTabHtml = html;
  const l = box.querySelector('.ntabl'), x = l ? l.scrollLeft : 0; box.innerHTML = html; const l2 = box.querySelector('.ntabl'); l2.scrollLeft = x;
  const c = l2.querySelector('.cur'); if (c && c.dataset.tab !== N_DOC && (c.offsetLeft < l2.scrollLeft + 90 || c.offsetLeft + c.offsetWidth > l2.scrollLeft + l2.clientWidth)) l2.scrollLeft = c.offsetLeft - 100;
}
async function nTabX(id) {
  const i = nTabs.indexOf(id); if (i < 0) return; const next = nTabs[i + 1] || nTabs[i - 1] || N_DOC;
  nTabs.splice(i, 1); nTabsKeep(); if (id === nPg) { await nFlush(); nArchOff(); nav(nPath(next)); } else nTabsDraw();
}
document.addEventListener('auxclick', ev => { const t = ev.button === 1 && page === 'inp' && ev.target.closest && ev.target.closest('.ntab'); if (t && t.dataset.tab !== N_DOC) { ev.preventDefault(); nTabX(t.dataset.tab); } });
// Control + ] and Control + [: the next and the previous page
document.addEventListener('keydown', ev => {
  if (page !== 'inp' || !ev.ctrlKey || ev.metaKey || ev.altKey || (ev.key !== ']' && ev.key !== '[') || PANE) return;
  ev.preventDefault(); const l = [N_DOC, ...nTabs], i = Math.max(0, l.indexOf(nPg)), id = l[(i + (ev.key === ']' ? 1 : l.length - 1)) % l.length]; if (id !== nPg) nFlush().then(() => { nArchOff(); nav(nPath(id)); });
}, true);
// dragging a tab: along the row to reorder, onto the right half of the page to open it beside
let nTabD = null;
document.addEventListener('dragstart', ev => { const t = page === 'inp' && ev.target.closest && ev.target.closest('.ntab'); if (!t) return; nTabD = t.dataset.tab; nDrag = null; ev.dataTransfer.setData('text/plain', nPgName(nTabD)); ev.dataTransfer.effectAllowed = 'move'; document.documentElement.classList.add('ntabd'); });
const nTabHalf = ev => !nPhone() && !(ev.target.closest && ev.target.closest('#nTabs')) && nTabD !== nPg && ev.clientX > innerWidth * .55;
document.addEventListener('dragover', ev => { if (!nTabD) return; const o = ev.target.closest && ev.target.closest('.ntab'), h = nTabHalf(ev); document.documentElement.classList.toggle('ntabhalf', h); if (o || h) { ev.preventDefault(); ev.dataTransfer.dropEffect = 'move'; } });
document.addEventListener('drop', ev => {
  if (!nTabD) return; const id = nTabD, o = ev.target.closest && ev.target.closest('.ntab');
  if (o && o.dataset.tab !== id) { ev.preventDefault(); const r = o.getBoundingClientRect(), after = o.dataset.tab === N_DOC ? 1 : ev.clientX > r.left + r.width / 2 ? 1 : 0; nTabs = nTabs.filter(x => x !== id); nTabs.splice(o.dataset.tab === N_DOC ? 0 : nTabs.indexOf(o.dataset.tab) + after, 0, id); nTabsKeep(); nTabsDraw(); }
  else if (nTabHalf(ev)) { ev.preventDefault(); nSplitOpen(id); }
});
document.addEventListener('dragend', () => { nTabD = null; document.documentElement.classList.remove('ntabd', 'ntabhalf'); });

/* --- two pages side by side --- */
let nSp = null;   // {id, w: the share of the width the page beside takes}
// the page on the other side, when this side is one to get around from: tags open there, and this one stays where it is
const nBeside = () => nNavOn() && !nPhone() ? nPeerWin() : null;
const nBesideId = () => { try { return PANE ? window.parent.nPgNow() : nSp && nSp.id; } catch (e) { return null; } };
const nOnNow = id => id === nId || (nNavOn() && !!nSp && nSp.id === id);
const nSpWin = () => { const f = $('nSpF'); try { return f && f.contentWindow && f.contentWindow.nPaneGo ? f.contentWindow : null; } catch (e) { return null; } };
const nPeerWin = () => PANE ? window.parent : nSpWin();
const nSpKeep = () => { try { nSp ? localStorage.setItem('nSplit', JSON.stringify(nSp)) : localStorage.removeItem('nSplit'); } catch (e) {} };
async function nSplitOpen(id) {
  if (PANE) return; if (nPhone() || innerWidth < 900) return flash('The window is too narrow for two pages side by side');
  if (nInId) nInClose(false); await nFlush();
  let w = .5; try { w = JSON.parse(localStorage.getItem('nSplit') || '{}').w || .5; } catch (e) {}
  nSp = {id, w}; nSpKeep(); if (nShowInfo) { nShowInfo = false; nInfo(); }
  const P = document.querySelector('.npage'); let box = $('nSp');
  if (!box) { box = document.createElement('section'); box.id = 'nSp'; box.innerHTML = '<div id="nSpZ" title="Drag to resize"></div><div class="nsph"><span></span><button data-act="nsplitgo">Open on its own</button><button data-act="nsplitx" aria-label="Close the page beside">x</button></div>'; P.appendChild(box); }
  P.classList.add('split'); P.style.setProperty('--spw', w);
  const win = nSpWin(); if (win) win.nPaneGo(id); else { const o = $('nSpF'); if (o) o.remove(); box.appendChild(Object.assign(document.createElement('iframe'), {id: 'nSpF', src: nPath(id) + '?pane', title: 'The page beside'})); }
  nTabSee(id, nPg); nSpHead(); nSide(); nMapHere(); nDecor();
}
function nSpHead() { const s = document.querySelector('.nsph span'); if (s && nSp) s.textContent = nPgName(nSp.id); }
async function nSplitClose() {   // (only once what's written there is saved)
  if (!nSp) return true; const w = nSpWin(); if (w && await w.nPaneDone() === false) { flash('The page beside is still saving; try again in a moment'); return false; }
  nSp = null; nSpKeep(); const b = $('nSp'); if (b) b.remove(); const P = document.querySelector('.npage'); if (P) P.classList.remove('split'); nSide(); nMapHere(); nDecor(); return true;
}
function nPaneIs(id) { if (!nSp || nSp.id === id) return; nSp.id = id; nSpKeep(); nSpHead(); nTabSee(id, nPg); nTabHtml = ''; nSide(); nMapHere(); }   // (called by the page beside, when it goes to another page)
// in the page beside, called from the main one
function nPaneGo(id) { nFlush(); nav(nPath(id)); }
async function nPaneDone() { nGraveNow(); for (let k = 0; k < 6 && nUnsaved(); k++) await nFlush(); return !nUnsaved(); }
// what this page has as the site has it (for the other one): the rows and history it's missing
function nPeerRows(rev, tok, len) {
  const rows = []; nKnown.forEach(({row: r}, id) => { if (nRowRev(r) !== rev(id)) rows.push(r); });
  if (nHubTok !== tok && nHub()) rows.push(nHub()); nChunks(N_HUB).forEach(c => { if (!nChDue.has(c.id) && len(c.id) !== c.ops.length) rows.push(c); }); return rows;
}
async function nPaneAll() { for (let k = 0; k < 20 && !(inpLoaded && nDoc); k++) await new Promise(r => setTimeout(r, 150)); await nFlush(); return inpLoaded && nDoc ? all : null; }   // (the page beside starts from what this one has, instead of fetching it)
let nPeerT = 0;
const nPeerTell = () => { const w = nPeerWin(); if (w && w.nPeerNews) w.nPeerNews(); };
function nPeerNews() { clearTimeout(nPeerT); nPeerT = setTimeout(nPeerTake, 30); }
function nPeerTake() {
  const w = nPeerWin(); if (!w || !nDoc || !inpLoaded || !w.nPeerRows) return; if (nSaving || nHist || nLooking) { nPeerT = setTimeout(nPeerTake, 250); return; }
  const mine = id => { const c = all.find(x => x.id === id); return c ? c.ops.length : -1; };
  let rows; try { rows = structuredClone(w.nPeerRows(id => { const k = nKnown.get(id); return k ? nRowRev(k.row) : undefined; }, nHubTok, mine)); } catch (e) { return; }
  if (rows.length) nTake({rows, ids: null}, Date.now(), true);
}
document.addEventListener('pointerdown', ev => {
  if (ev.target.id !== 'nSpZ' || !nSp) return; ev.preventDefault(); const P = document.querySelector('.npage'), sb = document.querySelector('.nside').offsetWidth, W = innerWidth - sb; document.documentElement.classList.add('nspd');
  const mv = e => { nSp.w = Math.max(.25, Math.min(.72, (innerWidth - e.clientX) / W)); P.style.setProperty('--spw', nSp.w); }, up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); document.documentElement.classList.remove('nspd'); nSpKeep(); nDecor(); };
  addEventListener('pointermove', mv); addEventListener('pointerup', up);
});

/* --- clicks --- */
document.addEventListener('click', ev => {   // Command-click a page's name: a tab of its own, without going there; Option-click: beside this page
  const b = page === 'inp' && ev.target.closest && ev.target.closest('[data-act]'); if (!b || b.dataset.act !== 'nopen') return; const id = b.dataset.v;
  if (!(ev.metaKey || ev.ctrlKey || ev.altKey)) {   // a plain click on a tag, from the Dochub or a view with a page beside it: it opens there
    const w = !b.closest('#nTabs') && id !== N_DOC && id !== N_HUB && !N_VIEW[id] && nBeside(); if (!w) return;
    ev.preventDefault(); ev.stopImmediatePropagation(); if (nInId) nInClose(false); nFlush().then(() => { w.nPaneGo(id); setTimeout(nMapHere, 60); }); return;
  }
  ev.preventDefault(); ev.stopImmediatePropagation(); if (ev.altKey) return PANE ? undefined : nSplitOpen(id);
  if (PANE) return window.parent.nTabAdd(id); nTabAdd(id);
}, true);
function nTabAdd(id) { nTabSee(id, nPg); nTabHtml = ''; nTabsDraw(); }
document.addEventListener('click', async ev => {
  const b = ev.target.closest && ev.target.closest('[data-act]'); if (!b || page !== 'inp') return; const a = b.dataset.act, v = b.dataset.v;
  if (a === 'nfold') { nShut.has(v) ? nShut.delete(v) : nShut.add(v); try { localStorage.setItem('nShut', JSON.stringify([...nShut])); } catch (e) {} nSide(); nDocDraw(); }
  else if (a === 'nin') { if (b.closest('#nNewS')) { const t = all.find(x => x.id === v); if (t) nNewTake(t); } else if (v === nInId) nInClose(); else if (v === nNewIn) nNewOut(); else nInOpen(v); }
  else if (a === 'ninx') nInClose();
  else if (a === 'nlnlv') nLvSet(+v);
  else if (a === 'nnewt') nNewThing('table'); else if (a === 'nnewd') nNewThing('draw');
  else if (a === 'ntabx') nTabX(v);
  else if (a === 'nsplit') nSplitOpen(v);
  else if (a === 'nsplitx') nSplitClose();
  else if (a === 'nsplitgo') { const id = nSp && nSp.id; if (id && await nSplitClose()) { await nFlush(); nArchOff(); nav(nPath(id)); } }
  else if (a === 'nsidet') nSideFold();
  else if (a === 'ntrees') document.documentElement.classList.toggle('ntreeson');
  else if (a === 'npaste' && nPaste) { const p = nPaste; nPaste = null; $('nNewS').hidden = true;
    if (v === 'each') { p.l.forEach(x => nNewMake(x)); flash(`${p.l.length} ideas`); nNewFocus(); }
    else { const t = nNewMake(p.l[0]), rest = p.text.replace(/^\s*/, '').slice(p.l[0].length).replace(/^\s*\n/, '');
      if (nBig(t.id)) p.l.slice(1).forEach(x => nIdea(x, t.id));   // (in a Level 3 or more, the rest are tags too)
      await nGoIn(t.id); if (rest && !nBig(t.id) && nView && nView.tag === t.id) nQ.insertText(nQ.getLength() - 1, rest, 'user'); } }
  if (a !== 'ntrees' && b.closest('.nside') && ['nopen', 'njump'].includes(a)) document.documentElement.classList.remove('ntreeson');
});

/* --- a name grows onto more lines when it's long; Enter goes to the writing under it. The name it had is kept (names) --- */
function nTitleFit() { const i = $('nTitle'); if (i && !i.hidden) { i.style.height = 'auto'; i.style.height = i.scrollHeight + 'px'; } }
const nTitleHad = new Set();
document.addEventListener('input', ev => {
  if (ev.target.id !== 'nTitle') return; const i = ev.target; if (/\n/.test(i.value)) { const p = i.selectionStart; i.value = i.value.replace(/\s*\n\s*/g, ' '); i.setSelectionRange(p, p); } nTitleFit();
  const t = all.find(x => x.id === nId); if (t && t.tag && t.title && !nTitleHad.has(t.id)) { nTitleHad.add(t.id); t.names = [...(t.names || []), {t: Date.now(), title: t.title}]; }
});
document.addEventListener('keydown', ev => { if (ev.target.id === 'nTitle' && ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) { ev.preventDefault(); nQ.focus(); } });
addEventListener('resize', () => { if (page === 'inp') { nTitleFit(); nDocSoon(); if (nSp && innerWidth < 900) nSplitClose(); } });

/* --- YET UNTAGGED: whole lines with no tag at all --- */
const N_YU = 'Yet Untagged';
const nYu = () => nTags().find(t => t.untagged) || nTags().find(t => nTagName(t) === N_YU);
const nWithTag = (tags, id) => { const y = nYu(); return [...new Set([...tags.filter(x => !y || x !== y.id || x === id), id])]; };   // (a passage that gets a tag isn't untagged any more)
function nYuRuns(doc = nDoc) {   // [{a, b, memo}]: stretches of whole lines no live passage touches (a voice memo is always its own)
  const live = new Set(nSnips().filter(s => !s.gone).map(s => s.id)), out = [], tagged = o => String((o.attributes || {}).snip || '').split(' ').some(id => live.has(id));
  let at = 0, ln = {a: 0, words: 0, tag: false, mw: null}, run = null, memo = null;
  const end = b => {   // a line ends at b
    if (ln.tag) run = null;
    else if (ln.words) { const m = ln.mw || null; if (run && run.memo === m) run.b = b; else out.push(run = {a: ln.a, b, memo: m}); }
  };
  doc.ops.forEach(o => {
    if (typeof o.insert !== 'string') { if (o.insert.nmemo) { run = null; ln = {a: at + 1, words: 0, tag: false, mw: null}; memo = o.insert.nmemo.id; } else { if (tagged(o)) ln.tag = true; else if (o.insert.ndraw) ln.words++; } at++; return; }
    let i = 0; for (const p of o.insert.split(/(\n)/)) { if (p === '\n') { end(at + i); ln = {a: at + i + 1, words: 0, tag: false, mw: null}; } else if (p) { if (tagged(o)) ln.tag = true; if (p.trim()) ln.words += p.trim().length; const w = (o.attributes || {}).mw; if (w && p.trim()) ln.mw = String(w).split(':')[0]; } i += p.length; }
    at += o.insert.length;
  });
  return out;
}
let nYuBusy = false;
async function nYetUntagged() {
  if (offline || PANE || nHist || nYuBusy || !nDoc || nPg === N_HUB || !nYuRuns().length) return; nYuBusy = true;
  try {
    await nFlush(); if (nUnsaved()) return;   // (another time: only from a Dochub that's safely saved)
    const {data, error} = await sb.from('items').select('id').eq('id', 'inpsafe-1'); if (error) return;
    if (!data.length) { const h = nHub(), r = await sb.from('items').insert(row({id: 'inpsafe-1', kind: 'inpsafe', is_public: false, made: new Date().toISOString(), why: 'The Dochub just before its untagged lines went into Yet Untagged', cur: h.cur, text: h.text, updated: h.updated})); if (r.error) return; }
    let y = nYu(); if (!y) { y = {id: qId('ng'), kind: 'note', tag: true, untagged: true, is_public: false, title: N_YU, created: nHub().created, updated: new Date().toISOString()}; if (!await nUpsert([y], true)) return; }
    if (nHist || nPg === N_HUB) return;
    const txt = nDocText({cur: nDoc.ops}), now = new Date().toISOString(), D = nDelta(), runs = nYuRuns(); let d = new D(), at = 0; const put = [], plan = [];
    runs.forEach(r => { const s = {id: qId('sn'), kind: 'snip', is_public: false, note: N_HUB, tags: [y.id], memo: r.memo || undefined, created: new Date(nTimes[r.a] || Date.now()).toISOString(), text: txt.slice(r.a, r.b), versions: []}; put.push(s); plan.push([s.id, txt.slice(r.a, r.b)]); });
    if (!await nUpsert(put, true)) return;
    // the page may have changed while that was saved: the marks go where those same lines are now
    const cur = nYuRuns(), t2 = nDocText({cur: nDoc.ops}); let k = 0;
    plan.forEach(([id, text]) => { while (k < cur.length && t2.slice(cur[k].a, cur[k].b) !== text) k++; const r = cur[k++]; if (!r) return;
      d = d.retain(r.a - at); nDoc.slice(r.a, r.b).ops.forEach(o => { if (typeof o.insert !== 'string') { d = o.insert.ndraw ? d.retain(1, {snip: id}) : d.retain(1); return; } const had = (o.attributes || {}).snip; o.insert.split(/(\n)/).forEach(p => { if (p) d = p === '\n' ? d.retain(1) : d.retain(p.length, {snip: had ? had + ' ' + id : id}); }); }); at = r.b; });
    if (!d.ops.length || nDocText({cur: nDoc.compose(d).ops}) !== t2) return;   // (not one letter may change)
    nHubApply(d); await nFlush(); await nGapNewAll(y.id, put.map(s => s.id));
    if (nView && nView.tag === y.id) nRebuild(); nSide(); nDocSoon();
  } catch (e) { console.warn('INP: Yet Untagged will try again next time', e); } finally { nYuBusy = false; }
}
async function nGapNewAll(tagId, ids) { const t = all.find(x => x.id === tagId); if (!t) return; const g = {...(t.gaps || {})}; ids.forEach(id => { g[id] = g[id] || 1; }); await nUpsert([{...t, gaps: g}], true); }   // (a blank line between each stretch)
// words that get a tag of their own leave Yet Untagged (what's left of the stretch before and after stays in it)
function nYuCut(a, b) {
  const y = nYu(); if (!y) return false; const pos = nSnipPos({cur: nDoc.ops}), D = nDelta(), put = []; let did = false;
  nSnips().filter(s => !s.gone && s.tags.length === 1 && s.tags[0] === y.id && pos.has(s.id)).forEach(s => {
    const [p, q] = pos.get(s.id); if (q <= a || p >= b) return; did = true;
    const txt = nDocText({cur: nDoc.ops}), before = /\S/.test(txt.slice(p, Math.max(p, a))), after = /\S/.test(txt.slice(Math.min(b, q), q)), nw = before && after ? {id: qId('sn'), kind: 'snip', is_public: false, note: N_HUB, tags: [y.id], created: s.created, text: txt.slice(Math.min(b, q), q).replace(/^\n+/, ''), versions: []} : null; if (nw) put.push(nw);
    let i = p, d = new D().retain(p); nDoc.slice(p, q).ops.forEach(o => { const len = typeof o.insert === 'string' ? o.insert.length : 1, had = String((o.attributes || {}).snip || '').split(' ').filter(Boolean);
      for (let c = 0; c < len;) { const w = i + c, zone = w < a ? 0 : w < b ? 1 : 2, stop = Math.min(len, zone === 0 ? a - i : zone === 1 ? b - i : len), n = stop - c;
        if (typeof o.insert !== 'string' || !had.includes(s.id)) d = d.retain(n); else { const v = zone === 1 ? had.filter(x => x !== s.id) : zone === 2 && nw ? had.map(x => x === s.id ? nw.id : x) : had; d = d.retain(n, {snip: v.join(' ') || null}); } c = stop; } i += len; });
    if (nw) all.push(nw); nHubApply(d);
  });
  if (put.length) nUpsert(put, true); return did;
}
