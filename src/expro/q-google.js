/* ===== EXPRO: GOOGLE CALENDAR. You connect once (the gear-free "Connect Google Calendar" link under the calendar).
   - YOUR LOGS GO TO GOOGLE: every log with a time (due, running or done) becomes an event with just its name and time,
     on the calendar you pick (or, per type, another calendar or none: a type's settings). Change or delete the log here and
     its Google copy follows. Move the Google copy in Google and the log moves here.
   - GOOGLE'S EVENTS SHOW HERE, in their calendar's color, on the calendars you pick. They are only shown: EXPRO never
     changes or deletes anything it didn't make (the server checks every change for EXPRO's own label, see src/worker.js).
   Syncs when you open EXPRO, every 5 minutes while it's open, and a few seconds after you change something.
   Covers 30 days back to 120 days ahead. Kept in the private settings record: qcfg.gcal = {blob (Google's pass, locked
   by the server), name, last, cals: [{id, name, color, write, on}], target}, qcfg.gmap = {log id: {gid, cal, sig, upd}}. --- */

let qGBusy = false, qGTimer = 0, qGErr = '', qGEvents = [], qGPick = null;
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

/* --- which calendar a log goes to: its type's choice (or the nearest parent type's), else the one you picked --- */
function qGDest(l) {
  if (l.gcal) return l.gcal;   // picked on the log itself (the Log form)
  const q = qGet(l.quest); if (!q) return 'none';
  return qGDestTypes(qTypeIds(q));
}
function qGDestTypes(ids) {   // a type's choice (or the nearest parent type's), else the one you picked
  for (const t of ids.map(qGet).filter(Boolean)) { const c = qChain(t).reverse().find(x => x.gcal); if (c) return c.gcal; }
  return qGTarget();
}
// the Log form's choice of Google calendar for one log (quest or sidequest); none picked = its type's, or your usual one
function qGPickLogHtml(e) {
  if (!qGOn()) return '';
  const cals = ((qCfg().gcal || {}).cals || []).filter(c => c.write), d = qGDestTypes(qEntTypes(e));
  return `<label class="qgcalpick">Google Calendar<select data-eg>
    <option value="">${d === 'none' ? "Usual: don't send" : 'Usual: ' + esc(qGName(d))}</option>
    ${cals.map(c => `<option value="${esc(c.id)}"${e.gcal === c.id ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}
    <option value="none"${e.gcal === 'none' ? ' selected' : ''}>Don't send this one</option></select></label>`;
}
function qGWant(l, from, to) {   // should this log be on Google, and as what
  if (!l.quest || l.gsrc || l.draft || l.dateOnly || !l.start || !['due', 'running', 'done'].includes(qStateOf(l)) || l.day < from || l.day > to) return null;
  const cal = qGDest(l); if (cal === 'none') return null;
  const s = new Date(l.start), e = l.end ? new Date(l.end) : new Date(+s + Math.max(30, l.len || 0) * 6e4);
  const ev = {summary: l.title, start: {dateTime: s.toISOString(), timeZone: qTZ()}, end: {dateTime: e.toISOString(), timeZone: qTZ()}, transparency: 'opaque'};
  return {cal, ev, sig: [cal, l.title, s.toISOString(), e.toISOString()].join('|')};
}
const qGRange = () => [qShift(qToday(), -30), qShift(qToday(), 120)];
function qGDirty() {   // anything waiting to go to Google?
  if (!qGOn()) return false;
  const gm = qCfg().gmap || {}, [from, to] = qGRange();
  if (Object.keys(gm).some(id => !qGet(id))) return true;
  return qLogs().some(l => { const w = qGWant(l, from, to), m = gm[l.id]; return w ? !m || m.sig !== w.sig : !!m; });
}
const qGSoon = () => { clearTimeout(qGTimer); qGTimer = setTimeout(() => qGSync(), 4000); };
function qAfterLoad() { if (qGOn() && !qGBusy && qGDirty()) qGSoon(); }

async function qGSync(loud) {
  if (!qGOn() || qGBusy || !owner) return;
  qGBusy = true; qGErr = '';
  const [from, to] = qGRange(), c0 = qCfg(), gm = {...(c0.gmap || {})}, ops = [];
  try {
    if (!c0.gcal.cals) await qGLoadCals(true);
    // 1. what changed here: new logs, changed logs, and logs that are gone (or shouldn't be on Google any more)
    Object.entries(gm).forEach(([id, m]) => { const l = qGet(id), w = l && qGWant(l, from, to);
      if (!w || w.cal !== m.cal) ops.push({op: 'delete', gid: m.gid, cal: m.cal, ref: 'del:' + id}); });
    qLogs().forEach(l => { const w = qGWant(l, from, to); if (!w) return; const m = gm[l.id];
      if (!m || m.cal !== w.cal) ops.push({op: 'insert', cal: w.cal, ref: l.id, ev: w.ev});
      else if (m.sig !== w.sig) ops.push({op: 'patch', gid: m.gid, cal: m.cal, ref: l.id, ev: w.ev}); });
    // 2. send them, and get the picked calendars' events back
    const r = await qGApi('sync', {blob: c0.gcal.blob, ops, cals: [...new Set([...qGCals(), ...Object.values(gm).map(m => m.cal)])], timeMin: new Date(from + 'T00:00').toISOString(), timeMax: new Date(to + 'T00:00').toISOString()});
    for (const x of r.results) {
      if (x.ref.startsWith('del:')) { delete gm[x.ref.slice(4)]; continue; }
      const l = qGet(x.ref), w = l && qGWant(l, from, to);
      if (x.error) { if (w && !gm[x.ref]) gm[x.ref] = {gid: '', cal: w.cal, sig: w.sig, failed: true}; continue; }   // Google said no: don't keep retrying
      if (w) gm[x.ref] = {gid: x.gid, cal: x.cal, sig: w.sig, upd: x.updated};
    }
    // 3. your logs' Google copies that you moved in Google: the log moves here too
    const moved = [];
    r.events.filter(g => g.mine && gm[g.mine] && gm[g.mine].gid === g.id && g.updated > (gm[g.mine].upd || '') && !g.allDay).forEach(g => {
      const l = qGet(g.mine); if (!l) return; const w = qGWant(l, from, to); if (!w || w.sig !== gm[l.id].sig) return;   // changed here too: EXPRO's version wins
      const s = new Date(g.start.dateTime), e = new Date(g.end.dateTime), min = Math.max(1, Math.round((e - s) / 6e4));
      const n = {...l, start: s.toISOString(), end: e.toISOString(), day: qDay(s), ...(qStateOf(l) === 'done' ? {minutes: min} : {len: min})};
      moved.push(n); gm[l.id] = {...gm[l.id], sig: qGWant(n, from, to).sig, upd: g.updated};
    });
    // 4. everything else on your calendars: shown, never changed
    const show = new Set(qGCals()), claimed = new Set(qLogs().map(l => l.gsrc).filter(Boolean)), old = (qCfg().gcal || {}).showOld;
    qGEvents = r.events.filter(g => !g.mine && show.has(g.cal) && !claimed.has(g.cal + ':' + g.id) && (old || !qGOldCopy(g))).map(g => {
      const allDay = !!g.start.date, s = allDay ? new Date(g.start.date + 'T12:00') : new Date(g.start.dateTime), e = allDay ? null : new Date(g.end.dateTime);
      return {id: 'g:' + g.cal + ':' + g.id, gsrc: g.cal + ':' + g.id, g: true, title: g.title, cal: g.cal, day: allDay ? g.start.date : qDay(s), start: s.toISOString(), end: e && e.toISOString(), dateOnly: allDay, span: allDay ? Math.max(1, qGap(g.start.date, g.end.date || qShift(g.start.date, 1))) : 1};
    });
    await qPut([...moved, {...qCfg(), gmap: gm, gcal: {...qCfg().gcal, name: r.calendar || c0.gcal.name, last: new Date().toISOString()}}]);
    if (loud) flash(`Synced with Google Calendar: ${ops.length} change${ops.length === 1 ? '' : 's'} sent, ${qGEvents.length} event${qGEvents.length === 1 ? '' : 's'} shown`);
  } catch (e) { qGErr = e.message; if (loud || e.code === 'reconnect') flash('Google Calendar: ' + qGErr); }
  finally { qGBusy = false; if (page === 'expro') renderExpro(); }
}
// Google's events on a day (an all-day one that runs several days shows on each)
// a copy of something logged in the old EXPRO (sleep, bathroom...): its label isn't a planned event's (those started "ev-")
const qGOldCopy = g => !!g.old && !String(g.old).startsWith('ev-');
const qGOnDay = k => { const claimed = new Set(qLogs().map(l => l.gsrc).filter(Boolean)); return qGEvents.filter(e => !claimed.has(e.gsrc) && (e.dateOnly ? k >= e.day && k < qShift(e.day, e.span) : e.day === k)); };   // (one you've logged as a quest shows as that quest)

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
  if (!cals.some(x => x.on)) { const p = cals.find(x => x.primary); if (p) p.on = true; }
  await qPut([{...qCfg(), gcal: {...qCfg().gcal, cals}}]);
  return cals;
}
function qGLineHtml() {
  if (!qGOn()) return `<p class="qgline"><button class="link" data-act="qgoconnect">Connect Google Calendar</button>${qGErr ? ` <span class="bad">${esc(qGErr)}</span>` : ''}</p>`;
  const g = qCfg().gcal, ago = g.last ? Math.round((Date.now() - new Date(g.last)) / 6e4) : null;
  return `<p class="qgline">Google Calendar${g.name ? ' (' + esc(g.name) + ')' : ''}: ${qGBusy ? 'syncing' : qGErr ? `<span class="bad">${esc(qGErr)}</span>` : ago == null ? 'not synced yet' : ago < 1 ? 'synced just now' : `synced ${ago}m ago`}
    <button class="link" data-act="qgosync">Sync now</button><button class="link" data-act="qgocals">Calendars</button>${qGErr && /connect/i.test(qGErr) ? '<button class="link" data-act="qgoconnect">Connect again</button>' : ''}<button class="link" data-act="qgooff">Disconnect</button></p>`;
}
function qGPickHtml() {
  const p = qGPick, w = p.cals.filter(c => c.write);
  return `<div class="qov"><div class="qcard"><h2>Your Google calendars</h2>
    <label>Show in EXPRO</label><div class="qgcals">${p.cals.map(c => `<label class="chk"><input type="checkbox" data-qgcal="${esc(c.id)}"${c.on ? ' checked' : ''}><i style="background:${esc(c.color || '#888')}"></i>${esc(c.name)}</label>`).join('')}</div>
    <label class="chk"><input type="checkbox" id="qgOld"${p.old ? ' checked' : ''}> Show copies of things logged in the old EXPRO (sleep, bathroom, outfits...)</label>
    ${w.length ? `<label>Your logs go to</label><select id="qgTarget">${w.map(c => `<option value="${esc(c.id)}"${c.id === p.target ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
      <p class="mute qsmall">A type can send its logs somewhere else, or nowhere: its settings.</p>` : ''}
    <div class="xlbtns"><button class="go" data-act="qgocalsave">SAVE</button><button class="go2" data-act="qgocalx">CANCEL</button></div></div></div>`;
}
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-act^="qgo"]'); if (!b || page !== 'expro') return;
  const a = b.dataset.act;
  if (a === 'qgoconnect') qGConnect();
  else if (a === 'qgosync') qGSync(true);
  else if (a === 'qgocals') qGLoadCals(false).then(cals => { qGPick = {cals: cals.map(c => ({...c})), target: qGTarget(), old: !!qCfg().gcal.showOld}; renderExpro(); }).catch(e => flash('Google Calendar: ' + e.message));
  else if (a === 'qgocalx') { qGPick = null; renderExpro(); }
  else if (a === 'qgocalsave') {
    const p = qGPick; document.querySelectorAll('[data-qgcal]').forEach(i => { const c = p.cals.find(x => x.id === i.dataset.qgcal); if (c) c.on = i.checked; });
    if (!p.cals.some(c => c.on)) return flash('Pick at least one calendar');
    const target = $('qgTarget') ? $('qgTarget').value : 'primary', showOld = $('qgOld').checked || undefined; qGPick = null;
    qCfgSave({gcal: {...qCfg().gcal, cals: p.cals, target, showOld}}, 'Calendars saved').then(() => qGSync());
  }
  else if (a === 'qgooff') {
    if (!confirm('Disconnect Google Calendar? Nothing is deleted in Google: the copies of your logs already there stay.')) return;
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

/* --- a Google event as a quest: the Log form, filled in from it. It becomes a log here (type, stars, EXP) and isn't shown
       twice; the Google event itself is left exactly as it is. Its name is remembered: the next event named the same way
       (numbers aside, "Session 23/30", "Session 24/30") starts on the same quest. --- */
const qGNorm = t => key(t || '').replace(/[0-9#/:.,()-]+/g, ' ').replace(/\s+/g, ' ').trim();
function qGLogIt(g) {
  if (!g) return;
  const prev = qLogs().filter(l => l.gtitle && qGNorm(l.gtitle) === qGNorm(g.title)).sort((a, b) => (b.logged || '').localeCompare(a.logged || ''))[0];
  const q = (prev && qGet(prev.quest)) || qByName(qQuests(), g.title);
  openModal('e', null, {title: q ? q.title : g.title, quest: q ? q.id : undefined, day: g.day, s: g.dateOnly ? '' : qHM(g.start), e: g.dateOnly || !g.end ? '' : qHM(g.end), gsrc: g.gsrc, gtitle: g.title});
}
