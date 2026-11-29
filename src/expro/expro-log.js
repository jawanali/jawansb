/* ===== EXPRO: THE ONE LOG FORM, step 3 of the redesign (loads last). The form is EXP's own; this adds to it, on EXP and
   EXPRO alike:
   - WHEN: Already happened, Starting now (it runs until you press DONE), or Planned (with a time: on the calendar and
     Google; without one: waiting under RUNNING AND PLANNED until you start it).
   - SIDEQUESTS: the title is the quest; pick one of its sidequests or make one on the spot, as deep as you like.
   - The extra fields your tags ask for, and at least one tag on everything.
   - Finishing a whole quest posts a completion that lists everything you did in it.
   Saved besides your logs: {kind "run"} something running now, {kind "plan"} planned without a time. Both private.
   app.js calls xlgOpen, xlgDraw and xlgSave. */

const xlgQ = () => xtModel();
const xlgNorm = s => String(s || '').trim().toLowerCase();
function xlgFind(m, title) {   // the quest by that name: one that isn't inside another first
  const n = xlgNorm(title); if (!n) return null;
  const l = [...m.quests.values()].filter(q => xlgNorm(q.title) === n);
  return l.find(q => !m.parents.has(q.id)) || l[0] || null;
}
function xlgChain(m, id) {   // the quests down to this one, from the top
  const out = []; while (id && m.quests.has(id) && !out.includes(id)) { out.unshift(id); id = (m.parents.get(id) || [])[0]; } return out;
}
// the sidequest path as it stands: [{id (a quest there already) or null, name}]
const xlgSubsOf = (m, id) => ((m.quests.get(id) || {}).subs || []).map(s => m.quests.get(s.q)).filter(Boolean);
const xlgIsNew = () => !draft.old || draft.lg.ending || wasDraft();
const xlgTagChain = m => draft.types.map(n => m.byName.get(key(n))).filter(Boolean).flatMap(m.up);
function xlgPattern(m) { for (const i of xlgTagChain(m)) { const p = (m.tags.get(i) || {}).pattern; if (p && p.length) return p; } return []; }
function xlgFields(m) {   // what your tags ask for (movie and music have their own sections already)
  const seen = new Set(), out = [];
  for (const i of xlgTagChain(m)) { if (i === 'tg-movie' || i === 'tg-music') continue; for (const f of (m.tags.get(i) || {}).fields || []) if (!seen.has(xlgNorm(f.name))) { seen.add(xlgNorm(f.name)); out.push(f); } }
  return out;
}

// what a quest still needs: its sidequests that aren't optional, don't fail it, and aren't done (counting the ones in "now")
const xlgOpenSubs = (get, q, now = new Set()) => ((q && q.subs) || []).filter(s => !s.opt && !s.fail && !now.has(s.q) && !(get(s.q) || {}).done);
// true when this log does the last one. Never by itself for new sidequests, or where they're made as you go (chapters, pages, episodes)
function xlgAuto(m, q, path) {
  if (!q || !path.length || path.some(p => !p.id)) return false;
  for (const t of (q.tags || []).flatMap(m.up)) if (((m.tags.get(t) || {}).pattern || []).length) return false;
  const leaf = m.quests.get(path[path.length - 1].id);
  return !!leaf && !leaf.done && !xlgOpenSubs(i => m.quests.get(i), leaf).length && !xlgOpenSubs(i => m.quests.get(i), q, new Set(path.map(p => p.id))).length;
}

/* --- opening the form --- */
function xlgOpen(kind, old) {
  const box = id => $(id);
  ['xlgWhen', 'xlgAll', 'xlgSub', 'xlgTags', 'xlgFields'].forEach(id => { if (box(id)) box(id).innerHTML = ''; });
  ['time', 'rating', 'photos', 'tags', 'desc'].forEach(s => { const e = $('secs').querySelector(`[data-sec="${s}"]`); if (e) e.hidden = kind === 'b' && e.classList.contains('xe'); });
  $('pub').parentElement.hidden = false; $('pvbtn').hidden = false; $('t').removeAttribute('list');
  $('secs').querySelector('[data-sec="title"] label').textContent = kind === 'b' ? 'Title' : 'Quest';
  if (kind === 'b') { draft.lg = null; return; }
  if (!old) $('mh').textContent = 'Log';
  const n = new Date();
  draft.lg = {mode: 'done', path: [], typed: '', all: null, nosave: false, f: JSON.parse(JSON.stringify((old && old.f) || {})), ending: !!(old && old.ending),
    act: old ? old.kind === 'act' : page === 'expro', plan: {due: '', days: [], weekly: false}};
  if (old && old.lgPath) draft.lg.path = old.lgPath.map(x => ({...x}));
  if (old && !old.title) draft.lg.path = [];
  if (!xlgIsNew()) return xlgDraw();
  $('t').setAttribute('list', 'xlgList'); $('t').placeholder = 'What is it?';
  if (draft.lg.ending) {
    const m = xlgQ(), run = old.run, chain = xlgChain(m, (run.quests || [])[0]);
    if (chain.length) { $('t').value = m.quests.get(chain[0]).title; draft.lg.path = chain.slice(1).map(id => ({id, name: m.quests.get(id).title})); }
    $('mh').textContent = 'Done'; $('go').textContent = 'LOG'; $('sd').hidden = true;
  }
  xlgDraw();
}

/* --- drawing what this adds (again whenever the tags or the quest change) --- */
// the times say what this is: both in the past, it happened; started (or starting now) and not over, it's running;
// starting later, or no time at all, it's planned
function xlgMode() {
  if (!xlgIsNew() || draft.lg.ending) return 'done';
  const s = $('s').value, e = $('e').value, soon = Date.now() + 5 * 6e4;
  if (!s || +new Date(s) > soon) return 'plan';
  return !e || +new Date(e) > soon ? 'start' : 'done';
}
const xlgPlanHtml = (p, timed) => timed ? `<label class="chk"><input type="checkbox" data-xg="weekly"${p.weekly ? ' checked' : ''}> Every week</label>`
  : `<label>Due by (optional)</label><input type="date" data-xg="due" value="${p.due}"><label>On these days (optional)</label><div class="xltogs">${['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d, i) => `<button type="button" class="tag${p.days.includes(i) ? ' on' : ''}" data-act="xgday" data-v="${i}">${d}</button>`).join('')}</div>`;
function xlgDraw() {
  const g = draft && draft.lg; if (!g || !$('xlgSub')) return;
  const m = xlgQ(), q = xlgFind(m, $('t').value), isNew = xlgIsNew();
  if (isNew) {
    g.mode = xlgMode();
    $('xlgWhen').innerHTML = `${g.ending ? '' : `<button type="button" class="link" data-act="xgnotime">No time yet</button>`}${g.mode === 'plan' ? xlgPlanHtml(g.plan, !!$('s').value) : ''}`;
    const sec = s => $('secs').querySelector(`[data-sec="${s}"]`);
    sec('rating').hidden = g.mode !== 'done'; sec('photos').hidden = sec('tags').hidden = g.mode === 'plan';
    $('pub').parentElement.hidden = g.mode === 'plan'; $('pvbtn').hidden = g.mode !== 'done';
    $('sd').hidden = g.mode !== 'done' || g.ending || (!!draft.old && !wasDraft());
    $('go').textContent = g.mode === 'start' ? 'START' : g.mode === 'plan' ? 'PLAN' : 'LOG';
    $('xlgList') || document.body.insertAdjacentHTML('beforeend', '<datalist id="xlgList"></datalist>');
    $('xlgList').innerHTML = [...new Set([...m.quests.values()].filter(x => !m.parents.has(x.id) && !x.done).map(x => x.title))].map(t => `<option value="${esc(t)}">`).join('');
    // the sidequests
    let at = q, rows = '';
    for (let d = 0; at && d <= g.path.length; d++) {
      const subs = xlgSubsOf(m, at.id), cur = g.path[d];
      if (!subs.length || (cur && !cur.id)) break;
      rows += `<div class="xgsubs"><small>${d ? esc(at.title) : 'Sidequest'}</small>${subs.map(s => `<button type="button" class="tag${cur && cur.id === s.id ? ' on' : ''}${s.done ? ' xgdone' : ''}" data-act="xgsub" data-k="${d}" data-v="${esc(s.id)}">${esc(s.title)}</button>`).join('')}</div>`;
      at = cur ? m.quests.get(cur.id) : null;
    }
    const pat = xlgPattern(m), deep = g.path[g.path.length - 1];
    const made = g.path.filter(p => !p.id);
    if ($('t').value.trim()) rows += `${made.length ? `<div class="xgsubs"><small>New</small>${made.map(p => `<button type="button" class="tag on" data-act="xgcut" data-v="${g.path.indexOf(p)}">${esc(p.name)} x</button>`).join('')}</div>` : ''}
      <div class="xgsubs">${pat.map(p => `<button type="button" class="tag" data-act="xgpat" data-v="${esc(p)}">+ ${esc(p)}</button>`).join('')}</div>
      <div class="xgadd"><input id="xgNew" maxlength="60" autocomplete="off" placeholder="${deep ? 'A sidequest inside ' + esc(deep.name) : 'New sidequest (optional)'}" value="${esc(g.typed)}"><button type="button" class="go2" data-act="xgadd">ADD</button></div>`;
    $('xlgSub').innerHTML = rows;
  }
  // the box beside the title: the whole quest is complete. Only for a quest with sidequests, and ticked by itself once the last one is done
  const chain = [q, ...g.path.map(p => p.id && m.quests.get(p.id))];
  const whole = isNew && g.mode === 'done' && $('t').value.trim() && (xlgSubsOf(m, q && q.id).length || g.path.length) && !chain.some(x => x && x.repeat) && !(q && q.done);
  $('xlgAll').innerHTML = whole ? `<label class="chk"><input type="checkbox" data-xg="all"${(g.all ?? xlgAuto(m, q, g.path)) ? ' checked' : ''}> Complete</label>` : '';
  // your most used tags, to tap
  const have = new Set(draft.types.map(key));
  $('xlgTags').innerHTML = `<div class="xgsubs">${[...m.tags.values()].sort((a, b) => (m.time.get(b.id) || 0) - (m.time.get(a.id) || 0)).filter(t => !have.has(key(t.name))).slice(0, 10).map(t => `<button type="button" class="chip xtchip" style="${ts('types', t.name)}" data-act="xgtag" data-v="${esc(t.name)}">${esc(t.name)}</button>`).join('')}</div>`;
  $('xlgFields').innerHTML = xlgFields(m).map(f => {
    const k = f.name, v = g.f[k], a = `data-xgf="${esc(k)}"`;
    let body;
    if (f.type === 'pick' || f.type === 'picks') body = `<div class="xltogs">${(f.options || []).map(o => `<button type="button" class="tag${(f.type === 'pick' ? v === o : (v || []).includes(o)) ? ' on' : ''}" data-act="xgopt" data-k="${esc(k)}" data-v="${esc(o)}" data-multi="${f.type === 'picks' ? 1 : ''}">${esc(o)}</button>`).join('')}</div>`;
    else if (f.type === 'rows') { const cols = f.cols && f.cols.length ? f.cols : ['Item'], rows = v && v.length ? v : [cols.map(() => '')];
      body = `${rows.map((r, i) => `<div class="xgrow" style="grid-template-columns:repeat(${cols.length},minmax(0,1fr))">${cols.map((c, j) => `<input ${a} data-r="${i}" data-c="${j}" placeholder="${esc(c)}" value="${esc(r[j] || '')}">`).join('')}</div>`).join('')}<button type="button" class="link" data-act="xgrow" data-v="${esc(k)}">+ Another row</button>`; }
    else if (f.type === 'image') body = `${v ? `<p class="mute">${typeof v === 'string' ? 'Saved' : 'Picked'} <button type="button" class="link" data-act="xgimgx" data-v="${esc(k)}">Remove</button></p>` : ''}<input type="file" accept="image/*" ${a}>`;
    else if (f.type === 'calories') { const words = Object.values(g.f).filter(x => typeof x === 'string' && isNaN(+x)).join(', '), est = words ? Math.round(xpFood(words).kcal) : 0;
      body = `<input type="number" inputmode="numeric" ${a} value="${v ?? ''}" placeholder="${est ? 'About ' + est : ''}">`; }
    else body = `<input ${a} type="${f.type === 'number' || f.type === 'year' ? 'number' : f.type === 'date' ? 'date' : 'text'}"${f.type === 'number' ? ' step="any" inputmode="decimal"' : ''} value="${esc(v == null ? '' : Array.isArray(v) ? v.join(', ') : String(v))}" placeholder="${f.type === 'names' ? 'Names, with commas' : esc(f.unit || '')}">`;
    if (k === 'Pieces') { const on = String(Array.isArray(v) ? v.join(', ') : v || '').split(',').map(xlgNorm), more = xpPieces().filter(p => !on.includes(xlgNorm(p.n))).slice(0, 24);   // what you've worn before, to tap
      if (more.length) body += `<div class="xltogs">${more.map(p => `<button type="button" class="tag" data-act="xgpiece" data-v="${esc(p.n)}">${esc(p.n)}</button>`).join('')}</div>`; }
    if (k === 'Sets' && !v && xlgLastSets()) body += ' <button type="button" class="link" data-act="xglast">Same as last time</button>';
    return `<label>${esc(k)}${f.unit ? ` (${esc(f.unit)})` : ''}</label>${body}`;
  }).join('');
}

const xlgLastSets = () => { const a = [...xpActs()].reverse().find(a => a.what === 'exercise' && a.x && a.x.sets && a.x.sets.length); return a && a.x.sets.map(s => [s.lift, String(s.w || ''), String(s.reps || '')]); };

/* --- saving. app.js calls this before it saves: false stops it, otherwise fields to add and work to do once saved --- */
function xlgQuests(m) {   // the quest and sidequests named in the form: the ones there already, new ones made
  const title = $('t').value.trim(), changed = new Map(), tags = new Map();
  const tagIds = draft.types.map(n => { let id = m.byName.get(key(n)); if (!id) { id = 'tg-' + xqSlug(key(n)); tags.set(id, {id, kind: 'tag', is_public: false, name: n}); } else if (!all.some(x => x.id === id)) { const t = m.tags.get(id); tags.set(id, t); } return id; });
  const clean = q => JSON.parse(JSON.stringify(q, (k, v) => k === 'used' ? undefined : v));
  const get = id => changed.get(id) || m.quests.get(id);
  const keep = q => { changed.set(q.id, q); return q; };
  const make = (id, name, more = {}) => keep(m.quests.get(id) || {id, kind: 'quest', is_public: false, title: name, tags: [], ...more});
  let q = xlgFind(m, title);
  q = q ? q : make('q-t-' + xqHash(xlgNorm(title)), title, {tags: tagIds, created: new Date().toISOString()});
  if (!all.some(x => x.id === q.id)) keep(q);
  if (!(q.tags || []).length && !m.parents.has(q.id) && tagIds.length) q = keep({...q, tags: tagIds});
  const chain = [q];
  for (const p of draft.lg.path) {
    const parent = get(chain[chain.length - 1].id);
    let s = p.id && get(p.id);
    if (!s) s = (parent.subs || []).map(x => get(x.q)).find(x => x && xlgNorm(x.title) === xlgNorm(p.name)) || xlgFind(m, p.name) || make('q-s-' + xqHash(parent.id + '/' + xlgNorm(p.name)), p.name);
    if (!(parent.subs || []).some(x => x.q === s.id)) keep({...parent, subs: [...(parent.subs || []), {q: s.id}]});
    if (!all.some(x => x.id === s.id)) keep(s);
    chain.push(s);
  }
  return {chain: chain.map(c => get(c.id)), save: () => [...changed.values(), ...tags.values()].map(clean), get, keep};
}
function xlgName(chain) {   // a routine's part goes by its own name; anything else carries the quest's name too
  return chain.length === 1 ? chain[0].title : chain.some(q => q.repeat) ? chain[chain.length - 1].title : chain.map(q => q.title).join(': ');
}
async function xlgSave(asDraft) {
  const g = draft.lg; if (!g) return null;
  g.mode = xlgMode();
  const fail = msg => { $('err').textContent = msg; btnReset(); if (g.mode !== 'done') $('go').textContent = g.mode === 'start' ? 'START' : 'PLAN'; return false; };
  const title = $('t').value.trim(), m = xlgQ();
  if ($('xgNew') && $('xgNew').value.trim()) xlgAdd($('xgNew').value);   // typed but not added yet
  if (!asDraft && !title) return fail('What is it?');
  if (!asDraft && !draft.types.length) return fail('Give it at least one tag.');
  const f = {};
  for (const d of xlgFields(m)) {
    let v = g.f[d.name];
    if (d.type === 'image' && v && typeof v !== 'string') { try { v = await upImg(v); g.f[d.name] = v; } catch (x) { return fail('Image upload failed: ' + x.message); } }
    if (d.type === 'names' && typeof v === 'string') v = v.split(',').map(s => s.trim()).filter(Boolean);
    if (d.type === 'rows' && v) v = v.filter(r => r.some(Boolean));
    if (v != null && v !== '' && !(Array.isArray(v) && !v.length)) f[d.name] = v;
  }
  Object.entries((draft.old && draft.old.f) || {}).forEach(([k, v]) => { if (!xlgFields(m).some(d => d.name === k)) f[k] = v; });   // kept even if the tag stopped asking
  const extra = Object.keys(f).length ? f : undefined;
  if (asDraft) return {fields: {f: extra, lgPath: g.path.length ? g.path : undefined, ...(g.act ? {kind: 'act', day: xpKey(new Date(+new Date($('s').value) - 4 * 36e5)), onExp: false, num: undefined} : {})}};
  if (!xlgIsNew()) return {fields: {f: extra}};

  const Q2 = xlgQuests(m), chain = [...Q2.chain], pub = $('pub').checked;
  const start = $('s').value ? new Date($('s').value) : new Date();
  let last = chain[chain.length - 1];
  if (last.id === 'q-teeth' || last.id === 'q-minox') { const h = start.getHours(), half = Q2.get(last.id + (h >= 4 && h < 15 ? '-am' : '-pm')); if (half) { chain.push(half); last = half; } }   // morning or evening one, by the time
  const name = g.ending || xlgIsNew() ? xlgName(chain) : title, quests = [last.id];

  if (g.mode !== 'done') $('go').disabled = true;   // one tap, one record
  if (g.mode === 'plan') {
    const p = g.plan, desc = edGet().text || undefined;
    if ($('s').value) {
      const s = start.getHours() * 60 + start.getMinutes(); let len = $('e').value ? Math.round((new Date($('e').value) - start) / 6e4) : 60; if (!(len > 0)) len = 60;
      await xpSave([...Q2.save(), {id: xpId('ev'), kind: 'event', is_public: false, created: new Date().toISOString(), title: name, day: xpKey(start), start: s, len: Math.min(len, 1440), rep: p.weekly ? 'w' : undefined, notes: desc, types: draft.types, quests}], `"${name}" is on the calendar`);
    } else await xpSave([...Q2.save(), {id: xpId('pl'), kind: 'plan', is_public: false, created: new Date().toISOString(), title: name, quests, types: draft.types, due: p.due || undefined, days: p.days.length ? p.days : undefined, desc}], `"${name}" is planned`);
    $('modal').hidden = true; return false;
  }
  const built = xtAs(last.id), derived = xlgDerived(m, chain.map(c => c.id), f), as = derived.what && (!built.what || built.what === derived.what) ? derived : built;
  if (g.mode === 'start') {
    await xpSave([...Q2.save(), {id: xpId('rn'), kind: 'run', is_public: false, title: name, quests, types: draft.types, people: draft.people, places: draft.places, desc: edGet().text || undefined, html: edGet().html || undefined, f: extra, start: start.toISOString(), act: g.act, pub}], `"${name}" started`);
    $('modal').hidden = true; return false;
  }

  if (!draft.rating) return {title: name, fields: {}};   // app.js asks for the stars
  const end = new Date($('e').value), day = xpKey(new Date(+start - 4 * 36e5)), today = xpToday();
  const repeats = chain.some(q => q.repeat);
  const fields = {f: extra, quests,
    ...(g.ev ? {ev: g.ev} : {}),
    ...(g.act || ((repeats || as.what) && !pub) ? {kind: 'act', day, onExp: pub, num: pub ? (draft.old && draft.old.num) || nextNum(ents()) : undefined, ...as, created: new Date().toISOString()} : {})};
  const run = draft.old && draft.old.run;
  if (run && run.ev) fields.ev = run.ev;
  const leafDone = chain.length > 1 && !xlgOpenSubs(Q2.get, Q2.get(last.id)).length;
  const top = xlgFind(m, title), whole = !repeats && !!$('xlgAll').querySelector('input:checked') && !(top && top.done);
  const after = async id => {
    const saves = [], gone = [];
    if (!repeats) {
      if (leafDone) Q2.keep({...Q2.get(last.id), done: today});
      if (whole) Q2.keep({...Q2.get(chain[0].id), done: today});
    }
    saves.push(...Q2.save());
    // a plan goes once what it named is done; a quest with sidequests waits until it's complete
    if (run && run.plan && !repeats && (whole || leafDone || (chain.length === 1 && !(chain[0].subs || []).length))) gone.push(run.plan);
    if (saves.length) await xpSave(saves);
    if (gone.length) await xpDelete(gone, false);
    if (whole && !repeats) await xlgComplete(Q2.get(chain[0].id), {pub, end, rating: draft.rating, types: draft.types});
  };
  return {title: name, fields, after};
}
/* --- finishing a whole quest: one post listing everything done in it. A public one lists only what's public. --- */
async function xlgComplete(q, o) {
  const m = xlgQ(), ids = new Set(); (function walk(i) { if (ids.has(i)) return; ids.add(i); xlgSubsOf(m, i).forEach(s => walk(s.id)); })(q.id);
  const logs = all.filter(x => (!x.kind || x.kind === 'act') && !x.draft && !x.complete && x.start && m.links(x).some(i => ids.has(i)) && (!o.pub || x.is_public)).sort((a, b) => a.start.localeCompare(b.start));
  if (logs.length < 2) return flash(`Finished "${q.title}"`);
  const total = logs.reduce((s, x) => s + (x.minutes || 0), 0);
  const desc = logs.map(x => `${new Date(x.start).toLocaleDateString(undefined, {month: 'short', day: 'numeric'})}: ${x.title}, ${dur(x.minutes || 0)}${x.rating ? ', ' + x.rating + ' stars' : ''}`).join('\n');
  await put({id: 'fin-' + Date.now().toString(36), is_public: o.pub, num: nextNum(ents()), title: `Finished: ${q.title}`, complete: true, total, start: o.end.toISOString(), end: o.end.toISOString(), minutes: 0, rating: o.rating, types: o.types, quests: [q.id], desc, images: [], logged: new Date().toISOString()});
  flash(`Finished "${q.title}"${o.pub ? ', posted on EXP' : ''}`);
}

/* --- RUNNING AND PLANNED: under the tag bar on EXPRO, under + Log on EXP --- */
const xlgRuns = () => all.filter(x => x.kind === 'run').sort((a, b) => a.start.localeCompare(b.start));
const xlgSince = iso => dur(Math.max(1, Math.round((Date.now() - new Date(iso)) / 6e4)));
let xlgArm = '';
function xlgNowHtml() {
  const day = xpToday(), done = xpLoggedOn(day), running = new Set(xlgRuns().map(r => r.ev || r.plan));
  const evs = xpEventsOn(day).filter(e => !e.allDay && !xpCovered(e, done) && !running.has(e.id));
  const plans = all.filter(x => x.kind === 'plan' && !running.has(x.id)).sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
  const when = p => [p.due ? 'due ' + new Date(p.due + 'T12:00').toLocaleDateString(undefined, {month: 'short', day: 'numeric'}) : '', (p.days || []).map(i => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][i]).join(', ')].filter(Boolean).join(', ') || 'some time';
  const row = (title, sub, act, id, label, x) => `<li><span><b>${esc(title)}</b><small>${esc(sub)}</small></span><button class="go2" data-act="${act}" data-v="${esc(id)}">${label}</button>${x ? `<button class="xldx" data-act="xgdrop" data-v="${esc(id)}" aria-label="Remove">${xlgArm === id ? 'Remove?' : 'x'}</button>` : '<i></i>'}</li>`;
  const l = [...xlgRuns().map(r => row(r.title, `running ${xlgSince(r.start)}`, 'xgend', r.id, 'DONE', true)),
    ...evs.map(e => row(e.title, xpMinTxt(e.start) + ' today', 'xgevgo', e.id, 'STARTED', false)),
    ...plans.map(p => row(p.title, when(p), 'xgplango', p.id, 'STARTED', true))];
  return l.length ? `<div class="xgnow"><h4 class="xlqh">RUNNING AND PLANNED</h4><ul>${l.join('')}</ul></div>` : '';
}
function xlgRail() { const e = $('xlgNow'); if (e) e.innerHTML = owner && page === 'exp' ? xlgNowHtml() : ''; }
const xlgRedraw = () => { render(); };
function xlgStart(o) { return xpSave([{id: xpId('rn'), kind: 'run', is_public: false, start: new Date().toISOString(), act: true, pub: false, people: [], places: [], ...o}], `"${o.title}" started`); }
function xlgEnd(id) {
  const r = all.find(x => x.id === id); if (!r) return;
  const {kind, act, pub, ...rest} = r;
  openModal('e', {...rest, kind: act ? 'act' : undefined, end: new Date(Math.max(Date.now(), +new Date(r.start) + 6e4)).toISOString(), is_public: pub, ending: true, run: r});   // at least a minute
}
// open the form on a quest (from a tag's view)
function xlgFor(id, mode) {
  const m = xlgQ(), chain = xlgChain(m, id); if (!chain.length) return;
  openModal('e');
  const q = m.quests.get(id), types = xtQuestTypes(m, id), o = xpTitles().find(x => x.k === xlgNorm(q.title)), mins = o ? xpUsualMin(o) : 30;
  $('t').value = m.quests.get(chain[0]).title;
  draft.lg.path = chain.slice(1).map(i => ({id: i, name: m.quests.get(i).title}));
  draft.types = [...types]; xlgTimes(mode, mins);
  drawDraft();
}
// the form filled in from something else: a past log, a goal, a planned event, a suggestion
function xlgLike(o) {
  openModal('e');
  if (!draft.lg) return;
  const m = xlgQ(), past = [...xpActs()].reverse().find(a => xlgNorm(a.title) === xlgNorm(o.title) && m.links(a).length);
  const id = (o.quests || [])[0] || (o.goal && ([...m.quests.values()].find(q => q.goal === o.goal) || {}).id) || (xlgFind(m, o.title) || {}).id || (past && m.links(past)[0]);
  const chain = id ? xlgChain(m, id) : [];
  $('t').value = chain.length ? m.quests.get(chain[0]).title : o.title;
  draft.lg.path = chain.slice(1).map(i => ({id: i, name: m.quests.get(i).title}));
  if (o.part && !draft.lg.path.length) { const s = id && xlgSubsOf(m, id).find(q => xlgNorm(q.title) === xlgNorm(o.part)); draft.lg.path = [s ? {id: s.id, name: s.title} : {id: null, name: o.part}]; }
  draft.types = [...(o.types && o.types.length ? o.types : id ? xtQuestTypes(m, id) : [])];
  draft.lg.ev = o.ev;
  const mins = o.mins || 30, s = o.start != null ? new Date(+new Date((o.day || xpToday()) + 'T00:00') + o.start * 6e4) : new Date(Date.now() - mins * 6e4);
  $('s').value = loc(s); $('e').value = loc(new Date(+s + mins * 6e4)); updExp();
  drawDraft();
}
// what the older numbers (bathroom, closet, exercise, calories) read: worked out from the tag's fields
function xlgDerived(m, ids, f = {}) {
  const tags = new Set(xlgTagChain(m));
  if (tags.has('tg-bathroom') && f['Pee or poop']) { const l = [].concat(f['Pee or poop']); return {what: 'bm', x: {t: l.length > 1 ? 'both' : String(l[0]).toLowerCase()}}; }
  if (tags.has('tg-outfit') && f.Pieces) return {what: 'outfit', x: {pieces: f.Pieces}};
  if (tags.has('tg-workout')) {
    const kind = String(f.Kind || ['run', 'swim', 'bike', 'lift'].find(k => ids.includes('q-' + k)) || '').toLowerCase();
    if (kind === 'lift') return {what: 'exercise', x: {kind, sets: (f.Sets || []).filter(r => r[0]).map(r => ({lift: r[0], w: +r[1] || 0, reps: +r[2] || 0}))}};
    if (kind) return {what: 'exercise', x: {kind, dist: +f.Distance || null, unit: 'mi'}};
  }
  if (tags.has('tg-food') && f['What you ate']) { const e = xpFood(f['What you ate']); return {what: 'breakfast', x: {text: f['What you ate'], kcal: Math.round(+f.Calories || e.kcal), items: e.items.map(i => ({n: i.part, kcal: i.kcal != null ? Math.round(i.kcal) : null}))}}; }
  return {};
}
function xlgTimes(mode, mins) {   // fill the two times in for logging it, starting it, or planning it
  $('s').value = mode === 'plan' ? '' : loc(new Date(Date.now() - (mode === 'done' ? mins * 6e4 : 0)));
  $('e').value = mode === 'done' ? loc(new Date()) : '';
  updExp();
}
function xlgAdd(v) {
  const g = draft.lg, name = String(v || '').trim(); if (!name) return;
  g.path.push({id: null, name}); g.typed = '';
}

/* --- clicks and typing --- */
$('t').addEventListener('input', () => {
  const g = draft && draft.lg; if (!g || !xlgIsNew()) return;
  g.path = []; g.all = null;
  const m = xlgQ(), q = xlgFind(m, $('t').value);
  if (q && !draft.types.length) { draft.types = xtQuestTypes(m, q.id); return drawDraft(); }   // a quest you have: its tags come along
  xlgDraw();
});
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-act^="xg"]'); if (!b) return;
  const a = b.dataset.act, v = b.dataset.v, k = b.dataset.k, g = draft && draft.lg;
  if (a === 'xgend') return xlgEnd(v);
  if (a === 'xgevgo') { const e = all.find(x => x.id === v); if (e) xlgStart({title: e.title, quests: e.quests || [], types: e.types || [], ev: e.id}); return; }
  if (a === 'xgplango') { const p = all.find(x => x.id === v); if (p) xlgStart({title: p.title, quests: p.quests, types: p.types, desc: p.desc, plan: p.id}); return; }
  if (a === 'xgdrop') { if (xlgArm !== v) { xlgArm = v; return xlgRedraw(); } xlgArm = ''; const o = all.find(x => x.id === v); return xpDelete([v], o && `"${o.title}" removed`); }
  if (!g) return;
  if (a === 'xgnow') { if (v === 's') { $('s').value = loc(new Date()); $('e').value = ''; } else $('e').value = loc(new Date()); updExp(); }
  else if (a === 'xgnotime') { $('s').value = $('e').value = ''; updExp(); }
  else if (a === 'xgsub') { const d = +k, q = xlgQ().quests.get(v), same = g.path[d] && g.path[d].id === v; g.path = g.path.slice(0, d); if (!same && q) g.path.push({id: v, name: q.title}); }
  else if (a === 'xgcut') g.path = g.path.slice(0, +v);
  else if (a === 'xgadd') xlgAdd($('xgNew').value);
  else if (a === 'xgpat') { g.typed = v + ' '; xlgDraw(); const i = $('xgNew'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); return; }
  else if (a === 'xgtag') { draft.types.push(v); return drawDraft(); }
  else if (a === 'xgday') g.plan.days = g.plan.days.includes(+v) ? g.plan.days.filter(x => x !== +v) : [...g.plan.days, +v].sort();
  else if (a === 'xgopt') { if (b.dataset.multi) { const l = g.f[k] || []; g.f[k] = l.includes(v) ? l.filter(x => x !== v) : [...l, v]; } else g.f[k] = g.f[k] === v ? undefined : v; }
  else if (a === 'xgrow') { const d = xlgFields(xlgQ()).find(x => x.name === v), blank = (d.cols && d.cols.length ? d.cols : ['Item']).map(() => ''); g.f[v] = [...(g.f[v] && g.f[v].length ? g.f[v] : [blank]), [...blank]]; }
  else if (a === 'xgimgx') delete g.f[v];
  else if (a === 'xgpiece') g.f.Pieces = [g.f.Pieces && String(g.f.Pieces), v].filter(Boolean).join(', ');
  else if (a === 'xglast') g.f.Sets = xlgLastSets();
  else return;
  xlgDraw();
});
document.addEventListener('input', ev => {
  const e = ev.target, g = draft && draft.lg; if (!g || !e.dataset) return;
  if (e.id === 'xgNew') g.typed = e.value;
  else if (e.dataset.xg) { const k = e.dataset.xg; if (k === 'all') g.all = e.checked; else g.plan[k] = e.type === 'checkbox' ? e.checked : e.value; }
  else if (e.id === 's' || e.id === 'e') { const go = $('go'); if (xlgIsNew() && !g.ending) { const md = xlgMode(); if (md !== g.mode) xlgDraw(); } }
  else if (e.dataset.xgf && e.type !== 'file') { const k = e.dataset.xgf; if (e.dataset.r != null) { const l = (g.f[k] || []).map(r => [...r]); const r = +e.dataset.r, c = +e.dataset.c; while (l.length <= r) l.push([]); l[r][c] = e.value; g.f[k] = l; } else g.f[k] = e.value; }
});
document.addEventListener('change', async ev => {
  const e = ev.target, g = draft && draft.lg; if (!g || !e.dataset) return;
  if (e.id === 's' || e.id === 'e') xlgDraw();   // the times change what's asked
  if (e.dataset.xgf && e.type === 'file' && e.files[0]) { try { g.f[e.dataset.xgf] = await shrink(e.files[0]); xlgDraw(); } catch (x) { $('err').textContent = 'Could not read that image.'; } }
});
document.addEventListener('keydown', ev => { if (ev.target.id === 'xgNew' && ev.key === 'Enter') { ev.preventDefault(); xlgAdd(ev.target.value); xlgDraw(); $('xgNew') && $('xgNew').focus(); } });
setInterval(() => { if (owner && (page === 'exp' || page === 'expro') && xlgRuns().length && $('modal').hidden && !document.querySelector('.xlwiz, input:focus, textarea:focus')) render(); }, 60e3);   // the running clock
