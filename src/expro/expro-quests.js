/* ===== EXPRO: QUESTS, step 1 of the redesign (loads last). The new shape, and a read-only preview of moving into it.
   Only APPLY and UNDO (at the bottom) write anything.

   TAG    {id "tg-...", kind "tag", name, parent (tag id), aka: [other names], fields: [{name, type, ...}], pattern: [sidequest names]}
          Colors stay where they are (settings, "types:Name").
   QUEST  {id "q-...", kind "quest", title, tags: [tag ids], subs: [{q (quest id), need: [its sidequest ids needed here], opt, fail}],
          any: N (done when any N sidequests are; extra ones are a bonus), repeat: "d", goal: old goal id, mode/total/due/... }
          A sidequest is a quest listed in another's subs. It can be listed in more than one, so quests are a web, not a tree.
   LOG    what you already have (EXP posts, EXPRO activities, events) plus quests: [quest ids it belongs to].
          Nothing is moved or rewritten: the old screens keep working beside it. --- */

const xqSlug = s => { s = String(s).trim().toLowerCase(); const a = s.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40); let h = 5381; for (const c of s) h = (h * 33 + c.codePointAt(0)) >>> 0; return (a ? a + '-' : '') + h.toString(36); };

const xqHash = s => xqSlug(s).split('-').pop();   // quest ids on your logs carry no words: some logs are public posts

// tags EXPRO knows something about; an existing tag of yours with a matching name is the same tag (and keeps your name for it)
const XQ_TAGS = [
  {id: 'health', name: 'Health'},
  {id: 'sleep', name: 'Sleep', parent: 'health'},
  {id: 'grooming', name: 'Grooming', parent: 'health'},
  {id: 'workout', name: 'Workout', parent: 'health', match: /^(workouts?|exercise)$/i, fields: [{name: 'Kind', type: 'pick', options: ['Run', 'Swim', 'Bike', 'Lift']}, {name: 'Distance', type: 'number', unit: 'mi'}, {name: 'Sets', type: 'rows', cols: ['Exercise', 'Weight', 'Reps']}]},
  {id: 'food', name: 'Food', parent: 'health', fields: [{name: 'What you ate', type: 'text'}, {name: 'Calories', type: 'calories'}]},
  {id: 'bathroom', name: 'Bathroom', parent: 'health', fields: [{name: 'Pee or poop', type: 'picks', options: ['Pee', 'Poop']}]},
  {id: 'outfit', name: 'Outfit', fields: [{name: 'Pieces', type: 'names'}]},
  {id: 'family', name: 'Family'},
  {id: 'prayer', name: 'Prayer'},
  {id: 'procrastination', name: 'Procrastination'},
  {id: 'movie', name: 'Movie', match: /^(movies?|films?)$/i, fields: [{name: 'Title', type: 'text'}, {name: 'Year', type: 'year'}, {name: 'Director', type: 'names'}, {name: 'Genre', type: 'names'}, {name: 'Country', type: 'names'}, {name: 'Poster', type: 'image'}]},
  {id: 'music', name: 'Music', match: /^(music|songs?|albums?)$/i, fields: [{name: 'Title', type: 'text'}, {name: 'Year', type: 'year'}, {name: 'Artist', type: 'names'}, {name: 'Genre', type: 'names'}, {name: 'Country', type: 'names'}, {name: 'Cover art', type: 'image'}]},
  {id: 'book', name: 'Book', match: /^books?$/i, pattern: ['Chapter', 'Pages']},
  {id: 'tv', name: 'TV Show', match: /^(tv|tv shows?|series|tv series|television)$/i, pattern: ['Season', 'Episode']}
];
const XQ_TIME_TAGS = ['morning', 'night'];   // EXPRO added these by itself; the routines replace them

// the routines and other built-in quests: [id, title, tags, more]. All of it is a starting point you can rearrange later.
const XQ_BUILT = [
  ['morning', 'Morning Routine', ['health'], {repeat: 'd', subs: ['sleep', 'wake', 'coffee', 'adderall', {q: 'fellback', fail: true}]}],
  ['sleep', 'Sleep', ['sleep']], ['wake', 'Woke up', []], ['coffee', 'Machine coffee', []], ['adderall', 'Adderall', []], ['fellback', 'Fell back asleep', ['sleep']],
  ['freshen', 'Freshen Up', ['health', 'grooming'], {repeat: 'd', subs: [{q: 'teeth', need: ['teeth-am']}, 'shower', 'shave', 'trim', 'hair', {q: 'minox', need: ['minox-am']}]}],
  ['teeth', 'Brush teeth', ['health', 'grooming'], {repeat: 'd', subs: ['teeth-am', 'teeth-pm']}], ['teeth-am', 'Morning brush', []], ['teeth-pm', 'Evening brush', []], ['shower', 'Shower', []], ['shave', 'Shave', []], ['trim', 'Trim', []], ['hair', 'Make hair', []],
  ['minox', 'Minox', ['health', 'grooming'], {repeat: 'd', subs: ['minox-am', 'minox-pm']}], ['minox-am', 'Morning Minox', []], ['minox-pm', 'Evening Minox', []],
  ['night', 'Night Routine', ['health'], {repeat: 'd', subs: ['skincare', {q: 'teeth', need: ['teeth-pm']}, 'cofprep', {q: 'minox', need: ['minox-pm']}]}],
  ['skincare', 'Skincare', []], ['cofprep', 'Coffee ready for the morning', []],
  ['prayer', 'Prayer', ['prayer'], {repeat: 'd', any: 3, subs: ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']}],
  ['fajr', 'Fajr', []], ['dhuhr', 'Dhuhr', []], ['asr', 'Asr', []], ['maghrib', 'Maghrib', []], ['isha', 'Isha', []],
  ['workout', 'Workout', ['workout'], {subs: ['run', 'swim', 'bike', 'lift'].map(q => ({q, opt: true}))}],
  ['run', 'Run', []], ['swim', 'Swim', []], ['bike', 'Bike', []], ['lift', 'Lift', []],
  ['bathroom', 'Bathroom', ['bathroom']], ['outfit', 'Outfit', ['outfit']], ['food', 'Ate', ['food']], ['family', 'Family time', ['family']], ['procrast', 'Procrastinated', ['procrastination']]
];
// other words you might have typed for a built-in one
const XQ_ALSO = {'brushed teeth': 'teeth', 'brush teeth': 'teeth', 'showered': 'shower', 'shaved': 'shave', 'made hair': 'hair', 'woke up': 'wake', 'coffee': 'coffee', 'prepared coffee': 'cofprep', 'freshen up': 'freshen', 'minox': 'minox', 'exercise': 'workout', 'breakfast': 'food'};
const XQ_WHAT = {sleep: 'sleep', wake: 'wake', coffee: 'coffee', adderall: 'adderall', fellback: 'fellback', skincare: 'skincare', nteeth: 'teeth-pm', cofprep: 'cofprep', bm: 'bathroom', outfit: 'outfit', breakfast: 'food', family: 'family', procrast: 'procrast'};
const XQ_DID = {teeth: 'teeth', shower: 'shower', shave: 'shave', trim: 'trim', hair: 'hair'};
const XQ_PRAYERS = [[/\bfajr\b/i, 'fajr'], [/\b(dhuhr|zuhr|duhr)\b/i, 'dhuhr'], [/\basr\b/i, 'asr'], [/\b(maghrib|magrib)\b/i, 'maghrib'], [/\bisha\b/i, 'isha']];

/* Work out the move from what's there now. Takes the items, returns what WOULD be added; changes nothing. */
function xqPlan(items) {
  const norm = s => String(s || '').trim().toLowerCase();
  const tags = new Map(), tagByName = new Map();
  const addTagRow = (id, o) => { const t = {id: 'tg-' + id, kind: 'tag', is_public: false, ...o, used: 0}; tags.set(t.id, t); [t.name, ...(t.aka || [])].forEach(n => tagByName.set(norm(n), t.id)); return t.id; };
  const typesOf = x => (x.types || (x.type ? [x.type] : [])).filter(Boolean);
  const names = [...new Set(items.flatMap(x => x.kind === 'tag' || x.kind === 'quest' ? [] : typesOf(x)))];
  for (const d of XQ_TAGS) {
    const mine = names.filter(n => d.match ? d.match.test(n.trim()) : norm(n) === norm(d.name));
    const name = d.id !== 'workout' && mine[0] ? mine[0] : d.name;
    addTagRow(d.id, {name, parent: d.parent ? 'tg-' + d.parent : undefined, aka: (a => a.length ? a : undefined)([...new Set(mine.filter(n => norm(n) !== norm(name)))]), fields: d.fields, pattern: d.pattern});
    if (d.match) mine.forEach(n => tagByName.set(norm(n), 'tg-' + d.id));
  }
  const tagFor = name => { const n = norm(name); if (XQ_TIME_TAGS.includes(n)) return null; return tagByName.get(n) || addTagRow(xqSlug(n), {name: name.trim()}); };
  names.forEach(tagFor);

  const quests = new Map(), byTitle = new Map(), links = new Map(), logs = new Map();
  for (const [id, title, tg, more = {}] of XQ_BUILT) {
    const q = {id: 'q-' + id, kind: 'quest', is_public: false, title, tags: tg.map(t => 'tg-' + t), built: true, repeat: more.repeat, any: more.any,
      subs: more.subs && more.subs.map(s => typeof s === 'string' ? {q: 'q-' + s} : {...s, q: 'q-' + s.q, need: s.need && s.need.map(n => 'q-' + n)})};
    quests.set(q.id, q); byTitle.set(norm(title), q.id);
  }
  Object.entries(XQ_ALSO).forEach(([n, id]) => byTitle.set(n, 'q-' + id));
  const addSub = (parent, title) => {   // a sidequest of yours under a quest (found by name, made if new)
    const p = quests.get(parent), have = (p.subs || []).find(s => norm(quests.get(s.q).title) === norm(title)); if (have) return have.q;
    const id = 'q-s-' + xqHash(parent + '/' + norm(title));
    quests.set(id, {id, kind: 'quest', is_public: false, title: title.trim(), tags: []});
    p.subs = [...(p.subs || []), {q: id}]; return id;
  };
  const byTitleQuest = title => {
    const n = norm(title); if (byTitle.has(n)) return byTitle.get(n);
    const id = 'q-t-' + xqHash(n); quests.set(id, {id, kind: 'quest', is_public: false, title: title.trim(), tags: []}); byTitle.set(n, id); return id;
  };
  const addTags = (qid, list) => { const q = quests.get(qid); if (q.built) return; list.map(tagFor).filter(Boolean).forEach(t => { if (!q.tags.includes(t)) q.tags.push(t); }); };

  // goals first: each is a quest, its pieces are its sidequests
  const goalQ = new Map();
  for (const g of items.filter(x => x.kind === 'goal')) {
    const id = byTitleQuest(g.title || 'Untitled goal'), q = quests.get(id);
    goalQ.set(g.id, id); Object.assign(q, {goal: g.id, mode: g.mode, total: g.total, due: g.due, dueAt: g.dueAt, days: g.days, each: g.each, per: g.per, times: g.times, done: g.done});
    addTags(id, typesOf(g));
    (g.pieces || []).forEach(p => { const s = quests.get(addSub(id, p.n)); if (p.done) s.done = p.done; });
  }

  let imported = 0;
  const isLog = x => (!x.kind && x.title && (x.start || x.draft)) || x.kind === 'act' || x.kind === 'event';
  for (const x of items.filter(isLog).sort((a, b) => String(a.start || a.day || '').localeCompare(String(b.start || b.day || '')))) {
    if (x.kind === 'event' && x.src === 'g') { imported++; continue; }   // came from Google: stays a calendar event until you log it
    const types = typesOf(x), what = x.what, det = x.x || {};
    let ids;
    if (x.goal && goalQ.has(x.goal)) ids = [det.part || x.part ? addSub(goalQ.get(x.goal), det.part || x.part) : goalQ.get(x.goal)];
    else if (what === 'fresh') {
      ids = (det.did || []).map(d => d === 'minox' ? 'q-minox' : XQ_DID[d] && 'q-' + XQ_DID[d]).filter(Boolean);
      if (!ids.length) ids = ['q-freshen'];
    } else if (what === 'exercise') ids = [['run', 'swim', 'bike', 'lift'].includes(det.kind) ? 'q-' + det.kind : 'q-workout'];
    else if (XQ_WHAT[what]) ids = ['q-' + XQ_WHAT[what]];
    else if (/^(pray|prayer|prayers|prayed|praying|salah|salat|namaz|fajr|dhuhr|zuhr|asr|maghrib|magrib|isha)\b/i.test(norm(x.title)) || types.some(t => norm(t) === 'prayer')) {
      const p = XQ_PRAYERS.find(([re]) => re.test(x.title || ''));   // only when the name says which one: no guessing from the clock
      ids = [p ? 'q-' + p[1] : 'q-prayer'];
    } else ids = [byTitleQuest(x.title || 'Untitled')];
    // teeth and minox come in a morning and an evening one: by when you did it (4am to 3pm is morning)
    if (typeof x.start === 'string') { const h = new Date(x.start).getHours(), half = h >= 4 && h < 15 ? '-am' : '-pm'; ids = ids.map(i => i === 'q-teeth' || i === 'q-minox' ? i + half : i); }
    ids = [...new Set(ids)];
    ids.forEach(id => { addTags(id, types); logs.set(id, (logs.get(id) || new Set()).add(x.id)); });
    links.set(x.id, ids);
  }

  // a sidequest takes its parents' tags; a quest with no tag of its own and no parent waits in Untagged
  const parents = new Map(); quests.forEach(q => (q.subs || []).forEach(s => parents.set(s.q, [...(parents.get(s.q) || []), q.id])));
  quests.forEach(q => (q.tags || []).forEach(t => { if (tags.has(t)) tags.get(t).used += (logs.get(q.id) || new Set()).size; }));
  const untagged = [...quests.values()].filter(q => !parents.has(q.id) && !q.tags.length).map(q => q.id);
  // a tag you've renamed or made yourself is the same tag: no second one by that name
  const stored = items.filter(x => x.kind === 'tag'), mine = new Map(stored.flatMap(t => [t.name, ...(t.aka || [])].map(n => [norm(n), t.id])));
  const same = new Map([...tags.values()].filter(t => !stored.some(x => x.id === t.id) && mine.has(norm(t.name))).map(t => [t.id, mine.get(norm(t.name))]));
  same.forEach((to, from) => tags.delete(from));
  [...tags.values(), ...quests.values()].forEach(o => { if (o.parent) o.parent = same.get(o.parent) || o.parent; if (o.tags) o.tags = [...new Set(o.tags.map(t => same.get(t) || t))]; });
  return {tags: [...tags.values()], quests: [...quests.values()], links, logs, parents, untagged, imported};
}

// every log under a quest, sidequests included (one log counts once however many ways it gets there).
// need: only these sidequests count here (Night Routine takes the evening brush, not the morning one)
function xqLogsUnder(plan, id, need, seen = new Set(), out = new Set()) {
  const at = id + '|' + (need || ''); if (seen.has(at)) return out; seen.add(at);
  (plan.logs.get(id) || []).forEach(l => out.add(l));
  const q = plan.quests.find(q => q.id === id); ((q && q.subs) || []).filter(s => !need || need.includes(s.q)).forEach(s => xqLogsUnder(plan, s.q, s.need, seen, out));
  return out;
}

/* --- the preview: what the move makes, to look over. --- */
let xqShow = false;
function xqPreviewHtml() {
  const p = xqPlan(all), Q = new Map(p.quests.map(q => [q.id, q])), n = (id, need) => xqLogsUnder(p, id, need).size;
  const count = c => c ? `<small>${c} log${c > 1 ? 's' : ''}</small>` : '';
  const subLine = (s, from) => {
    const q = Q.get(s.q), need = (s.need || []).map(i => Q.get(i).title), also = (p.parents.get(s.q) || []).filter(i => i !== from).map(i => Q.get(i).title);
    return `<li>${esc(q.title)}${need.length ? ` <em>needs only ${esc(need.join(', '))}</em>` : ''}${s.fail ? ' <em>fails the routine</em>' : ''}${s.opt ? ' <em>optional</em>' : ''}${also.length ? ` <em>also in ${esc(also.join(', '))}</em>` : ''} ${count(n(s.q, s.need))}
      ${q.subs ? `<ul>${q.subs.filter(x => !s.need || s.need.includes(x.q)).map(x => subLine(x, q.id)).join('')}</ul>` : ''}</li>`;
  };
  const questLine = q => `<li><b>${esc(q.title)}</b>${q.repeat ? ' <em>daily</em>' : ''}${q.any ? ` <em>any ${q.any}, the rest are bonus</em>` : ''}${q.goal ? ` <em>was a goal${q.done ? ', finished' : ''}</em>` : ''} ${count(n(q.id))}
    ${q.subs ? `<ul>${q.subs.map(s => subLine(s, q.id)).join('')}</ul>` : ''}</li>`;
  const top = p.quests.filter(q => !p.parents.has(q.id) && q.tags.length);
  const kids = id => p.tags.filter(t => t.parent === id);
  const tagBlock = t => {
    const mine = top.filter(q => q.tags[0] === t.id), inner = kids(t.id).map(tagBlock).join('');
    if (!mine.length && !inner && !t.used && !t.fields && !t.pattern) return '';
    return `<div class="xqtag"><h4><span class="chip" style="${ts('types', t.name)}">${esc(t.name)}</span>${t.aka ? ` <em>includes ${esc(t.aka.join(', '))}</em>` : ''}</h4>
      ${t.fields ? `<p class="mute">Asks for: ${esc(t.fields.map(f => f.name).join(', '))}</p>` : ''}${t.pattern ? `<p class="mute">Sidequests are named: ${esc(t.pattern.join(', '))}</p>` : ''}
      ${mine.length ? `<ul>${mine.map(questLine).join('')}</ul>` : ''}${inner}</div>`;
  };
  const un = p.untagged.map(i => Q.get(i)).sort((a, b) => n(b.id) - n(a.id));
  return `<div class="xlwiz xlsheet"><div class="xlcard xqcard">
    <h2>The move to Quests</h2>
    ${xqStateHtml(p)}
    <p class="mute">${p.links.size} of your logs and plans ${xqApplied() ? 'belong to' : 'would be filed under'} ${p.quests.length} quests and sidequests, with ${p.tags.length} tags.${p.imported ? ` ${p.imported} events that came from Google stay as calendar events.` : ''}</p>
    ${un.length ? `<h3 class="xlh">UNTAGGED: ${un.length} TO SORT</h3><ul class="xqun">${un.map(questLine).join('')}</ul>` : ''}
    <h3 class="xlh">BY TAG</h3>${p.tags.filter(t => !t.parent).map(tagBlock).join('')}
    <div class="xlbtns">${xqButtonsHtml(p)}<button class="go2" data-act="xqclose">CLOSE</button></div>
  </div></div>`;
}

/* --- APPLY and UNDO. Applying only ADDS: the tag and quest records, and on each log a "quests" note saying which it belongs to.
       Each log is read fresh from the database and written back exactly as it was plus that note. Running it again files
       only what's new. Undo takes the records and the notes away again. --- */
let xqBusy = '', xqAsk = '';
const xqApplied = () => all.some(x => x.kind === 'quest');
const xqNew = p => {   // what applying would add right now
  const have = new Set(all.map(x => x.id));
  return {rows: [...p.tags, ...p.quests].filter(r => !have.has(r.id)).length, logs: [...p.links.keys()].filter(id => !(all.find(x => x.id === id) || {}).quests).length};
};
function xqStateHtml(p) {
  if (xqBusy) return `<p><b>${esc(xqBusy)}</b></p>`;
  if (!xqApplied()) return '<p>A preview. Nothing has been changed or saved.</p>';
  const n = xqNew(p);
  return `<p><b>The move is applied.</b> ${n.logs ? `${n.logs} newer log${n.logs > 1 ? 's are' : ' is'} not filed yet.` : 'Everything is filed.'}</p>`;
}
function xqButtonsHtml(p) {
  if (xqBusy) return '';
  if (xqAsk) return `<button class="go" data-act="${xqAsk === 'undo' ? 'xqundo' : 'xqapply'}">${xqAsk === 'undo' ? 'YES, UNDO IT' : 'YES, APPLY IT'}</button>`;
  const n = xqNew(p);
  return `${!xqApplied() ? '<button class="go" data-act="xqask" data-v="apply">APPLY THE MOVE</button>' : n.logs || n.rows ? '<button class="go" data-act="xqask" data-v="apply">FILE THE NEW ONES</button>' : ''}
    ${xqApplied() ? '<button class="link" data-act="xqask" data-v="undo">Undo the move</button>' : ''}<button class="link" data-act="xqbackup">Download a backup</button>`;
}
async function xqFetch() {   // every record as the database holds it, a page at a time
  const l = [];
  for (;;) {
    const {data, error} = await sb.from('items').select('*').order('id').range(l.length, l.length + 999);
    if (error) throw error;
    l.push(...data); if (data.length < 1000) return l;
  }
}
const xqRaw = (r, data) => ({id: r.id, kind: r.kind, is_public: r.is_public, data});
async function xqWrite(l) {
  for (let i = 0; i < l.length; i += 200) { const {error} = await sb.from('items').upsert(l.slice(i, i + 200)); if (error) throw error; }
}
async function xqRun(what, label, done) {
  if (typeof xpGBusy !== 'undefined' && xpGBusy) return flash('Google Calendar is syncing. Try again in a few seconds');
  xqBusy = label; xqAsk = ''; renderExpro();
  try { await xpQ; const msg = await what(await xqFetch()); xqBusy = done; await load(); xqBusy = ''; flash(msg); }
  catch (e) { xqBusy = ''; flash('That did not finish: ' + e.message + '. It is safe to try again'); await load(); }
  renderExpro();
}
const xqApply = () => xqRun(async raw => {
  const p = xqPlan(raw.map(toDoc)), have = new Map(raw.map(r => [r.id, r]));
  const add = [...p.tags, ...p.quests].filter(o => !have.has(o.id)).map(({used, id, kind, is_public, ...data}) => ({id, kind, is_public: false, data: JSON.parse(JSON.stringify(data))}));
  for (const q of p.quests) {   // a quest that's already there gets any new sidequests added to it; nothing of it is taken away
    const r = have.get(q.id); if (!r || !q.subs) continue;
    const more = q.subs.filter(s => !have.has(s.q) && !(r.data.subs || []).some(x => x.q === s.q));
    if (more.length) add.push(xqRaw(r, {...r.data, subs: [...(r.data.subs || []), ...more]}));
  }
  await xqWrite(add);
  const logs = [...p.links].filter(([id]) => have.has(id) && !have.get(id).data.quests).map(([id, quests]) => xqRaw(have.get(id), {...have.get(id).data, quests}));
  await xqWrite(logs);
  return `Done: ${logs.length} logs and plans filed under Quests`;
}, 'Applying the move...', 'Almost done...');
const xqUndo = () => xqRun(async raw => {
  await xqWrite(raw.filter(r => r.data && r.data.quests).map(r => { const {quests, ...data} = r.data; return xqRaw(r, data); }));
  const ids = raw.filter(r => r.kind === 'tag' || r.kind === 'quest').map(r => r.id);
  for (let i = 0; i < ids.length; i += 100) { const {error} = await sb.from('items').delete().in('id', ids.slice(i, i + 100)); if (error) throw error; }
  return 'The move is undone';
}, 'Undoing the move...', 'Almost done...');
async function xqBackup() {
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(await xqFetch())], {type: 'application/json'}));
    a.download = `jawansb-backup-${xpKey(new Date())}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4);
  } catch (e) { flash('Could not make the backup: ' + e.message); }
}
document.addEventListener('click', ev => {
  if (page !== 'expro') return;
  const b = ev.target.closest('[data-act^="xq"]'); if (!b) return;
  const a = b.dataset.act;
  if (a === 'xqopen' || a === 'xqclose') { if (xqBusy) return; xqShow = a === 'xqopen'; xqAsk = ''; renderExpro(); }
  else if (a === 'xqask') { xqAsk = b.dataset.v; renderExpro(); }
  else if (a === 'xqapply' && !xqBusy) xqApply();
  else if (a === 'xqundo' && !xqBusy) xqUndo();
  else if (a === 'xqbackup') xqBackup();
});
