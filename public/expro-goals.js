/* ===== EXPRO: goals (loads last). Two kinds, both counted in time only:
   - BY A DEADLINE: "Finish the deck: 6 hours by Friday, on Mon, Wed and Thu". What's left is shared out evenly over the days
     you picked that haven't passed. Move it to another day ("Later") and the work moves with it.
   - REGULARLY: "Guitar, 30 minutes, every day" or "3 times a week".
   - NOT SURE YET (open): "Clean my room by next week", no estimate. Log time on it, optionally naming the part you worked
     on ("rearranging the desk"); when you mark it finished, its page shows how long it took, day by day and part by part.
     It shows in TO DO on days you picked; otherwise it waits in ON THE HORIZON.
   Anything can be moved to later today or another day (see LATER below).
   Everything due today sits in TO DO at the top, with exercise and a shower from the morning. Work on a goal is logged
   like any other activity (with stars), so it counts toward quality of life and habits. Drag a TO DO item onto the
   calendar (or tap Plan) to give it a time: that makes an event linked to the goal.
   A goal: {kind "goal", title, mode 'due' | 'rep', total (minutes), due, days: [dates], each (minutes), per 'd' | 'w', times,
            done (date finished)}. Work on it: activities with goal = its id. */

let xpGoal = null, xpGrab = null;
const xpGoals = () => all.filter(x => x.kind === 'goal');
const xpWorked = (g, test = () => true) => xpActs().filter(a => a.goal === g.id && test(a)).reduce((s, a) => s + (a.minutes || 0), 0);
function xpShare(g, k = xpToday()) {   // a deadline goal on day k: {left (minutes still to do that day), share, remaining, days}
  const before = xpWorked(g, a => a.day < k), on = xpWorked(g, a => a.day === k), remStart = Math.max(0, g.total - before);
  const days = (g.days || []).filter(d => d >= k).sort(), share = days.includes(k) ? Math.ceil(remStart / days.length) : 0;
  return {share, left: Math.max(0, share - on), remaining: Math.max(0, g.total - before - on), days};
}
function xpRepDue(g, k = xpToday()) {   // a regular goal: still to do on day k?
  const on = xpWorked(g, a => a.day === k);
  if ((g.off || []).includes(k) || on >= g.each) return null;
  if (g.per === 'w') { const m = xpMon(k), n = new Set(xpActs().filter(a => a.goal === g.id && a.day >= m && a.day <= k && a.day !== k).map(a => a.day)).size; if (n >= (g.times || 1)) return null; return {left: g.each - on, note: `${n} of ${g.times || 1} this week`}; }
  return {left: g.each - on};
}
/* --- LATER: move something to a later time today or another day, as often as you like. Every push is logged as its own
       activity, "Procrastinated", with stars for how you feel about it; the more you push the same thing, the less patient
       EXPRO gets. Where things were moved to: settings.later {key: {from (day you pushed), day (moved to), at (time, if today)}}
       (key = a goal's id, or "am:exercise" / "am:shower"). --- */
const xpProcs = () => xpActs().filter(a => a.what === 'procrast');
const xpPushes = k => xpProcs().filter(a => a.x && a.x.key === k && a.day >= xpShift(xpToday(), -30)).length;
function xpLaterState(k) {   // {hidden, hound (pushed here from an earlier day), wait (later today, not yet), at, pushes}
  const l = (xpCfg().later || {})[k], t = xpToday(), n = new Date(), now = p2(n.getHours()) + ':' + p2(n.getMinutes()), pushes = xpPushes(k);
  if (!l) return {pushes};
  if (l.day > t) return {hidden: true, pushes};
  if (l.day < t) return {pushes};   // an old move that's over
  return {hound: l.from < t, wait: !!(l.at && now < l.at), at: l.at, pushes};
}
const xpAtTxt = hm => xpMinTxt(xpHMmin(hm));
// everything due today: things pushed here from another day first, things waiting until later today last
function xpTodo() {
  const t = xpToday(), out = [];
  if (!xpLive()) return out;
  const tail = st => [st.wait ? 'later at ' + xpAtTxt(st.at) : '', st.pushes ? `pushed ${st.pushes} time${st.pushes > 1 ? 's' : ''}` : ''];
  xpPending().forEach(p => out.push({id: 'am:' + p.k, key: 'am:' + p.k, n: p.n, am: p.k, hound: p.hound, wait: p.wait, pushes: p.pushes, note: tail(p).filter(Boolean).join(', ')}));
  for (const g of xpGoals().filter(g => !g.done)) {
    const st = xpLaterState(g.id); if (st.hidden) continue;
    if (g.mode === 'open') {
      if (!(g.days || []).includes(t)) continue;
      const w = xpWorked(g);
      out.push({id: g.id, key: g.id, g, n: g.title, left: 0, open: true, hound: st.hound, wait: st.wait, pushes: st.pushes, note: [w ? dur(w) + ' so far' : 'not started', g.due ? (g.due < t ? 'overdue' : 'due ' + xpFmt(g.due, {weekday: 'short', month: 'short', day: 'numeric'})) : '', ...tail(st)].filter(Boolean).join(', ')});
    } else if (g.mode === 'due') {
      const s = xpShare(g); if (!s.left) { if (s.remaining && !s.days.length) out.push({id: g.id, key: g.id, g, n: g.title, left: 0, warn: true, note: g.due < t ? 'overdue: plan more days' : 'no days planned'}); continue; }
      out.push({id: g.id, key: g.id, g, n: g.title, left: s.left, hound: st.hound, wait: st.wait, pushes: st.pushes, note: [g.due < t ? 'overdue' : g.due === t ? 'due today' : 'due ' + xpFmt(g.due, {weekday: 'short', month: 'short', day: 'numeric'}), ...tail(st)].filter(Boolean).join(', ')});
    } else {
      const r = xpRepDue(g); if (!r) continue;
      out.push({id: g.id, key: g.id, g, n: g.title, left: r.left, hound: st.hound, wait: st.wait, pushes: st.pushes, note: [r.note, ...tail(st)].filter(Boolean).join(', ')});
    }
  }
  const evs = xpEventsOn(t);
  out.forEach(i => { const e = i.g && evs.find(e => e.goal === i.g.id); if (e && !i.wait) i.note = ['planned ' + xpMinTxt(e.start), i.note].filter(Boolean).join(', '); });
  const n = v => v ? 1 : 0;
  return out.sort((a, b) => (n(b.hound) - n(a.hound)) || (n(a.wait) - n(b.wait)) || (b.pushes || 0) - (a.pushes || 0));
}
function xpTodoHtml() {
  const l = xpTodo(), gs = xpGoals().filter(g => !g.done);
  if (!xpLive()) return `<div class="xltodo"><div class="xltodoh"><h4 class="xlqh">TO DO</h4><button class="link" data-act="xlgoalnew">+ Goal</button></div>
    <p class="xlnone">Your EXPRO life starts ${xpFmt(xpStart(), {weekday: 'long', month: 'short', day: 'numeric'})}. Nothing to do today.</p></div>`;
  return `<div class="xltodo"><div class="xltodoh"><h4 class="xlqh">TO DO</h4><button class="link" data-act="xlgoalnew">+ Goal</button></div>
    ${l.map(i => `<div class="xltd${i.hound || i.pushes >= 2 ? ' hound' : ''}${i.warn ? ' warn' : ''}${i.wait ? ' wait' : ''}"${i.g && xpTagColor(i.g) && !(i.hound || i.pushes >= 2) ? ` style="border-left:4px solid ${xpTagColor(i.g)};padding-left:8px"` : ''}>
      ${i.g && (i.left || i.open) ? `<span class="xlgrab" data-goal="${i.g.id}" title="Drag onto the calendar">::</span>` : '<span class="xlgrab off"></span>'}
      <button class="xltdn" data-act="${i.g ? 'xlgoal' : 'xlform'}" data-v="${i.g ? i.g.id : i.am === 'shower' ? 'fresh' : 'exercise'}"><b>${esc(i.n)}</b><small>${[i.left ? dur(i.left) : '', i.note].filter(Boolean).join(', ')}</small></button>
      ${i.g ? (i.left || i.open ? `<button class="go2" data-act="xlgoallog" data-v="${i.g.id}">LOG</button>` : '') : `<button class="go2" data-act="xlform" data-v="${i.am === 'shower' ? 'fresh' : 'exercise'}">LOG</button>`}
      ${i.warn ? '' : `<button class="link" data-act="xllater" data-v="${esc(i.key)}">Later</button>`}
    </div>`).join('') || `<p class="mute xlnone">${gs.length ? 'Nothing left for today.' : 'No goals yet.'}</p>`}</div>`;
}
// open goals that aren't planned for today: waiting, with the time put in so far
function xpHorizonHtml() {
  const t = xpToday(), l = xpGoals().filter(g => !g.done && g.mode === 'open' && !(xpLive() && (g.days || []).includes(t)) && !(((xpCfg().later || {})[g.id] || {}).day > t))
    .sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
  if (!l.length) return '';
  return `<div class="xltodo"><h4 class="xlqh">ON THE HORIZON</h4>${l.map(g => { const w = xpWorked(g), next = (g.days || []).find(d => d > t);
    return `<div class="xltd${g.due && g.due < t ? ' warn' : ''}"${xpTagColor(g) ? ` style="border-left:4px solid ${xpTagColor(g)};padding-left:8px"` : ''}><span class="xlgrab" data-goal="${g.id}" title="Drag onto the calendar">::</span>
    <button class="xltdn" data-act="xlgoal" data-v="${g.id}"><b>${esc(g.title)}</b><small>${[w ? dur(w) + ' so far' : 'not started', g.due ? (g.due < t ? 'overdue' : 'due ' + xpFmt(g.due, {weekday: 'short', month: 'short', day: 'numeric'})) : '', next ? 'next on ' + xpFmt(next, {weekday: 'short'}) : ''].filter(Boolean).join(', ')}</small></button>
    <button class="go2" data-act="xlgoallog" data-v="${g.id}">LOG</button></div>`; }).join('')}</div>`;
}
// a goal's time, by day and by part, each as a share of the whole
function xpBreakHtml(g) {
  const l = xpActs().filter(a => a.goal === g.id); if (!l.length) return '';
  const tot = l.reduce((s, a) => s + (a.minutes || 0), 0), group = f => { const m = new Map(); l.forEach(a => { const k = f(a); m.set(k, (m.get(k) || 0) + (a.minutes || 0)); }); return [...m.entries()]; };
  const days = group(a => a.day).sort((a, b) => a[0].localeCompare(b[0])), parts = group(a => (a.x && a.x.part) || 'General').sort((a, b) => b[1] - a[1]);
  const bars = (rows, lbl) => rows.map(([k, m]) => `<div class="xlbar"><span>${esc(lbl(k))}</span><i><u style="width:${m / tot * 100}%"></u></i><b>${dur(m)}, ${Math.round(m / tot * 100)}%</b></div>`).join('');
  const first = days[0][0], last = days[days.length - 1][0];
  return `<div class="xlbreak"><b>${g.done ? 'Took' : 'So far'}: ${dur(tot)} over ${days.length} day${days.length > 1 ? 's' : ''}${days.length > 1 ? ` (${xpFmt(first, {month: 'short', day: 'numeric'})} to ${xpFmt(last, {month: 'short', day: 'numeric'})})` : ''}</b>
    <h4 class="xlqh">BY DAY</h4>${bars(days, k => xpFmt(k, {weekday: 'short', month: 'short', day: 'numeric'}))}
    ${parts.length > 1 ? `<h4 class="xlqh">BY PART</h4>${bars(parts, k => k)}` : ''}</div>`;
}
let xpLater = null;
function xpLaterOpen(k) {
  const i = xpTodo().find(x => x.key === k); if (!i) return;
  const n = new Date(), m = Math.min(1425, Math.ceil((n.getHours() * 60 + n.getMinutes() + 60) / 15) * 15);
  xpLater = {key: k, n: i.n, g: i.g, left: i.left || 0, pushes: i.pushes || 0, mode: m < 1380 ? 'time' : 'day', at: p2(Math.floor(m / 60)) + ':' + p2(m % 60), day: xpShift(xpToday(), 1), rating: 0, instead: ''};
}
function xpLaterHtml() {
  const f = xpLater, p = f.pushes;
  const head = !p ? 'Later' : p === 1 ? 'Again?' : p === 2 ? 'Third time.' : `${p + 1} times now.`;
  const say = !p ? '' : p === 1 ? `You already pushed ${esc(f.n)} once.` : p === 2 ? `You've pushed ${esc(f.n)} twice already. What are you doing with your time instead?` : `You keep pushing ${esc(f.n)}. Seriously, what the hell are you spending your time on?`;
  return `<div class="xlwiz xlsheet"><div class="xlcard${p >= 2 ? ' mad' : ''}">
    <h2>${head}</h2>${say ? `<p class="xlmad">${say}</p>` : ''}
    <label>Move ${esc(f.n)} to</label>${xpTogs('lmode', [['time', 'Later today'], ['day', 'Another day']], f.mode)}
    ${f.mode === 'time' ? `<input type="time" id="xlLaterAt" value="${f.at}">` : `<input type="date" id="xlLaterDay" min="${xpShift(xpToday(), 1)}" value="${f.day}">`}
    <h4 class="xlqh">NEW: YOU PROCRASTINATED</h4>
    <label>How do you feel about putting it off?</label>${xpStarPick('later', f.rating)}
    <input id="xlInstead" placeholder="What are you doing instead?" maxlength="120" value="${esc(f.instead)}" autocomplete="off">
    <div class="xlbtns"><button class="go" data-act="xllatersave">MOVE IT</button><button class="go2" data-act="xllaterx">NEVER MIND</button></div>
  </div></div>`;
}
function xpLaterKeep() { const f = xpLater; if (!f) return; if ($('xlLaterAt')) f.at = $('xlLaterAt').value || f.at; if ($('xlLaterDay')) f.day = $('xlLaterDay').value || f.day; if ($('xlInstead')) f.instead = $('xlInstead').value; }
function xpLaterSave() {
  xpLaterKeep();
  const f = xpLater, t = xpToday(), c = xpCfg(), now = new Date(), saves = [];
  if (!f.rating) return flash('Rate how you feel about putting it off');
  if (f.mode === 'day' && !(f.day > t)) return flash('Pick a later day');
  const nowHM = p2(now.getHours()) + ':' + p2(now.getMinutes());
  if (f.mode === 'time' && !(f.at > nowHM)) return flash('Pick a later time');
  const to = f.mode === 'time' ? {from: t, day: t, at: f.at} : {from: t, day: f.day};
  saves.push({...c, later: {...(c.later || {}), [f.key]: to}});
  const g = f.g && all.find(x => x.id === f.g.id);
  if (g && f.mode === 'day' && g.mode !== 'rep') saves.push({...g, days: [...new Set([...(g.days || []).filter(d => d !== t), f.day])].sort()});   // the work moves with it
  if (g && f.mode === 'time' && (f.left || g.mode === 'open')) {   // later today: on the calendar at that time
    const old = xpEventsOn(t).find(e => e.goal === g.id && !e.rep && e.day === t), m = xpHMmin(f.at);
    saves.push({...(old || {id: xpId('ev'), kind: 'event', is_public: false, created: now.toISOString()}), tent: old ? old.tent : true, title: g.title, goal: g.id, day: t, start: m, len: Math.max(15, Math.min(f.left || 60, 1440 - m))});
  }
  const where = f.mode === 'time' ? 'later today at ' + xpAtTxt(f.at) : f.day === xpShift(t, 1) ? 'tomorrow' : xpFmt(f.day, {weekday: 'long', month: 'short', day: 'numeric'});
  saves.push({id: xpId('a'), kind: 'act', is_public: false, what: 'procrast', title: `Procrastinated: ${f.n}`, day: t, start: now.toISOString(), end: new Date(+now + 6e4).toISOString(), minutes: 1, rating: f.rating,
    desc: [`Moved ${f.n} to ${where}.`, f.instead.trim() ? 'Doing instead: ' + f.instead.trim() : ''].filter(Boolean).join('\n'), types: ['Procrastination'], people: [], places: [],
    x: {key: f.key, name: f.n, to: f.mode === 'time' ? f.at : f.day, min: f.left, instead: f.instead.trim() || undefined}, created: now.toISOString()});
  const p = f.pushes + 1;
  xpLater = null;
  xpSave(saves, p === 1 ? `${f.n} moved to ${where}. Procrastination logged` : p === 2 ? `${f.n} pushed twice now. Logged` : `${f.n} pushed ${p} times. This is getting bad`);
}
// procrastination numbers
function xpProcStats() {
  const l = xpProcs(); if (!l.length) return '';
  const t = xpToday(), m30 = xpShift(t, -29), wk = xpMon(t), r30 = l.filter(a => a.day >= m30);
  const done30 = xpActs().filter(a => a.day >= m30 && (a.goal || a.what === 'exercise' || (a.what === 'fresh' && ((a.x || {}).did || []).includes('shower')))).length;
  const by = new Map(); r30.forEach(a => { const n = (a.x || {}).name || a.title; by.set(n, (by.get(n) || 0) + 1); });
  const top = [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3), mins = r30.reduce((s, a) => s + ((a.x || {}).min || 0), 0);
  const insteads = r30.map(a => (a.x || {}).instead).filter(Boolean).slice(-3).reverse();
  const rate = r30.length + done30 ? Math.round(r30.length / (r30.length + done30) * 100) : 0;
  return `<div class="xlstats"><div class="xlproc"><h4>PROCRASTINATION</h4>
    <p><b>${rate}%</b> of the time you put things off instead of doing them (last 30 days)</p>
    <p>${l.filter(a => a.day >= wk).length} this week, ${r30.length} in 30 days, ${l.length} all time${mins ? `, ${dur(mins)} of work pushed` : ''}</p>
    <p>How you feel about it: ${xpAvg(l.map(a => a.rating)).toFixed(1)} stars</p>
    ${top.length ? `<p>Pushed most: ${top.map(([n, c]) => `${esc(n)} (${c})`).join(', ')}</p>` : ''}
    ${insteads.length ? `<p>Doing instead: ${insteads.map(esc).join('; ')}</p>` : ''}</div></div>`;
}
XP_HABITS.push({id: 'procrast', n: 'Procrastinated', tone: -1, f: (r, k) => xpDayActs(k).some(a => a.what === 'procrast') ? true : k === xpToday() || !xpUsedDay(k) ? null : false});

// the week level: goals you can drag onto the week
function xpPlotHtml() {
  const gs = xpGoals().filter(g => !g.done && (g.mode !== 'due' || xpShare(g).remaining));
  if (!gs.length) return '';
  return `<div class="xltodo"><h4 class="xlqh">GOALS</h4>${gs.map(g => `${(g.pieces || []).filter(p => !p.done).map(p => `<div class="xltd xlsubpiece"><span class="xlgrab" data-goal="${g.id}" data-part="${esc(p.n)}" title="Drag onto the calendar">::</span><button class="xltdn" data-act="xlgoal" data-v="${g.id}"><b>${esc(p.n)}</b><small>piece of ${esc(g.title)}</small></button></div>`).join('')}<div class="xltd"><span class="xlgrab" data-goal="${g.id}" title="Drag onto the calendar">::</span>
    <button class="xltdn" data-act="xlgoal" data-v="${g.id}"><b>${esc(g.title)}</b><small>${g.mode === 'open' ? `${xpWorked(g) ? dur(xpWorked(g)) + ' so far' : 'not started'}${g.due ? ', due ' + xpFmt(g.due, {weekday: 'short', month: 'short', day: 'numeric'}) : ''}` : g.mode === 'due' ? `${dur(xpShare(g).remaining)} left, due ${xpFmt(g.due, {weekday: 'short', month: 'short', day: 'numeric'})}` : `${dur(g.each)} ${g.per === 'w' ? `${g.times}x a week` : 'every day'}`}</small></button></div>`).join('')}</div>`;
}

/* --- a goal's sheet: new, or see and change one --- */
function xpGoalOpen(id) {
  const g = id && all.find(x => x.id === id), t = xpToday();
  xpGoal = g ? {id, title: g.title, mode: g.mode, h: Math.floor((g.mode === 'due' ? g.total : g.each) / 60), m: (g.mode === 'due' ? g.total : g.each) % 60, due: g.due || xpShift(t, 6), days: [...(g.days || [])], dueAt: g.dueAt || '', per: g.per || 'd', times: g.times || 3, types: [...(g.types || [])], pieces: (g.pieces || []).map(p => ({...p}))}
    : {title: '', mode: 'open', h: 2, m: 0, due: xpShift(xpLive() ? t : xpStart(), 6), days: [], per: 'd', times: 3, types: [], pieces: []};
  if (g) xpGoal.noDue = g.mode === 'open' && !g.due;
}
const xpGoalRange = due => { const l = []; for (let k = xpLive() ? xpToday() : xpStart(); k <= due && l.length < 62; k = xpShift(k, 1)) l.push(k); return l; };
function xpGoalHtml() {
  const f = xpGoal, g = f.id && all.find(x => x.id === f.id), tot = (+f.h || 0) * 60 + (+f.m || 0), t = xpToday();
  const range = xpGoalRange(f.due >= t ? f.due : t), picked = f.days.filter(d => d >= t), each = picked.length ? Math.ceil(Math.max(0, tot - (g ? xpWorked(g) : 0)) / picked.length) : 0;
  const worked = g ? xpWorked(g) : 0, sessions = g ? xpActs().filter(a => a.goal === g.id).sort((a, b) => b.start.localeCompare(a.start)) : [];
  return `<div class="xlwiz xlsheet"><div class="xlcard">
    <h2>${g ? 'Goal' : 'New goal'}</h2>
    <input id="xgT" placeholder="What is it?" maxlength="80" value="${esc(f.title)}" autocomplete="off">
    ${xpTagsHtml('goal', f.types)}
    ${g ? '' : xpTogs('gmode', [['open', 'Not sure yet'], ['due', 'I know how long'], ['rep', 'Regularly']], f.mode)}
    ${f.mode === 'open' ? `<div class="xlrow2"><label>Due${f.noDue ? '' : `<input type="date" data-xg="due" value="${f.due}">`}</label>${f.noDue ? '' : `<label>By (optional)<input type="time" data-xg="dueAt" value="${f.dueAt || ''}"></label>`}</div>
      <label class="chk"><input type="checkbox" id="xgNoDue"${f.noDue ? ' checked' : ''}> No due date</label>
      <label>Days you plan to work on it (optional)</label>
      <div class="xlgdays">${xpGoalRange(f.noDue ? xpShift(xpLive() ? t : xpStart(), 13) : f.due).map(k => `<button class="tag${f.days.includes(k) ? ' on' : ''}" data-act="xlgday" data-v="${k}"><small>${xpFmt(k, {weekday: 'short'})}</small>${+k.slice(8)}</button>`).join('')}</div>`
    : f.mode === 'due' ? `<label>How long will it take, all together?</label><span class="xlhm"><input type="number" min="0" inputmode="numeric" data-xg="h" value="${f.h}"><small>hours</small><input type="number" min="0" max="59" inputmode="numeric" data-xg="m" value="${f.m}"><small>minutes</small></span>
      <div class="xlrow2"><label>Due<input type="date" data-xg="due" value="${f.due}"></label><label>By (optional)<input type="time" data-xg="dueAt" value="${f.dueAt || ''}"></label></div>
      <label>Which days will you work on it?</label>
      <div class="xlgdays">${range.map(k => `<button class="tag${f.days.includes(k) ? ' on' : ''}" data-act="xlgday" data-v="${k}"><small>${xpFmt(k, {weekday: 'short'})}</small>${+k.slice(8)}</button>`).join('')}</div>
      <p class="mute">${picked.length ? `${dur(each)} on each of ${picked.length} day${picked.length > 1 ? 's' : ''}` : 'Pick at least one day'}</p>`
    : `<label>How long each time?</label><span class="xlhm"><input type="number" min="0" inputmode="numeric" data-xg="h" value="${f.h}"><small>hours</small><input type="number" min="0" max="59" inputmode="numeric" data-xg="m" value="${f.m}"><small>minutes</small></span>
      ${xpTogs('gper', [['d', 'Every day'], ['w', 'Times a week']], f.per)}${f.per === 'w' ? `<div class="xlrow2"><label>Times a week<input type="number" min="1" max="7" inputmode="numeric" data-xg="times" value="${f.times}"></label></div>` : ''}`}
    ${xpPiecesHtml(f)}
    ${g ? xpBreakHtml(g) : ''}
    ${g ? `<div class="xlgprog">${g.mode === 'due' ? `<b>${dur(worked)} done of ${dur(g.total)}</b>` : g.mode === 'rep' ? `<b>${dur(worked)} done</b>` : ''}${g.mode === 'due' ? `<i><u style="width:${Math.min(100, worked / g.total * 100)}%"></u></i>` : ''}
      ${sessions.slice(0, 5).map(a => `<small>${xpFmt(a.day, {month: 'short', day: 'numeric'})}: ${dur(a.minutes)}, ${a.rating} stars</small>`).join('')}${xpProcs().some(a => (a.x || {}).key === g.id) ? `<small>Pushed back ${xpProcs().filter(a => (a.x || {}).key === g.id).length} times in all</small>` : ''}</div>` : ''}
    <div class="xlbtns"><button class="go" data-act="xlgoalsave">SAVE</button><button class="go2" data-act="xlgoalx">CANCEL</button></div>
    ${g ? `<div class="xlbtns"><button class="link" data-act="xlgoaldone">${g.done ? 'Not finished after all' : 'Mark it finished'}</button><button class="link" data-act="xlgoaldel">Delete</button></div>` : ''}
  </div></div>`;
}
function xpGoalKeep() {   // what's typed, kept when the sheet redraws
  const f = xpGoal; if (!f || !$('xgT')) return;
  f.title = $('xgT').value;
  document.querySelectorAll('[data-xg]').forEach(e => { f[e.dataset.xg] = e.value; });
}
function xpGoalSave() {
  xpGoalKeep();
  const f = xpGoal, title = f.title.trim(), min = (+f.h || 0) * 60 + (+f.m || 0), old = f.id && all.find(x => x.id === f.id);
  if (!title) return $('xgT').focus();
  if (f.mode !== 'open' && !(min > 0)) return flash('How long?');
  if (f.mode === 'due' && !f.days.some(d => d >= xpToday())) return flash('Pick at least one day');
  const g = {...(old || {id: xpId('g'), kind: 'goal', is_public: false, created: new Date().toISOString()}), title, mode: f.mode, dueAt: f.mode !== 'rep' && !f.noDue && f.dueAt ? f.dueAt : undefined, types: f.types && f.types.length ? f.types : undefined, pieces: f.pieces && f.pieces.length ? f.pieces : undefined,
    ...(f.mode === 'open' ? {due: f.noDue ? undefined : f.due, days: [...new Set(f.days)].filter(d => f.noDue || d <= f.due).sort()} : f.mode === 'due' ? {total: min, due: f.due, days: [...new Set(f.days)].sort()} : {each: min, per: f.per, times: f.per === 'w' ? Math.max(1, Math.min(7, +f.times || 1)) : undefined})};
  xpGoal = null;
  xpSave([g], old ? `"${title}" saved` : `"${title}" added`);
}
/* --- dragging a goal onto the calendar --- */
document.addEventListener('pointerdown', ev => {
  if (page !== 'expro') return;
  const h = ev.target.closest('.xlgrab[data-goal]'); if (!h) return;
  ev.preventDefault(); xpGrab = {id: h.dataset.goal, part: h.dataset.part || '', x: ev.clientX, y: ev.clientY, moved: false};
});
document.addEventListener('pointermove', ev => {
  const g = xpGrab; if (!g) return;
  if (!g.moved && Math.hypot(ev.clientX - g.x, ev.clientY - g.y) < 5) return;
  g.moved = true;
  let gh = $('xlGhost'); if (!gh) { gh = document.createElement('div'); gh.id = 'xlGhost'; gh.className = 'xlghost'; gh.textContent = (all.find(x => x.id === g.id) || {}).title; document.body.appendChild(gh); }
  gh.style.left = ev.clientX + 10 + 'px'; gh.style.top = ev.clientY + 10 + 'px';
  document.querySelectorAll('.xlcol.drop').forEach(c => c.classList.remove('drop'));
  const under = document.elementFromPoint(ev.clientX, ev.clientY), col = under && under.closest('.xlcol'); if (col) col.classList.add('drop');
});
document.addEventListener('pointerup', ev => {
  const g = xpGrab; if (!g) return; xpGrab = null;
  const gh = $('xlGhost'); if (gh) gh.remove();
  document.querySelectorAll('.xlcol.drop').forEach(c => c.classList.remove('drop'));
  const goal = all.find(x => x.id === g.id); if (!goal) return;
  const under = g.moved && document.elementFromPoint(ev.clientX, ev.clientY), col = under && under.closest('.xlcol');
  let k = xpToday(), m = (new Date().getHours() + 1) * 60;
  if (col) { const gr = col.closest('.xlgrid'); k = col.dataset.day; m = Math.max(0, Math.round((+gr.dataset.lo + (ev.clientY - col.getBoundingClientRect().top) / +gr.dataset.px * 60) / 15) * 15); }
  else if (g.moved) return;   // dropped somewhere else: nothing
  const len = goal.mode === 'open' ? 60 : goal.mode === 'due' ? (xpShare(goal, k).share || Math.ceil(xpShare(goal, k).remaining / Math.max(1, xpShare(goal, k).days.length)) || 60) : goal.each;
  const name = g.part ? `${goal.title}: ${g.part}` : goal.title;
  if (!col) { xpEvOpen(null, k, Math.min(m, 1380)); xpEv.title = name; xpEv.goal = goal.id; xpEv.part = g.part || undefined; xpEv.tent = true; xpEv.types = goal.types || []; xpEv.e = p2(Math.floor((Math.min(m, 1380) + len) / 60) % 24) + ':' + p2((Math.min(m, 1380) + len) % 60); return renderExpro(); }   // a tap: the event sheet, filled in
  xpSave([{id: xpId('ev'), kind: 'event', is_public: false, tent: true, title: name, goal: goal.id, part: g.part || undefined, types: goal.types, day: k, start: m, len: Math.max(15, Math.min(g.part ? 60 : len, 1440 - m)), created: new Date().toISOString()}], `"${name}" planned for ${xpMinTxt(m)}`);
});

/* --- clicks and typing --- */
document.addEventListener('click', ev => {
  if (page !== 'expro') return;
  const b = ev.target.closest('[data-act^="xl"]'); if (!b) return;
  const a = b.dataset.act, v = b.dataset.v, g = v && all.find(x => x.id === v && x.kind === 'goal');
  if (a === 'xlgoalnew') { xpGoalOpen(); renderExpro(); setTimeout(() => $('xgT') && $('xgT').focus()); }
  else if (a === 'xlgoal' && g) { xpGoalOpen(g.id); renderExpro(); }
  else if (a === 'xlgoalx') { xpGoal = null; renderExpro(); }
  else if (a === 'xlgoalsave') xpGoalSave();
  else if (a === 'xltog' && xpGoal && ['gmode', 'gper'].includes(b.dataset.k)) {
    xpGoalKeep(); xpGoal[b.dataset.k === 'gmode' ? 'mode' : 'per'] = v;
    if (b.dataset.k === 'gmode') xpGoal.days = v === 'due' ? xpGoalRange(xpGoal.due) : [];   // a deadline goal starts with every day picked; the others with none
    renderExpro();
  }
  else if (a === 'xlgday' && xpGoal) { xpGoalKeep(); xpGoal.days = xpGoal.days.includes(v) ? xpGoal.days.filter(d => d !== v) : [...xpGoal.days, v]; renderExpro(); }
  else if (a === 'xllater') { xpLaterOpen(v); renderExpro(); }
  else if (a === 'xllaterx') { xpLater = null; renderExpro(); }
  else if (a === 'xllatersave') xpLaterSave();
  else if (a === 'xltog' && xpLater && b.dataset.k === 'lmode') { xpLaterKeep(); xpLater.mode = v; renderExpro(); }
  else if (a === 'xlgoallog' && g) {
    const n = new Date(), left = g.mode === 'open' ? 60 : g.mode === 'due' ? xpShare(g).left : (xpRepDue(g) || {}).left || g.each;
    xpForm = null; xpLevel = 'day'; xpView = xpToday();
    xpLog = {title: g.title, goal: g.id, types: g.types, end: p2(n.getHours()) + ':' + p2(n.getMinutes()), h: Math.floor(left / 60), m: left % 60, rating: 0, touched: true}; renderExpro(); setTimeout(() => { const f = document.querySelector('.xlform'); if (f) f.scrollIntoView({block: 'center', behavior: 'smooth'}); });
  }
  else if (a === 'xlgoaldone') { const o = all.find(x => x.id === xpGoal.id); xpGoal = null; xpSave([{...o, done: o.done ? undefined : xpToday()}], o.done ? `"${o.title}" is back on` : `"${o.title}" finished`); }
  else if (a === 'xlgoaldel') { const o = all.find(x => x.id === xpGoal.id); xpGoal = null; xpDelete([o.id]).then(() => flash(`"${o.title}" deleted`)); }
});
document.addEventListener('change', ev => {
  if (page === 'expro' && xpGoal && ev.target.id === 'xgNoDue') { xpGoalKeep(); xpGoal.noDue = ev.target.checked; renderExpro(); return; }
  if (page === 'expro' && xpGoal && ev.target.dataset.xg === 'due') {   // a new due date: the days run up to it
    xpGoalKeep(); const r = xpGoalRange(xpGoal.due); xpGoal.days = xpGoal.days.filter(d => d <= xpGoal.due); if (!xpGoal.days.some(d => d >= xpToday())) xpGoal.days = r; renderExpro();
  }
  if (page === 'expro' && xpGoal && ['h', 'm'].includes(ev.target.dataset.xg)) { xpGoalKeep(); renderExpro(); }
});
document.addEventListener('keydown', ev => { if (page === 'expro' && ev.key === 'Escape' && xpGoal) { xpGoal = null; renderExpro(); } });

/* --- PIECES: the parts of a goal, added whenever you figure them out ("assemble selects", "color"). Check one off when it's
       done; plan one on the calendar; log time on one (logging a new part adds it as a piece). A goal's look-back shows
       the time each piece took. goal.pieces = [{id, n, done (date)}]; work on a piece: activity x.part = its name. --- */
const xpPieceMin = (gid, n) => xpActs().filter(a => a.goal === gid && a.x && a.x.part && key(a.x.part) === key(n)).reduce((s, a) => s + (a.minutes || 0), 0);
function xpPiecesHtml(f) {
  const l = f.pieces || [];
  return `<label>Pieces</label><div class="xlpieces">${l.map(p => { const m = f.id ? xpPieceMin(f.id, p.n) : 0;
    return `<div class="xlpiece${p.done ? ' done' : ''}"><label class="chk"><input type="checkbox" data-xpiece="${p.id}"${p.done ? ' checked' : ''}> ${esc(p.n)}</label><small>${m ? dur(m) : ''}</small>
      ${f.id && !p.done ? `<button class="link" data-act="xlpieceplan" data-v="${p.id}">Plan</button>` : ''}<button class="xldx" data-act="xlpiecerm" data-v="${p.id}" aria-label="Remove ${esc(p.n)}">x</button></div>`; }).join('') || '<p class="mute">No pieces yet. Add them as you figure them out.</p>'}</div>
    <div class="xlrowin"><input id="xgPiece" placeholder="Add a piece (e.g. assemble selects)" maxlength="80" autocomplete="off"><button class="go2" data-act="xlpieceadd">ADD</button></div>`;
}
function xpPiecesSet(l, msg) {   // a saved goal saves its pieces right away; a new one keeps them until SAVE
  xpGoalKeep(); xpGoal.pieces = l;
  const g = xpGoal.id && all.find(x => x.id === xpGoal.id);
  if (g) xpSave([{...g, pieces: l.length ? l : undefined}], msg); else renderExpro();
}
document.addEventListener('click', ev => {
  if (page !== 'expro') return;
  const b = ev.target.closest('[data-act^="xlpiece"],[data-act^="xlev"],[data-act="xlpartpick"]'); if (!b) return;
  const a = b.dataset.act, v = b.dataset.v;
  if (a === 'xlpieceadd' && xpGoal) { const n = ($('xgPiece').value || '').trim(); if (!n) return; if ((xpGoal.pieces || []).some(p => key(p.n) === key(n))) return flash('Already a piece'); xpPiecesSet([...(xpGoal.pieces || []), {id: xpId('pc'), n}]); setTimeout(() => $('xgPiece') && $('xgPiece').focus({preventScroll: true})); }
  else if (a === 'xlpiecerm' && xpGoal) xpPiecesSet((xpGoal.pieces || []).filter(p => p.id !== v));
  else if (a === 'xlpieceplan' && xpGoal) {   // a piece onto the calendar: the event sheet, filled in
    const g = all.find(x => x.id === xpGoal.id), p = (xpGoal.pieces || []).find(x => x.id === v); if (!g || !p) return;
    const n = new Date(), m = Math.min(1380, Math.ceil((n.getHours() * 60 + n.getMinutes() + 30) / 30) * 30);
    xpGoal = null; xpEvOpen(null, xpLive() ? xpToday() : xpStart(), m); Object.assign(xpEv, {title: `${g.title}: ${p.n}`, goal: g.id, part: p.n, types: g.types || [], tent: true}); renderExpro();
  }
  else if (a === 'xlevpart' && xpEv) {   // which piece this planned time is for
    xpEvKeep(); const g = all.find(x => x.id === xpEv.goal); xpEv.part = v || undefined;
    if (g) xpEv.title = v ? `${g.title}: ${v}` : g.title; renderExpro();
  }
  else if (a === 'xlevgoal' && xpEv) { const id = xpEv.goal; xpEv = null; xpGoalOpen(id); renderExpro(); }
  else if (a === 'xlevlog' && xpEv) {   // log the time this event planned (against its goal and piece, if it has one): the log takes its place on the calendar
    xpEvKeep(); const g = all.find(x => x.id === xpEv.goal), day = xpEv.at || xpEv.day, evId = xpEv.id, title = xpEv.title, types = xpEv.types;
    if (day > xpToday()) return flash("That hasn't happened yet");
    const s = xpHMmin(xpEv.s), e = xpHMmin(xpEv.e), len = Math.max(5, (e - s + 1440) % 1440 || 60);
    const part = xpEv.part || '';
    xpEv = null; xpForm = null; xpView = day;
    xpLog = {title: g ? g.title : title, goal: g ? g.id : undefined, part: g ? part : '', types: g ? g.types : types, ev: evId, end: p2(Math.floor(e / 60) % 24) + ':' + p2(e % 60), h: Math.floor(len / 60), m: len % 60, rating: 0, touched: true};
    renderExpro(); setTimeout(() => { const f = document.querySelector('.xlform'); if (f) f.scrollIntoView({block: 'center', behavior: 'smooth'}); });
  }
  else if (a === 'xlpartpick' && xpLog) { xpLog.part = v; if ($('xlP')) $('xlP').value = v; document.querySelectorAll('[data-act="xlpartpick"]').forEach(x => x.classList.toggle('on', x.dataset.v === v)); }
});
document.addEventListener('change', ev => {
  if (page !== 'expro' || !ev.target.dataset || !ev.target.dataset.xpiece) return;
  const id = ev.target.dataset.xpiece, on = ev.target.checked;
  if (xpGoal) xpPiecesSet((xpGoal.pieces || []).map(p => p.id === id ? {...p, done: on ? xpToday() : undefined} : p), on ? 'Piece done' : undefined);
});
document.addEventListener('keydown', ev => { if (page === 'expro' && ev.key === 'Enter' && ev.target.id === 'xgPiece') { ev.preventDefault(); ev.stopPropagation(); document.querySelector('[data-act="xlpieceadd"]').click(); } }, true);
// the goal section of an event that came from a goal
function xpEvGoalHtml(f) {
  const g = f.goal && all.find(x => x.id === f.goal); if (!g) return '';
  return `<div class="xlevgoal"><small>PART OF A GOAL</small><button class="link" data-act="xlevgoal">${esc(g.title)}</button>
    ${(g.pieces || []).length ? `<div class="xltogs">${(g.pieces || []).filter(p => !p.done || key(p.n) === key(f.part || '')).map(p => `<button class="tag${key(f.part || '') === key(p.n) ? ' on' : ''}" data-act="xlevpart" data-v="${esc(p.n)}">${esc(p.n)}</button>`).join('')}<button class="tag${!f.part ? ' on' : ''}" data-act="xlevpart" data-v="">Whole goal</button></div>` : ''}
    <button class="go2" data-act="xlevlog">LOG TIME ON IT</button></div>`;
}

/* --- a day ahead: the goals you've planned for it (drag them onto that day's schedule) --- */
function xpPlanned(k) {
  const out = [], later = xpCfg().later || {};
  for (const g of xpGoals().filter(g => !g.done)) {
    if (g.mode === 'open' && (g.days || []).includes(k)) out.push({g, note: [xpWorked(g) ? dur(xpWorked(g)) + ' so far' : 'not started', g.due ? 'due ' + xpFmt(g.due, {weekday: 'short', month: 'short', day: 'numeric'}) : ''].filter(Boolean).join(', ')});
    else if (g.mode === 'due') { const s = xpShare(g, k); if (s.share) out.push({g, left: s.share, note: 'due ' + xpFmt(g.due, {weekday: 'short', month: 'short', day: 'numeric'})}); }
    else if (g.mode === 'rep') out.push({g, left: g.each, note: g.per === 'w' ? `${g.times || 1}x a week` : 'every day'});
  }
  [['am:exercise', 'Exercise'], ['am:shower', 'Shower']].forEach(([key, n]) => { if (later[key] && later[key].day === k) out.push({n, note: 'moved here'}); });
  return out;
}
function xpPlannedHtml(k) {
  const l = xpPlanned(k), evs = xpEventsOn(k);
  return `<div class="xltodo"><div class="xltodoh"><h4 class="xlqh">PLANNED FOR ${esc(xpFmt(k, {weekday: 'long', month: 'short', day: 'numeric'}).toUpperCase())}</h4><button class="link" data-act="xlgoalnew">+ Goal</button></div>
    ${l.map(i => { const e = i.g && evs.find(e => e.goal === i.g.id); return `<div class="xltd"${i.g && xpTagColor(i.g) ? ` style="border-left:4px solid ${xpTagColor(i.g)};padding-left:8px"` : ''}>
      ${i.g ? `<span class="xlgrab" data-goal="${i.g.id}" title="Drag onto the calendar">::</span>` : '<span class="xlgrab off"></span>'}
      <button class="xltdn" ${i.g ? `data-act="xlgoal" data-v="${i.g.id}"` : ''}><b>${esc(i.g ? i.g.title : i.n)}</b><small>${[i.left ? dur(i.left) : '', e ? 'planned ' + xpMinTxt(e.start) : '', i.note].filter(Boolean).join(', ')}</small></button></div>
      ${i.g ? (i.g.pieces || []).filter(p => !p.done).map(p => `<div class="xltd xlsubpiece"><span class="xlgrab" data-goal="${i.g.id}" data-part="${esc(p.n)}" title="Drag onto the calendar">::</span><button class="xltdn" data-act="xlgoal" data-v="${i.g.id}"><b>${esc(p.n)}</b><small>piece</small></button></div>`).join('') : ''}`; }).join('')
      || '<p class="mute xlnone">Nothing planned for this day yet.</p>'}</div>`;
}
