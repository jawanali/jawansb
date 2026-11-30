/* ===== EXPRO, part 3: THE LOG FORM. The form itself (description, photos, preview card, Public) lives in public/app.js;
   this fills in its quest parts, on EXP and EXPRO alike:
   - the QUEST: type a name to pick one you have (or make a new one, in a type), its sidequests first;
   - WHEN: a date always; start / end / length if you like. The times say what it is: in the future it's due, in the past
     it's done. Start now = running until you press Done. Mark as due / Mark as done say it outright;
   - the FIELDS its types ask for, and its TAG fields (people, places...). The gear opens the quest's settings.
   app.js calls qFormOpen, qFormDraw, qFormItem and qFormSave. --- */

let qF = null;   // what's in the form: {qid, types, parent, mode, day, s, e, lh, lm, f, subs, of, pubSet}
const qFq = () => qGet(qF && qF.qid);

function qFormOpen(old, pre) {
  const o = old || {}, now = new Date();
  const q = qGet(o.quest || pre.quest);
  qF = {qid: q ? q.id : null, types: [...(pre.types || [])], parent: pre.parent || '', mode: old ? (o.state === 'running' ? 'now' : o.state === 'due' ? 'due' : 'done') : pre.mode || 'auto',
    day: o.day || pre.day || qToday(), s: o.start && !o.dateOnly ? qHM(o.start) : pre.s || '', e: o.end ? qHM(o.end) : pre.e || '',
    lh: 0, lm: 0, f: JSON.parse(JSON.stringify(o.f || {})), subs: {}, newSub: [], of: o.of || pre.of || null, gsrc: o.gsrc || pre.gsrc, gtitle: o.gtitle || pre.gtitle, pubSet: !!old, sug: -1};
  const len = o.len || (o.dateOnly ? o.minutes : 0) || pre.len || 0; qF.lh = Math.floor(len / 60); qF.lm = len % 60;
  if (q && !old) $('t').value = q.title;
  if (old) qLogs().filter(l => l.parentLog === old.id).forEach(l => { const ln = l.len || (l.dateOnly ? l.minutes : 0) || 0;
    qF.subs[l.quest] = {state: qStateOf(l), rating: l.rating || 0, id: l.id, day: l.day, s: l.start && !l.dateOnly ? qHM(l.start) : '', e: l.end ? qHM(l.end) : '', lh: Math.floor(ln / 60), lm: ln % 60,
      note: l.desc || (l.html ? qPlain(l.html) : ''), note0: l.desc || (l.html ? qPlain(l.html) : ''),
      own: l.day !== old.day || l.start !== old.start || !l.dateOnly}; });   // (own: it has its own date or time, apart from the quest's)
  if (!old && q) { $('pub').checked = qPubDefault(q); qFillLast(q); }
  if (!old && pre.done) qF.mode = 'done';
  $('tl').textContent = 'Quest';
}
// a quest you've done before: its fields start from last time (sets, choices), so it's quick to log again
function qFillLast(q) {
  const last = qLogsOf(q.id).filter(l => l.f).sort((a, b) => (b.start || '').localeCompare(a.start || ''))[0];
  if (last) qFields(q).forEach(fd => { if (['sets', 'choice', 'multi', 'tags'].includes(fd.kind) && last.f[fd.id] != null && qF.f[fd.id] == null) qF.f[fd.id] = JSON.parse(JSON.stringify(last.f[fd.id])); });
}

/* --- what the times say this is --- */
function qWhen(f = qF) {   // (f: the form, or one sidequest opened inside it)
  const now = Date.now(), soon = now + 2 * 6e4, len = f.lh * 60 + f.lm;
  let start = null, end = null, dateOnly = false;
  if (f.mode === 'now') { start = new Date(); end = null; }
  else if (f.s) { start = new Date(qAt(f.day, qHMmin(f.s))); if (f.e) { end = new Date(qAt(f.day, qHMmin(f.e))); if (end <= start) end = new Date(+end + 864e5); } else if (len) end = new Date(+start + len * 6e4); }
  else if (f.e) { end = new Date(qAt(f.day, qHMmin(f.e))); start = new Date(+end - Math.max(1, len) * 6e4); }
  else { dateOnly = true; start = new Date(qAt(f.day, 720)); }
  let state = f.mode === 'now' ? 'running' : f.mode === 'due' ? 'due' : f.mode === 'done' ? 'done' : null;
  if (!state) state = dateOnly ? (f.day > qToday() ? 'due' : 'done') : +start > soon ? 'due' : !end && +start <= now && f.day === qToday() && !f.e ? 'running' : end && +end > soon ? 'due' : 'done';
  const minutes = dateOnly ? len : end ? Math.max(1, Math.round((end - start) / 6e4)) : len;
  return {start, end, dateOnly, state, minutes, len};
}
const QF_STATE = {done: 'Done', due: 'Due', running: 'Running from now'};

/* --- drawing --- */
function qFormDraw() {
  if (!qF) return;
  const q = qFq(), w = qWhen(), tvals = $('t').value.trim();
  if (!q && !qF.pubSet && !draft.editId) $('pub').checked = qPubDefault({types: qF.types, parents: qF.parent ? [qF.parent] : []});   // a new quest: public if its type is
  // the quest: its folders and settings, or (new) where it goes
  const pth = q ? qTypesOf(q).map(t => `<button class="chip" style="${qChipStyle(t)}" data-act="qgtype" data-v="${t.id}" title="${esc(qPath(t))}: settings">${esc(t.name)}</button>`).join('') : '';
  const ups = q ? qTops(q).filter(x => x.id !== q.id) : [];
  $('qQuest').innerHTML = `<div class="qsug" id="qSug"></div>` + (q ? `<div class="qqline">${pth}${ups.length ? `<span class="mute qsmall">sidequest of ${ups.map(x => esc(x.title)).join(', ')}</span>` : ''}
      <button class="ib qgear" data-act="qgquest" title="Quest settings" aria-label="Quest settings">${Q_GEAR}</button></div>`
    : tvals ? `<div class="qqline"><span class="mute qsmall">New quest, in</span>
      ${qF.types.map(id => { const t = qGet(id); return t ? `<span class="chip" style="${qChipStyle(t)}">${esc(t.name)}<button class="x" data-act="qgtx" data-v="${id}" aria-label="Remove">x</button></span>` : ''; }).join('')}
      <select id="qgParent" class="qgpar"><option value="">or a sidequest of...</option>${qQuests().filter(x => !x.archived).sort((a, b) => a.title.localeCompare(b.title)).map(x => `<option value="${x.id}"${qF.parent === x.id ? ' selected' : ''}>${esc(x.title)}</option>`).join('')}</select></div>${qTypePickHtml('qg', qF.types)}` : '')
    + qSubsHtml(q);
  // when
  const st = w.state, x = st === 'done' ? (qDrain(q) ? -1 : 1) * Math.max(1, w.minutes || 0) : 0;
  $('qWhen').innerHTML = `<div class="qwhen">
      <label>Date<input type="date" id="qgDay" value="${qF.day}"></label>
      <label>Start<span class="nowrow"><input type="time" id="qgS" value="${qF.mode === 'now' ? qHM(new Date().toISOString()) : qF.s}"${qF.mode === 'now' ? ' disabled' : ''}><button type="button" class="nowb" data-act="qgnow" data-v="s" title="Right now" aria-label="Right now">${Q_CLOCK}</button></span></label>
      <label>End<span class="nowrow"><input type="time" id="qgE" value="${qF.e}"${qF.mode === 'now' ? ' disabled' : ''}><button type="button" class="nowb" data-act="qgnow" data-v="e" title="Right now" aria-label="Right now">${Q_CLOCK}</button></span></label>
      <label>Length<span class="qlen"><input type="number" id="qgLH" min="0" max="48" value="${qF.lh || ''}" placeholder="0">h<input type="number" id="qgLM" min="0" max="59" value="${qF.lm || ''}" placeholder="0">m</span></label></div>
    <div class="qmodes"><button class="tag${qF.mode === 'now' ? ' on' : ''}" data-act="qgmode" data-v="now">Start now</button><button class="tag${st === 'due' && qF.mode !== 'auto' ? ' on' : ''}" data-act="qgmode" data-v="due">Mark as due</button><button class="tag${st === 'done' && qF.mode !== 'auto' ? ' on' : ''}" data-act="qgmode" data-v="done">Mark as done</button></div>
    <p class="qstate ${st}"><b>${QF_STATE[st]}</b>${st === 'done' ? ` · ${x < 0 ? '' : '+'}${x} EXP` : st === 'due' ? ` · ${qFmt(qF.day, {weekday: 'short', month: 'short', day: 'numeric'})}${w.dateOnly ? '' : ', ' + qClock(qMin(w.start.toISOString()))}` : ''}${qF.of ? ' · working on something due' : ''}</p>`;
  // fields
  const fs = q ? qFields(q) : qTypeIdsFields(qF.types);
  $('qFields').innerHTML = fs.filter(f => f.kind !== 'tags').map(qFieldHtml).join('');
  $('qTags').innerHTML = fs.filter(f => f.kind === 'tags').map(qFieldHtml).join('');
  $('qFields').parentElement.hidden = !$('qFields').innerHTML; $('qTags').parentElement.hidden = !$('qTags').innerHTML;
  $('go').textContent = draft.editId && !wasDraft() ? 'SAVE CHANGES' : st === 'due' ? 'PLAN IT' : st === 'running' ? 'START' : 'LOG';
}
const qTypeIdsFields = ids => qFields({types: ids});
const Q_GEAR = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8.4" stroke-width="3.2" stroke-dasharray="2.7 2.7"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2.2"/></svg>';
const Q_CLOCK = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/></svg>';

// sidequests come first: each can be done (with stars) or due as part of this log
const qPlain = h => { const d = document.createElement('div'); d.innerHTML = h.replace(/<\/p>/g, '</p>\n'); return d.textContent.trim(); };
// a sidequest's own when, in a few words (only when it has one)
function qSubWhenTxt(c) {
  if (!c.own) return '';
  const w = qWhen({...c, mode: c.state || 'auto'});
  return qFmt(qDay(w.start), {month: 'short', day: 'numeric'}) + (w.dateOnly ? '' : ', ' + qClock(qMin(w.start.toISOString())) + (w.end ? '-' + qClock(qMin(w.end.toISOString())) : ''));
}
// sidequests come first: each can be done (with stars) or due as part of this log; tap its name to open it right here
// (its own date, start, end, length and a note; untouched, it goes with the quest's date)
function qSubsHtml(q) {
  const subs = q ? qSubs(q.id).filter(x => !x.archived) : [];
  const row = (id, name, cur) => `<div class="qsubw${cur.open ? ' open' : ''}"><div class="qsub${cur.state ? ' ' + cur.state : ''}"><button class="qsubn" data-act="qgsubo" data-v="${id}" aria-expanded="${!!cur.open}"><b>${esc(name)}</b>${cur.own ? `<small>${esc(qSubWhenTxt(cur))}</small>` : ''}</button>
      <span class="qmini" data-qstar="${id}">${stars(cur.rating || 0)}</span>
      <button class="tag${cur.state === 'done' ? ' on' : ''}" data-act="qgsub" data-k="done" data-v="${id}">Done</button><button class="tag${cur.state === 'due' ? ' on' : ''}" data-act="qgsub" data-k="due" data-v="${id}">Due</button></div>
      ${cur.open ? qSubPanel(id, cur) : ''}</div>`;
  if (!q && !$('t').value.trim()) return '';
  return `<div class="qsubs">${subs.length || qF.newSub.length ? '<h4 class="qh">SIDEQUESTS</h4>' : ''}
    ${subs.map(x => row(x.id, x.title, qF.subs[x.id] || {})).join('')}
    ${qF.newSub.map((n, i) => row('new:' + i, n, qF.subs['new:' + i] || {state: 'done'})).join('')}
    <div class="qrowin"><input id="qgSub" placeholder="Add sidequest" maxlength="80" autocomplete="off"><button class="go2" data-act="qgsubadd">ADD</button></div></div>`;
}
function qSubPanel(id, c) {
  const f = k => `data-qsub="${id}" data-k="${k}"`, day = c.own ? c.day : qF.day;
  return `<div class="qsubp"><div class="qwhen">
      <label>Date<input type="date" ${f('day')} value="${day || ''}"></label>
      <label>Start<span class="nowrow"><input type="time" ${f('s')} value="${c.own ? c.s || '' : ''}"><button type="button" class="nowb" data-act="qgsubnow" data-v="${id}" data-k="s" title="Right now" aria-label="Right now">${Q_CLOCK}</button></span></label>
      <label>End<span class="nowrow"><input type="time" ${f('e')} value="${c.own ? c.e || '' : ''}"><button type="button" class="nowb" data-act="qgsubnow" data-v="${id}" data-k="e" title="Right now" aria-label="Right now">${Q_CLOCK}</button></span></label>
      <label>Length<span class="qlen"><input type="number" min="0" max="48" ${f('lh')} value="${c.own && c.lh || ''}" placeholder="0">h<input type="number" min="0" max="59" ${f('lm')} value="${c.own && c.lm || ''}" placeholder="0">m</span></label></div>
    <textarea ${f('note')} rows="2" placeholder="Notes">${esc(c.note || '')}</textarea>
    ${c.own ? `<button class="link" data-act="qgsubsame" data-v="${id}">Same date as the quest</button>` : ''}</div>`;
}

// one field, by kind. Values live in qF.f[field id]
function qFieldHtml(fd) {
  const v = qF.f[fd.id], id = esc(fd.id), lab = `<label>${esc(fd.name)}${fd.unit ? ` <small>(${esc(fd.unit)})</small>` : ''}</label>`;
  if (fd.kind === 'number') return `<div class="qfield">${lab}<input type="number" step="any" data-qv="${id}" value="${v ?? ''}"></div>`;
  if (fd.kind === 'date') return `<div class="qfield">${lab}<input type="date" data-qv="${id}" value="${v || ''}"></div>`;
  if (fd.kind === 'choice') return `<div class="qfield">${lab}<input data-qv="${id}" list="ql-${id}" value="${esc(v || '')}" autocomplete="off" placeholder="Pick or type a new one"><datalist id="ql-${id}">${(fd.options || []).map(o => `<option value="${esc(o)}">`).join('')}</datalist></div>`;
  if (fd.kind === 'multi' || fd.kind === 'tags') {
    const l = v || [], known = fd.kind === 'tags' ? qTagValues(fd) : fd.options || [];
    return `<div class="qfield">${lab}<div class="qchips">${l.map((x, i) => `<span class="chip ${fd.kind === 'tags' ? 'tchip' : ''}">${esc(x)}<button class="x" data-act="qgmx" data-k="${id}" data-v="${i}" aria-label="Remove">x</button></span>`).join('')}
      ${known.filter(o => !l.includes(o)).slice(0, 24).map(o => `<button class="tag qopt" data-act="qgmadd" data-k="${id}" data-v="${esc(o)}">${esc(o)}</button>`).join('')}</div>
      <input data-qm="${id}" placeholder="${fd.kind === 'tags' ? 'Add a tag, then Enter' : 'Add one, then Enter'}" autocomplete="off"></div>`;
  }
  if (fd.kind === 'sets') {
    const l = v && v.length ? v : [{w: '', r: ''}];
    return `<div class="qfield">${lab}<div class="qsets">${l.map((s, i) => `<div><input type="number" step="any" data-qs="${id}:${i}:w" value="${s.w}" placeholder="weight"><span>x</span><input type="number" data-qs="${id}:${i}:r" value="${s.r}" placeholder="reps"><button class="ib" data-act="qgsetx" data-k="${id}" data-v="${i}" aria-label="Remove set">x</button></div>`).join('')}</div>
      <button class="link" data-act="qgset" data-v="${id}">+ add a set</button></div>`;
  }
  return `<div class="qfield">${lab}<input data-qv="${id}" value="${esc(v || '')}" autocomplete="off"></div>`;
}
// tags you've used in this field before (most used first)
function qTagValues(fd) { const n = new Map(); qLogs().forEach(l => ((l.f || {})[fd.id] || []).forEach(t => n.set(t, (n.get(t) || 0) + 1))); return [...n.entries()].sort((a, b) => b[1] - a[1]).map(x => x[0]); }

/* --- reading the inputs back --- */
function qFormRead() {
  if (!qF || !$('qgDay')) return;
  qF.day = $('qgDay').value || qToday(); if (qF.mode !== 'now') { qF.s = $('qgS').value; qF.e = $('qgE').value; }
  qF.lh = Math.max(0, +$('qgLH').value || 0); qF.lm = Math.max(0, +$('qgLM').value || 0);
  $('secs').querySelectorAll('[data-qsub]').forEach(x => { const c = qF.subs[x.dataset.qsub] || (qF.subs[x.dataset.qsub] = {}), k = x.dataset.k, v = k === 'lh' || k === 'lm' ? Math.max(0, +x.value || 0) : x.value;
    if (k === 'note') { c.note = v; return; }
    const was = c.own ? c[k] : k === 'day' ? qF.day : k === 'lh' || k === 'lm' ? 0 : '';
    if (v !== was && !(k === 'day' && !v)) { if (!c.own) { c.day = qF.day; c.s = ''; c.e = ''; c.lh = 0; c.lm = 0; c.own = true; } c[k] = v; if (!c.state) c.state = qWhen({...c, mode: 'auto'}).state === 'due' ? 'due' : 'done'; } });
  $('secs').querySelectorAll('[data-qv]').forEach(x => { const v = x.value.trim(); qF.f[x.dataset.qv] = x.type === 'number' ? (v === '' ? undefined : +v) : v || undefined; });
  $('secs').querySelectorAll('[data-qs]').forEach(x => { const [id, i, k] = x.dataset.qs.split(':'); const l = qF.f[id] = qF.f[id] && qF.f[id].length ? qF.f[id] : [{w: '', r: ''}]; (l[+i] = l[+i] || {w: '', r: ''})[k] = x.value; });
}
// the log as it stands (for the preview card)
function qFormItem() {
  qFormRead(); const q = qFq(), w = qWhen();
  return {...(q ? qStamp(q) : {types: qF.types.map(id => (qGet(id) || {}).name).filter(Boolean)}), start: w.start.toISOString(), end: w.end ? w.end.toISOString() : null, dateOnly: w.dateOnly || undefined, minutes: w.minutes, state: w.state, tags: qTagsOut(q)};
}
const qTagsOut = q => { const out = {}; (q ? qFields(q) : qTypeIdsFields(qF.types)).filter(f => f.kind === 'tags').forEach(f => { const v = qF.f[f.id]; if (v && v.length) out[f.name] = v; }); return Object.keys(out).length ? out : undefined; };

/* --- saving: makes the quest if it's new, then hands app.js the log's fields; afterwards its sidequests' logs --- */
async function qFormSave(asDraft) {
  qFormRead();
  const title = $('t').value.trim(); if (!title) { $('err').textContent = 'What quest is it?'; return false; }
  let q = qFq();
  if (!q || key(q.title) !== key(title)) q = qByName(qQuests(), title);
  if (!q) {
    if (!qF.types.length && !qF.parent) { $('err').textContent = 'Put the new quest in a type (or under a quest).'; return false; }
    q = {id: qId('qu'), kind: 'quest', is_public: false, created: new Date().toISOString(), title, types: [...qF.types], parents: qF.parent ? [qF.parent] : undefined};
    if (!await qPut([q])) return false;
  }
  const w = qWhen(), f = {}, fds = qFields(q);
  fds.forEach(fd => { let v = qF.f[fd.id]; if (fd.kind === 'sets' && v) v = v.filter(s => s.w !== '' || s.r !== '').map(s => ({w: s.w === '' ? '' : +s.w, r: s.r === '' ? '' : +s.r})); if (v != null && v !== '' && !(Array.isArray(v) && !v.length)) f[fd.id] = v; });
  const subs = Object.entries(qF.subs).filter(([, v]) => v.state);
  if (!draft.rating && subs.some(([, v]) => v.rating)) { const r = subs.map(([, v]) => v.rating).filter(Boolean); draft.rating = Math.round(r.reduce((a, b) => a + b, 0) / r.length * 2) / 2; }   // the quest's stars: its sidequests' average, unless you gave it some
  const fields = {...qStamp(q), day: qDay(w.start), start: w.start.toISOString(), end: w.end ? w.end.toISOString() : null, dateOnly: w.dateOnly || undefined,
    len: w.len || undefined, minutes: w.minutes || undefined, state: w.state, f: Object.keys(f).length ? f : undefined, tags: qTagsOut(q), of: qF.of || undefined, gsrc: qF.gsrc || undefined, gtitle: qF.gtitle || undefined};
  if (w.state !== 'done') fields.num = undefined;
  const qid = q.id, newSub = [...qF.newSub], subState = JSON.parse(JSON.stringify(qF.subs));
  return {title: q.title, fields, after: async o => {
    const saves = [];
    // choices you typed that weren't on the list yet join it
    qTypesOf(qGet(qid)).flatMap(qChain).forEach(t => { let ch = false; const fl = (t.fields || []).map(fd => { if (!['choice', 'multi'].includes(fd.kind) || f[fd.id] == null) return fd; const add = [].concat(f[fd.id]).filter(v => v && !(fd.options || []).includes(v)); if (!add.length) return fd; ch = true; return {...fd, options: [...(fd.options || []), ...add]}; }); if (ch && !saves.some(x => x.id === t.id)) saves.push({...t, fields: fl}); });
    // sidequests: new ones become quests under this one; each ticked one gets its own log, tied to this one
    const ids = {};
    newSub.forEach((n, i) => { const ex = qByName(qQuests(), n); const sq = ex ? {...ex, parents: [...new Set([...(ex.parents || []), qid])]} : {id: qId('qu'), kind: 'quest', is_public: false, created: new Date().toISOString(), title: n, types: [], parents: [qid]}; ids['new:' + i] = sq; saves.push(sq); });
    let n = nextNum(all.filter(isLog));
    for (const [id, v] of Object.entries(subState)) {
      const sq = ids[id] || qGet(id); if (!sq) continue;
      const old = v.id && qGet(v.id);
      if (!v.state) { if (old) await qDel([old.id], `Took ${sq.title} off this log`); continue; }
      const st = qStamp(sq.parents ? sq : {...sq, parents: [qid]}), was = all.find(x => x.id === o.id);
      // a sidequest given its own date or time (in its own Log form) keeps it; otherwise it goes with its quest
      const sw = v.own && qWhen({...v, mode: v.state});
      const when = sw ? {day: qDay(sw.start), start: sw.start.toISOString(), end: sw.end ? sw.end.toISOString() : null, dateOnly: sw.dateOnly || undefined, minutes: sw.minutes || undefined, len: sw.len || undefined}
        : {day: o.day, start: o.start, end: null, dateOnly: true, minutes: undefined, len: undefined};
      const note = (v.note || '').trim(), nt = note !== (v.note0 || '') ? {desc: note || undefined, html: note ? note.split('\n').map(x => `<p>${esc(x) || '<br>'}</p>`).join('') : undefined} : {};
      saves.push({...(old || {id: qId('lg'), is_public: o.is_public, logged: new Date().toISOString()}), ...st, parentLog: o.id, parentTitle: o.title, ...when, ...nt,
        state: v.state, rating: v.rating || undefined, num: v.state === 'done' && o.is_public ? (old && old.num) || n++ : old && old.num});
    }
    if (saves.length) await qPut(saves);
  }};
}

/* --- clicks and typing in the form --- */
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-act^="qg"]'); if (!b || !qF || $('modal').hidden || b.closest('#qSheet')) return;   // (the type preview's look-alike buttons do nothing)
  const a = b.dataset.act, v = b.dataset.v, k = b.dataset.k; qFormRead();
  if (a === 'qgmode') { qF.mode = qF.mode === v ? 'auto' : v; if (v === 'now') { qF.day = qToday(); qF.e = ''; } }
  else if (a === 'qgnow') { const hm = qHM(new Date().toISOString()); qF.day = qF.day || qToday(); if (v === 's') { qF.s = hm; qF.e = ''; qF.mode = 'auto'; qF.day = qToday(); } else { qF.e = hm; qF.day = qToday(); if (qF.mode === 'now') qF.mode = 'auto'; } }
  else if (a === 'qgsub') { const c = qF.subs[v] || (qF.subs[v] = {}); c.state = c.state === k ? null : k; }
  else if (a === 'qgsubo') { const c = qF.subs[v] || (qF.subs[v] = {}); c.open = !c.open; }
  else if (a === 'qgsubsame') { const c = qF.subs[v]; if (c) c.own = false; }
  else if (a === 'qgsubnow') { const c = qF.subs[v] || (qF.subs[v] = {}); if (!c.own) { c.s = ''; c.e = ''; c.lh = 0; c.lm = 0; c.own = true; } c.day = qToday(); c[k] = qHM(new Date().toISOString()); if (k === 's') c.e = ''; if (!c.state || k === 'e') c.state = k === 'e' ? 'done' : c.state || 'done'; }
  else if (a === 'qgsubadd') { const n = $('qgSub').value.trim(); if (n) { qF.newSub.push(n); qF.subs['new:' + (qF.newSub.length - 1)] = {state: 'done'}; } }
  else if (a === 'qgtx') qF.types = qF.types.filter(x => x !== v);
  else if (a === 'qgquest') return qQuestOpen(qF.qid, () => { qFormDraw(); drawDraft(); });
  else if (a === 'qgtype') return qTypeOpen(v, () => { qFormDraw(); });
  else if (a === 'qgmx') { qF.f[k].splice(+v, 1); }
  else if (a === 'qgmadd') { const l = qF.f[k] = qF.f[k] || []; if (!l.includes(v)) l.push(v); }
  else if (a === 'qgset') { const l = qF.f[v] = qF.f[v] && qF.f[v].length ? qF.f[v] : [{w: '', r: ''}]; const last = l[l.length - 1]; l.push({...last}); }
  else if (a === 'qgsetx') { const l = qF.f[k] || []; l.splice(+v, 1); }
  else if (a === 'qgpick') { qF.qid = v; const q = qGet(v); $('t').value = q.title; if (!qF.pubSet) $('pub').checked = qPubDefault(q); qFillLast(q); }
  qFormDraw();
});
// pick a quest while typing its name: a list of matches under the box (arrow keys and Enter work too)
function qSuggest() {
  const box = $('qSug'); if (!box || !qF) return;
  const t = $('t').value.trim(), l = t ? qQuests().filter(q => key(q.title).includes(key(t)) && !q.archived).sort((a, b) => key(a.title).startsWith(key(t)) ? -1 : key(b.title).startsWith(key(t)) ? 1 : 0).slice(0, 7) : [];
  const exact = l.find(q => key(q.title) === key(t));
  box.innerHTML = exact && l.length === 1 ? '' : l.map((q, i) => `<button class="${i === qF.sug ? 'hi' : ''}" data-act="qgpick" data-v="${q.id}"><b>${esc(q.title)}</b><small>${esc([...qTops(q).filter(x => x.id !== q.id).map(x => x.title), ...qTypesOf(q).map(qPath)].join(' · '))}</small></button>`).join('');
}
$('t').addEventListener('input', () => {
  if (!qF || draft.kind !== 'e') return;
  qFormRead(); const ex = qByName(qQuests(), $('t').value); qF.qid = ex ? ex.id : null; qF.sug = -1;
  if (ex) { if (!qF.pubSet) $('pub').checked = qPubDefault(ex); qFillLast(ex); }
  qFormDraw(); qSuggest();
});
$('t').addEventListener('keydown', ev => {
  if (!qF || draft.kind !== 'e') return;
  const opts = [...document.querySelectorAll('#qSug button')]; if (!opts.length) return;
  if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); qF.sug = (qF.sug + (ev.key === 'ArrowDown' ? 1 : opts.length - 1 + (qF.sug < 0 ? 1 : 0))) % opts.length; qSuggest(); }
  else if (ev.key === 'Enter' && qF.sug >= 0) { ev.preventDefault(); opts[qF.sug].click(); }
});
$('pub').addEventListener('change', () => { if (qF) qF.pubSet = true; });
$('secs').addEventListener('change', ev => {
  if (!qF || draft.kind !== 'e') return;
  const id = ev.target.id;
  if (id === 'qgParent') { qFormRead(); qF.parent = ev.target.value; qFormDraw(); }
  else if (['qgDay', 'qgS', 'qgE', 'qgLH', 'qgLM'].includes(id) || (ev.target.dataset.qsub && ev.target.dataset.k !== 'note')) { qFormRead(); qFormDraw(); }
});
$('secs').addEventListener('keydown', ev => {
  if (ev.key !== 'Enter' || !qF) return;
  if (ev.target.id === 'qgSub') { ev.preventDefault(); document.querySelector('[data-act="qgsubadd"]').click(); }
  else if (ev.target.dataset.qm) { ev.preventDefault(); const id = ev.target.dataset.qm, v = ev.target.value.trim(); if (v) { qFormRead(); const l = qF.f[id] = qF.f[id] || []; if (!l.includes(v)) l.push(v); qFormDraw(); const i = document.querySelector(`[data-qm="${id}"]`); if (i) i.focus(); } }
});
// sidequest stars: tap or slide, half stars
$('secs').addEventListener('pointerdown', ev => {
  const box = ev.target.closest('[data-qstar]'); if (!box || !qF) return;
  ev.preventDefault();
  const set = e2 => { const r = box.firstElementChild.getBoundingClientRect(), v = Math.min(5, Math.max(.5, Math.ceil((e2.clientX - r.left) / r.width * 10) / 2)), id = box.dataset.qstar, c = qF.subs[id] || (qF.subs[id] = {});
    c.rating = v; if (!c.state) c.state = 'done'; box.innerHTML = stars(v); };
  set(ev); const mv = e2 => set(e2), up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); qFormRead(); qFormDraw(); };
  addEventListener('pointermove', mv); addEventListener('pointerup', up);
});

// the type picker in the form (a new quest's types)
QTP.qg = (v, isNew) => { if (!qF) return; qFormRead();
  if (isNew) return qTypeOpen(null, t => { qF.types.push(t.id); qFormDraw(); qTypePickFocus('qg'); }, {name: v});
  if (!qF.types.includes(v)) qF.types.push(v); qFormDraw(); qTypePickFocus('qg'); };
QTP.qgChosen = () => qF ? qF.types : [];
