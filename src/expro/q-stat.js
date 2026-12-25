/* ===== EXPRO: THE LIBRARY (your types as a tree) and A TYPE'S STATS.
   - LIBRARY: what exists. Click a type for its stats; right-click for its menu.
   - STATS (/expro#type-<id>, so the browser's Back works): on the left the tree it's in, every type in it one click away, with how
     long each one under it has had. On the right: how much, how good, when, and every time you did it.
     Time in a type counts toward every type it's inside. A type in several places shows them all together, or one at a time. --- */

let qLibOpen = new Set(JSON.parse(localStorage.getItem('qLibOpen') || '[]')), qLibQ = '', qStatQ = '', qStatN = 12, qStatAt = null, qStatWas = null;
const qStatId = () => { const m = location.hash.match(/^#type-(.+)$/); return m && qGet(m[1]) ? m[1] : null; };
function qStatOpen(id) { if (qStatId() !== id) history.pushState(null, '', '/expro#type-' + id); renderExpro(); scrollTo(0, 0); }
function qStatClose() { history.pushState(null, '', '/expro'); renderExpro(); scrollTo(0, 0); }

/* --- the library --- */
const qTextOf = l => key([l.title, ...(l.path || []), l.desc || '', ...Object.values(l.tags || {}).flat(), ...qFields(qGet(l.type)).filter(f => l.f && l.f[f.id] != null).map(f => qValText(f, l.f[f.id])),
  ...qGName1(l), ...(l.parts || []).flatMap(p => [p.label, ...(p.path || []), p.vals || '', p.note || '', ...Object.values(p.tags || {}).flat()])].join(' '));
const qHitHtml = l => `<button class="qhit" style="--c:${qColorOfLog(l)}" data-act="qgojump" data-v="${l.id}"><b>${esc(l.title)}</b><small>${qNote(l) ? esc(qNote(l)) + ' · ' : ''}${qFmt(l.day, {month: 'short', day: 'numeric', year: 'numeric'})}</small></button>`;
function qLibHtml() {
  const s = key(qLibQ.trim()), at = qStatId(), up = new Set(at ? qChain(qGet(at)).slice(0, -1).map(x => x.id) : []);
  if (s) {   // searching: types by name, then quests by anything in them
    const th = qTypes().filter(t => key(t.name).includes(s)).sort((a, b) => qPath(a).localeCompare(qPath(b))).slice(0, 12), hits = qLogs().filter(l => qTextOf(l).includes(s)).sort((a, b) => (b.start || '').localeCompare(a.start || ''));
    return `${th.length ? `<ul class="qtr qlt1">${th.map(t => `<li style="--c:${qColor(t)}"><span class="qln"><button class="qlb" data-act="qstat" data-v="${t.id}" data-ty="${t.id}"><b>${esc(t.name)}</b>${t.parent ? `<small>${esc(qWhere(t))}</small>` : ''}</button></span></li>`).join('')}</ul>` : ''}${hits.length ? `<p class="qh qhitsh">QUESTS ${hits.length}</p>${hits.slice(0, 30).map(qHitHtml).join('')}` : th.length ? '' : '<p class="mute qsmall">Nothing by that name.</p>'}`;
  }
  const row = t => { const kids = qKids(t.id).filter(x => !x.archived), open = kids.length && (qLibOpen.has(t.id) || up.has(t.id));
    return `<li style="--c:${qColor(t)}"><span class="qln${at === t.id ? ' on' : ''}"><button class="qlb" data-act="qstat" data-v="${t.id}" data-ty="${t.id}"><b>${esc(t.name)}</b></button>${kids.length ? `<button class="qcar" data-act="qltog" data-v="${t.id}" aria-expanded="${!!open}" aria-label="${open ? 'Close' : 'Open'} ${esc(t.name)}">${open ? '-' : kids.length}</button>` : ''}</span>${open ? `<ul>${kids.map(row).join('')}</ul>` : ''}</li>`; };
  const arch = qTypes().filter(t => t.archived);
  return `<ul class="qtr qlt1">${qKids(null).filter(t => !t.archived).map(row).join('')}</ul>${arch.length ? `<p class="mute qsmall qarch">Archived: ${arch.map(t => `<button class="link" data-act="qstat" data-v="${t.id}" data-ty="${t.id}">${esc(t.name)}</button>`).join(', ')}</p>` : ''}`;
}

/* --- a type's stats --- */
const qBars = (l, name) => { const top = Math.max(1, ...l.map(x => x.v)), hi = l.findIndex(x => x.v === top);
  return `<figure class="qbars"><figcaption>${name}</figcaption><div class="qbx" style="--n:${l.length}">${l.map((x, i) => `<span title="${esc(x.t)}: ${x.v ? dur(x.v) : 'nothing'}${x.n ? `, ${x.n} time${x.n === 1 ? '' : 's'}` : ''}" tabindex="0"><em>${i === hi && x.v ? dur(x.v) : ''}</em><i style="height:${x.v ? Math.max(3, x.v / top * 100) : 0}%"></i><small>${x.l}</small></span>`).join('')}</div></figure>`; };
function qStatHtml(id) {
  const t = qGet(id); if (qStatWas !== id) { qStatWas = id; qStatQ = ''; qStatN = 12; qStatAt = null; }
  const places = qSame(t), at = places.find(p => p.id === qStatAt), u = at ? qUnder(at.id) : qUnderAll(t);
  const of = us => qLogs().filter(l => ['done', 'failed'].includes(qStateOf(l)) && qHas(l, us)).map(l => qSlice(l, us)), L = of(u).sort((a, b) => (b.start || '').localeCompare(a.start || '')), D = L.filter(l => qStateOf(l) === 'done');
  const mins = l => l.filter(x => qStateOf(x) === 'done').reduce((n, x) => n + qSliceMin(x), 0), min = mins(L), s = agg(L), open = qOpen().filter(l => qHas(l, u)).sort(qByTime);
  // the tree: up to its Type 1, and everything under it with the time it's had
  const kidsOf = p => qKids(p.id).map(x => { const l = of(qUnder(x.id)); return {x, m: mins(l), n: l.length}; }).filter(k => !k.x.archived || k.n).sort((a, b) => b.m - a.m || b.n - a.n || a.x.name.localeCompare(b.x.name));
  const home = at || t, ks = kidsOf(home), topK = Math.max(1, ...ks.map(k => k.m)), leaf = (k, deep) => `<li style="--c:${qColor(k.x)}">${qNode(k.x)}<small>${k.n ? `${k.m ? dur(k.m) + ', ' : ''}${k.n} time${k.n === 1 ? '' : 's'}` : 'not yet'}</small>${deep && k.m ? `<i class="qkb" style="width:${Math.max(2, k.m / topK * 100)}%"></i>` : ''}${deep ? (g => g.length ? `<ul>${g.map(y => leaf(y)).join('')}</ul>` : '')(kidsOf(k.x)) : ''}</li>`;
  const tree = qBranch(qChain(home), x => qNode(x, {big: x === home}), ks.map(k => leaf(k, true)).join(''));
  const split = places.length > 1 ? `<div class="qmodes">${[[null, 'Everywhere'], ...places.map(p => [p.id, 'In ' + qWhere(p)])].map(([v, n]) => `<button class="tag${(at ? at.id : null) === v ? ' on' : ''}" data-act="qstplace" data-v="${v || ''}">${esc(n)}</button>`).join('')}</div>` : '';
  // when
  const first = D.length ? D[D.length - 1].day : null, last = D.length ? D[0].day : null, t0 = qToday(), add = (m, k, l) => { const o = m.get(k) || {v: 0, n: 0}; o.v += qSliceMin(l); o.n++; m.set(k, o); };
  const wd = new Map(), mo = new Map(), hr = new Map(); D.forEach(l => { add(wd, (new Date(l.day + 'T12:00').getDay() + 6) % 7, l); add(mo, l.day.slice(0, 7), l); if (!l.dateOnly && l.start) add(hr, Math.floor(new Date(l.start).getHours() / 3), l); });
  const at0 = (m, k) => m.get(k) || {v: 0, n: 0}, DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const months = [...Array(12)].map((_, i) => { const d = new Date(t0.slice(0, 8) + '01T12:00'); d.setMonth(d.getMonth() - 11 + i); return qDay(d).slice(0, 7); });
  const most = (m, f) => { const e = [...m].sort((a, b) => b[1].v - a[1].v || b[1].n - a[1].n)[0]; return e ? f(e[0]) : '-'; };
  const days = new Set(D.map(l => l.day)), span = first ? qGap(first, t0) + 1 : 0;
  // quality of life: the days with it against the other days since it started
  const good = k => { const l = qLogs().filter(x => x.day === k); return qQolOf(l, k, k); }, all1 = first ? [...new Set(qLogs().filter(l => l.day >= first && l.day <= t0 && qStateOf(l) === 'done').map(l => l.day))] : [];
  const avg = l => l.length ? l.reduce((a, b) => a + b, 0) / l.length : null, w1 = all1.filter(k => days.has(k)).map(good).filter(x => x), w0 = all1.filter(k => !days.has(k)).map(good).filter(x => x), a1 = avg(w1), a0 = avg(w0), diff = w1.length >= 3 && w0.length >= 3 ? a1 - a0 : null;
  const tile = (n, v, sub = '') => `<div><small>${n}</small><b>${v}</b>${sub ? `<span>${sub}</span>` : ''}</div>`;
  const md = k => qFmt(k, {month: 'short', day: 'numeric', ...(k.slice(0, 4) !== t0.slice(0, 4) ? {year: 'numeric'} : {})});
  // every time you did it, a day at a time; the same thing several times in a day is one line you can open
  const k = key(qStatQ.trim()), hits = L.filter(l => !k || qTextOf(l).includes(k)), by = new Map(); hits.forEach(l => { const g = l.day + '|' + l.type + '|' + l.title + '|' + qStateOf(l); by.set(g, [...(by.get(g) || []), l]); });
  const groups = [...by.values()];
  const line = g => { const l = g[0], n = g.length, r = g.filter(x => x.rating), below = qChain(qGet(l.type)).filter(x => !qChain(home).includes(x) && !places.includes(x)).slice(0, -1).map(x => x.name), vals = qFields(qGet(l.type)).filter(f => l.f && l.f[f.id] != null).map(f => qValText(f, l.f[f.id])).join(', ');
    return `<button class="qhr ${qStateOf(l)}" style="--c:${qColorOfLog(l)}" data-act="qgojump" data-v="${l.id}"><span>${md(l.day)}</span><span><b>${esc(l.title)}</b>${n > 1 ? ` <em>${n} times</em>` : ''}${below.length ? `<small>${esc(below.join(' / '))}</small>` : ''}${n === 1 && vals ? `<small>${esc(vals)}</small>` : ''}${g.map(qNote).filter(Boolean).slice(0, 2).map(x => `<small>${esc(x)}</small>`).join('')}</span>
      <span>${mins(g) ? dur(mins(g)) : qStateOf(l) === 'failed' ? 'failed' : ''}${r.length ? `<br>${stars(avg(r.map(x => x.rating)))}` : ''}</span></button>`; };
  return `<div class="qstat" style="--c:${qColor(t)}"><div class="qsth"><button class="link" data-act="qstatx">&larr; Back</button><span><button class="go" data-act="qlplan" data-v="${home.id}">+ QUEST</button><button class="go2" data-act="qlstart" data-v="${home.id}">START NOW</button><button class="ib qgear" data-act="qltype" data-v="${home.id}" title="Settings" aria-label="Settings">${Q_GEAR}</button></span></div>
    ${split}<div class="qstg"><div class="qstl">${tree}<button class="link" data-act="qlnewt" data-v="${home.id}">+ Type inside</button></div>
    <div class="qstr"><div class="qstt">${tile('TIME', min ? dur(min) : '-', D.length ? `${D.length} time${D.length === 1 ? '' : 's'} on ${days.size} day${days.size === 1 ? '' : 's'}` : '')}${tile('EXP', s.exp.toLocaleString())}${tile('QUALITY', s.qol ? s.qol.toFixed(2) : '-', 'out of 5, when you do it')}
      ${tile('YOUR DAYS WITH IT', a1 != null ? a1.toFixed(2) : '-', diff == null ? 'not enough rated days to compare yet' : `${Math.abs(diff) < .05 ? 'same as' : Math.abs(diff).toFixed(2) + (diff > 0 ? ' better than' : ' worse than')} days without it`)}</div>
    ${D.length ? `<div class="qstw"><p><small>STARTED</small>${md(first)}</p><p><small>LAST TIME</small>${md(last)}</p><p><small>MOST ON</small>${most(wd, i => DAYS[i] + 's')}</p><p><small>BUSIEST MONTH</small>${most(mo, m => qFmt(m + '-15', {month: 'long', year: 'numeric'}))}</p><p><small>HOW OFTEN</small>${span < 7 ? days.size + (days.size === 1 ? ' day' : ' days') + ' so far' : (days.size / span * 7).toFixed(1) + ' days a week'}</p></div>
    <div class="qstb">${qBars(DAYS.map((d, i) => ({t: d + 's', l: d[0], ...at0(wd, i)})), 'BY DAY OF THE WEEK')}${qBars([...Array(8)].map((_, i) => ({t: qClock(i * 180) + ' to ' + qClock(i * 180 + 180), l: qClock(i * 180).replace('m', ''), ...at0(hr, i)})), 'BY TIME OF DAY')}${qBars(months.map(m => ({t: qFmt(m + '-15', {month: 'long', year: 'numeric'}), l: qFmt(m + '-15', {month: 'short'})[0], ...at0(mo, m)})), 'LAST 12 MONTHS')}</div>` : ''}
    ${open.length ? `<h4 class="qh">ON YOUR LIST</h4><div class="qits">${open.slice(0, 5).map(x => qItem(x, true)).join('')}</div>` : ''}
    ${L.length ? `<div class="qstq"><h4 class="qh">EVERY TIME</h4><input id="qStatQ" placeholder="Search" value="${esc(qStatQ)}" autocomplete="off"></div><div class="qhl" id="qStatL">${groups.slice(0, qStatN).map(line).join('') || '<p class="mute qsmall">Nothing matches.</p>'}${groups.length > qStatN ? `<button class="link" data-act="qstmore">Show more</button>` : ''}</div>` : '<p class="mute">Nothing logged yet.</p>'}</div></div></div>`;
}
document.addEventListener('input', ev => {   // searching: only the list is redrawn, so you keep typing
  if (ev.target.id === 'qStatQ') { qStatQ = ev.target.value; const d = document.createElement('div'); d.innerHTML = qStatHtml(qStatId()); $('qStatL').innerHTML = d.querySelector('#qStatL').innerHTML; }
  else if (ev.target.id === 'qLibQ') { qLibQ = ev.target.value; const b = document.querySelector('.qlib .qtree'); if (b) b.innerHTML = qLibHtml(); }
});
