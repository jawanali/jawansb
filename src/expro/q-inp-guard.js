/* ===== INP: THE GUARD. INP can be open in several places at once (two tabs, your phone and your computer) without one saving
   over the other.
   - THE DOCHUB is only ever saved ON TOP OF THE VERSION THIS PAGE KNOWS: the save itself says "only if it's still that one"
     (its `updated`). If something else saved in between, nothing is written; the other writing is fetched, this page's own
     unsaved changes are moved onto it (both are kept), and it's saved again.
   - THE HISTORY: every open INP writes its own chunks (their ids end in this visit's code), so two can never add to the same one.
     Chunks are written only after the Dochub's save went through; until they're confirmed, their changes also ride along in the
     Dochub's row (`tail`), so if the page closes right between the two, the next INP to open puts them in place.
     `acks`: how many changes of each recent visit are in the Dochub (so a save that worked, but whose answer got lost, is
     recognized instead of being added twice).
   - TAGS, PASSAGES, MEMOS: each save gives a row a new `rev`. Before saving one, its rev is checked; if it changed elsewhere,
     the two are merged field by field against what this page last had (nothing added on either side is dropped).
   - When you come back to a page, and every 20 seconds while you're looking at it, it checks for newer writing and takes it in. --- */
const nSess = Math.random().toString(36).slice(2, 8);   // this visit
const nKnown = new Map();   // row id -> {row: as the site has it, at: when we learned it}
const nSeen = new Set();    // every version (of the Dochub or a row) this page has had: seeing one again is old news
let nHubTok = null, nBase = null, nBaseMins = 0, nAcked = 0;   // the Dochub on the site: its version, its document, its minutes, and how many of this visit's changes it has
let nTail = [];             // changes that are in the Dochub but not yet confirmed in the history: [{id, seq, at, ops}]
let nForeign = false;       // (set when writing from elsewhere was taken in)
const nChDue = new Map();   // history chunks still to write
const nRowRev = r => (r && r.rev) || null, nJ = x => JSON.stringify(x === undefined ? null : x);
const nKnow = r => { nKnown.set(r.id, {row: {...r}, at: Date.now()}); if (r.rev) nSeen.add(r.rev); };
const nKnowAll = () => { nKnown.clear(); all.filter(x => nPlain(x)).forEach(nKnow); };
const nPlain = r => isInpRow(r) && r.kind !== 'notechg' && r.id !== N_HUB;

// one thing at a time for rows: saves and looking for newer ones wait for each other
let nLineP = Promise.resolve();
const nLine = fn => { const p = nLineP.then(fn, fn); nLineP = p.catch(() => {}); return p; };

/* --- rows --- */
// two versions of a row that both came from `base`: what each changed is kept (ours is changed in place and returned)
function nMergeRow(base, ours, theirs) {
  base = base || {};
  for (const k of new Set([...Object.keys(base), ...Object.keys(ours), ...Object.keys(theirs)])) {
    if (k === 'id' || k === 'kind' || k === 'rev') continue;
    const b = nJ(base[k]), o = nJ(ours[k]), t = nJ(theirs[k]);
    if (t === b || t === o) continue;
    if (o === b) { if (theirs[k] === undefined) delete ours[k]; else ours[k] = theirs[k]; continue; }
    const B = base[k], O = ours[k], T = theirs[k];   // (changed in both places)
    if (k === 'versions' || k === 'edits' || k === 'names') { const has = new Set(); ours[k] = [...(T || []), ...(O || [])].filter(x => { const j = nJ(x); return !has.has(j) && has.add(j); }).sort((x, y) => (x.t || 0) - (y.t || 0)); }
    else if (Array.isArray(O) || Array.isArray(T)) { const had = new Set((B || []).map(nJ)), now = new Set((T || []).map(nJ)), mine = new Set((O || []).map(nJ));
      ours[k] = [...(O || []).filter(x => !had.has(nJ(x)) || now.has(nJ(x))), ...(T || []).filter(x => !had.has(nJ(x)) && !mine.has(nJ(x)))]; }
    else if (O && T && typeof O === 'object' && typeof T === 'object') { const m = {...T}; for (const q of new Set([...Object.keys(B || {}), ...Object.keys(O)])) if (nJ((B || {})[q]) !== nJ(O[q])) { if (O[q] === undefined) delete m[q]; else m[q] = O[q]; } ours[k] = m; }
    else if (k === 'title' && T) ours.names = [...(ours.names || []), {t: Date.now(), title: T}];   // (renamed in both places: this one's name stays, the other is noted)
    else if (k === 'updated' || k === 'died') ours[k] = O > T ? O : T;
  }
  return ours;
}
async function nGuardRows(rows) {   // before saving: anything changed elsewhere is merged in. false: couldn't check
  const old = rows.filter(r => nPlain(r) && nKnown.has(r.id)), get = [];
  for (let i = 0; i < old.length; i += 60) {
    const {data, error} = await sb.from('items').select('id,rev:data->>rev').in('id', old.slice(i, i + 60).map(r => r.id)); if (error) return error;
    data.forEach(d => { if ((d.rev || null) !== nRowRev(nKnown.get(d.id).row)) get.push(d.id); });
  }
  for (let i = 0; i < get.length; i += 40) {
    const {data, error} = await sb.from('items').select('*').in('id', get.slice(i, i + 40)); if (error) return error;
    data.map(toDoc).forEach(t => { nMergeRow(nKnown.get(t.id).row, rows.find(r => r.id === t.id), t); nKnow(t); });
  }
  return null;
}
async function nUpsertNow(rows, quiet) {
  if (offline) return false;   // (offline: read-only; new writing goes to the Offline Dochub)
  if (!inpLoaded && rows.some(isInpRow)) return false;   // (INP's writing hasn't arrived yet: never save over it)
  if (rows.some(r => r.id === N_HUB)) return false;   // (the Dochub is only saved by nHubSave)
  const same = r => { const k = nPlain(r) && nKnown.get(r.id); return !!k && nJ({...k.row, rev: 0, updated: 0}) === nJ({...r, rev: 0, updated: 0}); };
  const asked = rows; rows = rows.filter(r => !same(r));   // (exactly as the site already has it: nothing to save)
  asked.forEach(r => { if (!rows.includes(r)) { const i = all.findIndex(x => x.id === r.id); if (i >= 0) all[i] = r; } });
  if (!rows.length) return true;
  let error = await nGuardRows(rows);
  if (!error) { rows.filter(nPlain).forEach(r => { r.rev = nSess + '-' + qId('r'); nSeen.add(r.rev); }); ({error} = await sb.from('items').upsert(rows.map(row))); }
  if (error) { if (!quiet) flash('INP could not save: ' + error.message); return false; }
  rows.forEach(r => { const i = all.findIndex(x => x.id === r.id); if (i >= 0) all[i] = r; else all.push(r); if (nPlain(r)) nKnow(r); });
  if (rows.some(isInpRow)) nTell();
  return true;
}
const nUpsert = (rows, quiet) => nLine(() => nUpsertNow(rows, quiet));   // (quiet: nFlush says it itself, and tries again)

/* --- the Dochub --- */
// the changes riding along in the Dochub's row that the history doesn't have yet are put in place
function nTailFold(h) {
  (h.tail || []).forEach(e => {
    const i = all.findIndex(x => x.id === e.id), c = i >= 0 ? all[i] : {id: e.id, kind: 'notechg', is_public: false, note: N_HUB, seq: e.seq, ops: []};
    if (c.ops.length < e.at || c.ops.length >= e.at + e.ops.length) return;
    const n = {...c, ops: [...c.ops.slice(0, e.at), ...e.ops]}; if (i >= 0) all[i] = n; else all.push(n);
    nChDue.set(n.id, n); if (!nTail.some(x => x.id === e.id && x.at === e.at)) nTail.push(e);
  });
}
function nBaseIs(h) { nHubTok = h.updated || null; if (nHubTok) nSeen.add(nHubTok); nBase = new (nDelta())(h.cur || [{insert: '\n'}]); nBaseMins = h.mins || 0; }
// the same words with the same formatting? (however they happen to be cut into pieces)
function nSame(x, y) {
  const c = ops => { const l = []; ops.forEach(o => { const a = nJ(Object.entries(o.attributes || {}).sort((p, q) => p[0] < q[0] ? -1 : 1)), z = l[l.length - 1]; if (typeof o.insert === 'string' && z && z.a === a && typeof z.s === 'string') z.s += o.insert; else l.push({a, s: typeof o.insert === 'string' ? o.insert : o.insert === undefined ? nJ(o) : {e: o.insert}}); }); return nJ(l); };
  return x === y || c(x.ops) === c(y.ops);
}
/* THE LAST SAVES' EXACT CHANGES travel with the Dochub (its "steps": [{a: the version it changed, b: the version it made, d}],
   the latest 40, 60,000 characters at most). An INP that missed a few saves follows them one by one. Comparing the two texts
   instead (what's done when a step is missing) can only guess, and could put your words a few letters off. */
function nStepAdd(h, upd, doc) {
  const D = nDelta(), d = nPend.filter(c => !c.fix).reduce((x, c) => x.compose(new D(c.d)), new D());
  if (!nSame(nBase.compose(d), doc)) return undefined;
  const l = [...(h.steps || []), {a: nHubTok, b: upd, d: d.ops}].slice(-40); let n = nJ(l).length; while (l.length && n > 60000) n -= nJ(l.shift()).length + 1;
  return l.length ? l : undefined;
}
function nStepsTo(T, base, theirs) {   // what changed between this page's version (its landed changes included: base) and the site's; null: a step is missing
  const D = nDelta(), S = T.steps || [], i = S.findIndex(s => s.a === nHubTok), l = i < 0 ? [] : S.slice(i);
  if (!l.length || l[l.length - 1].b !== T.updated || l.some((s, k) => k && s.a !== l[k - 1].b)) return null;
  let doc = nBase, k = 0; while (!nSame(doc, base)) { if (k >= l.length) return null; doc = doc.compose(new D(l[k++].d)); }
  const d = l.slice(k).reduce((x, s) => x.compose(new D(s.d)), new D()); return nSame(base.compose(d), theirs) ? d : null;
}
// save the Dochub (and then its history). true: saved, false: failed, 'moved': something else saved first
async function nHubSave() {
  const h = nHub(), sent = nPend.length, doc = nDoc, text = nDocText({cur: doc.ops}).trim(), upd = new Date(Math.max(Date.now(), (Date.parse(nHubTok) || 0) + 1)).toISOString();
  let ch = null, tail = nTail;
  if (sent) {
    const last = nChunks(N_HUB).pop(), seq = Math.max(last ? last.seq : -1, nChunk ? nChunk.seq : -1) + 1;
    const c = nChunk && (nChunk.ops.length + sent) <= N_CHUNK ? nChunk : {id: `nc-${N_HUB}-${seq}-${nSess}`, kind: 'notechg', is_public: false, note: N_HUB, seq, ops: []};
    const ops = nPend.slice(0, sent); tail = [...nTail, {id: c.id, seq: c.seq, at: c.ops.length, ops}]; ch = {...c, ops: [...c.ops, ...ops]};
  }
  const acks = Object.fromEntries([...Object.entries(h.acks || {}).filter(([k]) => k !== nSess).slice(-11), [nSess, nAcked + sent]]);
  const hub = {...h, cur: doc.ops, html: undefined, text, words: text ? text.split(/\s+/).length : 0, updated: upd, rev: upd, mins: h.mins || 0, tail: tail.length ? tail : undefined, acks, steps: nStepAdd(h, upd, doc)};
  const {data, error} = await sb.from('items').update({data: row(hub).data}).eq('id', N_HUB).eq('data->>updated', nHubTok).select('id');
  if (error) return false;
  if (!data || !data.length) {   // (saved elsewhere... or, if the site still has the version we know, it just wouldn't take a save with a condition: saved the plain way)
    const c = await sb.from('items').select('id,upd:data->>updated').eq('id', N_HUB); if (c.error || !c.data || !c.data[0]) return false;
    if (c.data[0].upd !== nHubTok) return 'moved';
    const u = await sb.from('items').upsert([row(hub)]); if (u.error) return false;
  }
  const now = nHub(); hub.mins = Math.max(hub.mins, (now && now.mins) || 0);   // (a minute counted while it was saving)
  const i = all.findIndex(x => x.id === N_HUB); if (i >= 0) all[i] = hub; else all.push(hub);
  nHubTok = upd; nSeen.add(upd); nBase = doc; nBaseMins = h.mins || 0; nAcked += sent; nTail = tail;
  if (ch) { nChunk = ch; nPend = nPend.slice(sent); nChDue.set(ch.id, ch); const k = all.findIndex(x => x.id === ch.id); if (k >= 0) all[k] = ch; else all.push(ch); }
  await nChSave(); nTell();
  return true;
}
async function nChSave() {   // the history chunks (their changes are already safe in the Dochub's row)
  if (!nChDue.size) return true;
  const l = [...nChDue.values()], {error} = await sb.from('items').upsert(l.map(row)).then(r => r, e => ({error: e})); if (error) return false;
  l.forEach(c => { if (nChDue.get(c.id) === c) nChDue.delete(c.id); nTail = nTail.filter(e => !(e.id === c.id && e.at + e.ops.length <= c.ops.length)); });
  return true;
}

/* --- taking in what was saved elsewhere --- */
async function nFresh4() {   // every INP row that's new or changed on the site: {rows, ids (every one that's there)}; null: couldn't look
  const [l, chs] = await Promise.all([fetchPages(x => x.in('kind', INP_KINDS.filter(k => k !== 'notechg')), null, 'id,rev:data->>rev,upd:data->>updated'), fetchPages(x => x.eq('kind', 'notechg'), null, 'id,last:data->ops->-1->t')]);
  const want = l.filter(r => r.id === N_HUB ? r.upd !== nHubTok : !nKnown.has(r.id) || (r.rev || null) !== nRowRev(nKnown.get(r.id).row)).map(r => r.id);
  chs.forEach(({id, last}) => { const c = all.find(x => x.id === id), e = c && c.ops && c.ops[c.ops.length - 1]; if (!id.endsWith('-' + nSess) && (!c || !e || !last || e.t !== last)) want.push(id); });
  const rows = [];
  for (let i = 0; i < want.length; i += 40) { const {data, error} = await sb.from('items').select('*').in('id', want.slice(i, i + 40)); if (error) throw error; rows.push(...data.map(toDoc)); }
  return {rows, ids: new Set(l.map(r => r.id))};
}
// put them in place. since: when the look began (a row this page saved after that isn't "gone")
function nTake({rows, ids}, since, peer) {   // (peer: from the page beside this one)
  let hub = null, n = 0; const was = page === 'inp' && nView && !nHist ? nViewMake() : null, pos0 = was && nSnipPos({cur: nDoc.ops});
  rows.forEach(t => {
    if (t.id === N_HUB) { if (t.updated !== nHubTok && !nSeen.has(t.updated)) hub = t; return; }
    const i = all.findIndex(x => x.id === t.id), L = i >= 0 ? all[i] : null;
    if (t.kind === 'notechg') { if (t.id.endsWith('-' + nSess) || nChDue.has(t.id)) return; if (L) all[i] = t; else all.push(t); return; }
    const k = nKnown.get(t.id);
    if (k && t.rev && t.rev !== k.row.rev && nSeen.has(t.rev)) return;   // (an older answer arriving late)
    if (k && nRowRev(k.row) === nRowRev(t)) return;
    if (!L) all.push(t); else if (k && nJ({...L, rev: 0}) !== nJ({...k.row, rev: 0})) nMergeRow(k.row, L, t); else all[i] = t;
    nKnow(t); n++;
  });
  const gone = !ids ? [] : [...nKnown].filter(([id, k]) => !ids.has(id) && k.at < since).map(([id]) => id);   // (taken away elsewhere)
  if (gone.length) { gone.forEach(id => nKnown.delete(id)); all = all.filter(x => !gone.includes(x.id)); n += gone.length; }
  if (hub) nMergeHub(hub, !!was);
  if ((hub || n) && page === 'inp' && nPg) {
    if (nInId && !all.some(x => x.id === nInId)) nInClose(false);
    if (!nNavOn() && !all.some(x => x.id === nPg)) nav('/inp'); else if (nView) nReview(was, pos0);
    nSide(); nInfo(); nTagHead(); nDecor();
  }
  if (n) nDrawAll();
  if ((hub || n) && !peer) nPeerTell();
  return !!hub || n > 0;
}
/* Two changes made to the same version, put one after the other: {d: mine after theirs, t: theirs after mine}. (Like Quill's own
   transform, but careful when both wrote in the SAME SPOT, the end of the Dochub above all: words that carry on a sentence stay
   right behind it, and two new lines begun on the same empty line get a line each. So two people's typing never mixes.) */
function nXform(base, theirs, mine) {
  const D = nDelta(), I = ops => new D.OpIterator(ops), a = I(theirs.ops), b = I(mine.ops), text = nDocText({cur: base.ops}); let d = new D(), t = new D(), p = 0;
  const len = D.Op.length, runs = it => { const l = []; while (it.hasNext() && it.peekType() === 'insert') l.push(it.next()); return l; };
  const str = l => l.map(o => typeof o.insert === 'string' ? o.insert : '\u0001').join(''), ids = o => String((o && o.attributes || {}).snip || '').split(' ').filter(Boolean);
  while (a.hasNext() || b.hasNext()) {
    const ai = a.hasNext() && a.peekType() === 'insert', bi = b.hasNext() && b.peekType() === 'insert';
    if (ai || bi) {
      const A = ai ? runs(a) : [], B = bi ? runs(b) : [], x = str(A), y = str(B), n = A.reduce((k, o) => k + len(o), 0), m = B.reduce((k, o) => k + len(o), 0);
      let first = 't', sep = false;
      if (n && m) {
        if (!p || text[p - 1] === '\n') { if (p >= text.length || text[p] === '\n') { if (x.startsWith('\n') && !y.startsWith('\n')) first = 'd'; const l = first === 't' ? x : y, r = first === 't' ? y : x; sep = !l.endsWith('\n') && !r.startsWith('\n'); } }
        else if (x.startsWith('\n') !== y.startsWith('\n')) first = x.startsWith('\n') ? 'd' : 't';
        else if (!x.startsWith('\n')) { const L = ids(base.slice(p - 1, p).ops[0]), on = o => ids(o).some(i => L.includes(i)); if (on(B[0]) && !on(A[0])) first = 'd'; }
      }
      const nl = sep ? 1 : 0;
      if (first === 't') { if (n) d = d.retain(n); if (nl) d = d.insert('\n'); B.forEach(o => { d = d.push(o); }); A.forEach(o => { t = t.push(o); }); if (nl) t = t.insert('\n'); if (m) t = t.retain(m); }
      else { B.forEach(o => { d = d.push(o); }); if (nl) d = d.insert('\n'); if (n) d = d.retain(n); if (m) t = t.retain(m); if (nl) t = t.insert('\n'); A.forEach(o => { t = t.push(o); }); }
      continue;
    }
    const n = Math.min(a.peekLength(), b.peekLength()), x = a.next(n), y = b.next(n); p += n === Infinity ? 0 : n;
    if (x.delete) { if (!y.delete) t = t.push(x); continue; }
    if (y.delete) { d = d.push(y); continue; }
    if (n === Infinity) break;
    d = d.retain(n, D.AttributeMap.transform(x.attributes, y.attributes, true)); t = t.retain(n, x.attributes);
  }
  return {d: d.chop(), t: t.chop()};
}
// the Dochub was saved elsewhere: this page's unsaved changes are moved onto that version
function nMergeHub(T, later) {   // (later: the tag's page on the screen is seen to by nTake)
  const D = nDelta(), theirs = new D(T.cur || [{insert: '\n'}]), landed = Math.max(0, Math.min(nPend.length, ((T.acks || {})[nSess] || 0) - nAcked)), oldDoc = nDoc, L = nHub();
  let base = nPend.slice(0, landed).filter(c => !c.fix).reduce((d, c) => d.compose(new D(c.d)), nBase), pend = nPend.slice(landed).filter(c => !c.fix);   // (fix: a repair to the history only, the Dochub already has it)
  const whole = pend.reduce((d, c) => d.compose(new D(c.d)), base); if (!nSame(whole, nDoc)) { const f = base.diff(nDoc); pend = f.ops.length ? [{t: Date.now(), d: f.ops}] : []; }   // (always: the site's version + pend = what's on this page)
  let td = nStepsTo(T, base, theirs) || base.diff(theirs), moved = null;
  const oldCode = T.rev !== T.updated;   // (saved by an INP from before the guard, which may not have known about newer writing: nothing it lacks is taken away)
  let next;
  if (oldCode && td.ops.some(o => o.delete)) {
    td = new D(td.ops.map(o => o.delete ? {retain: o.delete} : o)); const mine = base.compose(td), rest = pend.reduce((d, c) => d.compose(new D(c.d)), new D());
    next = mine.compose(nXform(base, td, rest).d); const f = theirs.diff(next); pend = f.ops.length ? [{t: Date.now(), d: f.ops}] : [];
  } else {
    let t = td, on = base; pend = pend.map(c => { const d = new D(c.d), x = nXform(on, t, d); t = x.t; on = on.compose(d); return {t: c.t, d: x.d.ops}; }).filter(c => c.d.length);
    next = nPlayed(theirs, pend); moved = t;
  }
  // the site's version is what this page now stands on
  const mins = (T.mins || 0) + Math.max(0, ((L && L.mins) || 0) - nBaseMins); nForeign = nForeign || td.ops.length > 0;
  nBaseIs(T); nAcked = (T.acks || {})[nSess] || nAcked + landed; nChunk = null;
  const hub = {...T, mins}, i = all.findIndex(x => x.id === N_HUB); if (i >= 0) all[i] = hub; else all.push(hub);
  nTail = nTail.filter(e => nChDue.has(e.id)); nTailFold(T);
  const got = nTimesOf(theirs, nChanges(N_HUB)); nTimes = got.times; pend.forEach(c => nApplyTimes(nTimes, c.d, c.t));
  nDoc = next; nPend = got.fix ? [{t: 0, d: got.fix, fix: true}, ...pend] : pend; if (nPend.length) nDirty = true;
  if (nTimes.length !== nDoc.length() - 1) nTimes = Array(Math.max(0, nDoc.length() - 1)).fill(Date.now());
  // what's on the screen follows, with the cursor on the same words
  let mv = moved && nSame(oldDoc.compose(moved), nDoc) ? moved : null; if (!mv) try { mv = oldDoc.diff(nDoc); } catch (e) {}
  if (nGrave) { if (mv) nGrave.a = mv.transformPosition(nGrave.a); nGrave.vi = null; }
  if (!nQ || !nId || nHist || !mv || !mv.ops.length) return;
  if (nId === N_HUB && !nView) {
    const r = nQ.getSelection(), y = scrollY, w = {...nWin, a: mv.transformPosition(nWin.a, true), after: nWin.after ? nDoc.length() - mv.transformPosition(oldDoc.length() - nWin.after) : 0};
    const at = r && Math.max(0, mv.transformPosition(r.index + nWin.a, true) - w.a);
    nWinShow(w); nWinBar(); if (r) nQ.setSelection(Math.min(at, nQ.getLength() - 1), Math.min(r.length, nQ.getLength() - 1 - at), 'silent'); nQ.history.clear(); scrollTo(0, y);
  } else if (nView && !later) nRebuild();
}
// after the whole site reloads (saving in EXPRO does that): INP keeps what this page has, and takes in what's new
function nReloaded(fresh, was, since) {
  const mine = was.filter(isInpRow); all = [...all.filter(x => !isInpRow(x)), ...mine];
  const rows = fresh.filter(r => { if (r.kind !== 'notechg') return true; const c = was.find(x => x.id === r.id); return !c || (r.ops || []).length !== (c.ops || []).length; });
  if (nHist || nSaving) return nLook(true);   // (busy: looked at again in a moment)
  nTake({rows, ids: new Set(fresh.map(r => r.id))}, since);
}
// is there something newer?
let nLookT = 0, nLooking = false, nLookAt = 0, nMissed = false;
function nLook(full) { clearTimeout(nLookT); nLookT = setTimeout(() => nLookNow(full), Math.max(700, nLookAt + 3000 - Date.now())); }
async function nLookNow(full) {
  if (offline || !owner || !inpLoaded || !nDoc || nHist || nLooking || PANE) return;   // (the page beside hears from the main one)
  if (document.visibilityState === 'hidden') { nMissed = true; return; }   // (nobody's looking: when you're back)
  if (nSaving) return nLook(full);
  nLooking = true; nLookAt = Date.now();
  try {
    if (!full) { const {data, error} = await sb.from('items').select('id,upd:data->>updated').eq('id', N_HUB); if (error || !data || !data[0] || data[0].upd === nHubTok || nSeen.has(data[0].upd)) return; }
    await nLine(async () => { const since = Date.now(), f = await nFresh4(); if (nSaving || nHist) return nLook(true); if (nTake(f, since) && (nPend.length || nDirty)) nSoon(true); });
  } catch (e) { console.warn('INP: could not take in newer writing yet', e); } finally { nLooking = false; }
}
const nLine2 = (() => { try { return new BroadcastChannel('inp'); } catch (e) { return null; } })();   // (other tabs of this browser hear about a save right away)
let nTellT = 0; const nTell = () => { nPeerTell(); clearTimeout(nTellT); nTellT = setTimeout(() => nLine2 && nLine2.postMessage(nSess), 150); };
if (nLine2) nLine2.onmessage = ev => { const w = nPeerWin(); if (!(w && w.nSessIs && w.nSessIs() === ev.data)) nLook(true); };   // (the page beside this one hands its news over directly)
function nSessIs() { return nSess; }
let nAway = 0;
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') nAway = Date.now(); else if (nDoc) { nLookAt = 0; nLook(nMissed || Date.now() - nAway > 5000); nMissed = false; } });
setInterval(() => { if (page === 'inp' && document.visibilityState === 'visible' && Date.now() - nLookAt > 15000) nLookNow(); }, 20000);
if (inpLoaded) nKnowAll();   // (the writing arrived before this code did)
