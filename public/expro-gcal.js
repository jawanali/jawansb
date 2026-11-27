/* ===== EXPRO <-> Google Calendar (loads last). Both ways, on your main ("primary") Google calendar:
   - events you make, change or delete in EXPRO go to Google (every-week ones become weekly repeats there);
   - events in Google show up in EXPRO, and changes or deletions there come back.
   Syncs when you open EXPRO, every 5 minutes while it's open, and a few seconds after you change an event.
   It covers 30 days back to 120 days ahead. When both sides changed the same event, EXPRO's change wins.
   Connecting goes through the site's server (src/worker.js, GOOGLE CALENDAR), which keeps your Google pass locked:
   EXPRO only holds the locked copy, in settings.gcal = {blob, name, last}.
   On an event: gid (its Google id), gupd (when Google last changed it), dirty (changed in EXPRO, not sent yet),
   gskip (weeks already removed in Google), src 'g' (it came from Google), allDay, span (days, all-day only).
   Deletions waiting to be sent: settings.gcalDel = [gid]. --- */

let xpGBusy = false, xpGTimer = 0, xpGErr = '';
const xpGOn = () => !!(xpCfg().gcal && xpCfg().gcal.blob);
const xpTZ = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
async function xpGApi(path, body) {
  const s = (await sb.auth.getSession()).data.session;
  const r = await fetch('/api/gcal/' + path, {method: 'POST', headers: {'content-type': 'application/json', authorization: 'Bearer ' + (s ? s.access_token : '')}, body: JSON.stringify(body)});
  const o = await r.json().catch(() => ({error: 'The server didn’t answer'}));
  if (!r.ok) { const e = new Error(o.error || 'Failed'); e.code = o.error; throw e; }
  return o;
}
// EXPRO event -> Google event
function xpToG(e) {
  const at = m => new Date(new Date(e.day + 'T00:00').getTime() + m * 6e4).toISOString();
  return {summary: e.title, description: e.notes || '',
    start: e.allDay ? {date: e.day} : {dateTime: at(e.start), timeZone: xpTZ()},
    end: e.allDay ? {date: xpShift(e.day, e.span || 1)} : {dateTime: at(e.start + e.len), timeZone: xpTZ()},
    recurrence: e.rep === 'w' ? ['RRULE:FREQ=WEEKLY'] : [], extendedProperties: {private: {expro: e.id}}};
}
// Google event -> EXPRO's fields
function xpFromG(g) {
  if (g.start.date) return {title: g.title, notes: g.notes || undefined, allDay: true, day: g.start.date, start: 0, len: 1440, span: Math.max(1, xpGap(g.start.date, g.end.date || xpShift(g.start.date, 1)))};
  const s = new Date(g.start.dateTime), e = new Date(g.end.dateTime);
  return {title: g.title, notes: g.notes || undefined, allDay: undefined, span: undefined, day: xpKey(s), start: s.getHours() * 60 + s.getMinutes(), len: Math.max(5, Math.round((e - s) / 6e4))};
}
async function xpGSync(quiet = true) {
  if (!xpGOn() || xpGBusy || !owner) return;
  xpGBusy = true; xpGErr = '';
  const t = xpToday(), from = xpShift(t, -30), to = xpShift(t, 120), c0 = xpCfg();
  try {
    // 1. what changed here
    const ops = [];
    (c0.gcalDel || []).forEach(gid => ops.push({op: 'delete', gid, ref: 'del:' + gid}));
    xpEvents().filter(e => e.dirty).forEach(e => {
      ops.push(e.gid ? {op: 'patch', gid: e.gid, ref: e.id, ev: xpToG(e)} : {op: 'insert', ref: e.id, ev: xpToG(e)});
      if (e.gid && e.rep === 'w') (e.skip || []).filter(k => !(e.gskip || []).includes(k)).forEach(k => ops.push({op: 'deleteOne', gid: e.gid, ref: e.id, day: k, from: new Date(k + 'T00:00').toISOString(), to: new Date(xpShift(k, 1) + 'T00:00').toISOString()}));
    });
    // 2. send it, and get Google's events back
    const r = await xpGApi('sync', {blob: c0.gcal.blob, ops, timeMin: new Date(from + 'T00:00').toISOString(), timeMax: new Date(to + 'T00:00').toISOString()});
    const saves = new Map(), gone = [], put1 = o => saves.set(o.id, o), cur = id => saves.get(id) || all.find(x => x.id === id);
    const failed = new Set(r.results.filter(x => x.error).map(x => x.ref));
    for (const x of r.results) {
      if (x.error || x.ref.startsWith('del:')) continue;
      const e = cur(x.ref); if (!e) continue;
      put1({...e, gid: x.gid || e.gid, gupd: x.updated || e.gupd, dirty: undefined, gskip: e.rep === 'w' ? [...(e.skip || [])] : undefined});
    }
    // 3. what changed in Google
    const byGid = new Map(), byId = new Map(); xpEvents().forEach(e => { const n = cur(e.id); if (n.gid) byGid.set(n.gid, n); byId.set(n.id, n); });
    const seen = new Set(), repSeen = new Set();
    for (const g of r.events) {
      if (g.rid && byGid.has(g.rid) && byGid.get(g.rid).rep === 'w') { repSeen.add(g.rid); continue; }   // a week of one of EXPRO's repeating events: EXPRO draws those itself
      const e = byGid.get(g.id) || (g.expro && !g.rid && byId.get(g.expro));
      seen.add(g.id);
      if (e) { if (!e.dirty && !failed.has(e.id) && (!e.gupd || g.updated > e.gupd)) put1({...e, ...xpFromG(g), gid: g.id, gupd: g.updated}); }
      else put1({id: xpId('ev'), kind: 'event', is_public: false, src: 'g', gid: g.id, gupd: g.updated, created: new Date().toISOString(), ...xpFromG(g)});
    }
    // deleted in Google: gone here too (only events in the range that weren't just changed here)
    xpEvents().map(e => cur(e.id)).forEach(e => {
      if (!e.gid || e.dirty || failed.has(e.id)) return;
      if (e.rep === 'w' ? !repSeen.has(e.gid) && !seen.has(e.gid) && e.day >= from && e.day <= t : !seen.has(e.gid) && e.day >= from && e.day < to) gone.push(e.id);
    });
    const c = xpCfg(), left = (c.gcalDel || []).filter(gid => failed.has('del:' + gid));
    const cfg = {...c, gcal: {...c.gcal, name: r.calendar || c.gcal.name, last: new Date().toISOString()}, gcalDel: left.length ? left : undefined};
    const l = [...saves.values()].filter(o => !gone.includes(o.id));
    xpGRaw(true);
    if (l.length || true) await xpSave([...l, cfg]);
    if (gone.length) await xpDelete(gone);
    xpGRaw(false);
    const n = r.events.length, errs = r.results.filter(x => x.error);
    if (errs.length) flash(`Google Calendar: ${errs.length} change${errs.length > 1 ? 's' : ''} didn’t go through (${errs[0].error})`);
    else if (!quiet) flash(`Synced with Google Calendar (${n} event${n === 1 ? '' : 's'})`);
  } catch (e) {
    xpGRaw(false);
    xpGErr = e.code === 'reconnect' ? 'Google needs you to connect again' : e.message;
    if (!quiet || e.code === 'reconnect') flash('Google Calendar: ' + xpGErr);
  } finally { xpGBusy = false; if (page === 'expro') renderExpro(); }
}
const xpGSoon = () => { clearTimeout(xpGTimer); xpGTimer = setTimeout(() => xpGSync(), 4000); };

/* --- every event saved in EXPRO is marked to send to Google; deleting one with a Google id queues the deletion --- */
let xpGRawOn = false;
const xpGRaw = v => { xpGRawOn = v; };
const xpSave0 = xpSave, xpDelete0 = xpDelete;
xpSave = (l, msg) => {
  l = [].concat(l);
  if (!xpGRawOn && xpGOn() && l.some(o => o.kind === 'event')) { l = l.map(o => o.kind === 'event' ? {...o, dirty: true} : o); xpGSoon(); }
  return xpSave0(l, msg);
};
xpDelete = ids => {
  const gids = xpGRawOn ? [] : all.filter(x => ids.includes(x.id) && x.kind === 'event' && x.gid).map(x => x.gid);
  if (gids.length && xpGOn()) { const c = xpCfg(); xpSave0([{...c, gcalDel: [...new Set([...(c.gcalDel || []), ...gids])]}]); xpGSoon(); }
  return xpDelete0(ids);
};

/* --- connecting --- */
function xpGcalLine() {
  const c = xpCfg().gcal;
  if (!xpGOn()) return `<p class="xlgline"><button class="link" data-act="xlgconnect">Connect Google Calendar</button>${xpGErr ? ` <span class="bad">${esc(xpGErr)}</span>` : ''}</p>`;
  const ago = c.last ? Math.round((Date.now() - new Date(c.last)) / 6e4) : null;
  return `<p class="xlgline mute">Google Calendar${c.name ? ' (' + esc(c.name) + ')' : ''}: ${xpGBusy ? 'syncing' : xpGErr ? `<span class="bad">${esc(xpGErr)}</span>` : ago == null ? 'not synced yet' : ago < 1 ? 'synced just now' : `synced ${ago}m ago`}
    <button class="link" data-act="xlgsync">Sync now</button>${xpGErr.includes('connect') ? '<button class="link" data-act="xlgconnect">Connect again</button>' : ''}<button class="link" data-act="xlgoff">Disconnect</button></p>`;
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
  xpSave0([{...c, gcal: {blob}}], 'Google Calendar connected').then(() => xpGSync(false));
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
  else if (a === 'xlgsync') xpGSync(false);
  else if (a === 'xlgoff') {
    if (!confirm('Disconnect Google Calendar? Events already copied stay in EXPRO; nothing is deleted in Google.')) return;
    const c = xpCfg(); xpSave0([{...c, gcal: undefined, gcalDel: undefined}], 'Google Calendar disconnected');
  }
});
