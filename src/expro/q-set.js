/* ===== EXPRO, part 2: A TYPE'S SETTINGS. Opened from its gear in the library, the setup screen and the quest form.
   Sheets stack (a video game's settings open the same way): closing one comes back to what's under it. --- */

const QF_KINDS = [['text', 'Text'], ['number', 'Number'], ['choice', 'Dropdown'], ['multi', 'Pick several'], ['tags', 'Tags'], ['sets', 'Sets (weight x reps)'], ['date', 'Date']];
let qStack = [];   // open sheets, the top one showing: {t: 'type' | 'game', ...what's being edited, back (what to do with the result)}
const qTop = () => qStack[qStack.length - 1];

function qSheetEl() { let el = $('qSheet'); if (!el) { el = document.createElement('div'); el.id = 'qSheet'; document.body.appendChild(el); } return el; }
function qSheetDraw() {
  const s = qTop(), el = qSheetEl();
  el.innerHTML = !s ? '' : s.t === 'type' ? `<div class="qov"><div class="qcard qwide"><div class="qsplit"><div>${qTypeHtml(s)}</div><aside class="qprevw" id="qtPrev">${qTypePreview(s)}</aside></div></div></div>`
    : `<div class="qov"><div class="qcard">${qGameHtml(s)}</div></div>`;
}
/* --- the live preview beside a type's settings: the levels of the quest form as they'll look, updated as you type.
       You can try the fields out; nothing in the preview is saved. --- */
function qTypePreview(s) {
  const c = qTypeColorNow(s), par = qGet(s.parent), name = s.name.trim() || 'New type';
  const own = s.fields.map((f, i) => ({...f, id: f.id || 'new' + i, name: f.name.trim() || 'Untitled field', options: f.options || []}));
  const keep = qF; qF = {f: {}};   // the field drawings read the form's values: give them an empty set
  const field = fd => { try { return qFieldHtml(fd); } catch (e) { return ''; } };
  const lev = (n, nm, col, fs) => `<div class="qlev" style="--c:${col}"><small>TYPE ${n}</small><div class="qlevb"><span class="chip" style="background:${col};color:${ink(col)}">${esc(nm)}</span></div>${fs.length ? `<div class="qlevf">${fs.map(field).join('')}</div>` : ''}</div>`;
  const up = par ? qChain(par) : [], kids = s.id ? qKids(s.id) : [];
  const html = `<h4 class="qh">PREVIEW: THE QUEST FORM</h4><div class="qpv">${up.map((x, i) => lev(i + 1, x.name, qColor(x), x.fields || [])).join('')}${lev(up.length + 1, name, c, own)}
    ${kids.length ? `<div class="qlev next"><small>TYPE ${up.length + 2}</small><div class="qlevb">${kids.map(x => `<span class="chip" style="${qChipStyle(x)}">${esc(x.name)}</span>`).join('')}</div></div>` : ''}</div>`;
  qF = keep;
  const twin = !s.id && s.name.trim() && qNamed(s.name, s.parent);   // a name you already use somewhere else
  return (twin ? `<p class="qtwin">You already have ${esc(twin.name)} in ${esc(qWheres(qSame(twin)))}. This will be the same type, in one more place.</p>` : '') + html;
}
function qTypePrevDraw() { const s = qTop(), el = $('qtPrev'); if (!s || s.t !== 'type' || !el) return; qTypeRead(s); el.innerHTML = qTypePreview(s); const c = document.querySelector('#qSheet .qprev'), col = qTypeColorNow(s);
  if (c) { c.textContent = s.name.trim() || 'Type'; c.style.background = col; c.style.color = ink(col); }
  if ($('qtColor') && !s.color) $('qtColor').value = col; }   // (the automatic color comes from the name, so it follows as you type)
function qSheetClose(result) {
  const s = qStack.pop(); qSheetDraw();
  if (s && s.back && result) s.back(result);
}
const qOptLine = l => (l || []).join(', ');
const qOptRead = v => [...new Set(v.split(',').map(x => x.trim()).filter(Boolean))];

/* --- a type --- */
function qTypeOpen(id, back, preset = {}) {
  const t = qGet(id);
  qStack.push({t: 'type', id: t ? t.id : null, name: t ? t.name : preset.name || '', parent: t ? t.parent || '' : preset.parent || '', color: t ? t.color || null : null,
    fields: t ? (t.fields || []).map(f => ({...f, options: [...(f.options || [])]})) : [], pub: t ? (t.pub == null ? '' : t.pub ? 'y' : 'n') : '', gcal: t ? t.gcal || '' : '', drain: t ? !!t.drain : false, rep: t && t.repeat ? t.repeat.per : '', n: t && t.repeat ? t.repeat.n : 1, games: t ? [...(t.games || [])] : [], back});
  qSheetDraw(); setTimeout(() => { const i = $('qtName'); if (i && !i.value) i.focus(); });
}
function qTypeColorNow(s) {   // the color it will have: your pick, or what it gets automatically
  if (s.color) return s.color;
  const p = qGet(s.parent); return p ? qDarker(qColor(p)) : auto('types' + (s.name.trim() || 'New type'));
}
function qTypeHtml(s) {
  const t = qGet(s.id), bad = t ? qUnder(t.id) : new Set(), c = qTypeColorNow(s);
  const opts = (p, d) => qKids(p).filter(x => !bad.has(x.id)).map(x => `<option value="${x.id}"${s.parent === x.id ? ' selected' : ''}>${'  '.repeat(d)}${esc(x.name)}</option>${opts(x.id, d + 1)}`).join('');
  const lvl = qGet(s.parent) ? qChain(qGet(s.parent)).length + 1 : 1, inherited = qGet(s.parent) ? qChain(qGet(s.parent)).flatMap(x => (x.fields || []).map(f => `${esc(f.name)} <small>(${esc(x.name)})</small>`)) : [];
  const others = qTypes().filter(x => x.id !== s.id);
  return `<h2>${t ? 'Type settings' : 'New type'} <small class="mute">level ${lvl}</small></h2>
    <label>Name</label><input id="qtName" maxlength="40" value="${esc(s.name)}" autocomplete="off">
    <label>Inside</label><select id="qtParent"><option value="">Nothing (a Type 1)</option>${opts(null, 0)}</select>
    ${t ? qPlacesHtml(t) : ''}
    <label>Color</label>
    <div class="qcolor"><span class="chip qprev" style="background:${c};color:${ink(c)}">${esc(s.name || 'Type')}</span>
      <input type="color" id="qtColor" value="${c}"><button class="link" data-act="qtauto"${s.color ? '' : ' disabled'}>Automatic</button></div>
    ${others.length ? `<p class="mute qsmall">Your other types' colors: tap one to start from it.</p><div class="qpal">${others.sort((a, b) => qPath(a).localeCompare(qPath(b))).map(x => `<button class="chip" style="${qChipStyle(x)}" data-act="qtfrom" data-v="${qColor(x)}" title="${esc(qPath(x))}">${esc(x.name)}</button>`).join('')}</div>` : ''}
    <label>Fields</label>
    ${inherited.length ? `<p class="mute qsmall">Also asks for: ${inherited.join(', ')}</p>` : ''}
    <div class="qfields">${s.fields.map((f, i) => `<div class="qfrow">
        <input data-qf="${i}" data-k="name" placeholder="Field name" maxlength="40" value="${esc(f.name)}">
        <select data-qf="${i}" data-k="kind">${QF_KINDS.map(([v, l]) => `<option value="${v}"${f.kind === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
        <span class="qfb"><button class="ib" data-act="qfup" data-v="${i}" aria-label="Move up"${i ? '' : ' disabled'}>&uarr;</button><button class="ib" data-act="qfx" data-v="${i}" aria-label="Remove">x</button></span>
        ${['choice', 'multi'].includes(f.kind) ? `<input class="qfwide" data-qf="${i}" data-k="options" placeholder="Choices, separated by commas (more get added as you type them)" value="${esc(qOptLine(f.options))}">` : ''}
        ${f.kind === 'number' ? `<input class="qfwide" data-qf="${i}" data-k="unit" placeholder="Unit (miles, lb, pages...)" value="${esc(f.unit || '')}">` : ''}
      </div>`).join('') || '<p class="mute qsmall">None yet.</p>'}</div>
    <button class="link" data-act="qfadd">+ Add a field</button>
    <label>On EXP</label>${(p => `<select id="qtPub">${p ? `<option value="">Like ${esc(p.name)} (${qTypePub(p) ? 'public' : 'private'})</option>` : ''}<option value="y"${s.pub === 'y' ? ' selected' : ''}>Public unless I say otherwise</option><option value="n"${s.pub === 'n' || (!p && s.pub === '') ? ' selected' : ''}>Private unless I say otherwise</option></select>`)(qGet(s.parent))}
    <label class="chk"><input type="checkbox" id="qtDrain"${s.drain ? ' checked' : ''}> Draining: takes EXP away</label>
    <label>Repeats</label><div class="qrowin"><select id="qtRep"><option value="">No</option><option value="d"${s.rep === 'd' ? ' selected' : ''}>Every day</option><option value="w"${s.rep === 'w' ? ' selected' : ''}>Times a week</option></select>
      ${s.rep ? `<input id="qtN" type="number" min="1" max="20" value="${s.n || 1}" class="qnum"><span class="mute qsmall">${s.rep === 'd' ? 'a day' : 'a week'}</span>` : ''}</div>
    ${qGames().length ? `<label>Counts toward (video game)</label><div class="qchips">${s.games.map(id => { const g = qGet(id); return g ? `<span class="chip qq" style="border-color:${qGameColor(g)}">${esc(g.title)}<button class="x" data-act="qtgx" data-v="${id}" aria-label="Remove">x</button></span>` : ''; }).join('')}</div>
    <div class="qrowin"><select id="qtGame"><option value="">${s.games.length ? 'Add another...' : 'None. Add one...'}</option>${qGames().filter(g => !s.games.includes(g.id) && !g.done).map(g => `<option value="${g.id}">${esc(g.title)}</option>`).join('')}</select></div>` : ''}
    ${typeof qGOn === 'function' && qGOn() ? (p => `<label>Google Calendar</label><select id="qtGcal"><option value="">${p ? `Like ${esc(p.name)}` : `Your usual calendar (${esc(qGName(qGTarget()))})`}</option>${((qCfg().gcal || {}).cals || []).filter(c => c.write).map(c => `<option value="${esc(c.id)}"${s.gcal === c.id ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}<option value="none"${s.gcal === 'none' ? ' selected' : ''}>Don't send to Google</option></select>`)(qGet(s.parent)) : ''}
    <div class="xlbtns"><button class="go" data-act="qtsave">SAVE</button><button class="go2" data-act="qsx">CANCEL</button></div>
    ${t ? `<div class="xlbtns qlinks"><button class="link" data-act="qtarch">${t.archived ? 'Bring it back' : 'Archive it'}</button><button class="link qdel" data-act="qtdel">${s.del ? (n => n ? `Tap again: ${qShared(t) ? 'the' : 'its'} ${n} quest${n === 1 ? '' : 's'}${qShared(t) ? ' here' : ''} move${n === 1 ? 's' : ''} up to ${esc((qGet(t.parent) || {}).name)}` : qShared(t) ? 'Tap again to take it out' : 'Tap again to delete it')(qLogsOf(t.id).length) : qShared(t) ? `Take it out of ${esc(qWhere(t))}` : 'Delete this type'}</button></div>` : ''}`;
}
// a type in more than one place: where else it is, and one more place to put it
function qPlacesHtml(t) {
  const others = qSame(t).filter(x => x.id !== t.id), can = qTypes().filter(x => !x.archived && qCanPlace(t, x.id) && !qKids(x.id).some(k => key(k.name) === key(t.name))).sort((a, b) => qPath(a).localeCompare(qPath(b)));
  return `<label>Also in</label>${others.length ? `<div class="qchips">${others.map(x => `<button class="chip" style="${qChipStyle(x)}" data-act="qtgoto" data-v="${x.id}">${esc(qWhere(x))}</button>`).join('')}<button class="link" data-act="qtsplit">Make this one separate</button></div>` : ''}
    ${can.length ? `<div class="qrowin"><select id="qtPlace"><option value="">${others.length ? 'Add another place...' : 'Nowhere else. Add a place...'}</option>${can.map(x => `<option value="${x.id}">${esc(qPath(x))}</option>`).join('')}</select></div>` : ''}`;
}
// put a type in one more place (what it asks for and its settings stay shared)
async function qPlaceAdd(t, parent) {
  const n = qPlaceRec(t, parent);
  if (!await qPut([...(t.same ? [] : [{...t, same: t.id}]), n], `${t.name} is now in ${qWheres(qSame(t))} and ${qWhere(n)}`)) return null;
  const fix = qRestamp(); if (fix.length) await qPut(fix);
  return qGet(n.id);
}
function qTypeRead(s) {   // what's typed in the sheet right now
  if (!$('qtName')) return;
  s.name = $('qtName').value; s.parent = $('qtParent').value; s.pub = $('qtPub').value; if ($('qtGcal')) s.gcal = $('qtGcal').value; s.drain = $('qtDrain').checked; s.rep = $('qtRep').value; if ($('qtN')) s.n = Math.max(1, +$('qtN').value || 1);
  document.querySelectorAll('[data-qf]').forEach(x => { const f = s.fields[+x.dataset.qf], k = x.dataset.k; if (!f) return; f[k] = k === 'options' ? qOptRead(x.value) : x.value; });
}
async function qTypeSave(s) {
  qTypeRead(s);
  const name = s.name.trim(); if (!name) return flash('Give the type a name');
  const clash = qTypes().find(t => t.id !== s.id && key(t.name) === key(name) && (t.parent || '') === (s.parent || ''));
  if (clash) return flash(`There's already a ${name} there`);
  const old = qGet(s.id), fields = s.fields.filter(f => f.name.trim()).map(f => ({id: f.id || qId('f'), name: f.name.trim(), kind: f.kind || 'text', options: ['choice', 'multi'].includes(f.kind) ? f.options || [] : undefined, unit: f.kind === 'number' ? (f.unit || '').trim() || undefined : undefined}));
  const twin = !old && qNamed(name, s.parent);
  if (twin) {   // the same name as one you have somewhere else: the same type, in one more place (fields you added here join it)
    const put = await qPlaceAdd(twin, s.parent); if (!put) return;
    const add = fields.filter(f => !(put.fields || []).some(x => key(x.name) === key(f.name)));
    if ((add.length || s.color) && !await qPut(qSpread({...put, fields: [...(put.fields || []), ...add], color: s.color || put.color}))) return;
    return qSheetClose(qGet(put.id));
  }
  const t = {...(old || {id: qId('ty'), kind: 'type', is_public: false, created: new Date().toISOString()}), name, parent: s.parent || undefined, color: s.color || undefined, fields, pub: s.pub === '' ? undefined : s.pub === 'y', gcal: s.gcal || undefined, drain: s.drain || undefined,
    repeat: s.rep ? {per: s.rep, n: s.n || 1} : undefined, games: s.games.length ? s.games : undefined};
  if (!await qPut(qSpread(t), old ? `Saved ${name}` : `Made the type ${name}`)) return;
  const fix = qRestamp(); if (fix.length) await qPut(fix);   // quests carry their types' names and colors (for visitors): bring them up to date
  qSheetClose(t);
}
// deleting a type: its quests (and the things inside quests) go up a level, so nothing loses its home. What it was goes into the notes.
async function qTypeDelete(t) {
  const up = t.parent, uses = l => l.type === t.id || (l.parts || []).some(p => p.type === t.id), used = all.filter(l => !l.kind && uses(l));
  if (used.length && !up) return flash(`${t.name} has quests: move them to another type first`);
  const said = x => (t.fields || []).filter(f => x.f && x.f[f.id] != null).map(f => `${f.name}: ${qValText(f, x.f[f.id])}`).join(', '), full = x => [t.name, said(x)].filter(Boolean).join(', ');
  if (used.length && !await qPut(used.map(l => {
    const mine = l.type === t.id, type = mine ? up : l.type, above = new Set(qChain(qGet(type)).map(x => x.id)), out = mine ? [full(l)] : [];
    const parts = (l.parts || []).map(p => { if (p.type !== t.id) return p; const note = [full(p), p.note].filter(Boolean).join('. ');
      if (above.has(up)) { out.push([note, p.min ? dur(p.min) : ''].filter(Boolean).join(', ')); return null; }   // nothing between it and the quest itself: just a note there
      return {...p, type: up, note}; }).filter(Boolean);
    const s = out.join('\n'), n = {...l, type, parts};
    if (s) { n.desc = [l.desc, s].filter(Boolean).join('\n'); n.html = (l.html || (l.desc ? `<p>${esc(l.desc)}</p>` : '')) + out.map(x => `<p>${esc(x)}</p>`).join(''); }
    return {...n, ...qStamp(n)}; }))) return;
  await qDel([t.id], qShared(t) ? `Took ${t.name} out of ${qWhere(t)}` : `Deleted the type ${t.name}`);
  const fix = qRestamp(); if (fix.length) await qPut(fix);
  qSheetClose();
}

/* --- clicks and choices --- */
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-act^="q"]'); if (!b || !b.closest('#qSheet')) return;
  const a = b.dataset.act, v = b.dataset.v, s = qTop(); if (!s) return;
  if (s.t === 'type') qTypeRead(s); else qGameRead(s);
  if (a === 'qsx') return qSheetClose();
  if (s.t === 'game') { qGameClick(a, v, s); return; }
  if (a === 'qtauto') { s.color = null; }
  else if (a === 'qtfrom') { s.color = v; }
  else if (a === 'qfadd') { s.fields.push({id: qId('f'), name: '', kind: 'text'}); }
  else if (a === 'qfx') { s.fields.splice(+v, 1); }
  else if (a === 'qfup') { const i = +v; [s.fields[i - 1], s.fields[i]] = [s.fields[i], s.fields[i - 1]]; }
  else if (a === 'qtsave') return qTypeSave(s);
  else if (a === 'qtgoto') { const back = s.back; qStack.pop(); return qTypeOpen(v, back); }
  else if (a === 'qtsplit') { const t = qGet(s.id); qPut([{...t, same: undefined}], `${t.name} in ${qWhere(t)} is its own type now`).then(async ok => { if (!ok) return; const fix = qRestamp(); if (fix.length) await qPut(fix); qSheetDraw(); }); return; }
  else if (a === 'qtgx') s.games = s.games.filter(x => x !== v);
  else if (a === 'qtarch') { const t = qGet(s.id); qPut(qSpread({...t, archived: t.archived ? undefined : true}), t.archived ? `${t.name} is back` : `Archived ${t.name}`).then(() => qSheetClose()); return; }
  else if (a === 'qtdel') {
    const t = qGet(s.id); if (qKids(t.id).length) return flash('Move or delete the types inside it first');
    if (s.del) { qTypeDelete(t); return; }
    s.del = true;
  }
  qSheetDraw();
});
document.addEventListener('change', ev => {
  const s = qTop(); if (!s || !ev.target.closest('#qSheet')) return;
  if (ev.target.id === 'qtColor') { qTypeRead(s); s.color = ev.target.value; qSheetDraw(); }
  else if (ev.target.dataset.k === 'kind') { qTypeRead(s); qSheetDraw(); }
  else if (ev.target.id === 'qtParent') { qTypeRead(s); qSheetDraw(); }
  else if (ev.target.id === 'qtRep') { qTypeRead(s); qSheetDraw(); }
  else if (ev.target.id === 'qtPlace' && ev.target.value) { const p = ev.target.value; qTypeRead(s); qPlaceAdd(qGet(s.id), p).then(() => qSheetDraw()); }
  else if (ev.target.id === 'qtGame' && ev.target.value) { qTypeRead(s); s.games.push(ev.target.value); qSheetDraw(); }
});
// the color picker: the sample chip follows while you drag
document.addEventListener('input', ev => {
  if (ev.target.closest && ev.target.closest('#qSheet') && !ev.target.closest('#qtPrev') && ev.target.id !== 'qtColor') return qTypePrevDraw();   // typing a name, a field or its choices: the preview follows
  if (ev.target.id !== 'qtColor') return;
  const c = ev.target.value, p = document.querySelector('#qSheet .qprev'); if (p) { p.style.background = c; p.style.color = ink(c); }
  const s = qTop(); if (s) { s.color = c; qTypePrevDraw(); }
});
document.addEventListener('keydown', ev => {
  if (ev.key === 'Escape' && qTop()) qSheetClose();
});
