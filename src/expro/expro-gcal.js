/* ===== EXPRO <-> Google Calendar (loads last). Both ways, on the Google calendars you pick ("Calendars" by the Schedule):
   - events you make in EXPRO go to the calendar you chose for new events; changing or deleting one changes it on its own
     calendar (every-week ones become weekly repeats there);
   - events on every calendar you picked show up in EXPRO (in that calendar's color), and changes or deletions come back.
   Syncs when you open EXPRO, every 5 minutes while it's open, and a few seconds after you change an event.
   It covers 30 days back to 120 days ahead. When both sides changed the same event, EXPRO's change wins.
   Connecting goes through the site's server (src/worker.js, GOOGLE CALENDAR), which keeps your Google pass locked:
   EXPRO only holds the locked copy, in settings.gcal = {blob, name, last, cals: [{id, name, color, write, on}], target (calendar for new events)}.
   On an event: gcal (its calendar, 'primary' = your main one), gid (its Google id on that calendar), gupd (when Google last changed it), dirty (changed in EXPRO, not sent yet),
   gskip (weeks already removed in Google), src 'g' (it came from Google), allDay, span (days, all-day only).
   Deletions waiting to be sent: settings.gcalDel = [{gid, cal}]. --- */

let xpGBusy = false, xpGTimer = 0, xpGErr = '', xpGNeedCals = false;
const xpGOn = () => !!(xpCfg().gcal && xpCfg().gcal.blob);
const xpGCals = () => { const l = (xpCfg().gcal || {}).cals; return l ? l.filter(c => c.on).map(c => c.id) : ['primary']; };   // the calendars EXPRO reads
const xpGTarget = () => { const g = xpCfg().gcal || {}, l = g.cals || []; return l.some(c => c.id === g.target && c.write) ? g.target : 'primary'; };
const xpGCal = e => e.gcal || 'primary';
const xpGKey = (cal, gid) => cal + '|' + gid;
const xpGColor = cal => ((xpCfg().gcal || {}).cals || []).find(c => c.id === cal)?.color;
const xpTZ = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
async function xpGApi(path, body, again) {
  const s = again ? (await sb.auth.refreshSession()).data.session : (await sb.auth.getSession()).data.session;
  const r = await fetch('/api/gcal/' + path, {method: 'POST', headers: {'content-type': 'application/json', authorization: 'Bearer ' + (s ? s.access_token : '')}, body: JSON.stringify(body)});
  const o = await r.json().catch(() => ({error: 'The server didn’t answer'}));
  if (r.status === 401 && o.error !== 'reconnect' && !again) return xpGApi(path, body, true);   // your site login had gone stale (a tab left open, a computer asleep): renew it and try once more
  if (r.status === 401 && o.error !== 'reconnect') { const e = new Error('Your site login ran out: log out and back in'); e.code = 'login'; throw e; }
  if (!r.ok) { const e = new Error(o.error || 'Failed'); e.code = o.error; throw e; }
  return o;
}
// EXPRO event -> Google event. Only its name, its time, busy or free, and (if you wrote one) its Google description go to Google.
// Your notes, tags, stars, goals and logs never do. (expro: e.id is a hidden label only EXPRO reads, to match the two copies up.)
function xpToG(e) {
  const at = m => new Date(new Date(e.day + 'T00:00').getTime() + m * 6e4).toISOString();
  return {summary: e.title, ...(e.src === 'g' && e.gdesc === undefined ? {} : {description: e.gdesc || ''}),   // a Google event's own description is left alone unless you set one
    start: e.allDay ? {date: e.day} : {dateTime: at(e.start), timeZone: xpTZ()},
    end: e.allDay ? {date: xpShift(e.day, e.span || 1)} : {dateTime: at(e.start + e.len), timeZone: xpTZ()},
    ...(e.src === 'g' ? {} : {recurrence: e.rep === 'w' ? ['RRULE:FREQ=WEEKLY'] : [], extendedProperties: {private: {expro: e.id}}}),   // events that came from Google keep their own repeat settings
    transparency: e.tent ? 'transparent' : 'opaque'};   // not set in stone: "free" in Google
}
// Google event -> EXPRO's fields
function xpFromG(g) {
  if (g.start.date) return {title: g.title, gdesc: g.notes || undefined, allDay: true, day: g.start.date, start: 0, len: 1440, span: Math.max(1, xpGap(g.start.date, g.end.date || xpShift(g.start.date, 1)))};
  const s = new Date(g.start.dateTime), e = new Date(g.end.dateTime);
  return {title: g.title, gdesc: g.notes || undefined, allDay: undefined, span: undefined, day: xpKey(s), start: s.getHours() * 60 + s.getMinutes(), len: Math.max(5, Math.round((e - s) / 6e4))};
}
async function xpGSync(quiet = true) {
  if (!xpGOn() || xpGBusy || !owner) return;
  xpGBusy = true; xpGErr = '';
  const t = xpToday(), from = xpShift(t, -30), to = xpShift(t, 120), c0 = xpCfg();
  try {
    if (c0.gcal.cals && (!c0.gcal.calsAt || Date.now() - new Date(c0.gcal.calsAt) > 6 * 36e5)) await xpGLoadCals(false).catch(() => {});   // calendars you've made since show up
    if (!c0.gcal.cals) await xpGLoadCals(true).then(() => { xpGNeedCals = false; }, () => { xpGNeedCals = true; });   // first time: learn which calendars you have (a connection made before this needs connecting again)
    const cals = xpGCals(), target = xpGTarget();
    // 0. once: events whose private notes went to Google before this was fixed get sent again, without them
    if (!c0.gcalScrub) { const l = xpEvents().filter(e => e.gid && e.src !== 'g' && e.notes); xpGRaw(true); await xpSave([...l.map(e => ({...e, dirty: true})), {...xpCfg(), gcalScrub: true}]); xpGRaw(false); }
    // 1. what changed here
    const ops = [], dels = (c0.gcalDel || []).map(d => typeof d === 'string' ? {gid: d, cal: 'primary'} : d);
    dels.forEach(d => ops.push({op: 'delete', gid: d.gid, cal: d.cal, ref: 'del:' + xpGKey(d.cal, d.gid)}));
    // logged things go to Google too (for the phone widget): name and time only, once each, and again whenever they change
    const logTo = xpGLogTarget(), logIds = new Set(), noneIds = [];
    const gm = {...(c0.gmap || {})}, gmPatch = {}, G = a => a.kind === 'act' ? a : {...a, ...(gm[a.id] || {})};
    const L = xpActs().map(a => a.sess != null ? {...a, id: a.id + '~' + a.sess} : a);   // an EXP post done in sessions: one Google event per session ("id~0", "id~1", ...)
    const split = id => all.some(x => x.id === id && x.sessions && x.sessions.length > 1);
    Object.keys(gm).filter(id => !L.some(a => a.id === id) && (!all.some(x => x.id === id) || split(id))).forEach(id => { ops.push({op: 'delete', gid: gm[id].gid, cal: gm[id].gcal || 'primary', ref: 'gone:' + id}); gmPatch[id] = null; });   // an EXP post you deleted: its Google copy goes too
    L.map(G).forEach(a => {
      const want = xpActCal(a), ok = want !== 'none' && xpGLogOk(a, from, to), was = a.gcal || logTo;
      if (ok && a.gid && was !== want) { ops.push({op: 'delete', gid: a.gid, cal: was, ref: 'unlog:' + a.id}, {op: 'insert', cal: want, ref: a.id, ev: xpActToG(a)}); logIds.add(a.id); }   // its calendar changed: moved
      else if (ok && (!a.gid || a.gsig !== xpGSig(a))) { ops.push(a.gid ? {op: 'patch', gid: a.gid, cal: was, ref: a.id, ev: xpActToG(a)} : {op: 'insert', cal: want, ref: a.id, ev: xpActToG(a)}); logIds.add(a.id); }
      else if (!ok && a.gid) { ops.push({op: 'delete', gid: a.gid, cal: was, ref: 'unlog:' + a.id}); logIds.add(a.id); }
    });
    xpEvents().filter(e => e.dirty).forEach(e => {
      const want = e.src === 'g' ? xpGCal(e) : e.gto || (e.gid ? xpGCal(e) : target);
      if (want === 'none') { if (e.gid) ops.push({op: 'delete', gid: e.gid, cal: xpGCal(e), ref: 'unev:' + e.id}); else noneIds.push(e.id); return; }   // kept off Google
      if (e.gid && want !== xpGCal(e)) { ops.push({op: 'delete', gid: e.gid, cal: xpGCal(e), ref: 'unev:' + e.id}, {op: 'insert', cal: want, ref: e.id, ev: xpToG(e)}); return; }   // moved to another calendar
      ops.push(e.gid ? {op: 'patch', gid: e.gid, cal: xpGCal(e), ref: e.id, ev: xpToG(e)} : {op: 'insert', cal: want, ref: e.id, ev: xpToG(e)});
      if (e.gid && e.rep === 'w') (e.skip || []).filter(k => !(e.gskip || []).includes(k)).forEach(k => ops.push({op: 'deleteOne', gid: e.gid, cal: xpGCal(e), ref: e.id, day: k, from: new Date(k + 'T00:00').toISOString(), to: new Date(xpShift(k, 1) + 'T00:00').toISOString()}));
    });
    // 2. send it, and get the picked calendars' events back
    const r = await xpGApi('sync', {blob: c0.gcal.blob, ops, cals, timeMin: new Date(from + 'T00:00').toISOString(), timeMax: new Date(to + 'T00:00').toISOString()});
    const read = new Set(r.read || cals);
    const saves = new Map(), gone = [], put1 = o => saves.set(o.id, o), cur = id => saves.get(id) || all.find(x => x.id === id) || L.find(a => a.id === id);
    const failed = new Set(r.results.filter(x => x.error).map(x => x.ref));
    for (const x of r.results) {
      if (x.ref.startsWith('unev:')) { const e = cur(x.ref.slice(5)); if (e) put1({...e, gid: undefined, gupd: undefined, dirty: e.gto === 'none' ? undefined : e.dirty}); continue; }
      if (x.ref.startsWith('gone:')) continue;
      if (x.ref.startsWith('unlog:')) { const a = cur(x.ref.slice(6)); if (a && a.kind !== 'act') { gmPatch[a.id] = null; continue; } if (a) put1({...a, gid: undefined, gcal: undefined, gsig: undefined}); continue; }
      if (x.ref.startsWith('del:')) continue;
      if (logIds.has(x.ref)) { const a = cur(x.ref); if (a && a.kind !== 'act') { const o = G(a); gmPatch[a.id] = {gid: x.gid || o.gid, gcal: x.cal || o.gcal, gsig: xpGSig(a)}; continue; } if (a) put1({...a, gid: x.gid || a.gid, gcal: x.cal || a.gcal, gsig: xpGSig(a)}); continue; }   // a logged thing's Google copy (a Google complaint isn't retried either)
      const e = cur(x.ref); if (!e) continue;
      if (x.error) { put1({...e, dirty: undefined, gskip: e.rep === 'w' ? [...(e.skip || [])] : e.gskip}); continue; }   // Google complained: don't keep retrying (it usually went through anyway; the next sync picks it up)
      put1({...e, gid: x.gid || e.gid, gcal: x.cal || xpGCal(e), gupd: x.updated || e.gupd, dirty: undefined, gskip: e.rep === 'w' ? [...(e.skip || [])] : undefined});
    }
    noneIds.forEach(id => { const e = cur(id); if (e) put1({...e, dirty: undefined}); });   // kept off Google: nothing to send
    // 3. what changed in Google
    const byGid = new Map(), byId = new Map(); xpEvents().forEach(e => { const n = cur(e.id); if (n.gid) byGid.set(xpGKey(xpGCal(n), n.gid), n); byId.set(n.id, n); });
    const seen = new Set(), repSeen = new Set(), actIds = new Set(L.map(a => a.id));
    for (const g of r.events) {
      if (g.expro && actIds.has(g.expro)) continue;   // the Google copy of something you logged: it's already here as itself
      const rk = g.rid && xpGKey(g.cal, g.rid);
      if (rk && byGid.has(rk) && byGid.get(rk).rep === 'w') { repSeen.add(rk); continue; }   // a week of one of EXPRO's repeating events: EXPRO draws those itself
      const k = xpGKey(g.cal, g.id), e = byGid.get(k) || (g.expro && !g.rid && byId.get(g.expro) && xpGCal(byId.get(g.expro)) === g.cal && byId.get(g.expro));
      seen.add(k);
      if (e) { if (!e.dirty && !failed.has(e.id) && (!e.gupd || g.updated > e.gupd)) put1({...e, ...xpFromG(g), gid: g.id, gcal: g.cal, gupd: g.updated}); }
      else put1({id: xpId('ev'), kind: 'event', is_public: false, src: 'g', gid: g.id, gcal: g.cal, gupd: g.updated, created: new Date().toISOString(), ...xpFromG(g)});
    }
    // deleted in Google: gone here too (only events in the range, on a calendar that was read, that weren't just changed here).
    // Events from a calendar you un-picked leave EXPRO (they stay in Google).
    xpEvents().map(e => cur(e.id)).forEach(e => {
      if (!e.gid || e.dirty || failed.has(e.id)) return;
      const cal = xpGCal(e), k = xpGKey(cal, e.gid);
      if (!cals.includes(cal)) { if (e.src === 'g') gone.push(e.id); return; }
      if (!read.has(cal)) return;
      if (e.rep === 'w' ? !repSeen.has(k) && !seen.has(k) && e.day >= from && e.day <= t : !seen.has(k) && e.day >= from && e.day < to) gone.push(e.id);
    });
    const c = xpCfg(), left = [];   // deletions are sent once, whatever Google says
    const gmap = {...(c.gmap || {})}; Object.entries(gmPatch).forEach(([id, v]) => { if (v) gmap[id] = v; else delete gmap[id]; });
    const cfg = {...c, gmap, gcal: {...c.gcal, name: r.calendar || c.gcal.name, last: new Date().toISOString()}, gcalDel: left.length ? left : undefined};
    const l = [...saves.values()].filter(o => !gone.includes(o.id));
    xpGRaw(true);
    if (l.length || true) await xpSave([...l, cfg]);
    if (gone.length) await xpDelete(gone, false);   // deleted in Google: no Undo here
    xpGRaw(false);
    const n = r.events.length, errs = r.results.filter(x => x.error);
    // Google's complaints aren't shown or logged (you asked: they were false alarms)
    if (!quiet) flash(`Synced with Google Calendar (${n} event${n === 1 ? '' : 's'})`);
  } catch (e) {
    xpGRaw(false);
    xpGErr = e.code === 'reconnect' ? 'Google needs you to connect again' : e.message;
    if (e.code === 'login') setTimeout(() => { xpGErr = ''; }, 60e3);   // let the next sync try again
    if (!quiet || e.code === 'reconnect') flash('Google Calendar: ' + xpGErr);
  } finally { xpGBusy = false; if (page === 'expro') renderExpro(); }
}
const xpGSoon = () => { clearTimeout(xpGTimer); xpGTimer = setTimeout(() => xpGSync(), 4000); };

/* --- every event saved in EXPRO is marked to send to Google; deleting one with a Google id queues the deletion --- */
let xpGRawOn = false;
const xpGRaw = v => { xpGRawOn = v; };
const xpSave0 = xpSave, xpDelete0 = xpDelete;
// which logged things go to Google: from your start day on, 5+ minutes, not sleep or procrastinating, and not ones that
// replaced a plan that's already on Google (that event shows instead)
// where a logged thing goes: the calendar you picked for it (or 'none'); else sleep, bathroom and procrastination go to your
// personal calendar (the one you picked for each, or one named "highly ... personal" / "personal" / "private"; if there's none,
// they stay off Google rather than risk a shared calendar); everything else goes to the calendar for logged things
const XP_PRIV = {sleep: 'sleep', fellback: 'sleep', bm: 'bathroom', procrast: 'procrastination'};
const xpGWritable = () => (((xpCfg().gcal || {}).cals) || []).filter(c => c.write);
const xpGPersonal = () => { const l = xpGWritable(); return (l.find(c => /highly/i.test(c.name)) || l.find(c => /personal|private/i.test(c.name)) || {}).id; };
const xpRouteCal = k => { const r = ((xpCfg().gcal || {}).routes || {})[k]; return r === 'none' || xpGWritable().some(c => c.id === r) ? r : xpGPersonal() || 'none'; };
function xpActCal(a) {
  if (a.gto && (a.gto === 'none' || xpGWritable().some(c => c.id === a.gto))) return a.gto;
  return XP_PRIV[a.what] ? xpRouteCal(XP_PRIV[a.what]) : xpGLogTarget();
}
function xpGLogOk(a, from, to) {
  if (!a.start || !a.end || a.day < xpStart() || a.day < from || a.day > to) return false;
  const ev = a.ev && all.find(x => x.id === a.ev); if (ev && ev.gid) return false;
  const s = new Date(a.start), k = xpKey(s), sm = s.getHours() * 60 + s.getMinutes();
  return !xpEventsOn(k).some(e => e.gid && !e.allDay && (key(a.title).startsWith(key(e.title)) || (e.goal && a.goal === e.goal)) && sm < e.start + e.len && e.start < sm + a.minutes);
}
const xpGSig = a => [a.title, a.start, a.end, a.gdesc || ''].join('|');
const xpActToG = a => ({summary: a.title, description: a.gdesc || '', start: {dateTime: a.start, timeZone: xpTZ()}, end: {dateTime: a.end, timeZone: xpTZ()}, transparency: 'opaque', extendedProperties: {private: {expro: a.id}}});
const xpGLogTarget = () => { const g = xpCfg().gcal || {}, l = g.cals || []; return l.some(c => c.id === g.logTarget && c.write) ? g.logTarget : xpGTarget(); };
xpSave = (l, msg) => {
  l = [].concat(l);
  if (!xpGRawOn && xpGOn() && l.some(o => o.kind === 'event')) { l = l.map(o => o.kind === 'event' ? {...o, dirty: true} : o); xpGSoon(); }
  return xpSave0(l, msg);
};
xpDelete = (ids, msg) => {
  const gids = xpGRawOn ? [] : all.filter(x => ids.includes(x.id) && ['event', 'act'].includes(x.kind) && x.gid).map(x => ({gid: x.gid, cal: x.kind === 'act' ? x.gcal || xpGLogTarget() : xpGCal(x)}));
  if (gids.length && xpGOn()) { const c = xpCfg(); xpSave0([{...c, gcalDel: [...(c.gcalDel || []), ...gids]}]); xpGSoon(); }
  return xpDelete0(ids, msg);
};

/* --- connecting --- */
function xpGcalLine() {
  const c = xpCfg().gcal;
  if (!xpGOn()) return `<p class="xlgline"><button class="link" data-act="xlgconnect">Connect Google Calendar</button>${xpGErr ? ` <span class="bad">${esc(xpGErr)}</span>` : ''}</p>`;
  const ago = c.last ? Math.round((Date.now() - new Date(c.last)) / 6e4) : null;
  return `<p class="xlgline mute">Google Calendar${c.name ? ' (' + esc(c.name) + ')' : ''}: ${xpGBusy ? 'syncing' : xpGErr ? `<span class="bad">${esc(xpGErr)}</span>` : ago == null ? 'not synced yet' : ago < 1 ? 'synced just now' : `synced ${ago}m ago`}
    ${xpGNeedCals ? '<button class="link" data-act="xlgconnect">Connect again to add your other calendars</button>' : ''}<button class="link" data-act="xlgcals">Calendars${c.cals ? ` (${xpGCals().length})` : ''}</button><button class="link" data-act="xlgsync">Sync now</button>${xpGErr.includes('connect') ? '<button class="link" data-act="xlgconnect">Connect again</button>' : ''}<button class="link" data-act="xlgoff">Disconnect</button></p>`;
}
// your calendars, from Google. The first time, the ones you have showing in Google are picked
async function xpGLoadCals(first) {
  const c = xpCfg(), r = await xpGApi('calendars', {blob: c.gcal.blob}), old = c.gcal.cals || [];
  const cals = r.calendars.map(x => ({...x, on: old.length ? !!(old.find(o => o.id === x.id) || {}).on : first ? x.shown : x.primary}));
  const prim = cals.find(x => x.primary); if (prim && !cals.some(x => x.on)) prim.on = true;
  await xpSave0([{...xpCfg(), gcal: {...xpCfg().gcal, cals, calsAt: new Date().toISOString()}}]);
  return cals;
}
let xpGPick = null;
function xpGPickHtml() {
  const l = xpGPick.cals, w = l.filter(c => c.write);
  return `<div class="xlwiz xlsheet"><div class="xlcard"><h2>Your calendars</h2>
    <label>Show in EXPRO</label><div class="xlgcals">${l.map(c => `<label class="chk"><input type="checkbox" data-xgcal="${esc(c.id)}"${c.on ? ' checked' : ''}><i style="background:${esc(c.color || '#888')}"></i>${esc(c.name)}${c.primary ? ' <small>(main)</small>' : ''}</label>`).join('')}</div>
    ${w.length ? `<label>New events from EXPRO go to</label><select id="xgTarget">${w.map(c => `<option value="${esc(c.id)}"${c.id === xpGPick.target ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select>` : ''}
    ${w.length ? `<label>Logged things go to</label><select id="xgLogTarget">${w.map(c => `<option value="${esc(c.id)}"${c.id === xpGPick.logTarget ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select>` : ''}
    ${w.length ? `<h4 class="xlqh">PRIVATE THINGS GO TO</h4>${[['sleep', 'Sleep'], ['bathroom', 'Bathroom'], ['procrastination', 'Procrastination']].map(([k, n]) => `<label>${n}</label><select data-xgroute="${k}"><option value="">Automatic (${esc((w.find(c => c.id === xpGPersonal()) || {name: 'not sent: no personal calendar'}).name)})</option>${w.map(c => `<option value="${esc(c.id)}"${(xpGPick.routes || {})[k] === c.id ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}<option value="none"${(xpGPick.routes || {})[k] === 'none' ? ' selected' : ''}>Don't send to Google</option></select>`).join('')}` : ''}
    <div class="xlbtns"><button class="go" data-act="xlgcalsave">SAVE</button><button class="go2" data-act="xlgcalx">CANCEL</button></div></div></div>`;
}
async function xpGConnect() {
  try { const r = await xpGApi('start', {origin: location.origin}); location.href = r.url; }
  catch (e) { xpGErr = e.message; flash('Google Calendar: ' + e.message); renderExpro(); }
}
function xpGCatch() {   // back from Google: keep the locked pass
  const h = location.hash;
  if (!h.startsWith('#gcal')) return;
  history.replaceState(null, '', location.pathname);
  if (h.startsWith('#gcalerr=')) { xpGErr = decodeURIComponent(h.slice(9)); flash('Google Calendar: ' + xpGErr); return; }
  const blob = h.slice(6), c = xpCfg();
  xpSave0([{...c, gcal: {...(c.gcal || {}), blob}}], 'Google Calendar connected').then(() => xpGSync(false));
}
let xpGTick = 0, xpGSeen = false;
const xpGOnRender = () => {   // called whenever EXPRO draws
  if (!owner || !loaded) return;
  if (!xpGSeen) { xpGSeen = true; xpGCatch(); }
  const c = xpCfg().gcal;
  if (xpGOn() && !xpGBusy && !xpGErr && (!c.last || Date.now() - new Date(c.last) > 5 * 6e4)) setTimeout(() => xpGSync());
  if (!xpGTick) xpGTick = setInterval(() => { if (page === 'expro' && xpGOn() && document.visibilityState === 'visible') xpGSync(); }, 5 * 6e4);
};
document.addEventListener('click', ev => {
  if (page !== 'expro') return;
  const b = ev.target.closest('[data-act^="xlg"]'); if (!b) return;
  const a = b.dataset.act;
  if (a === 'xlgconnect') xpGConnect();
  else if (a === 'xlgcals') {
    xpGLoadCals(false).then(cals => { xpGPick = {cals: cals.map(c => ({...c})), target: xpGTarget(), logTarget: xpGLogTarget(), routes: {...((xpCfg().gcal || {}).routes || {})}}; renderExpro(); })
      .catch(e => { if (e.code === 'reconnect') { xpGNeedCals = true; flash('Connect again so EXPRO can see your other calendars'); } else flash('Google Calendar: ' + e.message); renderExpro(); });
  }
  else if (a === 'xlgcalx') { xpGPick = null; renderExpro(); }
  else if (a === 'xlgcalsave') {
    const pk = xpGPick;
    document.querySelectorAll('[data-xgcal]').forEach(i => { const c = pk.cals.find(x => x.id === i.dataset.xgcal); if (c) c.on = i.checked; });
    if (!pk.cals.some(c => c.on)) return flash('Pick at least one calendar');
    const target = $('xgTarget') ? $('xgTarget').value : 'primary', logTarget = $('xgLogTarget') ? $('xgLogTarget').value : target; xpGPick = null;
    const moved = xpActs().filter(a => a.gid && (a.gcal || target) !== logTarget);   // logs already on another calendar: moved over (deleted there, added here)
    const c = xpCfg();
    xpSave0([...moved.map(a => ({...a, gid: undefined, gcal: undefined, gsig: undefined})), {...c, gcal: {...c.gcal, cals: pk.cals, target, logTarget, routes: Object.fromEntries([...document.querySelectorAll('[data-xgroute]')].map(x => [x.dataset.xgroute, x.value || undefined]))}, gcalDel: [...(c.gcalDel || []), ...moved.map(a => ({gid: a.gid, cal: a.gcal || target}))]}], 'Calendars saved').then(() => xpGSync(false));
  }
  else if (a === 'xlgsync') xpGSync(false);
  else if (a === 'xlgoff') {
    if (!confirm('Disconnect Google Calendar? Events already copied stay in EXPRO; nothing is deleted in Google.')) return;
    const c = xpCfg(); xpSave0([{...c, gcal: undefined, gcalDel: undefined}], 'Google Calendar disconnected');
  }
});

/* --- choosing one thing's calendar (log forms, the event form) --- */
function xpGToHtml(id, cur, auto) {
  if (!xpGOn()) return '';
  const w = xpGWritable();
  return `<label class="xlgto">Google Calendar <select id="${id}"><option value="">Automatic (${esc(auto)})</option>${w.map(c => `<option value="${esc(c.id)}"${cur === c.id ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}<option value="none"${cur === 'none' ? ' selected' : ''}>Don't send to Google</option></select></label>`;
}
const xpGCalName = id => id === 'none' ? "don't send" : (xpGWritable().find(c => c.id === id) || {name: 'main calendar'}).name;
