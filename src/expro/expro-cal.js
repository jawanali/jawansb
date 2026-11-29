/* ===== EXPRO: the calendar (loads after expro.js and expro-am.js).
   Four levels: DAY (your log, plus that day's schedule), WEEK (seven days of events; each day's morning routine folded into a
   strip of squares at the top), MONTH (every day's quality of life and its events at a glance) and YEAR (the year in review).
   The timeline preview under the quality-of-life numbers shows the next level: click it to go there. It climbs
   day > week > month > year, then comes back down month > week > day.
   Only events go on the calendar (things booked in advance: work, plans, appointments), not your logged activities.
   An event: {kind "event", title, day, start (minutes after midnight), len (minutes), notes, rep ('w' = every week), skip: [days]}. */

let xpLevel = 'day', xpDir = 1, xpEv = null;
const XP_LEVELS = ['day', 'week', 'month', 'year'];
const xpMon = k => xpShift(k, -((new Date(k + 'T12:00').getDay() + 6) % 7));   // the Monday of k's week
const xpWeekDays = k => { const m = xpMon(k); return [0, 1, 2, 3, 4, 5, 6].map(i => xpShift(m, i)); };
const xpFmt = (k, o) => new Date(k + 'T12:00').toLocaleDateString(undefined, o);
const xpMinTxt = m => { const h = Math.floor(m / 60) % 24, mm = m % 60; return `${h % 12 || 12}${mm ? ':' + p2(mm) : ''}${h < 12 ? 'am' : 'pm'}`; };
const xpHMmin = hm => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; };
const xpQcls = q => q == null ? '' : q < 2.5 ? ' qb' : q < 3.5 ? ' qm' : ' qg';

/* --- events --- */
const xpEvents = () => all.filter(x => x.kind === 'event');
// on day k: one-day events, every-week ones, and all-day ones that run several days (span); all-day ones first
const xpEventsOn = k => xpEvents().filter(e => (e.day === k || (e.rep === 'w' && e.day < k && xpGap(e.day, k) % 7 === 0) || (e.span > 1 && e.day < k && xpGap(e.day, k) < e.span)) && !(e.skip || []).includes(k))
  .sort((a, b) => (b.allDay ? 1 : 0) - (a.allDay ? 1 : 0) || a.start - b.start);
const xpGap = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 864e5);
function xpComing() {   // the next week's events, for the morning
  const out = [];
  const n = new Date(), now = n.getHours() * 60 + n.getMinutes();
  for (let i = 0; i < 7; i++) { const k = xpShift(xpToday(), i), logs = xpLoggedOn(k); xpEventsOn(k).filter(e => !xpCovered(e, logs) && !(i === 0 && !e.allDay && e.start + e.len < now)).forEach(e => out.push({e, k})); }   // not ones already logged or over
  return out;
}

/* --- everything you logged sits on the calendar too, where it happened (split at midnight). A logged block replaces the
       plan it came from: an event it was logged from (ev), or one with the same name or goal at an overlapping time. --- */
function xpLoggedOn(k) {
  const d0 = new Date(k + 'T00:00'), d1 = new Date(xpShift(k, 1) + 'T00:00');
  return xpActs().filter(a => a.start && a.end).map(a => {   // all of it, even one-minute things
    const s = Math.max(+new Date(a.start), +d0), e = Math.min(+new Date(a.end), +d1); if (e <= s) return null;
    return {id: a.id, act: true, a, title: a.title, types: a.types, start: Math.round((s - d0) / 6e4), len: Math.round((e - s) / 6e4), sleep: a.what === 'sleep' || a.what === 'fellback'};
  }).filter(Boolean);
}
const xpCovered = (e, logs) => logs.some(l => l.a.ev === e.id || ((key(l.title).startsWith(key(e.title)) || (e.goal && l.a.goal === e.goal)) && l.start < e.start + e.len && e.start < l.start + l.len));
/* --- the time grid: one column per day --- */
function xpGridHtml(days, px) {
  let lo = 7 * 60, hi = 23 * 60;
  const evs = k => { const logs = xpLoggedOn(k);   // what you logged, timed events you haven't logged yet, and faded suggestions (all-day ones sit in the day's heading)
    return [...logs, ...xpEventsOn(k).filter(e => !e.allDay && !xpCovered(e, logs)), ...xpGhostsOn(k).filter(g => !xpCovered(g, logs))]; };
  days.forEach(k => evs(k).filter(e => !e.sleep).forEach(e => { lo = Math.min(lo, Math.floor(e.start / 60) * 60); hi = Math.max(hi, Math.min(1440, Math.ceil((e.start + e.len) / 60) * 60)); }));
  const H = (hi - lo) / 60 * px, y = m => (m - lo) / 60 * px, t = xpToday(), now = new Date(), nowM = now.getHours() * 60 + now.getMinutes();
  const habits = xpAllHabits().filter(h => xpImp(h) && (h.per || 'd') === 'd'), recs = new Map(xpDays().map(r => [r.day, r]));
  const head = days.map(k => {
    const sq = k <= t && k >= xpStart() ? habits.map(h => { const v = h.f(recs.get(k) || {}, k), tn = xpTone(h).tone; const c = v == null ? '' : tn > 0 ? (v ? 'good' : 'bad') : tn < 0 ? (v ? 'bad' : 'good') : v ? 'on' : 'off';
      return `<i class="${c}" title="${esc(h.n)}: ${v == null ? 'no answer' : v ? 'yes' : 'no'}"></i>`; }).join('') : '';
    return `<button class="xlgh${k === t ? ' now' : ''}" data-act="xlgoday" data-v="${k}"><small>${xpFmt(k, {weekday: 'short'}).toUpperCase()}</small><b>${+k.slice(8)}</b>${sq ? `<span class="xlsq">${sq}</span>` : ''}${xpEventsOn(k).filter(e => e.allDay).map(e => `<em class="xlallday"${e.gid && xpGColor(xpGCal(e)) ? ` style="background:${esc(xpGColor(xpGCal(e)))};color:${ink(xpGColor(xpGCal(e)))}"` : ''}>${esc(e.title)}</em>`).join('')}</button>`;
  }).join('');
  const hours = []; for (let m = lo; m < hi; m += 60) hours.push(`<div class="xlhr" style="top:${y(m)}px"><span>${xpMinTxt(m)}</span></div>`);
  const cols = days.map(k => {
    const l = evs(k).map(e => e.sleep ? (s => s.len > 0 ? s : null)({...e, start: Math.max(e.start, lo), len: Math.min(e.start + e.len, hi) - Math.max(e.start, lo)}) : e).filter(Boolean).sort((a, b) => a.start - b.start), lanes = [];   // sleep only shows inside the hours drawn
    // side by side only with what overlaps: blocks are grouped into runs that touch, and each run splits its own width
    const vis = e => Math.max(e.len, 16 / px * 60), placed = []; let run = [], runEnd = -1;
    const close = () => { const n = Math.max(1, ...run.map(p => p.i + 1)); run.forEach(p => { p.n = n; placed.push(p); }); run = []; lanes.length = 0; };
    l.forEach(e => { if (e.start >= runEnd && run.length) close(); let i = lanes.findIndex(end => end <= e.start); if (i < 0) { i = lanes.length; lanes.push(0); } lanes[i] = e.start + vis(e); runEnd = Math.max(runEnd, e.start + vis(e)); run.push({e, i}); });
    if (run.length) close();
    return `<div class="xlcol" data-day="${k}" style="height:${H}px">${k === t && nowM >= lo && nowM <= hi ? `<div class="xlnow" style="top:${y(nowM)}px"></div>` : ''}
      ${placed.map(({e, i, n}) => e.act ? xpLoggedBlock(e, i, n, k, y, px) : `<button class="xlev${e.ghost ? ' ghost' : e.goal ? ' goal plan' : ' plan'}${e.tent ? ' tent' : ''}" data-act="${e.ghost ? 'xlsug' : 'xlev'}" data-v="${e.ghost ? esc(e.p.key) : e.id}" data-day="${k}" style="${!e.ghost && xpTagColor(e) ? `background:${xpTagColor(e)};color:${ink(xpTagColor(e))};` : ''}${!e.ghost && e.gid && xpGColor(xpGCal(e)) ? `border-left:4px solid ${esc(xpGColor(xpGCal(e)))};` : ''}top:${y(e.start)}px;height:${Math.max(16, e.len / 60 * px - 2)}px;left:${i / n * 100}%;width:${100 / n}%"><b>${esc(e.title)}</b><small>${xpMinTxt(e.start)}${e.len >= 45 ? ' - ' + xpMinTxt(e.start + e.len) : ''}</small>${(i => i && e.len * px / 60 >= 40 ? `<small class="xlinfo">${i}</small>` : '')(xpInfoTxt(e.goal ? (all.find(g => g.id === e.goal) || {}).title || e.title : e.title))}</button>`).join('')}</div>`;
  }).join('');
  return `<div class="xlgrid" style="--n:${days.length};--px:${px}" data-lo="${lo}" data-px="${px}"><div class="xlghead"><span></span>${head}</div>
    <div class="xlgbody"><div class="xlhours" style="height:${H}px">${hours.join('')}</div>${cols}</div></div>`;
}

/* --- the four levels --- */
function xpLevelNav(label, step) {
  return `<div class="xlnav"><button class="ib" data-act="xlstep" data-v="-${step}" aria-label="Back">&larr;</button><b>${esc(label)}</b><button class="ib" data-act="xlstep" data-v="${step}" aria-label="Forward">&rarr;</button><button class="link" data-act="xlstep" data-v="0">Today</button></div>`;
}
function xpSchedHtml(k) {   // the day level: that day's events
  const l = xpEventsOn(k);
  return `<div class="xlday xlsched"><h4 class="xlqh">SCHEDULE</h4>${xpGcalLine()}${xpGridHtml([k], 44)}
    <div class="xlbtns"><button class="go2" data-act="xlevnew" data-v="${k}">+ PLAN</button></div></div>`;
}
// COMING UP: the next week's events, plus your goals: on each day you planned to work on one ("working on it Sun"), and its
// due date ("due Sun 5pm"); goals due later or with no date wait at the bottom
const xpDueTxt = g => `due ${g.due === xpToday() ? 'today' : xpFmt(g.due, g.due <= xpShift(xpToday(), 6) ? {weekday: 'short'} : {month: 'short', day: 'numeric'})}${g.dueAt ? ' ' + xpMinTxt(xpHMmin(g.dueAt)) : ''}`;
// a box's color: its first tag's, or (for something from Google) its calendar's; the text picks black or white to stay readable
const xpBoxStyle = c => c ? ` style="background:${c};color:${ink(c)};border-color:${c}"` : '';
function xpComingHtml() {
  const t = xpToday(), wk = xpShift(t, 6), rows = [];
  xpComing().forEach(({e, k}) => rows.push({k, m: e.allDay ? -1 : e.start, html: `<button class="xlcome${xpTagColor(e) || (e.gid && xpGColor(xpGCal(e))) ? ' tinted' : ''}" data-act="xlev" data-v="${e.id}" data-day="${k}"${xpBoxStyle(xpTagColor(e) || (e.gid && xpGColor(xpGCal(e))))}><span>${k === t ? 'Today' : xpFmt(k, {weekday: 'short'})} ${e.allDay ? 'all day' : xpMinTxt(e.start)}</span><b>${esc(e.title)}</b></button>`}));
  const gRow = (g, k, m, when) => ({k, m, html: `<div class="xlcome xlcomeg${xpTagColor(g) ? ' tinted' : ''}"${xpBoxStyle(xpTagColor(g))}><span class="xlgrab" data-goal="${g.id}" title="Drag onto the calendar">::</span>
    <button class="xltdn" data-act="xlgoal" data-v="${g.id}"><small>${when}</small><b>${esc(g.title)}</b></button><button class="link" data-act="xlgoallog" data-v="${g.id}">Log</button></div>`});
  const later = [];
  xpGoals().filter(g => !g.done).forEach(g => {
    (g.days || []).filter(k => k >= t && k <= wk && k !== g.due).forEach(k => rows.push(gRow(g, k, 1439, `working on it ${k === t ? 'today' : xpFmt(k, {weekday: 'short'})}`)));
    if (g.due && g.due <= wk) rows.push(gRow(g, g.due < t ? t : g.due, g.dueAt ? xpHMmin(g.dueAt) : 1440, g.due < t ? 'overdue' : (g.days || []).includes(g.due) ? 'working on it, ' + xpDueTxt(g) : xpDueTxt(g)));
    else if (g.mode !== 'rep' && !(g.days || []).some(k => k >= t && k <= wk)) later.push(gRow(g, g.due || '9999', 0, g.due ? xpDueTxt(g) : 'no date yet'));
  });
  rows.sort((a, b) => a.k.localeCompare(b.k) || a.m - b.m);
  later.sort((a, b) => a.k.localeCompare(b.k));
  const all1 = [...rows, ...later];
  return `<div class="xlcoming"><h4 class="xlqh">COMING UP</h4>${all1.map(r => r.html).join('') || '<p class="mute">Nothing in the next week.</p>'}</div>`;
}
function xpWeekHtml() {
  const d = xpWeekDays(xpView), label = `${xpFmt(d[0], {month: 'short', day: 'numeric'})} - ${xpFmt(d[6], {month: 'short', day: 'numeric'})}`;
  return `<div class="xlday">${xpLevelNav(label, 7)}${xpGridHtml(d, 36)}<div class="xlbtns"><button class="go2" data-act="xlevnew" data-v="${xpView}">+ PLAN</button></div></div>`;
}
function xpMonthHtml() {
  const first = xpView.slice(0, 8) + '01', start = xpMon(first), t = xpToday(), cells = [];
  for (let i = 0; i < 42; i++) { const k = xpShift(start, i); if (i >= 35 && k.slice(0, 7) !== first.slice(0, 7)) break; cells.push(k); }
  return `<div class="xlday">${xpLevelNav(xpFmt(first, {month: 'long', year: 'numeric'}), 'm')}
    <div class="xlmonth">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(x => `<small>${x}</small>`).join('')}
    ${cells.map(k => { const q = k <= t ? xpDayQol(k) : null, ev = xpEventsOn(k);
      return `<button class="xlmd${k.slice(0, 7) !== first.slice(0, 7) ? ' out' : ''}${k === t ? ' now' : ''}${xpQcls(q)}" data-act="xlgoday" data-v="${k}"><b>${+k.slice(8)}</b>${q != null ? `<em>${q.toFixed(1)}</em>` : ''}${ev.slice(0, 2).map(e => `<span>${esc(e.title)}</span>`).join('')}${ev.length > 2 ? `<span>+${ev.length - 2}</span>` : ''}</button>`; }).join('')}</div></div>`;
}
function xpYearHtml() {   // the year in review
  const y = xpView.slice(0, 4), acts = xpActs().filter(a => a.day.startsWith(y)), q = xpQol(xpRatedOn(y + '-01-01', y + '-12-31'));
  const months = [...Array(12)].map((_, i) => { const m = `${y}-${p2(i + 1)}`, l = acts.filter(a => a.day.startsWith(m)); return {m, q: xpQol(xpRatedOn(m + '-01', m + '-31')), n: l.length}; });
  const by = new Map(); acts.filter(a => !['wake', 'sleep', 'coffee', 'adderall', 'fellback'].includes(a.what)).forEach(a => { const k = key(a.title), o = by.get(k) || {n: a.title, c: 0, r: [], min: 0}; o.c++; o.r.push(a.rating); o.min += a.minutes || 0; by.set(k, o); });
  const top = [...by.values()].sort((a, b) => b.c - a.c).slice(0, 8), loved = [...by.values()].filter(o => o.c >= 3).sort((a, b) => xpAvg(b.r) - xpAvg(a.r)).slice(0, 5);
  const days = xpDays().filter(r => r.day.startsWith(y) && r.wake), sleep = xpAvg(days.filter(r => r.sleepMin != null).map(r => r.sleepMin));
  const wake = xpAvg(days.map(r => { const d = new Date(r.wake); return d.getHours() * 60 + d.getMinutes(); }));
  const hs = xpAllHabits().map(h => { let c = 0; const recs = new Map(xpDays().map(r => [r.day, r])); for (let k = y + '-01-01'; k <= xpToday() && k.startsWith(y); k = xpShift(k, 1)) if (h.f(recs.get(k) || {}, k)) c++; return {h, c, s: xpStreaks(h), tn: xpTone(h)}; }).filter(o => o.c);
  const hrs = acts.reduce((s, a) => s + (a.what === 'sleep' ? 0 : a.minutes || 0), 0);
  return `<div class="xlday xlyear">${xpLevelNav(y, 'y')}
    <div class="xlyq${xpQcls(q)}"><small>QUALITY OF LIFE</small><b>${q != null ? q.toFixed(2) : '-'}</b><span>${acts.length} things logged, ${Math.round(hrs / 60)} hours of them${days.length ? `, ${days.length} mornings` : ''}</span></div>
    <div class="xlybars">${months.map(o => `<div class="${xpQcls(o.q).trim()}" title="${xpFmt(o.m + '-15', {month: 'long'})}: ${o.q != null ? o.q.toFixed(2) : 'nothing logged'}"><i style="height:${o.q != null ? o.q / 5 * 100 : 0}%"></i><small>${xpFmt(o.m + '-15', {month: 'narrow'})}</small></div>`).join('')}</div>
    <div class="xlstats">
      ${days.length ? `<div><h4>MORNINGS</h4><p>${sleep != null ? `Slept ${dur(Math.round(sleep))} a night on average` : ''}</p><p>Up at ${xpMinTxt(Math.round(wake))} on average</p></div>` : ''}
      ${top.length ? `<div><h4>WHAT YOU DID MOST</h4>${top.map(o => `<p>${esc(o.n)}: ${o.c} times, ${xpAvg(o.r).toFixed(1)} stars</p>`).join('')}</div>` : ''}
      ${loved.length ? `<div><h4>WHAT YOU ENJOYED MOST</h4>${loved.map(o => `<p>${esc(o.n)}: ${xpAvg(o.r).toFixed(1)} stars (${o.c} times)</p>`).join('')}</div>` : ''}
      ${hs.length ? `<div><h4>HABITS</h4>${hs.map(o => `<p class="${o.tn.learned ? (o.tn.tone > 0 ? 'good' : o.tn.tone < 0 ? 'bad' : '') : ''}">${esc(o.h.n)}: ${o.c} days, best run ${o.s.bestOn}${o.tn.learned && o.tn.tone ? (o.tn.tone > 0 ? ', good for you' : ', bad for you') : ''}${xpImp(o.h) ? '' : ' (background)'}</p>`).join('')}</div>` : ''}
    </div></div>`;
}

/* --- the timeline preview: shows (and takes you to) the next level --- */
function xpStripHtml() {
  const i = XP_LEVELS.indexOf(xpLevel), to = XP_LEVELS[xpLevel === 'year' ? 2 : xpLevel === 'day' ? 1 : i + xpDir], t = xpToday();
  let body = '';
  if (to === 'week') body = xpWeekDays(xpView).map(k => `<span class="${k === t ? 'now' : ''}${xpQcls(k <= t ? xpDayQol(k) : null)}"><small>${xpFmt(k, {weekday: 'narrow'})}</small><b>${+k.slice(8)}</b>${xpEventsOn(k).slice(0, 3).map(() => '<i></i>').join('')}</span>`).join('');
  if (to === 'month') { const s = xpMon(xpView.slice(0, 8) + '01'); body = [...Array(35)].map((_, j) => { const k = xpShift(s, j); return `<span class="${k.slice(0, 7) !== xpView.slice(0, 7) ? 'out' : ''}${k === t ? ' now' : ''}${xpQcls(k <= t ? xpDayQol(k) : null)}">${xpEventsOn(k).length ? '<i></i>' : ''}</span>`; }).join(''); }
  if (to === 'year') body = [...Array(12)].map((_, j) => { const m = `${xpView.slice(0, 4)}-${p2(j + 1)}`; return `<span class="${m === t.slice(0, 7) ? 'now' : ''}${xpQcls(xpQol(xpRatedOn(m + '-01', m + '-31')))}"><small>${xpFmt(m + '-15', {month: 'narrow'})}</small></span>`; }).join('');
  if (to === 'day') body = `<span class="wide"><b>${esc(xpDayName(xpView))}</b><small>${xpEventsOn(xpView).length} events</small></span>`;
  const name = {day: 'BACK TO THE DAY', week: 'THIS WEEK', month: xpFmt(xpView, {month: 'long'}).toUpperCase(), year: xpView.slice(0, 4) + ' IN REVIEW'}[to];
  return `<button class="xlstrip to-${to}" data-act="xllevel" data-v="${to}"><small>${name}</small><span class="xlstripb">${body}</span></button>`;
}

/* --- adding and changing an event (a sheet at the bottom) --- */
function xpEvHtml() {
  const f = xpEv, e = f.id && all.find(x => x.id === f.id);
  return `<div class="xlwiz xlsheet"><div class="xlcard">
    <h2>${e ? 'Event' : 'New event'}</h2>
    <input id="xeT" placeholder="What is it?" maxlength="80" value="${esc(f.title)}" autocomplete="off">
    ${xpTagsHtml('ev', f.types)}
    <div class="xlrow2"><label>Day<input id="xeD" type="date" value="${f.day}"></label></div>
    <div class="xlrow2"><label>Starts<input id="xeS" type="time" value="${f.s}"></label><label>Ends<input id="xeE" type="time" value="${f.e}"></label></div>
    <label class="chk"><input id="xeTent" type="checkbox"${f.tent ? ' checked' : ''}> Not set in stone</label>
    <label class="chk"><input id="xeR" type="checkbox"${f.rep ? ' checked' : ''}> Every week</label>
    <textarea id="xeN" rows="2" placeholder="Notes (private: only you see these)">${esc(f.notes || '')}</textarea>
    ${f.src === 'g' ? '' : xpGToHtml('xeC', f.gto, xpGCalName(f.gcal || xpGTarget()))}
    <details class="xlgdesc"${f.gdesc ? ' open' : ''}><summary>Description for Google Calendar</summary><textarea id="xeG" rows="2" placeholder="Shows in Google Calendar (and to anyone who can see it)">${esc(f.gdesc || '')}</textarea></details>
    ${xpEvGoalHtml(f)}
    ${e && (f.at || f.day) === xpToday() ? '<div class="xlbtns"><button class="go2" data-act="xnstart">STARTED IT JUST NOW</button></div>' : ''}
    ${e && !f.goal && (f.at || f.day) <= xpToday() ? '<div class="xlbtns"><button class="go2" data-act="xlevlog">LOG IT: I DID THIS</button></div>' : ''}
    <div class="xlbtns"><button class="go" data-act="xlevsave">SAVE</button><button class="go2" data-act="xlevx">CANCEL</button></div>
    ${e ? `<div class="xlbtns">${e.rep ? `<button class="link" data-act="xlevdel" data-v="one">Delete this one (${xpFmt(f.at, {month: 'short', day: 'numeric'})})</button><button class="link" data-act="xlevdel" data-v="all">Delete every week</button>` : '<button class="link" data-act="xlevdel" data-v="all">Delete</button>'}</div>` : ''}
  </div></div>`;
}
function xpEvOpen(id, k, min) {
  const e = id && all.find(x => x.id === id), hm = m => p2(Math.floor(m / 60) % 24) + ':' + p2(m % 60);
  xpEv = e ? {id, title: e.title, day: e.rep ? e.day : e.day, at: k || e.day, s: hm(e.start), e: hm(e.start + e.len), rep: e.rep === 'w', notes: e.notes, gdesc: e.gdesc, gto: e.gto, src: e.src, gcal: e.gcal, types: [...(e.types || [])], goal: e.goal, part: e.part, tent: !!e.tent}
    : {title: '', day: k, at: k, s: hm(min ?? 600), e: hm((min ?? 600) + 60), rep: false, notes: '', types: []};
}
function xpEvSave() {
  const title = $('xeT').value.trim(); if (!title) return $('xeT').focus();
  const day = $('xeD').value, s = xpHMmin($('xeS').value || '09:00'); let len = xpHMmin($('xeE').value || '10:00') - s; if (len <= 0) len += 1440;
  if (!day) return flash('Pick a day');
  const old = xpEv.id && all.find(x => x.id === xpEv.id);
  const e = {...(old || {id: xpId('ev'), kind: 'event', is_public: false, created: new Date().toISOString()}), title, day, start: s, len: Math.min(len, 1440), rep: $('xeR').checked ? 'w' : undefined, notes: $('xeN').value.trim() || undefined, gdesc: $('xeG').value.trim() || undefined, gto: $('xeC') ? $('xeC').value || undefined : old && old.gto, goal: xpEv.goal || (old && old.goal) || undefined, part: xpEv.part || undefined, tent: $('xeTent').checked || undefined, quests: xpEv.quests || (old && old.quests), types: xpEv.types && xpEv.types.length ? xpEv.types : undefined};
  const plan = xpEv.planId;
  xpEv = null;
  xpSave([e], `"${title}" ${old ? 'saved' : 'is on the calendar'}`).then(ok => ok && plan && xpDelete([plan], false));   // it has a time now
}

/* --- clicks --- */
document.addEventListener('click', ev => {
  if (page !== 'expro') return;
  const col = ev.target.closest('.xlcol');
  if (col && !ev.target.closest('.xlev')) {   // an empty spot on the calendar: a new event there, on the half hour
    const g = col.closest('.xlgrid'), m = +g.dataset.lo + (ev.clientY - col.getBoundingClientRect().top) / +g.dataset.px * 60;
    if (xvDragged) return; xpView = col.dataset.day; xpLevel = 'day'; xdFocus = null; renderExpro(); return;   // a tap in a day: look closer
  }
  const b = ev.target.closest('[data-act^="xl"]'); if (!b) return;
  const a = b.dataset.act, v = b.dataset.v;
  if (a === 'xllevel') { xpLevel = v; renderExpro(); }
  else if (a === 'xlgoday') { xpView = v; xpLevel = 'day'; xdFocus = null; renderExpro(); const o = document.querySelector('.xlover'); if (o) o.scrollIntoView({block: 'start'}); }
  else if (a === 'xlstep') {
    if (v === '0') xpView = xpToday();
    else if (v.endsWith('m')) { const d = new Date(xpView.slice(0, 8) + '15T12:00'); d.setMonth(d.getMonth() + (v[0] === '-' ? -1 : 1)); xpView = xpKey(d); }
    else if (v.endsWith('y')) xpView = `${+xpView.slice(0, 4) + (v[0] === '-' ? -1 : 1)}-${xpView.slice(5)}`;
    else xpView = xpShift(xpView, +v);
    renderExpro();
  }
  else if (a === 'xlev') { xpEvOpen(v, b.dataset.day); renderExpro(); }
  else if (a === 'xlevnew') xlgAt(v);
  else if (a === 'xlevx') { xpEv = null; renderExpro(); }
  else if (a === 'xlevsave') xpEvSave();
  else if (a === 'xlevdel') {
    const e = all.find(x => x.id === xpEv.id), at = xpEv.at; xpEv = null;
    if (v === 'one') xpSave([{...e, skip: [...(e.skip || []), at]}], `"${e.title}" removed on ${xpFmt(at, {month: 'short', day: 'numeric'})}`);
    else xpDelete([e.id], `"${e.title}" deleted`);
  }
});
document.addEventListener('keydown', ev => {
  if (page !== 'expro') return;
  if (ev.key === 'Escape' && xpEv) { xpEv = null; renderExpro(); }
  if (ev.key === 'Enter' && xpEv && ev.target.tagName === 'INPUT') { ev.preventDefault(); xpEvSave(); }
});

// a logged block: solid, in its tag's color, with its stars
function xpLoggedBlock(e, i, n, k, y, px) {
  const c = xpTagColor(e.a), h = Math.max(16, e.len / 60 * px - 2);
  return `<button class="xlev done${e.sleep ? ' sleep' : ''}" data-act="xledit" data-v="${e.id}" data-day="${k}" style="${c ? `background:${c};color:${ink(c)};` : ''}top:${y(e.start)}px;height:${h}px;left:${i / n * 100}%;width:${100 / n}%" title="${esc(e.title)}: ${xpMinTxt(e.start)} - ${xpMinTxt(e.start + e.len)}, ${e.a.rating || '-'} stars">
    <b>${esc(e.title)}</b><small>${xpMinTxt(e.start)}${e.len >= 45 ? ' - ' + xpMinTxt(e.start + e.len) : ''}</small>${h >= 40 && e.a.rating ? `<span class="rt xlevst">${stars(e.a.rating)}</span>` : ''}</button>`;
}
