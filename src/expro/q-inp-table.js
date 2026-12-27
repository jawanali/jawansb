/* ===== INP: TABLES KEEP THEIR SHAPE. A cell only comes or goes when you add or delete a row or a column (the table bar, the +
   at a table's edges, Tab in the last cell) or paste more rows than there are. Nothing else can change the grid:
   - Deleting, cutting or typing over a selection that runs across cells empties those cells and leaves them there. (A selection
     that takes in the whole table still deletes the table.)
   - Pasting several lines, or cells copied from a spreadsheet, fills the cells down and across from the one you're in (rows and
     columns are added if there aren't enough). Words already in those cells stay: what's pasted goes after them.
   - Lists, headings, quotes and indents don't apply inside a cell (they used to turn the cell into a line and break the table).
   - Enter goes to the cell below, and from the last row to the line under the table.
   - Undo treats each of those as a step of its own.
   Anything else that would leave a table with uneven rows is taken back on the spot (nTblTorn). --- */
const N_CELLNO = ['list', 'header', 'blockquote', 'code-block', 'indent', 'align', 'direction'];
let nTblOp = 0;   // (more than 0: a row or column is being added or deleted, on purpose)
const nTblAs = fn => { nTblOp++; try { return fn(); } finally { nTblOp--; } };
const nTblShape = doc => { const out = []; let last = null, on = false; doc.ops.forEach(o => { if (typeof o.insert !== 'string') { return; } const id = (o.attributes || {}).table; for (const c of o.insert) if (c === '\n') { if (id) { if (!on) { out.push([]); last = null; } const T = out[out.length - 1]; if (last !== id) T.push(0); T[T.length - 1]++; last = id; on = true; } else on = false; } }); return out; };
const nTblEven = t => t.every(n => n === t[0]);
// deleting from a to b: the stretches that may go, so every cell stays (unless the whole table is in there)
function nTblCuts(doc, a, b) {
  const txt = nDocText({cur: doc.ops}), keep = [];
  nTblSpans(doc).forEach(([s, e]) => {
    if (e <= a || s > b || (a <= s && b >= e)) return;
    for (let k = Math.max(a, s); k < Math.min(b, e); k++) if (txt[k] === '\n') keep.push(k);
    if (a < s && s - 1 < b && a > txt.lastIndexOf('\n', s - 2) + 1) keep.push(s - 1);   // (words before the table never slide into its first cell)
  });
  if (!keep.length) return null;
  const out = []; let at = a; [...new Set(keep)].sort((x, y) => x - y).forEach(k => { if (k > at) out.push([at, k]); at = k + 1; }); if (b > at) out.push([at, b]); return out;
}
const nCellAt = i => { const [line] = nQ.getLine(i); return line && line.statics && line.statics.blotName === 'table' ? line : null; };
const nCellIn = (i, len) => nQ.getLines(i, Math.max(1, len || 0)).some(l => l.statics.blotName === 'table');

function nTblGuard() {   // (once, when the editor is made)
  const q = nQ, H = q.history, D = nDelta(), own = {}; ['deleteText', 'updateContents', 'formatLine', 'format', 'removeFormat'].forEach(k => { own[k] = q[k].bind(q); });
  const free = src => src !== 'user' || nTblOp || H.ignoreChange;
  q.deleteText = (i, n, src) => {
    if (i && typeof i === 'object') { src = n; n = i.length; i = i.index; }
    const cuts = free(src) ? null : nTblCuts(q.getContents(), i, i + n); if (!cuts) return own.deleteText(i, n, src);
    if (!cuts.length) return new D(); let d = new D(), at = 0; cuts.forEach(([a, b]) => { d = d.retain(a - at).delete(b - a); at = b; }); return own.updateContents(d, src);
  };
  q.updateContents = (delta, src) => {
    if (free(src) || !q.root.querySelector(':scope > table')) return own.updateContents(delta, src);
    const doc = q.getContents(), spans = nTblSpans(doc); let d = new D(), p = 0; const ops = (delta.ops || delta);
    ops.forEach(o => {
      if (o.delete != null) { const cuts = nTblCuts(doc, p, p + o.delete); if (!cuts) d = d.delete(o.delete); else { let at = p; cuts.forEach(([a, b]) => { d = d.retain(a - at).delete(b - a); at = b; }); d = d.retain(p + o.delete - at); } p += o.delete; return; }
      if (o.retain != null) { d.push(o); p += typeof o.retain === 'number' ? o.retain : 1; return; }
      if (!spans.some(([s, e]) => s <= p && p < e)) { d.push(o); return; }   // (outside every table)
      const a = {...(o.attributes || {})}; N_CELLNO.forEach(k => delete a[k]); const at = Object.keys(a).length ? a : undefined;
      if (typeof o.insert === 'string') { const s = o.insert.replace(/\s*\n\s*/g, ' '); if (s) d = d.insert(s, at); }
      else if (nPic(o)) d = d.insert(o.insert, at);   // (pictures and drawings fit in a cell; nothing else that isn't words does)
    });
    return own.updateContents(d.chop(), src);
  };
  q.formatLine = (i, n, f, v, src) => {
    const many = f && typeof f === 'object', s = many ? v : src, F = many ? f : {[f]: v};
    if (free(s) || !Object.keys(F).some(k => N_CELLNO.includes(k)) || !nCellIn(i, n)) return own.formatLine(i, n, f, v, src);
    const rest = Object.fromEntries(Object.entries(F).filter(([k]) => !N_CELLNO.includes(k))); let last;
    q.getLines(i, Math.max(1, n)).forEach(l => { const cell = l.statics.blotName === 'table', g = cell ? rest : F; if (Object.keys(g).length) last = own.formatLine(q.getIndex(l), 1, g, s); }); return last || new D();
  };
  q.format = (name, v, src) => { const r = N_CELLNO.includes(name) && !free(src) && q.getSelection(true); return r && nCellIn(r.index, r.length) ? q.formatLine(r.index, r.length, name, v, src) : own.format(name, v, src); };
  q.removeFormat = (i, n, src) => !free(src) && nCellIn(i, n) ? q.formatText(i, n, Object.fromEntries(['bold', 'italic', 'underline', 'strike', 'link', 'color', 'background', 'font', 'size', 'script', 'code'].map(k => [k, null])), src) : own.removeFormat(i, n, src);
  // rows and columns, on purpose: each is a step of its own for undo, and the columns' widths and dropdowns move along with them
  const T = q.getModule('table');
  ['insertRow', 'insertColumn', 'deleteRow', 'deleteColumn', 'deleteTable', 'insertTable'].forEach(k => { const f = T[k].bind(T);
    T[k] = (...a) => { H.cutoff(); const [t, , c] = T.getTable(), el = t && t.domNode, j = c ? c.cellOffset() : -1; if (el && /Column/.test(k)) nTblMeta(el, k === 'insertColumn' ? j + a[0] : j, k === 'insertColumn');
      try { return nTblAs(() => f(...a)); } finally { H.cutoff(); } }; });
  q.root.addEventListener('paste', nTblPaste, true);
  q.root.addEventListener('keydown', ev => {
    if (ev.key !== 'Enter' || ev.shiftKey || ev.metaKey || ev.ctrlKey || ev.altKey || ev.isComposing || nHist) return;
    const r = q.getSelection(), [t, row, c, off] = r ? T.getTable(r) : []; if (!t || !c) return;
    ev.preventDefault(); ev.stopImmediatePropagation();
    if (!r.length && !off && !c.prev && !row.prev && !q.getIndex(t)) { own.updateContents(new D().insert('\n'), 'user'); q.setSelection(0, 0, 'user'); return; }   // (a table at the very top: a line above it)
    const down = row.next && row.next.children.at(c.cellOffset()); let i = down ? q.getIndex(down) + down.length() - 1 : q.getIndex(t) + t.length();
    if (i >= q.getLength()) { i = q.getLength() - 1; } q.setSelection(i, 0, 'user');
  }, true);
}
// a change (not on purpose) that leaves a table with uneven rows: taken back, so nothing of it is saved. true: it was
function nTblTorn(d, old) {
  if (nTblOp || nQ.history.ignoreChange || !nQ.root.querySelector(':scope > table')) return false;
  const now = nTblShape(nQ.getContents()), was = nTblShape(old), had = was.map(nJ);
  if (now.every(t => nTblEven(t) || had.includes(nJ(t))) && now.length >= was.length) return false;
  if (now.length < was.length && now.every(t => had.includes(nJ(t)))) return false;   // (a whole table deleted)
  nQ.updateContents(d.invert(old), 'silent'); nQ.history.clear(); console.warn('INP: a change that would have broken a table was not made'); return true;
}
/* --- widths and dropdowns (kept under every row id: q-inp.js, q-inp-calc.js) move with their columns, and undo brings them back --- */
const nTblWas = new Map();   // "row id|how many columns" -> {w, c}
const nTblIds = el => [...el.rows].map(r => r.cells[0] && r.cells[0].dataset.row).filter(Boolean);
function nTblMetaKeep(el, n) { const t = nTW(), c = nTC(); nTblIds(el).forEach(id => nTblWas.set(id + '|' + n, {w: t.w[id], c: c[id]})); }
const nTblMetaDrop = el => { const n = el.rows[0] ? el.rows[0].cells.length : 0; nTblIds(el).forEach(id => nTblWas.delete(id + '|' + n)); };   // (they were changed by hand since)
function nTblMeta(el, j, add) {
  const n = el.rows[0].cells.length, t = nTW(), c = nTC(), ids = nTblIds(el), id = ids.find(x => t.w[x] || c[x]); if (!id) return; nTblMetaKeep(el, n);
  const put = (l, v) => { if (!l) return l; const x = [...l]; if (add) { while (x.length < j) x.push(v); x.splice(j, 0, v); } else x.splice(j, 1); return x; };
  let w = put(t.w[id], 100 / (n + 1)); if (w) { const sum = w.reduce((a, b) => a + b, 0) || 1; w = w.map(x => x / sum * 100); } const k = put(c[id], '');
  ids.forEach(x => { if (w && w.length) t.w[x] = w; if (k && k.some(Boolean)) c[x] = k; else delete c[x]; nTblWas.set(x + '|' + (n + (add ? 1 : -1)), {w, c: k}); });
  nDirty = true; nSoon(); nTblCss(); nFxCss();
}
function nTblMetaUndo() {   // (after an undo or redo)
  const t = nTW(), c = nTC(); let ch = false;
  nQ.root.querySelectorAll(':scope > table').forEach(el => { const n = el.rows[0].cells.length; nTblIds(el).forEach(id => { const m = nTblWas.get(id + '|' + n); if (!m || (nJ(m.w) === nJ(t.w[id]) && nJ(m.c) === nJ(c[id]))) return; ch = true; m.w ? t.w[id] = m.w : delete t.w[id]; m.c && m.c.some(Boolean) ? c[id] = m.c : delete c[id]; }); });
  if (ch) { nDirty = true; nSoon(); nTblCss(); nFxCss(); }
}
/* --- pasting into a table --- */
function nTblGridOf(cd) {   // what's on the clipboard, as rows of cells
  const html = cd.getData('text/html');
  if (/<table/i.test(html)) { const t = new DOMParser().parseFromString(html, 'text/html').querySelector('table'), g = t ? [...t.rows].map(r => [...r.cells].map(c => c.textContent.replace(/\s+/g, ' ').trim())) : []; if (g.length) return g; }
  return cd.getData('text/plain').replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n').map(l => l.split('\t').map(x => x.trim()));
}
function nTblPaste(ev) {
  const cd = ev.clipboardData, r = nQ.getSelection(); if (!cd || !r || nHist) return; const T = nQ.getModule('table'), [t, row, c] = T.getTable(r); if (!t || !c) return;
  let g = nTblGridOf(cd); if (!/<table/i.test(cd.getData('text/html')) && !g.some(l => l.length > 1)) g = g.filter(l => l[0]);   // (blank lines between paragraphs aren't cells)
  if (g.length < 2 && (g[0] || []).length < 2) return;   // (a few words: pasted as anywhere)
  ev.preventDefault(); ev.stopImmediatePropagation(); if (r.length) nQ.deleteText(r.index, r.length, 'user');
  const r0 = row.rowOffset(), c0 = c.cellOffset(), el = t.domNode, wide = Math.max(...g.map(l => l.length)), end = (a, b) => nTblCellAt(el.rows[a].cells[b]); nQ.history.cutoff();
  while (el.rows.length < r0 + g.length) { nQ.setSelection(end(el.rows.length - 1, 0), 0, 'silent'); T.insertRowBelow(); }
  while (el.rows[0].cells.length < c0 + wide) { nQ.setSelection(end(0, el.rows[0].cells.length - 1), 0, 'silent'); T.insertColumnRight(); }
  let last = null; for (let i = g.length - 1; i >= 0; i--) for (let j = g[i].length - 1; j >= 0; j--) { const s = g[i][j]; if (!s) continue; const td = el.rows[r0 + i].cells[c0 + j], had = nCellText(td); nQ.insertText(end(r0 + i, c0 + j), (had ? ' ' : '') + s, 'user'); last = last || td; }
  nQ.history.cutoff(); if (last && last.isConnected) nQ.setSelection(nTblCellAt(last), 0, 'user'); nToolsNow();
}
// a passage's mark going on is not a step of its own for undo: it goes with the change that made it
{
  const H = Quill.import('modules/history'), undo = H.prototype.undo, marks = d => d.ops.every(o => o.retain != null && (!o.attributes || Object.keys(o.attributes).every(k => k === 'snip')));
  if (!H.nMarks) { H.nMarks = true; H.prototype.undo = function () { const S = this.stack.undo; while (S.length > 1 && marks(S[S.length - 1].delta)) { const b = S.pop(), a = S.pop(); S.push({delta: b.delta.compose(a.delta), range: a.range}); } return undo.call(this); }; }
}
