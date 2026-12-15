/* ===== INP: TABLES THAT COUNT (V0.0.8). The writing in a table never changes behind your back: a formula is just the text you
   typed in its cell, and its answer is drawn over the cell (click the cell to see and change the formula).
   - FORMULAS: start a cell with =. Cells are named like a spreadsheet's: columns A, B, C..., rows 1, 2, 3... (the letters and
     numbers show around a table while you're in it). =B2*3, =(B2+C2)/2, =SUM(B2:B9), =SUM(B:B) (the whole column but itself),
     =AVERAGE(...), =MIN, =MAX, =COUNT, =ROUND(x, 2), =ABS. Numbers may have $, commas and %; a formula that uses money shows money.
     A formula can use other formulas. Something it can't work out shows "?".
   - DROPDOWN COLUMNS: in a table, "Dropdown column" (on the table bar) makes the column you're in one. Its cells offer every
     value already used in that column (the first row is its heading): up/down and Enter, or a click. Something new you type
     joins the list. Click it again to make it an ordinary column.
   - TOTAL ROW: adds a row at the bottom with =SUM for every column that has numbers.
   Kept with the table sizes on the Dochub: tbl.c = {row id: [kind per column, 'drop' or '']} (under every row id of the table). --- */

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
function nColKindsSet(tb, kinds) { const c = nTC(); [...tb.rows].forEach(r => { const id = r.cells[0] && r.cells[0].dataset.row; if (id) { if (kinds.some(Boolean)) c[id] = kinds; else delete c[id]; } }); nDirty = true; nSoon(); nFxCss(); }
function nFxCss() {   // a faint mark on dropdown columns' cells (a style sheet: the writing itself never changes)
  const st = $('nFxCss') || document.head.appendChild(Object.assign(document.createElement('style'), {id: 'nFxCss'}));
  let css = ''; Object.entries(nTC()).forEach(([id, ks]) => ks.forEach((k, j) => { if (k === 'drop') css += `#nEditor tr:not(:first-child)>td[data-row="${CSS.escape(id)}"]:nth-child(${j + 1}){background-image:linear-gradient(135deg,transparent calc(100% - 9px),rgba(160,160,160,.35) calc(100% - 9px))}`; }));
  st.textContent = css;
}

/* --- drawing the answers, the letters and numbers, and the dropdown --- */
let nFxT = 0, nDrop = null;   // nDrop: {td, items, hi}
function nFxSoon() { clearTimeout(nFxT); nFxT = setTimeout(nFxDraw, 90); }
function nFxBg(el) { for (let x = el; x && x !== document.documentElement; x = x.parentElement) { const b = getComputedStyle(x).backgroundColor; if (b && b !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(b)) return b; } return getComputedStyle(document.body).backgroundColor; }
function nFxDraw() {
  let lay = $('nFx'); if (!lay) lay = document.body.appendChild(Object.assign(document.createElement('div'), {id: 'nFx'}));
  if (page !== 'inp' || !nQ || nArch || !$('nEditor') || $('nEdWrap').hidden) { lay.innerHTML = ''; nDropOff(); return; }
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
  lay.innerHTML = html;
  nDropCheck(hereTd);
}
function nDropOff() { const d = $('nDrop'); if (d) d.remove(); nDrop = null; }
function nDropCheck(td) {
  if (!td) return nDropOff();
  const tr = td.parentElement, tb = td.closest('table'), j = [...tr.children].indexOf(td), ri = [...tb.rows].indexOf(tr);
  if (ri < 1 || nColKinds(tb)[j] !== 'drop') return nDropOff();
  const cur = nCellText(td), seen = new Map();
  [...tb.rows].slice(1).forEach(r => { const c = r.cells[j]; if (!c || c === td) return; const v = nCellText(c); if (v && v[0] !== '=' && !seen.has(key(v))) seen.set(key(v), v); });
  const k = key(cur), items = [...seen.values()].filter(v => !k || key(v).includes(k) && key(v) !== k).sort((a, b) => a.localeCompare(b));
  if (!items.length) return nDropOff();
  const keep = nDrop && nDrop.td === td ? nDrop.hi : -1;
  nDrop = {td, items, hi: Math.min(keep, items.length - 1)};
  let el = $('nDrop'); if (!el) { el = document.body.appendChild(Object.assign(document.createElement('div'), {id: 'nDrop'})); el.addEventListener('mousedown', ev => { ev.preventDefault(); const b = ev.target.closest('[data-di]'); if (b) nDropPick(+b.dataset.di); }); }
  const b = td.getBoundingClientRect();
  Object.assign(el.style, {left: b.left + scrollX + 'px', top: b.bottom + scrollY + 2 + 'px', minWidth: Math.max(140, b.width) + 'px'});
  el.innerHTML = nDrop.items.map((v, i) => `<button data-di="${i}" class="${i === nDrop.hi ? 'hi' : ''}">${esc(v)}</button>`).join('');
}
function nDropPick(i) {
  const d = nDrop; if (!d || !d.items[i]) return;
  const cell = Quill.find(d.td); if (!cell) return;
  const at = nQ.getIndex(cell), len = nCellText(d.td).length;
  nQ.deleteText(at, len, 'user'); nQ.insertText(at, d.items[i], 'user'); nQ.setSelection(at + d.items[i].length, 0, 'user');
  nDropOff();
}
function nDropKey(ev) {   // (before the editor's own keys)
  if (!nDrop) return;
  if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); ev.stopImmediatePropagation(); const n = nDrop.items.length; nDrop.hi = nDrop.hi < 0 ? (ev.key === 'ArrowDown' ? 0 : n - 1) : (nDrop.hi + (ev.key === 'ArrowDown' ? 1 : n - 1)) % n; nDropCheck(nDrop.td); }
  else if (ev.key === 'Enter' && !ev.shiftKey && nDrop.hi >= 0) { ev.preventDefault(); ev.stopImmediatePropagation(); nDropPick(nDrop.hi); }
  else if (ev.key === 'Escape') { ev.stopImmediatePropagation(); nDropOff(); }
}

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
    while (ks.length <= j) ks.push(''); ks[j] = ks[j] === 'drop' ? '' : 'drop'; nColKindsSet(h.tb, ks.map(k => k || ''));
    flash(ks[j] ? `Column ${nColName(j)} is a dropdown now` : `Column ${nColName(j)} is an ordinary column again`);
  } else if (x.dataset.k === 'total') nTotalRow(h.tb);
  nQ.focus(); nFxSoon();
});
// (started from nToolsInit, once the editor exists)
function nFxInit() {
  nFxCss();
  nQ.on('editor-change', nFxSoon);
  nQ.root.addEventListener('keydown', nDropKey, true);
  addEventListener('resize', nFxSoon);
}
