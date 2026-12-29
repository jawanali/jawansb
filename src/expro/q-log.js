/* ===== EXPRO, part 3: THE QUEST FORM. The form itself (notes, photos, preview card, Public) lives in public/app.js;
   this fills in the rest, on EXP and EXPRO alike.
   - THE TREE: pick a Type 1 and it branches into its Type 2s, and so on down. Point at a type to peek at what's inside it. Tap a
     type to pick it, its x to take it out. Next to the deepest one are the others at its level: tap one and the quest is both.
     The box at the end of the branch finds a type or makes a new one. Until you pick, the same three buttons as beside + NEW QUEST
     are on top, with the quests they show (q-page.js).
   - THE TITLE is the deepest type (or several, A & B), big and outlined like on EXP. Right-click a picked type (hold it, on a
     phone) to make that one the title, or to write your own.
   - DUE or DONE. Due is a task for today unless you pick another day; "Anticipate" opens a guess of when and how long. A guess
     moves on with the task; "Fixed" (Google's events, and what you put in the calendar's hours) stays where it is.
     Done asks when it was and how long. Start, end and length: any two give the third.
   - A PIECE: open something on your list, add a type under it, mark it done: that piece is logged, its time counts toward everything
     above it, and what it's a piece of stays on your list (you can say it's finished too).
   app.js calls qFormOpen, qFormDraw, qFormItem and qFormSave. --- */

let qF = null;   // what's in the form: {type, parts, mode (due, done, now), fixed, ant (the guess is open), keep, day, s, e, lh, lm, f, bonus, was0 (the type it had), saved (it exists already), g (its Google link), want (a calendar picked by hand)}
const qClone = x => JSON.parse(JSON.stringify(x || {}));
const qPlain = h => { const d = document.createElement('div'); d.innerHTML = h.replace(/<\/p>/g, '</p>\n'); return d.textContent.trim(); };
const qLenOf = l => l.len || (l.dateOnly ? l.minutes : 0) || 0;
const qPart = (o = {}) => ({k: qId('p'), type: null, done: undefined, at: undefined, f: {}, note: '', ...o});
const qFPart = el => { const w = el.closest('[data-pt]'); return w ? qF.parts.find(p => p.k === w.dataset.pt) : null; };
const qFT = () => qGet(qF && qF.type);
// the levels a part adds below the quest's own types
const qPartOwn = p => { const up = new Set(qChain(qFT()).map(t => t.id)); return qChain(qGet(p.type)).filter(t => !up.has(t.id)); };
// the next level's types go inside the quest (rather than deeper into its own path) once it's saved or has something inside
const qFInside = () => !!qFT() && qF.parts.length > 0;   // several picked at the deepest level

// a quest's status as the form's buttons
const qModeOf = l => ({running: 'now', due: 'due'})[qStateOf(l)] || 'done';
function qFormOpen(old, pre) {
  const o = old || {}, lk = (old && (qCfg().gmap || {})[old.id]) || {};
  qF = {type: qGet(o.type) ? o.type : pre.type || null, parts: (o.parts || []).map(p => qPart(qClone(p))), mode: old ? qModeOf(o) : pre.done || (pre.s && +new Date(qAt(pre.day || qToday(), qHMmin(pre.e || pre.s))) < Date.now()) ? 'done' : 'due', was0: old && ['due', 'running'].includes(qStateOf(qGet(old.id) || old)) ? old.type : null, keep: undefined, worked: o.worked,
    fixed: old ? !qTask({...(qGet(old.id) || old), state: 'due'}) && qStateOf(qGet(old.id) || old) !== 'running' : !!pre.fixed || !!pre.g,
    day: o.day || pre.day || qToday(), s: o.start && !o.dateOnly ? qHM(o.start) : pre.s || '', e: o.end && !o.dateOnly ? qHM(o.end) : pre.e || '', lh: 0, lm: 0, rec: [], guess: !!pre.guess, f: qClone(o.f), bonus: o.bonus || 0, daily: !!o.daily, nm: o.nm || '', nmT: o.nmT || '',
    start: o.start, running: qStateOf(o) === 'running' && !!old, saved: !!old && !old.draft && !!o.type, pubSet: !!old, g: pre.g || null, like: pre.like || [], all: !!pre.all, skip: new Set(), gt: lk.t, want: lk.want || '', pkQ: pre.find || ''};
  qSetLen(qLenOf(o) || pre.len || 0);
  if (qGet(qF.type)) qFold();   // (one type inside it, the old way: that's its type)
  if (qF.mode !== 'now' && qF.s) {   // (both times known: that's its length; one and a length: the other)
    if (qF.e) qSetLen(old && o.end && !o.dateOnly ? Math.floor(+new Date(o.end) / 6e4) - Math.floor(+new Date(o.start) / 6e4) : qWrap(qHMmin(qF.e) - qHMmin(qF.s)));
    else if (qLen()) qF.e = qHMof(qHMmin(qF.s) + qLen());
  }
  qF.ant = !!(qF.s || qF.e || qLen() || qF.bonus);
  if (!old && qFT()) { $('pub').checked = qTypePub(qFT()); qFillLast(); }
}
// answers start from last time (sets, choices, tags), so it's quick to log again
function qFillLast(p) {
  const t = p ? qGet(p.type) : qFT(); if (!t) return;
  const vals = p ? p.f : qF.f, fds = (p ? qPartOwn(p).flatMap(x => x.fields || []) : qFields(t)).filter(f => ['sets', 'choice', 'multi'].includes(f.kind) && vals[f.id] == null); if (!fds.length) return;
  const u = qUnderAll(t), last = qLogs().filter(l => qHas(l, u) && l.id !== draft.editId).sort((a, b) => (b.start || '').localeCompare(a.start || ''));
  fds.forEach(fd => { for (const l of last) { const v = [l, ...(l.parts || [])].map(x => (x.f || {})[fd.id]).find(x => x != null); if (v != null) { vals[fd.id] = JSON.parse(JSON.stringify(v)); return; } } });
}
function qPartAdd(type) {   // a deeper type, into a quest that's going on (or done today): it happens now
  const w = qWhen(), live = ['running', 'done'].includes(w.state), p = qPart({type, done: live || undefined, at: live && (w.state === 'running' || qF.day === qToday()) ? new Date().toISOString() : undefined});
  qF.parts.push(p); qFillLast(p); return p;
}
function qTypeSet(id) {   // the quest's own type, deeper or somewhere else
  qF.type = id; qF.pkQ = '';
  const t = qFT(); if (!t) return;
  const ok = qUnder(id), off = qF.parts.filter(p => p.type === id || !ok.has(p.type));   // what's inside has to fit under its new type
  if (off.length) { qF.parts = qF.parts.filter(p => !off.includes(p)); flash(`Took out ${off.map(p => (qGet(p.type) || {name: 'an item'}).name).join(', ')}: not inside ${t.name}`); }
  if (!qF.pubSet) $('pub').checked = qTypePub(t);
  qFillLast();
}

/* --- start, end and length: any two give the third. What you typed last stays, the one you haven't touched gives way
   (qF.rec = what you've typed, latest first). A box you clear stays blank. --- */
const qWrap = m => ((m % 1440) + 1440) % 1440;
const qHMof = m => { m = qWrap(m); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
const qLen = () => qF.lh * 60 + qF.lm;
const qSetLen = m => { qF.lh = Math.floor(m / 60); qF.lm = m % 60; };
function qTouch(k) {
  const f = qF, has = x => x === 'len' ? qLen() > 0 : !!f[x], sure = x => f.rec.includes(x);
  const guess = k !== 'len' && f.guess && !sure(k) && !sure('len');   // only where you double-clicked the calendar
  f.rec = f.rec.filter(x => x !== k);
  if (!has(k)) { if (guess) qSetLen(0); }
  else {
    f.rec.unshift(k);
    const keep = [...(f.running ? ['s'] : []), ...f.rec, 's', 'e', 'len'].find(x => x !== k && has(x)), third = ['s', 'e', 'len'].find(x => x !== k && x !== keep);
    if (keep && f.mode !== 'now' && !(f.guess && keep !== 'len' && !sure(keep) && !has(third))) {
      const s = qHMmin(f.s), e = qHMmin(f.e);
      if (third === 'len') qSetLen(qWrap(e - s)); else if (third === 's') f.s = qHMof(e - qLen()); else f.e = qHMof(s + qLen());
      f.rec = f.rec.filter(x => x !== third);
    }
  }
  qPastMidnight();
}
// just after midnight, something that ended today and started before midnight started yesterday
function qPastMidnight() {
  const f = qF; if (f.back) { f.day = qShift(f.day, 1); f.back = false; }
  if (!f.s || !f.e || f.e >= f.s || ['due', 'now'].includes(f.mode) || f.day !== qToday()) return;
  const ago = Date.now() - +new Date(qAt(f.day, qHMmin(f.e)));
  if (ago >= 0 && ago < 6 * 36e5) { f.day = qShift(f.day, -1); f.back = true; }
}

/* --- what it is, from the button and the times --- */
function qWhen(f = qF) {
  const now = Date.now(), len = f.lh * 60 + f.lm, usual = () => len || qUsual(qFT());
  let start = null, end = null, dateOnly = false;
  if (f.mode === 'now') start = f.running && f.s ? new Date(qAt(f.day, qHMmin(f.s))) : new Date(now);   // (already running: keeps its start)
  else if (f.s) { start = new Date(qAt(f.day, qHMmin(f.s))); if (f.e && f.e !== f.s) { end = new Date(qAt(f.day, qHMmin(f.e))); if (end < start) end = new Date(+end + 864e5); if (len >= 1440 && qHMof(qHMmin(f.s) + len) === f.e) end = new Date(+start + len * 6e4); } else if (len) end = new Date(+start + len * 6e4); }   // (the same start and end: no length, not a whole day)
  else if (f.e) { end = new Date(qAt(f.day, qHMmin(f.e))); start = new Date(+end - (f.mode === 'due' ? usual() : Math.max(1, len)) * 6e4); }
  else { dateOnly = true; start = new Date(qAt(f.day, 720)); }
  const state = {now: 'running', due: 'due', done: 'done'}[f.mode];
  if (state === 'running') end = null;
  return {start, end, dateOnly, state, task: state === 'due' && !(f.fixed && (!dateOnly || f.g || f.gt)), minutes: dateOnly ? len : end ? Math.max(1, Math.round((end - start) / 6e4)) : len, len: len || (state === 'due' && end ? Math.round((end - start) / 6e4) : 0)};
}
// what it comes to, in a line
function qStateHtml() {
  const e = qF, w = qWhen(), st = w.state, x = st === 'done' ? (qDrain(qFT()) ? -1 : 1) * Math.max(1, w.minutes || 0) + (e.worked ? 0 : +e.bonus || 0) : 0;
  const long = st !== 'running' && w.minutes > 1 ? dur(w.minutes) : '', at = w.dateOnly ? '' : qClock(qMin(w.start.toISOString())) + (w.end ? ' - ' + qClock(qMin(w.end.toISOString())) : '');
  const bits = st === 'done' ? [w.dateOnly ? 'no set time' : at, long, `${x < 0 ? '' : '+'}${x} EXP`] : st === 'due' ? [qUpDay(qDay(w.start)) + (at ? (w.task ? ', around ' : ', ') + at : ''), long && (w.task ? 'about ' : '') + long] : ['since ' + at];
  return `<p class="qstate ${st}"><b>${{done: 'Done', due: 'Due', running: 'Running'}[st]}</b>${bits.filter(Boolean).map(b => ' · ' + b).join('')}</p>
    ${w.dateOnly || e.g || e.gt ? '' : qGPickLogHtml()}`;
}
const qModesHtml = () => (qF.running ? [['now', 'Running'], ['done', 'Done']] : [['due', 'Due'], ['done', 'Done']]).map(([m, l]) => `<button type="button" class="tag${qF.mode === m ? ' on' : ''}" data-act="qgmode" data-v="${m}" aria-pressed="${qF.mode === m}">${l}</button>`).join('');
function qWhenHtml() {
  const e = qF, due = e.mode === 'due', ed = k => `data-ew="${k}"`, clr = (k, l) => `<button type="button" class="link qclr" data-act="qgclr" data-v="${k}" aria-label="Clear the ${l}"${e[k] ? '' : ' hidden'}>Clear</button>`;
  const day = `<label>${due ? 'Day' : 'Date'}<input type="date" ${ed('day')} value="${e.day || ''}"></label>`, now = k => due ? '' : `<button type="button" class="nowb" data-act="qgnow" data-v="${k}" title="Right now" aria-label="Right now">${Q_CLOCK}</button>`;
  const times = `<label>Start<span class="nowrow"><input type="time" ${ed('s')} value="${e.s || ''}">${now('s')}</span>${clr('s', 'start')}</label>
      <label>End<span class="nowrow"><input type="time" ${ed('e')} value="${e.e || ''}">${now('e')}</span>${clr('e', 'end')}</label>
      <label>Length<span class="qlen"><input type="number" min="0" max="48" ${ed('lh')} value="${e.lh || ''}" placeholder="0" aria-label="Hours">h<input type="number" min="0" max="59" ${ed('lm')} value="${e.lm || ''}" placeholder="0" aria-label="Minutes">m</span></label>`;
  const bonus = `<label class="qbonus">Bonus EXP when finished<input type="number" min="0" step="5" data-ew="bonus" value="${e.bonus || ''}" placeholder="0"></label>`;
  return `<div class="qdue"><div class="qmodes">${qModesHtml()}</div>${due ? day : ''}${due ? `<button type="button" class="link qantb" data-act="qgant" aria-expanded="${e.ant}">${e.ant ? '&#9652;' : '&#9662;'} Anticipate</button>` : ''}</div>
    ${due && !e.ant ? '' : `<div class="qwhen${due ? ' ant' : ''}">${due ? '' : day}${times}</div>${due ? `<div class="qdue2"><span class="qfixb">${qFixHtml()}</span>${bonus}</div>` : e.bonus ? bonus : ''}`}
    <label class="chk qdaily"${qFAhead() ? '' : ' hidden'}><input type="checkbox" id="qDaily"${e.daily ? ' checked' : ''}> Remind me every day until then</label>
    <div class="qstbox">${qStateHtml()}</div>`;
}
const qFAhead = () => qF.mode === 'due' && qF.day > qToday();   // due on a later day
const qFixHtml = () => qF.s || qF.e ? `<span class="qmodes">${[['', 'A guess'], ['1', 'Fixed']].map(([v, l]) => `<button type="button" class="tag${!!v === !!qF.fixed ? ' on' : ''}" data-act="qgfix" data-v="${v}" title="${v ? 'It stays at that time' : 'If it isn\'t done that day, it moves to the next'}">${l}</button>`).join('')}</span>` : '';
// the same, with the boxes left where they are, so you can keep typing in the one you're in
function qWhenSync(src) {
  const box = $('qWhen');
  box.querySelectorAll('[data-ew]').forEach(x => { if (x !== src && !x.disabled) { const v = String(qF[x.dataset.ew] || ''); if (x.value !== v) x.value = v; } });
  box.querySelectorAll('.qclr').forEach(x => { x.hidden = !qF[x.dataset.v]; });
  box.querySelector('.qmodes').innerHTML = qModesHtml(); box.querySelector('.qstbox').innerHTML = qStateHtml();
  box.querySelector('.qdaily').hidden = !qFAhead();
  const fx = box.querySelector('.qfixb'); if (fx) fx.innerHTML = qFixHtml();
}

/* --- drawing --- */
const Q_GEAR = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8.4" stroke-width="3.2" stroke-dasharray="2.7 2.7"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2.2"/></svg>';
const Q_CLOCK = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/></svg>';
function qFormDraw(src) {
  if (!qF) return;
  const w = qWhen();
  $('qUp').innerHTML = qLevelsHtml(); $('qQuest').innerHTML = qF.g || qF.gt ? `<p class="mute qsmall">On Google Calendar: ${esc(qF.g ? qF.g.t : qF.gt)}${qF.g ? ' <button type="button" class="link" data-act="qghide">Delete it here</button>' : ''}</p>${qLikeHtml()}` : '';
  if (src) qWhenSync(src); else $('qWhen').innerHTML = qWhenHtml();
  $('qFields').parentElement.hidden = $('qTags').parentElement.hidden = true;   // (fields sit under the level that asks for them)
  $('go').textContent = draft.editId && !wasDraft() ? 'SAVE CHANGES' : w.state === 'due' ? 'ADD IT' : 'LOG IT';
  const more = qLikePicked().length; if (more) $('go').textContent = `SAVE ALL ${more + 1}`;
}
/* --- THE LEVELS: Type 1, Type 2... each with its fields, then the next level to pick --- */
// what this type has inside it in its other places, one tap to have it here too
const qAway = t => t && qShared(t) ? [...new Map(qSame(t).filter(x => x.id !== t.id).flatMap(x => qKids(x.id)).filter(x => !x.archived && !qKids(t.id).some(k => key(k.name) === key(x.name))).map(x => [key(x.name), x])).values()] : [];
const qAwayHtml = (t, where) => qAway(t).map(x => `<li class="off"><button type="button" class="chip qaway" data-act="qgaway" data-v="${where}" data-k="${esc(x.name)}" title="From ${esc(qPath(x))}">+ ${esc(x.name)}</button></li>`).join('');
// tap a type and it's this quest's type; tap it again and it isn't. At the deepest level you can pick several (Bench & Squat):
// then the quest sits at the level above, with the ones you picked in qF.parts
const qPartTop = p => qPartOwn(p)[0];
const qPicked = () => qF.parts.map(qPartTop).filter(Boolean);
const qTitleCands = () => [...qChain(qFT()), ...qF.parts.map(p => qPartOwn(p).slice(-1)[0]).filter(Boolean)];
const qTitleDef = () => qF.parts.length ? qF.parts.map(p => qPartOwn(p).slice(-1)[0]).filter(Boolean) : [qFT()].filter(Boolean);
const qTitlePick = () => { const c = qTitleCands(), want = [].concat(qF.nmT || []), p = c.filter(x => want.includes(x.id)); return p.length ? p : qTitleDef(); };
/* --- the types you could pick: most used first (the first few; the arrow shows them all). Typing in the box filters them (an odd
   one surfaces as it matches); Enter picks the one with exactly that name, or makes a new one. --- */
const Q_PKN = 8;
// one you could pick, faded; pointing at it shows what's inside
const qOffLi = (t, act, at) => `<li class="off" style="--c:${qColor(t)}"><span class="qhov">${qNode(t, {off: true, act})}${qPeek(t, false, act)}</span>${at ? `<small>${esc(at)}</small>` : ''}</li>`;
const qMoreLi = (act, all, n) => `<li class="off"><button type="button" class="link qpkall" data-act="${act}">${all ? '&#9652; fewer' : `&#9662; all ${n}`}</button></li>`;
const qUses = () => { const n = new Map(); qLogs().forEach(l => new Set([...qChain(qGet(l.type)), ...(l.parts || []).flatMap(p => qChain(qGet(p.type)))].map(x => x.id)).forEach(id => n.set(id, (n.get(id) || 0) + 1))); return n; };
const qByUse = (l, use) => l.sort((a, b) => (use.get(b.id) || 0) - (use.get(a.id) || 0) || a.name.localeCompare(b.name));
function qPkListHtml() {
  const multi = qF.parts.length > 0, picked = qPicked(), use = qUses(), q = key((qF.pkQ || '').trim());
  const opts = qByUse(qKids(qF.type).filter(x => !x.archived && !picked.includes(x)), use), act = multi ? 'qgtog' : 'qgset';
  if (q && !qF.type) {   // nothing picked yet: the box finds a type at any level, and says where it is
    const l = qTypes().filter(t => !t.archived && key(t.name).includes(q)).sort((a, b) => (key(b.name).startsWith(q) - key(a.name).startsWith(q)) || (use.get(b.id) || 0) - (use.get(a.id) || 0) || qPath(a).localeCompare(qPath(b))).slice(0, 10);
    return `${l.some(t => key(t.name) === q) ? '' : `<li class="off"><button type="button" class="link qpkmk" data-act="qgmk">+ New Type 1: ${esc(qF.pkQ.trim())}</button></li>`}${l.map(t => qOffLi(t, 'qgset', t.parent ? qWhere(t) : '')).join('')}`;
  }
  const hits = q ? opts.filter(x => key(x.name).includes(q)).sort((a, b) => key(b.name).startsWith(q) - key(a.name).startsWith(q)) : qF.pkAll ? opts : opts.slice(0, Q_PKN);
  const same = q && (opts.some(x => key(x.name) === q) || picked.some(x => key(x.name) === q));
  return `${q && !same ? `<li class="off"><button type="button" class="link qpkmk" data-act="qgmk">+ New: ${esc(qF.pkQ.trim())}</button></li>` : ''}${hits.map(x => qOffLi(x, act)).join('')}${q ? '' : qAwayHtml(qFT(), 'main')}${!q && opts.length > Q_PKN ? qMoreLi('qgpkall', qF.pkAll, opts.length) : ''}${q && !hits.length && same ? '<li class="off"><small>Already picked</small></li>' : ''}`;
}
// the end of a branch: the box, then what you could pick there
const qPkHtml = () => { const n = qChain(qFT()).length + 1; return `<li class="off qpk"><span class="qenrow"><input enterkeyhint="done" class="qnew qpkin" data-qnew="main" value="${esc(qF.pkQ || '')}" placeholder="${qFT() ? `Type ${n}: find or make` : 'Find any type, or make a new Type 1'}" autocomplete="off" autocorrect="off" autocapitalize="words" spellcheck="false">${Q_ENTER}</span></li><div id="qPkL">${qPkListHtml()}</div>`; };
function qTitleMenu(t) {
  const usual = !(qF.nm || '').trim() && !(qF.nmT || []).length, tt = qTitlePick();
  return [...(!(qF.nm || '').trim() && tt.length === 1 && tt[0] === t ? [] : [['Make this the title', () => { qFormRead(); qF.nm = ''; qF.nmOn = false; qF.nmT = [t.id]; qFormDraw(); }]]),
    ['Write a title', () => { qFormRead(); qF.nmOn = true; qFormDraw(); const i = document.querySelector('#modal .qnmin'); if (i) i.focus(); }],
    ...(usual ? [] : [[`Usual title: ${qTitleDef().map(x => x.name).join(' & ')}`, () => { qFormRead(); qF.nm = ''; qF.nmOn = false; qF.nmT = ''; qFormDraw(); }]])];
}
function qLevelsHtml() {
  const t = qFT(), chain = qChain(t), multi = qF.parts.length > 0, use = qUses(), own = (qF.nm || '').trim() || qF.nmOn, tt = own ? [] : qTitlePick();
  const fields = (fds, box) => fds.length ? `<div class="qlevf">${fds.map(box).join('')}</div>` : '';
  const node = (x, act) => `<span class="qfn"><button type="button" class="chip${tt.includes(x) ? ' big' : ''}" style="${qChipStyle(x)}" data-ty="${x.id}" data-on="1" data-act="qgmenu" title="${tt.includes(x) ? 'The title. ' : ''}Right-click: title, settings">${esc(x.name)}</button><button type="button" class="qfx" data-act="${act}" data-v="${x.id}" aria-label="Take out ${esc(x.name)}">x</button></span>`;
  const title = own ? `<li class="qown"><input class="qnmin" data-ew="nm" value="${esc(qF.nm || '')}" placeholder="Your title" autocomplete="off"><button type="button" class="qfx" data-act="qgnmx" aria-label="Use the usual title">x</button></li>` : '';
  const level = i => {   // a picked type, then what's under it; beside the deepest one, the others at its level
    const x = chain[i], last = i === chain.length - 1, sibs = last && i > 0 && !multi ? qByUse(qKids(x.parent).filter(y => !y.archived && y !== x), use) : [];
    const under = !last ? level(i + 1) : multi ? qF.parts.map(q => { const l = qPartOwn(q), fds = l.flatMap(y => y.fields || []), into = fds.length ? `<div class="qpt" data-pt="${q.k}">${fds.map(f => qFieldHtml(f, q.f, q.k)).join('')}</div>` : ''; return l.reduceRight((h, y) => `<li class="pk" style="--c:${qColor(y)}">${node(y, 'qgtog')}${h.startsWith('<li') ? `<ul>${h}</ul>` : h}</li>`, into); }).join('') + title + qPkHtml() : title + qPkHtml();
    return `<li class="pk" style="--c:${qColor(x)}">${node(x, 'qgcut')}${fields(x.fields || [], f => qFieldHtml(f))}<ul>${under}</ul></li>${sibs.slice(0, qF.sibAll ? sibs.length : 5).map(y => qOffLi(y, 'qgsib')).join('')}${sibs.length > 5 ? qMoreLi('qgsiball', qF.sibAll, sibs.length) : ''}`;
  };
  const w = qPieceOf();
  return `${t || !qKids(null).some(x => !x.archived) ? '' : `<div class="qfq">${qQuickTog(true)}<span class="qrecent" id="qFQuick">${qQuickHtml(true)}</span></div>`}
    <ul class="qtr qft">${t ? level(0) : qPkHtml()}</ul>
    ${w ? `<label class="chk qkeep"><input type="checkbox" id="qKeep"${qKeeps() ? ' checked' : ''}> ${esc(w.name)} stays on your list</label>` : ''}`;
}
// finishing a piece of something on your list: what it's a piece of (or nothing)
function qPieceOf() {
  const o = qGet(qF.was0); if (!o || qF.mode !== 'done' || !qFT()) return null;
  const old = qGet(draft.editId) || {};
  return (qF.type !== o.id && qUnder(o.id).has(qF.type)) || (qF.type === o.id && qF.parts.length && !(old.parts || []).length) ? o : null;
}
const qKeeps = () => { const o = qPieceOf(); return !!o && (qF.keep != null ? qF.keep : qChain(o).length > 1); };   // (a Type 1 is a whole area of life, not something you finish)
// one picked: it's simply the quest's type again
function qFold() {
  if (qF.parts.length !== 1) return; const p = qF.parts[0];
  qF.type = p.type; qF.f = {...qF.f, ...(p.f || {})}; qF.parts = [];
}
// the search box: any type at any level, by name
// one field, by kind. Values live in qF.f[field id] (a part's in its own f)
function qFieldHtml(fd, vals = qF.f, at = '') {
  const v = vals[fd.id], id = esc(fd.id), lab = `<label>${esc(fd.name)}${fd.unit ? ` <small>(${esc(fd.unit)})</small>` : ''}</label>`;
  if (fd.kind === 'number') return `<div class="qfield">${lab}<input type="number" step="any" data-qv="${id}" value="${v ?? ''}"></div>`;
  if (fd.kind === 'date') return `<div class="qfield">${lab}<input type="date" data-qv="${id}" value="${v || ''}"></div>`;
  if (fd.kind === 'choice') return `<div class="qfield">${lab}<input data-qv="${id}" list="ql-${id}${at}" value="${esc(v || '')}" autocomplete="off" placeholder="Pick or type a new one"><datalist id="ql-${id}${at}">${(fd.options || []).map(o => `<option value="${esc(o)}">`).join('')}</datalist></div>`;
  if (fd.kind === 'multi' || fd.kind === 'tags') {
    const l = v || [], known = fd.kind === 'tags' ? qTagValues(fd) : fd.options || [];
    return `<div class="qfield">${lab}<div class="qchips">${l.map((x, i) => `<span class="chip ${fd.kind === 'tags' ? 'tchip' : ''}">${esc(x)}<button type="button" class="x" data-act="qgmx" data-k="${id}" data-v="${i}" aria-label="Remove">x</button></span>`).join('')}
      ${known.filter(o => !l.includes(o)).slice(0, 24).map(o => `<button type="button" class="tag qopt" data-act="qgmadd" data-k="${id}" data-v="${esc(o)}">${esc(o)}</button>`).join('')}</div>
      <div class="qenrow"><input enterkeyhint="done" data-qm="${id}" placeholder="${fd.kind === 'tags' ? 'Add a tag, then Enter' : 'Add one, then Enter'}" autocomplete="off">${Q_ENTER}</div></div>`;
  }
  if (fd.kind === 'sets') {
    const l = v && v.length ? v : [{w: '', r: ''}];
    return `<div class="qfield">${lab}<div class="qsets">${l.map((s, i) => `<div><input type="number" step="any" data-qs="${id}:${i}:w" value="${s.w}" placeholder="weight"><span>x</span><input type="number" data-qs="${id}:${i}:r" value="${s.r}" placeholder="reps"><button type="button" class="ib" data-act="qgsetx" data-k="${id}" data-v="${i}" aria-label="Remove set">x</button></div>`).join('')}</div>
      <button type="button" class="link" data-act="qgaset" data-v="${id}">+ add a set</button></div>`;
  }
  return `<div class="qfield">${lab}<input data-qv="${id}" value="${esc(v || '')}" autocomplete="off"></div>`;
}
// tags you've used in this field before (most used first)
function qTagValues(fd) { const n = new Map(); qLogs().forEach(l => [l, ...(l.parts || [])].forEach(x => ((x.f || {})[fd.id] || []).forEach(t => n.set(t, (n.get(t) || 0) + 1)))); return [...n.entries()].sort((a, b) => b[1] - a[1]).map(x => x[0]); }

/* --- reading the inputs back --- */
function qFormRead() {
  if (!qF || !$('qWhen').querySelector('[data-ew]')) return;
  const S = $('secs'), F = x => (qFPart(x) || qF).f;
  S.querySelectorAll('[data-ew]').forEach(x => { if (x.disabled) return; const k = x.dataset.ew; qF[k] = ['lh', 'lm', 'bonus'].includes(k) ? Math.max(0, +x.value || 0) : k === 'day' ? x.value || qToday() : x.value; });
  S.querySelectorAll('[data-eg]').forEach(x => { qF.want = x.value; });
  if ($('qKeep')) qF.keep = $('qKeep').checked;
  if ($('qDaily')) qF.daily = $('qDaily').checked;
  S.querySelectorAll('[data-qv]').forEach(x => { const v = x.value.trim(); F(x)[x.dataset.qv] = x.type === 'number' ? (v === '' ? undefined : +v) : v || undefined; });
  S.querySelectorAll('[data-qs]').forEach(x => { const f = F(x), [id, i, k] = x.dataset.qs.split(':'); const l = f[id] = f[id] && f[id].length ? f[id] : [{w: '', r: ''}]; (l[+i] = l[+i] || {w: '', r: ''})[k] = x.value; });
  S.querySelectorAll('[data-pt]').forEach(el => { const p = qFPart(el); if (!p || !el.querySelector('[data-po]')) return;
    p.note = el.querySelector('[data-po]').value.trim(); p.min = Math.max(0, Math.round(+el.querySelector('[data-pm]').value || 0)) || undefined;
    const d = el.querySelector('[data-pd]').checked; if (d && !p.done && !p.at) p.at = new Date().toISOString(); p.done = d || undefined;
    const a = el.querySelector('[data-pa]'); if (a && a.value && p.at && a.value !== qHM(p.at)) p.at = qAt(qDay(new Date(p.at)), qHMmin(a.value)); });
}
const qFieldsOut = (fds, vals) => { const f = {}; fds.forEach(fd => { let v = vals[fd.id]; if (fd.kind === 'sets' && v) v = v.filter(s => s.w !== '' || s.r !== '').map(s => ({w: s.w === '' ? '' : +s.w, r: s.r === '' ? '' : +s.r})); if (v != null && v !== '' && !(Array.isArray(v) && !v.length)) f[fd.id] = v; }); return Object.keys(f).length ? f : undefined; };
const qPartsOut = () => qF.parts.map(p => ({k: p.k, type: p.type, done: p.done, at: p.at, min: p.min, f: qFieldsOut(qPartOwn(p).flatMap(x => x.fields || []), p.f), note: p.note || undefined}));
// the quest as it stands in the form
function qFormItem() {
  qFormRead(); const w = qWhen(), fds = qFields(qFT()), l = {type: qF.type || undefined, name: undefined, nm: (qF.nm || '').trim() || undefined, nmT: (ids => ids.join() === qTitleDef().map(x => x.id).join() ? undefined : ids)(qTitlePick().map(x => x.id)), parts: qPartsOut()};
  return {...l, ...qStamp(l), day: qDay(w.start), start: w.start.toISOString(), end: w.end ? w.end.toISOString() : null, dateOnly: w.dateOnly || undefined, noDue: undefined, task: w.task || undefined, daily: (qF.daily && qFAhead()) || undefined, since: w.state === 'due' ? (qGet(draft.editId) || {}).since : undefined,
    len: w.len || undefined, minutes: w.minutes || undefined, bonus: qKeeps() ? undefined : +qF.bonus || undefined, state: w.state, worked: w.state === 'done' && qF.worked || undefined, f: qFieldsOut(fds, qF.f), tags: qTagsOut(fds, qF.f)};
}

/* --- saving: hands app.js the quest's fields; afterwards, new dropdown choices join their field, and its Google link is kept --- */
async function qFormSave(asDraft) {
  qFormRead();
  if (!qFT() && !asDraft) { $('err').textContent = 'Pick its type.'; return false; }
  const fields = qFormItem();
  if (fields.state !== 'done') fields.num = undefined;
  const g = qF.g, want = qF.want, whole = !asDraft && qKeeps() ? qPieceOf() : null, bonus = +qF.bonus || undefined, alike = asDraft ? [] : qLikePicked();
  return {title: fields.title, fields, after: async o => {
    const saves = [], grow = new Map();
    [[qFields(qGet(o.type)), o.f], ...(o.parts || []).map(p => [qFields(qGet(p.type)), p.f])].forEach(([fds, vals]) => fds.forEach(fd => {
      if (!vals || !['choice', 'multi'].includes(fd.kind) || vals[fd.id] == null) return;
      const t = grow.get(fd.from.id) || qGet(fd.from.id), cur = t.fields.find(x => x.id === fd.id).options || [], add = [].concat(vals[fd.id]).filter(v => v && !cur.includes(v));
      if (add.length) grow.set(t.id, {...t, fields: t.fields.map(x => x.id === fd.id ? {...x, options: [...cur, ...add]} : x)}); }));
    saves.push(...[...grow.values()].flatMap(qSpread));
    // a piece of something on your list was done: what it's a piece of is back on the list (unless it's already there)
    if (whole && !qLogs().some(l => l.id !== o.id && l.type === whole.id && ['due', 'running'].includes(qStateOf(l)))) {
      const t0 = qToday(); saves.push({id: qId('lg'), is_public: qTypePub(whole), logged: new Date().toISOString(), ...qStamp({type: whole.id}), day: t0, start: qAt(t0, 720), end: null, dateOnly: true, task: true, since: o.since || o.day, bonus, state: 'due'});
    }
    if (!asDraft) {
      const gm = {...(qCfg().gmap || {})}, m = gm[o.id];
      if (g) gm[o.id] = {cal: g.cal, gid: g.gid, upd: g.upd, t: g.t, sig: g.sig, span: g.span};   // a Google event you gave a home
      else if ((m && m.want || '') !== want) gm[o.id] = {...(m || {}), want: want || undefined};
      const others = qLikeSave(alike, o, gm); saves.push(...others);
      if (gm[o.id] !== m) saves.push({...qCfg(), gmap: gm});
      if (others.length) { if (await qPut(saves)) flash(`${others.length + 1} events are ${o.title} now`); return; }
    }
    if (saves.length) await qPut(saves);
  }};
}

// make a type there (or bring back the one that's already there, or put one you have somewhere else there too)
async function qTypeMake(name, parent) {
  name = name.trim(); const t = qKids(parent).find(x => key(x.name) === key(name));
  if (t) return !t.archived || await qPut(qSpread({...t, archived: undefined})) ? t : null;
  const twin = qNamed(name, parent); if (twin) return qPlaceAdd(twin, parent);
  const n = {id: qId('ty'), kind: 'type', is_public: false, created: new Date().toISOString(), name, parent: parent || undefined, fields: []};
  return await qPut([n], `Made the type ${name}`) ? n : null;
}
/* --- clicks and typing in the form --- */
async function qTypeQuickNew(where, name) {   // "+ New type": made right away under the level above; right-click it for its fields and color
  name = name.trim(); if (!name) return;
  const p = where === 'main' ? null : qF.parts.find(x => x.k === where), parent = (p ? p.type : qF.type) || null;
  if (!p && qPicked().some(x => key(x.name) === key(name))) return;
  if (!p && !qF.type) {   // nothing picked yet: a type with exactly that name, wherever it is (in several places: you pick which)
    const l = qTypes().filter(x => !x.archived && key(x.name) === key(name));
    if (l.length > 1) return; if (l.length) { qTypeSet(l[0].id); qF.pkAll = false; qFormDraw(); return qPkFocus(); }
  }
  const t = await qTypeMake(name, parent); if (!t) return;
  qF.pkQ = ''; qF.pkAll = false;
  if (p) { p.type = t.id; qFillLast(p); } else if (qFInside()) qPartAdd(t.id); else qTypeSet(t.id);   // (several picked: the new one joins them)
  qFormDraw(); qPkFocus();
}
const qPkFocus = () => { const i = document.querySelector('#modal .qpkin'); if (i) i.focus(); };
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-act^="qg"]'); if (!b || !qF || $('modal').hidden || b.closest('#qSheet')) return;   // (the type preview's look-alike buttons do nothing)
  const a = b.dataset.act, v = b.dataset.v, k = b.dataset.k; qFormRead();
  if (a === 'qgqm') { qQuickShut(); return qQuickTo(v); }   // (the quests one tap away: q-page.js)
  if (a === 'qgqt') { qF.qk = qF.qk === v ? null : v; return qQuickDraw(true); }
  qF.qk = null;
  if (['qgset', 'qgtog', 'qgsib', 'qgcut'].includes(a)) { qF.pkQ = ''; qF.pkAll = false; }
  const p = qFPart(b), F = (p || qF).f;
  if (a === 'qgmenu') { const r = b.getBoundingClientRect(); return qMenuFor(b, r.left, r.bottom + 4); }   // (a plain click opens the same menu)
  if (a === 'qgmode') {
    if (v === 'done' && qF.mode !== 'done') {   // done: not in the future
      if (qF.running && !qF.e) { qF.e = qHM(new Date().toISOString()); qTouch('e'); }
      if (qF.day > qToday()) qF.day = qToday();
      if (qF.s && +new Date(qAt(qF.day, qHMmin(qF.s))) > Date.now()) { const n = qLen(); qF.s = qF.e = ''; qSetLen(n); }
    }
    qF.mode = v; qPastMidnight();
  }
  else if (a === 'qgant') { qF.ant = !qF.ant; if (!qF.ant) { qF.s = qF.e = ''; qSetLen(0); qF.rec = []; qF.fixed = false; } }
  else if (a === 'qgfix') qF.fixed = !!v;
  else if (a === 'qgnmx') { qF.nm = ''; qF.nmOn = false; }
  else if (a === 'qgnow') { const hm = qHM(new Date().toISOString()); if (v === 's' || !qF.running) qF.day = qToday(); qF.back = false; if (v === 's') { if (!qF.rec.includes('len')) qSetLen(0); qF.s = hm; qF.e = ''; qF.rec = ['s', ...qF.rec.filter(x => x === 'len')]; } else { qF.e = hm; if (qF.mode === 'now') qF.mode = 'done'; qTouch('e'); } }
  else if (a === 'qgclr') { qF[v] = ''; qTouch(v); }
  // types
  else if (a === 'qgset') qTypeSet(v);
  else if (a === 'qgcut') { qF.parts = []; const up = (qGet(v) || {}).parent || null; if (up) qTypeSet(up); else { qF.type = null; qF.saved = false; } }
  else if (a === 'qgall') qF.all = !!v;
  else if (a === 'qgallx') qF.skip = new Set(v ? [] : qF.like.map(e => e.id));
  else if (a === 'qghide') { qGHide(qF.g); $('modal').hidden = true; return; }
  else if (a === 'qgsib') { const t = qFT(), own = {}; (t.fields || []).forEach(f => { if (qF.f[f.id] != null) { own[f.id] = qF.f[f.id]; delete qF.f[f.id]; } }); qF.type = t.parent; const x = qPartAdd(t.id); x.f = {...x.f, ...own}; qPartAdd(v); }   // a second one at its level
  else if (a === 'qgtog') { const x = qGet(v), had = qF.parts.filter(p => qPartOwn(p).includes(x)); if (had.length) qF.parts = qF.parts.filter(p => !had.includes(p)); else qPartAdd(v); qFold(); }
  else if (a === 'qgaway') { qTypeQuickNew(v, k); return; }
  else if (a === 'qgmk') { qTypeQuickNew('main', qF.pkQ || ''); return; }
  else if (a === 'qgpkall') { qF.pkAll = !qF.pkAll; $('qPkL').innerHTML = qPkListHtml(); return; }
  else if (a === 'qgsiball') qF.sibAll = !qF.sibAll;
  // inside
  // fields
  else if (a === 'qgmx') F[k].splice(+v, 1);
  else if (a === 'qgmadd') { const l = F[k] = F[k] || []; if (!l.includes(v)) l.push(v); }
  else if (a === 'qgaset') { const l = F[v] = F[v] && F[v].length ? F[v] : [{w: '', r: ''}]; l.push({...l[l.length - 1]}); }
  else if (a === 'qgsetx') (F[k] || []).splice(+v, 1);
  else return;
  qFormDraw();
});
$('pub').addEventListener('change', () => { if (qF) qF.pubSet = true; });
$('secs').addEventListener('input', ev => {   // typing in the picker: only its list changes, so you keep typing
  if (qF && ev.target.classList.contains('qpkin')) { qF.pkQ = ev.target.value; $('qPkL').innerHTML = qPkListHtml(); return; }
});
$('secs').addEventListener('change', ev => {
  if (!qF || draft.kind !== 'e') return;
  const k = ev.target.dataset.ew; if (!k) return;
  qFormRead(); if (k === 'e' && qF.e && qF.mode === 'now') qF.mode = 'done';   // (an end on something running: it's over)
  if (['s', 'e', 'lh', 'lm'].includes(k)) qTouch(k[0] === 'l' ? 'len' : k); else if (k === 'day') qF.back = false;
  qFormDraw(ev.target);
});
$('secs').addEventListener('change', ev => { if (qF && ev.target.id === 'qKeep') qF.keep = ev.target.checked; });
$('secs').addEventListener('keydown', ev => {
  if (ev.key !== 'Enter' || !qF || draft.kind !== 'e') return;
  const x = ev.target;
  if (x.dataset.qnew) { ev.preventDefault(); qFormRead(); qTypeQuickNew(x.dataset.qnew, x.value); }
  else if (x.dataset.qm) { ev.preventDefault(); const id = x.dataset.qm, v = x.value.trim(), p = qFPart(x), F = (p || qF).f;
    if (v) { qFormRead(); const l = F[id] = F[id] || []; if (!l.includes(v)) l.push(v); qFormDraw(); const i = document.querySelector(`${p ? `[data-pt="${p.k}"] ` : ''}[data-qm="${id}"]`); if (i) i.focus(); } }
});
document.addEventListener('change', ev => {   // leaving one of the events like it out (or back in)
  const id = ev.target.dataset && ev.target.dataset.qlike; if (!id || !qF) return;
  ev.target.checked ? qF.skip.delete(id) : qF.skip.add(id);
  const box = document.querySelector('.qlikel'), y = box ? box.scrollTop : 0; qFormRead(); qFormDraw(); const b = document.querySelector('.qlikel'); if (b) b.scrollTop = y;
});
