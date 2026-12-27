/* ===== EXPRO, part 1: TYPES and QUESTS (only your login gets this code; see /api/expro in src/worker.js).
   TYPE  {kind "type", name, parent (type id), color (none = automatic), fields: [{id, name, kind, options, unit}], pub, drain,
          repeat {per 'd' | 'w', n}, games: [video game ids], gcal, archived}
         Levels, as deep as you like: Type 1 Health > Type 2 Exercise > Type 3 Lift > Type 4 Bench. Each level asks for its own
         fields on top of the ones above it, and is drawn in its Type 1's color, a little darker each time, unless you pick one.
         IN MORE THAN ONE PLACE: things overlap (Computer drudgery belongs to Work and to Creative > Editing). Then there's one
         record per place, tied by the same "same": they share their name, fields and settings, and each has its own parent. A quest
         points at the place it was done in, so drudgery done while editing counts toward Creative and never toward Work, while the
         type's own numbers add up every place and show how they split.
   QUEST an EXP item (no kind): one thing you did, are doing or will do. It's a type, placed in time. It has no title: its types say what it is.
         (Titles are for the Blog.) Nothing else has an ID.
         {type (id of its deepest type), path (the type names, top first), title (the last type's name, filled in by itself),
          day, start, end, dateOnly, task (see TASKS below), len, minutes, bonus (EXP added when it's finished),
          state, worked, rating, f (field answers by field id), parts, ...}. See the top of public/app.js.
   PARTS what's inside a quest, added whenever you like (Bench inside Lift): [{k, type, done, at, min (its own minutes), f, note, + path, label, vals}].
   Field kinds: text, number (unit), choice (a dropdown whose list grows), multi (pick several), tags (chips), sets (weight x reps), date. */

const qId = p => p + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const p2 = n => String(n).padStart(2, '0');
const qDay = (d = new Date()) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;   // a date as "2026-11-29" (your own time)
const qToday = () => qDay();
const qShift = (k, n) => { const d = new Date(k + 'T12:00'); d.setDate(d.getDate() + n); return qDay(d); };
const qGap = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 864e5);
const qMon = k => { const d = new Date(k + 'T12:00'); return qShift(k, -((d.getDay() + 6) % 7)); };   // the Monday of its week
const qFmt = (k, o) => new Date(k + 'T12:00').toLocaleDateString([], o);
const qMin = iso => { const d = new Date(iso); return d.getHours() * 60 + d.getMinutes(); };   // minutes after midnight
const qClock = m => { m = ((m % 1440) + 1440) % 1440; const h = Math.floor(m / 60), mm = m % 60; return `${h % 12 || 12}${mm ? ':' + p2(mm) : ''}${h < 12 ? 'am' : 'pm'}`; };
const qAt = (k, m) => new Date(`${k}T${p2(Math.floor(m / 60))}:${p2(m % 60)}`).toISOString();   // a day and minutes -> a time
const qHM = iso => { const d = new Date(iso); return p2(d.getHours()) + ':' + p2(d.getMinutes()); };
const qHMmin = s => { const [h, m] = (s || '').split(':').map(Number); return isNaN(h) ? null : h * 60 + (m || 0); };

/* --- reading --- */
const qTypes = () => all.filter(x => x.kind === 'type');
const qLogs = () => all.filter(isLog);
const qGet = id => id ? all.find(x => x.id === id) : null;
const qKids = p => qTypes().filter(t => (t.parent || null) === (p || null)).sort((a, b) => a.name.localeCompare(b.name));
const qChain = t => { const l = []; for (let x = t, n = 0; x && n < 20; x = qGet(x.parent), n++) l.unshift(x); return l; };   // top type first
const qByType = (a, b) => { const A = qChain(qGet(a.type)), B = qChain(qGet(b.type)), n = (A[0] ? A[0].name : '\uffff').localeCompare(B[0] ? B[0].name : '\uffff'); return n || A.length - B.length || A.map(x => x.name).join(' / ').localeCompare(B.map(x => x.name).join(' / ')); };   // by top type, then the shallowest first, then side by side under the same one
const qPath = t => qChain(t).map(x => x.name).join(' / ');
const qUnder = id => { const out = new Set([id]); let grew = true; while (grew) { grew = false; qTypes().forEach(t => { if (t.parent && out.has(t.parent) && !out.has(t.id)) { out.add(t.id); grew = true; } }); } return out; };   // a type and everything inside it

// one type in several places: all its records, oldest first (just itself if it's only in one)
const qSame = t => !t ? [] : t.same ? qTypes().filter(x => x.same === t.same).sort((a, b) => (a.created || '').localeCompare(b.created || '')) : [t];
const qShared = t => qSame(t).length > 1;
const qUnderAll = t => new Set(qSame(t).flatMap(x => [...qUnder(x.id)]));
const qWhere = t => qGet(t.parent) ? qPath(qGet(t.parent)) : 'Type 1';   // the place, in words
const Q_SHARE = ['name', 'color', 'fields', 'pub', 'drain', 'gcal', 'repeat', 'games', 'archived'];
const qSpread = t => [t, ...qSame(t).filter(x => x.id !== t.id).map(x => ({...x, ...Object.fromEntries(Q_SHARE.map(k => [k, t[k]]))}))];   // a change to one place's record, made in all of them
// can it go there? Not where it already is, and never inside itself
const qCanPlace = (t, parent) => { const own = new Set(qSame(t).map(x => x.id)); return !qSame(t).some(x => (x.parent || '') === (parent || '')) && !qChain(qGet(parent)).some(x => own.has(x.id)); };
const qPlaceRec = (t, parent) => ({id: qId('ty'), kind: 'type', is_public: false, created: new Date().toISOString(), same: t.same || t.id, parent: parent || undefined, ...Object.fromEntries(Q_SHARE.map(k => [k, t[k]]))});
// the same name somewhere else: it's the same type (the one you've had longest, if you split some apart)
const qNamed = (name, parent) => qTypes().filter(t => key(t.name) === key(name.trim()) && qCanPlace(t, parent)).sort((a, b) => (a.created || '').localeCompare(b.created || ''))[0];
const qWheres = l => l.map(qWhere).join(' and ');

/* --- colors: your pick, or the parent's a little darker, or (top types) the automatic one from the name --- */
function qHsl(hex) {
  const [r, g, b] = h2r(hex).map(v => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  return [hueOf(hex), d ? d / (1 - Math.abs(2 * l - 1)) * 100 : 0, l * 100];
}
const qDarker = hex => { const [h, s, l] = qHsl(hex); return hsl(h, s, Math.max(12, l * .8)); };
function qColor(t) {
  if (!t) return '#888888';
  if (t.color) return t.color;
  const p = qGet(t.parent);
  return p && p !== t ? qDarker(qColor(p)) : auto('types' + t.name);
}
function qColorsInto(tc) { qTypes().forEach(t => { tc[key(t.name)] = qColor(t); }); }   // app.js: chips and the board use these
const qChipStyle = t => { const c = qColor(t); return `background:${c};color:${ink(c)}`; };

/* --- what a type asks for, and how it behaves (its own setting, else the nearest level above that has one) --- */
const qNear = (t, f) => qChain(t).reverse().find(f);
const qFields = t => t ? qChain(t).flatMap(x => (x.fields || []).map(f => ({...f, from: x}))) : [];   // every level's fields, top first
const qDrain = t => qChain(t).some(x => x.drain);
const qTypePub = t => { const c = qNear(t, x => x.pub != null); return c ? c.pub : false; };
const qStateOf = l => l.state || 'done';
// every quest of a type or anything under it, and quests with one of those inside them
const qHas = (l, under) => under.has(l.type) || (l.parts || []).some(p => under.has(p.type));
const qLogsOf = id => { const u = qUnder(id); return qLogs().filter(l => qHas(l, u)); };   // in this place only
// what a quest gives those types: all of it if the quest is one of them; if they're only inside it, just their own minutes
const qSlice = (l, u) => u.has(l.type) ? l : {...l, slice: (l.parts || []).filter(p => u.has(p.type)).reduce((n, p) => n + (p.min || 0), 0)};
const qSliceMin = l => l.slice != null ? l.slice : l.minutes || 0;
const qUsual = t => { const u = qUnderAll(t), l = qLogs().filter(x => u.has(x.type) && x.state === 'done' && !x.dateOnly && x.minutes).slice(-5); return l.length ? Math.round(l.reduce((s, x) => s + x.minutes, 0) / l.length) : 60; };

/* --- EXPRO's private settings: one record (Google Calendar, which streaks are important, what's folded away) --- */
const qCfg = () => all.find(x => x.id === 'qcfg') || {id: 'qcfg', kind: 'qcfg', is_public: false};
const qCfgSave = (patch, msg) => qPut([{...qCfg(), ...patch}], msg);

/* --- saving: several items at once. Nothing here ever talks to Google. --- */
async function qPut(list, msg) {
  list = list.filter(Boolean); if (!list.length) return true;
  const {error} = await sb.from('items').upsert(list.map(row));
  if (error) { flash('Save failed: ' + error.message); return false; }
  if (msg) flash(msg); else actQuiet('Saved ' + list.length);
  await load(); return true;
}
async function qDel(ids, msg) {
  const old = all.filter(x => ids.includes(x.id)); if (!old.length) return;
  const {error} = await sb.from('items').delete().in('id', ids);
  if (error) return flash('Delete failed: ' + error.message);
  flash(msg || `Deleted ${old.length}`, old); await load();
}

/* --- what a quest carries from its types, so visitors see it too: the names, the colors, what's inside it in words --- */
const qValText = (f, v) => f.kind === 'sets' ? v.map(s => `${s.w}${s.w !== '' && s.r !== '' ? 'x' : ''}${s.r}`).join(', ') : [].concat(v).join(', ') + (f.unit ? ' ' + f.unit : '');
const qTagsOut = (fds, vals) => { const out = {}; fds.filter(f => f.kind === 'tags').forEach(f => { const v = (vals || {})[f.id]; if (v && v.length) out[f.name] = [...(out[f.name] || []), ...v]; }); return Object.keys(out).length ? out : undefined; };
function qStamp(l) {
  const t = qGet(l.type), chain = qChain(t), above = new Set(chain.map(x => x.id)), tc = {}, ends = [];
  const parts = (l.parts || []).map(p => {
    const c = qGet(p.type) ? qChain(qGet(p.type)) : chain, own = c.filter(x => !above.has(x.id)), fds = own.flatMap(x => x.fields || []);
    own.forEach(x => { tc[x.name] = qColor(x); }); if (own.length) ends.push(own[own.length - 1]);
    return {...p, path: c.map(x => x.name), label: own.length ? own.map(x => x.name).join(' / ') : p.label || 'Item',
      vals: fds.filter(f => p.f && p.f[f.id] != null && f.kind !== 'tags').map(f => qValText(f, p.f[f.id])).join(', ') || undefined, tags: qTagsOut(fds, p.f)};
  });
  if (!t) return {title: l.nm || 'No type yet', parts: parts.length ? parts : undefined};
  // (the ones that sit in several places, by name: EXP can then show them across all of them)
  const sh = [...new Set([...chain, ...parts.flatMap(p => qChain(qGet(p.type)))].filter(qShared).map(x => x.name))];
  chain.forEach(x => { tc[x.name] = qColor(x); });
  return {type: t.id, path: chain.map(x => x.name), types: chain.map(x => x.name), tc, title: l.nm || (p => (p.length ? p : ends.length ? ends : [t]).map(x => x.name).join(' & '))([...chain, ...ends].filter(x => [].concat(l.nmT || []).includes(x.id))), drain: qDrain(t) || undefined, sh: sh.length ? sh : undefined, parts: parts.length ? parts : undefined};
}
// quests whose stamped names or colors are out of date (after a type was renamed, moved or recolored)
const qRestamp = () => all.filter(x => !x.kind && x.type && qGet(x.type)).map(l => { const n = {...l, ...qStamp(l)}; return JSON.stringify(n) === JSON.stringify(l) ? null : n; }).filter(Boolean);

// with no titles, the first line of its notes is what tells two quests of one type apart
const qNote = l => (l.desc || '').trim().split('\n')[0].slice(0, 110);
const qGName1 = l => ((qCfg().gmap || {})[l.id] || {}).gid && key(qCfg().gmap[l.id].t || '') !== key(l.title || '') ? qCfg().gmap[l.id].t || '' : '';   // what its event is called in Google (yours to see only)

// a quest as it shows on the calendar
const qLogMin = l => l.dateOnly || !l.start ? null : qMin(l.start);
const qLogLen = l => { const s = qStateOf(l); if (s === 'running') return Math.max(15, Math.round((Date.now() - new Date(l.start)) / 6e4)); return l.end ? Math.max(1, Math.round((new Date(l.end) - new Date(l.start)) / 6e4)) : l.len || l.minutes || 30; };
/* --- TASKS and FIXED things. FIXED: it has a time (from Google Calendar, or put in the calendar's hours): it stays where it is.
   TASK: something to get done, today unless you pick another day. If its day ends and it isn't done, it moves to the next one. It
   can have a guess of when and how long (dashed on the calendar); a guess it didn't make is dropped, its length stays. --- */
const qGLinked = l => { const m = (qCfg().gmap || {})[l.id]; return !!(m && m.gid && !m.gone); };
const qTask = l => !l.g && qStateOf(l) === 'due' && !!(l.task || l.noDue || (l.dateOnly && !qGLinked(l)));   // (noDue: the old way)
const qOpen = () => qLogs().filter(l => ['due', 'running'].includes(qStateOf(l)));
const qRolls = () => { const t = qToday(); return qLogs().filter(l => qTask(l) && (l.noDue || l.day < t) && !(draft && !$('modal').hidden && draft.editId === l.id))
  .map(l => ({...l, task: true, noDue: undefined, since: l.since || l.day, day: t, start: qAt(t, 720), end: null, dateOnly: true})); };
let qRolling = false;
async function qRoll() { const l = qRolls(); if (!l.length || qRolling || offline) return false; qRolling = true; try { return await qPut(l); } finally { qRolling = false; } }
const qPartsDone = l => (l.parts || []).filter(p => p.done).length;
