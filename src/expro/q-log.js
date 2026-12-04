/* ===== EXPRO, part 3: THE LOG FORM. The form itself (description, photos, preview card, Public) lives in public/app.js;
   this fills in its quest parts, on EXP and EXPRO alike:
   - INSIDE QUEST (above the name): put the quest inside another one;
   - the QUEST: type a name to pick one you have (or make a new one, in a type). A type with sub-types offers them right
     after you pick it (TV Show, then TV Season, then TV Episode); sub-types aren't in the list until then;
   - SIDEQUESTS: each one a whole entry form of its own, indented under its quest (name, type, when, fields, stars, notes),
     and each can have sidequests of its own. Fold any of them up. Each becomes its own log, tied to the one above it;
   - WHEN: a date always; start / end / length if you like. The times say what it is: in the future it's due, in the past
     it's done. Start now = running until you press Done. Mark as due / Mark as worked on / Mark as done say it outright.
     Worked on = done for today, not finished (log.worked); untouched, a quest with sidequests in the form is worked on.
     Sidequests have all of this too, and everything else the quest has: fields, rating, a description editor, photos, Public;
   - the FIELDS its types ask for, and its TAG fields (people, places...). The gear opens the quest's settings.
   app.js calls qFormOpen, qFormDraw, qFormItem and qFormSave. --- */

let qF = null;   // what's in the form: {qid, types, parent, mode, day, s, e, lh, lm, f, kids (sidequest entries), gone (their logs to delete), of, pubSet}
const qFq = () => qGet(qF && qF.qid);
// a SIDEQUEST ENTRY: {k, title, qid, types, open, state, rating, note, own (its own date or time), day, s, e, lh, lm, f, kids, id (its log, when editing)}
let qEK = 0;
const qEntNew = (o = {}) => ({k: 'e' + (++qEK), title: '', qid: null, types: [], set: qSetOf(null), open: true, mode: 'auto', rating: 0, note: '', html: '', imgs: [], own: false, day: '', s: '', e: '', lh: 0, lm: 0, f: {}, kids: [], ...o});
const qEntAll = (l = qF.kids, par = qF, out = []) => { l.forEach(e => { out.push([e, par]); qEntAll(e.kids, e, out); }); return out; };
const qEntGet = k => (qEntAll().find(([e]) => e.k === k) || [])[0];
const qEntPar = e => (qEntAll().find(([x]) => x === e) || [])[1] || qF;
const qEntOf = el => { const w = el && el.closest && el.closest('.qent'); return w ? qEntGet(w.dataset.ent) || qF : qF; };   // the entry an input sits in (or the main quest)
const qEntQ = e => e === qF ? qFq() : qGet(e.qid);
const qEntName = e => e === qF ? $('t').value.trim() : e.title.trim();
// the types an entry's quest has: the ones in the form (a quest you have starts with its own), else the same as the quest it's inside
function qEntTypes(e) {
  if (e.types.length) return e.types.filter(qGet);
  return qEntUpTypes(e);
}
function qEntUpTypes(e) {   // the types it gets from the quest it's inside
  if (e !== qF) return qEntTypes(qEntPar(e));
  const q = qFq(), ps = [...(q ? q.parents || [] : []), ...(qF.parent ? [qF.parent] : [])];
  return [...new Set(ps.flatMap(id => qTypeIds(qGet(id))))];
}
const qEntUpName = e => e !== qF ? qEntName(qEntPar(e)) : (qGet(qF.parent) || qGet(((qFq() || {}).parents || [])[0]) || {}).title || '';
// a quest's settings, as the form holds them (they're saved onto the quest with the log)
const qSetOf = q => q ? {rep: q.repeat ? q.repeat.per : '', n: q.repeat ? q.repeat.n : 1, pub: q.pub == null ? '' : q.pub ? 'y' : 'n', drain: !!q.drain, arch: !!q.archived}
  : {rep: '', n: 1, pub: '', drain: false, arch: false};
const qSetFields = (types, st) => ({types: [...types], repeat: st.rep ? {per: st.rep, n: Math.max(1, +st.n || 1)} : undefined, pub: st.pub === '' ? undefined : st.pub === 'y', drain: st.drain || undefined, archived: st.arch || undefined});
const qSetChanged = (q, e) => JSON.stringify(qSetFields(q.types || [], qSetOf(q))) !== JSON.stringify(qSetFields(e.types, e.set));
function qEntUse(e, q) { e.types = q ? [...(q.types || [])] : e.types; e.set = qSetOf(q); }   // a quest you have: the form starts with its types and settings
const qEntFieldsAll = e => qFields({types: qEntTypes(e)});
// the fields an entry asks for: a sidequest skips the ones a quest above it already asks (it gets the same answer)
function qEntFields(e) {
  const l = qEntFieldsAll(e); if (e === qF) return l;
  const up = new Set(); for (let x = qEntPar(e); x; x = x === qF ? null : qEntPar(x)) qEntFieldsAll(x).forEach(f => up.add(f.id));
  return l.filter(f => !up.has(f.id));
}
const qClone = x => JSON.parse(JSON.stringify(x || {}));
const qLenOf = l => l.len || (l.dateOnly ? l.minutes : 0) || 0;
// editing a log: its sidequests' logs (and theirs) come back as entries, folded up
function qEntLoad(p) {
  return qLogs().filter(l => l.parentLog === p.id).map(l => { const q = qGet(l.quest), ln = qLenOf(l), note = l.desc || (l.html ? qPlain(l.html) : '');
    return qEntNew({title: q ? q.title : l.title, qid: q ? q.id : null, id: l.id, open: false, mode: qModeOf(l), gcal: l.gcal, rating: l.rating || 0, pub: l.is_public !== p.is_public ? !!l.is_public : undefined,
      note, note0: note, html: l.html || '', html0: l.html || '', imgs: (l.images || []).map((r, i) => ({key: r, ref: r, url: imgSrc(r), h: (l.imgH || [])[i] || null})), own: l.day !== p.day || l.start !== p.start || !l.dateOnly, day: l.day, s: l.start && !l.dateOnly ? qHM(l.start) : '', e: l.end ? qHM(l.end) : '',
      lh: Math.floor(ln / 60), lm: ln % 60, f: qClone(l.f), types: q ? [...(q.types || [])] : [], set: qSetOf(q), kids: qEntLoad(l)}); });
}

// a log's status as the form's buttons: running = Start now, due, worked on (it doesn't finish the quest), done
const qModeOf = l => ({running: 'now', due: 'due'})[qStateOf(l)] || (l.worked ? 'worked' : 'done');
function qFormOpen(old, pre) {
  const o = old || {};
  const q = qGet(o.quest || pre.quest);
  qF = {qid: q ? q.id : null, types: q ? [...(q.types || [])] : [...(pre.types || [])], set: qSetOf(q), parent: pre.parent || '', mode: old ? qModeOf(o) : pre.mode || 'auto', gcal: o.gcal,
    day: o.day || pre.day || qToday(), s: o.start && !o.dateOnly ? qHM(o.start) : pre.s || '', e: o.end ? qHM(o.end) : pre.e || '',
    lh: 0, lm: 0, f: qClone(o.f), kids: old ? qEntLoad(old) : [], gone: [], of: o.of || pre.of || null, gsrc: o.gsrc || pre.gsrc, gtitle: o.gtitle || pre.gtitle, pubSet: !!old, sug: -1, up: false};
  const len = qLenOf(o) || pre.len || 0; qF.lh = Math.floor(len / 60); qF.lm = len % 60;
  if (q && !old) $('t').value = q.title;
  if (!old && q) { $('pub').checked = qPubDefault(q); qFillLast(q); }
  if (!old && pre.done) qF.mode = 'done';
  $('tl').textContent = 'Quest';
}
// a quest you've done before: its fields start from last time (sets, choices), so it's quick to log again
function qFillLast(q, vals = qF.f) {
  const last = qLogsOf(q.id).filter(l => l.f).sort((a, b) => (b.start || '').localeCompare(a.start || ''))[0];
  if (last) qFields(q).forEach(fd => { if (['sets', 'choice', 'multi', 'tags'].includes(fd.kind) && last.f[fd.id] != null && vals[fd.id] == null) vals[fd.id] = JSON.parse(JSON.stringify(last.f[fd.id])); });
}

/* --- what the times say this is --- */
function qWhen(f = qF) {   // (f: the form, or one sidequest entry)
  const now = Date.now(), soon = now + 2 * 6e4, len = f.lh * 60 + f.lm;
  let start = null, end = null, dateOnly = false;
  if (f.mode === 'now') { start = new Date(); end = null; }
  else if (f.s) { start = new Date(qAt(f.day, qHMmin(f.s))); if (f.e && f.e !== f.s) { end = new Date(qAt(f.day, qHMmin(f.e))); if (end < start) end = new Date(+end + 864e5); } else if (len) end = new Date(+start + len * 6e4); }   // (the same start and end: no length, not a whole day)
  else if (f.e) { end = new Date(qAt(f.day, qHMmin(f.e))); start = new Date(+end - Math.max(1, len) * 6e4); }
  else { dateOnly = true; start = new Date(qAt(f.day, 720)); }
  let state = f.mode === 'now' ? 'running' : f.mode === 'due' ? 'due' : f.mode === 'done' || f.mode === 'worked' ? 'done' : null;
  if (!state) state = dateOnly ? (f.day > qToday() ? 'due' : 'done') : +start > soon ? 'due' : !end && +start <= now && f.day === qToday() && !f.e ? 'running' : end && +end > soon ? 'due' : 'done';
  const minutes = dateOnly ? len : end ? Math.max(1, Math.round((end - start) / 6e4)) : len;
  return {start, end, dateOnly, state, minutes, len};
}
const QF_STATE = {done: 'Done', due: 'Due', running: 'Running from now'};
// worked on: done for today, but the quest isn't finished. You say which; untouched, a quest with sidequests in the form is worked on
const qWorkedOf = (e, w) => w.state === 'done' && (e.mode === 'worked' || (e.mode === 'auto' && e.kids.length > 0));
// a sidequest that hasn't been given its own date or time goes with its quest's date
const qEntSrc = e => e === qF || e.own ? e : {...e, day: qF.day, s: '', e: '', lh: 0, lm: 0};
const qEntW = e => qWhen(qEntSrc(e));
function qEntOwn(e) { if (e === qF || e.own) return; e.day = qF.day; e.s = ''; e.e = ''; e.lh = 0; e.lm = 0; e.own = true; }
const qStateWord = (e, w) => w.state === 'done' ? (qWorkedOf(e, w) ? 'Worked on' : 'Done') : QF_STATE[w.state];
/* --- WHEN and STATUS: the same block for the quest and every sidequest --- */
function qWhenHtml(e) {
  const w = qEntW(e), st = w.state, src = qEntSrc(e), now = e.mode === 'now', ed = k => `data-ew="${k}"`, q = qEntQ(e);
  const x = st === 'done' ? (qDrain(q) ? -1 : 1) * Math.max(1, w.minutes || 0) : 0, on = m => e.mode === m ? ' on' : '';
  return `<div class="qwhen">
      <label>Date<input type="date" ${ed('day')} value="${src.day || ''}"></label>
      <label>Start<span class="nowrow"><input type="time" ${ed('s')} value="${now ? qHM(new Date().toISOString()) : src.s || ''}"${now ? ' disabled' : ''}><button type="button" class="nowb" data-act="qgnow" data-v="s" title="Right now" aria-label="Right now">${Q_CLOCK}</button></span></label>
      <label>End<span class="nowrow"><input type="time" ${ed('e')} value="${src.e || ''}"${now ? ' disabled' : ''}><button type="button" class="nowb" data-act="qgnow" data-v="e" title="Right now" aria-label="Right now">${Q_CLOCK}</button></span></label>
      <label>Length<span class="qlen"><input type="number" min="0" max="48" ${ed('lh')} value="${src.lh || ''}" placeholder="0">h<input type="number" min="0" max="59" ${ed('lm')} value="${src.lm || ''}" placeholder="0">m</span></label></div>
    ${e !== qF && e.own ? `<button class="link" data-act="qgesame">Same date as ${esc(qEntName(qEntPar(e)) || 'its quest')}</button>` : ''}
    <div class="qmodes"><button class="tag${on('now')}" data-act="qgmode" data-v="now">Start now</button><button class="tag${on('due')}" data-act="qgmode" data-v="due">Mark as due</button><button class="tag${on('worked')}" data-act="qgmode" data-v="worked">Mark as worked on</button><button class="tag${on('done')}" data-act="qgmode" data-v="done">Mark as done</button></div>
    <p class="qstate ${st}"><b>${qStateWord(e, w)}</b>${st === 'done' ? ` · ${x < 0 ? '' : '+'}${x} EXP` : st === 'due' ? ` · ${qFmt(src.day, {weekday: 'short', month: 'short', day: 'numeric'})}${w.dateOnly ? '' : ', ' + qClock(qMin(w.start.toISOString()))}` : ''}${e === qF && qF.of ? ' · working on something due' : ''}</p>
    ${w.dateOnly ? '' : qGPickLogHtml(e)}`;
}

/* --- drawing --- */
function qFormDraw() {
  if (!qF) return;
  const q = qFq(), w = qWhen(), tvals = $('t').value.trim();
  if (!q && !qF.pubSet && !draft.editId) $('pub').checked = qPubDefault({types: qF.types, parents: qF.parent ? [qF.parent] : []});   // a new quest: public if its type is
  $('qUp').innerHTML = qUpHtml(q);
  // the quest: its folders and settings, or (new) its type
  $('qQuest').innerHTML = `<div class="qsug" id="qSug"></div>` + (q || tvals ? qBlockHtml(qF) + qEntsHtml(qF) : '');
  // when
  const st = w.state;
  $('qWhen').innerHTML = qWhenHtml(qF);
  // fields
  const fs = qEntFields(qF);
  $('qFields').innerHTML = fs.filter(f => f.kind !== 'tags').map(f => qFieldHtml(f)).join('');
  $('qTags').innerHTML = fs.filter(f => f.kind === 'tags').map(f => qFieldHtml(f)).join('');
  $('qFields').parentElement.hidden = !$('qFields').innerHTML; $('qTags').parentElement.hidden = !$('qTags').innerHTML;
  $('go').textContent = draft.editId && !wasDraft() ? 'SAVE CHANGES' : st === 'due' ? 'PLAN IT' : st === 'running' ? 'START' : 'LOG';
  qEntMount();
}
const Q_GEAR = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8.4" stroke-width="3.2" stroke-dasharray="2.7 2.7"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2.2"/></svg>';
const Q_CLOCK = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/></svg>';
const Q_FOLD = o => `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="transform:rotate(${o ? 90 : 0}deg)"><path d="M9 5l7 7-7 7"/></svg>`;

/* --- INSIDE QUEST, above the name --- */
function qUpHtml(q) {
  const ups = [...new Set([...(q ? q.parents || [] : []), ...(qF.parent ? [qF.parent] : [])])].map(qGet).filter(Boolean);
  const chips = ups.map(p => `<span class="chip qq">${esc(p.title)}${p.id === qF.parent ? `<button class="x" data-act="qgupx" aria-label="Remove">x</button>` : ''}</span>`).join('');
  if (qF.up) return `<div class="qup"><span class="mute qsmall">Inside</span>${chips}<input id="qgUpIn" placeholder="Which quest?" autocomplete="off"><button class="link" data-act="qgup">Cancel</button></div><div class="qsug" id="qgUpSug"></div>`;
  return `<div class="qup">${ups.length ? `<span class="mute qsmall">Inside</span>${chips}` : ''}${!qF.parent ? `<button class="link" data-act="qgup">${ups.length ? '+ Another' : 'Inside quest'}</button>` : ''}</div>`;
}
function qUpSuggest() {
  const box = $('qgUpSug'), inp = $('qgUpIn'); if (!box || !inp) return;
  const t = key(inp.value.trim()), q = qFq(), bad = q ? new Set([q.id, ...qDescendants(q.id), ...(q.parents || [])]) : new Set();
  const l = qQuests().filter(x => !x.archived && !bad.has(x.id) && (!t || key(x.title).includes(t)))
    .sort((a, b) => t ? (key(b.title).startsWith(t) - key(a.title).startsWith(t)) : (b.created || '').localeCompare(a.created || '')).slice(0, 7);
  box.innerHTML = l.map(x => `<button data-act="qgupick" data-v="${x.id}"><b>${esc(x.title)}</b><small>${esc(qTypesOf(x).map(qPath).join(' · '))}</small></button>`).join('');
}

/* --- types: a chosen type offers its sub-types right after it (pick one to go a level deeper) --- */
function qTypeChosenHtml(ids, act) {
  return ids.map(id => { const t = qGet(id); if (!t) return ''; const kids = qKids(id);
    return `<span class="qtch"><span class="chip" style="${qChipStyle(t)}" title="${esc(qPath(t))}">${esc(qChain(t).length > 1 ? qPath(t) : t.name)}<button class="x" data-act="${act}x" data-v="${id}" aria-label="Remove">x</button></span>${kids.length ? `<span class="qtsub">${kids.map(x => `<button class="tag" data-act="${act}deep" data-v="${id}" data-k="${x.id}">${esc(x.name)}</button>`).join('')}</span>` : ''}</span>`; }).join('');
}
// the sub-types of the quest above: one tap makes this one of them
function qTypeQuick(ids, act, k = '') {
  const kids = [...new Map(ids.flatMap(id => qKids(id)).map(t => [t.id, t])).values()];
  return kids.length ? `<div class="qtsub qtquick"><span class="mute qsmall">or</span>${kids.map(t => `<button class="tag" data-act="${act}" data-v="${t.id}"${k ? ` data-k="${k}"` : ''}>${esc(t.name)}</button>`).join('')}</div>` : '';
}

/* --- THE QUEST BLOCK: the same for the quest and every sidequest. Its types (change them right here: x takes one off,
       a sub-type goes a level deeper, + Type adds one) and More (repeats, public, draining, archive). Saved onto the quest. --- */
function qBlockHtml(e) {
  const main = e === qF, act = main ? 'qgt' : 'qget', pick = main ? 'qg' : 'qe' + e.k, up = qEntUpTypes(e), q = qEntQ(e);
  const same = !e.types.length && up.length ? `<span class="mute qsmall">same type as ${esc(qEntUpName(e) || 'its quest')} (${up.map(id => esc((qGet(id) || {}).name)).join(', ')})</span>` : '';
  const showPick = e.tp || (!e.types.length && !up.length);
  const st = e.set, ex = k => `data-es="${k}"`;
  const more = e.more ? `<div class="qmorep">
      <label>Repeats<span class="qrowin"><select ${ex('rep')}><option value="">No</option><option value="d"${st.rep === 'd' ? ' selected' : ''}>Every day</option><option value="w"${st.rep === 'w' ? ' selected' : ''}>Times a week</option></select>
        ${st.rep ? `<input ${ex('n')} type="number" min="1" max="20" value="${st.n || 1}" class="qnum"><span class="mute qsmall">${st.rep === 'd' ? 'a day' : 'a week'}</span>` : ''}</span></label>
      <label>On EXP<select ${ex('pub')}><option value="">Like its type</option><option value="y"${st.pub === 'y' ? ' selected' : ''}>Public</option><option value="n"${st.pub === 'n' ? ' selected' : ''}>Private</option></select></label>
      <label class="chk"><input type="checkbox" ${ex('drain')}${st.drain ? ' checked' : ''}> Draining: its logs take EXP away</label>
      ${q ? `<label class="chk"><input type="checkbox" ${ex('arch')}${st.arch ? ' checked' : ''}> Archived (out of the library)</label>` : ''}</div>` : '';
  return `<div class="qqline">${q ? '' : `<span class="mute qsmall">New${e.types.length ? ', in' : ','}</span>`}${qTypeChosenHtml(e.types, act)}${same}
      <button class="link" data-act="${act}p">${e.tp ? 'Close' : e.types.length || same ? '+ Type' : 'Pick a type'}</button><button class="link" data-act="qgmore">${e.more ? 'Less' : 'More'}</button></div>
    ${!e.types.length && up.length ? qTypeQuick(up, act + 'k') : ''}${showPick ? qTypePickHtml(pick, e.types) : ''}${more}`;
}

/* --- SIDEQUESTS: whole entry forms, indented under their quest --- */
const qPlain = h => { const d = document.createElement('div'); d.innerHTML = h.replace(/<\/p>/g, '</p>\n'); return d.textContent.trim(); };
// a sidequest's own when, in a few words (only when it has one)
function qSubWhenTxt(c) {
  if (!c.own) return '';
  const w = qWhen(c);
  return qFmt(qDay(w.start), {month: 'short', day: 'numeric'}) + (w.dateOnly ? '' : ', ' + qClock(qMin(w.start.toISOString())) + (w.end ? '-' + qClock(qMin(w.end.toISOString())) : ''));
}
// the list under a quest (the main one or a sidequest): its entries, then "+ Add sidequest" and its sidequests you have, one tap each
function qEntsHtml(p) {
  const q = qEntQ(p), here = new Set(p.kids.map(e => e.qid).filter(Boolean));
  const last = id => qLogsOf(id).reduce((m, l) => (l.start || '') > m ? l.start : m, '');
  const have = q ? qSubs(q.id).filter(x => !x.archived && !here.has(x.id)).sort((a, b) => last(b.id).localeCompare(last(a.id)) || (b.created || '').localeCompare(a.created || '')).slice(0, 6) : [];
  const pk = p === qF ? '' : p.k;
  return `<div class="qents">${p.kids.map(qEntHtml).join('')}
    <div class="qeadd"><button class="link" data-act="qgeadd" data-v="${pk}">+ Add sidequest</button>${have.map(x => `<button class="tag" data-act="qgeaddq" data-k="${pk}" data-v="${x.id}">${esc(x.title)}</button>`).join('')}</div></div>`;
}
function qEntHtml(e) {
  const q = qEntQ(e), par = qEntPar(e), ts = qEntTypes(e).map(qGet).filter(Boolean);
  const x = `<button class="ib qex" data-act="qgex" title="Take it out of this log" aria-label="Take it out">x</button>`;
  const c = ts[0] ? qColor(ts[0]) : 'var(--line)', of = `<small class="qeof">sidequest of ${esc(qEntName(par) || 'the quest above')}</small>`;
  const ew = qEntW(e);
  if (!e.open) return `<div class="qent shut ${ew.state}" data-ent="${e.k}" style="--c:${c}">${of}<div class="qeh"><button class="ib qetog" data-act="qgetog" aria-label="Open">${Q_FOLD(0)}</button>
      <button class="qesum" data-act="qgetog"><b>${esc(e.title || 'Untitled sidequest')}</b><small>${[ts.map(t => t.name).join(', '), qStateWord(e, ew).toLowerCase(), qSubWhenTxt(e), e.imgs.length ? e.imgs.length + (e.imgs.length > 1 ? ' photos' : ' photo') : '', e.rating ? e.rating + ' stars' : '', e.kids.length ? e.kids.length + (e.kids.length > 1 ? ' sidequests' : ' sidequest') : ''].filter(Boolean).join(' · ')}</small></button>${x}</div></div>`;
  QTP['qe' + e.k] = (v, isNew) => { qFormRead();
    if (isNew) return qTypeOpen(null, t => { e.types.push(t.id); qFormDraw(); }, {name: v});
    if (!e.types.includes(v)) e.types.push(v); e.tp = false; qFormDraw(); };
  QTP['qe' + e.k + 'Chosen'] = () => e.types;
  const title = e.title.trim();
  const typeLine = title ? qBlockHtml(e) : '';
  const fs = title ? qEntFields(e) : [];
  return `<div class="qent ${ew.state}" data-ent="${e.k}" style="--c:${c}">${of}
    <div class="qeh"><button class="ib qetog" data-act="qgetog" aria-label="Fold it up">${Q_FOLD(1)}</button><input class="qet" value="${esc(e.title)}" placeholder="Sidequest" maxlength="80" autocomplete="off">${x}</div>
    <div class="qsug qesug">${qEntSugHtml(e)}</div>
    <div class="qeb">${typeLine}
      ${qWhenHtml(e)}
      ${fs.map(f => qFieldHtml(f, e.f)).join('')}
      <label>Rating ${e.rating ? `<span class="mute qsmall">${e.rating} / 5</span>` : ''}</label><div class="pk" data-qstar="${e.k}">${stars(e.rating || 0)}</div>
      <label>Description</label><div class="qedh" data-qed="${e.k}"></div>
      <label>Photos</label><div class="qeph">${e.imgs.map((im, i) => `<span class="qephi"><img src="${esc(im.url)}" alt=""${im.h ? ` style="height:${im.h}px"` : ''}><button class="ib" data-act="qgeimx" data-v="${i}" title="Remove this photo" aria-label="Remove this photo">x</button></span>`).join('')}</div>
      <input type="file" accept="image/*" multiple data-efi>
      <label class="chk"><input type="checkbox" data-epub${(e.pub ?? $('pub').checked) ? ' checked' : ''}> Public (anyone visiting your site can see this)</label>
      ${title ? qEntsHtml(e) : ''}</div></div>`;
}
// a sidequest's name: the quest's own sidequests that match first, then any other quest
function qEntSugHtml(e) {
  const t = key(e.title.trim()); if (!t || !e.sugOn) return '';
  const par = qEntPar(e), pq = qEntQ(par), mine = pq ? new Set(qSubs(pq.id).map(x => x.id)) : new Set();
  const bad = new Set(); for (let x = par; x; x = x === qF ? null : qEntPar(x)) { const xq = qEntQ(x); if (xq) bad.add(xq.id); }
  const l = qQuests().filter(x => !x.archived && !bad.has(x.id) && key(x.title).includes(t))
    .sort((a, b) => (mine.has(b.id) - mine.has(a.id)) || (key(b.title).startsWith(t) - key(a.title).startsWith(t))).slice(0, 6);
  if (l.length === 1 && key(l[0].title) === t) return '';
  return l.map(x => `<button data-act="qgepick" data-v="${x.id}"><b>${esc(x.title)}</b><small>${esc([...qTops(x).filter(y => y.id !== x.id).map(y => y.title), ...qTypesOf(x).map(qPath)].join(' · '))}</small></button>`).join('');
}

// one field, by kind. Values live in qF.f[field id] (a sidequest's in its own f)
function qFieldHtml(fd, vals = qF.f) {   // (vals: the main quest's values, or a sidequest's)
  const v = vals[fd.id], id = esc(fd.id), lab = `<label>${esc(fd.name)}${fd.unit ? ` <small>(${esc(fd.unit)})</small>` : ''}</label>`;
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


// each sidequest's description is a full editor like the quest's (made once, then moved back in after every redraw)
function qEntMount() {
  document.querySelectorAll('#secs [data-qed]').forEach(ph => {
    const e = qEntGet(ph.dataset.qed); if (!e) return;
    if (!e.qd) {
      const w = document.createElement('div'), d = document.createElement('div'); w.className = 'qedw'; w.appendChild(d);
      ph.appendChild(w);
      let q = null;
      if (window.Quill) { q = new Quill(d, {theme: 'snow', modules: {toolbar: [[{font: [false, 'serif', 'typewriter', 'display', 'mono']}, {size: ['small', false, 'large', 'huge']}],
          ['bold', 'italic', 'underline', 'strike'], [{list: 'ordered'}, {list: 'bullet'}], ['blockquote', 'link', 'video'], ['clean']]}});
        if (e.html) q.clipboard.dangerouslyPasteHTML(e.html); else q.setText(e.note || ''); q.history.clear(); }
      else { const t = document.createElement('textarea'); t.rows = 3; t.value = e.note || ''; d.replaceWith(t); e.qta = t; }
      e.qd = {w, q};
    } else ph.appendChild(e.qd.w);
  });
}

/* --- reading the inputs back --- */
function qFormRead() {
  if (!qF || !$('qWhen').querySelector('[data-ew]')) return;
  qEntAll().forEach(([e]) => { if (e.qd && e.qd.q) { e.note = e.qd.q.getText().trim(); e.html = e.qd.q.getLength() > 1 ? e.qd.q.root.innerHTML : ''; } else if (e.qta) e.note = e.qta.value.trim(); });
  $('secs').querySelectorAll('.qet').forEach(x => { const e = qEntOf(x); if (e !== qF) e.title = x.value; });
  $('secs').querySelectorAll('[data-ew]').forEach(x => { const c = qEntOf(x), k = x.dataset.ew, v = k === 'lh' || k === 'lm' ? Math.max(0, +x.value || 0) : x.value;
    if (x.disabled) return;
    if (c === qF) { c[k] = k === 'day' ? v || qToday() : v; return; }
    const was = qEntSrc(c)[k];   // (a sidequest gets its own date or time once you change one)
    if (v !== was && !(k === 'day' && !v)) { qEntOwn(c); c[k] = v; } });
  $('secs').querySelectorAll('[data-eg]').forEach(x => { qEntOf(x).gcal = x.value || undefined; });
  $('secs').querySelectorAll('[data-es]').forEach(x => { const st = qEntOf(x).set, k = x.dataset.es; st[k] = x.type === 'checkbox' ? x.checked : k === 'n' ? Math.max(1, +x.value || 1) : x.value; });
  $('secs').querySelectorAll('[data-qv]').forEach(x => { const v = x.value.trim(); qEntOf(x).f[x.dataset.qv] = x.type === 'number' ? (v === '' ? undefined : +v) : v || undefined; });
  $('secs').querySelectorAll('[data-qs]').forEach(x => { const F = qEntOf(x).f, [id, i, k] = x.dataset.qs.split(':'); const l = F[id] = F[id] && F[id].length ? F[id] : [{w: '', r: ''}]; (l[+i] = l[+i] || {w: '', r: ''})[k] = x.value; });
}
// the log as it stands (for the preview card)
function qFormItem() {
  qFormRead(); const q = qFq(), w = qWhen();
  return {...(q ? qStamp(q) : {types: qF.types.map(id => (qGet(id) || {}).name).filter(Boolean)}), start: w.start.toISOString(), end: w.end ? w.end.toISOString() : null, dateOnly: w.dateOnly || undefined, minutes: w.minutes, state: w.state, tags: qTagsOut(qEntFields(qF), qF.f)};
}
const qTagsOut = (fds, vals) => { const out = {}; fds.filter(f => f.kind === 'tags').forEach(f => { const v = vals[f.id]; if (v && v.length) out[f.name] = v; }); return Object.keys(out).length ? out : undefined; };
const qFieldsOut = (fds, vals) => { const f = {}; fds.forEach(fd => { let v = vals[fd.id]; if (fd.kind === 'sets' && v) v = v.filter(s => s.w !== '' || s.r !== '').map(s => ({w: s.w === '' ? '' : +s.w, r: s.r === '' ? '' : +s.r})); if (v != null && v !== '' && !(Array.isArray(v) && !v.length)) f[fd.id] = v; }); return Object.keys(f).length ? f : undefined; };

/* --- saving: makes the quest if it's new, then hands app.js the log's fields; afterwards its sidequests (new ones become
       quests inside the one above them) and their logs, each tied to the log above it --- */
async function qFormSave(asDraft) {
  qFormRead();
  const title = $('t').value.trim(); if (!title) { $('err').textContent = 'What quest is it?'; return false; }
  if (qEntAll().some(([e]) => !e.title.trim())) { $('err').textContent = 'Name every sidequest (or take it out with its x).'; return false; }
  let q = qFq();
  if (!q || key(q.title) !== key(title)) q = qByName(qQuests(), title);
  if (!q) {
    if (!qF.types.length && !qF.parent) { $('err').textContent = 'Put the new quest in a type (or inside a quest).'; return false; }
    q = {id: qId('qu'), kind: 'quest', is_public: false, created: new Date().toISOString(), title, ...qSetFields(qF.types, qF.set), parents: qF.parent ? [qF.parent] : undefined};
    if (!await qPut([q])) return false;
  } else {
    const ch = {...q}; let any = false;
    if (qF.parent && qF.parent !== q.id && !(q.parents || []).includes(qF.parent)) { ch.parents = [...(q.parents || []), qF.parent]; any = true; }   // "inside quest" on a quest you have
    if (q.id === qF.qid && qSetChanged(q, qF)) { Object.assign(ch, qSetFields(qF.types, qF.set)); any = true; }   // its types and settings, changed in the form
    if (any) { if (!await qPut([ch])) return false; q = qGet(q.id); const fix = qRetint(); if (fix.length) await qPut(fix); }
  }
  const w = qWhen(), fds = qFields(q), f = qFieldsOut(fds, qF.f);
  if (!draft.rating && qF.kids.some(e => e.rating)) { const r = qF.kids.map(e => e.rating).filter(Boolean); draft.rating = Math.round(r.reduce((a, b) => a + b, 0) / r.length * 2) / 2; }   // the quest's stars: its sidequests' average, unless you gave it some
  const fields = {...qStamp(q), day: qDay(w.start), start: w.start.toISOString(), end: w.end ? w.end.toISOString() : null, dateOnly: w.dateOnly || undefined,
    len: w.len || undefined, minutes: w.minutes || undefined, state: w.state, worked: qWorkedOf(qF, w) || undefined, gcal: qF.gcal || undefined, f, tags: qTagsOut(fds, qF.f), of: qF.of || undefined, gsrc: qF.gsrc || undefined, gtitle: qF.gtitle || undefined};
  if (w.state !== 'done') fields.num = undefined;
  // sidequests' new photos go up first (like the quest's own)
  try { for (const [e] of qEntAll()) for (const im of e.imgs) if (!im.ref) { im.ref = await upImg(im.blob); im.key = im.ref; } }
  catch (x) { $('err').textContent = 'Photo upload failed: ' + x.message; return false; }
  const qid = q.id, kids = JSON.parse(JSON.stringify(qF.kids, (k, v) => ['qd', 'qta', 'blob'].includes(k) ? undefined : v)), gone = [...qF.gone], mainF = Object.fromEntries(fds.map(fd => [fd.id, (f || {})[fd.id]]));
  return {title: q.title, fields, after: async o => {
    const saves = new Map(), put = x => saves.set(x.id, x), now = new Date().toISOString();
    // 1. each sidequest's quest: the one you picked or named, or a new one inside the quest above it
    const quests = (l, pq) => l.forEach(e => {
      let sq = qGet(e.qid) || qByName(qQuests(), e.title) || [...saves.values()].find(x => x.kind === 'quest' && key(x.title) === key(e.title.trim()));
      if (!sq) { sq = {id: qId('qu'), kind: 'quest', is_public: false, created: now, title: e.title.trim(), ...qSetFields(e.types, e.set), parents: [pq]}; put(sq); }
      else {
        if (sq.id !== pq && !(sq.parents || []).includes(pq)) { sq = {...(saves.get(sq.id) || sq)}; sq.parents = [...(sq.parents || []), pq]; put(sq); }
        if (sq.id === e.qid && qSetChanged(sq, e)) { sq = {...(saves.get(sq.id) || sq), ...qSetFields(e.types, e.set)}; put(sq); }
      }
      e.q = sq.id; quests(e.kids, sq.id);
    });
    quests(kids, qid);
    [...saves.values()].forEach(x => { const i = all.findIndex(y => y.id === x.id); if (i < 0) all.push(x); else all[i] = x; });   // (so their types and names read right below; load() follows)
    // 2. choices you typed that weren't on a field's list yet join it
    const types = new Map(), grow = (qq, vals) => { if (!vals) return; qTypesOf(qq).flatMap(qChain).forEach(t0 => { const t = types.get(t0.id) || t0; let ch = false;
      const fl = (t.fields || []).map(fd => { if (!['choice', 'multi'].includes(fd.kind) || vals[fd.id] == null) return fd; const add = [].concat(vals[fd.id]).filter(v => v && !(fd.options || []).includes(v)); if (!add.length) return fd; ch = true; return {...fd, options: [...(fd.options || []), ...add]}; });
      if (ch) types.set(t.id, {...t, fields: fl}); }); };
    grow(qGet(qid), mainF);
    // 3. a log for each, tied to the log above it
    let n = nextNum(all.filter(isLog)); const dropImgs = [];
    const logs = (l, plog, pv) => l.forEach(e => {   // (pv: the answers above it, for the fields it shares with its quest)
      const sq = qGet(e.q), old = e.id && qGet(e.id), fds = qFields(sq), mine = {...pv}; fds.forEach(fd => { if (!(fd.id in pv)) mine[fd.id] = e.f[fd.id]; });
      const vals = qFieldsOut(fds, mine);
      grow(sq, vals);
      const sw = e.own && qWhen(e), ws = sw || qWhen({...e, day: plog.day, s: '', e: '', lh: 0, lm: 0});   // its own date or time, or the same date as its quest
      const pub = e.pub ?? o.is_public, imgs = e.imgs.map(i => i.ref);
      if (old) (old.images || []).filter(r => !imgs.includes(r)).forEach(r => dropImgs.push(r));
      const when = sw ? {day: qDay(sw.start), start: sw.start.toISOString(), end: sw.end ? sw.end.toISOString() : null, dateOnly: sw.dateOnly || undefined, minutes: sw.minutes || undefined, len: sw.len || undefined}
        : {day: plog.day, start: plog.start, end: null, dateOnly: true, minutes: undefined, len: undefined};
      const note = (e.note || '').trim(), nt = note !== (e.note0 || '') || (e.html || '') !== (e.html0 || '') ? {desc: note || undefined, html: e.html || (note ? note.split('\n').map(x => `<p>${esc(x) || '<br>'}</p>`).join('') : undefined)} : {};
      const lg = {...(old || {id: qId('lg'), logged: now}), is_public: !!pub, ...qStamp(sq), parentLog: plog.id, parentTitle: plog.title, ...when, ...nt,
        state: ws.state, worked: (ws.state === 'done' && (e.mode === 'worked' || (e.mode === 'auto' && e.kids.length > 0))) || undefined,
        rating: e.rating || undefined, gcal: e.gcal || undefined, f: vals, tags: qTagsOut(fds, mine), images: imgs, imgH: e.imgs.map(i => i.h || null), num: ws.state === 'done' && pub ? (old && old.num) || n++ : old && old.num};
      put(lg); logs(e.kids, lg, mine);
    });
    logs(kids, o, mainF);
    types.forEach(put);
    if (saves.size) await qPut([...saves.values()]);
    if (dropImgs.length) await sb.storage.from('photos').remove(dropImgs);
    if (gone.length) await qDel(gone, `Took ${gone.length > 1 ? gone.length + ' sidequests' : 'a sidequest'} off this log`);
  }};
}

/* --- clicks and typing in the form --- */
function qEntAdd(p, o) { const e = qEntNew({types: qEntGuess(p), ...o}); p.kids.push(e); p.open = true; return e; }
// a new sidequest's type, guessed: what the quest's other sidequests are (Season 1's episodes are TV Episodes),
// else its type's only sub-type (TV Show's TV Season); else nothing, the same type as its quest
function qEntGuess(p) {
  const q = qEntQ(p), n = new Map();
  if (q) qSubs(q.id).forEach(x => (x.types || []).forEach(id => n.set(id, (n.get(id) || 0) + 1)));
  p.kids.forEach(x => (x.qid ? (qGet(x.qid) || {}).types || [] : x.types).forEach(id => n.set(id, (n.get(id) || 0) + 1)));
  const top = [...n.entries()].filter(([id]) => qGet(id)).sort((a, b) => b[1] - a[1])[0]; if (top) return [top[0]];
  const kids = qEntTypes(p).flatMap(id => qKids(id)); return kids.length === 1 ? [kids[0].id] : [];
}
const qEntFocus = (k, pos) => setTimeout(() => { const i = document.querySelector(`.qent[data-ent="${k}"] .qet`); if (!i) return; i.focus(); const n = pos ?? i.value.length; i.setSelectionRange(n, n); });
function qEntPick(e, q) { e.qid = q.id; e.title = q.title; qEntUse(e, q); e.sugOn = false; qFillLast(q, e.f); }
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-act^="qg"]'); if (!b || !qF || $('modal').hidden || b.closest('#qSheet')) return;   // (the type preview's look-alike buttons do nothing)
  const a = b.dataset.act, v = b.dataset.v, k = b.dataset.k; qFormRead();
  const e = qEntOf(b), F = e.f;
  // when and status (the quest's or a sidequest's)
  if (a === 'qgmode') { e.mode = e.mode === v ? 'auto' : v; if (e.mode === 'now') { qEntOwn(e); e.day = qToday(); e.e = ''; } }
  else if (a === 'qgnow') { const hm = qHM(new Date().toISOString()); qEntOwn(e); e.day = qToday(); if (v === 's') { e.s = hm; e.e = ''; e.mode = 'auto'; } else { e.e = hm; if (e.mode === 'now') e.mode = 'auto'; } }
  else if (a === 'qgeimx') e.imgs.splice(+v, 1);
  // inside quest
  else if (a === 'qgup') { qF.up = !qF.up; qFormDraw(); if (qF.up) { qUpSuggest(); $('qgUpIn').focus(); } return; }
  else if (a === 'qgupick') { qF.parent = v; qF.up = false; if (!qFq() && !qF.types.length) qF.types = qEntGuess({qid: v, kids: [], types: []}); }   // (a new quest takes the type its siblings have)
  else if (a === 'qgupx') qF.parent = '';
  // sidequests
  else if (a === 'qgeadd') { const p = v ? qEntGet(v) : qF; if (!p) return; const n = qEntAdd(p); qFormDraw(); return qEntFocus(n.k); }
  else if (a === 'qgeaddq') { const p = k ? qEntGet(k) : qF, q = qGet(v); if (!p || !q) return; const n = qEntAdd(p); qEntPick(n, q); }
  else if (a === 'qgepick') { const q = qGet(v); if (q && e !== qF) qEntPick(e, q); }
  else if (a === 'qgetog') { e.open = !e.open; }
  else if (a === 'qgex') { const p = qEntPar(e); qEntAll([e]).forEach(([x]) => { if (x.id) qF.gone.push(x.id); }); p.kids = p.kids.filter(x => x !== e); }
  else if (a === 'qgesame') { e.own = false; }
  else if (a === 'qgetp') { e.tp = !e.tp; if (e.tp) { qFormDraw(); return qTypePickFocus('qe' + e.k); } }
  else if (a === 'qgetx') e.types = e.types.filter(x => x !== v);
  else if (a === 'qgetdeep') e.types = e.types.map(x => x === v ? k : x);
  else if (a === 'qgetk') e.types = [v];
  // the main quest's types (a new quest)
  else if (a === 'qgtx') qF.types = qF.types.filter(x => x !== v);
  else if (a === 'qgtdeep') qF.types = qF.types.map(x => x === v ? k : x);
  else if (a === 'qgtk') qF.types = [v];
  else if (a === 'qgtp') { qF.tp = !qF.tp; if (qF.tp) { qFormDraw(); return qTypePickFocus('qg'); } }
  else if (a === 'qgmore') e.more = !e.more;
  // fields (the main quest's or a sidequest's)
  else if (a === 'qgmx') { F[k].splice(+v, 1); }
  else if (a === 'qgmadd') { const l = F[k] = F[k] || []; if (!l.includes(v)) l.push(v); }
  else if (a === 'qgset') { const l = F[v] = F[v] && F[v].length ? F[v] : [{w: '', r: ''}]; const last = l[l.length - 1]; l.push({...last}); }
  else if (a === 'qgsetx') { const l = F[k] || []; l.splice(+v, 1); }
  else if (a === 'qgpick') { qF.qid = v; const q = qGet(v); $('t').value = q.title; qEntUse(qF, q); if (!qF.pubSet) $('pub').checked = qPubDefault(q); qFillLast(q); }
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
  qFormRead(); const ex = qByName(qQuests(), $('t').value); if (ex && ex.id !== qF.qid) qEntUse(qF, ex); else if (!ex && qF.qid) qF.set = qSetOf(null); qF.qid = ex ? ex.id : null; qF.sug = -1;
  if (ex) { if (!qF.pubSet) $('pub').checked = qPubDefault(ex); qFillLast(ex); }
  qFormDraw(); qSuggest();
});
$('t').addEventListener('keydown', ev => {
  if (!qF || draft.kind !== 'e') return;
  const opts = [...document.querySelectorAll('#qSug button')]; if (!opts.length) return;
  if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); qF.sug = (qF.sug + (ev.key === 'ArrowDown' ? 1 : opts.length - 1 + (qF.sug < 0 ? 1 : 0))) % opts.length; qSuggest(); }
  else if (ev.key === 'Enter' && qF.sug >= 0) { ev.preventDefault(); opts[qF.sug].click(); }
});
$('pub').addEventListener('change', () => { if (!qF) return; qF.pubSet = true; qFormRead(); qFormDraw(); });   // (sidequests you haven't set follow it)
// typing a sidequest's name: it finds the quest if you have it (and offers the ones that match); "inside quest": the list follows
$('secs').addEventListener('input', ev => {
  if (!qF || draft.kind !== 'e') return;
  if (ev.target.id === 'qgUpIn') return qUpSuggest();
  if (!ev.target.classList.contains('qet')) return;
  const e = qEntOf(ev.target); if (e === qF) return;
  const pos = ev.target.selectionStart; qFormRead();
  const ex = qByName(qQuests(), e.title); const was = e.qid; e.qid = ex ? ex.id : null; e.sugOn = true;
  if (ex && ex.id !== was) { qEntUse(e, ex); qFillLast(ex, e.f); } else if (!ex && was) e.set = qSetOf(null);
  qFormDraw(); qEntFocus(e.k, pos);
});
$('secs').addEventListener('change', ev => {
  if (!qF || draft.kind !== 'e') return;
  const id = ev.target.id;
  if (ev.target.dataset.epub !== undefined) { qEntOf(ev.target).pub = ev.target.checked; return; }
  if (ev.target.dataset.efi !== undefined) { const e = qEntOf(ev.target), files = [...ev.target.files]; qFormRead();
    (async () => { for (const f of files) { if (e.imgs.length >= 6) { $('err').textContent = 'Up to 6 photos each.'; break; }
      try { const b = await shrink(f); e.imgs.push({key: 'new-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), blob: b, url: URL.createObjectURL(b)}); }
      catch (x) { $('err').textContent = 'Could not read ' + f.name + '.'; } } qFormDraw(); })(); return; }
  if (ev.target.dataset.ew || ev.target.dataset.es === 'rep') { qFormRead(); qFormDraw(); }
});
$('secs').addEventListener('keydown', ev => {
  if (ev.key !== 'Enter' || !qF) return;
  if (ev.target.id === 'qgUpIn') { ev.preventDefault(); const b = document.querySelector('#qgUpSug button'); if (b) b.click(); }
  else if (ev.target.classList.contains('qet')) { ev.preventDefault(); const b = ev.target.closest('.qent').querySelector('.qesug button'); if (b) b.click(); else ev.target.blur(); }
  else if (ev.target.dataset.qm) { ev.preventDefault(); const id = ev.target.dataset.qm, v = ev.target.value.trim(), F = qEntOf(ev.target).f, k = qEntOf(ev.target).k;
    if (v) { qFormRead(); const l = F[id] = F[id] || []; if (!l.includes(v)) l.push(v); qFormDraw(); const i = document.querySelector(`${k ? `.qent[data-ent="${k}"] ` : '#qFields '}[data-qm="${id}"]`) || document.querySelector(`[data-qm="${id}"]`); if (i) i.focus(); } }
});
// sidequest stars: tap or slide, half stars
$('secs').addEventListener('pointerdown', ev => {
  const box = ev.target.closest('[data-qstar]'); if (!box || !qF) return;
  ev.preventDefault();
  const set = e2 => { const r = box.firstElementChild.getBoundingClientRect(), v = Math.min(5, Math.max(.5, Math.ceil((e2.clientX - r.left) / r.width * 10) / 2)), c = qEntGet(box.dataset.qstar);
    if (!c) return; c.rating = v; box.innerHTML = stars(v); };
  set(ev); const mv = e2 => set(e2), up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); qFormRead(); qFormDraw(); };
  addEventListener('pointermove', mv); addEventListener('pointerup', up);
});

// the type picker in the form (a new quest's types)
QTP.qg = (v, isNew) => { if (!qF) return; qFormRead();
  if (isNew) return qTypeOpen(null, t => { qF.types.push(t.id); qF.tp = false; qFormDraw(); }, {name: v});
  if (!qF.types.includes(v)) qF.types.push(v); qF.tp = false; qFormDraw(); };
QTP.qgChosen = () => qF ? qF.types : [];
