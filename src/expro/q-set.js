/* ===== EXPRO, part 2: SETTINGS for a type or a quest. Opened from the gear in the library, the setup screen and the Log form.
   They stack: making a new type from inside a quest's settings comes back to that quest with the type added. --- */

const QF_KINDS = [['text', 'Text'], ['number', 'Number'], ['choice', 'Dropdown'], ['multi', 'Pick several'], ['tags', 'Tags'], ['sets', 'Sets (weight x reps)'], ['date', 'Date']];
let qStack = [];   // open sheets, the top one showing: {t: 'type' | 'quest' | 'game', ...what's being edited, back (what to do with the result)}
const qTop = () => qStack[qStack.length - 1];

function qSheetEl() { let el = $('qSheet'); if (!el) { el = document.createElement('div'); el.id = 'qSheet'; document.body.appendChild(el); } return el; }
function qSheetDraw() {
  const s = qTop(), el = qSheetEl();
  el.innerHTML = !s ? '' : s.t === 'type' ? `<div class="qov"><div class="qcard qwide"><div class="qsplit"><div>${qTypeHtml(s)}</div><aside class="qprevw" id="qtPrev">${qTypePreview(s)}</aside></div></div></div>`
    : s.t === 'game' ? `<div class="qov"><div class="qcard">${qGameHtml(s)}</div></div>`
    : `<div class="qov"><div class="qcard">${qQuestHtml(s)}</div></div>`;
}
/* --- the live preview beside a type's settings: the Log form as it will look for a quest in this type, updated as you type.
       You can try the fields out; nothing in the preview is saved. --- */
function qTypePreview(s) {
  const c = qTypeColorNow(s), par = qGet(s.parent);
  const inherited = par ? qChain(par).flatMap(x => (x.fields || []).map(f => ({...f, from: x.name}))) : [];
  const own = s.fields.map((f, i) => ({...f, id: f.id || 'new' + i, name: f.name.trim() || 'Untitled field', options: f.options || []}));
  const keep = qF; qF = {f: {}};   // the field drawings read the form's values: give them an empty set
  const field = fd => { let h; try { h = qFieldHtml(fd); } catch (e) { h = ''; } return fd.from ? h.replace('</label>', ` <small class="qfrom">from ${esc(fd.from)}</small></label>`) : h; };
  const body = [...inherited, ...own], plain = body.filter(f => f.kind !== 'tags'), tags = body.filter(f => f.kind === 'tags');
  const html = `<h4 class="qh">PREVIEW: THE LOG FORM</h4><div class="qpv">
    <label>Quest</label><input placeholder="A ${esc(s.name.trim() || 'new')} quest" disabled>
    <div class="qqline"><span class="chip" style="background:${c};color:${ink(c)}">${esc(s.name.trim() || 'Type')}</span>${par ? `<span class="mute qsmall">${esc(qPath(par))} / ${esc(s.name.trim() || '...')}</span>` : ''}</div>
    <div class="qwhen"><label>Date<input disabled placeholder="today"></label><label>Start<input disabled></label><label>End<input disabled></label><label>Length<input disabled></label></div>
    ${plain.map(field).join('')}${tags.map(field).join('')}
    <label>Rating</label><div class="qpvstars">${stars(0)}</div>
    <p class="mute qsmall">Then a description, photos, and Public (${(par ? s.pub === '' ? qTypePub(par) : s.pub === 'y' : s.pub === 'y') ? 'on' : 'off'} to start with)${s.drain ? '. Draining: its minutes take EXP away' : ''}.</p></div>`;
  qF = keep; return html;
}
function qTypePrevDraw() { const s = qTop(), el = $('qtPrev'); if (!s || s.t !== 'type' || !el) return; qTypeRead(s); el.innerHTML = qTypePreview(s); const c = document.querySelector('#qSheet .qprev'); if (c) c.textContent = s.name.trim() || 'Type'; }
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
    fields: t ? (t.fields || []).map(f => ({...f, options: [...(f.options || [])]})) : [], pub: t ? (t.pub == null ? '' : t.pub ? 'y' : 'n') : '', gcal: t ? t.gcal || '' : '', drain: t ? !!t.drain : false, back});
  qSheetDraw(); setTimeout(() => { const i = $('qtName'); if (i && !i.value) i.focus(); });
}
function qTypeColorNow(s) {   // the color it will have: your pick, or what it gets automatically
  if (s.color) return s.color;
  const p = qGet(s.parent); return p ? qDarker(qColor(p)) : auto('types' + (s.name || '?'));
}
function qTypeHtml(s) {
  const t = qGet(s.id), bad = t ? qUnder(t.id) : new Set(), c = qTypeColorNow(s);
  const opts = (p, d) => qKids(p).filter(x => !bad.has(x.id)).map(x => `<option value="${x.id}"${s.parent === x.id ? ' selected' : ''}>${'  '.repeat(d)}${esc(x.name)}</option>${opts(x.id, d + 1)}`).join('');
  const inherited = qGet(s.parent) ? qChain(qGet(s.parent)).flatMap(x => (x.fields || []).map(f => `${esc(f.name)} <small>(${esc(x.name)})</small>`)) : [];
  const others = qTypes().filter(x => x.id !== s.id);
  return `<h2>${t ? 'Type settings' : 'New type'}</h2>
    <label>Name</label><input id="qtName" maxlength="40" value="${esc(s.name)}" autocomplete="off">
    <label>Inside</label><select id="qtParent"><option value="">Nothing (a top type)</option>${opts(null, 0)}</select>
    <label>Color</label>
    <div class="qcolor"><span class="chip qprev" style="background:${c};color:${ink(c)}">${esc(s.name || 'Type')}</span>
      <input type="color" id="qtColor" value="${c}"><button class="link" data-act="qtauto"${s.color ? '' : ' disabled'}>Automatic</button></div>
    ${others.length ? `<p class="mute qsmall">Your other types' colors: tap one to start from it.</p><div class="qpal">${others.sort((a, b) => qPath(a).localeCompare(qPath(b))).map(x => `<button class="chip" style="${qChipStyle(x)}" data-act="qtfrom" data-v="${qColor(x)}" title="${esc(qPath(x))}">${esc(x.name)}</button>`).join('')}</div>` : ''}
    <label>Fields its logs ask for</label>
    ${inherited.length ? `<p class="mute qsmall">Also asks for: ${inherited.join(', ')}</p>` : ''}
    <div class="qfields">${s.fields.map((f, i) => `<div class="qfrow">
        <input data-qf="${i}" data-k="name" placeholder="Field name" maxlength="40" value="${esc(f.name)}">
        <select data-qf="${i}" data-k="kind">${QF_KINDS.map(([v, l]) => `<option value="${v}"${f.kind === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
        <span class="qfb"><button class="ib" data-act="qfup" data-v="${i}" aria-label="Move up"${i ? '' : ' disabled'}>&uarr;</button><button class="ib" data-act="qfx" data-v="${i}" aria-label="Remove">x</button></span>
        ${['choice', 'multi'].includes(f.kind) ? `<input class="qfwide" data-qf="${i}" data-k="options" placeholder="Choices, separated by commas (more get added as you type them)" value="${esc(qOptLine(f.options))}">` : ''}
        ${f.kind === 'number' ? `<input class="qfwide" data-qf="${i}" data-k="unit" placeholder="Unit (miles, lb, pages...)" value="${esc(f.unit || '')}">` : ''}
      </div>`).join('') || '<p class="mute qsmall">None yet.</p>'}</div>
    <button class="link" data-act="qfadd">+ Add a field</button>
    <label>Its logs on EXP</label>${(p => `<select id="qtPub">${p ? `<option value="">Like ${esc(p.name)} (${qTypePub(p) ? 'public' : 'private'})</option>` : ''}<option value="y"${s.pub === 'y' ? ' selected' : ''}>Public unless I say otherwise</option><option value="n"${s.pub === 'n' || (!p && s.pub === '') ? ' selected' : ''}>Private unless I say otherwise</option></select>`)(qGet(s.parent))}
    <label class="chk"><input type="checkbox" id="qtDrain"${s.drain ? ' checked' : ''}> Draining: its logs take EXP away</label>
    ${typeof qGOn === 'function' && qGOn() ? (p => `<label>Google Calendar</label><select id="qtGcal"><option value="">${p ? `Like ${esc(p.name)}` : `Your logs' calendar (${esc(qGName(qGTarget()))})`}</option>${((qCfg().gcal || {}).cals || []).filter(c => c.write).map(c => `<option value="${esc(c.id)}"${s.gcal === c.id ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}<option value="none"${s.gcal === 'none' ? ' selected' : ''}>Don't send its logs to Google</option></select>`)(qGet(s.parent)) : ''}
    <div class="xlbtns"><button class="go" data-act="qtsave">SAVE</button><button class="go2" data-act="qsx">CANCEL</button></div>
    ${t ? `<button class="link qdel" data-act="qtdel">${s.del ? 'Tap again to delete this type' : 'Delete this type'}</button>` : ''}`;
}
function qTypeRead(s) {   // what's typed in the sheet right now
  if (!$('qtName')) return;
  s.name = $('qtName').value; s.parent = $('qtParent').value; s.pub = $('qtPub').value; if ($('qtGcal')) s.gcal = $('qtGcal').value; s.drain = $('qtDrain').checked;
  document.querySelectorAll('[data-qf]').forEach(x => { const f = s.fields[+x.dataset.qf], k = x.dataset.k; if (!f) return; f[k] = k === 'options' ? qOptRead(x.value) : x.value; });
}
async function qTypeSave(s) {
  qTypeRead(s);
  const name = s.name.trim(); if (!name) return flash('Give the type a name');
  const clash = qTypes().find(t => t.id !== s.id && key(t.name) === key(name) && (t.parent || '') === (s.parent || ''));
  if (clash) return flash(`There's already a ${name} there`);
  const old = qGet(s.id), fields = s.fields.filter(f => f.name.trim()).map(f => ({id: f.id || qId('f'), name: f.name.trim(), kind: f.kind || 'text', options: ['choice', 'multi'].includes(f.kind) ? f.options || [] : undefined, unit: f.kind === 'number' ? (f.unit || '').trim() || undefined : undefined}));
  const t = {...(old || {id: qId('ty'), kind: 'type', is_public: false, created: new Date().toISOString()}), name, parent: s.parent || undefined, color: s.color || undefined, fields, pub: s.pub === '' ? undefined : s.pub === 'y', gcal: s.gcal || undefined, drain: s.drain || undefined};
  const saves = [t];
  if (old && old.name !== name) qLogs().filter(l => (l.types || []).includes(old.name)).forEach(l => saves.push({...l, types: l.types.map(n => n === old.name ? name : n)}));   // logs show the new name
  if (!await qPut(saves, old ? `Saved ${name}` : `Made the type ${name}`)) return;
  const fix = qRetint(); if (fix.length) await qPut(fix);   // logs carry their types' colors (for visitors): bring them up to date
  qSheetClose(t);
}

/* --- THE TYPE PICKER: type to find a type. Empty, it shows your most used types; as you type, the types that match
       (with where they sit). Arrow keys and Enter pick one; Enter on a name that isn't a type yet makes it, and opens its
       settings so you can set it up. Used in a quest's settings and in the Log form. --- */
const QTP = {};   // what each picker does with a type: QTP[name](type id), or (name, true) for a brand-new one
const qTypeUse = () => { const n = new Map(); qTypes().forEach(t => n.set(t.id, 0));
  qQuests().forEach(q => (q.types || []).forEach(id => n.set(id, (n.get(id) || 0) + 1 + qLogsOf(q.id).length))); return n; };
function qTypePickHtml(name, chosen) {
  return `<div class="qtp" data-qtp="${name}"><input data-qtpin="${name}" placeholder="${chosen.length ? 'Add another type' : 'Type a type'}" autocomplete="off" spellcheck="false">
    <div class="qtpl">${qTypePickList(name, chosen, '', -1)}</div></div>`;
}
function qTypePickList(name, chosen, q, hi) {
  q = q.trim(); const k = key(q), use = qTypeUse();
  let l = qTypes().filter(t => !chosen.includes(t.id));
  if (k) l = l.filter(t => key(t.name).includes(k) || key(qPath(t)).includes(k)).sort((a, b) => (key(b.name).startsWith(k) - key(a.name).startsWith(k)) || (use.get(b.id) - use.get(a.id)) || a.name.localeCompare(b.name)).slice(0, 8);
  else l = l.sort((a, b) => (use.get(b.id) - use.get(a.id)) || a.name.localeCompare(b.name)).slice(0, 10);
  const fresh = k && !qTypes().some(t => key(t.name) === k);
  const items = [...l.map(t => `<button type="button" data-qtpick="${name}" data-v="${t.id}"><span class="chip" style="${qChipStyle(t)}">${esc(t.name)}</span>${t.parent ? `<small>${esc(qPath(qGet(t.parent)))}</small>` : ''}</button>`),
    ...(fresh ? [`<button type="button" data-qtpick="${name}" data-new="${esc(q)}"><b>+ New type "${esc(q)}"</b><small>Enter</small></button>`] : [])];
  const n = items.length; hi = hi < 0 || !n ? -1 : hi % n;   // -1: nothing picked with the arrow keys
  return (k ? '' : l.length ? '<small class="qtph">Most used</small>' : '<small class="qtph">No types yet: type a name and press Enter</small>') + `<div class="qtpo">${items.map((h, i) => i === hi ? h.replace('<button', '<button class="hi"') : h).join('')}</div>`;
}
function qTypePickRedraw(inp) {
  const box = inp.closest('.qtp'), name = box.dataset.qtp, chosen = QTP[name + 'Chosen'] ? QTP[name + 'Chosen']() : [];
  box.querySelector('.qtpl').innerHTML = qTypePickList(name, chosen, inp.value, +(inp.dataset.hi ?? -1));
}
const qTypePickFocus = name => setTimeout(() => { const i = document.querySelector(`[data-qtpin="${name}"]`); if (i) i.focus(); });
document.addEventListener('input', ev => { if (ev.target.dataset && ev.target.dataset.qtpin) { ev.target.dataset.hi = -1; qTypePickRedraw(ev.target); } });
document.addEventListener('keydown', ev => {
  const inp = ev.target; if (!inp.dataset || !inp.dataset.qtpin) return;
  if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); inp.dataset.hi = Math.max(-1, +(inp.dataset.hi ?? -1) + (ev.key === 'ArrowDown' ? 1 : -1)); qTypePickRedraw(inp); }
  else if (ev.key === 'Enter') {
    // Enter: the one picked with the arrow keys; else the type with exactly that name; else a new type by that name
    ev.preventDefault(); ev.stopPropagation();
    const name = inp.dataset.qtpin, b = inp.closest('.qtp').querySelector('.qtpo button.hi'), v = inp.value.trim();
    if (b) return b.click();
    if (!v) return;
    const exact = qTypes().find(t => key(t.name) === key(v));
    if (exact) return QTP[name](exact.id);
    QTP[name](v, true);
  }
}, true);
document.addEventListener('mousedown', ev => { if (ev.target.closest('[data-qtpick]')) ev.preventDefault(); });   // keep typing in the box
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-qtpick]'); if (!b) return;
  ev.stopPropagation(); const f = QTP[b.dataset.qtpick]; if (!f) return;
  if (b.dataset.new) f(b.dataset.new, true); else f(b.dataset.v);
}, true);
// in a quest's settings
QTP.qq = (v, isNew) => { const s = qTop(); if (!s || s.t !== 'quest') return; qQuestRead(s);
  if (isNew) return qTypeOpen(null, t => { s.types.push(t.id); qSheetDraw(); qTypePickFocus('qq'); }, {name: v});
  if (!s.types.includes(v)) s.types.push(v); qSheetDraw(); qTypePickFocus('qq'); };
QTP.qqChosen = () => { const s = qTop(); return s && s.t === 'quest' ? s.types : []; };

/* --- a quest --- */
function qQuestOpen(id, back, preset = {}) {
  const q = qGet(id);
  qStack.push({t: 'quest', id: q ? q.id : null, title: q ? q.title : preset.title || '', types: q ? [...(q.types || [])] : [...(preset.types || [])], parents: q ? [...(q.parents || [])] : [...(preset.parents || [])],
    games: q ? [...(q.games || [])] : [...(preset.games || [])], pub: q ? (q.pub == null ? '' : q.pub ? 'y' : 'n') : '', drain: q ? !!q.drain : false, rep: q && q.repeat ? q.repeat.per : '', n: q && q.repeat ? q.repeat.n : 1, newSubs: [], dropSubs: [], back});
  qSheetDraw(); setTimeout(() => { const i = $('qqTitle'); if (i && !i.value) i.focus(); });
}
const qTypeOptions = (sel = []) => { const opt = (p, d) => qKids(p).map(x => `<option value="${x.id}"${sel.includes(x.id) ? ' disabled' : ''}>${'  '.repeat(d)}${esc(x.name)}</option>${opt(x.id, d + 1)}`).join(''); return opt(null, 0); };
function qQuestHtml(s) {
  const q = qGet(s.id), mine = q ? new Set([q.id, ...qDescendants(q.id)]) : new Set();
  const subs = q ? qSubs(q.id).filter(x => !s.dropSubs.includes(x.id)) : [];
  const fromParents = !s.types.length && s.parents.length ? qTypesOf({parents: s.parents}) : [];
  return `<h2>${q ? 'Quest settings' : 'New quest'}</h2>
    <label>Name</label><input id="qqTitle" maxlength="80" value="${esc(s.title)}" autocomplete="off">
    <label>Types (the folders it sits in)</label>
    <div class="qchips">${s.types.map(id => { const t = qGet(id); return t ? `<span class="chip" style="${qChipStyle(t)}" title="${esc(qPath(t))}">${esc(t.name)}<button class="x" data-act="qqtx" data-v="${id}" aria-label="Remove">x</button></span>` : ''; }).join('')}
      ${fromParents.length ? `<span class="mute qsmall">Same as its quest: ${fromParents.map(t => esc(t.name)).join(', ')}</span>` : ''}</div>
    ${qTypePickHtml('qq', s.types)}
    <label>Sidequest of</label>
    <div class="qchips">${s.parents.map(id => { const p = qGet(id); return p ? `<span class="chip qq">${esc(p.title)}<button class="x" data-act="qqpx" data-v="${id}" aria-label="Remove">x</button></span>` : ''; }).join('') || '<span class="mute qsmall">Nothing: it\'s a quest of its own.</span>'}</div>
    <div class="qrowin"><select id="qqParent"><option value="">Add to quest...</option>${qQuests().filter(x => !mine.has(x.id) && !s.parents.includes(x.id) && !x.archived).sort((a, b) => a.title.localeCompare(b.title)).map(x => `<option value="${x.id}">${esc(x.title)}</option>`).join('')}</select></div>
    <label>Sidequests</label>
    <div class="qchips">${[...subs.map(x => `<span class="chip qq">${esc(x.title)}<button class="x" data-act="qqsx" data-v="${x.id}" aria-label="Take it out">x</button></span>`), ...s.newSubs.map((n, i) => `<span class="chip qq">${esc(n)}<button class="x" data-act="qqnx" data-v="${i}" aria-label="Remove">x</button></span>`)].join('') || '<span class="mute qsmall">None yet.</span>'}</div>
    <div class="qrowin"><input id="qqSub" placeholder="Add sidequest" maxlength="80" autocomplete="off" list="qqAll"><button class="go2" data-act="qqsadd">ADD</button></div>
    <datalist id="qqAll">${qQuests().filter(x => !mine.has(x.id)).map(x => `<option value="${esc(x.title)}">`).join('')}</datalist>
    <label>Counts toward (video game)</label>
    <div class="qchips">${s.games.map(id => { const g = qGet(id); return g ? `<span class="chip qq" style="border-color:${qGameColor(g)}">${esc(g.title)}<button class="x" data-act="qqgx" data-v="${id}" aria-label="Remove">x</button></span>` : ''; }).join('')}</div>
    <div class="qrowin"><select id="qqGame"><option value="">${s.games.length ? 'Add another...' : 'None. Add one...'}</option>${qGames().filter(g => !s.games.includes(g.id) && !g.done).map(g => `<option value="${g.id}">${esc(g.title)}</option>`).join('')}<option value="+">New video game...</option></select></div>
    <label>Repeats</label>
    <div class="qrowin"><select id="qqRep"><option value="">No</option><option value="d"${s.rep === 'd' ? ' selected' : ''}>Every day</option><option value="w"${s.rep === 'w' ? ' selected' : ''}>Times a week</option></select>
      ${s.rep ? `<input id="qqN" type="number" min="1" max="20" value="${s.n || 1}" class="qnum"><span class="mute qsmall">${s.rep === 'd' ? 'a day' : 'a week'}</span>` : ''}</div>
    <label>On EXP</label><select id="qqPub"><option value="">Like its type</option><option value="y"${s.pub === 'y' ? ' selected' : ''}>Public</option><option value="n"${s.pub === 'n' ? ' selected' : ''}>Private</option></select>
    <label class="chk"><input type="checkbox" id="qqDrain"${s.drain ? ' checked' : ''}> Draining: its logs take EXP away</label>
    <div class="xlbtns"><button class="go" data-act="qqsave">SAVE</button><button class="go2" data-act="qsx">CANCEL</button></div>
    ${q ? `<div class="xlbtns qlinks"><button class="link" data-act="qqarch">${q.archived ? 'Bring it back' : 'Archive it'}</button><button class="link qdel" data-act="qqdel">${s.del ? 'Tap again: its logs stay' : 'Delete this quest'}</button></div>` : ''}`;
}
function qDescendants(id, seen = new Set()) { qSubs(id).forEach(x => { if (!seen.has(x.id)) { seen.add(x.id); qDescendants(x.id, seen); } }); return [...seen]; }
function qQuestRead(s) {
  if (!$('qqTitle')) return;
  s.title = $('qqTitle').value; s.pub = $('qqPub').value; s.drain = $('qqDrain').checked; s.rep = $('qqRep').value; if ($('qqN')) s.n = Math.max(1, +$('qqN').value || 1);
}
async function qQuestSave(s) {
  qQuestRead(s);
  const title = s.title.trim(); if (!title) return flash('Give the quest a name');
  const old = qGet(s.id);
  if (!old && !s.types.length && !s.parents.length) return flash('Put it in a type (or under a quest)');
  const q = {...(old || {id: qId('qu'), kind: 'quest', is_public: false, created: new Date().toISOString()}), title, types: s.types, parents: s.parents.length ? s.parents : undefined, games: s.games.length ? s.games : undefined,
    pub: s.pub === '' ? undefined : s.pub === 'y', drain: s.drain || undefined, repeat: s.rep ? {per: s.rep, n: s.n || 1} : undefined};
  const saves = [q];
  s.newSubs.forEach(n => { const ex = qByName(qQuests(), n); if (ex) saves.push({...ex, parents: [...new Set([...(ex.parents || []), q.id])]}); else saves.push({id: qId('qu'), kind: 'quest', is_public: false, created: new Date().toISOString(), title: n, types: [], parents: [q.id]}); });
  s.dropSubs.forEach(id => { const x = qGet(id); if (x) saves.push({...x, parents: (x.parents || []).filter(p => p !== q.id)}); });
  if (old && old.title !== title) qLogsOf(old.id).forEach(l => saves.push({...l, title}));   // its logs take the new name
  if (!await qPut(saves, old ? `Saved ${title}` : `Made the quest ${title}`)) return;
  qSheetClose(qGet(q.id) || q);
}

/* --- clicks and choices --- */
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-act^="q"]'); if (!b || !b.closest('#qSheet')) return;
  const a = b.dataset.act, v = b.dataset.v, s = qTop(); if (!s) return;
  if (s.t === 'type') qTypeRead(s); else if (s.t === 'game') qGameRead(s); else qQuestRead(s);
  if (a === 'qsx') return qSheetClose();
  if (s.t === 'game') { qGameClick(a, v, s); return; }
  if (a === 'qtauto') { s.color = null; }
  else if (a === 'qtfrom') { s.color = v; }
  else if (a === 'qfadd') { s.fields.push({id: qId('f'), name: '', kind: 'text'}); }
  else if (a === 'qfx') { s.fields.splice(+v, 1); }
  else if (a === 'qfup') { const i = +v; [s.fields[i - 1], s.fields[i]] = [s.fields[i], s.fields[i - 1]]; }
  else if (a === 'qtsave') return qTypeSave(s);
  else if (a === 'qtdel') {
    if (!s.del) { s.del = true; }
    else {
      const t = qGet(s.id); if (qKids(t.id).length) return flash('Move or delete the types inside it first');
      const saves = qQuests().filter(q => (q.types || []).includes(t.id)).map(q => ({...q, types: q.types.filter(x => x !== t.id)}));
      qPut(saves).then(() => qDel([t.id], `Deleted the type ${t.name}`)).then(() => qSheetClose());
      return;
    }
  }
  else if (a === 'qqtx') s.types = s.types.filter(x => x !== v);
  else if (a === 'qqgx') s.games = s.games.filter(x => x !== v);
  else if (a === 'qqpx') s.parents = s.parents.filter(x => x !== v);
  else if (a === 'qqsx') s.dropSubs.push(v);
  else if (a === 'qqnx') s.newSubs.splice(+v, 1);
  else if (a === 'qqsadd') { const n = $('qqSub').value.trim(); if (n && !s.newSubs.some(x => key(x) === key(n))) s.newSubs.push(n); }
  else if (a === 'qqsave') return qQuestSave(s);
  else if (a === 'qqarch') { const q = qGet(s.id); qPut([{...q, archived: q.archived ? undefined : true}], q.archived ? `${q.title} is back` : `Archived ${q.title}`).then(() => qSheetClose()); return; }
  else if (a === 'qqdel') {
    if (!s.del) s.del = true;
    else { const q = qGet(s.id), kids = qSubs(q.id).map(x => ({...x, parents: (x.parents || []).filter(p => p !== q.id)}));
      qPut(kids).then(() => qDel([q.id], `Deleted the quest ${q.title}; its logs are still there`)).then(() => qSheetClose()); return; }
  }
  qSheetDraw();
});
document.addEventListener('change', ev => {
  const s = qTop(); if (!s || !ev.target.closest('#qSheet')) return;
  if (ev.target.id === 'qtColor') { qTypeRead(s); s.color = ev.target.value; qSheetDraw(); }
  else if (ev.target.dataset.k === 'kind') { qTypeRead(s); qSheetDraw(); }
  else if (ev.target.id === 'qtParent') { qTypeRead(s); qSheetDraw(); }
  else if (ev.target.id === 'qqRep') { qQuestRead(s); qSheetDraw(); }
  else if (ev.target.id === 'qqGame' && ev.target.value) { qQuestRead(s); const v = ev.target.value;
    if (v === '+') qGameOpen(null, g => { s.games.push(g.id); qSheetDraw(); }, {title: ''}); else { s.games.push(v); qSheetDraw(); } }
  else if (ev.target.id === 'qqParent' && ev.target.value) { qQuestRead(s); s.parents.push(ev.target.value); qSheetDraw(); }

});
// the color picker: the sample chip follows while you drag
document.addEventListener('input', ev => {
  if (ev.target.closest && ev.target.closest('#qSheet') && !ev.target.closest('#qtPrev') && ev.target.id !== 'qtColor') return qTypePrevDraw();   // typing a name, a field or its choices: the preview follows
  if (ev.target.id !== 'qtColor') return;
  const c = ev.target.value, p = document.querySelector('#qSheet .qprev'); if (p) { p.style.background = c; p.style.color = ink(c); }
  const s = qTop(); if (s) { s.color = c; qTypePrevDraw(); }
});
document.addEventListener('keydown', ev => {
  if (ev.key === 'Enter' && ev.target.id === 'qqSub') { ev.preventDefault(); document.querySelector('[data-act="qqsadd"]').click(); }
  if (ev.key === 'Escape' && qTop()) qSheetClose();
});
