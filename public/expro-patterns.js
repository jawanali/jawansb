/* ===== EXPRO: pattern suggestions (loads last).
   EXPRO looks at the last 8 weeks of what you've logged. Anything you do on the same weekday most weeks (3 of the last 6),
   or most days (9 of the last 14), shows up faded on the calendar for the next two weeks, at the time you usually start it
   and for as long as it usually takes. Tap one: Plan it (makes it a real event), Did it (log it), or Not this time.
   "Stop suggesting this" turns a pattern off. Routine things (sleep, waking, coffee, bathroom, grooming, outfits, breakfast)
   and anything under 15 minutes are left out, so the calendar stays about things that matter.
   Kept in the EXPRO settings item: sugNo {"pattern|day": 1} (not this time), sugOff {pattern: 1} (stopped). */

const XP_SUG_SKIP = ['wake', 'sleep', 'fellback', 'coffee', 'adderall', 'bm', 'fresh', 'outfit', 'breakfast', 'procrast'];
let xpPatMemo = null, xpSug = null;
const xpPatKey = a => a.goal ? 'g:' + a.goal : a.what === 'exercise' && a.x && a.x.kind ? 'x:' + a.x.kind : 't:' + key(a.title);
const xpMedian = l => { const s = [...l].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const xpStartMin = a => { const d = new Date(a.start); return d.getHours() * 60 + d.getMinutes(); };
function xpPatterns() {
  if (xpPatMemo) return xpPatMemo;
  const t = xpToday(), from = xpShift(t, -56), groups = new Map();
  xpActs().filter(a => a.day >= from && a.day < t && a.start && (a.minutes || 0) >= 15 && !XP_SUG_SKIP.includes(a.what)).sort((a, b) => a.start.localeCompare(b.start)).forEach(a => {
    const k = xpPatKey(a), g = groups.get(k) || {key: k, title: a.title, goal: a.goal, list: []}; g.title = a.title; g.list.push(a); groups.set(k, g);
  });
  const off = xpCfg().sugOff || {}, out = [];
  for (const g of groups.values()) {
    if (off[g.key]) continue;
    const days = new Set(g.list.map(a => a.day)), recent = [...days].filter(k => k >= xpShift(t, -14)).length;
    const mk = (dow, l) => ({key: g.key, title: g.title, goal: g.goal, dow, start: Math.round(xpMedian(l.map(xpStartMin)) / 15) * 15, len: Math.max(15, Math.round(xpMedian(l.map(a => a.minutes)) / 15) * 15), n: new Set(l.map(a => a.day)).size});
    if (recent >= 9) { out.push(mk(null, g.list.filter(a => a.day >= xpShift(t, -14)))); continue; }   // most days
    for (let dow = 0; dow < 7; dow++) {   // the same weekday, 3 of the last 6 weeks, the latest within 3 weeks
      const l = g.list.filter(a => new Date(a.day + 'T12:00').getDay() === dow && a.day >= xpShift(t, -42));
      const weeks = new Set(l.map(a => xpMon(a.day)));
      if (weeks.size >= 3 && l.some(a => a.day >= xpShift(t, -21))) out.push(mk(dow, l));
    }
  }
  return xpPatMemo = out;
}
// the faded suggestions on day k: only from today on, two weeks ahead, and not when it's already logged, planned or dismissed
function xpGhostsOn(k) {
  const t = xpToday(); if (k < t || k > xpShift(t, 14)) return [];
  const dow = new Date(k + 'T12:00').getDay(), no = xpCfg().sugNo || {}, ev = xpEventsOn(k), acts = xpDayActs(k);
  return xpPatterns().filter(p => (p.dow == null || p.dow === dow) && !no[p.key + '|' + k] && !acts.some(a => xpPatKey(a) === p.key)
      && !ev.some(e => (p.goal && e.goal === p.goal) || key(e.title) === key(p.title)))
    .map(p => ({id: 'sug:' + p.key, ghost: true, p, title: p.title, start: p.start, len: Math.min(p.len, 1440 - p.start)}));
}

/* --- the sheet when you tap one --- */
function xpSugHtml() {
  const {p, day} = xpSug, when = p.dow == null ? 'most days' : `on ${xpFmt(day, {weekday: 'long'})}s`;
  return `<div class="xlwiz xlsheet"><div class="xlcard">
    <h2>${esc(p.title)}</h2>
    <p class="mute">You usually do this ${when}, around ${xpMinTxt(p.start)}, for ${dur(p.len)} (${p.n} times lately).</p>
    <div class="xlbtns"><button class="go" data-act="xlsugplan">PLAN IT</button>${day <= xpToday() ? '<button class="go2" data-act="xlsugdid">DID IT</button>' : ''}</div>
    <div class="xlbtns"><button class="go2" data-act="xlsugno">NOT THIS TIME</button></div>
    <div class="xlbtns"><button class="link" data-act="xlsugoff">Stop suggesting this</button><button class="link" data-act="xlsugx">Close</button></div>
  </div></div>`;
}
document.addEventListener('click', ev => {
  if (page !== 'expro') return;
  const b = ev.target.closest('[data-act^="xlsug"]'); if (!b) return;
  const a = b.dataset.act, c = xpCfg();
  if (a === 'xlsug') { const g = xpGhostsOn(b.dataset.day).find(x => x.p.key === b.dataset.v); if (g) { xpSug = {p: g.p, day: b.dataset.day}; renderExpro(); } return; }
  const s = xpSug; if (!s) return; xpSug = null;
  if (a === 'xlsugx') renderExpro();
  else if (a === 'xlsugplan') xpSave([{id: xpId('ev'), kind: 'event', is_public: false, tent: true, title: s.p.title, goal: s.p.goal, day: s.day, start: s.p.start, len: s.p.len, created: new Date().toISOString()}], `"${s.p.title}" planned for ${xpMinTxt(s.p.start)}`);
  else if (a === 'xlsugdid') {   // log it, filled in from the pattern
    const end = Math.min(1439, s.p.start + s.p.len);
    xpLevel = 'day'; xpView = s.day; xpForm = null;
    xpLog = {title: s.p.title, goal: s.p.goal, end: p2(Math.floor(end / 60)) + ':' + p2(end % 60), h: Math.floor(s.p.len / 60), m: s.p.len % 60, rating: 0, touched: true};
    renderExpro(); setTimeout(() => { const f = document.querySelector('.xlform'); if (f) f.scrollIntoView({block: 'center', behavior: 'smooth'}); });
  }
  else if (a === 'xlsugno') xpSave([{...c, sugNo: {...(c.sugNo || {}), [s.p.key + '|' + s.day]: 1}}]);
  else if (a === 'xlsugoff') xpSave([{...c, sugOff: {...(c.sugOff || {}), [s.p.key]: 1}}], `No more suggestions for "${s.p.title}"`);
});
