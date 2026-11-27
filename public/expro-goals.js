/* ===== EXPRO: goals (loads last). Two kinds, both counted in time only:
   - BY A DEADLINE: "Finish the deck: 6 hours by Friday, on Mon, Wed and Thu". What's left is shared out evenly over the days
     you picked that haven't passed. Push today's share to tomorrow and it's added to the days that are left (EXPRO tells you
     how much you now owe each day, and tomorrow it's marked as pushed until you work on it).
   - REGULARLY: "Guitar, 30 minutes, every day" or "3 times a week". Put it off and tomorrow it's marked as put off.
   Everything due today sits in TO DO at the top, with exercise and a shower from the morning. Work on a goal is logged
   like any other activity (with stars), so it counts toward quality of life and habits. Drag a TO DO item onto the
   calendar (or tap Plan) to give it a time: that makes an event linked to the goal.
   A goal: {kind "goal", title, mode 'due' | 'rep', total (minutes), due, days: [dates], each (minutes), per 'd' | 'w', times,
            pushed: [{from, min}], off: [days put off], done (date finished)}. Work on it: activities with goal = its id. */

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
// everything due today, in order: pushed or put off first
function xpTodo() {
  const t = xpToday(), y = xpShift(t, -1), out = [];
  xpPending().forEach(p => out.push({id: 'am:' + p.k, n: p.n, am: p.k, hound: p.hound, note: p.hound ? 'put off yesterday' : ''}));
  for (const g of xpGoals().filter(g => !g.done)) {
    if (g.mode === 'due') {
      const s = xpShare(g); if (!s.left) { if (s.remaining && !s.days.length) out.push({id: g.id, g, n: g.title, left: 0, warn: true, note: g.due < t ? 'overdue: plan more days' : 'no days planned'}); continue; }
      const p = (g.pushed || []).filter(x => x.from === y).reduce((a, x) => a + x.min, 0);
      out.push({id: g.id, g, n: g.title, left: s.left, hound: p > 0, note: [g.due < t ? 'overdue' : g.due === t ? 'due today' : 'due ' + xpFmt(g.due, {weekday: 'short', month: 'short', day: 'numeric'}), p ? `${dur(p)} pushed from yesterday` : ''].filter(Boolean).join(', ')});
    } else {
      const r = xpRepDue(g); if (!r) continue;
      const h = (g.off || []).includes(y);
      out.push({id: g.id, g, n: g.title, left: r.left, hound: h, note: [r.note, h ? 'put off yesterday' : ''].filter(Boolean).join(', ')});
    }
  }
  const evs = xpEventsOn(t);
  out.forEach(i => { const e = i.g && evs.find(e => e.goal === i.g.id); if (e) i.note = ['planned ' + xpMinTxt(e.start), i.note].filter(Boolean).join(', '); });
  return out.sort((a, b) => b.hound - a.hound);
}
function xpTodoHtml() {
  const l = xpTodo(), gs = xpGoals().filter(g => !g.done);
  return `<div class="xltodo"><div class="xltodoh"><h4 class="xlqh">TO DO</h4><button class="link" data-act="xlgoalnew">+ Goal</button></div>
    ${l.map(i => `<div class="xltd${i.hound ? ' hound' : ''}${i.warn ? ' warn' : ''}">
      ${i.g && i.left ? `<span class="xlgrab" data-goal="${i.g.id}" title="Drag onto the calendar">::</span>` : '<span class="xlgrab off"></span>'}
      <button class="xltdn" data-act="${i.g ? 'xlgoal' : 'xlform'}" data-v="${i.g ? i.g.id : i.am === 'shower' ? 'fresh' : 'exercise'}"><b>${esc(i.n)}</b><small>${[i.left ? dur(i.left) : '', i.note].filter(Boolean).join(', ')}</small></button>
      ${i.g ? (i.left ? `<button class="go2" data-act="xlgoallog" data-v="${i.g.id}">LOG</button>` : '') : `<button class="go2" data-act="xlform" data-v="${i.am === 'shower' ? 'fresh' : 'exercise'}">LOG</button>`}
      ${i.hound || i.warn ? '' : `<button class="link" data-act="${i.g ? 'xlgoalpush' : 'xloff'}" data-v="${i.g ? i.g.id : i.am}">Tomorrow</button>`}
    </div>`).join('') || `<p class="mute xlnone">${gs.length ? 'Nothing left for today.' : 'No goals yet.'}</p>`}</div>`;
}
// the week level: goals you can drag onto the week
function xpPlotHtml() {
  const gs = xpGoals().filter(g => !g.done && (g.mode === 'rep' || xpShare(g).remaining));
  if (!gs.length) return '';
  return `<div class="xltodo"><h4 class="xlqh">GOALS</h4>${gs.map(g => `<div class="xltd"><span class="xlgrab" data-goal="${g.id}" title="Drag onto the calendar">::</span>
    <button class="xltdn" data-act="xlgoal" data-v="${g.id}"><b>${esc(g.title)}</b><small>${g.mode === 'due' ? `${dur(xpShare(g).remaining)} left, due ${xpFmt(g.due, {weekday: 'short', month: 'short', day: 'numeric'})}` : `${dur(g.each)} ${g.per === 'w' ? `${g.times}x a week` : 'every day'}`}</small></button></div>`).join('')}</div>`;
}

/* --- a goal's sheet: new, or see and change one --- */
function xpGoalOpen(id) {
  const g = id && all.find(x => x.id === id), t = xpToday();
  xpGoal = g ? {id, title: g.title, mode: g.mode, h: Math.floor((g.mode === 'due' ? g.total : g.each) / 60), m: (g.mode === 'due' ? g.total : g.each) % 60, due: g.due || xpShift(t, 6), days: [...(g.days || [])], per: g.per || 'd', times: g.times || 3}
    : {title: '', mode: 'due', h: 2, m: 0, due: xpShift(t, 6), days: null, per: 'd', times: 3};
  if (!xpGoal.days) xpGoal.days = xpGoalRange(xpGoal.due);
}
const xpGoalRange = due => { const l = []; for (let k = xpToday(); k <= due && l.length < 62; k = xpShift(k, 1)) l.push(k); return l; };
function xpGoalHtml() {
  const f = xpGoal, g = f.id && all.find(x => x.id === f.id), tot = (+f.h || 0) * 60 + (+f.m || 0), t = xpToday();
  const range = xpGoalRange(f.due >= t ? f.due : t), picked = f.days.filter(d => d >= t), each = picked.length ? Math.ceil(Math.max(0, tot - (g ? xpWorked(g) : 0)) / picked.length) : 0;
  const worked = g ? xpWorked(g) : 0, sessions = g ? xpActs().filter(a => a.goal === g.id).sort((a, b) => b.start.localeCompare(a.start)) : [];
  return `<div class="xlwiz xlsheet"><div class="xlcard">
    <h2>${g ? 'Goal' : 'New goal'}</h2>
    <input id="xgT" placeholder="What is it?" maxlength="80" value="${esc(f.title)}" autocomplete="off">
    ${g ? '' : xpTogs('gmode', [['due', 'By a deadline'], ['rep', 'Regularly']], f.mode)}
    ${f.mode === 'due' ? `<label>How long will it take, all together?</label><span class="xlhm"><input type="number" min="0" inputmode="numeric" data-xg="h" value="${f.h}"><small>hours</small><input type="number" min="0" max="59" inputmode="numeric" data-xg="m" value="${f.m}"><small>minutes</small></span>
      <div class="xlrow2"><label>Due<input type="date" data-xg="due" value="${f.due}"></label></div>
      <label>Which days will you work on it?</label>
      <div class="xlgdays">${range.map(k => `<button class="tag${f.days.includes(k) ? ' on' : ''}" data-act="xlgday" data-v="${k}"><small>${xpFmt(k, {weekday: 'short'})}</small>${+k.slice(8)}</button>`).join('')}</div>
      <p class="mute">${picked.length ? `${dur(each)} on each of ${picked.length} day${picked.length > 1 ? 's' : ''}` : 'Pick at least one day'}</p>`
    : `<label>How long each time?</label><span class="xlhm"><input type="number" min="0" inputmode="numeric" data-xg="h" value="${f.h}"><small>hours</small><input type="number" min="0" max="59" inputmode="numeric" data-xg="m" value="${f.m}"><small>minutes</small></span>
      ${xpTogs('gper', [['d', 'Every day'], ['w', 'Times a week']], f.per)}${f.per === 'w' ? `<div class="xlrow2"><label>Times a week<input type="number" min="1" max="7" inputmode="numeric" data-xg="times" value="${f.times}"></label></div>` : ''}`}
    ${g ? `<div class="xlgprog"><b>${dur(worked)} done${g.mode === 'due' ? ` of ${dur(g.total)}` : ''}</b>${g.mode === 'due' ? `<i><u style="width:${Math.min(100, worked / g.total * 100)}%"></u></i>` : ''}
      ${sessions.slice(0, 5).map(a => `<small>${xpFmt(a.day, {month: 'short', day: 'numeric'})}: ${dur(a.minutes)}, ${a.rating} stars</small>`).join('')}${(g.pushed || []).length ? `<small>Pushed back ${g.pushed.length} time${g.pushed.length > 1 ? 's' : ''}</small>` : ''}</div>` : ''}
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
  if (!(min > 0)) return flash('How long?');
  if (f.mode === 'due' && !f.days.some(d => d >= xpToday())) return flash('Pick at least one day');
  const g = {...(old || {id: xpId('g'), kind: 'goal', is_public: false, created: new Date().toISOString()}), title, mode: f.mode,
    ...(f.mode === 'due' ? {total: min, due: f.due, days: [...new Set(f.days)].sort()} : {each: min, per: f.per, times: f.per === 'w' ? Math.max(1, Math.min(7, +f.times || 1)) : undefined})};
  xpGoal = null;
  xpSave([g], old ? `"${title}" saved` : `"${title}" added`);
}
function xpGoalPush(g) {   // not today: tomorrow instead
  const t = xpToday(), tm = xpShift(t, 1);
  if (g.mode === 'rep') return xpSave([{...g, off: [...(g.off || []), t]}], `"${g.title}" put off to tomorrow`);
  const s = xpShare(g), days = [...new Set([...(g.days || []).filter(d => d !== t), tm])].sort(), n = days.filter(d => d >= tm).length, each = Math.ceil(s.remaining / n);
  xpSave([{...g, days, pushed: [...(g.pushed || []), {from: t, min: s.left}]}], `"${g.title}" moved: ${dur(s.remaining)} left, ${dur(each)} on each of ${n} day${n > 1 ? 's' : ''}${tm > g.due ? ', past the due date' : ''}`);
}

/* --- dragging a goal onto the calendar --- */
document.addEventListener('pointerdown', ev => {
  if (page !== 'expro') return;
  const h = ev.target.closest('.xlgrab[data-goal]'); if (!h) return;
  ev.preventDefault(); xpGrab = {id: h.dataset.goal, x: ev.clientX, y: ev.clientY, moved: false};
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
  const len = goal.mode === 'due' ? (xpShare(goal, k).share || Math.ceil(xpShare(goal, k).remaining / Math.max(1, xpShare(goal, k).days.length)) || 60) : goal.each;
  if (!col) { xpEvOpen(null, k, Math.min(m, 1380)); xpEv.title = goal.title; xpEv.goal = goal.id; xpEv.e = p2(Math.floor((Math.min(m, 1380) + len) / 60) % 24) + ':' + p2((Math.min(m, 1380) + len) % 60); return renderExpro(); }   // a tap: the event sheet, filled in
  xpSave([{id: xpId('ev'), kind: 'event', is_public: false, title: goal.title, goal: goal.id, day: k, start: m, len: Math.max(15, Math.min(len, 1440 - m)), created: new Date().toISOString()}], `"${goal.title}" planned for ${xpMinTxt(m)}`);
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
  else if (a === 'xltog' && xpGoal && ['gmode', 'gper'].includes(b.dataset.k)) { xpGoalKeep(); xpGoal[b.dataset.k === 'gmode' ? 'mode' : 'per'] = v; renderExpro(); }
  else if (a === 'xlgday' && xpGoal) { xpGoalKeep(); xpGoal.days = xpGoal.days.includes(v) ? xpGoal.days.filter(d => d !== v) : [...xpGoal.days, v]; renderExpro(); }
  else if (a === 'xlgoalpush' && g) xpGoalPush(g);
  else if (a === 'xlgoallog' && g) {
    const n = new Date(), left = g.mode === 'due' ? xpShare(g).left : (xpRepDue(g) || {}).left || g.each;
    xpForm = null; xpLevel = 'day'; xpView = xpToday();
    xpLog = {title: g.title, goal: g.id, end: p2(n.getHours()) + ':' + p2(n.getMinutes()), h: Math.floor(left / 60), m: left % 60, rating: 0, touched: true}; renderExpro(); setTimeout(() => { const f = document.querySelector('.xlform'); if (f) f.scrollIntoView({block: 'center', behavior: 'smooth'}); });
  }
  else if (a === 'xlgoaldone') { const o = all.find(x => x.id === xpGoal.id); xpGoal = null; xpSave([{...o, done: o.done ? undefined : xpToday()}], o.done ? `"${o.title}" is back on` : `"${o.title}" finished`); }
  else if (a === 'xlgoaldel') { const o = all.find(x => x.id === xpGoal.id); xpGoal = null; xpDelete([o.id]).then(() => flash(`"${o.title}" deleted`)); }
});
document.addEventListener('change', ev => {
  if (page === 'expro' && xpGoal && ev.target.dataset.xg === 'due') {   // a new due date: the days run up to it
    xpGoalKeep(); const r = xpGoalRange(xpGoal.due); xpGoal.days = xpGoal.days.filter(d => d <= xpGoal.due); if (!xpGoal.days.some(d => d >= xpToday())) xpGoal.days = r; renderExpro();
  }
  if (page === 'expro' && xpGoal && ['h', 'm'].includes(ev.target.dataset.xg)) { xpGoalKeep(); renderExpro(); }
});
document.addEventListener('keydown', ev => { if (page === 'expro' && ev.key === 'Escape' && xpGoal) { xpGoal = null; renderExpro(); } });
