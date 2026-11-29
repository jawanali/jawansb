/* ===== EXPRO (/expro): your private life log. Only you see it (owner only).
   You log what happens as it happens, each thing rated with stars like on EXP, and EXPRO adds it up:
   - THE MORNING: the first time you open EXPRO in a day it asks when you woke up (and how that felt), when you went to bed
     (and how you slept), whether you fell back asleep, and coffee maker / Adderall. Each answer becomes an activity.
   - ACTIVITIES are saved like EXP experiences (kind "act"), so each can be retitled, described, tagged and given photos
     in the normal EXP form. Tick EXP on one to share it there (it then shows on EXP like any experience).
   - QUALITY OF LIFE: like EXP, the average of your stars weighted by minutes (a 3-hour thing counts 90 times a 2-minute one).
     Waking up is short but matters most, so it counts as if it lasted 4 hours; exercise counts double its minutes.
     Under 2.5 for the week, month, year or all time, EXPRO says so at the top.
   - STREAKS: from your mornings: days on, days not, and how many in a row, for each habit.
   - MOOD: a day's mood is that day's quality of life; EXPRO compares days with and without each habit.
   A "day" runs from 4am to 4am, so staying up past midnight still counts as the day before.
   Light before 5pm, dark after.

   Saved items:
     act     {title, what (wake / sleep / coffee / adderall / or empty for anything else), day, start, end, minutes, rating,
              desc, types, people, places, images, onExp (shared on EXP)}
     xpday   id "xd-YYYY-MM-DD": {day, bed, wake1, fell, wake, coffee, adderall, sleepMin, acts: {sleep, wake, coffee, adderall}, skipped} */

const XP_W = {exercise: 2};   // minutes count this many times over toward quality of life (anything else: 1)
const XP_WAKE_MIN = 240;   // waking up counts as if it lasted this many minutes
const XP_OLD = ['task', 'tasktype', 'day', 'exprocfg'];   // the first EXPRO's kinds, removed once
const p2 = n => String(n).padStart(2, '0');
const xpKey = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const xpToday = () => xpKey(new Date(Date.now() - 4 * 36e5));   // days turn over at 4am
const xpShift = (k, n) => { const d = new Date(k + 'T12:00'); d.setDate(d.getDate() + n); return xpKey(d); };
const xpClock = iso => new Date(iso).toLocaleTimeString(undefined, {hour: 'numeric', minute: '2-digit'});
const xpHM = iso => { const d = new Date(iso); return p2(d.getHours()) + ':' + p2(d.getMinutes()); };
const xpAt = (k, hm) => new Date(`${k}T${hm}`).toISOString();
const xpDayName = k => k === xpToday() ? 'Today' : k === xpShift(xpToday(), -1) ? 'Yesterday' : new Date(k + 'T12:00').toLocaleDateString(undefined, {weekday: 'long', month: 'short', day: 'numeric'});
const xpId = p => p + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const xpHalf = r => Math.round(r * 2) / 2;
// your EXPRO life starts on this day: before it, nothing is asked of you or counted against you (you can still log things)
const XP_START = '2026-11-28';
const xpStart = () => (all.find(x => x.id === 'xpcfg') || {}).start || XP_START;
const xpLive = () => xpToday() >= xpStart();
// start and end times as "HH:MM": the start is kept if you set it, else it's the end minus the usual length
const xpHMadd = (hm, n) => { const m = ((xpHMmin(hm) + n) % 1440 + 1440) % 1440; return p2(Math.floor(m / 60)) + ':' + p2(m % 60); };
const xpStartOf = (f, endKey = 'end') => f.start || xpHMadd(f[endKey] || '12:00', -((+f.h || 0) * 60 + (+f.m || 0) || 30));
const xpSpanMin = (s, e) => (xpHMmin(e) - xpHMmin(s) + 1440) % 1440;   // past midnight counts as the same stretch
const exproTheme = () => { const h = new Date().getHours(); return h >= 5 && h < 17 ? 'xplight' : 'exp'; };   // app.js: the page colors (night from 5pm to 5am)

// what you did: EXPRO activities, plus EXP experiences from Nov 27 on (posting on EXP counts as doing it).
// An experience gets its EXPRO day (4am to 4am) worked out here; it isn't saved onto the public post.
const xpEntryDay = x => x.day || (x.day = xpKey(new Date(+new Date(x.start) - 4 * 36e5)));
const XP_EXP_FROM = '2026-11-27';   // the day EXP posts started counting in EXPRO
const xpActs = () => all.filter(x => x.kind === 'act' || (!x.kind && !x.draft && x.start && x.end && xpEntryDay(x) >= (xpStart() < XP_EXP_FROM ? xpStart() : XP_EXP_FROM))).flatMap(xpSessOf);
// an EXP post done in sessions (a book read over a few nights) is in EXPRO once per session, on the day and at the time it happened
const xpSessOf = x => x.kind || !(x.sessions && x.sessions.length > 1) ? [x] : x.sessions.map((s, i) => ({...x, start: s.start, end: s.end, minutes: s.minutes, sess: i, day: xpKey(new Date(+new Date(s.start) - 4 * 36e5))}));
const xpDays = () => all.filter(x => x.kind === 'xpday');
const xpDayRec = k => all.find(x => x.id === 'xd-' + k);
const xpMorning = k => { const r = xpDayRec(k); return r && (r.wake || r.skipped) ? r : null; };   // the morning's answers (a bedtime alone doesn't count)
const exproExp = () => all.filter(a => a.kind === 'act' && !a.onExp).reduce((s, a) => s + (a.minutes || 0), 0);   // app.js adds this to TOTAL EXP

let xpView = null, xpWiz = null, xpLog = null, xpCleaned = false, xpThemeT = 0;

/* --- quality of life --- */
const XP_MOOD_MIN = 30;   // a mood log counts toward quality of life as if it were a 30-minute activity
const xpWeight = a => a.kind === 'mood' ? XP_MOOD_MIN : a.what === 'wake' ? XP_WAKE_MIN : Math.max(1, a.minutes || 0) * (XP_W[a.what] || 1) * (xpPrayBonus(a) ? 2 : 1);   // minutes, like EXP (the 4th and 5th prayer of a day count double)
const xpRatedOn = (a, b) => [...xpActs(), ...all.filter(x => x.kind === 'mood')].filter(x => x.day >= a && x.day <= b);   // what counts toward quality of life: what you did, and your mood logs
const xpQol = l => { l = l.filter(a => a.rating); const w = l.reduce((s, a) => s + xpWeight(a), 0); return w ? l.reduce((s, a) => s + a.rating * xpWeight(a), 0) / w : null; };
const xpDayQol = k => xpQol([...xpDayActs(k), ...all.filter(x => x.kind === 'mood' && x.day === k)]);
function xpWindows() {
  const t = xpToday(), d = new Date(t + 'T12:00'), mon = xpShift(t, -((d.getDay() + 6) % 7));
  const inR = xpRatedOn;
  return [['Today', inR(t, t)], ['This week', inR(mon, t)], ['This month', inR(t.slice(0, 8) + '01', t)], ['This year', inR(t.slice(0, 5) + '01-01', t)], ['All time', inR('0000', '9999')]]
    .map(([n, l]) => ({n, q: xpQol(l), c: l.length}));
}

/* --- HABITS. Each one: {id, n (name), tone (a starting guess: 1 good for you, -1 bad, 0 neither), per ('d' daily, 'w' weekly,
       'm' monthly), f(record, day) -> true (did it) / false (didn't) / null (can't tell)}.
       Once there are 3+ days with it and 3+ without, EXPRO stops guessing and learns from you: if your quality of life is
       clearly higher on days you do it, it's good for you; clearly lower, bad. A run of a good habit shows green, and so does
       a run of avoiding a bad one; a run of a bad habit shows red.
       Anything you log on 2+ different days is tracked too (see xpFound). You pick which ones are important (shown as cards);
       the rest are counted quietly in the background. --- */
const XP_HABITS = [
  {id: 'sleep7', n: 'Slept 7 to 8 hours', tone: 1, f: r => r.sleepMin != null ? r.sleepMin >= 420 && r.sleepMin <= 480 : null},
  {id: 'stayed', n: 'Fell back asleep', tone: -1, f: r => r.fell ?? null},
  {id: 'up9', n: 'Up by 9am', tone: 1, f: r => r.wake ? xpHM(r.wake) <= '09:00' : null},
  {id: 'past11', n: 'Up past 11am', tone: -1, f: r => r.wake ? xpHM(r.wake) > '11:00' : null},
  {id: 'coffee', n: 'Coffee maker', tone: 0, f: r => r.coffee ?? null},
  {id: 'adderall', n: 'Adderall', tone: 0, f: r => r.adderall ?? null}
];
const xpCfg = () => all.find(x => x.id === 'xpcfg') || {id: 'xpcfg', kind: 'xpcfg', is_public: false, imp: {}};
const xpImp = h => { const v = xpCfg().imp[h.id]; return v != null ? v : !h.found; };   // built-in ones start important; found ones start in the background
const xpPeriod = (k, per) => per === 'w' ? xpShift(k, -((new Date(k + 'T12:00').getDay() + 6) % 7)) : per === 'm' ? k.slice(0, 7) : k;
const XP_PER = {d: ['day', 'days'], w: ['week', 'weeks'], m: ['month', 'months']};
let xpStreakMemo = new Map();
function xpStreaks(h) {
  if (xpStreakMemo.has(h.id)) return xpStreakMemo.get(h.id);
  const recs = new Map(xpDays().filter(r => !r.skipped).map(r => [r.day, r])), keys = [...new Set([...recs.keys(), ...xpActs().map(a => a.day)])].sort();
  const s = {on: 0, not: 0, runOn: 0, runNot: 0, bestOn: 0, bestNot: 0, qOn: [], qNot: [], days: 0, per: h.per || 'd'};
  const per = new Map(), t = xpToday();   // period -> did it at least once (true) / known days without it (false)
  if (keys.length) for (let k = keys[0] < xpStart() ? xpStart() : keys[0]; k <= t; k = xpShift(k, 1)) {   // nothing counts before your start day
    const v = h.f(recs.get(k) || {}, k), p = xpPeriod(k, s.per);
    if (v == null) { if (s.per === 'd' && k !== t) per.set(p, null); continue; }
    if (v) s.days++;
    per.set(p, per.get(p) || v);
    const q = xpDayQol(k); if (q != null) (v ? s.qOn : s.qNot).push(q);
  }
  for (const [p, v] of per) {   // runs, counted in the habit's own period (the current one doesn't break a run until it's over)
    if (v == null || (v === false && p === xpPeriod(t, s.per))) { if (p !== xpPeriod(t, s.per)) s.runOn = s.runNot = 0; continue; }
    if (v) { s.on++; s.runOn++; s.runNot = 0; s.bestOn = Math.max(s.bestOn, s.runOn); }
    else { s.not++; s.runNot++; s.runOn = 0; s.bestNot = Math.max(s.bestNot, s.runNot); }
  }
  xpStreakMemo.set(h.id, s); return s;
}
function xpTone(h) {   // good or bad for you: learned from your days once there's enough, else the starting guess
  const s = xpStreaks(h), a = xpAvg(s.qOn), b = xpAvg(s.qNot);
  if (s.qOn.length >= 3 && s.qNot.length >= 3) return {tone: a - b >= .25 ? 1 : a - b <= -.25 ? -1 : 0, learned: true, a, b};
  return {tone: h.tone || 0, learned: false, a, b};
}
const xpAvg = l => l.length ? l.reduce((a, b) => a + b, 0) / l.length : null;

/* --- the page --- */
function renderExpro() {
  const el = $('pgExpro'); if (!el) return;
  if (!owner) { el.innerHTML = loaded ? '<p class="mute">Log in to use EXPRO.</p>' : ''; return; }
  if (!loaded) return;
  xpCleanup(); xpGOnRender(); xpIdx = null; xpStreakMemo = new Map(); xpPatMemo = null; xpTitleMemo = null;
  clearInterval(xpThemeT); xpThemeT = setInterval(() => { if (page === 'expro' && document.documentElement.dataset.page !== exproTheme()) render(); }, 60e3);
  const t = xpToday(); xpView = xpView || t;
  const rec = xpMorning(t);
  if (!rec && !xpWiz && xpLive() && new Date().getHours() >= 4 && !xpWizSeen[t]) { xpWizSeen[t] = 1; xpWizOpen(); }   // first time today: good morning
  const w = xpWindows(), low = w.filter(x => x.q != null && x.q < 2.5 && x.n !== 'Today'), alerts = xpAlerts();
  const acts = xpActs().filter(a => a.day === xpView).sort((a, b) => (a.start || '').localeCompare(b.start || ''));
  const dq = xpDayQol(xpView), vr = xpMorning(xpView);
  const qolHtml = `<div class="xlqol"><h4 class="xlqh">QUALITY OF LIFE</h4>${w.map(x => `<div class="${x.q != null && x.q < 2.5 ? 'bad' : ''}"><small>${x.n.toUpperCase()}</small><b>${x.q != null ? x.q.toFixed(2) : '-'}</b></div>`).join('')}<button class="link xlmoodtog" data-act="xlmoodstats">${xpCfg().showMood ? 'Hide' : 'Show'} mood stats</button>${xpCfg().showMood ? xpMoodBoxHtml() : ''}</div>`;
  const dayCard = `<div class="xlday">
      <div class="xlnav"><button class="ib" data-act="xlday" data-v="-1" aria-label="Day before">&larr;</button><b>${esc(xpDayName(xpView))}</b><button class="ib" data-act="xlday" data-v="1" aria-label="Day after">&rarr;</button>${xpView !== t ? '<button class="link" data-act="xlday" data-v="0">Today</button>' : ''}${(m => m != null ? `<span class="xldm" title="This day's average mood">mood ${m.toFixed(1)}</span>` : '')(xpDayMood(xpView))}<span class="xldq" title="This day's quality of life">${dq != null ? dq.toFixed(2) : ''}</span></div>
      ${vr && !vr.skipped ? `<p class="mute xlmeta">${[vr.sleepMin != null ? 'Slept ' + dur(vr.sleepMin) : '', vr.wake ? 'up ' + xpClock(vr.wake) : '', vr.fell ? 'fell back asleep' : ''].filter(Boolean).join(', ')} <button class="link" data-act="xlwiz" data-v="${xpView}">Redo morning</button></p>` : xpView !== t && xpView < t ? `<p class="mute xlmeta">No morning logged. <button class="link" data-act="xlwiz" data-v="${xpView}">Log it</button></p>` : ''}
      ${xpView > t ? '<p class="mute">Nothing to log yet: this day hasn\'t happened.</p>' : `<ul class="xllist">${[...acts.map(a => [a.start || '', xpRow(a)]), ...xpMoods().filter(m => m.day === xpView).map(m => [m.at, xpMoodRow(m)])].sort((a, b) => a[0].localeCompare(b[0])).map(x => x[1]).join('') || '<li class="mute xlnone">Nothing logged yet.</li>'}</ul>
      ${xpLog ? xpLogForm() : `${xpQuickHtml()}${xpForm ? '' : `<div class="xlbtns"><button class="go" data-act="xllog">+ LOG SOMETHING ELSE</button><button class="go2 xlmoodbtn" data-act="xlmood"${xpMoodBtnStyle()}>LOG MOOD</button>${xpView === t && (new Date().getHours() >= 17 || new Date().getHours() < 4) ? '<button class="go2 xlbedbtn" data-act="xlbed">GOING TO BED</button>' : ''}</div>`}`}`}
    </div>`;
  const overview = `<div class="xlover"><div class="xltabs">${[['day', 'Day'], ['week', 'Week'], ['month', 'Month'], ['year', 'Year']].map(([l, n]) => `<button class="tag${xpLevel === l ? ' on' : ''}" data-act="xllevel" data-v="${l}">${n}</button>`).join('')}</div>
    ${xpLevel === 'day' ? xpSchedHtml(xpView) : xpLevel === 'week' ? xpPlotHtml() + xpWeekHtml() : xpLevel === 'month' ? xpMonthHtml() : xpYearHtml()}</div>`;
  // three columns on a wide screen: coming up | to do, today, the calendar | quality of life, streaks, numbers.
  // On a phone they stack: the middle first, then coming up, then the right side
  el.innerHTML = `<div class="xl xl3">
    <aside class="xlleft">${xpComingHtml()}</aside>
    <div class="xlmid">
      ${xpFindHtml()}
      ${low.length ? `<div class="xlwarn"><b>Quality of life is under 2.5</b> ${low.map(x => `${x.n.toLowerCase()}: ${x.q.toFixed(2)}`).join(', ')}</div>` : ''}
      ${alerts.map(x => `<div class="xlwarn"><b>${esc(x)}</b></div>`).join('')}
      ${!rec && xpLive() ? `<button class="go xlmorning" data-act="xlwiz">GOOD MORNING: LOG YOUR WAKE-UP</button>` : ''}
      ${xtBarHtml()}
      ${xpView === t ? xpTodoHtml() : xpView > t ? xpPlannedHtml(xpView) : ''}
      ${dayCard}
      ${overview}
    </div>
    <aside class="xlright">${qolHtml}${xpTagStats()}${xpAmStats()}${xpProcStats()}${xpStreaksHtml()}<button class="link xqlink" data-act="xqopen">${all.some(x => x.kind === 'quest') ? 'Quests: the move' : 'Preview the move to Quests'}</button></aside>
  </div>
  ${xpEv ? xpEvHtml() : ''}
  ${xpGoal ? xpGoalHtml() : ''}
  ${xpSug ? xpSugHtml() : ''}
  ${xpLater ? xpLaterHtml() : ''}
  ${xpGPick ? xpGPickHtml() : ''}
  ${xpThing ? xpThingHtml() : ''}
  ${xpMoodF ? xpMoodHtml() : ''}
  ${xqShow ? xqPreviewHtml() : ''}
  ${xtSheetsHtml()}
  ${xpWiz ? xpWizHtml() : xpBed ? xpBedHtml() : ''}`;
  if (xpLog) setTimeout(() => $('xlT') && !$('xlT').value && $('xlT').focus({preventScroll: true}));
}
const xpWizSeen = {};
function xpRow(a) {
  const tm = a.start ? xpClock(a.start) : '';
  return `<li class="xlrow" data-act="xledit" data-v="${a.id}">
    <span class="xltm">${tm}</span>
    <span class="xlti"><b>${esc(a.title)}</b>${xpPrayBonus(a) ? '<em class="xl2x" title="4th and 5th prayers count double">2x</em>' : ''}${a.sess != null ? `<small>session ${a.sess + 1} of ${a.sessions.length}, ${dur(a.minutes)}</small>` : a.minutes > 1 ? `<small>${dur(a.minutes)}</small>` : ''}${(l => l.length ? `<span class="xltagrow">${xpChips(l)}</span>` : '')(tagsOf(a, 'types').filter(t => !XP_AUTO_TAGS.includes(key(t))))}</span>
    <span class="rt xlst">${stars(a.rating || 0)}${(i => i ? `<small class="xlinfo">${i}</small>` : '')(xpInfoTxt(a.title))}</span>
    <label class="xlexp" data-act="xlnop"><input type="checkbox" data-xexp="${a.id}"${a.onExp || !a.kind ? ' checked' : ''}${!a.kind ? ' disabled title="Posted on EXP"' : ''}>EXP</label></li>`;
}
function xpHabit(h) {
  const s = xpStreaks(h), [one, many] = XP_PER[s.per], pl = n => `${n} ${n > 1 ? many : one}`, tn = xpTone(h);
  const cur = s.runOn ? `${pl(s.runOn)} in a row` : s.runNot ? `${pl(s.runNot)} without` : '-';
  const good = tn.tone > 0 ? s.runOn > 0 : tn.tone < 0 ? s.runNot > 0 : null, cls = good == null || !(s.runOn || s.runNot) ? '' : good ? ' good' : ' bad';
  const why = tn.learned ? `${tn.tone > 0 ? 'Good for you' : tn.tone < 0 ? 'Bad for you' : 'No clear effect'}: ${tn.a.toFixed(2)} on days with it, ${tn.b.toFixed(2)} without` : tn.tone ? (tn.tone > 0 ? 'Probably good for you' : 'Probably bad for you') : '';
  return `<div class="xlhab${cls}"><b>${esc(h.n)}</b><em>${cur}</em>
    <span class="xlonoff"><span>${s.per === 'd' ? 'Days' : s.per === 'w' ? 'Weeks' : 'Months'} On <b>${s.on}</b></span><span>${s.per === 'd' ? 'Days' : s.per === 'w' ? 'Weeks' : 'Months'} Off <b>${s.not}</b></span></span>
    <span>Highest streak: ${s.bestOn}${h.found ? `. ${s.days} times` : ''}</span>
    ${why ? `<span class="xlwhy">${why}</span>` : ''}
    <button class="link xlpin" data-act="xlimp" data-v="${esc(h.id)}" data-on="0">Move to background</button></div>`;
}
function xpStreaksHtml() {
  const hs = xpAllHabits(), imp = hs.filter(xpImp), bg = hs.filter(h => !xpImp(h)), ask = xpAsk(hs), hid = xpCfg().hideStreaks;
  const head = `<div class="xlhrow"><h3 class="xlh">STREAKS</h3><button class="link" data-act="xlstreaktog">${hid ? 'Show' : 'Hide'}</button></div>`;
  if (hid) return head;   // folded away (remembered on every device)
  return `${head}
    ${ask ? `<div class="xlask"><p>You've done <b>${esc(ask.h.n)}</b> on ${ask.n} of the last 14 days. Keep it as an important streak?</p>
      <div class="xlbtns"><button class="go" data-act="xlimp" data-v="${esc(ask.h.id)}" data-on="1">YES</button><button class="go2" data-act="xlimp" data-v="${esc(ask.h.id)}" data-on="0">NO, TRACK IT QUIETLY</button></div></div>` : ''}
    <div class="xlstreaks">${imp.map(xpHabit).join('') || '<p class="mute">None picked.</p>'}</div>
    ${bg.length ? `<button class="link xlbgt" data-act="xlbg">${xpShowBg ? 'Hide' : 'Show'} background streaks (${bg.length})</button>
      ${xpShowBg ? `<ul class="xlbg">${bg.map(h => { const s = xpStreaks(h), tn = xpTone(h), [one, many] = XP_PER[s.per];
        return `<li><span>${esc(h.n)}</span><small class="${tn.tone > 0 ? 'good' : tn.tone < 0 ? 'bad' : ''}">${s.runOn ? `${s.runOn} ${s.runOn > 1 ? many : one} in a row` : s.runNot ? `${s.runNot} ${s.runNot > 1 ? many : one} without` : ''}${tn.learned ? (tn.tone > 0 ? ', good for you' : tn.tone < 0 ? ', bad for you' : '') : ''}</small><button class="link" data-act="xlimp" data-v="${esc(h.id)}" data-on="1">Make important</button></li>`; }).join('')}</ul>` : ''}` : ''}`;
}
let xpShowBg = false;
// anything you've logged on 2+ different days becomes a habit, counted per day, week or month depending on how often you do it
function xpFound() {
  const m = new Map(), add = (id, n, day) => { const o = m.get(id) || {id, n, days: new Set()}; o.n = n; o.days.add(day); m.set(id, o); };
  const sorted = [...xpActs()].sort((a, b) => (a.start || '').localeCompare(b.start || ''));
  for (const a of sorted) {
    if (!a.what && !xpIsPrayer(a)) add('t:' + key(a.title), a.title, a.day);   // prayers have their own streak (expro-am.js)
    if (a.what !== 'procrast') tagsOf(a, 'types').filter(t => !XP_AUTO_TAGS.includes(key(t))).forEach(t => add('tag:' + key(t), t + ' (tag)', a.day));   // a tag you use often is a habit too
    else if (a.what === 'exercise' && a.x && a.x.kind) add('x:' + a.x.kind, {run: 'Running', swim: 'Swimming', lift: 'Lifting', bike: 'Biking'}[a.x.kind], a.day);
    else if (['breakfast', 'family', 'outfit'].includes(a.what)) add('w:' + a.what, {breakfast: 'Ate', family: 'Time with family', outfit: 'Logged an outfit'}[a.what], a.day);
  }
  return [...m.values()].filter(o => o.days.size >= 2).map(o => {
    const l = [...o.days].sort(), gap = (new Date(l[l.length - 1] + 'T12:00') - new Date(l[0] + 'T12:00')) / 864e5 / (l.length - 1);
    const per = gap <= 1.6 ? 'd' : gap <= 9 ? 'w' : 'm';
    return {id: o.id, n: o.n, found: true, tone: 0, per, days: o.days, f: (r, k) => o.days.has(k) ? true : per === 'd' && (k === xpToday() || !xpUsedDay(k)) ? null : false};
  });
}
const xpAllHabits = () => [...XP_HABITS, ...xpFound().filter(f => !XP_HABITS.some(h => h.id === f.id))];
function xpAsk(hs) {   // the first regular thing you haven't decided about yet
  const imp = xpCfg().imp, from = xpShift(xpToday(), -13);
  for (const h of hs) if (h.found && imp[h.id] == null) { const n = [...h.days].filter(k => k >= from).length; if (n >= 3) return {h, n}; }
  return null;
}

/* --- logging anything --- */
function xpLogForm() {
  const f = xpLog;
  return `<div class="xlform">${f.goal ? `<h4 class="xlqh">WORK ON A GOAL</h4>` : ''}
    <div class="xlTwrap"><input id="xlT" placeholder="What did you do?" maxlength="80" autocomplete="off" value="${esc(f.title || '')}"></div>
    ${f.dym ? (o => `<div class="xldym">Did you mean <b>${esc(o.t)}</b>? <button class="go2" data-act="xldym" data-v="${esc(o.k)}">USE IT</button><button class="link" data-act="xldym" data-v="keep">No, it's something new</button></div>`)(xpTitles().find(x => x.k === f.dym) || {t: '', k: ''}) : ''}
    ${xpTagsHtml('log', f.types)}
    ${f.goal ? `<input id="xlP" placeholder="Which part? (optional, e.g. rearranging the desk)" maxlength="80" autocomplete="off" list="xlParts" value="${esc(f.part || '')}"><datalist id="xlParts">${[...new Set(xpActs().filter(a => a.goal === f.goal && a.x && a.x.part).map(a => a.x.part))].map(n => `<option value="${esc(n)}">`).join('')}</datalist>
      ${(g => g && (g.pieces || []).some(p => !p.done) ? `<div class="xltogs">${g.pieces.filter(p => !p.done).map(p => `<button class="tag${key(f.part || '') === key(p.n) ? ' on' : ''}" data-act="xlpartpick" data-v="${esc(p.n)}">${esc(p.n)}</button>`).join('')}</div>` : '')(all.find(x => x.id === f.goal))}
      <label class="chk xlpdone"><input type="checkbox" id="xlPD"${f.pieceDone ? ' checked' : ''}> This piece is done</label>` : ''}
    <div class="xlrow2"><label>Start<input id="xlS" type="time" value="${xpStartOf(f)}"></label><label>End<input id="xlE" type="time" value="${f.end}"></label></div>
    <small class="mute xldur" id="xlDur">${dur(xpSpanMin(xpStartOf(f), f.end))}</small>
    <label>How was it?</label>${xpStarPick('log', f.rating)}
    ${xpExtrasHtml('xl', f)}
    <div class="xlbtns"><button class="go" data-act="xllogsave">SAVE</button><button class="link" data-act="xllogx">Cancel</button></div></div>`;
}
const xpStarPick = (k, r) => `<div class="pk xlpk" data-xstar="${k}">${stars(r || 0)}<b>${r ? r + ' / 5' : ''}</b></div>`;
function xpLogSave(more) {
  const title = $('xlT').value.trim(); if (!title) { $('xlT').focus(); return; }
  const m = xpSpanMin($('xlS').value || '00:00', $('xlE').value || '00:00'); if (!(m > 0)) { flash('The end has to be after the start'); $('xlE').focus(); return; }
  if (!xpLog.rating && !more) { flash('Pick a star rating'); return; }
  let end = new Date(`${xpView === xpToday() ? xpKey(new Date()) : xpView}T${$('xlE').value || '12:00'}`);
  if (end - Date.now() > 3 * 36e5) end = new Date(+end - 864e5);   // after midnight, "11:30pm" means last night
  const start = new Date(end - m * 6e4);
  if (!xpLog.newOk && !xpLog.goal) { const n = xpNear(title); if (n) { xpLog.title = title; xpLog.dym = n.k; renderExpro(); return; } }   // a typo of something you've logged before?
  const part = xpLog.goal && $('xlP') ? $('xlP').value.trim() : '';   // a part of a goal: "Clean my room: rearranging the desk"
  const prev = [...xpActs()].reverse().find(a => key(a.title) === key(title));   // the same thing again: same tags
  const a = {id: xpId('a'), kind: 'act', is_public: false, title: part ? `${title}: ${part}` : title, x: part ? {part} : undefined, day: xpView, start: start.toISOString(), end: end.toISOString(), minutes: m, rating: xpLog.rating,
    types: xpLog.types || (prev ? prev.types : []), people: prev ? prev.people : [], places: prev ? prev.places : [], goal: xpLog.goal, ev: xpLog.ev, created: new Date().toISOString(), ...xpExtras(xpLog)};
  if (xpLog.quests && key(xpLog.qt) === key(title)) Object.assign(a, xpLog.as, {quests: xpLog.quests});   // logged from a tag: filed where you tapped
  const saves = [a], g = part && xpLog.goal && all.find(x => x.id === xpLog.goal), done = $('xlPD') && $('xlPD').checked;
  if (g) {   // the piece: added if it's new, checked off if you said it's done
    const l = g.pieces || [], has = l.some(p => key(p.n) === key(part));
    const nl = has ? l.map(p => key(p.n) === key(part) && done ? {...p, done: xpToday()} : p) : [...l, {id: xpId('pc'), n: part, done: done ? xpToday() : undefined}];
    saves.push({...g, pieces: nl});
  }
  xpLog = null;
  if (more) { if (saves.length > 1) xpSave([saves[1]]); return xpToExp(a); }
  xpSave(saves, `Logged "${a.title}"${done && part ? ', piece done' : ''}${a.onExp ? ' and shared on EXP' : ''}`);
}

/* --- the morning check-in --- */
function xpWizOpen(k = xpToday()) {
  const r = xpDayRec(k), A = id => id && all.find(x => x.id === id), acts = (r && r.acts) || {};
  const nextBed = xpDayRec(k) && xpDayRec(k).bed;
  xpWiz = {k, step: 0,
    wake: r && r.wake1 ? xpHM(r.wake1) : xpHM(new Date().toISOString()), wakeR: r ? r.wakeR1 || 0 : 0,
    bed: nextBed ? xpHM(nextBed) : '23:30', bedSet: !!nextBed, sleepR: A(acts.sleep) ? A(acts.sleep).rating : 0,
    fell: r ? r.fell ?? null : null, wake2: r && r.fell ? xpHM(r.wake) : '', back: r && r.back ? xpHM(r.back) : '', wake2R: r ? r.wakeR2 || 0 : 0, fellR: A(acts.fellback) ? A(acts.fellback).rating : 0,
    coffee: r ? r.coffee ?? null : null, coffeeR: A(acts.coffee) ? A(acts.coffee).rating : 0,
    adderall: r ? r.adderall ?? null : null, adderallR: A(acts.adderall) ? A(acts.adderall).rating : 0};
  if (k !== xpToday() && !r) xpWiz.wake = '08:00';
}
const xpWizNew = () => !(xpWiz && xpMorning(xpWiz.k));
const XP_STEPS = ['wake', 'bed', 'fell', 'coffee', 'adderall', 'done'];
const xpYN = (k, v) => `<div class="xlyn"><button class="tag${v === true ? ' on' : ''}" data-act="xlyn" data-k="${k}" data-v="1">Yes</button><button class="tag${v === false ? ' on' : ''}" data-act="xlyn" data-k="${k}" data-v="0">No</button></div>`;
function xpWizHtml() {
  const w = xpWiz, s = XP_STEPS[w.step], today = w.k === xpToday();
  const body = {
    wake: `<h2>${today ? 'What time did you wake up this morning?' : `What time did you wake up, ${esc(xpDayName(w.k))}?`}</h2><input type="time" id="xwWake" value="${w.wake}">
      <label>How did it feel?</label>${xpStarPick('wakeR', w.wakeR)}`,
    bed: `<h2>When did you go to bed?</h2>${w.bedSet ? '<p class="mute">You logged it last night. Change it if it was off.</p>' : ''}<input type="time" id="xwBed" value="${w.bed}">
      <label>How did you sleep?</label>${xpStarPick('sleepR', w.sleepR)}`,
    fell: `<h2>Did you fall back asleep?</h2>${xpYN('fell', w.fell)}
      ${w.fell ? `<label>When did you fall back asleep?</label><input type="time" id="xwBack" value="${w.back || w.wake}">
        <label>When did you finally get up?</label><input type="time" id="xwWake2" value="${w.wake2 || w.wake}">
        <label>How did it feel when you finally got up?</label>${xpStarPick('wake2R', w.wake2R)}
        <label>How do you feel about falling back asleep?</label>${xpStarPick('fellR', w.fellR)}` : ''}`,
    coffee: `<h2>Coffee maker?</h2>${xpYN('coffee', w.coffee)}${w.coffee ? `<label>How was the coffee?</label>${xpStarPick('coffeeR', w.coffeeR)}` : ''}`,
    adderall: `<h2>Adderall?</h2>${xpYN('adderall', w.adderall)}${w.adderall ? `<label>How was it?</label>${xpStarPick('adderallR', w.adderallR)}` : ''}`,
    done: `<h2>${today ? 'Morning logged' : 'Ready'}</h2>${xpWizSummary()}${today ? xpComingHtml() : ''}`
  }[s];
  return `<div class="xlwiz"><div class="xlcard">
    <div class="xlsteps">${XP_STEPS.map((x, i) => `<i class="${i <= w.step ? 'on' : ''}"></i>`).join('')}</div>
    ${body}
    <div class="xlbtns">${w.step ? '<button class="go2" data-act="xlwback">BACK</button>' : ''}<button class="go" data-act="${s === 'done' ? 'xlwsave' : 'xlwnext'}">${s === 'done' ? 'SAVE' : 'NEXT'}</button></div>
    <button class="link xlskip" data-act="xlwskip">${xpWizNew() && today ? 'Not today' : 'Cancel'}</button></div></div>`;
}
function xpWizCalc() {   // the morning's times (time awake between falling back asleep doesn't count as sleep)
  const w = xpWiz, wake1 = xpAt(w.k, w.wake), wake = w.fell ? xpAt(w.k, w.wake2 || w.wake) : wake1, back = w.fell ? xpAt(w.k, w.back || w.wake) : wake1;
  const bedDay = w.bed >= '12:00' ? xpShift(w.k, -1) : w.k, bed = xpAt(bedDay, w.bed);
  return {wake1, wake, back, bed, sleepMin: Math.round(((+new Date(wake1) - +new Date(bed)) + (+new Date(wake) - +new Date(back))) / 6e4), wakeRating: w.fell ? w.wake2R : w.wakeR};
}
function xpWizSummary() {
  const w = xpWiz, c = xpWizCalc(), l = [`Slept ${dur(Math.max(0, c.sleepMin))}, ${xpClock(c.bed)} to ${xpClock(c.wake)}${w.fell ? `, awake ${xpClock(c.wake1)} to ${xpClock(c.back)}` : ''}`, ...(w.fell ? [`Fell back asleep: ${w.fellR} stars`] : []), `Woke up ${xpClock(c.wake)}: ${c.wakeRating} stars`];
  if (w.coffee) l.push(`Coffee: ${w.coffeeR} stars`); if (w.adderall) l.push(`Adderall: ${w.adderallR} stars`);
  return `<ul class="xlsum">${l.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
}
function xpWizCheck() {   // read the step's fields; say what's missing
  const w = xpWiz, s = XP_STEPS[w.step], v = id => $(id) && $(id).value;
  if (s === 'wake') { w.wake = v('xwWake') || w.wake; if (!w.wakeR) return 'Rate how waking up felt'; }
  if (s === 'bed') { w.bed = v('xwBed') || w.bed; if (!w.sleepR) return 'Rate how you slept'; const c = xpWizCalc(); if (c.sleepMin <= 0 || c.sleepMin > 20 * 60) return 'That bedtime doesn\'t fit before waking up'; }
  if (s === 'fell') { if (w.fell == null) return 'Yes or no?'; if (w.fell) { w.back = v('xwBack') || w.back || w.wake; w.wake2 = v('xwWake2') || w.wake2 || w.wake; if (w.back < w.wake) return 'Falling back asleep has to be after you first woke'; if (w.wake2 <= w.back) return 'Getting up has to be after you fell back asleep'; if (!w.wake2R) return 'Rate how it felt when you finally got up'; if (!w.fellR) return 'Rate how you feel about falling back asleep'; } }
  if (s === 'coffee') { if (w.coffee == null) return 'Yes or no?'; if (w.coffee && !w.coffeeR) return 'Rate the coffee'; }
  if (s === 'adderall') { if (w.adderall == null) return 'Yes or no?'; if (w.adderall && !w.adderallR) return 'Rate it'; }
  return '';
}
function xpWizSave() {
  const w = xpWiz, c = xpWizCalc(), old = xpDayRec(w.k), ids = {...((old && old.acts) || {})}, saves = [], gone = [];
  const at = (iso, n) => new Date(+new Date(iso) + n * 6e4).toISOString(), mk = (what, o) => {
    const prev = ids[what] && all.find(x => x.id === ids[what]);
    const a = {...(prev || {id: xpId('a'), kind: 'act', is_public: false, created: new Date().toISOString(), types: o.types}), ...o, what, day: w.k, minutes: Math.max(1, Math.round((new Date(o.end) - new Date(o.start)) / 6e4))};
    if (prev && prev.title !== o.title && prev.title) a.title = prev.title;   // keep a title you changed yourself
    ids[what] = a.id; saves.push(a);
  };
  mk('sleep', {title: 'Sleep', start: c.bed, end: c.wake1, rating: w.sleepR, types: ['Sleep'], ...(w.fell ? {desc: `Fell back asleep after waking at ${xpClock(c.wake1)}, got up at ${xpClock(c.wake)}.`} : {})});
  mk('wake', {title: 'Woke Up', start: c.wake, end: at(c.wake, 1), rating: c.wakeRating, types: ['Morning'], ...(w.fell ? {desc: `First woke at ${xpClock(c.wake1)} (${w.wakeR} stars), fell back asleep at ${xpClock(c.back)}, got up at ${xpClock(c.wake)} (${w.wake2R} stars).`} : {})});
  if (w.fell) mk('fellback', {title: 'Fell back asleep', start: c.back, end: c.wake, rating: w.fellR, types: ['Sleep']});
  else if (ids.fellback) { gone.push(ids.fellback); delete ids.fellback; }
  for (const k of ['coffee', 'adderall']) {
    if (w[k]) mk(k, {title: k === 'coffee' ? 'Coffee' : 'Adderall', start: c.wake, end: at(c.wake, 1), rating: w[k + 'R'], types: ['Morning']});
    else if (ids[k]) { gone.push(ids[k]); delete ids[k]; }
  }
  saves.push({id: 'xd-' + w.k, kind: 'xpday', is_public: false, day: w.k, skipped: undefined, bed: c.bed, wake1: c.wake1, wake: c.wake, wakeR1: w.wakeR, wakeR2: w.fell ? w.wake2R : undefined, back: w.fell ? c.back : undefined,
    fell: !!w.fell, coffee: !!w.coffee, adderall: !!w.adderall, sleepMin: c.sleepMin, acts: ids});
  xpWiz = null; xpView = w.k;
  xpSave(saves, w.k === xpToday() ? 'Morning logged' : `Morning of ${xpDayName(w.k)} logged`).then(ok => ok && gone.length && xpDelete(gone, false));
}

/* --- saving --- */
let xpQ = Promise.resolve();
async function xpSave(l, msg) {
  l.forEach(o => { const i = all.findIndex(x => x.id === o.id); if (i < 0) all.push(o); else all[i] = o; });
  render();
  const go = xpQ.then(() => sb.from('items').upsert(l.map(row))); xpQ = go.catch(() => {});   // one save at a time, in order
  const {error} = await go;
  if (error) { flash('Save failed: ' + error.message); load(); return false; }
  if (msg) flash(msg);
  return true;
}
async function xpDelete(ids, msg) {   // msg false: no message and no Undo (a deletion EXPRO does by itself)
  const copies = all.filter(x => ids.includes(x.id));
  all = all.filter(x => !ids.includes(x.id)); render();
  const {error} = await sb.from('items').delete().in('id', ids);
  if (error) { flash('Delete failed: ' + error.message); load(); }
  else if (msg !== false && copies.length) flash(msg || `Deleted ${copies.length > 1 ? copies.length + ' items' : '"' + (copies[0].title || 'it') + '"'}`, copies);
}
async function xpCleanup() {   // once: remove the first EXPRO's tasks, blocks, days and settings (you asked for a clean start)
  if (xpCleaned) return; xpCleaned = true;
  const ids = all.filter(x => XP_OLD.includes(x.kind)).map(x => x.id); if (!ids.length) return;
  for (let i = 0; i < ids.length; i += 100) {
    const {error} = await sb.from('items').delete().in('id', ids.slice(i, i + 100));
    if (error) { flash('Could not remove the old EXPRO items: ' + error.message); xpCleaned = false; return; }
  }
  all = all.filter(x => !XP_OLD.includes(x.kind));
  flash(`Removed ${ids.length} old EXPRO item${ids.length > 1 ? 's' : ''}`);
}

/* --- star picking: slide a finger or click, half stars like on EXP --- */
let xpRating = null;
function xpRateAt(ev, box) {
  const r = box.firstElementChild.getBoundingClientRect(), v = Math.min(5, Math.max(.5, Math.ceil((ev.clientX - r.left) / r.width * 10) / 2)), k = box.dataset.xstar;
  if (k === 'log') xpLog.rating = v; else if (k === 'form') xpForm.rating = v; else if (k === 'later') xpLater.rating = v; else if (k === 'mood') { xpMoodF.rating = v; xpMoodF.touched = true; } else if (k.startsWith('n:')) xpBed[k.slice(2)] = v; else xpWiz[k] = v;
  box.innerHTML = stars(v) + `<b>${v} / 5</b>`;
}
document.addEventListener('pointerdown', ev => {
  if (page !== 'expro') return;
  const box = ev.target.closest('[data-xstar]'); if (!box || !ev.target.closest('.st')) return;
  ev.preventDefault(); xpRating = box; xpRateAt(ev, box); box.setPointerCapture(ev.pointerId);
});
document.addEventListener('pointermove', ev => { if (xpRating) xpRateAt(ev, xpRating); });
document.addEventListener('pointerup', () => xpRating = null);
document.addEventListener('pointercancel', () => xpRating = null);

/* --- clicks and typing --- */
document.addEventListener('click', ev => {
  if (page !== 'expro') return;
  const b = ev.target.closest('[data-act^="xl"]'); if (!b) return;
  const a = b.dataset.act, v = b.dataset.v;
  if (a === 'xlnop') return;   // the EXP checkbox inside a row: don't open the row
  if (a === 'xlday') { xpView = v === '0' ? xpToday() : xpShift(xpView, +v); xpLog = xpForm = null; renderExpro(); }
  else if (a === 'xledit') { const o = all.find(x => x.id === v); if (o) openModal('e', o); }
  else if (a === 'xllog') { const n = new Date(); xpForm = null; xpLog = {end: p2(n.getHours()) + ':' + p2(n.getMinutes()), h: 0, m: 30, rating: 0}; renderExpro(); }
  else if (a === 'xllogx') { xpLog = null; renderExpro(); }
  else if (a === 'xllogsave') xpLogSave();
  else if (a === 'xlbed') { xpBedOpen(); renderExpro(); }   // the bedtime questions (expro-am.js); the next morning's check-in starts from the bedtime
  else if (a === 'xlimp') { const c = xpCfg(); xpSave([{...c, imp: {...c.imp, [v]: b.dataset.on === '1'}}]); }
  else if (a === 'xlstreaktog') { const c = xpCfg(); xpSave([{...c, hideStreaks: c.hideStreaks ? undefined : true}]); }
  else if (a === 'xlbg') { xpShowBg = !xpShowBg; renderExpro(); }
  else if (a === 'xlwiz') { xpWizOpen(v || xpToday()); renderExpro(); }
  else if (a === 'xlyn') { xpWizKeep(); xpWiz[b.dataset.k] = v === '1'; renderExpro(); }
  else if (a === 'xlwnext') { const e = xpWizCheck(); if (e) return flash(e); xpWiz.step++; renderExpro(); }
  else if (a === 'xlwback') { xpWizKeep(); xpWiz.step--; renderExpro(); }
  else if (a === 'xlwsave') xpWizSave();
  else if (a === 'xlwskip') {
    const k = xpWiz.k, fresh = xpWizNew(); xpWiz = null;
    if (fresh && k === xpToday()) xpSave([{...(xpDayRec(k) || {id: 'xd-' + k, kind: 'xpday', is_public: false, day: k}), skipped: true}]);   // "not today": don't ask again
    else renderExpro();
  }
});
function xpWizKeep() {   // keep what's typed when the card redraws
  const w = xpWiz; if (!w) return;
  [['xwWake', 'wake'], ['xwBed', 'bed'], ['xwBack', 'back'], ['xwWake2', 'wake2']].forEach(([id, k]) => { if ($(id) && $(id).value) w[k] = $(id).value; });
}
document.addEventListener('change', ev => {
  if (page !== 'expro') return;
  const id = ev.target.dataset.xexp; if (!id) return;
  const a = all.find(x => x.id === id); if (!a) return;
  const on = ev.target.checked;
  xpSave([{...a, onExp: on, is_public: on, num: on ? a.num || nextNum(ents()) : a.num}], on ? `"${a.title}" is on EXP` : `"${a.title}" is off EXP`);
});
document.addEventListener('input', ev => {
  if (page !== 'expro' || !xpLog) return;
  if (ev.target.id === 'xlT') { xpLog.title = ev.target.value; const prev = [...xpActs()].reverse().find(a => key(a.title) === key(ev.target.value) && a.minutes > 1); if (prev && !xpLog.touched) { xpLog.start = xpHMadd($('xlE').value, -prev.minutes); $('xlS').value = xpLog.start; $('xlDur').textContent = dur(prev.minutes); } }   // done before: same length
  if (['xlS', 'xlE'].includes(ev.target.id)) xpLog.touched = true;
  if (ev.target.id === 'xlP') xpLog.part = ev.target.value;
  if (['xlS', 'xlE'].includes(ev.target.id)) { xpLog.start = $('xlS').value; xpLog.end = $('xlE').value; $('xlDur').textContent = dur(xpSpanMin(xpLog.start, xpLog.end)); }
});
document.addEventListener('keydown', ev => {
  if (page !== 'expro') return;
  if (ev.key === 'Enter' && ev.target.closest('.xlform') && ev.target.tagName === 'INPUT') { ev.preventDefault(); xpLogSave(); }
  if (ev.key === 'Escape' && xpWiz) { xpWiz = null; renderExpro(); }
});
