/* ===== EXPRO: VIDEO GAMES. The huge things, a year or more away, made of a great many quests.
   No due dates, no streaks, nothing to keep up: they sit quietly at the side and add up whatever their quests do.
   A quest counts toward a game through quest.games (its sidequests count too). --- */

const qGames = () => all.filter(x => x.kind === 'game').sort((a, b) => (a.created || '').localeCompare(b.created || ''));
const qGameColor = g => g.color || auto(g.title || 'game');
function qGameQuests(g) {   // the quests linked to it, and every sidequest under them
  const out = new Set(); qQuests().filter(q => (q.games || []).includes(g.id)).forEach(q => { out.add(q.id); qDescendants(q.id).forEach(id => out.add(id)); }); return out;
}
const qGameLogs = g => { const ids = qGameQuests(g); return qLogs().filter(l => ids.has(l.quest) && qStateOf(l) === 'done' && l.day); };
function qAgo(k) {
  const n = qGap(k, qToday());
  return n <= 0 ? 'today' : n === 1 ? 'yesterday' : n < 14 ? n + ' days ago' : n < 60 ? Math.round(n / 7) + ' weeks ago' : Math.round(n / 30) + ' months ago';
}

/* --- the quiet box at the side --- */
function qGameCard(g) {
  const logs = qGameLogs(g), c = qGameColor(g), min = logs.reduce((s, l) => s + (l.minutes || 0), 0);
  const last = logs.reduce((m, l) => l.day > m ? l.day : m, ''), quests = new Set(logs.map(l => l.quest)).size;
  // the last year, one mark a week: darker the more you put in
  const start = qShift(qMon(qToday()), -51 * 7), wk = new Array(52).fill(0);
  logs.forEach(l => { if (l.day < start) return; const i = Math.floor(qGap(start, l.day) / 7); if (i >= 0 && i < 52) wk[i] += l.minutes || 30; });
  const top = Math.max(60, ...wk);
  const strip = wk.map(m => `<i${m ? ` style="opacity:${(.3 + .7 * Math.min(1, m / top)).toFixed(2)}"` : ' class="no"'}></i>`).join('');
  const bits = g.done ? ['finished ' + qFmt(g.done, {month: 'short', day: 'numeric', year: 'numeric'}), min ? dur(min) : '']
    : [min ? dur(min) + ' in' : 'not started', quests ? quests + (quests > 1 ? ' quests' : ' quest') : '', last ? qAgo(last) : ''];
  return `<button class="qgame${g.done ? ' fin' : ''}" data-act="qvopen" data-v="${esc(g.id)}" style="--g:${c}">
    <span class="qgt">${esc(g.title)}</span>${g.note ? `<span class="qgn">${esc(g.note)}</span>` : ''}
    <span class="qgs">${strip}</span><span class="qgm">${bits.filter(Boolean).join(' · ')}</span></button>`;
}
function qGamesHtml() {
  const gs = qGames(), on = gs.filter(g => !g.done), fin = gs.filter(g => g.done), fold = qCfg().hideGames;
  const head = `<div class="qboxh"><h4 class="qh">VIDEO GAMES</h4><span>${gs.length ? `<button class="link" data-act="qvfold">${fold ? 'Show' : 'Hide'}</button>` : ''}<button class="link" data-act="qvnew">+ Game</button></span></div>`;
  if (fold) return `<div class="qgames">${head}</div>`;
  return `<div class="qgames">${head}${on.map(qGameCard).join('') || '<p class="mute qsmall">The horizon. Quests you do can count toward one.</p>'}
    ${fin.length ? `<details class="qbg"><summary>Finished (${fin.length})</summary>${fin.map(qGameCard).join('')}</details>` : ''}</div>`;
}
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-act^="qv"]'); if (!b || page !== 'expro' || ev.target.closest('#qSheet')) return;
  const a = b.dataset.act;
  if (a === 'qvfold') qCfgSave({hideGames: qCfg().hideGames ? undefined : true});
  else if (a === 'qvnew') qGameOpen(null);
  else if (a === 'qvopen') qGameOpen(b.dataset.v);
});

/* --- a game's settings sheet (stacks with the quest and type sheets) --- */
function qGameOpen(id, back, preset = {}) {
  const g = qGet(id);
  qStack.push({t: 'game', id: g ? g.id : null, title: g ? g.title : preset.title || '', note: g ? g.note || '' : '', color: g ? g.color || null : null,
    quests: g ? qQuests().filter(q => (q.games || []).includes(g.id)).map(q => q.id) : [...(preset.quests || [])], back});
  qSheetDraw(); setTimeout(() => { const i = $('qvTitle'); if (i && !i.value) i.focus(); });
}
function qGameHtml(s) {
  const g = qGet(s.id), c = s.color || auto(s.title.trim() || 'game'), logs = g ? qGameLogs(g) : [];
  const min = logs.reduce((n, l) => n + (l.minutes || 0), 0);
  return `<h2>${g ? 'Video game' : 'New video game'}</h2>
    <label>Name</label><input id="qvTitle" maxlength="80" value="${esc(s.title)}" autocomplete="off">
    <label>What finishing it looks like</label><textarea id="qvNote" rows="2" maxlength="300">${esc(s.note)}</textarea>
    <label>Color</label><div class="qrowin"><input type="color" id="qvColor" value="${c.startsWith('#') ? c : qHex(c)}">${s.color ? '<button class="link" data-act="qvauto">Automatic</button>' : ''}</div>
    <label>Quests that count toward it</label>
    <div class="qchips">${s.quests.map(id => { const q = qGet(id); return q ? `<span class="chip qq">${esc(q.title)}<button class="x" data-act="qvqx" data-v="${id}" aria-label="Remove">x</button></span>` : ''; }).join('') || '<span class="mute qsmall">None yet. Their sidequests count too.</span>'}</div>
    <div class="qrowin"><select id="qvQuest"><option value="">Add a quest...</option>${qQuests().filter(q => !s.quests.includes(q.id) && !q.archived).sort((a, b) => a.title.localeCompare(b.title)).map(q => `<option value="${q.id}">${esc(q.title)}</option>`).join('')}</select></div>
    ${g && min ? `<p class="mute qsmall">${dur(min)} so far, since ${qFmt(logs.reduce((m, l) => l.day < m ? l.day : m, logs[0].day), {month: 'short', day: 'numeric', year: 'numeric'})}.</p>` : ''}
    <div class="xlbtns"><button class="go" data-act="qvsave">SAVE</button><button class="go2" data-act="qsx">CANCEL</button></div>
    ${g ? `<div class="xlbtns qlinks"><button class="link" data-act="qvdone">${g.done ? 'Still playing it' : 'I finished it'}</button><button class="link qdel" data-act="qvdel">${s.del ? 'Tap again: quests and logs stay' : 'Delete this game'}</button></div>` : ''}`;
}
function qHex(c) { const d = document.createElement('div'); d.style.color = c; document.body.appendChild(d); const m = getComputedStyle(d).color.match(/\d+/g) || [0, 0, 0]; d.remove(); return '#' + m.slice(0, 3).map(x => (+x).toString(16).padStart(2, '0')).join(''); }
function qGameRead(s) { if (!$('qvTitle')) return; s.title = $('qvTitle').value; s.note = $('qvNote').value; }
async function qGameSave(s) {
  qGameRead(s);
  const title = s.title.trim(); if (!title) return flash('Give the game a name');
  const old = qGet(s.id);
  const g = {...(old || {id: qId('gm'), kind: 'game', is_public: false, created: new Date().toISOString()}), title, note: s.note.trim() || undefined, color: s.color || undefined};
  const saves = [g];
  qQuests().forEach(q => {   // the link lives on each quest
    const has = (q.games || []).includes(g.id), want = s.quests.includes(q.id);
    if (has !== want) { const l = want ? [...(q.games || []), g.id] : (q.games || []).filter(x => x !== g.id); saves.push({...q, games: l.length ? l : undefined}); }
  });
  if (!await qPut(saves, old ? `Saved ${title}` : `Made the video game ${title}`)) return;
  qSheetClose(qGet(g.id) || g);
}
function qGameClick(a, v, s) {   // called by the sheet's click handler; true when it handled the click
  if (a === 'qvqx') s.quests = s.quests.filter(x => x !== v);
  else if (a === 'qvauto') s.color = null;
  else if (a === 'qvsave') { qGameSave(s); return true; }
  else if (a === 'qvdone') { const g = qGet(s.id); qPut([{...g, done: g.done ? undefined : qToday()}], g.done ? `${g.title} is back on the horizon` : `Finished ${g.title}`).then(() => qSheetClose()); return true; }
  else if (a === 'qvdel') {
    if (!s.del) s.del = true;
    else { const g = qGet(s.id), saves = qQuests().filter(q => (q.games || []).includes(g.id)).map(q => { const l = q.games.filter(x => x !== g.id); return {...q, games: l.length ? l : undefined}; });
      qPut(saves).then(() => qDel([g.id], `Deleted ${g.title}; its quests and logs are still there`)).then(() => qSheetClose()); return true; }
  }
  else return false;
  qSheetDraw(); return true;
}
document.addEventListener('change', ev => {
  const s = qTop(); if (!s || s.t !== 'game' || !ev.target.closest('#qSheet')) return;
  if (ev.target.id === 'qvQuest' && ev.target.value) { qGameRead(s); s.quests.push(ev.target.value); qSheetDraw(); }
  else if (ev.target.id === 'qvColor') { qGameRead(s); s.color = ev.target.value; qSheetDraw(); }
});
