/* ===== EXPRO: TAGS, step 2 of the redesign (loads last).
   - The TAG BAR at the top: your tags, most used first. Tap one to see everything under it, and log or plan it.
   - The TAG EDITOR: name, color, which tag it sits under, what its sidequests are called, and the extra fields its logs
     will ask for (the new log form, next step, asks for them).
   A child tag counts in its parent. Tags are records {kind "tag"}; logs name them in "types" (as on EXP). */

const XT_TYPES = [['text', 'Text'], ['number', 'Number'], ['pick', 'Pick one'], ['picks', 'Pick several'], ['names', 'Names'], ['year', 'Year'], ['date', 'Date'], ['image', 'Image'], ['rows', 'Repeating row'], ['calories', 'Calculated total']];
const XT_LOCKED = ['tg-movie', 'tg-music', 'tg-prayer'];   // other screens find these by name, so they keep it for now
const XT_TIME = ['morning', 'night'];   // EXPRO added these by itself; they aren't tags

let xtM = null;   // worked out once per redraw
function xtModel() {
  const plan = xqPlan(all), tags = new Map(), byName = new Map();
  const claim = t => { tags.set(t.id, t); [t.name, ...(t.aka || [])].forEach(n => byName.set(key(n), t.id)); };
  all.filter(x => x.kind === 'tag').forEach(claim);
  xpTagList().forEach(n => { if (!byName.has(key(n)) && !XT_TIME.includes(key(n))) { const p = plan.tags.find(t => [t.name, ...(t.aka || [])].some(a => key(a) === key(n))); if (p && !tags.has(p.id)) { const {used, ...t} = p; claim(t); byName.set(key(n), t.id); } else claim({id: 'tg-' + xqSlug(key(n)), kind: 'tag', is_public: false, name: n}); } });
  const quests = new Map(all.filter(x => x.kind === 'quest').map(q => [q.id, q]));
  const links = x => x.quests || plan.links.get(x.id) || [];
  const unfiled = new Set(); plan.links.forEach((ids, id) => { const x = all.find(o => o.id === id); if (x && !x.quests) ids.forEach(i => unfiled.add(i)); });
  plan.quests.forEach(q => { if (!quests.has(q.id) && unfiled.has(q.id)) quests.set(q.id, q); });
  const parents = new Map(); quests.forEach(q => (q.subs || []).forEach(s => parents.set(s.q, [...(parents.get(s.q) || []), q.id])));
  const qTags = (id, seen = new Set()) => { if (seen.has(id)) return []; seen.add(id); const t = (quests.get(id) || {}).tags || []; return t.length ? t : (parents.get(id) || []).flatMap(p => qTags(p, seen)); };   // a sidequest with no tag of its own takes its quest's
  const tagIdsOf = x => [...new Set([...tagsOf(x, 'types').map(n => byName.get(key(n))), ...links(x).flatMap(i => qTags(i))].filter(Boolean))];
  const up = id => { const out = []; while (id && tags.has(id) && !out.includes(id)) { out.push(id); id = tags.get(id).parent; } return out; };   // the tag and the ones above it
  const acts = xpActs().map(a => ({a, t: new Set(tagIdsOf(a).flatMap(up)), q: links(a)}));
  const count = new Map(), time = new Map(); acts.forEach(o => o.t.forEach(t => { count.set(t, (count.get(t) || 0) + 1); time.set(t, (time.get(t) || 0) + (o.a.what === 'sleep' ? 0 : o.a.minutes || 0)); }));
  return {plan, tags, byName, quests, links, parents, tagIdsOf, up, acts, count, time};
}
const xtKids = (m, id) => [...m.tags.values()].filter(t => (m.tags.has(t.parent) ? t.parent : undefined) === id).sort((a, b) => (m.count.get(b.id) || 0) - (m.count.get(a.id) || 0) || key(a.name).localeCompare(key(b.name)));
const xtUntagged = m => [...m.quests.values()].filter(q => !m.parents.has(q.id) && !(q.tags || []).some(t => m.tags.has(t)));
const xtChip = (t, extra = '') => `<button class="chip xtchip" style="${ts('types', t.name)}" data-act="xtview" data-v="${esc(t.id)}">${esc(t.name)}${extra}</button>`;

/* --- the bar: + LOG on its own, and a switch that shows your tags (most time spent first) --- */
let xtShow = (() => { try { return localStorage.getItem('xpTags') === '1'; } catch (e) { return false; } })();
function xtBarHtml() {
  const m = xtM = xtModel(), h = new Date().getHours();
  const l = [...m.tags.values()].sort((a, b) => (m.time.get(b.id) || 0) - (m.time.get(a.id) || 0) || (m.count.get(b.id) || 0) - (m.count.get(a.id) || 0) || key(a.name).localeCompare(key(b.name)));
  const un = xtUntagged(m).length;
  return `<div class="xtop"><button class="go xglog" data-act="xllog">+ LOG</button><button class="go2 xlmoodbtn" data-act="xlmood"${xpMoodBtnStyle()}>LOG MOOD</button>${h >= 17 || h < 4 ? '<button class="go2 xlbedbtn" data-act="xlbed">GOING TO BED</button>' : ''}
    <button class="xtswitch${xtShow ? ' on' : ''}" data-act="xtshow" role="switch" aria-checked="${xtShow}"><i></i>Tags</button></div>
    ${xtShow ? `<div class="xtbar">${l.map(t => xtChip(t)).join('')}${un ? `<button class="tag xtsm" data-act="xtview" data-v="untagged">Untagged ${un}</button>` : ''}<button class="link" data-act="xtedit">Edit tags</button></div>` : ''}`;
}

/* --- one tag: everything under it --- */
let xtSel = null, xtEd = null;
// is a quest done today? need: only these sidequests count
function xtDone(m, today, id, need, seen = new Set()) {
  if (seen.has(id)) return false; seen = new Set(seen).add(id);
  if (need) return need.every(n => xtDone(m, today, n, null, seen));
  const q = m.quests.get(id), subs = ((q && q.subs) || []).filter(s => !s.fail);
  if (!subs.length || today.get(id) && !q.any) return !!today.get(id);
  if (q.any) return subs.filter(s => xtDone(m, today, s.q, s.need, seen)).length + (today.get(id) || 0) >= q.any;
  const req = subs.filter(s => !s.opt);
  return req.length ? req.every(s => xtDone(m, today, s.q, s.need, seen)) : subs.some(s => xtDone(m, today, s.q, s.need, seen));
}
function xtProgress(m, today, q) {
  if (q.repeat === 'w') return `<em>${xpWeekCount(q).size} of ${q.times || 1} this week</em>`;
  const subs = (q.subs || []).filter(s => !s.opt);
  if (subs.some(s => s.fail && today.get(s.q))) return '<em class="bad">failed today</em>';
  const real = subs.filter(s => !s.fail), n = real.filter(s => xtDone(m, today, s.q, s.need)).length;
  if (q.any) return `<em${n + (today.get(q.id) || 0) >= q.any ? ' class="good"' : ''}>${n + (today.get(q.id) || 0)} of ${q.any} today</em>`;
  if (xtDone(m, today, q.id)) return '<em class="good">done today</em>';
  return `<em>${real.length ? `${n} of ${real.length} today` : 'not yet today'}</em>`;
}
const xtActsBtns = id => `<span class="xtb"><button class="link" data-act="xtlog" data-v="${esc(id)}">Log</button><button class="link" data-act="xtgo" data-v="${esc(id)}">Start</button><button class="link" data-act="xtplan" data-v="${esc(id)}">Plan</button><button class="link" data-act="xnedit" data-v="${esc(id)}">Edit</button></span>`;
function xtViewHtml() {
  const m = xtM, t = xtSel === 'untagged' ? null : m.tags.get(xtSel);
  if (!t && xtSel !== 'untagged') return '';
  const day = xpToday(), today = new Map(), last = new Map(), n = new Map();
  m.acts.forEach(({a, q}) => q.forEach(i => { if (a.day === day) today.set(i, (today.get(i) || 0) + 1); if ((a.start || '') > (last.get(i) || '')) last.set(i, a.start || ''); n.set(i, (n.get(i) || 0) + 1); }));
  if (!t) {
    const opts = (function walk(p, d) { return xtKids(m, p).map(k => `<option value="${esc(k.id)}">${'- '.repeat(d)}${esc(k.name)}</option>` + walk(k.id, d + 1)).join(''); })(undefined, 0);
    return xtSheet(`<h2>Untagged</h2><ul class="xtql">${xtUntagged(m).sort((a, b) => (n.get(b.id) || 0) - (n.get(a.id) || 0)).map(q => `<li><div class="xtq"><b>${esc(q.title)}</b><select data-xtput="${esc(q.id)}"><option value="">Put under...</option>${opts}</select></div></li>`).join('') || '<li class="mute">Nothing left to sort.</li>'}</ul>`,
      '<button class="go2" data-act="xtclose">CLOSE</button>');
  }
  const mine = m.acts.filter(o => o.t.has(t.id)), under = q => (q.tags || []).some(i => m.up(i).includes(t.id));
  const ids = new Set([...m.quests.values()].filter(under).map(q => q.id)); mine.forEach(o => o.q.forEach(i => m.quests.has(i) && ids.add(i)));
  const top = [...ids].filter(i => !(m.parents.get(i) || []).some(p => ids.has(p))).map(i => m.quests.get(i)).sort((a, b) => (last.get(b.id) || '').localeCompare(last.get(a.id) || '') || a.title.localeCompare(b.title));
  const line = (q, need, depth, seen) => {
    const subs = (q.subs || []).filter(s => m.quests.has(s.q) && !seen.has(s.q) && (!need || need.includes(s.q)));
    const tot = (function sum(i, nd, s) { if (s.has(i)) return 0; s.add(i); return (n.get(i) || 0) + (((m.quests.get(i) || {}).subs) || []).filter(x => !nd || nd.includes(x.q)).reduce((a, x) => a + sum(x.q, x.need, s), 0); })(q.id, need, new Set());
    const info = q.repeat ? (depth ? (xtDone(m, today, q.id, need) ? '<em class="good">done today</em>' : '') : xtProgress(m, today, q)) : q.done ? '<em class="good">finished</em>' : depth && today.get(q.id) ? '<em class="good">done today</em>' : '';
    const head = `<div class="xtq"><span><b>${esc(q.title)}</b>${info}${tot ? `<small>${tot} log${tot > 1 ? 's' : ''}</small>` : ''}</span>${xtActsBtns(q.id)}</div>`;
    return `<li>${subs.length ? `<details data-xtd="${esc(q.id)}"${xtOpenQ.has(q.id) ? ' open' : ''}><summary>${head}</summary><ul>${subs.map(s => line(m.quests.get(s.q), s.need, depth + 1, new Set(seen).add(q.id))).join('')}</ul></details>` : head}</li>`;
  };
  const sect = (h, l) => l.length ? `<h3 class="xlh">${h}</h3><ul class="xtql">${l.map(q => line(q, null, 0, new Set())).join('')}</ul>` : '';
  const soon = all.filter(x => x.kind === 'event' && (x.rep || x.day >= day) && m.tagIdsOf(x).some(i => m.up(i).includes(t.id))).sort((a, b) => (a.day + p2(Math.floor(a.start / 60))).localeCompare(b.day + p2(Math.floor(b.start / 60)))).slice(0, 8);
  const mins = mine.reduce((s, o) => s + (o.a.minutes || 0), 0), q = xpQol(mine.map(o => o.a)), kids = xtKids(m, t.id), over = m.tags.get(t.parent);
  const recent = [...mine].sort((a, b) => (b.a.start || '').localeCompare(a.a.start || '')).slice(0, 8);
  return xtSheet(`<h2><span class="chip" style="${ts('types', t.name)}">${esc(t.name)}</span></h2>
    <p class="mute">${mine.length} log${mine.length === 1 ? '' : 's'}${mins ? ', ' + dur(mins) : ''}${q != null ? `, ${q.toFixed(2)} stars` : ''}</p>
    ${over || kids.length ? `<div class="xtbar">${over ? `<small>Under</small>${xtChip(over)}` : ''}${kids.length ? `<small>Holds</small>${kids.map(k => xtChip(k)).join('')}` : ''}</div>` : ''}
    ${soon.length ? `<h3 class="xlh">COMING UP</h3><ul class="xtql">${soon.map(e => `<li><div class="xtq"><span><b>${esc(e.title)}</b><small>${e.rep ? 'weekly' : esc(xpDayName(e.day))}</small></span><span class="xtb"><button class="link" data-act="xtev" data-v="${esc(e.id)}">Open</button></span></div></li>`).join('')}</ul>` : ''}
    ${sect('REPEATING', top.filter(q => q.repeat))}${sect('QUESTS', top.filter(q => !q.repeat))}
    ${recent.length ? `<h3 class="xlh">RECENT</h3><ul class="xtql">${recent.map(({a}) => `<li><div class="xtq"><span><b>${esc(a.title)}</b><small>${esc(xpDayName(a.day))}${a.minutes > 1 ? ', ' + dur(a.minutes) : ''}</small></span><span class="xtb"><button class="link" data-act="xtentry" data-v="${esc(a.id)}">Open</button></span></div></li>`).join('')}</ul>` : ''}`,
    `<button class="go" data-act="xtedit" data-v="${esc(t.id)}">EDIT TAG</button><button class="go2" data-act="xtclose">CLOSE</button>`);
}
const xtOpenQ = new Set();
const xtSheet = (body, btns) => `<div class="xlwiz xlsheet"><div class="xlcard xqcard xtcard">${body}<div class="xlbtns">${btns}</div></div></div>`;

/* --- log, start or plan a quest, in the one log form --- */
function xtQuestTypes(m, id) {   // its own tags, or the nearest quest above it that has some
  const seen = new Set(); let level = [id];
  while (level.length) {
    const t = level.flatMap(i => (m.quests.get(i) || {}).tags || []).filter(i => m.tags.has(i));
    if (t.length) return [...new Set(t)].map(i => m.tags.get(i).name);
    level.forEach(i => seen.add(i)); level = level.flatMap(i => m.parents.get(i) || []).filter(i => !seen.has(i));
  }
  return [];
}
function xtAs(id) {   // so the morning, bedtime and to do screens count it too
  const k = id.slice(2);
  if (['shower', 'shave', 'trim', 'hair'].includes(k)) return {what: 'fresh', x: {did: [k]}};
  if (k === 'teeth-am') return {what: 'fresh', x: {did: ['teeth']}};
  if (k === 'teeth-pm') return {what: 'nteeth'};
  if (k === 'minox-am' || k === 'minox-pm') return {what: 'fresh', x: {did: ['minox']}};
  if (['run', 'swim', 'bike', 'lift'].includes(k)) return {what: 'exercise', x: {kind: k}};
  if (k === 'skincare' || k === 'cofprep' || k === 'family') return {what: k};
  return {};
}
function xtStart(mode, id) { xtSel = null; renderExpro(); xlgFor(id, mode); }

/* --- the Tag Editor --- */
function xtEdit(id) {   // id '' : the list; 'new': a new one
  const m = xtM || xtModel(), t = m.tags.get(id);
  if (!id) xtEd = {list: true};
  else xtEd = {id: t ? t.id : 'new', name: t ? t.name : '', color: t ? tcol('types', t.name) : '', parent: (t && t.parent) || '', pattern: t ? (t.pattern || []).join(', ') : '',
    fields: t ? (t.fields || []).map(f => ({name: f.name, type: f.type, extra: (f.options || f.cols || []).join(', ') || f.unit || ''})) : [], ask: ''};
  xtSel = null;
}
const xtList = s => String(s || '').split(',').map(x => x.trim()).filter(Boolean);
const XT_EXTRA = {number: 'Unit (e.g. mi)', pick: 'Choices, with commas', picks: 'Choices, with commas', rows: 'Columns, with commas'};
function xtEditHtml() {
  const m = xtM, e = xtEd;
  if (e.list) {
    const tree = (p, d) => xtKids(m, p).map(t => `<li style="padding-left:${d * 18}px"><button class="chip xtchip" style="${ts('types', t.name)}" data-act="xtedit" data-v="${esc(t.id)}">${esc(t.name)}</button><small>${m.count.get(t.id) || 0}</small></li>` + tree(t.id, d + 1)).join('');
    return xtSheet(`<h2>Tags</h2><ul class="xttree">${tree(undefined, 0) || '<li class="mute">No tags yet.</li>'}</ul>`, '<button class="go" data-act="xtedit" data-v="new">NEW TAG</button><button class="go2" data-act="xtclose">CLOSE</button>');
  }
  const t = m.tags.get(e.id), below = i => m.up(i).includes(e.id);
  const parents = (function walk(p, d) { return xtKids(m, p).filter(k => !below(k.id)).map(k => `<option value="${esc(k.id)}"${e.parent === k.id ? ' selected' : ''}>${'- '.repeat(d)}${esc(k.name)}</option>` + walk(k.id, d + 1)).join(''); })(undefined, 0);
  const from = m.up(e.parent).map(i => m.tags.get(i)).filter(p => (p.fields || []).length || (p.pattern || []).length);
  const used = t && (m.count.get(t.id) || xtKids(m, t.id).length || [...m.quests.values()].some(q => (q.tags || []).includes(t.id)) || XQ_TAGS.some(x => 'tg-' + x.id === t.id) || all.some(x => tagsOf(x, 'types').some(n => key(n) === key(t.name))));
  const locked = XT_LOCKED.includes(e.id);
  return xtSheet(`<h2>${t ? 'Edit tag' : 'New tag'}</h2>
    <label>Name</label><div class="xtnm"><input id="xtName" data-xte="name" maxlength="40" autocomplete="off" value="${esc(e.name)}"${locked ? ' disabled title="Other screens find this tag by its name"' : ''}><input type="color" data-xte="color" value="${e.color || '#888888'}" aria-label="Color"></div>
    <label>Under</label><select data-xte="parent"><option value="">Nothing (a top tag)</option>${parents}</select>
    <label>Sidequests are called</label><input data-xte="pattern" maxlength="120" autocomplete="off" placeholder="e.g. Season, Episode" value="${esc(e.pattern)}">
    <label>Logs ask for</label>
    ${from.map(p => `<p class="mute xtfrom">From ${esc(p.name)}: ${esc([...(p.fields || []).map(f => f.name), ...(p.pattern || [])].join(', '))}</p>`).join('')}
    ${e.fields.map((f, i) => `<div class="xtf"><input data-xtf="${i}" data-k="name" placeholder="Field name" maxlength="40" value="${esc(f.name)}"><select data-xtf="${i}" data-k="type">${XT_TYPES.map(([v, l]) => `<option value="${v}"${f.type === v ? ' selected' : ''}>${l}</option>`).join('')}</select><button class="xldx" data-act="xtfrm" data-v="${i}" aria-label="Remove field">x</button>
      ${XT_EXTRA[f.type] ? `<input class="xtfx" data-xtf="${i}" data-k="extra" placeholder="${XT_EXTRA[f.type]}" value="${esc(f.extra)}">` : ''}</div>`).join('')}
    <button class="link" data-act="xtfadd">+ Add a field</button>
    ${e.ask ? `<p><b>${esc(e.ask)}</b></p>` : ''}
    ${t && !used ? `<button class="link xtdel" data-act="xtdel">${e.del ? 'Tap again to delete this tag' : 'Delete tag'}</button>` : ''}`,
    `<button class="go" data-act="xtsave">${e.ask ? 'YES, RENAME' : 'SAVE'}</button><button class="go2" data-act="xtedit" data-v="">BACK</button>`);
}
const xtUses = name => all.filter(x => !['tag', 'quest', 'settings'].includes(x.kind) && tagsOf(x, 'types').some(t => key(t) === key(name))).length;
async function xtSave() {
  const m = xtM, e = xtEd, old = m.tags.get(e.id), name = e.name.trim().replace(/\s+/g, ' ');
  if (!name) return flash('Give the tag a name');
  if (name.includes(',')) return flash('A tag name can\'t have a comma');
  if (XT_TIME.includes(key(name))) return flash('Morning and Night are routines now, not tags');
  const clash = m.byName.get(key(name)); if (clash && clash !== e.id) return flash(`You already have a tag for "${name}"`);
  const renamed = old && old.name !== name, uses = renamed ? xtUses(old.name) : 0;
  if (uses && !e.ask) { e.ask = `This renames it on ${uses} thing${uses > 1 ? 's' : ''} you've logged or planned, EXP posts included.`; return xtRedraw(); }
  const fields = e.fields.filter(f => f.name.trim()).map(f => ({name: f.name.trim(), type: f.type,
    options: f.type === 'pick' || f.type === 'picks' ? xtList(f.extra) : undefined, cols: f.type === 'rows' ? xtList(f.extra) : undefined, unit: f.type === 'number' ? f.extra.trim() || undefined : undefined}));
  const id = old ? old.id : 'tg-' + xqSlug(key(name)) + (m.tags.has('tg-' + xqSlug(key(name))) ? '-' + Date.now().toString(36) : '');
  const aka = [...(old ? [...(old.aka || []), ...(renamed && key(old.name) !== key(name) ? [old.name] : [])] : [])].filter(a => key(a) !== key(name));
  const tag = {...(old || {}), id, kind: 'tag', is_public: false, name, parent: e.parent || undefined, pattern: xtList(e.pattern).length ? xtList(e.pattern) : undefined, fields: fields.length ? fields : undefined, aka: aka.length ? aka : undefined};
  const saves = [tag], over = m.tags.get(e.parent); if (over && !all.some(x => x.id === over.id)) saves.push(over);
  if (e.color && (renamed || !old || e.color !== tcol('types', old.name))) {
    const c = {...colors()}; Object.keys(c).filter(k => old && key(k) === key('types:' + old.name)).forEach(k => delete c[k]);
    c['types:' + name] = e.color; saves.push({...settings(), kind: 'settings', is_public: true, colors: c});
  }
  CANON['types:' + key(name)] = name;
  xtEd = {list: true};
  const ok = await xpSave(saves, uses ? undefined : 'Tag saved');
  if (!ok || !uses) return;
  // the rename on what you've logged: each one is read fresh from the database and only its tag name changes
  const was = key(old.name);
  xqRun(async raw => {
    const l = raw.filter(r => !['tag', 'quest', 'settings'].includes(r.kind) && r.data && tagsOf(r.data, 'types').some(t => key(t) === was))
      .map(r => { const {type, ...data} = r.data; return xqRaw(r, {...data, types: [...new Set(tagsOf(r.data, 'types').map(t => key(t) === was ? name : t))]}); });
    await xqWrite(l);
    return `Renamed on ${l.length} thing${l.length > 1 ? 's' : ''}`;
  }, 'Renaming...', '');
}
function xtRedraw() { const c = document.querySelector('.xtcard'), y = c ? c.scrollTop : 0; renderExpro(); const n = document.querySelector('.xtcard'); if (n) n.scrollTop = y; }
const xtSheetsHtml = () => xtEd ? xtEditHtml() : xtSel ? xtViewHtml() : '';

document.addEventListener('click', ev => {   // the link on the settings page (runs first, so the editor is there when EXPRO draws)
  if (ev.target.closest('[data-xtopen]')) { xtSel = null; xtEd = {list: true}; }
}, true);
document.addEventListener('click', ev => {
  if (page !== 'expro') return;
  const b = ev.target.closest('[data-act^="xt"]'); if (!b) return;
  const a = b.dataset.act, v = b.dataset.v;
  if (b.closest('summary')) ev.preventDefault();   // a Log or Plan button inside a fold doesn't fold it
  if (a === 'xtshow') { xtShow = !xtShow; try { localStorage.setItem('xpTags', xtShow ? '1' : '0'); } catch (e) {} renderExpro(); }
  else if (a === 'xtview') { xtSel = v; xtEd = null; renderExpro(); }
  else if (a === 'xtclose') { xtSel = xtEd = null; renderExpro(); }
  else if (a === 'xtlog' || a === 'xtgo' || a === 'xtplan') xtStart({xtlog: 'done', xtgo: 'start', xtplan: 'plan'}[a], v);
  else if (a === 'xtev') { xtSel = null; xpEvOpen(v); renderExpro(); }
  else if (a === 'xtentry') { const o = all.find(x => x.id === v); if (o) openModal('e', o); }
  else if (a === 'xtedit') { xtEdit(v || ''); renderExpro(); }
  else if (a === 'xtfadd') { xtEd.fields.push({name: '', type: 'text', extra: ''}); xtRedraw(); }
  else if (a === 'xtfrm') { xtEd.fields.splice(+v, 1); xtRedraw(); }
  else if (a === 'xtsave') xtSave();
  else if (a === 'xtdel') { if (!xtEd.del) { xtEd.del = true; return xtRedraw(); } const id = xtEd.id; xtEd = {list: true}; xpDelete([id], 'Tag deleted'); }
});
document.addEventListener('toggle', ev => { const d = ev.target.dataset && ev.target.dataset.xtd; if (d) ev.target.open ? xtOpenQ.add(d) : xtOpenQ.delete(d); }, true);
function xtField(ev) {
  const el = ev.target; if (page !== 'expro' || !xtEd || !el.dataset) return false;
  if (el.dataset.xte) { xtEd[el.dataset.xte] = el.value; if (el.dataset.xte === 'name') xtEd.ask = ''; return true; }
  if (el.dataset.xtf != null) { xtEd.fields[+el.dataset.xtf][el.dataset.k] = el.value; return true; }
  return false;
}
document.addEventListener('input', xtField);
document.addEventListener('change', ev => {
  if (page !== 'expro') return;
  if (xtField(ev)) { if (ev.target.dataset.k === 'type' || ev.target.dataset.xte === 'parent') xtRedraw(); return; }
  const q = ev.target.dataset && ev.target.dataset.xtput; if (!q || !ev.target.value) return;
  const {built, used, ...quest} = xtM.quests.get(q), t = xtM.tags.get(ev.target.value);
  xpSave([JSON.parse(JSON.stringify({...quest, tags: [t.id]})), ...(all.some(x => x.id === t.id) ? [] : [t])], `"${quest.title}" is under ${t.name}`);
});
