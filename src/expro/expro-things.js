/* ===== EXPRO: the things you do (loads last).
   - TAGS: activities, goals and events take tags ("work", "friends"), the same tags as EXP's Types, in the same colors.
     Tagged events and goals are drawn in their first tag's color. Tags get their own numbers (BY TAG) and become habits.
   - FIND: the box at the top lists everything you've ever logged (and your goals). Tap one to see its numbers, log it again,
     add it to the quick log, or rename it. Renaming to a name that already exists merges the two (that's how a typo is fixed).
   - AUTOFILL: typing a name in the log form lists what you've logged before; picking one fills in its tags and usual length.
     Saving a new name that's very close to an old one asks "did you mean...?" first.
   - QUICK LOG: the six morning ones plus anything you add. Once something has been logged 5+ times, it only shows around
     the hours you usually do it ("Show all" brings back the rest).
   Kept in the EXPRO settings item: quick = [ids] ('bm', 'fresh', ... for the built-in ones, 't:<name>' for yours). */

/* --- tags --- */
const XP_AUTO_TAGS = ['morning', 'night', 'sleep', 'bathroom', 'grooming', 'outfit', 'exercise', 'food', 'family', 'procrastination'];   // the ones EXPRO adds by itself
// every tag you've used, the most used first
function xpTagList() {
  const n = new Map(); all.filter(x => (!x.kind || ['act', 'event', 'goal'].includes(x.kind)) && !x.draft).forEach(x => tagsOf(x, 'types').forEach(t => n.set(key(t), (n.get(key(t)) || 0) + 1)));
  return uniq('types', all.filter(x => (!x.kind || ['act', 'event', 'goal'].includes(x.kind)) && !x.draft).flatMap(x => tagsOf(x, 'types'))).sort((a, b) => (n.get(key(b)) || 0) - (n.get(key(a)) || 0));
}
const xpTagColor = o => { const t = tagsOf(o || {}, 'types')[0]; return t ? tcol('types', t) : null; };
const xpChips = l => (l || []).map(t => `<span class="chip xlchip" style="${ts('types', t)}">${esc(t)}</span>`).join('');
function xpTagsHtml(scope, list) {   // picked tags (x takes one off), a box to type a new one (Enter or comma adds), and your other tags to tap, in their colors
  const on = (list || []).map(key), rest = xpTagList().filter(t => !on.includes(key(t)));
  return `<div class="xltags">${(list || []).map(t => `<span class="chip" style="${ts('types', t)}">${esc(t)}<button class="xldx" data-act="xltagrm" data-k="${scope}" data-v="${esc(t)}" aria-label="Remove ${esc(t)}" style="color:inherit">x</button></span>`).join('')}
    <input class="xltagin" data-xtagin="${scope}" placeholder="${(list || []).length ? 'Add a tag' : 'Tags (e.g. work)'}" autocomplete="off" maxlength="40"></div>
    ${rest.length ? `<div class="xltagpick" data-xtagpick="${scope}">${rest.map(t => `<button class="chip" style="${ts('types', t)}" data-act="xltagpick" data-k="${scope}" data-v="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : ''}`;
}
const xpTagHost = s => s === 'log' ? xpLog : s === 'ev' ? xpEv : s === 'goal' ? xpGoal : null;
function xpTagAdd(scope, v) {
  const h = xpTagHost(scope); v = (v || '').replace(/,/g, '').trim(); if (!h || !v) return;
  const name = xpTagList().find(t => key(t) === key(v)) || v;   // the spelling you used before
  h.types = [...(h.types || []).filter(t => key(t) !== key(name)), name];
  if (scope === 'goal') xpGoalKeep(); if (scope === 'ev') xpEvKeep();
  renderExpro(); setTimeout(() => { const i = document.querySelector(`[data-xtagin="${scope}"]`); if (i) i.focus({preventScroll: true}); });
}
const xpEvKeep = () => { const f = xpEv; if (!f || !$('xeT')) return; if ($('xeC')) f.gto = $('xeC').value; f.title = $('xeT').value; f.day = $('xeD').value || f.day; f.s = $('xeS').value || f.s; f.e = $('xeE').value || f.e; f.rep = $('xeR').checked; f.notes = $('xeN').value; if ($('xeG')) f.gdesc = $('xeG').value; if ($('xeTent')) f.tent = $('xeTent').checked; };

/* --- everything you've logged, by name --- */
let xpTitleMemo = null;
function xpTitles() {
  if (xpTitleMemo) return xpTitleMemo;
  const m = new Map();
  [...xpActs()].filter(a => a.what !== 'procrast' && a.title).sort((a, b) => (a.start || '').localeCompare(b.start || '')).forEach(a => {
    const k = key(a.title.trim()), o = m.get(k) || {k, t: a.title.trim(), n: 0, mins: [], r: [], hours: [], days: new Set(), last: '', types: [], what: a.what, goal: a.goal};
    o.t = a.title.trim(); o.n++; o.mins.push(a.minutes || 0); if (a.rating) o.r.push(a.rating); if (a.start) o.hours.push(new Date(a.start).getHours());
    o.days.add(a.day); o.last = a.day; o.types = a.types && a.types.length ? a.types : o.types; o.what = a.what; o.goal = a.goal || o.goal; m.set(k, o);
  });
  return xpTitleMemo = [...m.values()];
}
const xpUsualMin = o => { const l = o.mins.filter(x => x > 1).sort((a, b) => a - b); return l.length ? l[l.length >> 1] : 30; };
function xpMatch(q, n = 8) {   // names that match what's typed: starting with it first, then containing it, then the most done
  q = key(q.trim()); const l = xpTitles();
  const hit = q ? l.filter(o => o.k.includes(q) || o.k.split(/\W+/).some(w => w.startsWith(q))) : l;
  return hit.sort((a, b) => (b.k.startsWith(q) - a.k.startsWith(q)) || b.n - a.n || b.last.localeCompare(a.last)).slice(0, n);
}
function xpDist(a, b) {   // how many letters you'd change to turn one name into the other
  if (Math.abs(a.length - b.length) > 3) return 99;
  const d = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } }
  return d[b.length];
}
const xpNear = title => { const k = key(title.trim()); if (xpTitles().some(o => o.k === k) || k.length < 4) return null; return xpTitles().find(o => xpDist(k, o.k) <= (k.length >= 8 ? 2 : 1)) || null; };

/* --- FIND, at the top --- */
let xpFindQ = null, xpThing = null;
function xpFindHtml() {
  const goals = xpGoals(), q = xpFindQ;
  const gl = q == null ? [] : goals.filter(g => !q || key(g.title).includes(key(q))).slice(0, 4), tl = q == null ? [] : xpMatch(q, q ? 12 : 60);
  return `<div class="xlfind"><input id="xlFind" placeholder="Find anything you've done" autocomplete="off" value="${esc(q || '')}">
    ${q != null ? `<div class="xlfindl">${gl.map(g => `<button data-act="xlgoal" data-v="${g.id}"><b>${esc(g.title)}</b><small>goal${g.done ? ', finished' : ''}</small></button>`).join('')}
      ${tl.map(o => `<button data-act="xlthing" data-v="${esc(o.k)}"><b>${esc(o.t)}</b><small>${o.n} time${o.n > 1 ? 's' : ''}, last ${xpFmt(o.last, {month: 'short', day: 'numeric'})}${o.r.length ? `, ${xpAvg(o.r).toFixed(1)} stars` : ''}</small>${xpChips(o.types.slice(0, 2))}</button>`).join('')}
      ${!gl.length && !tl.length ? `<p class="mute">${q ? 'Nothing by that name yet.' : 'Nothing logged yet.'}</p>` : ''}</div>` : ''}</div>`;
}
function xpThingHtml() {
  const o = xpTitles().find(x => x.k === xpThing.k); if (!o) { xpThing = null; return ''; }
  const h = xpFound().find(f => f.id === 't:' + o.k), tn = h && xpTone(h), hrs = o.hours.slice().sort((a, b) => a - b), q = xpQuickIds().includes('t:' + o.k);
  const recent = xpActs().filter(a => key(a.title || '') === o.k).sort((a, b) => (b.start || '').localeCompare(a.start || '')).slice(0, 5);
  return `<div class="xlwiz xlsheet"><div class="xlcard"><h2>${esc(o.t)}</h2>${xpChips(o.types)}
    <div class="xlstats"><div><p>${o.n} time${o.n > 1 ? 's' : ''} on ${o.days.size} day${o.days.size > 1 ? 's' : ''}, ${dur(o.mins.reduce((s, m) => s + m, 0))} in all</p>
      ${o.r.length ? `<p>${xpAvg(o.r).toFixed(1)} stars on average</p>` : ''}${hrs.length >= 3 ? `<p>Usually around ${xpMinTxt(hrs[hrs.length >> 1] * 60)}, for ${dur(xpUsualMin(o))}</p>` : ''}
      ${tn && tn.learned ? `<p class="${tn.tone > 0 ? 'good' : tn.tone < 0 ? 'bad' : ''}">${tn.tone > 0 ? 'Good for you' : tn.tone < 0 ? 'Bad for you' : 'No clear effect'}: ${tn.a.toFixed(2)} on days with it, ${tn.b.toFixed(2)} without</p>` : ''}
      ${recent.map(a => `<p class="mute">${xpFmt(a.day, {month: 'short', day: 'numeric'})}: ${a.minutes > 1 ? dur(a.minutes) + ', ' : ''}${a.rating || '-'} stars</p>`).join('')}</div></div>
    <div class="xlbtns"><button class="go" data-act="xlthinglog">LOG IT</button>${o.what && XP_QUICK.some(x => x[0] === o.what) ? '' : `<button class="go2" data-act="xlquickset" data-v="${esc(o.k)}">${q ? 'TAKE OFF QUICK LOG' : 'ADD TO QUICK LOG'}</button>`}</div>
    <label>Rename it everywhere (a name you already use merges the two)</label>
    <div class="xlrowin"><input id="xlRename" value="${esc(o.t)}" maxlength="80" autocomplete="off" list="xlAllTitles"><button class="go2" data-act="xlrename">RENAME</button></div>
    <datalist id="xlAllTitles">${xpTitles().filter(x => x.k !== o.k).map(x => `<option value="${esc(x.t)}">`).join('')}</datalist>
    <button class="link xlskip" data-act="xlthingx">Close</button></div></div>`;
}
function xpRename(k, to) {
  to = to.trim(); if (!to) return;
  const into = xpTitles().find(x => x.k === key(to)), name = into ? into.t : to, l = xpActs().filter(a => key(a.title || '') === k);
  const c = xpCfg(), quick = xpQuickIds().map(id => id === 't:' + k ? 't:' + key(name) : id);
  xpThing = into ? {k: into.k} : {k: key(name)};
  xpSave([...l.map(a => ({...a, title: name, types: a.types && a.types.length ? a.types : (into ? into.types : a.types)})), {...c, quick: [...new Set(quick)]}],
    into && into.k !== k ? `Merged ${l.length} into "${name}"` : `Renamed ${l.length} to "${name}"`);
}

/* --- the quick log: the built-in six plus yours, shown around the hours you usually do each --- */
let xpQuickEdit = false, xpQuickAll = false;
const xpQuickIds = () => xpCfg().quick || XP_QUICK.map(x => x[0]);
function xpQuickItems() {
  return xpQuickIds().map(id => {
    const b = XP_QUICK.find(x => x[0] === id);
    if (b) { const l = xpActs().filter(a => a.what === id && a.start); return {id, n: b[1], hours: l.map(a => new Date(a.start).getHours())}; }
    const o = xpTitles().find(x => 't:' + x.k === id); return o ? {id, n: o.t, hours: o.hours, o} : null;
  }).filter(Boolean);
}
function xpQuickNow(it) {   // about now? (only once there are 5 or more to learn from)
  if (it.hours.length < 5) return true;
  const s = it.hours.slice().sort((a, b) => a - b), lo = s[Math.floor(s.length * .1)] - 1, hi = s[Math.ceil(s.length * .9) - 1] + 1, h = new Date().getHours();
  return h >= lo && h <= hi;
}
function xpQuickGrid() {
  const today = xpView === xpToday(), items = xpQuickItems(), shown = xpQuickEdit || xpQuickAll || !today ? items : items.filter(xpQuickNow), hidden = items.length - shown.length;
  return `<div class="xlquick">${shown.map(it => `<button class="tag" data-act="${xpQuickEdit ? 'xlquickrm' : XP_QUICK.some(x => x[0] === it.id) ? 'xlform' : 'xlquicklog'}" data-v="${esc(it.id)}">${esc(it.n)}${xpQuickEdit ? ' <small>x</small>' : ''}</button>`).join('')}
    ${xpQuickEdit ? '<button class="tag xlqadd" data-act="xlquickadd">+ Add</button>' : ''}</div>
    <div class="xlqfoot">${hidden ? `<button class="link" data-act="xlquickall">Show all (${hidden} more)</button>` : xpQuickAll ? '<button class="link" data-act="xlquickall">Show fewer</button>' : ''}<button class="link" data-act="xlquickedit">${xpQuickEdit ? 'Done' : 'Edit'}</button></div>`;
}
function xpLogLike(o) {   // the log form, filled in from something you've done before
  const n = new Date(), m = xpUsualMin(o);
  xpForm = null; xpLevel = 'day';
  xpLog = {title: o.t, types: o.types, goal: o.goal, end: p2(n.getHours()) + ':' + p2(n.getMinutes()), h: Math.floor(m / 60), m: m % 60, rating: 0, touched: true};
  renderExpro(); setTimeout(() => { const f = document.querySelector('.xlform'); if (f) f.scrollIntoView({block: 'center', behavior: 'smooth'}); });
}

/* --- numbers by tag --- */
function xpTagStats() {
  const t = xpToday(), m30 = xpShift(t, -29), acts = xpActs().filter(a => a.day >= m30 && a.what !== 'procrast'), by = new Map();
  acts.forEach(a => tagsOf(a, 'types').forEach(g => { const k = key(g), o = by.get(k) || {n: g, c: 0, min: 0, r: [], days: new Set()}; o.c++; o.min += a.minutes || 0; if (a.rating) o.r.push(a.rating); o.days.add(a.day); by.set(k, o); }));
  const wk = xpWeekDays(t), booked = new Map(); wk.forEach(k => xpEventsOn(k).filter(e => !e.allDay).forEach(e => tagsOf(e, 'types').forEach(g => booked.set(key(g), (booked.get(key(g)) || 0) + e.len))));
  const used = [...new Set(acts.map(a => a.day))].filter(xpUsedDay);
  const rows = [...by.values()].sort((a, b) => b.min - a.min).slice(0, 10).map(o => {
    const on = used.filter(k => o.days.has(k)).map(xpDayQol).filter(q => q != null), off = used.filter(k => !o.days.has(k)).map(xpDayQol).filter(q => q != null);
    const eff = on.length >= 3 && off.length >= 3 ? xpAvg(on) - xpAvg(off) : null, b = booked.get(key(o.n));
    return `<p><span class="chip xlchip" style="${ts('types', o.n)}">${esc(o.n)}</span> ${dur(o.min)} in ${o.c} log${o.c > 1 ? 's' : ''}${o.r.length ? `, ${xpAvg(o.r).toFixed(1)} stars` : ''}${b ? `, ${dur(b)} booked this week` : ''}${eff != null && Math.abs(eff) >= .25 ? `<em class="${eff > 0 ? 'good' : 'bad'}"> ${eff > 0 ? 'better' : 'worse'} days (${eff > 0 ? '+' : ''}${eff.toFixed(2)})</em>` : ''}</p>`;
  });
  return rows.length ? `<div class="xlstats"><div class="xltagst"><h4>BY TAG (LAST 30 DAYS)</h4>${rows.join('')}</div></div>` : '';
}

/* --- clicks and typing --- */
document.addEventListener('click', ev => {
  if (page !== 'expro') return;
  if (xpFindQ != null && !ev.target.closest('.xlfind')) { xpFindQ = null; const f = document.querySelector('.xlfindl'); if (f) f.remove(); }   // tapping elsewhere closes the list
  if (!ev.target.closest('.xlsugg')) { const s = document.querySelector('.xlsugg'); if (s && !ev.target.closest('#xlT')) s.remove(); }
  const b = ev.target.closest('[data-act^="xl"]'); if (!b) return;
  const a = b.dataset.act, v = b.dataset.v;
  if (a === 'xltagpick') { xpTagAdd(b.dataset.k, v); return; }
  if (a === 'xltagrm') { const h = xpTagHost(b.dataset.k); if (h) { if (b.dataset.k === 'goal') xpGoalKeep(); if (b.dataset.k === 'ev') xpEvKeep(); h.types = (h.types || []).filter(t => t !== v); renderExpro(); } }
  else if (a === 'xlthing') { xpFindQ = null; xpThing = {k: v}; renderExpro(); }
  else if (a === 'xlthingx') { xpThing = null; renderExpro(); }
  else if (a === 'xlthinglog') { const o = xpTitles().find(x => x.k === xpThing.k); xpThing = null; xpView = xpToday(); if (o) xpLogLike(o); }
  else if (a === 'xlrename') xpRename(xpThing.k, $('xlRename').value);
  else if (a === 'xlquickset') { const id = 't:' + v, l = xpQuickIds(), c = xpCfg(); xpSave([{...c, quick: l.includes(id) ? l.filter(x => x !== id) : [...l, id]}], l.includes(id) ? 'Off the quick log' : 'On the quick log'); }
  else if (a === 'xlquickrm') { const c = xpCfg(); xpSave([{...c, quick: xpQuickIds().filter(x => x !== v)}]); }
  else if (a === 'xlquickedit') { xpQuickEdit = !xpQuickEdit; renderExpro(); }
  else if (a === 'xlquickall') { xpQuickAll = !xpQuickAll; renderExpro(); }
  else if (a === 'xlquickadd') { xpQuickEdit = false; xpFindQ = ''; renderExpro(); setTimeout(() => { const i = $('xlFind'); if (i) { i.scrollIntoView({block: 'center'}); i.focus({preventScroll: true}); } }); flash('Pick something, then Add to quick log'); }
  else if (a === 'xlquicklog') { const o = xpTitles().find(x => 't:' + x.k === v); if (o) xpLogLike(o); }
  else if (a === 'xlpicktitle') {   // a name picked from the list under the log form
    const o = xpTitles().find(x => x.k === v); if (!o || !xpLog) return;
    const m = xpUsualMin(o); xpLog.title = o.t; xpLog.types = o.types; if (!xpLog.touched) { xpLog.h = Math.floor(m / 60); xpLog.m = m % 60; xpLog.start = undefined; }
    renderExpro();
  }
  else if (a === 'xldym') { if (!xpLog) return; if (v === 'keep') xpLog.newOk = true; else { const o = xpTitles().find(x => x.k === v); if (o) { xpLog.title = o.t; xpLog.types = (xpLog.types || []).length ? xpLog.types : o.types; } } xpLog.dym = null; if ($('xlT')) $('xlT').value = xpLog.title; xpLogSave(); }
});
document.addEventListener('input', ev => {
  if (page !== 'expro') return;
  const e = ev.target;
  if (e.dataset && e.dataset.xtagin) { const q = key(e.value.trim()), box = document.querySelector(`[data-xtagpick="${e.dataset.xtagin}"]`); if (box) box.querySelectorAll('button').forEach(b => { b.hidden = !!q && !key(b.dataset.v).includes(q); }); }
  if (e.id === 'xlFind') {   // redraw only the list, so typing isn't interrupted
    xpFindQ = e.value; const box = document.createElement('div'); box.innerHTML = xpFindHtml();
    const old = document.querySelector('.xlfindl'), nw = box.querySelector('.xlfindl'); if (old) old.replaceWith(nw); else e.after(nw);
  }
  if (e.id === 'xlT' && xpLog) {
    xpLog.title = e.value; xpLog.newOk = false; xpLog.dym = null;
    const l = e.value.trim() ? xpMatch(e.value, 6).filter(o => o.k !== key(e.value.trim())) : [];
    let s = document.querySelector('.xlsugg'); if (s) s.remove();
    if (l.length) { s = document.createElement('div'); s.className = 'xlsugg'; s.innerHTML = l.map(o => `<button data-act="xlpicktitle" data-v="${esc(o.k)}"><b>${esc(o.t)}</b><small>${o.n}x</small>${xpChips(o.types.slice(0, 2))}</button>`).join(''); e.after(s); }
  }
});
document.addEventListener('focusin', ev => { if (page === 'expro' && ev.target.id === 'xlFind' && xpFindQ == null) { xpFindQ = ev.target.value; const box = document.createElement('div'); box.innerHTML = xpFindHtml(); const nw = box.querySelector('.xlfindl'); if (nw && !document.querySelector('.xlfindl')) ev.target.after(nw); } });
document.addEventListener('keydown', ev => {
  if (page !== 'expro') return;
  const s = ev.target.dataset && ev.target.dataset.xtagin;
  if (s && (ev.key === 'Enter' || ev.key === ',')) { ev.preventDefault(); ev.stopPropagation(); xpTagAdd(s, ev.target.value); }
  if (ev.target.id === 'xlFind' && ev.key === 'Escape') { xpFindQ = null; ev.target.blur(); renderExpro(); }
  if (ev.target.id === 'xlFind' && ev.key === 'Enter') { const f = document.querySelector('.xlfindl button'); if (f) f.click(); }
}, true);
document.addEventListener('change', ev => { if (page === 'expro' && ev.target.dataset && ev.target.dataset.xtagin && ev.target.value.trim()) xpTagAdd(ev.target.dataset.xtagin, ev.target.value); });

/* --- logging like on EXP: a description, Share on EXP, and the full EXP form (photos, people, places) when you want it --- */
const xpExtrasHtml = (p, f) => `<textarea id="${p}D" class="xldesc" rows="2" placeholder="Description (optional, private)">${esc(f.desc || '')}</textarea>
  ${xpGOn() ? `<details class="xlgdesc"${f.gdesc ? ' open' : ''}><summary>Description for Google Calendar</summary><textarea id="${p}G" class="xldesc" rows="2" placeholder="Shows in Google Calendar (and to anyone who can see it)">${esc(f.gdesc || '')}</textarea></details>` : ''}
  ${xpGToHtml(p + 'C', f.gto, xpGCalName(XP_PRIV[f.w] ? xpRouteCal(XP_PRIV[f.w]) : xpGLogTarget()))}
  <div class="xlexrow"><label class="chk"><input type="checkbox" id="${p}X"${f.exp ? ' checked' : ''}> Share on EXP</label><button class="link" data-act="xlmore" data-v="${p}">Photos, people, places...</button></div>`;
const xpExtras = f => ({desc: (f.desc || '').trim() || undefined, gdesc: (f.gdesc || '').trim() || undefined, gto: f.gto || undefined, onExp: f.exp ? true : undefined, is_public: !!f.exp, num: f.exp ? nextNum(ents()) : undefined});
function xpToExp(a) {   // the same activity, opened in EXP's own form; saving there saves it as an EXPRO activity
  renderExpro();
  openModal('e', {...a, id: undefined});
  $('mh').textContent = 'Log to EXPRO';
}
document.addEventListener('click', ev => {
  if (page !== 'expro') return;
  const b = ev.target.closest('[data-act="xlmore"]'); if (!b) return;
  if (b.dataset.v === 'xl' && xpLog) xpLogSave(true); else if (b.dataset.v === 'xf' && xpForm) xpFormSave(true);
});
document.addEventListener('input', ev => {
  if (page !== 'expro') return;
  const id = ev.target.id, f = id && id.startsWith('xl') ? xpLog : id && id.startsWith('xf') ? xpForm : null;
  if (f && (id === 'xlD' || id === 'xfD')) f.desc = ev.target.value;
  if (f && (id === 'xlG' || id === 'xfG')) f.gdesc = ev.target.value;
  if (f && (id === 'xlC' || id === 'xfC')) f.gto = ev.target.value;
  if (f && (id === 'xlX' || id === 'xfX')) f.exp = ev.target.checked;
});

/* --- how a thing usually goes, shown where it sits (calendar blocks, your log): average stars and its current streak --- */
function xpInfo(title) {
  const o = title && xpTitles().find(x => x.k === key(title.trim())); if (!o) return null;
  const h = xpFound().find(f => f.id === 't:' + o.k), s = h && xpStreaks(h), [one, many] = s ? XP_PER[s.per] : [];
  return {avg: o.r.length ? xpAvg(o.r) : null, n: o.n, run: s && s.runOn ? `${s.runOn} ${s.runOn > 1 ? many : one} in a row` : s && s.runNot > 1 ? `${s.runNot} ${many} without` : ''};
}
const xpInfoTxt = title => { const i = xpInfo(title); return i ? [i.avg != null ? `avg ${i.avg.toFixed(1)}` : '', i.run].filter(Boolean).join(', ') : ''; };

/* --- moving events: drag one (with a mouse) to another time or day --- */
let xpEvDrag = null, xpEvDragged = false;
document.addEventListener('pointerdown', ev => {
  if (page !== 'expro' || ev.pointerType === 'touch' || ev.button) return;
  const b = ev.target.closest('.xlev[data-act="xlev"],.xlev.done[data-act="xledit"]'); if (!b) return;
  const e = all.find(x => x.id === b.dataset.v); if (!e || e.allDay || (e.kind === 'act' && e.what === 'sleep') || (e.sessions && e.sessions.length > 1)) return;   // a post done in sessions: change its times in the EXP form
  const col = b.closest('.xlcol'), g = col.closest('.xlgrid');
  xpEvDrag = {e, b, from: b.dataset.day, x: ev.clientX, y: ev.clientY, off: ev.clientY - b.getBoundingClientRect().top, lo: +g.dataset.lo, px: +g.dataset.px, moved: false};
});
document.addEventListener('pointermove', ev => {
  const d = xpEvDrag; if (!d) return;
  if (!d.moved && Math.hypot(ev.clientX - d.x, ev.clientY - d.y) < 6) return;
  d.moved = true; ev.preventDefault();
  d.b.style.opacity = '.35';
  let gh = $('xlGhost'); if (!gh) { gh = document.createElement('div'); gh.id = 'xlGhost'; gh.className = 'xlghost'; document.body.appendChild(gh); }
  const under = document.elementFromPoint(ev.clientX, ev.clientY), col = under && under.closest('.xlcol');
  document.querySelectorAll('.xlcol.drop').forEach(c => c.classList.remove('drop'));
  if (col) {
    col.classList.add('drop');
    const m = Math.max(0, Math.min(1440 - 15, Math.round((d.lo + (ev.clientY - d.off - col.getBoundingClientRect().top) / d.px * 60) / 15) * 15));
    d.to = {day: col.dataset.day, m}; gh.textContent = `${d.e.title}: ${xpFmt(col.dataset.day, {weekday: 'short'})} ${xpMinTxt(m)}`;
  } else { d.to = null; gh.textContent = d.e.title; }
  gh.style.left = ev.clientX + 12 + 'px'; gh.style.top = ev.clientY + 12 + 'px';
});
document.addEventListener('pointerup', () => {
  const d = xpEvDrag; if (!d) return; xpEvDrag = null;
  const gh = $('xlGhost'); if (gh) gh.remove();
  document.querySelectorAll('.xlcol.drop').forEach(c => c.classList.remove('drop'));
  if (!d.moved) return;
  xpEvDragged = true; setTimeout(() => { xpEvDragged = false; });
  if (!d.to) return renderExpro();
  const msg = `"${d.e.title}" moved to ${xpFmt(d.to.day, {weekday: 'short'})} ${xpMinTxt(d.to.m)}`;
  if (d.e.kind === 'act' || !d.e.kind) {   // something you logged (or an EXP post): same length, new time
    const st = new Date(+new Date(d.to.day + 'T00:00') + d.to.m * 6e4), en = new Date(+st + (d.e.minutes || 30) * 6e4);
    return xpSave([{...d.e, start: st.toISOString(), end: en.toISOString(), day: xpKey(new Date(+st - 4 * 36e5))}], msg);
  }
  const shift = xpGap(d.from, d.to.day);   // a weekly one moves as a whole: same shift for every week
  xpSave([{...d.e, day: xpShift(d.e.day, shift), start: d.to.m}], msg);
});
document.addEventListener('click', ev => { if (xpEvDragged) { ev.stopPropagation(); ev.preventDefault(); } }, true);   // a drag isn't a click
