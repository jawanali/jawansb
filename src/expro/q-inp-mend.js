/* ===== INP: THE HISTORY'S MISSING STRETCH (December 19, 2026), put back.
   What happened, before the guard (q-inp-guard.js): a save that didn't take lost 6 letters' changes at 3:31 PM, and at
   10:29 PM an INP left open since the afternoon saved its own old copy of one chunk of history (nc-nhub-116) over the changes
   made since (10:06 to 10:10 PM: 369 letters). The Dochub itself kept them, so the words are here, but the history no longer
   led to them, and playing it back went wrong from that day on.
   What this does: works those letters out from what's still saved (the Dochub as it is now, followed back; what was deleted
   again that evening from its passage's saved versions) and keeps them in ONE NEW ROW (N_MEND). The history's own chunks, the
   Dochub and the passages are never changed; without that row everything is as it was.
   It's only kept when the whole history, played with it, ends in exactly the Dochub: every letter, all the formatting.
   The row: {kind "notemend", at: [{id: a chunk, i: before which of its changes, skip: how many of them to pass over, ops}]} --- */
const N_MEND = 'nmend-1219';
// the history's changes, in order, with the missing ones in their place
function nMended(chunks, mend) {
  if (!mend || !mend.at) return chunks.flatMap(c => c.ops || []);
  return chunks.flatMap(c => {
    const l = c.ops || [], at = mend.at.filter(m => m.id === c.id).sort((a, b) => a.i - b.i); if (!at.length) return l;
    const out = []; let i = 0; at.forEach(m => { out.push(...l.slice(i, m.i), ...m.ops); i = m.i + (m.skip || 0); }); return [...out, ...l.slice(i)];
  });
}
function nMendMake(chunks, doc, snips) {   // the row's "at", or null (nothing to put back here, or it can't be done exactly)
  const D = nDelta(), get = s => chunks.find(c => c.id === `nc-${N_HUB}-${s}`), A = get(115), B = get(116), C = get(117), T0 = +new Date(2026, 11, 1), first = o => (o && o.d && o.d[0] && o.d[0].retain) || 0;
  if (!A || !B || !C || B.ops.length !== 83 || C.ops.length < 142 || !(B.ops[70].t < C.ops[0].t && C.ops[140].t < B.ops[71].t && B.ops[82].t < C.ops[141].t) || A.ops[0].t < T0) return null;
  const ia = chunks.indexOf(A), ib = chunks.indexOf(B), ic = chunks.indexOf(C); if (ib !== ia + 1 || ic !== ib + 1) return null;
  // the letters, one by one. A missing letter is a stand-in ({m}) until the Dochub says what it is
  const s = ['\n'], miss = [], wide = o => typeof o.retain === 'number' ? o.retain : 1; let ok = true;
  const put = d => { let i = 0;
    for (const o of d) {
      if (o.retain != null) { const n = wide(o); if (o.attributes) for (let k = i; k < i + n; k++) if (s[k] && s[k].m) Object.keys(o.attributes).forEach(a => s[k].touched.add(a)); i += n; }
      else if (o.delete != null) { if (i + o.delete > s.length) ok = false; s.splice(i, o.delete); }
      else { if (i > s.length) ok = false; const w = typeof o.insert === 'string' ? o.insert.split('') : [' ']; s.splice(i, 0, ...w); i += w.length; }
    } if (i > s.length) ok = false; };
  const gap = (n, g) => { const l = Array.from({length: n}, () => ({m: true, g, touched: new Set()})); miss.push(...l); s.splice(s.length - 1, 0, ...l); };
  chunks.slice(0, ia).forEach(c => c.ops.forEach(o => put(o.d))); if (!ok) return null;
  const at1 = s.length - 1, n1 = first(A.ops[0]) - at1; if (n1 < 1 || n1 > 100) return null; gap(n1, 1);
  [...A.ops, ...B.ops.slice(0, 71)].forEach(o => put(o.d)); if (!ok) return null;
  const at2 = s.length - 1, n2 = first(C.ops[0]) - at2; if (n2 < 1 || n2 > 5000 || first(B.ops[71]) !== at2) return null; gap(n2, 2);
  C.ops.slice(0, 141).forEach(o => put(o.d)); const late = s.length - 1;
  C.ops.slice(141).forEach(o => put(o.d)); chunks.slice(ic + 1).forEach(c => c.ops.forEach(o => put(o.d))); if (!ok) return null;
  // followed to today: every letter must be the Dochub's
  const now = doc.ops.flatMap(o => typeof o.insert === 'string' ? o.insert.split('').map(c => ({c, a: o.attributes})) : [{c: ' ', a: o.attributes, e: typeof o.insert !== 'string'}]);
  if (now.length !== s.length || s.some((x, i) => x.m ? now[i].e : x !== now[i].c)) return null;
  s.forEach((x, i) => { if (!x.m) return; x.c = now[i].c; const a = Object.entries(now[i].a || {}).filter(([k]) => !x.touched.has(k)); if (a.length) x.a = Object.fromEntries(a); });
  // deleted again since: from the passage it was in (the wording it had by then, the same length)
  const t1 = A.ops[0].t - 1, t2 = C.ops[0].t - 1, dead = []; miss.forEach((x, i) => { if (!x.c) { const z = dead[dead.length - 1]; if (z && z.at + z.n === i) z.n++; else dead.push({at: i, n: 1}); } });
  for (const r of dead) { const w = [...new Set(snips.flatMap(p => (p.versions || []).filter(v => v.t >= B.ops[70].t && v.t <= t2 + 1000 && (v.text || '').length === r.n).map(v => v.text)))];
    for (let k = 0; k < r.n; k++) miss[r.at + k].c = w.length === 1 ? w[0][k] : '·'; }
  // each missing line gets the time its passage was made
  const made = new Map(snips.map(p => [p.id, +new Date(p.created)])), ops = (g, at, lo, hi) => {
    const l = []; let t = 0, pos = at; miss.filter(x => x.g === g).forEach(x => {
      const id = String((x.a || {}).snip || '').split(' ').find(i => made.has(i)), w = made.get(id), u = w > lo && w <= hi ? Math.max(t, w) : t, z = l[l.length - 1], a = nJ(x.a);
      if (z && z.t === u && z.a === a) z.s += x.c; else l.push({t: u, a, at: x.a, s: x.c}); t = u; });
    const t0 = (l.find(x => x.t) || {t: hi}).t; return l.map(x => { const d = {t: x.t || t0, d: [{retain: pos}, x.at ? {insert: x.s, attributes: x.at} : {insert: x.s}]}; pos += x.s.length; return d; }); };
  // the line the old page added at 10:29 PM: it was in the Dochub until the next save from the other page, 11 minutes later
  const old = B.ops.slice(71), by = late - at2, n = old.reduce((k, o) => k + o.d.reduce((q, x) => q + (typeof x.insert === 'string' ? x.insert.length : 0) - (x.delete || 0), 0), 0);
  const line = [...old.map(o => ({...o, d: [{...o.d[0], retain: o.d[0].retain + by}, ...o.d.slice(1)]})), {t: C.ops[141].t - 1, d: [{retain: late}, {delete: n}]}];
  const mend = {at: [{id: A.id, i: 0, ops: ops(1, at1, chunks[ia - 1].ops.slice(-1)[0].t, t1)}, {id: B.id, i: 71, skip: old.length, ops: []}, {id: C.id, i: 0, ops: ops(2, at2, B.ops[70].t, t2)}, {id: C.id, i: 141, ops: line}]};
  const all = nMended(chunks, mend), end = nPlayText(all); if (!end.whole) return null;
  return nSame(nPlayed(new D([{insert: '\n'}]), all), doc) ? mend.at : null;
}
/* The one line that fell out of the Dochub that night (typed and tagged at 10:29 PM on the old page, gone with the other page's
   next save): put back at the Dochub's end, as the same passage with the same tag, because its writer asked for it.
   Only once: the history never held it, so when any change in the history carries this passage, it has been put back already
   (and if it isn't in the Dochub then, it was taken out on purpose, and stays out). */
const N_FELL = 'sn-mxvguhdtlui8';
function nFellDue() {
  const s = all.find(x => x.id === N_FELL); if (!s || !s.gone || !s.text || !(s.tags || []).some(t => all.some(x => x.id === t))) return null;
  return nPend.some(c => nJ(c.d).includes(N_FELL)) || nChunks(N_HUB).some(c => nJ(c.ops).includes(N_FELL)) || nJ(nDoc.ops).includes(N_FELL) ? null : s;
}
async function nFellBack() {
  if (!nFellDue()) return;
  const {data, error} = await sb.from('items').select('data').eq('id', N_FELL); if (error || !data.length || !data[0].data.gone) return;   // (another device may have just done it)
  const s = nFellDue(); if (!s || nUnsaved() || nHist) return;
  const D = nDelta(), L = nDoc.length(), txt = nDocText({cur: nDoc.ops}), ops = [...(L > 1 && txt[L - 2] !== '\n' ? [{insert: '\n'}] : []), {insert: s.text, attributes: {snip: s.id}}, {insert: '\n'}];
  nHubApply(new D([...(L > 1 ? [{retain: L - 1}] : []), ...ops]));
  if (nQ && nId === N_HUB && !nView && !nHist) { if (nWin.after) nWin.after += nDoc.length() - L; else { const n = nQ.getLength(); nQ.updateContents(new D([...(n > 1 ? [{retain: n - 1}] : []), ...ops]), 'silent'); } }
  nSnipDue = true; await nFlush(); const now = all.find(x => x.id === N_FELL); if (!now || now.gone) return;   // (not saved yet: the saving keeps trying by itself)
  if (nView && now.tags.includes(nView.tag)) nRebuild(); nSide(); nInfo(); nDecor(); if (typeof nDocSoon === 'function') nDocSoon();
  flash('Your line from December 19, 10:29 PM is back in the Dochub');
}
// a few seconds after INP opens, when everything is saved and nothing else is going on (once each)
let nMendT = 0;
const nMendDue = () => !all.some(x => x.id === N_MEND) || !!nFellDue();
function nMendSoon(ms = 4000) { clearTimeout(nMendT); if (offline || PANE || !nMendDue()) return; nMendT = setTimeout(nMendGo, ms); }
async function nMendGo() {
  if (!owner || !inpLoaded || !nDoc || offline) return;
  if (nUnsaved() || nHist || Date.now() - nLastEdit < 4000 || document.visibilityState === 'hidden') return nMendSoon();   // (you're writing, or it isn't the page you're looking at: later)
  if (!all.some(x => x.id === N_MEND)) {
    let at = null; try { at = nMendMake(nChunks(N_HUB), nDoc, all.filter(x => x.kind === 'snip')); } catch (e) { console.warn('INP: the history was left as it is', e); }
    if (at && await nUpsert([{id: N_MEND, kind: 'notemend', is_public: false, note: N_HUB, made: Date.now(), at}], true) && !nUnsaved()) {   // (unsaved: the times next to the words are read again the next time INP opens)
      nTimes = nTimesOf(nDoc, nChanges(N_HUB)).times; nInfo(); nDecor(); flash('The Dochub’s history plays back right again, December 19 included');
    }
  }
  if (nUnsaved() || nHist) return nMendSoon();
  await nFellBack();
}
