/* ===== EXPRO: FROM QUESTS TO LEVELS (once, by itself, the first time you open the site after version 0.0.6).
   Before, every quest was a record of its own, with sidequests that were records too. Now types are the only library:
   - types stay as they are;
   - each log keeps its date, stars, photos, notes and answers; its quest's name becomes its own name, and it takes the
     deepest type its quest had;
   - a sidequest's log moves inside the log it belonged to, as one of its parts;
   - Google links move into the private settings record (they sat on the logs before), so nothing needs syncing again;
   - then the old quest records go. Only types, quests, their logs and EXPRO's settings are read or changed: nothing of INP's. --- */

const qOldQuests = () => all.filter(x => x.kind === 'quest');
const qOldLogs = () => all.filter(x => !x.kind && !x.type && (x.quest || x.parentLog));
const qNeedsConvert = () => loaded && owner && (qOldQuests().length || qOldLogs().length);
let qConverting = false, qConvertErr = '';
function qConvertPlan() {
  const quests = new Map(qOldQuests().map(q => [q.id, q])), old = qOldLogs(), ids = new Set(old.map(l => l.id));
  const typesOf = (q, seen = new Set()) => { if (!q || seen.has(q.id)) return []; seen.add(q.id); const t = (q.types || []).filter(qGet); return t.length ? t : (q.parents || []).flatMap(p => typesOf(quests.get(p), seen)); };
  const byNames = l => (l.types || []).map(n => qTypes().find(t => key(t.name) === key(n))).filter(Boolean).map(t => t.id);   // its quest was deleted: go by the names it carried
  const typeOf = l => { const c = typesOf(quests.get(l.quest)); return (c.length ? c : byNames(l)).sort((a, b) => qChain(qGet(b)).length - qChain(qGet(a)).length)[0]; };
  const up = l => l.parentLog && all.find(x => x.id === l.parentLog && !x.kind), kidsOf = id => old.filter(l => l.parentLog === id);
  const inside = (id, seen = new Set()) => kidsOf(id).filter(k => !seen.has(k.id)).flatMap(k => { seen.add(k.id); return [k, ...inside(k.id, seen)]; });
  const text = l => l.desc || (l.html ? qPlain(l.html) : '') || undefined;
  const g = qCfg(), gmap = {}; Object.entries(g.gmap || {}).forEach(([id, m]) => { const s = (m.sig || '').split('|'); gmap[id] = s.length > 3 ? {...m, sig: [s[0], ...s.slice(-2)].join('|')} : m; });
  const save = [], gone = [];
  const strip = ({quest, parentLog, parentTitle, gsrc, gtitle, gcal, of, ...l}) => ({...l, ...(of && !ids.has(of) ? {} : {of})});
  old.filter(l => !up(l)).forEach(l => {
    const t = typeOf(l), parts = inside(l.id).map(k => { const kt = typeOf(k), under = t && kt && kt !== t && qUnder(t).has(kt);
      return {k: k.id, type: under ? kt : t, name: k.title, done: qStateOf(k) === 'done' || undefined, at: qStateOf(k) === 'done' ? k.start : undefined, f: k.f, note: text(k)}; });
    const pics = inside(l.id).flatMap(k => k.images || []);
    let n = {...strip(l), type: t, name: l.title, parts: [...(l.parts || []), ...parts], ...(pics.length ? {images: [...(l.images || []), ...pics]} : {})};
    n = {...n, ...qStamp(n)};
    save.push(n); gone.push(...inside(l.id).map(k => k.id));
    if (l.gsrc) { const i = l.gsrc.indexOf(':'), m = {cal: l.gsrc.slice(0, i), gid: l.gsrc.slice(i + 1), t: l.gtitle, upd: new Date().toISOString()}; gmap[l.id] = {...m, sig: qGSig(n, m.cal)}; }
    else if (l.gcal) gmap[l.id] = {...(gmap[l.id] || {}), want: l.gcal};
  });
  save.push({...g, gmap, imp: undefined});
  return {save, gone: [...gone, ...quests.keys()]};
}
async function qConvert() {
  if (qConverting || qConvertErr || !qNeedsConvert()) return;
  qConverting = true;
  try {
    const {save, gone} = qConvertPlan();
    const a = await sb.from('items').upsert(save.map(row)); if (a.error) throw new Error(a.error.message);   // all saved at once, or nothing is
    for (let i = 0; i < gone.length; i += 100) { const d = await sb.from('items').delete().in('id', gone.slice(i, i + 100)); if (d.error) throw new Error(d.error.message); }
    flash('EXP moved to levels of types');
  } catch (e) { qConvertErr = e.message; flash('Moving EXP to the new types failed: ' + e.message); }
  finally { qConverting = false; }
  await load();
}
