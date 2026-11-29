/* ===== EXPRO: STREAKS. Every quest and every type you've finished on 2 or more different days is tracked, per day,
   week or month depending on how often you do it: how many in a row, the best run, and how many periods with and without.
   Good or bad for you: EXPRO compares your quality of life on days with it and days without (once there are 3 of each).
   Until then a draining quest or type counts as bad, anything else as neither. A run of something good, or a run without
   something bad, shows green; a run of something bad shows red.
   You pick which ones are important (cards); the rest are counted quietly underneath. EXPRO asks about anything you've
   done on 3 of the last 14 days. Kept in qcfg.imp {id: true | false}. --- */

const Q_PER = {d: ['day', 'days'], w: ['week', 'weeks'], m: ['month', 'months']};
const qPeriod = (k, per) => per === 'w' ? qMon(k) : per === 'm' ? k.slice(0, 7) : k;
let qStreakMemo = null;
function qHabits() {
  if (qStreakMemo) return qStreakMemo;
  const done = qLogs().filter(l => qStateOf(l) === 'done' && l.day), used = new Set(done.map(l => l.day));
  const list = [];
  const add = (id, n, days, drain) => { if (days.size >= 2) list.push({id, n, days, drain}); };
  qQuests().forEach(q => { const ids = new Set([q.id, ...qDescendants(q.id)]); add('q:' + q.id, q.title, new Set(done.filter(l => ids.has(l.quest)).map(l => l.day)), qDrain(q)); });
  qTypes().forEach(t => { const under = qUnder(t.id); add('t:' + t.id, t.name + ' (type)', new Set(done.filter(l => { const q = qGet(l.quest); return q && qTypeIds(q).some(id => under.has(id)); }).map(l => l.day)), qChain(t).some(x => x.drain)); });
  qStreakMemo = list.map(h => qStreakCount(h, used));
  return qStreakMemo;
}
function qStreakCount(h, used) {
  const l = [...h.days].sort(), t = qToday(), gap = (qGap(l[0], l[l.length - 1])) / (l.length - 1);
  const per = gap <= 1.6 ? 'd' : gap <= 9 ? 'w' : 'm', first = l[0];
  const s = {...h, per, on: 0, not: 0, runOn: 0, runNot: 0, bestOn: 0, qOn: [], qNot: []}, pmap = new Map();
  for (let k = first; k <= t; k = qShift(k, 1)) {
    const p = qPeriod(k, per), did = h.days.has(k);
    if (per === 'd' && !did && !used.has(k) && k !== t) { pmap.set(p, null); continue; }   // a day you didn't use EXPRO at all: can't tell
    pmap.set(p, pmap.get(p) || did);
    const q = qDayQol(k); if (q != null && used.has(k)) (did ? s.qOn : s.qNot).push(q);
  }
  const cur = qPeriod(t, per);
  for (const [p, v] of pmap) {   // the current period doesn't break a run until it's over
    if (v == null || (v === false && p === cur)) { if (v == null) s.runOn = s.runNot = 0; continue; }
    if (v) { s.on++; s.runOn++; s.runNot = 0; s.bestOn = Math.max(s.bestOn, s.runOn); } else { s.not++; s.runNot++; s.runOn = 0; }
  }
  const avg = x => x.reduce((a, b) => a + b, 0) / x.length;
  if (s.qOn.length >= 3 && s.qNot.length >= 3) { s.a = avg(s.qOn); s.b = avg(s.qNot); s.tone = s.a - s.b >= .25 ? 1 : s.a - s.b <= -.25 ? -1 : 0; s.learned = true; }
  else s.tone = h.drain ? -1 : 0;
  return s;
}
const qImp = h => (qCfg().imp || {})[h.id] === true;
function qStreakCard(s) {
  const [one, many] = Q_PER[s.per], pl = n => `${n} ${n === 1 ? one : many}`;
  const cur = s.runOn ? `${pl(s.runOn)} in a row` : s.runNot ? `${pl(s.runNot)} without` : '-';
  const good = s.tone > 0 ? s.runOn > 0 : s.tone < 0 ? s.runNot > 0 : null, cls = good == null || !(s.runOn || s.runNot) ? '' : good ? ' good' : ' bad';
  const why = s.learned ? `${s.tone > 0 ? 'Good for you' : s.tone < 0 ? 'Bad for you' : 'No clear effect'}: ${s.a.toFixed(2)} on days with it, ${s.b.toFixed(2)} without` : s.tone < 0 ? 'Draining' : '';
  return `<div class="qhab${cls}"><b>${esc(s.n)}</b><em>${cur}</em><span>${s.per === 'd' ? 'Days' : s.per === 'w' ? 'Weeks' : 'Months'} with: ${s.on} · without: ${s.not} · best: ${s.bestOn}</span>
    ${why ? `<span class="qwhy">${why}</span>` : ''}<button class="link" data-act="qsimp" data-v="${esc(s.id)}" data-on="0">Move to background</button></div>`;
}
function qStreaksHtml() {
  const hide = qCfg().hideStreaks, head = `<div class="qboxh"><h4 class="qh">STREAKS</h4><button class="link" data-act="qsfold">${hide ? 'Show' : 'Hide'}</button></div>`;
  if (hide) return `<div class="qstreaks">${head}</div>`;
  const hs = qHabits(), imp = hs.filter(qImp), bg = hs.filter(h => !qImp(h)), imps = qCfg().imp || {}, from = qShift(qToday(), -13);
  const ask = hs.find(h => imps[h.id] == null && [...h.days].filter(k => k >= from).length >= 3);
  return `<div class="qstreaks">${head}
    ${ask ? `<div class="qask"><p>You've done <b>${esc(ask.n)}</b> on ${[...ask.days].filter(k => k >= from).length} of the last 14 days. Keep it as an important streak?</p>
      <div class="xlbtns"><button class="go" data-act="qsimp" data-v="${esc(ask.id)}" data-on="1">YES</button><button class="go2" data-act="qsimp" data-v="${esc(ask.id)}" data-on="0">TRACK IT QUIETLY</button></div></div>` : ''}
    ${imp.map(qStreakCard).join('') || (hs.length ? '' : '<p class="mute qsmall">Anything you finish on two different days shows up here.</p>')}
    ${bg.length ? `<details class="qbg"><summary>Counted quietly (${bg.length})</summary>${bg.map(s => { const [one, many] = Q_PER[s.per];
      return `<p><span>${esc(s.n)}</span><small class="${s.tone > 0 ? 'good' : s.tone < 0 ? 'bad' : ''}">${s.runOn ? `${s.runOn} ${s.runOn > 1 ? many : one} in a row` : s.runNot ? `${s.runNot} ${s.runNot > 1 ? many : one} without` : ''}</small><button class="link" data-act="qsimp" data-v="${esc(s.id)}" data-on="1">Important</button></p>`; }).join('')}</details>` : ''}</div>`;
}
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-act^="qs"]'); if (!b || page !== 'expro' || ev.target.closest('#qSheet')) return;
  if (b.dataset.act === 'qsfold') qCfgSave({hideStreaks: qCfg().hideStreaks ? undefined : true});
  else if (b.dataset.act === 'qsimp') qCfgSave({imp: {...(qCfg().imp || {}), [b.dataset.v]: b.dataset.on === '1'}});
});
