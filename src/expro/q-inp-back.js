/* ===== INP: TAKING A TAG OFF, AND PUTTING DELETED WORDS BACK.
   - TAKING A TAG OFF: the x beside a tag, when you right-click a passage (or in Details). Only the tag goes: not a letter
     changes. When it was the last one, whole lines go to Yet Untagged, and part of a line just loses its mark. The note that
     says so has an Undo.
   - PUT IT BACK: on the graveyard's page, beside each thing you deleted. The history is played back to just before it was
     deleted, and exactly what was taken out then (its words, formatting, line breaks and tags) goes in again at that place,
     wherever later writing has moved it, with the times it was first written. Nothing else in the Dochub changes. If the place
     can't be found for certain, it goes to the Dochub's end instead, and the note says so. The graveyard's copy only goes away
     once the Dochub is saved with the words in it.
     In the history: ordinary changes {t: when the words were written, n: when they were put back, o: where they were
     (which change, which letter), d}. --- */

/* --- taking a tag off --- */
const nTagOf = id => all.find(x => x.id === id && x.kind === 'note' && x.tag);
const nCanUntag = (s, tid) => !s.grave && !(s.tags.length === 1 && (nTagOf(tid) || {}).untagged);
const nTagChipX = (s, t) => `<span class="nchipw">${nTagChip(t)}${nCanUntag(s, t.id) ? `<button class="x" data-act="nuntag" data-v="${s.id}" data-k="${t.id}" title="Take this tag off" aria-label="Take ${esc(nTagName(t))} off">x</button>` : ''}</span>`;
const nAnd = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1];
function nMarksNow() {   // tags changed: everything that shows them
  if (nView) { nRebuild(); nQ.history.clear(); }   // (undo would undo the wrong words)
  nSide(); nInfo(); nTagHead(); nDecor(); nDocSoon(); const r = nQ.getSelection(); if (r) nHere(r.index);
}
async function nRowGone(id) {   // a passage's row goes (never its words)
  const {error} = await sb.from('items').delete().eq('id', id); if (error) return false;
  all = all.filter(x => x.id !== id); nKnown.delete(id); nTell(); return true;
}
function nLinesOwn(id) {   // whole lines, that no other passage is on?
  const p = nSnipPos({cur: nDoc.ops}).get(id); if (!p) return false; const txt = nDocText({cur: nDoc.ops});
  return (!p[0] || txt[p[0] - 1] === '\n') && (txt[p[1]] === '\n' || txt[p[1] - 1] === '\n') && nDoc.slice(p[0], p[1]).ops.every(o => { const v = (o.attributes || {}).snip; return !v || v === id; });
}
async function nUntag(id, tid) {
  const s = all.find(x => x.id === id), t = nTagOf(tid); if (!s || !s.tags.includes(tid) || !nCanUntag(s, tid) || offline || nHist) return;
  const was = s.tags, left = was.filter(x => x !== tid), y = nYu(), to = left.length ? left : !s.in && y && y.id !== tid && nLinesOwn(id) ? [y.id] : null;
  let undo;
  if (to) {
    if (!await nUpsert([{...s, tags: to}])) return;
    if (!left.length) await nGapNewAll(y.id, [id]);
    undo = async () => { const c = all.find(x => x.id === id); if (c && await nUpsert([{...c, tags: [...new Set([...was, ...c.tags.filter(x => left.length || x !== y.id)])]}])) nMarksNow(); };
  } else {   // part of a line, or words another passage is on too: its mark comes off
    const at = (nSnipPos({cur: nDoc.ops}).get(id) || [0])[0];
    if (s.in) { const par = all.find(x => x.id === s.in); if (par && par.cur) { const pd = new (nDelta())(par.cur); par.cur = pd.compose(nSnipOffDelta(pd, id)).ops; nOwnDirty.add(par.id); nDirty = true; } }
    else if (!nView) nQ.updateContents(nSnipOffDelta(nQ.getContents(), id), 'user');
    if (!s.in && nSnipPos({cur: nDoc.ops}).has(id)) nHubApply(nSnipOffDelta(nDoc, id));   // (the Timeline's page may show only part of it)
    await nFlush(); if (nPend.length) return nMarksNow();   // (not saved yet: its row stays till another time)
    await nRowGone(id);
    if (!s.in) undo = async () => {
      const txt = nDocText({cur: nDoc.ops}); let a = -1; for (let p = txt.indexOf(s.text); p >= 0; p = txt.indexOf(s.text, p + 1)) if (a < 0 || Math.abs(p - at) < Math.abs(a - at)) a = p;
      if (a < 0 || !s.text || !await nUpsert([{...s, gone: undefined}])) return flash('Could not put the tag back: those words have changed');
      const d = nSnipDelta(nDoc, a, s.text.length, id); nHubApply(d);
      if (!nView && nId === N_HUB) { nWinShow(nWin); nWinBar(); } nMarksNow();
    };
  }
  nMarksNow(); const rest = (to || []).map(nTagOf).filter(Boolean).map(nTagName);
  flash(`Took ${t ? nTagName(t) : 'the tag'} off. The words are still in ${rest.length ? nAnd(rest) : 'the Dochub'}`, undo);
}

/* --- putting deleted words back --- */
const nChAt = c => c.n || c.t;   // when a change was made
function nTxtPlay(x, d) {   // a change, on the plain words only
  let i = 0, out = ''; for (const o of d) { if (o.retain != null) { const n = typeof o.retain === 'number' ? o.retain : 1; out += x.slice(i, i + n); i += n; } else if (o.delete != null) i += o.delete; else out += typeof o.insert === 'string' ? o.insert : ' '; }
  return out + x.slice(i);
}
function nKept(d, a, b) {   // how many of the letters from a to b are still there after a change
  let i = 0, n = 0; const see = (l, keep) => { if (keep) n += Math.max(0, Math.min(b, i + l) - Math.max(a, i)); i += l; };
  for (const o of d.ops) { if (o.retain != null) see(typeof o.retain === 'number' ? o.retain : 1, true); else if (o.delete != null) see(o.delete, false); }
  return n + Math.max(0, b - Math.max(a, i));
}
/* where it was, and exactly what was taken out: {at (its place now), piece, times (when each letter was written), pre, post (a line
   break it needs now to be on a line of its own again: its formatting)}. null: not for certain */
function nBackSpot(s, ch) {
  const D = nDelta(), T = s.text, end = Date.parse(s.died) + 100, blank = () => new D([{insert: '\n'}]); if (!T || !end) return null;
  let hi = 0; for (let i = ch.length - 1; i >= 0; i--) { const t = nChAt(ch[i]); if (t && t <= end) { hi = i + 1; break; } }
  let later = new D(), to = hi, hit = null;   // later: what happened from there to its burial, as one change
  for (let size = 200; to > 0 && hi - to < 8000 && !hit; size = Math.min(1600, size * 2)) {
    const from = Math.max(0, to - size), txt = []; let x = nDocText({cur: nPlayed(blank(), ch.slice(0, from)).ops});
    for (let k = from; k < to; k++) { txt.push(x.includes(T) ? x : null); x = nTxtPlay(x, ch[k].d); }
    for (let k = to - 1; k >= from && !hit; k--) {
      later = new D(ch[k].d).compose(later); const w = txt[k - from]; if (!w) continue;
      for (let p = w.indexOf(T); p >= 0 && !hit; p = w.indexOf(T, p + 1)) if (!nKept(later, p, p + T.length)) hit = {k, p};
      for (; hit && k > from && txt[k - 1 - from]; k--) {   // (its line break was deleted just before it: that comes back too)
        const d = ch[k - 1].d, a = d.length === 2 && typeof d[0].retain === 'number' && !d[0].attributes && d[1].delete === 1 ? d[0].retain : -1; if (a < 0 || txt[k - 1 - from][a] !== '\n' || (a !== hit.p + T.length && a !== hit.p)) break;
        later = new D(d).compose(later); hit = {k: k - 1, p: a === hit.p ? hit.p + 1 : hit.p};
      }
    }
    to = from;
  }
  if (!hit) return null;
  const was = nPlayed(blank(), ch.slice(0, hit.k)), wt = nDocText({cur: was.ops}); let a = hit.p, b = a + T.length; if (wt.slice(a, b) !== T) return null;
  let cut = new D(), c = hit.k; while (c < hi && nKept(cut, a, b)) cut = cut.compose(new D(ch[c++].d));   // (what took the words out, and nothing deleted after that)
  while (a > 0 && wt[a - 1] === '\n' && !nKept(cut, a - 1, a)) a--;
  while (b < wt.length - 1 && wt[b] === '\n' && !nKept(cut, b, b + 1)) b++;
  const belongsAfter = o => { if (!o || o[0] > hit.k) return false; let p = o[1]; for (let i = o[0]; i < hit.k; i++) p = new D(ch[i].d).transformPosition(p); return p >= b; };   // (something else put back there, that used to come after this?)
  let lo = later.transformPosition(a, true), at = later.transformPosition(a); for (let i = hi; i < ch.length; i++) { const d = new D(ch[i].d); lo = d.transformPosition(lo, true); at = d.transformPosition(at, belongsAfter(ch[i].o)); }
  const now = nDocText({cur: nDoc.ops}), after = new Set(wt.slice(b).split('\n').filter(l => l.trim()));
  for (let p = lo; p < at; p++) if ((!p || now[p - 1] === '\n') && after.has(now.slice(p).split('\n', 1)[0])) { at = p; break; }   // (something went in at the very same place meanwhile, and it used to come after this: this goes before it)
  if (nDocText({cur: nPlayed(was, ch.slice(hit.k)).ops}) !== now || at > now.length - 1) return null;   // (the history has to lead to exactly the Dochub)
  const nl = i => { const o = was.slice(i, i + 1).ops[0]; return nBlk(o && o.attributes); };
  return {at, o: [hit.k, a], piece: was.slice(a, b), times: nPlayText(ch.slice(0, hit.k)).times.slice(a, b),
    pre: (!a || wt[a - 1] === '\n') && at > 0 && now[at - 1] !== '\n' ? (a ? nl(a - 1) : {}) : null,
    post: wt[b] === '\n' && wt[b - 1] !== '\n' && now[at] !== '\n' ? nl(b) : null};
}
// what goes in, and the passages it needs. Its old passages come back to life by themselves (their marks are on the words)
function nBackPlan(s) {
  const D = nDelta(), txt = nDocText({cur: nDoc.ops}), there = t => nTagOf(t) && !nTagOf(t).graveyard; let spot = null;
  try { spot = nBackSpot(s, nChanges(N_HUB)); } catch (e) { console.warn('INP: its place could not be worked out', e); }
  const at = spot ? spot.at : nDoc.length() - 1, piece = spot ? spot.piece : new D(s.cur), pos = nSnipPos({cur: nDoc.ops}), as = new Map(), put = [], tags = new Set();
  const make = (tags, from) => { const n = {id: qId('sn'), kind: 'snip', is_public: false, note: N_HUB, tags, created: (from || s).created, text: '', versions: [], ...(from && from.lvl != null ? {lvl: from.lvl} : {})}; put.push(n); return n.id; };
  piece.ops.forEach(o => String((o.attributes || {}).snip || '').split(' ').filter(Boolean).forEach(id => { if (as.has(id)) return;
    const sn = all.find(x => x.id === id && x.kind === 'snip'), live = sn ? sn.tags.filter(there) : [], r = pos.get(id); if (!live.length) return as.set(id, null);
    live.forEach(t => tags.add(t));   // (some of it is still in the Dochub: the same passage only if this belongs right beside that)
    as.set(id, !r || (r[0] <= at && at <= r[1]) || !(r[1] < at ? txt.slice(r[1], at) : txt.slice(at, r[0])).trim() ? id : make(live, sn)); }));
  const had = tags.size ? null : (s.had || []).filter(there), own = had && had.length ? make(had) : null; if (own) had.forEach(t => tags.add(t));
  let d = new D(); const times = [], rle = spot ? spot.times : (s.times || []).flatMap(([t, n]) => Array(n).fill(t)), len = piece.length(), t0 = Date.parse(s.created) || Date.now();
  const time = i => rle[Math.min(rle.length - 1, i)] || t0, line = (at, i) => { d = d.insert('\n', at && Object.keys(at).length ? at : undefined); times.push(time(i)); };
  if (spot ? spot.pre : at > 0 && txt[at - 1] !== '\n') line(spot && spot.pre, 0);
  let i = 0; piece.ops.forEach(o => {
    const a = {...(o.attributes || {})}, ids = own ? [own] : String(a.snip || '').split(' ').map(x => as.get(x)).filter(Boolean); delete a.snip;
    const add = (v, mark) => { const x = {...a, ...(mark && ids.length ? {snip: ids.join(' ')} : {})}; d = d.insert(v, Object.keys(x).length ? x : undefined); };
    if (typeof o.insert !== 'string') { add(o.insert, own ? nPic(o) : (o.attributes || {}).snip); times.push(time(i++)); return; }
    o.insert.split(/(\n)/).forEach(p => { if (!p) return; add(p, p !== '\n' || (!own && (o.attributes || {}).snip)); for (let k = 0; k < p.length; k++) times.push(time(i++)); });
  });
  if (spot ? spot.post : true) line(spot && spot.post, len);
  return {at, o: spot ? spot.o : undefined, d, times, put, tags: [...tags], sure: !!spot, first: own || [...as.values()].find(Boolean) || null, doc: nDoc};
}
const nBackWords = P => nDocText({cur: P.d.ops}).trim();
function nBackLater(id, words) {   // the save took longer: the graveyard's copy goes once it's in
  const t = setInterval(() => { if (nUnsaved()) return; clearInterval(t); if (nDocText({cur: nDoc.ops}).includes(words)) nRowGone(id).then(() => { if (nQ && page === 'inp') nMarksNow(); }); }, 1000);
}
let nBackBusy = false, nBackAsk = null;
async function nBack(id) {
  const s = all.find(x => x.id === id && x.grave); if (!s || offline || nHist || nBackBusy) return;
  const flat = s.text.replace(/\s+/g, ' ').trim();
  if (nBackAsk !== id && flat.length >= 12 && nDocText({cur: nDoc.ops}).replace(/\s+/g, ' ').includes(flat)) { nBackAsk = id; return flash('These words are already in the Dochub. Click "Put it back" again to put this copy back too'); }
  nBackAsk = null; nBackBusy = true; nHovHide(); nBackBtns();
  const saved = async () => { for (let k = 0; k < 6 && (nPend.length || nDirty || nSaving || nChDue.size); k++) { const n = nFails; await nFlush(); if (nFails > n) break; } return !nPend.length && !nDirty && !nChDue.size; };
  try {
    await nGraveNow(); await new Promise(r => setTimeout(r, 30));
    if (!await saved()) return flash('INP is still saving. Try again in a moment');
    let P = nBackPlan(s);
    for (let k = 0; ; k++) { if (P.put.length && !await nUpsert(P.put, true)) return flash('Could not put it back: nothing was changed. Try again in a moment'); if (P.doc === nDoc) break; if (k > 3) return flash('INP is busy. Try again in a moment'); const old = P.put; P = nBackPlan(s); for (const x of old) await nRowGone(x.id); }   // (something else was written meanwhile: worked out again)
    // in it goes, in stretches written within the same minute, each with its own time
    const D = nDelta(), n = Date.now(), L = P.times.length;
    for (let a = 0; a < L;) { let b = a + 1; while (b < L && Math.abs(P.times[b] - P.times[a]) < 6e4) b++;
      const hd = new D().retain(P.at + a).concat(P.d.slice(a, b)); nDoc = nDoc.compose(hd); nPend.push({t: P.times[a], n, ...(P.o ? {o: P.o} : {}), d: hd.ops}); nApplyTimes(nTimes, hd.ops, P.times[a]); a = b; }
    nDirty = nSnipDue = true;
    const ok = await saved(), names = P.tags.map(nTagOf).filter(Boolean).map(nTagName);
    if (ok) await nRowGone(id); else { nSoon(true); nBackLater(id, nBackWords(P)); }
    nMarksNow();
    flash(!ok ? 'It is back in the Dochub, and still saving. Leave this page open' : `${P.sure ? 'Back where it was' : 'Its old place could not be found, so it is at the end of the Dochub'}${names.length ? ', in ' + nAnd(names) : ''}`,
      () => nJumpGo(P.first ? {snip: P.first} : {i: P.at, len: 0}), 'See it');
  } finally { nBackBusy = false; nBackBtns(); }
}
/* Words deleted with backspace, letter by letter, used to miss the graveyard (each letter was taken for a deletion of its own).
   Whole passages that went that way since N_LATE are buried after all: found in the history, which has every letter. Only
   rows are added: the graveyard's, and one that lists what was done (N_LATED), so it's only done once. */
const N_LATE = +new Date(2026, 11, 30), N_LATED = 'nlate-1230', nLateIds = () => (all.find(x => x.id === N_LATED) || {}).ids || [];
let nLateBusy = false;
async function nGraveLate() {
  const bare = x => (x || '').replace(/\s+/g, ' ').trim(), big = x => ((x || '').match(/[\p{L}\p{N}]/gu) || []).length >= 12;
  const lost = () => nSnips().filter(s => s.gone && !s.grave && !nLateIds().includes(s.id) && !s.cur && !s.in && (s.versions || []).some(v => v.t && big(v.text)));
  if (offline || PANE || nHist || nLateBusy || !nDoc || nUnsaved() || nGrave || !lost().length) return;
  const ch = nChanges(N_HUB); let k0 = ch.length; while (k0 > 0 && !(ch[k0 - 1].t && nChAt(ch[k0 - 1]) < N_LATE)) k0--; if (k0 === ch.length) return;
  nLateBusy = true;
  try {
    const D = nDelta(), blank = () => new D([{insert: '\n'}]); let x = nDocText({cur: nPlayed(blank(), ch.slice(0, k0)).ops}), run = null; const runs = [], done = () => { if (run && big(run.s)) runs.push(run); run = null; };
    for (let k = k0; k < ch.length; k++) {
      const d = ch[k].d; if (d.every(o => o.retain != null)) continue;   // (formatting only)
      const a = d[0].retain != null ? d[0].retain : 0, r = d.slice(d[0].retain != null ? 1 : 0), n = r.length === 1 && typeof a === 'number' && r[0].delete;
      if (n) { const s = x.slice(a, a + n); if (run && a + n === run.a) run = {...run, a, s: s + run.s, at: nChAt(ch[k])}; else if (run && a === run.a) run = {...run, s: run.s + s, at: nChAt(ch[k])}; else { done(); run = {a, s, k, at: nChAt(ch[k])}; } }
      else { if (run && r[0] && r[0].insert != null && a === run.a && !(typeof r[0].insert === 'string' && r[0].insert[0] === '\n')) run = null; done(); }   // (typed over: a revision)
      x = nTxtPlay(x, d);
    }
    done(); const now = bare(nDocText({cur: nDoc.ops}));
    for (const R of runs) {
      const T = bare(R.s); if (now.includes(T) || nSnips().some(s => s.grave && bare(s.text).includes(T))) continue;
      const was = nPlayed(blank(), ch.slice(0, R.k)), del = was.slice(R.a, R.a + R.s.length); if (nDocText({cur: del.ops}) !== R.s) continue;
      const ids = new Set(del.ops.flatMap(o => String((o.attributes || {}).snip || '').split(' '))), own = lost().filter(s => ids.has(s.id)); if (!own.length) continue;
      if (await nBury({id: 'sn-late-' + own[0].id.slice(3), died: R.at, a: R.a, del, times: nPlayText(ch.slice(0, R.k)).times.slice(R.a, R.a + R.s.length), ctx: nDocText({cur: was.ops})})) await nUpsert([{...(all.find(x => x.id === N_LATED) || {id: N_LATED, kind: 'notemend', is_public: false, note: N_HUB}), ids: [...nLateIds(), ...own.map(s => s.id)]}], true);
    }
  } catch (e) { console.warn('INP: could not look for deleted words', e); } finally { nLateBusy = false; }
}
// the buttons, beside each thing on the graveyard's page
function nBackBtns() {
  const box = $('nBacks'), t = nView && nTagOf(nView.tag), on = !!t && !!t.graveyard && !nHist && !offline; if (!box) return; $('nEdWrap').classList.toggle('grave', on);
  box.innerHTML = !on ? '' : nView.segs.filter(x => x.own && (all.find(y => y.id === x.snip) || {}).grave).map(x => `<button class="nback" data-act="nback" data-v="${x.snip}"${nBackBusy ? ' disabled' : ''} title="Back where it was, with its tags" style="top:${nQ.getBounds(Math.min(x.vs, nQ.getLength() - 1)).top}px">Put it back</button>`).join('');
}
document.addEventListener('click', ev => { const b = ev.target.closest && ev.target.closest('[data-act="nback"]'); if (b && page === 'inp') nBack(b.dataset.v); });
