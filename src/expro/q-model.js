/* ===== EXPRO, part 1: TYPES, QUESTS and LOGS (only your login gets this code; see /api/expro in src/worker.js).
   TYPE  {kind "type", name, parent (type id), color (none = automatic), fields: [{id, name, kind, options, unit}], pub, drain}
         Nested like folders: Health > Workout > Strength. A sub-type asks for its parents' fields too, and is drawn in its
         top type's color, a little darker at each level, unless you pick one.
   QUEST {kind "quest", title, types: [type ids] (it can sit in several folders), parents: [quest ids] (it's a sidequest of those),
          pub (true / false / none = its type's), drain, repeat {per 'd' | 'w', n}, archived}
   LOG   an EXP item (no kind): one time you did, are doing or will do a quest. See the top of public/app.js.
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
const qQuests = () => all.filter(x => x.kind === 'quest');
const qLogs = () => all.filter(x => isLog(x) && x.quest);
const qGet = id => id ? all.find(x => x.id === id) : null;
const qByName = (l, n) => l.find(x => key(x.name || x.title || '') === key(n.trim()));
const qKids = p => qTypes().filter(t => (t.parent || null) === (p || null)).sort((a, b) => a.name.localeCompare(b.name));
const qChain = t => { const l = []; for (let x = t, n = 0; x && n < 20; x = qGet(x.parent), n++) l.unshift(x); return l; };   // top type first
const qPath = t => qChain(t).map(x => x.name).join(' / ');
const qUnder = id => { const out = new Set([id]); let grew = true; while (grew) { grew = false; qTypes().forEach(t => { if (t.parent && out.has(t.parent) && !out.has(t.id)) { out.add(t.id); grew = true; } }); } return out; };   // a type and everything inside it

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
// logs whose saved type colors are out of date (after a type's color or name changed)
function qRetint() {
  const byName = new Map(qTypes().map(t => [key(t.name), qColor(t)]));
  return qLogs().filter(l => (l.types || []).length).map(l => { const tc = Object.fromEntries(l.types.map(n => [n, byName.get(key(n)) || (l.tc || {})[n]]).filter(x => x[1]));
    return JSON.stringify(tc) === JSON.stringify(l.tc || {}) ? null : {...l, tc}; }).filter(Boolean);
}
const qChipStyle = t => { const c = qColor(t); return `background:${c};color:${ink(c)}`; };

/* --- quests --- */
const qSubs = id => qQuests().filter(q => (q.parents || []).includes(id)).sort((a, b) => (a.created || '').localeCompare(b.created || ''));
const qTops = q => { const l = [], seen = new Set(); (function up(x) { if (!x || seen.has(x.id)) return; seen.add(x.id); const ps = (x.parents || []).map(qGet).filter(Boolean); if (!ps.length) l.push(x); ps.forEach(up); })(q); return l; };
// a quest's types: its own, else its parent quests' (a sidequest is tagged like its quest unless you say otherwise)
function qTypeIds(q, seen = new Set()) {
  if (!q || seen.has(q.id)) return []; seen.add(q.id);
  if ((q.types || []).length) return q.types.filter(qGet);
  return [...new Set((q.parents || []).flatMap(p => qTypeIds(qGet(p), seen)))];
}
const qTypesOf = q => qTypeIds(q).map(qGet).filter(Boolean);
// every field a quest's logs ask for: each type's own and its parents' (top first), once each
function qFields(q) {
  const seen = new Set(), out = [];
  qTypesOf(q).forEach(t => qChain(t).forEach(x => (x.fields || []).forEach(f => { if (!seen.has(f.id)) { seen.add(f.id); out.push({...f, from: x}); } })));
  return out;
}
const qDrain = q => !!q && (q.drain || qTypesOf(q).some(t => qChain(t).some(x => x.drain)));
const qTypePub = t => { const c = qChain(t).reverse().find(x => x.pub != null); return c ? c.pub : false; };   // a type's public setting, or the nearest parent's
const qPubDefault = q => !q ? false : q.pub != null ? q.pub : qTypesOf(q).some(qTypePub);
const qLogsOf = id => qLogs().filter(l => l.quest === id);
const qUsual = q => { const l = qLogsOf(q.id).filter(x => x.state === 'done' && !x.dateOnly && x.minutes).slice(-5); return l.length ? Math.round(l.reduce((s, x) => s + x.minutes, 0) / l.length) : 60; };
const qStateOf = l => l.state || 'done';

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

/* --- a log's fields from its quest: its title, types (names and colors, so visitors see them too), and whether it drains EXP --- */
function qStamp(q, log = {}) {
  const ts = qTypesOf(q), tops = qTops(q).filter(t => t.id !== q.id);
  return {quest: q.id, title: q.title, types: ts.map(t => t.name), tc: Object.fromEntries(ts.map(t => [t.name, qColor(t)])),
    drain: qDrain(q) || undefined, parentTitle: tops.length ? tops.map(t => t.title).join(', ') : undefined};
}
// a log as it shows on the calendar
const qLogMin = l => l.dateOnly || !l.start ? null : qMin(l.start);
const qLogLen = l => { const s = qStateOf(l); if (s === 'running') return Math.max(15, Math.round((Date.now() - new Date(l.start)) / 6e4)); return l.end ? Math.max(1, Math.round((new Date(l.end) - new Date(l.start)) / 6e4)) : l.len || l.minutes || 30; };
// open = due (or running), not finished: shown on every day before it's due, so you can chip away at it
// a sidequest's log always sits under a log of its quest: one on the same day, or one still open while it's open too.
// Logs made on their own (or whose quest's log was deleted) get tied, or untied, here; renderExpro saves what changed.
function qAdoptFix() {
  const L = qLogs().filter(l => !l.draft), open = l => ['due', 'running'].includes(qStateOf(l)), out = [];
  const above = (p, l) => { for (let x = p, n = 0; x && n < 30; x = qGet(x.parentLog), n++) if (x.id === l.id) return true; return false; };
  L.forEach(l => {
    if (l.parentLog && qGet(l.parentLog)) return;
    const q = qGet(l.quest), ps = q ? q.parents || [] : [];
    const c = ps.length ? L.filter(p => p.id !== l.id && ps.includes(p.quest) && !['archived', 'failed'].includes(qStateOf(p)) && (p.day === l.day || (open(p) && open(l))) && !above(p, l))
      .sort((a, b) => Math.abs(qGap(a.day, l.day)) - Math.abs(qGap(b.day, l.day)))[0] : null;
    if (c) out.push({...l, parentLog: c.id, parentTitle: c.title});
    else if (l.parentLog) out.push({...l, parentLog: undefined});
  });
  return out;
}
const qOpen = () => qLogs().filter(l => ['due', 'running'].includes(qStateOf(l)) && !l.draft).sort((a, b) => (a.day || '').localeCompare(b.day || ''));
