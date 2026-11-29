/* ===== EXPRO: step 4 of the redesign (loads last). The calendar is your list.
   - THE STRIP above the calendar: what's running, what starts about now, what's planned without a time (drag one onto the
     calendar, or SET TIME), and what's due today.
   - MORNING AND NIGHT ROUTINE, big and simple at those times, drawn from the quest's own sidequests.
   - THE QUEST EDITOR: rearrange a quest's sidequests, say which are needed, optional or fail it, how it repeats. */

/* --- the strip --- */
const XN_DUE = {exercise: 'q-workout', shower: 'q-shower', minox: 'q-minox', prayer: 'q-prayer'};   // the daily ones: which quest LOG opens
function xnStripHtml() {
  const t = xpToday(), n = new Date(), now = n.getHours() * 60 + n.getMinutes(), logged = xpLoggedOn(xpKey(n));
  const runs = xlgRuns(), going = new Set(runs.map(r => r.ev || r.plan));
  const soon = xpEventsOn(xpKey(n)).filter(e => !e.allDay && !going.has(e.id) && !xpCovered(e, logged) && now >= e.start - 60 && now < e.start + e.len);
  const plans = all.filter(x => x.kind === 'plan' && !going.has(x.id)).sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
  const todo = xpTodo();
  const due = p => [p.due ? (p.due < t ? 'overdue' : p.due === t ? 'due today' : 'due ' + xpFmt(p.due, {weekday: 'short', month: 'short', day: 'numeric'})) : '', (p.days || []).map(i => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][i]).join(', ')].filter(Boolean).join(', ') || 'no time yet';
  const x = id => `<button class="xldx" data-act="xgdrop" data-v="${esc(id)}" aria-label="Remove">${xlgArm === id ? 'Remove?' : 'x'}</button>`;
  const row = (cls, grab, color, main, btns) => `<div class="xltd${cls}"${color ? ` style="border-left:4px solid ${color};padding-left:8px"` : ''}>${grab || '<span class="xlgrab off"></span>'}${main}${btns}</div>`;
  const name = (title, sub, attrs = '') => `<button class="xltdn" ${attrs}><b>${esc(title)}</b><small>${esc(sub)}</small></button>`;
  const rows = [
    ...runs.map(r => row(' xnrun', '', xpTagColor(r), name(r.title, 'running ' + xlgSince(r.start)), `<button class="go" data-act="xgend" data-v="${r.id}">DONE</button>${x(r.id)}`)),
    ...soon.map(e => row('', '', xpTagColor(e), name(e.title, xpMinTxt(e.start), `data-act="xlev" data-v="${e.id}" data-day="${xpKey(n)}"`), `<button class="go2" data-act="xgevgo" data-v="${e.id}">STARTED</button>`)),
    ...plans.map(p => row(p.due && p.due < t ? ' warn' : '', `<span class="xlgrab" data-xnplan="${p.id}" title="Drag onto the calendar">::</span>`, xpTagColor(p), name(p.title, due(p)),
      `<button class="go2" data-act="xgplango" data-v="${p.id}">STARTED</button><button class="link" data-act="xntime" data-v="${p.id}">Set time</button>${x(p.id)}`)),
    ...todo.map(i => row(`${i.hound || i.pushes >= 2 ? ' hound' : ''}${i.warn ? ' warn' : ''}${i.wait ? ' wait' : ''}`, i.g && (i.left || i.open) ? `<span class="xlgrab" data-goal="${i.g.id}" title="Drag onto the calendar">::</span>` : '', i.g && !(i.hound || i.pushes >= 2) ? xpTagColor(i.g) : null,
      name(i.n, [i.left ? dur(i.left) : '', i.note].filter(Boolean).join(', '), i.g ? `data-act="xlgoal" data-v="${i.g.id}"` : `data-act="xnq" data-v="${XN_DUE[i.am]}"`),
      `${i.g ? (i.left || i.open ? `<button class="go2" data-act="xlgoallog" data-v="${i.g.id}">LOG</button>` : '') : `<button class="go2" data-act="xnq" data-v="${XN_DUE[i.am]}">LOG</button>`}${i.warn ? '' : `<button class="link" data-act="xllater" data-v="${esc(i.key)}">Later</button>`}`))];
  return `<div class="xltodo xnstrip"><div class="xltodoh"><h4 class="xlqh">NOT ON THE CALENDAR YET</h4></div>${rows.join('') || '<p class="mute xlnone">Nothing waiting.</p>'}</div>`;
}

/* --- Morning and Night Routine --- */
let xnRate = null, xnNight = false, xnHidden = '';
const XN_WIZ = ['q-sleep', 'q-wake', 'q-fellback'];   // these need times: the morning check-in asks for them
function xnWhich() { const h = new Date().getHours(); return xnNight || h >= 21 || h < 4 ? 'q-night' : h < 12 ? 'q-morning' : null; }
function xnItems(m, id) {
  const t = xpToday(), acts = xpDayActs(t);
  return ((m.quests.get(id) || {}).subs || []).map(s => { const leaf = s.need && s.need.length === 1 ? s.need[0] : s.q, q = m.quests.get(leaf);
    return q && {id: leaf, q, s, log: acts.filter(a => m.links(a).includes(leaf)).pop()}; }).filter(Boolean);
}
function xnRoutineHtml() {
  const r = xnWhich(), t = xpToday(); if (!r || !xpLive() || xpView !== t || xnHidden === t + r) return '';
  const m = xtModel(), q = m.quests.get(r); if (!q) return '';
  const l = xnItems(m, r), need = l.filter(i => !i.s.fail && !i.s.opt), n = need.filter(i => i.log).length, failed = l.some(i => i.s.fail && i.log);
  const night = r === 'q-night', bed = night && (xpDayRec(xpShift(t, 1)) || {}).bed;
  if (!xnNight && n === need.length && (!night || bed)) return '';   // all done: it gets out of the way
  return `<div class="xnr${night ? ' night' : ''}"><div class="xltodoh"><h3>${esc(q.title)}</h3><small>${failed ? 'failed today' : `${n} of ${need.length}`}</small><button class="link" data-act="xnedit" data-v="${r}">Edit</button><button class="link" data-act="xnhide" data-v="${r}">Hide</button></div>
    ${l.map(i => `<div class="xni${i.log ? (i.s.fail ? ' bad' : ' on') : i.s.fail ? ' fail' : ''}"><button class="xnb" data-act="xnpick" data-v="${i.id}" data-k="${r}"><b>${esc(i.q.title)}</b><span>${i.log ? stars(i.log.rating || 0) : i.s.fail ? 'only if it happened' : ''}</span></button>
      ${xnRate && xnRate.q === i.id ? `<div class="xnrate">${xpStarPick('xn', xnRate.rating)}<button class="go" data-act="xnsave">DONE</button></div>` : ''}</div>`).join('')}
    ${night ? `<div class="xnbed"><input type="time" id="xnAt" value="${bed ? xpHM(bed) : xpNowHM()}" aria-label="Bedtime"><button class="go xlbedbtn" data-act="xnbed">${bed ? 'BEDTIME SAVED' : 'GOING TO BED'}</button></div>` : ''}</div>`;
}
function xnSave() {
  if (!xnRate.rating) return flash('Pick a star rating');
  const m = xtModel(), q = m.quests.get(xnRate.q), r = xnRate.r, t = xpToday(), now = new Date();
  const k = q.id.slice(2), as = k === 'coffee' || k === 'adderall' ? {what: k} : xtAs(q.id);
  const a = {id: xpId('a'), kind: 'act', is_public: false, title: q.title, ...as, quests: [q.id], types: [r === 'q-night' ? 'Night' : 'Morning'], day: t, start: new Date(now - 6e4).toISOString(), end: now.toISOString(), minutes: 1, rating: xnRate.rating, people: [], places: [], created: now.toISOString()};
  const saves = [a];
  if (as.what === 'coffee' || as.what === 'adderall') { const rec = xpDayRec(t); if (rec) saves.push({...rec, [as.what]: true, acts: {...rec.acts, [as.what]: a.id}}); }
  if (r === 'q-night') { const w = as.what === 'fresh' ? 'minox' : as.what; if (XP_BEDQ.some(x => x[0] === w)) { const d = xpShift(t, 1), rec = xpDayRec(d) || {id: 'xd-' + d, kind: 'xpday', is_public: false, day: d}; saves.push({...rec, nacts: {...rec.nacts, [w]: a.id}}); } }
  xnRate = null; xpSave(saves, `${q.title}, done`);
}
function xnBedtime() {   // the night card's own button, and "Going to bed" below your day
  xnNight = true; xnHidden = ''; renderExpro();
  const c = document.querySelector('.xnr'); if (c) c.scrollIntoView({block: 'start', behavior: 'smooth'});
}

/* --- the calendar: tap a spot to log or plan there --- */
function xlgAt(day, min) {
  openModal('e');
  const g = draft.lg; if (!g) return;
  const at = min == null ? null : new Date(+new Date(day + 'T00:00') + min * 6e4), past = at && at < new Date();
  if (past) { $('s').value = loc(at); $('e').value = loc(new Date(Math.min(Date.now(), +at + 36e5))); updExp(); }
  else { g.mode = 'plan'; g.plan.day = day; if (min != null) { const hm = n => p2(Math.floor(n / 60) % 24) + ':' + p2(n % 60); g.plan.s = hm(min); g.plan.e = hm(min + 60); } }
  drawDraft();
}

/* --- the quest editor --- */
let xnQ = null;
function xnEdit(id) {
  const m = xtModel(), q = m.quests.get(id); if (!q) return;
  xnQ = {id, title: q.title, repeat: !!q.repeat, any: q.any || '', done: !!q.done, add: '', subs: (q.subs || []).filter(s => m.quests.has(s.q)).map(s => ({...s}))};
}
function xnEditHtml() {
  const m = xtModel(), f = xnQ;
  return `<div class="xlwiz xlsheet"><div class="xlcard xqcard xnq">
    <h2>Edit quest</h2>
    <div class="xnqh"><input data-xn="title" maxlength="80" value="${esc(f.title)}" aria-label="Quest name">${f.repeat ? '' : `<label class="chk"><input type="checkbox" data-xn="done"${f.done ? ' checked' : ''}> Complete</label>`}</div>
    <label class="chk"><input type="checkbox" data-xn="repeat"${f.repeat ? ' checked' : ''}> Repeats daily</label>
    <label>Sidequests</label>
    ${f.subs.map((s, i) => { const q = m.quests.get(s.q) || {title: s.title}, kids = (q.subs || []).map(x => m.quests.get(x.q)).filter(Boolean);
      return `<div class="xns"><b>${esc(q.title)}</b><select data-xnk="${i}"><option value="">Needed</option><option value="opt"${s.opt ? ' selected' : ''}>Optional</option><option value="fail"${s.fail ? ' selected' : ''}>Fails it</option></select>
        <button class="link" data-act="xnup" data-v="${i}"${i ? '' : ' disabled'}>Up</button><button class="link" data-act="xndown" data-v="${i}"${i < f.subs.length - 1 ? '' : ' disabled'}>Down</button><button class="xldx" data-act="xnrm" data-v="${i}" aria-label="Take ${esc(q.title)} out">x</button>
        ${kids.length ? `<div class="xnneed"><small>Only needs</small>${kids.map(k => `<button class="tag${(s.need || []).includes(k.id) ? ' on' : ''}" data-act="xnneed" data-v="${i}" data-k="${k.id}">${esc(k.title)}</button>`).join('')}</div>` : ''}</div>`; }).join('') || '<p class="mute">None.</p>'}
    <div class="xgadd"><input id="xnAdd" list="xnList" maxlength="60" autocomplete="off" placeholder="Add a sidequest" value="${esc(f.add)}"><button class="go2" data-act="xnadd">ADD</button></div>
    <datalist id="xnList">${[...new Set([...m.quests.values()].map(q => q.title))].map(t => `<option value="${esc(t)}">`).join('')}</datalist>
    ${f.subs.length ? `<label>Done when any of them (leave empty for all needed)</label><input type="number" min="1" data-xn="any" value="${f.any}">` : ''}
    <div class="xlbtns"><button class="go" data-act="xnqsave">SAVE</button><button class="go2" data-act="xnqx">CANCEL</button></div></div></div>`;
}
function xnAdd() {
  const f = xnQ, v = f.add.trim(); if (!v) return;
  const m = xtModel(), have = xlgFind(m, v), above = new Set(); (function up(i) { if (above.has(i)) return; above.add(i); (m.parents.get(i) || []).forEach(up); })(f.id);
  if (have && above.has(have.id)) return flash(`"${have.title}" already holds this one`);
  const id = have ? have.id : 'q-s-' + xqHash(f.id + '/' + xlgNorm(v));
  if (!f.subs.some(s => s.q === id)) f.subs.push({q: id, title: have ? undefined : v});
  f.add = '';
}
function xnQSave() {
  if (xnQ.add.trim()) xnAdd();
  const f = xnQ, m = xtModel(), q = m.quests.get(f.id), title = f.title.trim(); if (!title) return flash('Give it a name');
  const made = f.subs.filter(s => !all.some(x => x.id === s.q)).map(s => m.quests.get(s.q) || {id: s.q, kind: 'quest', is_public: false, title: s.title, tags: []});
  const {built, used, ...rest} = q;
  const next = {...rest, title, repeat: f.repeat ? 'd' : undefined, any: f.subs.length && +f.any > 0 ? +f.any : undefined, done: !f.repeat && f.done ? q.done || xpToday() : undefined,
    subs: f.subs.length ? f.subs.map(({title, ...s}) => s) : undefined};
  const goal = q.goal && all.find(x => x.id === q.goal && x.kind === 'goal');   // a goal's quest: finishing it finishes the goal
  const also = goal && !f.repeat && !!goal.done !== !!f.done ? [{...goal, done: f.done ? xpToday() : undefined}] : [];
  xnQ = null;
  xpSave(JSON.parse(JSON.stringify([next, ...made], (k, v) => k === 'used' || k === 'built' ? undefined : v)).concat(also), `"${title}" saved`);
}
function xnRedraw() { const c = document.querySelector('.xnq'), y = c ? c.scrollTop : 0; renderExpro(); const n = document.querySelector('.xnq'); if (n) n.scrollTop = y; }

/* --- clicks, typing and dragging --- */
document.addEventListener('click', ev => {
  if (page !== 'expro') return;
  const b = ev.target.closest('[data-act^="xn"]'); if (!b) return;
  const a = b.dataset.act, v = b.dataset.v, k = b.dataset.k;
  if (b.closest('summary')) ev.preventDefault();
  if (a === 'xnpick') {
    const m = xtModel(), i = xnItems(m, k).find(x => x.id === v); if (!i) return;
    if (XN_WIZ.includes(v)) { xpWizOpen(xpToday()); return renderExpro(); }
    if (i.log) return openModal('e', all.find(x => x.id === i.log.id));
    xnRate = xnRate && xnRate.q === v ? null : {q: v, r: k, rating: 0}; renderExpro();
  }
  else if (a === 'xnsave' && xnRate) xnSave();
  else if (a === 'xnq') xlgFor(v, 'done');
  else if (a === 'xnhide') { xnHidden = xpToday() + v; xnNight = false; renderExpro(); }
  else if (a === 'xnbed') { xpBed = {at: xpNowHM()}; xnNight = false; xpBedSave(false); }
  else if (a === 'xntime') { const p = all.find(x => x.id === v); if (!p) return; xpEvOpen(null, p.due && p.due >= xpToday() ? p.due : xpToday(), Math.min(23, new Date().getHours() + 1) * 60); Object.assign(xpEv, {title: p.title, types: [...(p.types || [])], quests: p.quests, planId: p.id, notes: p.desc || ''}); renderExpro(); }
  else if (a === 'xnstart') { const e = all.find(x => x.id === xpEv.id); xpEv = null; if (e) xlgStart({title: e.title, quests: e.quests || [], types: e.types || [], ev: e.id}); }
  else if (a === 'xnedit') { xtSel = null; xnEdit(v); renderExpro(); }
  else if (!xnQ) return;
  else if (a === 'xnqx') { xnQ = null; renderExpro(); }
  else if (a === 'xnqsave') xnQSave();
  else if (a === 'xnadd') { xnAdd(); xnRedraw(); }
  else if (a === 'xnrm') { xnQ.subs.splice(+v, 1); xnRedraw(); }
  else if (a === 'xnup' || a === 'xndown') { const i = +v, j = a === 'xnup' ? i - 1 : i + 1, l = xnQ.subs; [l[i], l[j]] = [l[j], l[i]]; xnRedraw(); }
  else if (a === 'xnneed') { const s = xnQ.subs[+v], l = s.need || [], n = l.includes(k) ? l.filter(x => x !== k) : [...l, k]; s.need = n.length ? n : undefined; xnRedraw(); }
});
document.addEventListener('input', ev => {
  const e = ev.target; if (page !== 'expro' || !xnQ || !e.dataset) return;
  if (e.id === 'xnAdd') xnQ.add = e.value;
  else if (e.dataset.xn) xnQ[e.dataset.xn] = e.type === 'checkbox' ? e.checked : e.value;
});
document.addEventListener('change', ev => {
  const e = ev.target; if (page !== 'expro' || !xnQ || !e.dataset) return;
  if (e.dataset.xnk != null) { const s = xnQ.subs[+e.dataset.xnk]; s.opt = e.value === 'opt' || undefined; s.fail = e.value === 'fail' || undefined; }
  else if (e.dataset.xn === 'repeat') xnRedraw();
});
document.addEventListener('keydown', ev => { if (page === 'expro' && ev.target.id === 'xnAdd' && ev.key === 'Enter') { ev.preventDefault(); xnAdd(); xnRedraw(); } });
// drag something planned without a time onto the calendar: it gets that time (and goes to Google)
let xnDrag = null;
document.addEventListener('pointerdown', ev => {
  const h = page === 'expro' && ev.target.closest('[data-xnplan]'); if (!h) return;
  ev.preventDefault(); xnDrag = all.find(x => x.id === h.dataset.xnplan);
});
document.addEventListener('pointermove', ev => {
  if (!xnDrag) return;
  let gh = $('xlGhost'); if (!gh) { gh = document.createElement('div'); gh.id = 'xlGhost'; gh.className = 'xlghost'; document.body.appendChild(gh); }
  gh.textContent = xnDrag.title; gh.style.left = ev.clientX + 12 + 'px'; gh.style.top = ev.clientY + 12 + 'px';
  document.querySelectorAll('.xlcol.drop').forEach(c => c.classList.remove('drop'));
  const u = document.elementFromPoint(ev.clientX, ev.clientY), col = u && u.closest('.xlcol'); if (col) col.classList.add('drop');
});
document.addEventListener('pointerup', ev => {
  const p = xnDrag; if (!p) return; xnDrag = null;
  const gh = $('xlGhost'); if (gh) gh.remove();
  const u = document.elementFromPoint(ev.clientX, ev.clientY), col = u && u.closest('.xlcol'); if (!col) return;
  const g = col.closest('.xlgrid'), m = Math.max(0, Math.min(1380, Math.round((+g.dataset.lo + (ev.clientY - col.getBoundingClientRect().top) / +g.dataset.px * 60) / 15) * 15));
  xpSave([{id: xpId('ev'), kind: 'event', is_public: false, created: new Date().toISOString(), title: p.title, types: p.types, quests: p.quests, notes: p.desc, day: col.dataset.day, start: m, len: 60}], `"${p.title}" is at ${xpMinTxt(m)}`).then(ok => ok && xpDelete([p.id], false));
});
