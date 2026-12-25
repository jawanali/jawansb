/* ===== EXPRO: GOOGLE CALENDAR. You connect once (the "Connect Google Calendar" link under the calendar).
   - GOOGLE'S EVENTS SHOW HERE, in their calendar's color, on the calendars you pick. Click one to give it a home: its types,
     stars, notes. All of that stays here. Only what's still to come shows (from today on): the past isn't waiting for anything.
   - A NEW QUEST WITH A TIME becomes an event on the calendar you pick (or its type's, or none), with just its last type's name and its time.
   - AFTER THAT ONLY THE DATE AND TIMES EVER MOVE BETWEEN THE TWO, both ways, for the events you gave a home and the ones made
     here alike. Nothing here renames or deletes a Google event (the server can't: see src/worker.js).
   - DELETING GOES ONE WAY: Google is the master list. Delete something here and its event stays in Google, just not shown here
     any more (Settings brings those back). Delete an event in Google and its quest goes here too: with an Undo, and a copy
     kept in the private "qold" record.
   - The buttons over the calendar show and hide each Google calendar. Quests you already gave a type stay either way.
   Syncs when you open EXPRO, every 5 minutes while it's open, and a few seconds after you change something.
   Covers 30 days back to 120 days ahead. Kept in the private settings record: qcfg.gcal = {blob (Google's pass, locked
   by the server), name, last, cals: [{id, name, color, write, on}], target}, and qcfg.gmap = {quest id: {gid, cal, upd, t (its
   name in Google), sig (the times both sides last agreed on), span (days, all-day ones), want (a calendar picked by hand), gone (deleted
   in Google), back (deleted here, then brought back)}}. An entry whose quest is no longer here = deleted here, so its event is kept out of sight. --- */

let qGAgain = false, qGBusy = false, qGTimer = 0, qGErr = '', qGEvents = [], qGPick = null;
const qGOn = () => !!(qCfg().gcal && qCfg().gcal.blob);
const qGCals = () => { const l = (qCfg().gcal || {}).cals; return l ? l.filter(c => c.on).map(c => c.id) : ['primary']; };
const qGTarget = () => { const g = qCfg().gcal || {}, l = g.cals || []; return l.some(c => c.id === g.target && c.write) ? g.target : 'primary'; };
const qGName = id => id === 'none' ? "don't send" : (((qCfg().gcal || {}).cals || []).find(c => c.id === id) || {name: 'your main calendar'}).name;
const qGColor = id => (((qCfg().gcal || {}).cals || []).find(c => c.id === id) || {}).color || '#7a7a7a';
const qTZ = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
async function qGApi(path, body, again) {
  const s = again ? (await sb.auth.refreshSession()).data.session : (await sb.auth.getSession()).data.session;
  const r = await fetch('/api/gcal/' + path, {method: 'POST', headers: {'content-type': 'application/json', authorization: 'Bearer ' + (s ? s.access_token : '')}, body: JSON.stringify(body)});
  const o = await r.json().catch(() => ({error: "The server didn't answer"}));
  if (r.status === 401 && o.error !== 'reconnect' && !again) return qGApi(path, body, true);   // the site login had gone stale: renew it once
  if (!r.ok) { const e = new Error(o.error === 'reconnect' ? 'Google needs you to connect again' : o.error || 'Failed'); e.code = o.error; throw e; }
  return o;
}

/* --- which calendar a new quest goes to: picked on the quest itself, else its type's (or the nearest level above's), else your usual one --- */
const qGDestType = t => { const c = t && qNear(t, x => x.gcal); return c ? c.gcal : qGTarget(); };
const qGDest = l => ((qCfg().gmap || {})[l.id] || {}).want || qGDestType(qGet(l.type));
function qGPickLogHtml() {
  if (!qGOn()) return '';
  const cals = ((qCfg().gcal || {}).cals || []).filter(c => c.write), d = qGDestType(qFT());
  return `<label class="qgcalpick">Google Calendar<select data-eg>
    <option value="">${d === 'none' ? "Usual: don't send" : 'Usual: ' + esc(qGName(d))}</option>
    ${cals.map(c => `<option value="${esc(c.id)}"${qF.want === c.id ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}
    <option value="none"${qF.want === 'none' ? ' selected' : ''}>Don't send this one</option></select></label>`;
}
/* --- the date and times, the only thing the two sides share --- */
const qGSigOf = (cal, dateOnly, day, s, e) => dateOnly ? cal + '|d|' + day : [cal, new Date(s).toISOString(), new Date(e).toISOString()].join('|');
const qGEnd = l => l.end || new Date(+new Date(l.start) + Math.max(30, l.len || 0) * 6e4).toISOString();
const qGSig = (l, cal) => qGSigOf(cal, l.dateOnly, l.day, l.start, qGEnd(l));
const qGTimes = (l, span) => l.dateOnly ? {start: {date: l.day, dateTime: null, timeZone: null}, end: {date: qShift(l.day, span || 1), dateTime: null, timeZone: null}}
  : {start: {dateTime: l.start, timeZone: qTZ(), date: null}, end: {dateTime: qGEnd(l), timeZone: qTZ(), date: null}};
const qGLive = (l, from, to) => !!l && !l.draft && !!l.start && ['due', 'running', 'done'].includes(qStateOf(l)) && l.day >= from && l.day <= to;
const qGCanWrite = cal => { const c = ((qCfg().gcal || {}).cals || []).find(x => x.id === cal); return !c || !!c.write; };
function qGOps(gm, from, to) {   // what changed here since the last sync
  const ops = [];
  qLogs().forEach(l => {
    if (!qGLive(l, from, to)) return; const m = gm[l.id];
    if (m && m.gid) { if (!m.gone && m.sig !== qGSig(l, m.cal) && m.no !== qGSig(l, m.cal) && qGCanWrite(m.cal)) ops.push({op: 'times', gid: m.gid, cal: m.cal, ref: l.id, ev: qGTimes(l, m.span)}); return; }
    if (l.dateOnly || !qGet(l.type) || (m && m.no)) return;   // (only quests with a type and a time make an event)
    const cal = qGDest(l); if (cal === 'none') return;
    const t = qGTimes(l); ops.push({op: 'insert', cal, ref: l.id, ev: {summary: l.title, start: {dateTime: t.start.dateTime, timeZone: qTZ()}, end: {dateTime: t.end.dateTime, timeZone: qTZ()}, transparency: 'opaque'}});
  });
  return ops;
}
const qGRange = () => [qShift(qToday(), -30), qShift(qToday(), 120)];
const qGDirty = () => qGOn() && qGOps(qCfg().gmap || {}, ...qGRange()).length > 0;   // anything waiting to go to Google?
const qGSoon = () => { clearTimeout(qGTimer); qGTimer = setTimeout(() => qGSync(), 4000); };
function qAfterLoad() { if (qNeedsConvert()) return qConvert(); if (qNeedsFresh()) return qFresh(); if (qNeedsClear()) return qClear(); if (qRolls().length && !qRolling && !offline) return qRoll(); if (qGOn() && !qGBusy && qGDirty()) qGSoon(); }

// an event's id without the part that says which repeat it is (changing a whole series' time gives every repeat a new id)
const qGBase = id => String(id).replace(/(_R?\d{8}(T\d{6}Z?)?)+$/, '');
const qGDayOf = g => g.allDay ? g.start.date : qDay(new Date(g.start.dateTime));
// the quests whose events the server should look for: the ones it doesn't find were deleted in Google
const qGChecks = (gm, from, to) => Object.entries(gm).filter(([id, m]) => { const l = qGet(id); return l && m.gid && !m.gone && !l.draft && l.day >= from && l.day <= to && ($('modal').hidden || !draft || draft.editId !== id); }).map(([id, m]) => ({ref: id, gid: m.gid, cal: m.cal}));

async function qGSync(loud) {
  if (!qGOn() || !owner || qOldThings()) return;
  if (qGBusy) { qGAgain = true; return; }
  qGBusy = true; qGErr = ''; let more = false;
  try {
    if (!qCfg().gcal.cals || loud) await qGLoadCals(!qCfg().gcal.cals);
    const [from, to] = qGRange(), gm0 = qCfg().gmap || {}, ch = {}, at = id => ch[id] || (qCfg().gmap || {})[id], ops = qGOps(gm0, from, to);
    const sent = new Map(ops.map(o => { const l = qGet(o.ref); return [o.ref, qGSig(l, o.cal)]; }));
    // 1. send them, and get the picked calendars' events back
    const r = await qGApi('times', {blob: qCfg().gcal.blob, ops, cals: [...new Set([...qGCals(), ...Object.values(gm0).map(m => m.cal).filter(Boolean)])], timeMin: new Date(from + 'T00:00').toISOString(), timeMax: new Date(to + 'T00:00').toISOString(),
      check: qGChecks(gm0, from, to), all: ((qCfg().gcal || {}).cals || []).map(c => c.id)});
    more = !!r.more;
    for (const x of r.results) {
      const m = at(x.ref) || {}, sig = sent.get(x.ref);
      if (x.gone || x.error) ch[x.ref] = {...m, no: sig};   // Google said no, or it was deleted there (see below): don't keep sending these times
      else { const l = qGet(x.ref); ch[x.ref] = {...m, gid: x.gid, cal: x.cal, sig, upd: x.updated, t: m.t || (l && l.title), no: undefined}; }
    }
    // 2. deleted in Google: the quest goes too. (Not when the event only went to another calendar, or got a new id because its series changed.)
    (r.moved || []).forEach(x => { const m = at(x.ref); if (m) ch[x.ref] = {...m, cal: x.cal, sig: m.sig && x.cal + m.sig.slice(m.cal.length), upd: ''}; });
    const used = new Set([...Object.keys(gm0), ...Object.keys(ch)].map(id => at(id)).filter(m => m && m.gid).map(m => m.cal + ':' + m.gid)), kill = [];
    (r.lost || []).forEach(id => {
      const l = qGet(id), m = at(id); if (!l || !m) return;
      const heir = r.events.filter(g => g.cal === m.cal && qGBase(g.id) === qGBase(m.gid) && qGDayOf(g) === l.day && !used.has(g.cal + ':' + g.id))[0];
      if (heir) { used.add(heir.cal + ':' + heir.id); ch[id] = {...m, gid: heir.id, upd: ''}; } else kill.push(l);
    });
    if (kill.length) {
      const was = qGet('qold') || {id: 'qold', kind: 'qold', is_public: false, types: [], logs: []}, ids = kill.map(l => l.id);
      const a = await sb.from('items').upsert([row({...was, google: [...(was.google || []), ...kill].slice(-200)})]); if (a.error) throw new Error(a.error.message);
      const d = await sb.from('items').delete().in('id', ids); if (d.error) throw new Error(d.error.message);
      ids.forEach(id => { ch[id] = {...at(id), gone: true}; });
    }
    // 3. events you moved in Google: their quests move here too
    const moved = [], byG = new Map(Object.keys({...gm0, ...ch}).map(id => [id, at(id)]).filter(([id, m]) => m && m.gid && !m.gone && qGet(id)).map(([id, m]) => [m.cal + ':' + m.gid, id]));
    r.events.forEach(g => {
      const id = byG.get(g.cal + ':' + g.id), l = id && qGet(id), m = id && at(id); if (!l || !(g.updated > (m.upd || ''))) return;
      const day = g.allDay ? g.start.date : qDay(new Date(g.start.dateTime)), span = g.allDay ? Math.max(1, qGap(day, g.end.date || qShift(day, 1))) : undefined;
      const sig = qGSigOf(m.cal, g.allDay, day, g.allDay ? null : g.start.dateTime, g.allDay ? null : g.end.dateTime), next = {...m, upd: g.updated, t: g.title, span};
      if (sig === m.sig || !qGLive(l, '0000', '9999') || qGSig(l, m.cal) !== m.sig) { ch[id] = next; return; }   // its times didn't change there, or they changed here too (here wins)
      const len = g.allDay ? 0 : Math.max(1, Math.round((new Date(g.end.dateTime) - new Date(g.start.dateTime)) / 6e4)), was = qStateOf(l);
      const n = {...l, day, start: g.allDay ? qAt(day, 720) : new Date(g.start.dateTime).toISOString(), end: g.allDay || was === 'running' ? null : new Date(g.end.dateTime).toISOString(), dateOnly: g.allDay || undefined,
        ...(g.allDay ? {} : was === 'done' ? {minutes: len} : {len})};
      moved.push(n); ch[id] = {...next, sig: qGSig(n, m.cal)};
    });
    // 4. everything on the calendars you picked that has no quest: shown, waiting for a home
    const show = new Set(qGCals()), old = (qCfg().gcal || {}).showOld;
    qGEvents = r.events.filter(g => show.has(g.cal) && (old || !qGOldCopy(g))).map(g => {
      const allDay = !!g.start.date, s = allDay ? new Date(g.start.date + 'T12:00') : new Date(g.start.dateTime), e = allDay ? null : new Date(g.end.dateTime);
      return {id: 'g:' + g.cal + ':' + g.id, gid: g.id, g: true, title: g.title, cal: g.cal, upd: g.updated, day: allDay ? g.start.date : qDay(s), start: s.toISOString(), end: e && e.toISOString(), dateOnly: allDay, span: allDay ? Math.max(1, qGap(g.start.date, g.end.date || qShift(g.start.date, 1))) : 1};
    });
    const cfg = qCfg();
    await qPut([...moved, {...cfg, gmap: {...(cfg.gmap || {}), ...ch}, gcal: {...cfg.gcal, name: r.calendar || cfg.gcal.name, last: new Date().toISOString()}}]);
    if (kill.length) flash(kill.length === 1 ? `${kill[0].title} was deleted in Google Calendar, so it's gone here too` : `${kill.length} quests were deleted in Google Calendar, so they're gone here too`, kill);
    else if (loud) flash(`Synced with Google Calendar: ${ops.length} change${ops.length === 1 ? '' : 's'} sent`);
  } catch (e) { qGErr = e.message; if (loud || e.code === 'reconnect') flash('Google Calendar: ' + qGErr); }
  finally { qGBusy = false; if (page === 'expro') renderExpro(); if (qGAgain) { qGAgain = false; qGSync(); } else if (more) qGSoon(); }
}
// a copy of something logged in the old EXPRO (sleep, bathroom...): its label isn't a planned event's (those started "ev-")
const qGOldCopy = g => !!g.old && !String(g.old).startsWith('ev-');
// Google's events on a day that have no quest yet (an all-day one that runs several days shows on each)
// (or whose quest you deleted: it's still in Google, but you don't want it here)
const qGTaken = () => new Set(Object.entries(qCfg().gmap || {}).filter(([id, m]) => m.gid && (qGet(id) || !(m.gone || m.back))).map(([, m]) => m.cal + ':' + m.gid));
const qGAside = () => { const on = new Set(qGEvents.filter(e => (e.dateOnly ? qShift(e.day, e.span - 1) : e.day) >= qToday()).map(e => e.cal + ':' + e.gid)); return Object.entries(qCfg().gmap || {}).filter(([id, m]) => m.gid && !m.gone && !m.back && !qGet(id) && on.has(m.cal + ':' + m.gid)).map(([id]) => id); };
const qGOnDay = k => { const t = qGTaken(); return k < qToday() ? [] : qGEvents.filter(e => !t.has(e.cal + ':' + e.gid) && (e.dateOnly ? k >= e.day && k < qShift(e.day, e.span) : e.day === k)); };

// everything still to come that has no type, soonest first. The ones on the same calendar whose names match once numbers, dates and
// punctuation are left out ("Intensive 11/1/26 - Session 22", "... Session 23") are together, so they can get their type in one go
function qGToSort() {
  const t = qGTaken(), k = qToday(), by = new Map();
  qGEvents.filter(e => !t.has(e.cal + ':' + e.gid) && (e.dateOnly ? qShift(e.day, e.span) > k : e.day >= k)).sort((a, b) => a.day.localeCompare(b.day) || qOrder(a, b)).forEach(e => { const n = e.cal + '|' + (qGNorm(e.title) || e.title); by.set(n, [...(by.get(n) || []), e]); });
  return [...by.values()];
}
let qSortAll = false;
function qSortHtml() {
  const l = qGToSort(); if (!l.length) return '';
  return `<section>${qFoldH('sort', 'TO SORT', l.length)}${qUpShut('sort') ? '' : `<div class="qits">${(qSortAll ? l : l.slice(0, 6)).map(([e, ...more]) => `<div class="qit gev" style="--c:${qGColor(e.cal)}"><div class="qith"><button class="qitn" data-act="qcopen" data-v="${esc(e.id)}"><span class="qitt"><b>${esc(e.title)}</b></span><small>${qFmt(e.day, {weekday: 'short', month: 'short', day: 'numeric'})}${e.dateOnly ? '' : ', ' + qClock(qLogMin(e))}</small></button><span class="qitb">${more.length ? `<button class="go2" data-act="qlsortall" data-v="${esc(e.id)}">TYPE ALL ${more.length + 1}</button>` : ''}</span></div></div>`).join('')}</div>
    ${l.length > 6 ? `<button class="link" data-act="qlsort">${qSortAll ? 'Show fewer' : `Show all ${l.length}`}</button>` : ''}`}</section>`;
}

/* --- connecting, and picking calendars --- */
async function qGConnect() {
  try { const r = await qGApi('start', {origin: location.origin}); location.href = r.url; }
  catch (e) { qGErr = e.message; flash('Google Calendar: ' + e.message); renderExpro(); }
}
let qGSeen = false;
function qGCatch() {   // back from Google with the locked pass
  const h = location.hash; if (!h.startsWith('#gcal')) return;
  history.replaceState(null, '', location.pathname);
  if (h.startsWith('#gcalerr=')) { qGErr = decodeURIComponent(h.slice(9)); return flash('Google Calendar: ' + qGErr); }
  qCfgSave({gcal: {...(qCfg().gcal || {}), blob: h.slice(6), cals: undefined}}, 'Google Calendar connected').then(() => qGSync(true));
}
async function qGLoadCals(first) {
  const g = qCfg().gcal, r = await qGApi('calendars', {blob: g.blob}), old = g.cals || [];
  const cals = r.calendars.map(x => ({...x, on: old.length ? !!(old.find(o => o.id === x.id) || {}).on : first ? x.shown : x.primary}));
  if (first && !cals.some(x => x.on)) { const p = cals.find(x => x.primary); if (p) p.on = true; }
  await qPut([{...qCfg(), gcal: {...qCfg().gcal, cals}}]);
  return cals;
}
// over the calendar: one button per Google calendar, to show or hide it
const qGTogHtml = () => { const l = qGOn() && (qCfg().gcal || {}).cals; return l && l.length ? `<div class="qgtog">${l.map(c => `<button class="${c.on ? 'on' : ''}" data-act="qgotog" data-v="${esc(c.id)}" aria-pressed="${!!c.on}" title="${c.on ? 'Hide' : 'Show'} ${esc(c.name)}" style="--c:${esc(c.color || '#888888')}"><i></i>${esc(c.name)}</button>`).join('')}</div>` : ''; };
function qGLineHtml() {
  if (!qGOn()) return `<p class="qgline"><button class="link" data-act="qgoconnect">Connect Google Calendar</button>${qGErr ? ` <span class="bad">${esc(qGErr)}</span>` : ''}</p>`;
  const g = qCfg().gcal, ago = g.last ? Math.round((Date.now() - new Date(g.last)) / 6e4) : null;
  return `<p class="qgline">Google Calendar${g.name ? ' (' + esc(g.name) + ')' : ''}: ${qGBusy ? 'syncing' : qGErr ? `<span class="bad">${esc(qGErr)}</span>` : ago == null ? 'not synced yet' : ago < 1 ? 'synced just now' : `synced ${ago}m ago`}
    <button class="link" data-act="qgosync">Sync now</button><button class="link" data-act="qgocals">Settings</button>${qGErr && /connect/i.test(qGErr) ? '<button class="link" data-act="qgoconnect">Connect again</button>' : ''}<button class="link" data-act="qgooff">Disconnect</button></p>`;
}
function qGPickHtml() {
  const p = qGPick, w = p.cals.filter(c => c.write), n = qGAside().length;
  return `<div class="qov"><div class="qcard"><h2>Google Calendar</h2>
    ${w.length ? `<label>New quests with a time go to</label><select id="qgTarget">${w.map(c => `<option value="${esc(c.id)}"${c.id === p.target ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
      <p class="mute qsmall">A type can use another calendar, or none: its settings.</p>` : ''}
    <label class="chk"><input type="checkbox" id="qgOld"${p.old ? ' checked' : ''}> Show copies of things logged in the old EXPRO (sleep, bathroom, outfits...)</label>
    ${n ? `<button class="link" data-act="qgoback">Bring back the ${n === 1 ? 'event' : n + ' events'} you deleted here</button>` : ''}
    <div class="xlbtns"><button class="go" data-act="qgocalsave">SAVE</button><button class="go2" data-act="qgocalx">CANCEL</button></div></div></div>`;
}
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-act^="qgo"]'); if (!b || page !== 'expro') return;
  const a = b.dataset.act;
  if (a === 'qgoconnect') qGConnect();
  else if (a === 'qgosync') qGSync(true);
  else if (a === 'qgocals') qGLoadCals(false).then(cals => { qGPick = {cals: cals.map(c => ({...c})), target: qGTarget(), old: !!qCfg().gcal.showOld}; renderExpro(); }).catch(e => flash('Google Calendar: ' + e.message));
  else if (a === 'qgotog') {
    const c = qCfg().gcal.cals.find(x => x.id === b.dataset.v); if (!c) return;
    c.on = !c.on; if (!c.on) qGEvents = qGEvents.filter(e => e.cal !== c.id);
    renderExpro(); qCfgSave({}).then(() => { if (c.on) qGSync(); });
  }
  else if (a === 'qgoback') {
    const gm = {...qCfg().gmap}; qGAside().forEach(id => { gm[id] = {...gm[id], back: true}; });
    qGPick = null; qCfgSave({gmap: gm}, 'Back, waiting for a type');
  }
  else if (a === 'qgocalx') { qGPick = null; renderExpro(); }
  else if (a === 'qgocalsave') {
    const target = $('qgTarget') ? $('qgTarget').value : 'primary', showOld = $('qgOld').checked || undefined; qGPick = null;
    qCfgSave({gcal: {...qCfg().gcal, target, showOld}}, 'Saved').then(() => qGSync());
  }
  else if (a === 'qgooff') {
    if (!confirm('Disconnect Google Calendar? Nothing changes in Google.')) return;
    qGEvents = []; qCfgSave({gcal: undefined, gmap: undefined}, 'Google Calendar disconnected');
  }
});
let qGTick = 0;
function qGOnRender() {   // called whenever EXPRO draws
  if (!qGSeen) { qGSeen = true; qGCatch(); }
  const g = qCfg().gcal;
  if (qGOn() && !qGBusy && !qGErr && (!g.last || Date.now() - new Date(g.last) > 5 * 6e4 || (!qGEvents.length && !qGTried))) { qGTried = true; setTimeout(() => qGSync()); }
  if (!qGTick) qGTick = setInterval(() => { if (page === 'expro' && qGOn() && document.visibilityState === 'visible') qGSync(); }, 5 * 6e4);
}
let qGTried = false;
// back on this tab (say, after deleting something in Google Calendar): look again
document.addEventListener('visibilitychange', () => { const g = qCfg().gcal; if (document.visibilityState === 'visible' && page === 'expro' && !qSetup && qGOn() && !qGErr && g.last && Date.now() - new Date(g.last) > 15e3) qGSync(); });

// an event with no type, deleted here: it stays in Google
function qGHide(g) {
  return qCfgSave({gmap: {...(qCfg().gmap || {}), [`x:${g.cal}:${g.gid}`]: {cal: g.cal, gid: g.gid, t: g.t}}}, `Deleted ${g.t} here. It's still on Google Calendar`);
}

/* --- giving a Google event a home: the quest form, with its date and times. Its name in Google is remembered, so the next event
       named the same way (numbers aside, "Session 23/30", "Session 24/30") starts with the same types. --- */
const qGNorm = t => key(t || '').replace(/[0-9#/:.,()-]+/g, ' ').replace(/\s+/g, ' ').trim();
const qGAlike = g => (qGToSort().find(l => l.some(e => e.id === g.id)) || []).filter(e => e.id !== g.id);
function qGLogIt(g, all) {
  if (!g) return;
  const gm = qCfg().gmap || {}, prev = qLogs().filter(l => l.type && gm[l.id] && gm[l.id].t && qGNorm(gm[l.id].t) === qGNorm(g.title)).sort((a, b) => (b.logged || '').localeCompare(a.logged || ''))[0];
  openModal('e', null, {type: prev ? prev.type : undefined, day: g.day, s: g.dateOnly ? '' : qHM(g.start), e: g.dateOnly || !g.end ? '' : qHM(g.end), like: qGAlike(g), all,
    g: {cal: g.cal, gid: g.gid, upd: g.upd, t: g.title, span: g.dateOnly ? g.span : undefined, sig: qGSigOf(g.cal, g.dateOnly, g.day, g.start, g.end)}});
}
// in the form: just this event, or everything like it too. Each one is listed, to check or to leave out
function qLikeHtml() {
  const l = qF.like; if (!qF.g || !l.length) return '';
  const n = l.length + 1, on = l.filter(e => !qF.skip.has(e.id)).length;
  return `<div class="qlike"><div class="qmodes"><button type="button" class="tag${qF.all ? '' : ' on'}" data-act="qgall" data-v="">Just this one</button><button type="button" class="tag${qF.all ? ' on' : ''}" data-act="qgall" data-v="1">All ${n} like it</button></div>
    ${qF.all ? `<p class="mute qsmall">Same calendar, same name apart from the numbers. They all get this type; notes and ratings stay each one's own.</p><div class="qlikel"><label class="chk"><input type="checkbox" checked disabled><b>${esc(qF.g.t)}</b><small>this one</small></label>${l.map(e => `<label class="chk"><input type="checkbox" data-qlike="${esc(e.id)}"${qF.skip.has(e.id) ? '' : ' checked'}><b>${esc(e.title)}</b><small>${qFmt(e.day, {weekday: 'short', month: 'short', day: 'numeric'})}${e.dateOnly ? '' : ', ' + qClock(qLogMin(e))}</small></label>`).join('')}</div>
    <p class="qsmall"><button type="button" class="link" data-act="qgallx" data-v="${on ? '' : 1}">${on ? 'Uncheck all' : 'Check all'}</button></p>` : ''}</div>`;
}
const qLikePicked = () => qF && qF.g && qF.all ? qF.like.filter(e => !qF.skip.has(e.id)) : [];
// the quests for the others like it, planned at their own times, and their links to Google (nothing is sent there)
function qLikeSave(picked, o, gm) {
  const t = qGTaken();
  return picked.filter(e => !t.has(e.cal + ':' + e.gid)).map(e => {
    const l = {id: qId('lg'), is_public: !!o.is_public, logged: new Date().toISOString(), ...qStamp({type: o.type}), day: e.day, start: e.start, end: e.end || null, dateOnly: e.dateOnly || undefined, len: e.dateOnly || !e.end ? undefined : Math.max(1, Math.round((new Date(e.end) - new Date(e.start)) / 6e4)), state: 'due'};
    gm[l.id] = {cal: e.cal, gid: e.gid, upd: e.upd, t: e.title, span: e.dateOnly ? e.span : undefined, sig: qGSigOf(e.cal, e.dateOnly, e.day, e.start, e.end)};
    return l; });
}
