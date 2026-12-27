/* ===== INP: TABLES THAT COUNT (V0.0.8). The writing in a table never changes behind your back: a formula is just the text you
   typed in its cell, and its answer is drawn over the cell (click the cell to see and change the formula).
   - FORMULAS: start a cell with =. Cells are named like a spreadsheet's: columns A, B, C..., rows 1, 2, 3... (the letters and
     numbers show around a table while you're in it). =B2*3, =(B2+C2)/2, =SUM(B2:B9), =SUM(B:B) (the whole column but itself),
     =AVERAGE(...), =MIN, =MAX, =COUNT, =ROUND(x, 2), =ABS. Numbers may have $, commas and %; a formula that uses money shows money.
     A formula can use other formulas. Something it can't work out shows "?".
   - DROPDOWN COLUMNS: "Dropdown column" (on the table bar) makes the column you're in one (its first row is its heading). Each cell
     is a pill; the arrow at its edge opens the choices (Option+Down from the keyboard): every value used in the column, plus any
     you add. Each choice can have its own color: the dot beside it. Pressing "Dropdown column" again makes it ordinary (its
     choices and colors are remembered).
   - TOTAL ROW: adds a row at the bottom with =SUM for every column that has numbers.
   Kept with the table sizes on the Dochub: tbl.c = {row id: [kind per column]} (under every row id of the table);
   a kind is '', 'drop', or {k: 'drop' or '' (turned off), o: [{v: a choice, c: its color}]}. --- */

const nColName = j => { let s = ''; j++; while (j > 0) { const m = (j - 1) % 26; s = String.fromCharCode(65 + m) + s; j = Math.floor((j - 1) / 26); } return s; };
const nColNum = s => [...s.toUpperCase()].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
const nCellText = td => td ? td.innerText.replace(/\n+$/, '').trim() : '';
function nNum(s) {
  const t = String(s).trim().replace(/[$,\s]/g, ''); if (!t) return null;
  const m = t.match(/^\(?(-?\d*\.?\d+)\)?(%?)$/); if (!m) return null;
  let n = +m[1]; if (/^\(.*\)$/.test(t)) n = -Math.abs(n); return m[2] ? n / 100 : n;
}
// one table's cells: grid[row][col] = td
const nGrid = tb => [...tb.rows].map(r => [...r.cells]);
// work out one cell (its number, or null if it has none); seen guards against a formula that uses itself
function nCellVal(g, r, c, seen, money) {
  const td = g[r] && g[r][c]; if (!td) return null;
  const t = nCellText(td); if (/\$/.test(t)) money.on = true;
  if (t[0] !== '=') return nNum(t);
  const k = r + ':' + c; if (seen.has(k)) throw new Error('loop'); seen.add(k);
  try { return nCalc(t.slice(1), g, r, c, seen, money); } finally { seen.delete(k); }
}
function nCalc(src, g, r0, c0, seen, money) {
  const toks = src.match(/\s*([A-Za-z]+\d*:[A-Za-z]+\d*|[A-Za-z]+\d+|[A-Za-z]+(?=\s*\()|\d*\.?\d+%?|[-+*/^(),])/g);
  if (!toks || toks.join('').replace(/\s/g, '') !== src.replace(/\s/g, '')) throw new Error('bad');
  let i = 0; const T = toks.map(x => x.trim()), peek = () => T[i], next = () => T[i++];
  const cell = ref => { const m = ref.match(/^([A-Za-z]+)(\d+)$/); return [+m[2] - 1, nColNum(m[1])]; };
  const range = ref => {   // the numbers in a range (never the cell itself)
    const [a, b] = ref.split(':'), out = [];
    const full = x => /^[A-Za-z]+$/.test(x), [ra, ca] = full(a) ? [0, nColNum(a)] : cell(a), [rb, cb] = full(b) ? [g.length - 1, nColNum(b)] : cell(b);
    for (let r = Math.min(ra, rb); r <= Math.max(ra, rb); r++) for (let c = Math.min(ca, cb); c <= Math.max(ca, cb); c++) { if (r === r0 && c === c0) continue; const v = nCellVal(g, r, c, seen, money); if (v != null) out.push(v); }
    return out;
  };
  const F = {SUM: l => l.reduce((a, b) => a + b, 0), AVERAGE: l => l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0, MIN: l => l.length ? Math.min(...l) : 0, MAX: l => l.length ? Math.max(...l) : 0, COUNT: l => l.length,
    ROUND: l => { const p = 10 ** (l[1] || 0); return Math.round(l[0] * p) / p; }, ABS: l => Math.abs(l[0] || 0)};
  F.AVG = F.AVERAGE; F.MEAN = F.AVERAGE;
  function expr() { let v = term(); while (peek() === '+' || peek() === '-') v = next() === '+' ? v + term() : v - term(); return v; }
  function term() { let v = factor(); while (peek() === '*' || peek() === '/') { const o = next(), w = factor(); if (o === '/' && !w) throw new Error('div0'); v = o === '*' ? v * w : v / w; } return v; }
  function factor() { if (peek() === '-') { next(); return -factor(); } if (peek() === '+') { next(); return factor(); } const b = prim(); if (peek() === '^') { next(); return b ** factor(); } return b; }
  function prim() {
    const t = next(); if (t == null) throw new Error('end');
    if (t === '(') { const v = expr(); if (next() !== ')') throw new Error(')'); return v; }
    if (/^\d*\.?\d+%?$/.test(t)) return t.endsWith('%') ? parseFloat(t) / 100 : +t;
    if (/:/.test(t)) { const l = range(t); return l.reduce((a, b) => a + b, 0); }
    if (/^[A-Za-z]+\d+$/.test(t)) { const [r, c] = cell(t); return nCellVal(g, r, c, seen, money) || 0; }
    const f = F[t.toUpperCase()]; if (!f || next() !== '(') throw new Error('fn');
    const args = [];
    if (peek() !== ')') for (;;) { const a = peek(); if (a && a.includes(':') && (T[i + 1] === ',' || T[i + 1] === ')')) { next(); args.push(...range(a)); } else args.push(expr()); if (peek() === ',') { next(); continue; } break; }
    if (next() !== ')') throw new Error(')');
    return f(args);
  }
  const v = expr(); if (i < T.length) throw new Error('extra'); if (!isFinite(v)) throw new Error('inf'); return v;
}
const nShowNum = (v, money) => money ? (v < 0 ? '-$' : '$') + Math.abs(v).toLocaleString([], {minimumFractionDigits: 2, maximumFractionDigits: 2}) : v.toLocaleString([], {maximumFractionDigits: 4});

/* --- column kinds (kept like the column widths: under every row id of the table) --- */
const nTC = () => { const t = nTW(); return t.c = t.c || {}; };
function nColKinds(tb) { const c = nTC(); for (const r of tb.rows) { const id = r.cells[0] && r.cells[0].dataset.row; if (id && c[id]) return c[id]; } return []; }
const nIsDrop = k => !!k && (k === 'drop' || k.k === 'drop'), nDropO = k => (k && k.o) || [];
function nColKindsSet(tb, kinds) { const c = nTC(); nTblMetaDrop(tb); [...tb.rows].forEach(r => { const id = r.cells[0] && r.cells[0].dataset.row; if (id) { if (kinds.some(Boolean)) c[id] = kinds; else delete c[id]; } }); nDirty = true; nSoon(); nFxCss(); }
let nFxCssWas = '';
function nFxCss() {   // the pills: a style sheet, so the writing itself never changes
  const st = $('nFxCss') || document.head.appendChild(Object.assign(document.createElement('style'), {id: 'nFxCss'})), sel = [];
  Object.entries(nTC()).forEach(([id, ks]) => ks.forEach((k, j) => { if (nIsDrop(k)) sel.push(`#nEditor tr:not(:first-child)>td[data-row="${CSS.escape(id)}"]:nth-child(${j + 1})`); }));
  const S = x => sel.map(y => y + x).join(',');
  let css = sel.length ? `${S('')}{position:relative;isolation:isolate;padding:9px 36px 9px 18px!important}
${S('::before')}{content:"";position:absolute;left:6px;right:6px;top:5px;height:var(--ph,calc(100% - 10px));border-radius:15px;background:var(--pc,rgba(150,150,150,.2));z-index:-1}
${S('::after')}{content:"";position:absolute;right:17px;top:calc(5px + var(--ph,calc(100% - 10px)) / 2);width:7px;height:7px;margin-top:-6px;border-right:2px solid;border-bottom:2px solid;transform:rotate(45deg);opacity:.65;cursor:pointer}
` : '';
  if (sel.length && nQ) nQ.root.querySelectorAll('table').forEach(tb => { const ks = nColKinds(tb); ks.forEach((k, j) => { const col = new Map(nDropO(k).filter(o => o.c).map(o => [key(o.v), o.c])); if (!nIsDrop(k)) return;
    [...tb.rows].slice(1).forEach(r => { const td = r.cells[j], c = td && col.get(key(nCellText(td))); let ph = 0; if (td && td.clientHeight > 62) { const R = document.createRange(); R.selectNodeContents(td); ph = Math.max(34, Math.round(R.getBoundingClientRect().height) + 6); if (td.clientHeight - ph < 20) ph = 0; }   // (a tall row: the pill is only as tall as its words)
      if (c || ph) css += `#nEditor td[data-row="${CSS.escape(td.dataset.row)}"]:nth-child(${j + 1}){${c ? `--pc:${c};color:${ink(c)};` : ''}${ph ? `--ph:${ph}px` : ''}}\n`; }); }); });
  if (css !== nFxCssWas || st.textContent !== css) { st.textContent = css; nFxCssWas = css; }
}

/* --- drawing the answers, the letters and numbers, and the dropdown --- */
let nFxT = 0, nDrop = null;   // nDrop (the open menu): {td, j, q, items, hi, pal}
function nFxSoon() { clearTimeout(nFxT); nFxT = setTimeout(nFxDraw, 90); }
function nFxBg(el) { for (let x = el; x && x !== document.documentElement; x = x.parentElement) { const b = getComputedStyle(x).backgroundColor; if (b && b !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(b)) return b; } return getComputedStyle(document.body).backgroundColor; }
function nFxDraw() {
  let lay = $('nFx'); if (!lay) lay = document.body.appendChild(Object.assign(document.createElement('div'), {id: 'nFx'}));
  if (page !== 'inp' || !nQ || nArch || !$('nEditor') || $('nEdWrap').hidden) { lay.innerHTML = ''; nDropOff(); nInkOver(); return; }
  const r = nQ.getSelection(), [, , here] = r && nQ.getModule('table') ? nQ.getModule('table').getTable(r) : [], hereTd = here && here.domNode;
  let html = '';
  nQ.root.querySelectorAll('table').forEach(tb => {
    const ks = nColKinds(tb); if (ks.some(Boolean) && [...tb.rows].some(r => r.cells[0] && r.cells[0].dataset.row && !nTC()[r.cells[0].dataset.row])) nColKindsSet(tb, ks);   // (new rows join their table's columns)
    const g = nGrid(tb), bg = g.length ? nFxBg(tb) : '';
    g.forEach((row, ri) => row.forEach((td, ci) => {
      const t = nCellText(td); if (t[0] !== '=' || td === hereTd) return;
      let out, bad = false; const money = {on: false};
      try { out = nShowNum(nCalc(t.slice(1), g, ri, ci, new Set([ri + ':' + ci]), money), money.on); } catch (e) { out = '?'; bad = true; }
      const b = td.getBoundingClientRect();
      html += `<div class="nfxv${bad ? ' bad' : ''}" style="left:${b.left + scrollX + 1}px;top:${b.top + scrollY + 1}px;width:${b.width - 2}px;height:${b.height - 2}px;background:${bg}" title="${esc(t)}">${esc(out)}</div>`;
    }));
    if (hereTd && tb.contains(hereTd)) {   // the names of the columns and rows, around the table you're in
      g[0] && g[0].forEach((td, j) => { const b = td.getBoundingClientRect(); html += `<div class="nfxc" style="left:${b.left + scrollX}px;top:${b.top + scrollY - 16}px;width:${b.width}px">${nColName(j)}</div>`; });
      g.forEach((row, i) => { const b = row[0].getBoundingClientRect(); html += `<div class="nfxr" style="left:${b.left + scrollX - 26}px;top:${b.top + scrollY}px;height:${b.height}px">${i + 1}</div>`; });
    }
  });
  lay.innerHTML = html; nFxCss(); nInkOver(); if (nDh) nDhPlace();
  if (nDrop && !nDrop.td.isConnected) nDropOff();
}
/* --- the menu under a dropdown cell: find or add, the choices as pills, a dot for each one's color --- */
const N_PILLS = ['#d9d9d9', '#f6c9c5', '#fbdcb0', '#fdf0b0', '#cdeac0', '#bfe6e2', '#c3dbf7', '#dccff5', '#5f6368', '#b3261e', '#c2610c', '#a07a00', '#2e7d32', '#00796b', '#1a5fb4', '#6b3fa0'];
function nDropOff() { const d = $('nDrop'); if (d) d.remove(); nDrop = null; }
function nDropAll(tb, j) {   // every choice of a column: the ones kept with it, then any others in its cells
  const seen = new Map(nDropO(nColKinds(tb)[j]).map(o => [key(o.v), {...o}])), used = new Set();
  [...tb.rows].slice(1).forEach(r => { const v = nCellText(r.cells[j]), k = key(v); if (!v || v[0] === '=') return; used.add(k); if (!seen.has(k)) seen.set(k, {v, c: ''}); });
  return [...seen.values()].map(o => ({...o, used: used.has(key(o.v))}));
}
function nDropKeep(d, list) { const tb = d.td.closest('table'), ks = [...nColKinds(tb)]; while (ks.length <= d.j) ks.push(''); ks[d.j] = {k: 'drop', o: list.map(o => ({v: o.v, c: o.c || ''}))}; nColKindsSet(tb, ks); }
const nDropTd = td => { const tr = td && td.parentElement, tb = td && td.closest('table'); return !!tb && !td.closest('.ntref') && tb.rows[0] !== tr && nIsDrop(nColKinds(tb)[[...tr.children].indexOf(td)]); };
function nDropOpen(td) {
  if (!nDropTd(td)) return; nDropOff(); nDrop = {td, j: [...td.parentElement.children].indexOf(td), q: '', items: [], hi: -1, pal: null};
  const el = document.body.appendChild(Object.assign(document.createElement('div'), {id: 'nDrop'})), b = td.getBoundingClientRect();
  el.innerHTML = '<input id="nDropQ" placeholder="Find or add" autocomplete="off" spellcheck="false"><div id="nDropL" role="listbox"></div>';
  el.style.minWidth = Math.max(190, b.width) + 'px'; nDropDraw();
  const h = el.offsetHeight, up = b.bottom + h + 8 > innerHeight && b.top > h + 8;
  Object.assign(el.style, {left: Math.max(4, Math.min(b.left, innerWidth - el.offsetWidth - 8)) + scrollX + 'px', top: (up ? b.top - h - 3 : b.bottom + 3) + scrollY + 'px'});
  if (matchMedia('(hover:hover)').matches) $('nDropQ').focus({preventScroll: true});
}
function nDropDraw() {
  const d = nDrop, el = $('nDropL'); if (!d || !el) return; const q = key(d.q.trim()), all1 = nDropAll(d.td.closest('table'), d.j), cur = key(nCellText(d.td));
  d.items = [...(q ? [] : [{v: '', none: true}]), ...all1.filter(o => !q || key(o.v).includes(q)), ...(q && !all1.some(o => key(o.v) === q) ? [{v: d.q.trim(), add: true}] : [])];
  d.hi = Math.min(d.hi, d.items.length - 1); if (q && d.hi < 0) d.hi = 0;
  el.innerHTML = d.items.map((o, i) => { const c = o.c || ''; return `<div class="ndo${i === d.hi ? ' hi' : ''}"><button class="ndp" role="option" aria-selected="${key(o.v) === cur}" data-di="${i}">${o.add ? '<small>Add</small>' : ''}<span class="${c || !o.none ? '' : 'none'}" style="${c ? `background:${c};color:${ink(c)}` : ''}">${esc(o.v) || '&nbsp;'}</span></button>${o.none || o.add ? '' : `${o.used ? '' : `<button class="ndx" data-dx="${i}" title="Remove this choice" aria-label="Remove ${esc(o.v)}">x</button>`}<button class="ndc" data-dc="${i}" title="Color" aria-label="Color of ${esc(o.v)}" style="${c ? `background:${c}` : ''}"></button>`}</div>
    ${d.pal === key(o.v) && !o.none && !o.add ? `<div class="ndpal"><button data-pc="" class="${c ? '' : 'on'} none" title="No color" aria-label="No color"></button>${N_PILLS.map(x => `<button data-pc="${x}" class="${x === c ? 'on' : ''}" style="background:${x}" aria-label="${x}"></button>`).join('')}<label title="Any color"><input type="color" id="nDropC" value="${c || '#888888'}"></label></div>` : ''}`; }).join('');
  const hi = el.querySelector('.hi'); if (hi) hi.scrollIntoView({block: 'nearest'});
}
function nDropColor(c) { const d = nDrop; if (!d) return; nDropKeep(d, nDropAll(d.td.closest('table'), d.j).map(o => key(o.v) === d.pal ? {...o, c} : o)); }
function nDropPick(i) {
  const d = nDrop, o = d && d.items[i]; if (!o) return; const cell = Quill.find(d.td); if (!cell) return nDropOff();
  if (o.add) nDropKeep(d, [...nDropAll(d.td.closest('table'), d.j), {v: o.v, c: ''}]);
  const at = nQ.getIndex(cell), len = cell.length() - 1; nDropOff(); nQ.history.cutoff();
  if (nCellText(d.td) !== o.v) { if (len) nQ.deleteText(at, len, 'user'); if (o.v) nQ.insertText(at, o.v, 'user'); nQ.history.cutoff(); }
  nQ.focus({preventScroll: true}); nQ.setSelection(at + o.v.length, 0, 'user'); nFxSoon();
}
document.addEventListener('mousedown', ev => {
  const m = ev.target.closest && ev.target.closest('#nDrop');
  if (m) { if (ev.target.matches('input') || ev.target.closest('label')) return; ev.preventDefault(); const b = ev.target.closest('button'); if (!b || !nDrop) return; const D = b.dataset;
    if (D.di) return nDropPick(+D.di);
    if (D.dc) { const k = key(nDrop.items[+D.dc].v); nDrop.pal = nDrop.pal === k ? null : k; return nDropDraw(); }
    if (D.dx) { const k = key(nDrop.items[+D.dx].v); nDropKeep(nDrop, nDropAll(nDrop.td.closest('table'), nDrop.j).filter(o => key(o.v) !== k)); return nDropDraw(); }
    if (D.pc != null) { nDropColor(D.pc); nDrop.pal = null; return nDropDraw(); }
    return; }
  const td = !nHist && ev.button === 0 && ev.target.closest && ev.target.closest('#nEditor td'), was = nDrop && nDrop.td; nDropOff(); if (!td || page !== 'inp' || nTD || !nDropTd(td)) return;
  if (ev.clientX > td.getBoundingClientRect().right - 36) { ev.preventDefault(); ev.stopPropagation(); if (was !== td) nDropOpen(td); }   // (the arrow: open, or shut)
}, true);
document.addEventListener('input', ev => { if (!nDrop) return; if (ev.target.id === 'nDropQ') { nDrop.q = ev.target.value; nDrop.hi = -1; nDropDraw(); } else if (ev.target.id === 'nDropC') nDropColor(ev.target.value); });
document.addEventListener('keydown', ev => {
  if (page !== 'inp' || !nQ) return;
  if (!nDrop) { if (ev.altKey && ev.key === 'ArrowDown' && nQ.hasFocus()) { const h = nTblHere(); if (h && nDropTd(h.td)) { ev.preventDefault(); ev.stopImmediatePropagation(); nDropOpen(h.td); } } return; }
  const n = nDrop.items.length;
  if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { nDrop.hi = nDrop.hi < 0 ? (ev.key === 'ArrowDown' ? 0 : n - 1) : (nDrop.hi + (ev.key === 'ArrowDown' ? 1 : n - 1)) % n; nDropDraw(); }
  else if (ev.key === 'Enter') { if (nDrop.hi >= 0) nDropPick(nDrop.hi); }
  else if (ev.key === 'Escape' || ev.key === 'Tab') { nDropOff(); nQ.focus({preventScroll: true}); }
  else return;
  ev.preventDefault(); ev.stopImmediatePropagation();
}, true);

/* --- the table bar's buttons --- */
function nTblHere() { const r = nQ.getSelection(true), tb = nQ.getModule('table'), [t, , c] = tb ? tb.getTable(r) : []; return t && c ? {tb: t.domNode, td: c.domNode} : null; }
function nTotalRow(tbEl) {
  const g = nGrid(tbEl), n = g.length, cols = g[0] ? g[0].length : 0;
  const nums = [...Array(cols)].map((_, j) => g.slice(1).some(r => { const t = nCellText(r[j]); return t && (t[0] === '=' || nNum(t) != null); }));
  nTblEnd(tbEl, 'row');
  const t = tbEl.isConnected ? tbEl : (nTblHere() || {}).tb; if (!t) return;
  for (let j = cols - 1; j >= 0; j--) {   // (right to left: each insert leaves the cells before it where they were)
    const td = t.rows[t.rows.length - 1].cells[j], at = td && nTblCellAt(td); if (at == null) continue;
    const txt = j === 0 && !nums[0] ? 'Total' : nums[j] && n > 1 ? `=SUM(${nColName(j)}2:${nColName(j)}${n})` : '';
    if (txt) nQ.insertText(at, txt, 'user');
  }
  nFxSoon();
}
document.addEventListener('click', ev => {
  const x = ev.target.closest && ev.target.closest('[data-act="ncalc"]'); if (!x || page !== 'inp' || !nQ || nHist) return;
  const h = nTblHere(); if (!h) return;
  if (x.dataset.k === 'drop') {
    const j = [...h.td.parentElement.children].indexOf(h.td), ks = [...nColKinds(h.tb)];
    while (ks.length <= j) ks.push(''); const on = nIsDrop(ks[j]), o = nDropO(ks[j]); ks[j] = o.length ? {k: on ? '' : 'drop', o} : on ? '' : 'drop'; nColKindsSet(h.tb, ks.map(k => k || ''));
    flash(!on ? `Column ${nColName(j)} is a dropdown now` : `Column ${nColName(j)} is an ordinary column again`);
  } else if (x.dataset.k === 'total') nTotalRow(h.tb);
  nQ.focus(); nFxSoon();
});
// (started from nToolsInit, once the editor exists)
function nFxInit() {
  nFxCss();
  nQ.on('editor-change', nFxSoon);
  addEventListener('resize', nFxSoon);
}
