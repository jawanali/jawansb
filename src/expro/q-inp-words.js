/* ===== INP: WORDS (V0.0.7). All of this runs in your browser and only reads your writing: nothing is sent anywhere, and
   nothing in the Dochub changes unless you say so (tagging is always your keypress or your click).
   - COUNTS: how many times you've written a word or phrase in the Dochub, when first and last, and what time of day
     mostly. Right-click a word (or select a phrase, then right-click).
   - SHIFT+ENTER with nothing selected: a small menu at the cursor, to tag what you just wrote or go into a tag (below).
     Nothing ever shows up on its own while you write.
   - PHRASE TO TAG: "Make it a tag" names a new tag after the words, and lists every time you wrote them (with dates,
     to uncheck) to tag them all at once. For an existing tag: "Tag them with ...".
   - GATHER (sidebar): tick some tags, name a new one: they all go inside it.
   - WORDS (sidebar): the words and phrases you use most, what you say about yourself, heavy stretches, and tags that keep
     turning up near each other.
   Nothing new is saved by any of this except the tags and passages you make. --- */

const N_STOP = new Set(`a about above after again against all am an and any are aren't as at be because been before being below between both but by
can can't cannot could couldn't did didn't do does doesn't doing don't down during each few for from further had hadn't has hasn't have haven't having
he he'd he'll he's her here here's hers herself him himself his how how's i i'd i'll i'm i've if in into is isn't it it's its itself let's me more most
mustn't my myself no nor not of off on once only or other ought our ours ourselves out over own same shan't she she'd she'll she's should shouldn't so
some such than that that's the their theirs them themselves then there there's these they they'd they'll they're they've this those through to too
under until up very was wasn't we we'd we'll we're we've were weren't what what's when when's where where's which while who who's whom why why's with
won't would wouldn't you you'd you'll you're you've your yours yourself yourselves im ive id dont cant wont didnt doesnt isnt wasnt just like really also
got get gets getting go goes going gonna wanna gotta know think thing things one ones even still much many well yeah oh ok okay lol now then way
make made say said will can could would should might must shall us`.split(/\s+/));
// a small word list for the Words page (rough on purpose: it never leaves your browser)
const N_NEG = new Set(`sad sadness depressed depression depressing hopeless helpless worthless useless pathetic miserable lonely alone empty numb tired
exhausted drained anxious anxiety panic panicking afraid scared fear fearful terrified worried worry worrying stressed stress overwhelmed overwhelming
angry anger furious mad hate hated hating resent resentful bitter jealous ashamed shame guilty guilt embarrassed humiliated stupid idiot failure failed
failing fail loser broken hurt hurting pain painful suffering suffer cry crying cried tears sick awful terrible horrible bad worse worst ugly disgusting
gross shit shitty fuck fucked fucking damn hell sucks suck lost confused frustrated frustrating irritated annoyed restless trapped stuck dread dreading
grief grieving mourning regret regretting sorry insecure inadequate unworthy unlovable rejected abandoned betrayed paranoid nervous tense heavy dark
darkness bleak dead death die dying kill suicidal selfharm crisis mess disaster chaos ruined ruin vague doom doomed nothing nobody never`.split(/\s+/));
const N_POS = new Set(`happy happiness joy joyful glad grateful gratitude thankful content calm peaceful peace relaxed relief relieved hopeful hope
excited exciting inspired motivated proud pride confident strong love loved loving lovely beautiful wonderful amazing great good better best fun funny
laugh laughing laughed smile smiling enjoy enjoyed enjoying delight delighted fulfilled satisfied free freedom safe secure warm kind gentle healing
healed growth growing progress accomplished achievement success successful win won energized energetic alive clear focused curious playful brave
courage serene blessed lucky optimistic upbeat cheerful thrilled ecstatic elated awesome nice sweet cozy rested`.split(/\s+/));

/* --- the Dochub's words, lowercased (kept in step with it, worked out once per version) --- */
const nLowMemo = new WeakMap();
function nLow() {
  const t = nDocText({cur: nDoc.ops}); if (nLowMemo.has(nDoc.ops)) return nLowMemo.get(nDoc.ops);
  let l = t.toLowerCase().replace(/[‘’]/g, "'");
  if (l.length !== t.length) l = t.replace(/[\s\S]/gu, c => { const x = c.toLowerCase(); return x.length === c.length ? x : c; }).replace(/[‘’]/g, "'");
  nLowMemo.set(nDoc.ops, l); return l;
}
const nWordsOf = s => (s.toLowerCase().replace(/[‘’]/g, "'").match(/[\p{L}\p{N}]+(?:'[\p{L}\p{N}]+)*/gu) || []);
const nWNorm = s => nWordsOf(s).join(' ');
const nNoApos = k => k.replace(/'/g, '');   // ("it's" and "its" count as the same, for tag names and counts)
const nWordRe = w => [...nNoApos(w)].map(nReEsc).join("'?");
const nReEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// every place in the Dochub these words were written, in this order (any spacing or punctuation between them, on one line)
function nFindAll(words, cap = 3000) {
  if (!words.length || !nDoc) return [];
  const re = new RegExp(`(?<![\\p{L}\\p{N}'])${words.map(nWordRe).join("[^\\p{L}\\p{N}'\\n]+")}(?![\\p{L}\\p{N}])`, 'gu'), low = nLow(), out = [];
  for (let m; (m = re.exec(low)) && out.length < cap;) out.push([m.index, m.index + m[0].length]);
  return out;
}
const nWhenAt = i => nTimes[i] || 0;
const nShortDay = t => new Date(t).toLocaleDateString([], {month: 'short', day: 'numeric', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric'});
const nHourName = h => `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`;
// how often, since when, and mostly when
function nStats(words) {
  const hits = nFindAll(words), ts = hits.map(([a]) => nWhenAt(a)).filter(Boolean);
  const o = {n: hits.length, hits, first: ts.length ? Math.min(...ts) : 0, last: ts.length ? Math.max(...ts) : 0, days: new Set(ts.map(t => qDay(new Date(t)))).size};
  if (ts.length >= 4) {   // the 4 hours of the day that hold most of them
    const h = Array(24).fill(0); ts.forEach(t => h[new Date(t).getHours()]++);
    let best = 0, at = 0; for (let s = 0; s < 24; s++) { const n = h[s] + h[(s + 1) % 24] + h[(s + 2) % 24] + h[(s + 3) % 24]; if (n > best) { best = n; at = s; } }
    if (best / ts.length >= 0.5) o.mostly = `${nHourName(at)} and ${nHourName((at + 4) % 24)}`;
  }
  return o;
}
const nAllStop = ws => ws.every(w => N_STOP.has(w));
// the tags you could be invoking, by their name's words (not the graveyard, not names longer than 6 words)
function nTagNames() {
  const m = new Map(); nTags().forEach(t => { if (t.graveyard || !t.title) return; const k = nNoApos(nWNorm(t.title)), n = k.split(' ').length; if (k && n <= 6 && !m.has(k)) m.set(k, t); });
  return m;
}

/* --- right-click: the numbers for the word (or the selected words) --- */
function nStatHtml(m) {
  if (!m.stat) return '';
  const {words, shown} = m.stat, s = nStats(words), tag = nTagNames().get(nNoApos(words.join(' ')));
  if (!s.n) return '';
  const can = s.n >= 1 && !(tag && s.hits.every(([a, b]) => nHubHasTag(a, b, tag.id)));
  return `<div class="nhovs nstat"><small>"${esc(shown.length > 50 ? shown.slice(0, 47) + '...' : shown)}"</small>
    <span>Written ${s.n === 1 ? 'once' : s.n + ' times'}${s.n > 1 ? `${s.days > 1 ? ` on ${s.days} days` : ''} · first ${nShortDay(s.first)} · last ${nShortDay(s.last)}` : s.first ? ' · ' + nShortDay(s.first) : ''}</span>
    ${s.mostly ? `<small>Mostly between ${s.mostly}</small>` : ''}
    ${can ? `<button class="link" data-act="nmktag">${tag ? `Tag them with ${esc(nTagName(tag))}` : 'Make it a tag'}</button>` : ''}</div>`;
}
// do these Dochub words already carry this tag?
function nHubHasTag(a, b, tagId) {
  let p = 0, ok = false;
  for (const o of nDoc.ops) { const n = typeof o.insert === 'string' ? o.insert.length : 1; if (p + n > a && p < b) { const s = o.attributes && o.attributes.snip; if (!s || !s.split(' ').some(id => { const sn = all.find(x => x.id === id); return sn && sn.tags.includes(tagId); })) return false; ok = true; } if (p >= b) break; p += n; }
  return ok;
}
// the word under the mouse (for right-click with nothing selected)
function nWordUnder(x, y) {
  const cr = document.caretRangeFromPoint && document.caretRangeFromPoint(x, y); if (!cr || cr.startContainer.nodeType !== 3) return '';
  const t = cr.startContainer.textContent, i = cr.startOffset, re = /[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu;
  for (let m; (m = re.exec(t));) if (m.index <= i && i <= m.index + m[0].length) return m[0];
  return '';
}

/* --- PHRASE TO TAG: every time you wrote it, to tag at once --- */
let nMk = null;   // {words, shown, tag (an existing one), hits: [[a, b]], skip: Set, name}
function nMkOpen(words, shown) {
  const tag = nTagNames().get(nNoApos(words.join(' '))) || null, hits = nFindAll(words);
  nMk = {words, shown, tag, hits, skip: new Set(), name: tag ? nTagName(tag) : shown.replace(/\s+/g, ' ').trim()};
  nMkDraw();
}
function nMkDraw() {
  let box = $('nMk'); if (!nMk) { if (box) box.remove(); return; }
  if (!box) { box = document.body.appendChild(Object.assign(document.createElement('div'), {id: 'nMk'})); }
  const txt = nDocText({cur: nDoc.ops}), m = nMk, has = ([a, b]) => m.tag && nHubHasTag(a, b, m.tag.id);
  const todo = m.hits.filter(h => !has(h) && !m.skip.has(h[0])).length;
  box.innerHTML = `<div class="nmkc"><h4 class="qh">${m.tag ? 'TAG THEM' : 'MAKE IT A TAG'}</h4>
    ${m.tag ? `<p class="qsmall">Every time you wrote "${esc(m.shown)}", tagged ${esc(nTagName(m.tag))}.</p>` : `<input id="nMkName" value="${esc(m.name)}" placeholder="The tag's name" autocomplete="off" spellcheck="false">`}
    <p class="qsmall mute">${m.hits.length} time${m.hits.length === 1 ? '' : 's'} in the Dochub. Untick any that don't belong.</p>
    <div class="nmkl">${m.hits.map(([a, b]) => { const done = has([a, b]), t = nWhenAt(a);
      return `<label class="chk${done ? ' done' : ''}"><input type="checkbox" data-nmk="${a}"${done ? ' checked disabled' : m.skip.has(a) ? '' : ' checked'}><small>${t ? nShortDay(t) : ''}</small><span>${esc(txt.slice(Math.max(0, a - 40), a).replace(/^\S*\s/, '').replace(/\n/g, ' '))}<b>${esc(txt.slice(a, b))}</b>${esc(txt.slice(b, b + 50).replace(/\s\S*$/, '').replace(/\n/g, ' '))}</span>${done ? '<em>tagged</em>' : ''}</label>`; }).join('')}</div>
    <div class="xlbtns"><button class="go" data-act="nmkgo"${todo ? '' : ' disabled'}>TAG ${todo}</button><button class="go2" data-act="nmkx">CANCEL</button></div></div>`;
}
async function nMkGo() {
  const m = nMk; if (!m) return; const ni = $('nMkName'), name = m.tag ? '' : (ni ? ni.value : m.name).trim();
  if (!m.tag && !name) { flash('Give the tag a name'); return; }
  await nFlush();
  const t = m.tag || nTags().find(x => key(nTagName(x)) === key(name)) || await nMakeTag(name); if (!t) return;
  const todo = m.hits.filter(([a, b]) => !m.skip.has(a) && !nHubHasTag(a, b, t.id)).sort((x, y) => y[0] - x[0]);   // (from the end: earlier places don't move)
  const txt = nDocText({cur: nDoc.ops}), put = [];
  todo.forEach(([a, b]) => { const text = txt.slice(a, b), s = {id: qId('sn'), kind: 'snip', is_public: false, note: N_HUB, tags: [t.id], created: new Date().toISOString(), text, versions: [{t: Date.now(), text}]};
    put.push(s); all.push(s); nMarkHub(a, b - a, s.id); });
  nMk = null; nMkDraw();
  if (put.length && !await nUpsert(put)) return;
  await nGapNew(t.id, put.map(s => s.id));
  if (nView) nRebuild();
  nSide(); nInfo(); nTagHead(); nDecor(); await nFlush();
  flash(`Tagged ${put.length} time${put.length === 1 ? '' : 's'}: ${nTagName(t)}`);
}
// mark Dochub words as a passage, wherever they are (the editor shows them too if they're in what it holds)
function nMarkHub(a, len, id) {
  nHubApply(nSnipDelta(nDoc, a, len, id));
  if (!nView && nId === N_HUB && a >= nWin.a && a + len <= nWinB()) nQ.updateContents(nSnipDelta(nQ.getContents(), a - nWin.a, len, id), 'silent');
}
document.addEventListener('change', ev => { const a = ev.target.dataset && ev.target.dataset.nmk; if (a == null || !nMk) return; const k = +a; ev.target.checked ? nMk.skip.delete(k) : nMk.skip.add(k); const n = $('nMkName'); if (n) nMk.name = n.value; const l = document.querySelector('.nmkl'), y = l ? l.scrollTop : 0; nMkDraw(); const l2 = document.querySelector('.nmkl'); if (l2) l2.scrollTop = y; });
document.addEventListener('keydown', ev => { if (!nMk) return; if (ev.key === 'Escape') { nMk = null; nMkDraw(); } else if (ev.key === 'Enter' && ev.target.id === 'nMkName') { ev.preventDefault(); nMkGo(); } });

/* --- SHIFT+ENTER with nothing selected: a small menu at the cursor (nothing ever shows up on its own).
     Up/down to choose, Enter to take it, Escape to close. As you move over a choice, its words light up in the writing.
     - Call: the first choice when you just wrote (or selected) a tag's name: the words get the tag, and you go into it on a
       fresh line, to write in it.
     - Tags you just named: the tag names in what you wrote just before the cursor. Enter: those words get that tag (on
       a tag's page: that tag goes inside this one, right there; if it's already inside, the words get the tag).
     - Words to tag: the last few words before the cursor, short to long, up to the whole sentence, with how often
       you've written them. Enter: they're selected and the tag box opens, to name the tag (a new name makes it).
     - The box on top: type a tag's name (or a new one) and Enter: you go into that tag's page, and what you write there
       is under it (and in the Dochub too, as always). A new one made on a tag's page is inside that tag, where the cursor was. To come out, go back to the Dochub (on a tag's page it's in this
       menu: "Back to Dochub").
     On an empty line it starts with the box and your most used tags. --- */
let nPk = null;   // {cur, items, hi, q, top}
function nPickClose(back = true) {
  const o = nPk; nPk = null; const el = $('nPick'); if (el) el.remove(); const m = $('nPickMark'); if (m) m.remove();
  if (back && o && nQ && !nIdeaSee(o.cur)) { nQ.focus(); nQ.setSelection(o.cur, 0, 'silent'); }
}
function nPickOpen() {
  const r = nQ.getSelection(true); if (!r) return;
  const [line, off] = nQ.getLine(r.index), before = line ? nQ.getText(r.index - off, off) : '', base = r.index - off, low = before.toLowerCase().replace(/’/g, "'");
  const here = nView && nView.tag, items = [], seen = new Set();
  // tags named in this line before the cursor (the nearest first)
  if (low.trim()) {
    const found = [];
    nTagNames().forEach((t, k) => { if (t.id === here) return; const re = new RegExp(`(?<![\\p{L}\\p{N}'])${k.split(' ').map(nWordRe).join("[^\\p{L}\\p{N}'\\n]+")}(?![\\p{L}\\p{N}])`, 'gu'); let m, last = null; while ((m = re.exec(low))) last = m; if (last) found.push({t, a: base + last.index, b: base + last.index + last[0].length}); });
    found.sort((x, y) => y.b - x.b || (y.b - y.a) - (x.b - x.a)).forEach(({t, a, b}) => {
      if (seen.has(t.id) || items.length >= 8) return; seen.add(t.id);
      const inside = here && !(t.parents || []).includes(here) && !nUnderTag(t.id).has(here);
      items.push({type: 'call', t, a, b, html: `<i class="qsw" style="background:${nTagColor(t)}"></i>Call <b>${esc(nTagName(t))}</b><small>write in it</small>`});
      if (!inside && nEdHasTag(a, b, t.id)) return;
      items.push({type: 'tag', t, a, b, html: `<i class="qsw" style="background:${nTagColor(t)}"></i>${inside ? `Put <b>${esc(nTagName(t))}</b> inside this tag` : `Tag "${esc(nQ.getText(a, b - a))}" <b>${esc(nTagName(t))}</b>`}`});
    });
    // the last words before the cursor, in this sentence: 1 to 5 of them, then the whole sentence
    const sent = before.replace(/\s+$/, '');
    const sStart = (() => { const m = sent.match(/[.!?]["'”’)]*\s+(?=[^.!?]*[.!?]*$)/g); if (!m) return 0; const i = sent.lastIndexOf(m[m.length - 1]); return i + m[m.length - 1].length; })();
    const re = /[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu, toks = []; for (let m; (m = re.exec(sent));) if (m.index >= sStart) toks.push({w: m[0], i: m.index});
    const sets = []; for (let k = 1; k <= Math.min(5, toks.length); k++) sets.push(k); if (toks.length > 5) sets.push(toks.length);
    sets.forEach(k => {
      const part = toks.slice(-k), words = nWordsOf(part.map(x => x.w).join(' ')), a = base + part[0].i, b = base + part[k - 1].i + part[k - 1].w.length;
      if (k < toks.length && nAllStop(words) || items.some(x => x.a === a && x.b === b)) return;
      const n = k <= 8 ? nFindAll(words, 999).length : 1, txt = nQ.getText(a, b - a);
      items.push({type: 'words', a, b, html: `<span class="npkw">${esc(txt.length > 70 ? '...' + txt.slice(-67) : txt)}</span>${n > 1 ? `<small>${n} times</small>` : ''}`});
    });
  } else {   // an empty line: your most used tags, to go into
    const used = new Map(); nSnips().forEach(s => s.tags.forEach(t => used.set(t, (used.get(t) || 0) + 1)));
    nTags().filter(t => !t.graveyard && t.id !== here).sort((a, b) => (used.get(b.id) || 0) - (used.get(a.id) || 0)).slice(0, 5)
      .forEach(t => items.push({type: 'go', t, html: `<i class="qsw" style="background:${nTagColor(t)}"></i>Go into <b>${esc(nTagName(t))}</b>`}));
  }
  if (nId !== N_HUB) items.push({type: 'hub', html: 'Back to Dochub'});
  const c = nQ.getBounds(r.index), box = nQ.root.getBoundingClientRect();
  nPk = {cur: r.index, items, hi: low.trim() && items.length ? 0 : -1, q: '', top: {left: box.left + c.left, bottom: box.top + c.bottom, top: box.top + c.top}};
  nPickDraw();
}
function nPickList() {
  if (!nPk.q.trim()) return nPk.items;
  const q = key(nPk.q.trim()), l = nTags().filter(t => !t.graveyard && key(nTagName(t)).includes(q)).sort((a, b) => key(nTagName(b)).startsWith(q) - key(nTagName(a)).startsWith(q)).slice(0, 6);
  return [...l.map(t => ({type: 'go', t, html: `<i class="qsw" style="background:${nTagColor(t)}"></i>Go into <b>${esc(nTagName(t))}</b>`})),
    ...(l.some(t => key(nTagName(t)) === q) ? [] : [{type: 'new', name: nPk.q.trim(), html: `+ New tag "${esc(nPk.q.trim())}", and go into it`}])];
}
function nPickDraw() {
  let el = $('nPick'); if (!nPk) return;
  if (!el) el = document.body.appendChild(Object.assign(document.createElement('div'), {id: 'nPick'}));
  const its = nPickList(), hi = its.length && nPk.hi >= 0 ? Math.min(nPk.hi, its.length - 1) : -1;
  el.style.left = Math.max(8, Math.min(innerWidth - 340, nPk.top.left)) + 'px'; el.style.top = Math.min(innerHeight - 60, nPk.top.bottom + 6) + 'px';
  let grp = '';
  el.innerHTML = `<input id="nPkIn" value="${esc(nPk.q)}" placeholder="A tag to go into, or a new one" autocomplete="off" spellcheck="false"><div class="npkl">${its.map((it, i) => {
    const g = {call: 'Tags you just named', tag: 'Tags you just named', words: 'Tag these words', go: nPk.q.trim() ? '' : 'Go into a tag', new: '', hub: ''}[it.type], head = g && g !== grp ? `<small class="npkh">${g}</small>` : ''; if (g) grp = g;
    return head + `<button class="${i === hi ? 'hi' : ''}" data-npk="${i}">${it.html}</button>`; }).join('')}</div><small class="ntbk">Up and down to choose · Enter · Esc closes</small>`;
  const hgt = el.offsetHeight; if (nPk.top.bottom + 6 + hgt > innerHeight - 8 && nPk.top.top - 6 - hgt > 8) el.style.top = nPk.top.top - 6 - hgt + 'px';   // (no room below: above the line)
  const i = $('nPkIn'); i.focus(); i.setSelectionRange(i.value.length, i.value.length);
  // the chosen words, lit up in the writing
  let m = $('nPickMark'); const it = its[hi];
  if (it && it.a != null) {
    if (!m) m = document.body.appendChild(Object.assign(document.createElement('div'), {id: 'nPickMark'}));
    const b = nQ.getBounds(it.a, it.b - it.a), box = nQ.root.getBoundingClientRect();
    Object.assign(m.style, {left: box.left + b.left + scrollX - 1 + 'px', top: box.top + b.top + scrollY + 'px', width: b.width + 2 + 'px', height: b.height + 'px'});
  } else if (m) m.remove();
  const h = el.querySelector('button.hi'); if (h) h.scrollIntoView({block: 'nearest'});
}
async function nPickGo(it) {
  const o = nPk; if (!it || !o) return;
  if (it.type === 'words') { nPickClose(false); nQ.focus(); nQ.setSelection(it.a, it.b - it.a, 'silent'); const b = nQ.getBounds(it.a, it.b - it.a), box = nQ.root.getBoundingClientRect(); nTBOpen({target: 'text', index: it.a, length: it.b - it.a}, {left: box.left + b.left, bottom: box.top + b.bottom, top: box.top + b.top}); return; }
  if (it.type === 'call') { nPickClose(false); return nCall(it.t, it.a, it.b - it.a); }
  if (it.type === 'tag') {
    nPickClose(false);
    const inside = nView && nView.tag && !(it.t.parents || []).includes(nView.tag) && !nUnderTag(it.t.id).has(nView.tag);
    if (inside) { nMenuAt = {ids: [], sel: {index: it.a, length: it.b - it.a}, at: it.a, ref: true, q: '', when: Date.now()}; await nRefPut(it.t.id); flash(`${nTagName(it.t)} is inside ${nTagName(all.find(x => x.id === nId))} now`); return; }
    const id = await nTagSel(it.a, it.b - it.a, [it.t.id]); if (id) await nGapNew(it.t.id, id);
    nQ.focus(); nQ.setSelection(o.cur, 0, 'silent'); nSide(); nInfo(); nTagHead(); nDecor(); return;
  }
  const into = it.type === 'new' ? nBornIn() : null, after = into && nAfterAt(o.cur), line = into && !!nSpotAt(o.cur), from = nPg;
  nPickClose(false); await nFlush();
  if (it.type === 'hub') { nArchOff(); nav('/inp'); return; }
  const t = it.type === 'new' ? nTags().find(x => key(nTagName(x)) === key(it.name)) || await nMakeTag(it.name, into) : it.t; if (!t) return;
  const born = into && (t.parents || []).includes(into);   // (made on a tag's page: it's inside that tag, where you were)
  if (born) { if (line) nNewSit(t.id); else await nBornSit(into, [[t.id, after]]); }
  nArchOff(); nav('/inp/' + t.id); if (born && nPg === t.id) nBackTo = {id: t.id, from};   // (Escape: back to that page)
  setTimeout(() => { if (nId === t.id && nQ) { nQ.focus(); nQ.setSelection(nQ.getLength() - 1, 0, 'silent'); } }, 250);
}
document.addEventListener('keydown', ev => {
  if (!nPk || ev.target.id !== 'nPkIn') return;
  const its = nPickList();
  if (ev.key === 'Escape') { ev.preventDefault(); return nPickClose(); }
  if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); if (!its.length) return; nPk.hi = nPk.hi < 0 ? (ev.key === 'ArrowDown' ? 0 : its.length - 1) : (nPk.hi + (ev.key === 'ArrowDown' ? 1 : its.length - 1)) % its.length; return nPickDraw(); }
  if (ev.key === 'Enter') {
    ev.preventDefault(); const q = nPk.q.trim();
    if (nPk.hi >= 0 && its.length) return nPickGo(its[Math.min(nPk.hi, its.length - 1)]);
    if (q) { const t = nTags().find(x => key(nTagName(x)) === key(q)); return nPickGo(t ? {type: 'go', t} : {type: 'new', name: q}); }
    nPickClose();
  }
});
document.addEventListener('input', ev => { if (!nPk || ev.target.id !== 'nPkIn') return; nPk.q = ev.target.value; nPk.hi = nPk.q.trim() ? 0 : -1; nPickDraw(); });
document.addEventListener('mousedown', ev => {
  if (!nPk) return; const b = ev.target.closest && ev.target.closest('#nPick [data-npk]');
  if (b) { ev.preventDefault(); nPickGo(nPickList()[+b.dataset.npk]); return; }
  if (!ev.target.closest('#nPick')) nPickClose(false);
});
addEventListener('scroll', ev => { if (nPk && !(ev.target.closest && ev.target.closest('#nPick'))) nPickClose(false); }, {passive: true, capture: true});
// CALL a tag: the words you wrote to call it get the tag, and you go into its page, on a new line at the end, to write in it
async function nCall(t, index, length) {
  if (length && !nEdHasTag(index, index + length, t.id)) { const id = await nTagSel(index, length, [t.id]); if (id) await nGapNew(t.id, id); }
  await nFlush(); nArchOff(); nav('/inp/' + t.id);
  setTimeout(() => {
    if (nId !== t.id || !nQ) return; nQ.focus();
    const end = nQ.getLength() - 1, [line] = nQ.getLine(end);
    if (line && line.length() > 1) { nQ.insertText(end, '\n', 'user'); }
    nQ.setSelection(nQ.getLength() - 1, 0, 'user'); nQ.scrollSelectionIntoView && nQ.scrollSelectionIntoView();
  }, 250);
}
function nEdHasTag(a, b, tagId) {   // do these words in the editor already carry this tag?
  const ops = nQ.getContents(a, b - a).ops; if (!ops.length) return false;
  return ops.every(o => { const s = o.attributes && o.attributes.snip; return s && s.split(' ').some(id => { const sn = all.find(x => x.id === id); return sn && sn.tags.includes(tagId); }); });
}

/* --- GATHER: tick tags in the sidebar, name a new tag: they go inside it --- */
let nGath = null;   // {ids: Set}
const nGathHtml = () => !nGath ? '' : `<div class="ngath"><small>Tick the tags to gather, then name the tag that holds them</small><input id="nGathName" placeholder="New tag's name" autocomplete="off" spellcheck="false" value="${esc(nGath.name || '')}"><div class="xlbtns"><button class="go" data-act="ngathgo"${nGath.ids.size ? '' : ' disabled'}>GATHER ${nGath.ids.size}</button><button class="go2" data-act="ngathx">CANCEL</button></div></div>`;
async function nGathGo() {
  const name = ($('nGathName') || {}).value || ''; if (!name.trim()) { flash("Name the tag that holds them"); return; }
  const kids = [...nGath.ids].map(id => all.find(x => x.id === id)).filter(Boolean); if (!kids.length) return;
  await nFlush();
  const t = nTags().find(x => key(nTagName(x)) === key(name.trim())) || await nMakeTag(name); if (!t) return;
  const ok = kids.filter(k => k.id !== t.id && !nUnderTag(k.id).has(t.id));
  if (!await nUpsert(ok.map(k => ({...k, parents: [...new Set([...(k.parents || []), t.id])]})))) return;
  nGath = null; flash(`${ok.length} tag${ok.length === 1 ? '' : 's'} inside ${nTagName(t)}, now level ${nLevel(all.find(x => x.id === t.id))}`);
  nav('/inp/' + t.id);
}
document.addEventListener('input', ev => { if (ev.target.id === 'nGathName' && nGath) nGath.name = ev.target.value; });
document.addEventListener('keydown', ev => { if (ev.target.id === 'nGathName' && ev.key === 'Enter') { ev.preventDefault(); nGathGo(); } else if (ev.target.id === 'nGathName' && ev.key === 'Escape') { nGath = null; nSide(); } });

/* --- WORDS: a page of what your writing says, worked out when you open it --- */
function nWordsDraw() {
  const a = $('nArch'); a.innerHTML = '<p class="mute">Counting...</p>';
  setTimeout(() => { if (nArch === 'words') a.innerHTML = nWordsHtml(); }, 30);
}
function nFindGo(v) { nSideShow(); nQ0 = v; $('nFind').value = v; nSide(); $('nFind').focus(); }
function nGathWith(v) { nSideShow(); nGath = {ids: new Set(v.split(' ')), name: ''}; nSide(); const i = $('nGathName'); if (i) i.focus(); }
function nWordsHtml() {
  const low = nLow(), txt = nDocText({cur: nDoc.ops}), re = /[\p{L}\p{N}]+(?:'[\p{L}\p{N}]+)*/gu;
  const one = new Map(), grams = new Map(), me = new Map(), weeks = new Map(), heavy = [];
  // sentence by sentence: single words, runs of 2 to 5, and what comes after "I'm", "I am", "I feel"...
  let ls = 0;
  for (const para of low.split('\n')) {
    const toks = []; for (let m; (m = re.exec(para));) toks.push({w: m[0], i: m.index}); re.lastIndex = 0;
    const t0 = nTimes[ls] || 0, wk = t0 ? qMon(qDay(new Date(t0))) : null;
    let neg = 0, pos = 0;
    toks.forEach(x => { if (N_NEG.has(x.w)) neg++; if (N_POS.has(x.w)) pos++; if (!N_STOP.has(x.w) && x.w.length > 2 && !/^\d+$/.test(x.w)) one.set(x.w, (one.get(x.w) || 0) + 1); });
    if (wk) { const o = weeks.get(wk) || {n: 0, neg: 0, pos: 0}; o.n += toks.length; o.neg += neg; o.pos += pos; weeks.set(wk, o); }
    if (toks.length >= 8 && neg >= 3 && neg / toks.length >= 0.12) heavy.push({at: ls, t: t0, neg, n: toks.length, text: txt.slice(ls, ls + para.length)});
    // runs, never across a sentence's end
    const sents = []; let cur = []; toks.forEach((x, k) => { cur.push(x.w); const gap = k + 1 < toks.length ? para.slice(x.i + x.w.length, toks[k + 1].i) : '.'; if (/[.!?;:]/.test(gap)) { sents.push(cur); cur = []; } }); if (cur.length) sents.push(cur);
    sents.forEach(s => {
      for (let n = 2; n <= 5; n++) for (let i = 0; i + n <= s.length; i++) { const g = s.slice(i, i + n); if (g.filter(w => !N_STOP.has(w)).length < 2) continue; const k = g.join(' '); grams.set(k, (grams.get(k) || 0) + 1); }
      for (let i = 0; i < s.length; i++) {
        const lead = s[i] === "i'm" || s[i] === 'im' ? 1 : s[i] === 'i' && ['am', 'feel', 'felt'].includes(s[i + 1]) ? 2 : 0; if (!lead) continue;
        const rest = s.slice(i + lead, i + lead + 4); if (!rest.length || nAllStop(rest)) continue;
        for (let n = Math.min(4, rest.length); n >= 1; n--) { const c = rest.slice(0, n); if (nAllStop(c) || N_STOP.has(c[n - 1])) continue; const k = (lead === 2 ? 'I ' + s[i + 1] : "I'm") + ' ' + c.join(' '); me.set(k, (me.get(k) || 0) + 1); }
      }
    });
    ls += para.length + 1;
  }
  const top = (m, n, min) => [...m.entries()].filter(([, c]) => c >= min).sort((a, b) => b[1] - a[1]).slice(0, n);
  // phrases: the longest version of each (a shorter one that's almost always part of a longer one goes)
  const g = top(grams, 400, 4), keep = g.filter(([k, c]) => !g.some(([k2, c2]) => k2 !== k && k2.length > k.length && (' ' + k2 + ' ').includes(' ' + k + ' ') && c2 >= c * 0.8)).slice(0, 30);
  const mine = top(me, 200, 3), mineK = mine.filter(([k, c]) => !mine.some(([k2, c2]) => k2 !== k && k2.startsWith(k + ' ') && c2 >= c * 0.8)).slice(0, 15);
  const names = nTagNames(), chip = (k, c) => `<button class="nwchip" data-act="nwfind" data-v="${esc(k)}">${esc(k)}<small>${c}</small></button>`;
  const phrase = ([k, c]) => `<div class="nwrow"><button class="link" data-act="nwfind" data-v="${esc(k)}">${esc(k)}</button><small>${c} times</small>${names.has(nNoApos(k)) ? `<small class="mute">a tag</small>` : `<button class="link" data-act="nwmk" data-v="${esc(k)}">Make it a tag</button>`}</div>`;
  const wl = [...weeks.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-12), mx = Math.max(1, ...wl.map(([, o]) => o.n ? o.neg / o.n : 0), ...wl.map(([, o]) => o.n ? o.pos / o.n : 0));
  const tone = wl.length ? `<div class="nwtone">${wl.map(([k, o]) => `<div title="${o.n} words: ${o.neg} heavy, ${o.pos} light"><small>${qFmt(k, {month: 'short', day: 'numeric'})}</small><i class="neg" style="width:${(o.n ? o.neg / o.n / mx : 0) * 100}%"></i><i class="pos" style="width:${(o.n ? o.pos / o.n / mx : 0) * 100}%"></i></div>`).join('')}</div>` : '';
  const hv = heavy.sort((a, b) => b.t - a.t).slice(0, 12);
  const groups = nTagGroups();
  return `<div class="nwords"><h2>Words</h2><p class="mute qsmall">Counted in your browser from the Dochub as it is now. Nothing here leaves it.</p>
    <h4 class="qh">THE WORDS YOU USE MOST</h4><div class="nwchips">${top(one, 40, 2).map(([k, c]) => chip(k, c)).join('') || '<span class="mute">Not enough writing yet.</span>'}</div>
    <h4 class="qh">PHRASES YOU RETURN TO</h4>${keep.map(phrase).join('') || '<p class="mute qsmall">None yet: a phrase shows up here once you\'ve written it 4 times.</p>'}
    <h4 class="qh">WHAT YOU SAY ABOUT YOURSELF</h4>${mineK.map(([k, c]) => `<div class="nwrow"><button class="link" data-act="nwfind" data-v="${esc(k.replace(/^I'm /, "i'm ").replace(/^I /, 'i '))}">${esc(k)}</button><small>${c} times</small></div>`).join('') || '<p class="mute qsmall">Nothing you\'ve said about yourself 3 times yet.</p>'}
    <h4 class="qh">HEAVY AND LIGHT, WEEK BY WEEK</h4><p class="mute qsmall">The share of words that are heavy (left) and light (right), from a short list of feeling words.</p>${tone}
    <h4 class="qh">HEAVY STRETCHES</h4>${hv.map(h => `<button class="nwheavy" data-act="njump" data-v="${h.at}" data-k="0"><small>${h.t ? nShortDay(h.t) : ''} · ${h.neg} heavy words</small><span>${esc(h.text.length > 180 ? h.text.slice(0, 180).replace(/\s+\S*$/, '') + '...' : h.text)}</span></button>`).join('') || '<p class="mute qsmall">None found.</p>'}
    <h4 class="qh">TAGS THAT KEEP TURNING UP TOGETHER</h4>${groups.map(gr => `<div class="nwrow"><span class="qchips">${gr.ids.map(id => nTagChip(all.find(x => x.id === id))).join('')}</span><small>${gr.n} times near each other</small><button class="link" data-act="nwgath" data-v="${gr.ids.join(' ')}">Gather</button></div>`).join('') || '<p class="mute qsmall">Nothing yet: tags show up here when their passages keep landing close together.</p>'}
  </div>`;
}
// tags whose passages keep landing close together in the Dochub (within about a page), and aren't one inside the other yet
function nTagGroups() {
  const pos = nSnipPos({cur: nDoc.ops}), sn = nSnips().filter(s => !s.gone && !s.cur && !s.in && pos.has(s.id) && !s.tags.some(t => (all.find(x => x.id === t) || {}).graveyard)).map(s => ({a: pos.get(s.id)[0], tags: s.tags})).sort((x, y) => x.a - y.a);
  const pc = new Map(), rel = (x, y) => nUnderTag(x).has(y) || nUnderTag(y).has(x);
  for (let i = 0; i < sn.length; i++) for (let j = i + 1; j < sn.length && sn[j].a - sn[i].a < 1500; j++)
    sn[i].tags.forEach(x => sn[j].tags.forEach(y => { if (x === y || rel(x, y)) return; const k = x < y ? x + ' ' + y : y + ' ' + x; pc.set(k, (pc.get(k) || 0) + 1); }));
  const edges = [...pc.entries()].filter(([, c]) => c >= 3).sort((a, b) => b[1] - a[1]), grp = new Map();
  edges.forEach(([k, c]) => { const [x, y] = k.split(' '), gx = grp.get(x), gy = grp.get(y);
    if (gx && gy) { if (gx !== gy && gx.ids.length + gy.ids.length <= 6) { gx.ids.push(...gy.ids); gx.n += gy.n + c; gy.ids.forEach(id => grp.set(id, gx)); } }
    else if (gx || gy) { const g = gx || gy; if (g.ids.length < 6) { g.ids.push(gx ? y : x); g.n += c; grp.set(gx ? y : x, g); } }
    else { const g = {ids: [x, y], n: c}; grp.set(x, g); grp.set(y, g); } });
  return [...new Set(grp.values())].filter(g => g.ids.every(id => all.some(x => x.id === id))).sort((a, b) => b.n - a.n).slice(0, 5);
}

/* --- clicks --- */
document.addEventListener('click', async ev => {
  const b = ev.target.closest && ev.target.closest('[data-act]'); if (!b || page !== 'inp') return;
  const a = b.dataset.act, v = b.dataset.v;
  if (a === 'nmktag') { const m = nMenuAt; nHovHide(); if (m && m.stat) nMkOpen(m.stat.words, m.stat.shown); }
  else if (a === 'npick') { if (!nQ || nHist) return; const r = nQ.getSelection(true); if (r && r.length) { const bb = nQ.getBounds(r.index, r.length), box = nQ.root.getBoundingClientRect(); nTBOpen({target: 'text', index: r.index, length: r.length}, {left: box.left + bb.left, bottom: box.top + bb.bottom, top: box.top + bb.top}); } else nPickOpen(); }
  else if (a === 'nmkgo') nMkGo();
  else if (a === 'nmkx') { nMk = null; nMkDraw(); }
  else if (a === 'nwfind') (PANE ? window.parent : window).nFindGo(v);
  else if (a === 'nwmk') nMkOpen(nWordsOf(v), v);
  else if (a === 'nwgath') (PANE ? window.parent : window).nGathWith(v);
  else if (a === 'ngather') { nGath = nGath ? null : {ids: new Set(), name: ''}; nSide(); const i = $('nGathName'); if (i) i.focus(); }
  else if (a === 'ngpick' && nGath) { ev.preventDefault(); nGath.ids.has(v) ? nGath.ids.delete(v) : nGath.ids.add(v); const n = $('nGathName'); if (n) nGath.name = n.value; nSide(); }
  else if (a === 'ngathgo') nGathGo();
  else if (a === 'ngathx') { nGath = null; nSide(); }
});
