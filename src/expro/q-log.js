/* ===== EXPRO, part 3: THE QUEST FORM. The form itself (notes, photos, preview card, Public) lives in public/app.js;
   this fills in the rest, on EXP and EXPRO alike. A quest has no title: picking its types is all there is to it.
   - TYPES, level by level: pick Type 1, then Type 2 and so on. Each level shows its own fields right under it. Or type any
     type's name in the search box to land on it with everything above it filled in. "+ New" makes a type on the spot.
   - INSIDE: only after "+ Another" (picking a deeper type otherwise just makes it the quest's type), the next level's types are added inside it, as many as you like,
     each with its own fields, time and notes: start Lift at 2, add Bench at 2:15 and Squat at 2:40.
   - WHEN: the times say what it is (future = due, past = done), or say it yourself: Start now, Due, No due date, Worked on, Done.
     Start, end and length: any two give the third. Clear what you don't know; a length with no times is a quest on that date.
   - BONUS EXP: added on the day you finish it.
   app.js calls qFormOpen, qFormDraw, qFormItem and qFormSave. --- */

let qF = null;   // what's in the form: {type, parts, mode, day, s, e, lh, lm, f, bonus, of, saved (it exists already), g (its Google link), want (a calendar picked by hand)}
const qClone = x => JSON.parse(JSON.stringify(x || {}));
const qPlain = h => { const d = document.createElement('div'); d.innerHTML = h.replace(/<\/p>/g, '</p>\n'); return d.textContent.trim(); };
const qLenOf = l => l.len || (l.dateOnly ? l.minutes : 0) || 0;
const qPart = (o = {}) => ({k: qId('p'), type: null, done: undefined, at: undefined, f: {}, note: '', ...o});
const qFPart = el => { const w = el.closest('[data-pt]'); return w ? qF.parts.find(p => p.k === w.dataset.pt) : null; };
const qFT = () => qGet(qF && qF.type);
// the levels a part adds below the quest's own types
const qPartOwn = p => { const up = new Set(qChain(qFT()).map(t => t.id)); return qChain(qGet(p.type)).filter(t => !up.has(t.id)); };
// the next level's types go inside the quest (rather than deeper into its own path) once it's saved or has something inside
const qFInside = () => !!qFT() && qF.parts.length > 0;   // (only after "+ Another": otherwise picking the next level's type makes it the quest's type)

// a quest's status as the form's buttons
const qModeOf = l => ({running: 'now', due: l.noDue ? 'nodue' : 'due'})[qStateOf(l)] || (l.worked ? 'worked' : 'done');
function qFormOpen(old, pre) {
  const o = old || {}, lk = (old && (qCfg().gmap || {})[old.id]) || {};
  qF = {type: qGet(o.type) ? o.type : pre.type || null, parts: (o.parts || []).map(p => qPart(qClone(p))), mode: old ? qModeOf(o) : pre.mode || (pre.done ? 'done' : 'auto'), was: old && qStateOf(old),
    day: o.day || pre.day || qToday(), s: o.start && !o.dateOnly ? qHM(o.start) : pre.s || '', e: o.end && !o.dateOnly ? qHM(o.end) : pre.e || '', lh: 0, lm: 0, rec: [], guess: !!pre.guess, f: qClone(o.f), bonus: o.bonus || 0, nm: o.nm || '', nmT: o.nmT || '', of: o.of || pre.of || null,
    start: o.start, running: qStateOf(o) === 'running' && !!old, saved: !!old && !old.draft && !!o.type, pubSet: !!old, g: pre.g || null, like: pre.like || [], all: !!pre.all, skip: new Set(), gt: lk.t, want: lk.want || '', find: pre.find || ''};
  qSetLen(qLenOf(o) || pre.len || 0);
  { const p = qF.parts.length === 1 && qF.parts[0], pt = p && qGet(p.type);   // one bare type inside it (how a deeper type used to get added): it's the quest's type
    if (pt && pt.parent === qF.type && !Object.keys(p.f || {}).length && !p.note && !p.min) { qF.type = pt.id; qF.parts = []; } }
  if (qF.mode !== 'now' && qF.s) {   // (both times known: that's its length; one and a length: the other)
    if (qF.e) qSetLen(old && o.end && !o.dateOnly ? Math.floor(+new Date(o.end) / 6e4) - Math.floor(+new Date(o.start) / 6e4) : qWrap(qHMmin(qF.e) - qHMmin(qF.s)));
    else if (qLen()) qF.e = qHMof(qHMmin(qF.s) + qLen());
  }
  if (!old && qFT()) { $('pub').checked = qTypePub(qFT()); qFillLast(); }
  (pre.add || []).forEach(id => qPartAdd(id));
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
  qF.type = id; qF.nw = null; qF.find = '';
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
  if (!f.s || !f.e || f.e >= f.s || ['due', 'now', 'nodue'].includes(f.mode) || f.day !== qToday()) return;
  const ago = Date.now() - +new Date(qAt(f.day, qHMmin(f.e)));
  if (ago >= 0 && ago < 6 * 36e5) { f.day = qShift(f.day, -1); f.back = true; }
}

/* --- what the times say this is --- */
function qWhen(f = qF) {
  const now = Date.now(), soon = now + 2 * 6e4, len = f.lh * 60 + f.lm;
  if (f.mode === 'nodue') return {start: new Date(f.start || now), end: null, dateOnly: true, noDue: true, state: 'due', minutes: 0, len};
  let start = null, end = null, dateOnly = false;
  if (f.mode === 'now') start = f.running && f.s ? new Date(qAt(f.day, qHMmin(f.s))) : new Date();   // (already running: keeps its start)
  else if (f.s) { start = new Date(qAt(f.day, qHMmin(f.s))); if (f.e && f.e !== f.s) { end = new Date(qAt(f.day, qHMmin(f.e))); if (end < start) end = new Date(+end + 864e5); if (len >= 1440 && qHMof(qHMmin(f.s) + len) === f.e) end = new Date(+start + len * 6e4); } else if (len) end = new Date(+start + len * 6e4); }   // (the same start and end: no length, not a whole day)
  else if (f.e) { end = new Date(qAt(f.day, qHMmin(f.e))); start = new Date(+end - Math.max(1, len) * 6e4); }
  else { dateOnly = true; start = new Date(qAt(f.day, 720)); }
  let state = {now: 'running', due: 'due', done: 'done', worked: 'done'}[f.mode];
  if (!state) state = dateOnly ? (f.day > qToday() ? 'due' : 'done') : +start > soon ? 'due' : (!end || +end > soon) && +start <= now && f.day === qToday() && !f.e ? 'running' : end && +end > soon ? 'due' : 'done';
  if (state === 'running') end = null;
  return {start, end, dateOnly, state, minutes: dateOnly ? len : end ? Math.max(1, Math.round((end - start) / 6e4)) : len, len};
}
// what it comes to: the times (worked out if you left one blank), how long, the EXP
function qStateHtml() {
  const e = qF, w = qWhen(), st = w.state, nd = e.mode === 'nodue';
  const fin = st === 'done' && e.mode !== 'worked', x = st === 'done' ? (qDrain(qFT()) ? -1 : 1) * Math.max(1, w.minutes || 0) + (fin ? +e.bonus || 0 : 0) : 0;
  const word = nd ? 'No due date' : st === 'done' ? (e.mode === 'worked' ? 'Worked on' : 'Done') : st === 'due' ? 'Due' : e.running ? 'Running' : 'Running from now';
  const long = st !== 'running' && w.minutes > 1 ? dur(w.minutes) : '', at = w.dateOnly ? '' : qClock(qMin(w.start.toISOString())) + (w.end ? ' - ' + qClock(qMin(w.end.toISOString())) : '');
  const bits = nd ? [] : st === 'done' ? [w.dateOnly ? 'no set time' : w.end && w.minutes < 2 ? qClock(qMin(w.end.toISOString())) : at, long, `${x < 0 ? '' : '+'}${x} EXP`] : st === 'due' ? [qFmt(qDay(w.start), {weekday: 'short', month: 'short', day: 'numeric'}) + (at ? ', ' + at : ''), long] : [];
  return `<p class="qstate ${st}"><b>${word}</b>${bits.filter(Boolean).map(b => ' · ' + b).join('')}</p>
    ${w.dateOnly || e.g || e.gt ? '' : qGPickLogHtml()}`;
}
function qModesHtml() {
  const e = qF, on = m => e.mode === m ? ' on' : '', btn = (m, l) => `<button type="button" class="tag${on(m)}" data-act="qgmode" data-v="${m}">${l}</button>`;
  return `${btn('now', e.running ? 'Running' : 'Start now')}${btn('due', 'Due')}${btn('nodue', 'No due date')}${btn('worked', 'Worked on')}${btn('done', 'Done')}`;
}
function qWhenHtml() {
  const e = qF, now = e.mode === 'now' && !e.running, nd = e.mode === 'nodue', ed = k => `data-ew="${k}"`, clr = (k, l) => `<button type="button" class="link qclr" data-act="qgclr" data-v="${k}" aria-label="Clear the ${l}"${e[k] && !now ? '' : ' hidden'}>Clear</button>`;
  return `<div class="qmodes">${qModesHtml()}</div>
    ${nd ? '' : `<div class="qwhen">
      <label>Date<input type="date" ${ed('day')} value="${e.day || ''}"></label>
      <label>Start<span class="nowrow"><input type="time" ${ed('s')} value="${now ? qHM(new Date().toISOString()) : e.s || ''}"${now ? ' disabled' : ''}><button type="button" class="nowb" data-act="qgnow" data-v="s" title="Right now" aria-label="Right now">${Q_CLOCK}</button></span>${clr('s', 'start')}</label>
      <label>End<span class="nowrow"><input type="time" ${ed('e')} value="${e.e || ''}"${now ? ' disabled' : ''}><button type="button" class="nowb" data-act="qgnow" data-v="e" title="Right now" aria-label="Right now">${Q_CLOCK}</button></span>${clr('e', 'end')}</label>
      <label>Length<span class="qlen"><input type="number" min="0" max="48" ${ed('lh')} value="${e.lh || ''}" placeholder="0">h<input type="number" min="0" max="59" ${ed('lm')} value="${e.lm || ''}" placeholder="0">m</span></label></div>`}
    <label class="qbonus">Bonus EXP when finished<input type="number" min="0" step="5" data-ew="bonus" value="${e.bonus || ''}" placeholder="0"></label>
    <div class="qstbox">${qStateHtml()}</div>`;
}
// the same, with the boxes left where they are, so you can keep typing in the one you're in
function qWhenSync(src) {
  const box = $('qWhen');
  box.querySelectorAll('[data-ew]').forEach(x => { if (x !== src && !x.disabled) { const v = String(qF[x.dataset.ew] || ''); if (x.value !== v) x.value = v; } });
  box.querySelectorAll('.qclr').forEach(x => { x.hidden = !qF[x.dataset.v]; });
  box.querySelector('.qmodes').innerHTML = qModesHtml(); box.querySelector('.qstbox').innerHTML = qStateHtml();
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
  $('go').textContent = draft.editId && !wasDraft() ? 'SAVE CHANGES' : w.noDue ? 'ADD IT' : w.state === 'due' ? 'PLAN IT' : w.state === 'running' ? 'START' : 'LOG';
  const more = qLikePicked().length; if (more) $('go').textContent = `SAVE ALL ${more + 1}`;
}
/* --- THE LEVELS: Type 1, Type 2... each with its fields, then the next level to pick --- */
// what this type has inside it in its other places, one tap to have it here too
const qAway = t => t && qShared(t) ? [...new Map(qSame(t).filter(x => x.id !== t.id).flatMap(x => qKids(x.id)).filter(x => !x.archived && !qKids(t.id).some(k => key(k.name) === key(x.name))).map(x => [key(x.name), x])).values()] : [];
const qAwayHtml = (t, where) => qAway(t).map(x => `<button type="button" class="chip qaway" data-act="qgaway" data-v="${where}" data-k="${esc(x.name)}" title="From ${esc(qPath(x))}">+ ${esc(x.name)}</button>`).join('');
const qTypeChip = (t, act, inner = '') => `<button type="button" class="chip" style="${qChipStyle(t)}" data-act="${act}" data-v="${t.id}" title="${esc(qPath(t))}">${esc(t.name)}${inner}</button>`;
function qLevelsHtml() {
  const t = qFT(), chain = qChain(t), n = chain.length + 1, inside = qFInside(), kids = qKids(qF.type).filter(x => !x.archived);
  const recent = []; if (!t) qLogs().sort((a, b) => (b.logged || '').localeCompare(a.logged || '')).some(l => { const x = qGet(l.type); if (x && x.parent && !recent.includes(x)) recent.push(x); return recent.length >= 6; });
  const fresh = k => qF.nw === k ? `<span class="qenrow"><input enterkeyhint="done" class="qnew" data-qnew="${k}" placeholder="New type, then Enter" maxlength="40" autocomplete="off" list="qNames">${Q_ENTER}</span><datalist id="qNames">${[...new Set(qTypes().filter(x => !x.archived).map(x => x.name))].sort().map(x => `<option value="${esc(x)}">`).join('')}</datalist>` : `<button type="button" class="link" data-act="qgnew" data-v="${k}">+ New type</button>`;
  return `${t ? '' : `<div class="qfind"><input id="qTFind" placeholder="Find a type" value="${esc(qF.find)}" autocomplete="off" spellcheck="false"><div class="qsug" id="qTFound">${qFindHtml()}</div></div>
      ${recent.length ? `<div class="qlev"><small>RECENT</small><div class="qlevb">${recent.map(x => qTypeChip(x, 'qgset')).join('')}</div></div>` : ''}`}
    ${chain.map((x, i) => `<div class="qlev" style="--c:${qColor(x)}"><small>TYPE ${i + 1}</small><div class="qlevb">${qTypeChip(x, 'qgcut', ' <span class="x">x</span>')}<button type="button" class="ib qgear" data-act="qggear" data-v="${x.id}" title="${esc(x.name)}: settings" aria-label="Settings">${Q_GEAR}</button>
        ${i === chain.length - 1 && i > 0 && !inside ? `<button type="button" class="link" data-act="qgmulti">+ Another ${esc(chain[i - 1].name)}</button>` : ''}</div>
      ${(x.fields || []).length ? `<div class="qlevf">${x.fields.map(f => qFieldHtml(f)).join('')}</div>` : ''}</div>`).join('')}
    <div class="qlev next"><small>TYPE ${n}</small><div class="qlevb">${kids.map(x => qTypeChip(x, inside ? 'qgpadd' : 'qgset')).join('')}${qAwayHtml(t, 'main')}${fresh('main')}</div>
      ${qF.parts.length ? `<div class="qpts">${qF.parts.map(p => qPartHtml(p, fresh)).join('')}</div>` : ''}</div>
    ${t ? `<div class="qlev qnm"><small>TITLE</small><div class="qlevb">${chain.map(x => `<button type="button" class="tag${!(qF.nm || '').trim() && (qChain(t).some(y => y.id === qF.nmT) ? qF.nmT : t.id) === x.id ? ' on' : ''}" data-act="qgnmt" data-v="${x.id}">${esc(x.name)}</button>`).join('')}
      <input data-ew="nm" value="${esc(qF.nm || '')}" placeholder="Or your own" maxlength="80" autocomplete="off"></div></div>` : ''}`;
}
function qPartHtml(p, fresh) {
  const own = qPartOwn(p), last = own[own.length - 1], kids = last ? qKids(last.id).filter(x => !x.archived) : [], w = qWhen(), timed = p.at && (w.state === 'running' || !w.dateOnly);
  return `<div class="qpt" data-pt="${p.k}" style="--c:${qColor(last || qFT())}"><div class="qpth"><input type="checkbox" data-pd${p.done ? ' checked' : ''} title="Done" aria-label="Done">
      ${own.map(x => `<span class="chip" style="${qChipStyle(x)}">${esc(x.name)}</span>`).join('')}<span class="qpn"></span>
      ${timed ? `<input type="time" class="qpa" data-pa value="${qHM(p.at)}" aria-label="When">` : ''}<input type="number" min="0" class="qpm" data-pm value="${p.min || ''}" placeholder="min" title="Minutes, if you want them counted" aria-label="Minutes"><button type="button" class="ib" data-act="qgpx" aria-label="Take it out">x</button></div>
    ${last ? `<div class="qlevb">${kids.map(x => qTypeChip(x, 'qgpdeep')).join('')}${qAwayHtml(last, p.k)}${fresh(p.k)}</div>` : ''}
    ${own.flatMap(x => x.fields || []).map(f => qFieldHtml(f, p.f, p.k)).join('')}
    <input data-po value="${esc(p.note || '')}" placeholder="Notes" autocomplete="off"></div>`;
}
// the search box: any type at any level, by name
function qFindHtml() {
  const k = key(qF.find.trim()); if (!k) return '';
  return qTypes().filter(t => !t.archived && key(qPath(t)).includes(k)).sort((a, b) => (key(b.name).startsWith(k) - key(a.name).startsWith(k)) || (key(b.name).includes(k) - key(a.name).includes(k)) || qPath(a).localeCompare(qPath(b))).slice(0, 8)
    .map(t => `<button type="button" data-act="qgset" data-v="${t.id}"><b>${esc(t.name)}</b><small>${esc(qPath(t))}</small></button>`).join('');
}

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
  if ($('qTFind')) qF.find = $('qTFind').value;
  S.querySelectorAll('[data-qv]').forEach(x => { const v = x.value.trim(); F(x)[x.dataset.qv] = x.type === 'number' ? (v === '' ? undefined : +v) : v || undefined; });
  S.querySelectorAll('[data-qs]').forEach(x => { const f = F(x), [id, i, k] = x.dataset.qs.split(':'); const l = f[id] = f[id] && f[id].length ? f[id] : [{w: '', r: ''}]; (l[+i] = l[+i] || {w: '', r: ''})[k] = x.value; });
  S.querySelectorAll('[data-pt]').forEach(el => { const p = qFPart(el); if (!p) return;
    p.note = el.querySelector('[data-po]').value.trim(); p.min = Math.max(0, Math.round(+el.querySelector('[data-pm]').value || 0)) || undefined;
    const d = el.querySelector('[data-pd]').checked; if (d && !p.done && !p.at) p.at = new Date().toISOString(); p.done = d || undefined;
    const a = el.querySelector('[data-pa]'); if (a && a.value && p.at && a.value !== qHM(p.at)) p.at = qAt(qDay(new Date(p.at)), qHMmin(a.value)); });
}
const qFieldsOut = (fds, vals) => { const f = {}; fds.forEach(fd => { let v = vals[fd.id]; if (fd.kind === 'sets' && v) v = v.filter(s => s.w !== '' || s.r !== '').map(s => ({w: s.w === '' ? '' : +s.w, r: s.r === '' ? '' : +s.r})); if (v != null && v !== '' && !(Array.isArray(v) && !v.length)) f[fd.id] = v; }); return Object.keys(f).length ? f : undefined; };
const qPartsOut = () => qF.parts.map(p => ({k: p.k, type: p.type, done: p.done, at: p.at, min: p.min, f: qFieldsOut(qPartOwn(p).flatMap(x => x.fields || []), p.f), note: p.note || undefined}));
// the quest as it stands in the form
function qFormItem() {
  qFormRead(); const w = qWhen(), fds = qFields(qFT()), l = {type: qF.type || undefined, name: undefined, nm: (qF.nm || '').trim() || undefined, nmT: qF.nmT && qF.nmT !== qF.type && qChain(qFT()).some(x => x.id === qF.nmT) ? qF.nmT : undefined, parts: qPartsOut()};
  return {...l, ...qStamp(l), day: w.noDue ? qDay(w.start) : qDay(w.start), start: w.start.toISOString(), end: w.end ? w.end.toISOString() : null, dateOnly: w.dateOnly || undefined, noDue: w.noDue || undefined,
    len: w.len || undefined, minutes: w.minutes || undefined, bonus: +qF.bonus || undefined, state: w.state, worked: qF.mode === 'worked' || undefined, f: qFieldsOut(fds, qF.f), tags: qTagsOut(fds, qF.f), of: qF.of || undefined};
}

/* --- saving: hands app.js the quest's fields; afterwards, new dropdown choices join their field, and its Google link is kept --- */
async function qFormSave(asDraft) {
  qFormRead();
  if (!qFT() && !asDraft) { $('err').textContent = 'Pick its type.'; return false; }
  const fields = qFormItem();
  if (fields.state !== 'done') fields.num = undefined;
  const g = qF.g, want = qF.want, alike = asDraft ? [] : qLikePicked();
  return {title: fields.title, fields, after: async o => {
    const saves = [], grow = new Map();
    [[qFields(qGet(o.type)), o.f], ...(o.parts || []).map(p => [qFields(qGet(p.type)), p.f])].forEach(([fds, vals]) => fds.forEach(fd => {
      if (!vals || !['choice', 'multi'].includes(fd.kind) || vals[fd.id] == null) return;
      const t = grow.get(fd.from.id) || qGet(fd.from.id), cur = t.fields.find(x => x.id === fd.id).options || [], add = [].concat(vals[fd.id]).filter(v => v && !cur.includes(v));
      if (add.length) grow.set(t.id, {...t, fields: t.fields.map(x => x.id === fd.id ? {...x, options: [...cur, ...add]} : x)}); }));
    saves.push(...[...grow.values()].flatMap(qSpread));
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
async function qTypeQuickNew(where, name) {   // "+ New type": made right away under the level above; its gear sets fields and color later
  name = name.trim(); if (!name) return;
  const p = where === 'main' ? null : qF.parts.find(x => x.k === where), parent = (p ? p.type : qF.type) || null;
  const t = await qTypeMake(name, parent); if (!t) return;
  qF.nw = null;
  if (p) { p.type = t.id; qFillLast(p); } else if (qFInside()) qPartAdd(t.id); else qTypeSet(t.id);
  qFormDraw();
}
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-act^="qg"]'); if (!b || !qF || $('modal').hidden || b.closest('#qSheet')) return;   // (the type preview's look-alike buttons do nothing)
  const a = b.dataset.act, v = b.dataset.v, k = b.dataset.k; qFormRead();
  const p = qFPart(b), F = (p || qF).f;
  if (a === 'qgmode') {
    if (qF.mode === 'nodue' && v !== 'nodue') { qF.day = qToday(); qF.s = qF.e = ''; }   // it happens today, unless you say otherwise
    qF.mode = qF.mode === v ? 'auto' : v; if (qF.mode === 'now' && !qF.running) { qF.day = qToday(); qF.e = ''; }
    if (qF.running && qF.mode === 'done' && !qF.e) { qF.e = qHM(new Date().toISOString()); qTouch('e'); } else qPastMidnight();
  }
  else if (a === 'qgnow') { const hm = qHM(new Date().toISOString()); if (v === 's' || !qF.running) qF.day = qToday(); qF.back = false; if (v === 's') { if (!qF.rec.includes('len')) qSetLen(0); qF.s = hm; qF.e = ''; qF.mode = 'auto'; qF.rec = ['s', ...qF.rec.filter(x => x === 'len')]; } else { qF.e = hm; if (qF.mode === 'now') qF.mode = 'auto'; qTouch('e'); } }
  else if (a === 'qgclr') { qF[v] = ''; qTouch(v); }
  // types
  else if (a === 'qgset') qTypeSet(v);
  else if (a === 'qgnmt') { qF.nmT = v; qF.nm = ''; }   // which of its types is its title (or your own, typed)
  else if (a === 'qgcut') { const up = (qGet(v) || {}).parent || null; if (up) qTypeSet(up); else { qF.type = null; qF.saved = false; } }
  else if (a === 'qggear') return qTypeOpen(v, () => qFormDraw());
  else if (a === 'qgall') qF.all = !!v;
  else if (a === 'qgallx') qF.skip = new Set(v ? [] : qF.like.map(e => e.id));
  else if (a === 'qghide') { qGHide(qF.g); $('modal').hidden = true; return; }
  else if (a === 'qgmulti') { const t = qFT(), own = {}; (t.fields || []).forEach(f => { if (qF.f[f.id] != null) { own[f.id] = qF.f[f.id]; delete qF.f[f.id]; } }); qF.type = t.parent; const x = qPartAdd(t.id); x.f = {...x.f, ...own}; }
  else if (a === 'qgaway') { qTypeQuickNew(v, k); return; }
  else if (a === 'qgnew') { qF.nw = v; qFormDraw(); const i = document.querySelector(`[data-qnew="${v}"]`); if (i) i.focus(); return; }
  // inside
  else if (a === 'qgpadd') qPartAdd(v);
  else if (a === 'qgpdeep') { p.type = v; qFillLast(p); }
  else if (a === 'qgpx') qF.parts = qF.parts.filter(x => x !== p);
  // fields
  else if (a === 'qgmx') F[k].splice(+v, 1);
  else if (a === 'qgmadd') { const l = F[k] = F[k] || []; if (!l.includes(v)) l.push(v); }
  else if (a === 'qgaset') { const l = F[v] = F[v] && F[v].length ? F[v] : [{w: '', r: ''}]; l.push({...l[l.length - 1]}); }
  else if (a === 'qgsetx') (F[k] || []).splice(+v, 1);
  else return;
  qFormDraw();
});
$('pub').addEventListener('change', () => { if (qF) qF.pubSet = true; });
$('secs').addEventListener('input', ev => {
  if (!qF || draft.kind !== 'e' || ev.target.id !== 'qTFind') return;
  qF.find = ev.target.value; $('qTFound').innerHTML = qFindHtml();
});
$('secs').addEventListener('change', ev => {
  if (!qF || draft.kind !== 'e') return;
  const k = ev.target.dataset.ew; if (!k) return;
  qFormRead(); if (k === 'e' && qF.e && qF.mode === 'now') qF.mode = 'auto';   // (an end on something running: it's over)
  if (['s', 'e', 'lh', 'lm'].includes(k)) qTouch(k[0] === 'l' ? 'len' : k); else if (k === 'day') qF.back = false;
  qFormDraw(ev.target);
});
$('secs').addEventListener('keydown', ev => {
  if (ev.key !== 'Enter' || !qF || draft.kind !== 'e') return;
  const x = ev.target;
  if (x.id === 'qTFind') { ev.preventDefault(); const b = document.querySelector('#qTFound button'); if (b) b.click(); }
  else if (x.dataset.qnew) { ev.preventDefault(); qFormRead(); qTypeQuickNew(x.dataset.qnew, x.value); }
  else if (x.dataset.qm) { ev.preventDefault(); const id = x.dataset.qm, v = x.value.trim(), p = qFPart(x), F = (p || qF).f;
    if (v) { qFormRead(); const l = F[id] = F[id] || []; if (!l.includes(v)) l.push(v); qFormDraw(); const i = document.querySelector(`${p ? `[data-pt="${p.k}"] ` : ''}[data-qm="${id}"]`); if (i) i.focus(); } }
});
document.addEventListener('change', ev => {   // leaving one of the events like it out (or back in)
  const id = ev.target.dataset && ev.target.dataset.qlike; if (!id || !qF) return;
  ev.target.checked ? qF.skip.delete(id) : qF.skip.add(id);
  const box = document.querySelector('.qlikel'), y = box ? box.scrollTop : 0; qFormRead(); qFormDraw(); const b = document.querySelector('.qlikel'); if (b) b.scrollTop = y;
});
