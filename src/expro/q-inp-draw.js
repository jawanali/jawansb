/* ===== INP: DRAWING. The pencil on the bar puts a small white canvas where you are (in a table cell too) and you draw on it.
   - A canvas is a thing on the page: drag it anywhere (between lines, into a cell, onto a tag here or in the sidebar, to the page
     beside this one), pull its corner to resize it, double-click it (or press Draw) to draw on it again, Backspace to take it out.
   - PICTURES you paste, drop or pick become the same kind of thing, with the picture as the paper: Draw marks them up. The
     eraser only rubs out ink, never the picture.
   - The page holds only {ndraw: {id}} where it sits. The drawing is a row of its own (kind 'draw'): {w, h (its own units), sw (how
     wide it shows), ink: [{c: color, s: thickness, e: eraser, p: [x, y, x, y...]}], pic: 'im-...'}. The picture itself is kept on
     your site beside the voice memos (/api/inp/audio), and on this device until it's there.
   - Pictures put in the writing before this (kept inside the text) stay exactly as they are: marking one up only adds a mark
     naming its drawing (the ink attribute), and the ink is laid over it.
   Ink is kept on this device from the moment you lift the pen until the site has it. --- */
const nPic = o => !!(o && o.insert && (o.insert.ndraw || o.insert.image));   // (a picture or a drawing)
{
  const P = Quill.import('parchment');
  class NDraw extends P.EmbedBlot {
    static create(v) { const n = super.create(); n.dataset.id = v && typeof v === 'object' ? v.id : v; n.setAttribute('draggable', 'false'); n.alt = 'Drawing'; nDrawPaint(n); return n; }
    static value(n) { return {id: n.dataset.id}; }
  }
  NDraw.blotName = 'ndraw'; NDraw.tagName = 'IMG'; NDraw.className = 'ndraw';
  Quill.register(NDraw, true);
  Quill.register(new P.Attributor('ink', 'data-ink', {scope: P.Scope.INLINE}), true);
}

/* --- keeping it --- */
const nInk = new Map();   // drawings the site doesn't have yet: id -> {row, v}
const nInkRow = id => (nInk.get(id) || {}).row || all.find(x => x.id === id && x.kind === 'draw');
const nInkKeep = () => { try { nInk.size ? localStorage.setItem('nInk', JSON.stringify([...nInk.values()].map(x => x.row))) : localStorage.removeItem('nInk'); } catch (e) {} };
function nInkPut(row) {
  row.at = Date.now(); const i = all.findIndex(x => x.id === row.id); if (i < 0) all.push(row); else all[i] = {...row, rev: all[i].rev};
  nInk.set(row.id, {row, v: ((nInk.get(row.id) || {}).v || 0) + 1}); nInkKeep(); nSoon(); nDrawSee(row.id);
}
const nInkRows = () => [...nInk].map(([id, x]) => ({v: x.v, row: {...x.row, rev: (all.find(r => r.id === id) || {}).rev}}));
const nInkDone = sent => { sent.forEach(s => { const x = nInk.get(s.row.id); if (x && x.v === s.v) nInk.delete(s.row.id); }); nInkKeep(); };
function nInkBack() {   // (a page that closed before its last ink was saved)
  let l = []; try { l = JSON.parse(localStorage.getItem('nInk') || '[]'); } catch (e) {}
  l.forEach(r => { if (!r || !r.id) return; const i = all.findIndex(x => x.id === r.id); if (i >= 0 && (all[i].at || 0) >= (r.at || 0)) return; if (i < 0) all.push(r); else all[i] = {...r, rev: all[i].rev}; nInk.set(r.id, {row: r, v: 1}); });
  if (nInk.size) nSoon(true); nPicUp();
}

/* --- the pictures themselves --- */
let nPicQ = []; try { nPicQ = JSON.parse(localStorage.getItem('nPicQ') || '[]'); } catch (e) {}
const nPicKeep = () => { try { nPicQ.length ? localStorage.setItem('nPicQ', JSON.stringify(nPicQ)) : localStorage.removeItem('nPicQ'); } catch (e) {} };
let nPicBusy = false, nPicT = 0;
async function nPicUp() {   // send the ones waiting on this device, one at a time
  if (nPicBusy || !nPicQ.length || offline) return; nPicBusy = true; let bad = false;
  for (const id of [...nPicQ]) {
    try { const b = await offGet('im:' + id); if (b) { const r = await fetch('/api/inp/audio?id=' + id, {method: 'POST', headers: {...await nAuth(), 'content-type': b.type || 'image/jpeg'}, body: b}); if (!r.ok) throw new Error(r.status); }
      nPicQ = nPicQ.filter(x => x !== id); nPicKeep(); if (b) offDel('im:' + id); nInfo(); } catch (e) { bad = true; console.warn('INP: a picture is still only on this device', e); } }
  nPicBusy = false; if (bad) { clearTimeout(nPicT); nPicT = setTimeout(nPicUp, 30000); } else if (nPicQ.length) nPicUp();
}
const nImgOf = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
const nPics = new Map();   // id -> the picture, ready to draw
function nPicImg(id) {
  if (!nPics.has(id)) nPics.set(id, (async () => { let b = await offGet('im:' + id); if (!b) { const r = await fetch('/api/inp/audio?id=' + id, {headers: await nAuth()}); if (!r.ok) throw new Error(r.status); b = await r.blob(); } return nImgOf(URL.createObjectURL(b)); })().catch(e => { nPics.delete(id); return null; }));
  return nPics.get(id);
}
async function nPicFit(b) {   // very big pictures are made smaller (2000 across at most)
  const url = URL.createObjectURL(b), i = await nImgOf(url), W = i.naturalWidth || 600, H = i.naturalHeight || 400, k = Math.min(1, 2000 / Math.max(W, H));
  if (k === 1 && b.size < 3e6) return {b, w: W, h: H};
  const c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
  const png = /png|gif|webp|svg/.test(b.type), out = await new Promise(ok => c.toBlob(ok, png && b.size < 8e6 ? 'image/png' : 'image/jpeg', .9)); return {b: out || b, w: c.width, h: c.height};
}
function nPicOf(src) {   // a picture (a file, or a data: address) as something to put in the writing, at once
  const row = {id: qId('dw'), kind: 'draw', is_public: false, created: new Date().toISOString(), w: 600, h: 400, sw: 600, ink: [], pic: qId('im')}; nInkPut(row);
  (async () => { try {
    const f = await nPicFit(typeof src === 'string' ? await (await fetch(src)).blob() : src); await offPut('im:' + row.pic, f.b); nPicQ.push(row.pic); nPicKeep(); nPics.delete(row.pic);
    nInkPut({...nInkRow(row.id), w: f.w, h: f.h, sw: Math.min(f.w, 640)}); nPicUp();
  } catch (e) { flash('That picture could not be read'); } })();
  return {ndraw: {id: row.id}};
}
const nPicFiles = l => [...(l || [])].filter(f => /^image\//.test(f.type));

/* --- drawing it --- */
function nInkLine(g, st, k) {   // one stroke
  const p = st.p; g.globalCompositeOperation = st.e ? 'destination-out' : 'source-over'; g.strokeStyle = g.fillStyle = st.e ? '#000' : st.c; g.lineWidth = Math.max(.6, st.s * k); g.lineCap = g.lineJoin = 'round'; g.beginPath();
  if (p.length < 4) { g.arc(p[0] * k, p[1] * k, Math.max(.4, st.s * k / 2), 0, 7); g.fill(); return; }
  g.moveTo(p[0] * k, p[1] * k); for (let i = 2; i < p.length - 2; i += 2) g.quadraticCurveTo(p[i] * k, p[i + 1] * k, (p[i] + p[i + 2]) / 2 * k, (p[i + 1] + p[i + 3]) / 2 * k);
  g.lineTo(p[p.length - 2] * k, p[p.length - 1] * k); g.stroke();
}
function nInkAll(c, r, k) { const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); (r.ink || []).forEach(s => nInkLine(g, s, k)); g.globalCompositeOperation = 'source-over'; }
const nDrawPix = new Map();   // id -> {at, url, busy}: each drawing as a picture for the page
async function nDrawMake(r) {
  const over = r.over, k = over || r.pic ? Math.min(1, 2000 / Math.max(r.w, r.h)) : Math.min(3, 2000 / Math.max(r.w, r.h)), mk = () => Object.assign(document.createElement('canvas'), {width: Math.round(r.w * k), height: Math.round(r.h * k)});
  const ink = mk(); nInkAll(ink, r, k); let c = ink, ok = true;
  if (!over) { c = mk(); const g = c.getContext('2d'); if (r.pic) { const i = await nPicImg(r.pic); if (i) g.drawImage(i, 0, 0, c.width, c.height); else { ok = false; g.fillStyle = '#777'; g.fillRect(0, 0, c.width, c.height); } } else { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); } g.drawImage(ink, 0, 0); }
  return {ok, url: URL.createObjectURL(await new Promise(d => c.toBlob(d, 'image/png')))};
}
const nDrawNodes = id => document.querySelectorAll(`img.ndraw[data-id="${CSS.escape(id)}"]`);
function nDrawPut(n, r) { n.style.width = (r.sw || r.w) + 'px'; n.style.aspectRatio = `${r.w} / ${r.h}`; const x = nDrawPix.get(r.id); if (x && x.url && n.getAttribute('src') !== x.url) n.src = x.url; }
function nDrawPaint(n) { const r = nInkRow(n.dataset.id); if (!r) { n.classList.add('none'); return; } n.classList.remove('none'); nDrawPut(n, r); nDrawSee(r.id); }
async function nDrawSee(id) {   // (drawn again only when it changed)
  const r = nInkRow(id); if (!r) return; const x = nDrawPix.get(id) || {}; nDrawPix.set(id, x); nDrawNodes(id).forEach(n => { n.classList.remove('none'); nDrawPut(n, r); });
  if (x.at === r.at && x.url || x.busy) return; x.busy = true; let m = null; try { m = await nDrawMake(r); } catch (e) {} x.busy = false; if (!m) return;
  const old = x.url; x.url = m.url; x.at = r.at; if (old) setTimeout(() => URL.revokeObjectURL(old), 8000); if (!m.ok) setTimeout(() => { x.at = 0; nDrawSee(id); }, 5000);
  const now = nInkRow(id); nDrawNodes(id).forEach(n => nDrawPut(n, now)); nInkOver(); nFxSoon(); if (now.at !== r.at) nDrawSee(id);
}
const nDrawAll = () => document.querySelectorAll('img.ndraw').forEach(nDrawPaint);
// ink over the pictures that were in the writing before
function nInkOver() {
  let L = $('nInkL'); const ims = page === 'inp' && nQ && $('nEditor') && !$('nEdWrap').hidden ? nQ.root.querySelectorAll('[data-ink] img') : []; if (!ims.length) { if (L) L.innerHTML = ''; return; }
  L = L || document.body.appendChild(Object.assign(document.createElement('div'), {id: 'nInkL'}));
  const h = [...ims].map(i => { const id = i.closest('[data-ink]').dataset.ink, r = nInkRow(id), x = nDrawPix.get(id), b = i.getBoundingClientRect(); if (!r) return ''; if (!x || x.at !== r.at) nDrawSee(id); return x && x.url ? `<img src="${x.url}" style="left:${b.left + scrollX}px;top:${b.top + scrollY}px;width:${b.width}px;height:${b.height}px">` : ''; }).join('');
  if (L.dataset.h !== h) { L.innerHTML = h; L.dataset.h = h; }
}

/* --- the pen --- */
const N_INKS = ['#111111', '#e02b20', '#f08c00', '#f5d000', '#2f9e44', '#1c7ed6', '#7a3fd0', '#ffffff'];
let nPen = {c: '#111111', s: 4, es: 22}; try { nPen = {...nPen, ...JSON.parse(localStorage.getItem('nPen') || '{}')}; } catch (e) {}
let nDw = null;   // drawing right now: {id, row, node, e (eraser), k, st, redo}
const nDrawRo = () => offline || nHist || nArch;
function nDrawBar() {
  const d = nDw, v = d.e ? nPen.es : nPen.s, b = (a, on, l, h) => `<button data-dw="${a}" class="${on ? 'on' : ''}" title="${l}" aria-label="${l}"${on === null ? ' disabled' : ''}>${h}</button>`;
  $('nDwB').innerHTML = b('pen', !d.e, 'Pen', N_ICON.draw) + b('rub', d.e, 'Eraser', '<svg width="17" height="17" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"><path d="M6 13.5h8M2.2 10.2l6.9-6.9a1.2 1.2 0 011.7 0l2.4 2.4a1.2 1.2 0 010 1.7l-6.1 6.1H4.9l-2.7-2.6a.5.5 0 010-.7zM5.6 6.8l4.1 4.1"/></svg>')
    + `<i></i>${N_INKS.map(c => `<button class="ndwc${!d.e && nPen.c === c ? ' on' : ''}" data-dw="c" data-v="${c}" style="background:${c}" aria-label="Color ${c}"></button>`).join('')}<label class="ndwc any${!d.e && !N_INKS.includes(nPen.c) ? ' on' : ''}" title="Any color"><input type="color" id="nDwC" value="${nPen.c}"></label>
    <i></i><input type="range" id="nDwS" min="1" max="${d.e ? 80 : 40}" value="${v}" aria-label="Thickness" title="Thickness"><span class="ndwd"><b style="width:${Math.min(26, v)}px;height:${Math.min(26, v)}px;background:${d.e ? 'none' : nPen.c}"></b></span>
    <i></i>${b('undo', d.row.ink.length ? false : null, 'Undo', '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M5.5 2.5L2.5 5.5l3 3M3 5.5h6a4 4 0 010 8H6"/></svg>')}${b('redo', d.redo.length ? false : null, 'Redo', '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M10.5 2.5l3 3-3 3M13 5.5H7a4 4 0 000 8h3"/></svg>')}${b('done', false, 'Done', 'Done')}`;
}
const nPenKeep = () => { try { localStorage.setItem('nPen', JSON.stringify(nPen)); } catch (e) {} };
async function nDrawOpen(node) {
  if (nDrawRo()) return; nDrawShut(); nDhOff(); nDropOff(); const own = node.classList.contains('ndraw'), mark = !own && node.closest('[data-ink]');
  let row = own ? nInkRow(node.dataset.id) : mark && nInkRow(mark.dataset.ink); if (own && !row) return;
  if (!row) { if (!node.naturalWidth) return; row = {id: qId('dw'), kind: 'draw', over: true, is_public: false, created: new Date().toISOString(), w: node.naturalWidth, h: node.naturalHeight, ink: []}; }
  const pic = own ? row.pic && await nPicImg(row.pic) : node; if (own && row.pic && !pic) return flash('That picture has not loaded yet'); if (!node.isConnected) return;
  node.scrollIntoView({block: 'nearest'}); const b = node.getBoundingClientRect(), W = Math.min(innerWidth - 24, (innerHeight - 150) * row.w / row.h, Math.max(b.width, 460)), H = W * row.h / row.w;
  const el = document.body.appendChild(Object.assign(document.createElement('div'), {id: 'nDw'})), dpr = Math.min(3, devicePixelRatio || 1); el.innerHTML = `<div id="nDwB"></div><div id="nDwP" style="width:${W}px;height:${H}px"><canvas></canvas><canvas></canvas><div id="nDwR" hidden></div></div>`;
  const [bg, cv] = el.querySelectorAll('canvas'); [bg, cv].forEach(c => { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }); const g = bg.getContext('2d'); if (pic) g.drawImage(pic, 0, 0, bg.width, bg.height); else { g.fillStyle = '#fff'; g.fillRect(0, 0, bg.width, bg.height); }
  if (pic && nPen.c === '#111111' && !row.ink.length) nPen.c = '#e02b20';
  nDw = {id: row.id, row: {...row, ink: [...(row.ink || [])]}, node, own, e: false, k: cv.width / row.w, u: row.w / W, cv, redo: [], st: null}; nInkAll(cv, nDw.row, nDw.k); nDrawBar();
  const bh = $('nDwB').offsetHeight + 8; el.style.left = Math.max(8, Math.min(innerWidth - Math.max(W, el.offsetWidth) - 8, b.left + b.width / 2 - W / 2)) + scrollX + 'px';
  el.style.top = Math.max(64 + ($('nTools') ? 40 : 0), Math.min(innerHeight - H - bh - 10, b.top - bh)) + scrollY + 'px'; if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
}
function nDrawShut() { if (!nDw) return; if (nDw.st) nDrawUp(); const d = nDw; nDw = null; const el = $('nDw'); if (el) el.remove(); nDrawSee(d.id); }
function nDrawSave() {   // after each stroke (an old picture gets its mark with its first one)
  const d = nDw; nInkPut({...(nInkRow(d.id) || {}), ...d.row, sw: (nInkRow(d.id) || d.row).sw});
  if (!d.own && !d.node.closest('[data-ink]') && d.node.isConnected) { const at = nQ.getIndex(Quill.find(d.node)); nQ.formatText(at, 1, 'ink', d.id, 'user'); const n = nQ.getLeaf(at + 1)[0]; if (n && n.domNode.tagName === 'IMG') d.node = n.domNode; nInkOver(); }
}
const nDrawXY = ev => { const b = nDw.cv.getBoundingClientRect(); return [Math.round((ev.clientX - b.left) * nDw.u * 10) / 10, Math.round((ev.clientY - b.top) * nDw.u * 10) / 10]; };
function nDrawRing(ev) { const r = $('nDwR'); if (!r) return; const b = nDw.cv.getBoundingClientRect(), v = Math.max(3, nDw.e ? nPen.es : nPen.s); r.hidden = ev.pointerType === 'touch'; Object.assign(r.style, {width: v + 'px', height: v + 'px', left: ev.clientX - b.left - v / 2 + 'px', top: ev.clientY - b.top - v / 2 + 'px'}); }
function nDrawUp() {
  const d = nDw, st = d && d.st; if (!st) return; d.st = null; d.row.ink.push(st); d.redo = []; nInkAll(d.cv, d.row, d.k); nDrawSave(); nDrawBar();
}
document.addEventListener('pointerdown', ev => {
  if (!nDw) return; const c = ev.target.closest && ev.target.closest('#nDw'); if (!c) { ev.preventDefault(); ev.stopPropagation(); return nDrawShut(); }
  if (!ev.target.closest('#nDwP') || ev.button !== 0 || nDw.st) return; ev.preventDefault(); try { nDw.cv.setPointerCapture(ev.pointerId); } catch (e) {}
  nDw.st = {c: nPen.c, s: Math.round((nDw.e ? nPen.es : nPen.s) * nDw.u * 10) / 10, ...(nDw.e ? {e: 1} : {}), p: nDrawXY(ev)}; nDw.pid = ev.pointerId; nInkLine(nDw.cv.getContext('2d'), nDw.st, nDw.k);
}, true);
document.addEventListener('pointermove', ev => {
  if (!nDw) return; if (ev.target.closest && ev.target.closest('#nDwP')) nDrawRing(ev); else if ($('nDwR')) $('nDwR').hidden = true;
  const st = nDw.st; if (!st || ev.pointerId !== nDw.pid) return; const g = nDw.cv.getContext('2d'), p = st.p, more = ev.getCoalescedEvents ? ev.getCoalescedEvents() : []; (more.length ? more : [ev]).forEach(e => {
    const [x, y] = nDrawXY(e), n = p.length, X = p[n - 2], Y = p[n - 1]; if (Math.hypot(x - X, y - Y) < 1.2 * nDw.u) return; p.push(x, y); nInkLine(g, {...st, p: [X, Y, x, y]}, nDw.k); }); g.globalCompositeOperation = 'source-over';
});
['pointerup', 'pointercancel'].forEach(k => document.addEventListener(k, ev => { if (nDw && nDw.st && ev.pointerId === nDw.pid) nDrawUp(); }));
const nDrawBack = redo => { const d = nDw, a = redo ? d.redo : d.row.ink, b = redo ? d.row.ink : d.redo; if (!a.length) return; b.push(a.pop()); nInkAll(d.cv, d.row, d.k); nDrawSave(); nDrawBar(); };
document.addEventListener('click', ev => {
  const b = nDw && ev.target.closest && ev.target.closest('[data-dw]'); if (!b) return; const a = b.dataset.dw;
  if (a === 'done') return nDrawShut(); if (a === 'undo' || a === 'redo') return nDrawBack(a === 'redo');
  if (a === 'c') { nPen.c = b.dataset.v; nDw.e = false; } else nDw.e = a === 'rub'; nPenKeep(); nDrawBar();
});
document.addEventListener('input', ev => {
  if (!nDw) return; if (ev.target.id === 'nDwC') { nPen.c = ev.target.value; nDw.e = false; nPenKeep(); }
  else if (ev.target.id === 'nDwS') { const v = +ev.target.value; if (nDw.e) nPen.es = v; else nPen.s = v; nPenKeep(); const d = document.querySelector('.ndwd b'); if (d) d.style.width = d.style.height = Math.min(26, v) + 'px'; }
});
document.addEventListener('change', ev => { if (nDw && ev.target.id === 'nDwC') nDrawBar(); });
document.addEventListener('keydown', ev => {
  if (!nDw) return; const z = (ev.metaKey || ev.ctrlKey) && key(ev.key) === 'z';
  if (ev.key === 'Escape' || (ev.key === 'Enter' && ev.target.tagName !== 'BUTTON')) nDrawShut(); else if (z) nDrawBack(ev.shiftKey); else if (ev.key === 'Backspace' || ev.key === 'Delete' || (ev.key.length === 1 && !ev.metaKey && !ev.ctrlKey && ev.key !== ' ')) { /* (nothing behind it hears) */ } else return;
  ev.preventDefault(); ev.stopImmediatePropagation();
}, true);

/* --- putting one in --- */
function nDrawSpot() {   // where the line is: in a cell, on a blank line, or on a new line under the one you're on
  if (nIdeas() && document.activeElement && document.activeElement.id === 'nNew') return {i: nNewIdx(), nl: true};
  const r = nQ.getSelection(true) || {index: nQ.getLength() - 1}, [l] = nQ.getLine(r.index); if (!l) return {i: nQ.getLength() - 1}; if (l.statics.blotName === 'table') return {i: r.index};
  return l.length() <= 1 ? {i: nQ.getIndex(l)} : {i: nQ.getIndex(l) + l.length() - 1, before: l.statics.blotName !== 'ntag'};
}
function nDrawIn(val, s = nDrawSpot()) {
  const D = nDelta(); nQ.history.cutoff(); nQ.updateContents(new D([...(s.i ? [{retain: s.i}] : []), ...(s.before ? [{insert: '\n'}] : []), {insert: val}, ...(s.nl ? [{insert: '\n'}] : [])]), 'user'); nQ.history.cutoff(); const at = s.i + (s.before ? 1 : 0); nQ.setSelection(at + 1, 0, 'user'); return nQ.root.querySelector(`img.ndraw[data-id="${val.ndraw.id}"]`);
}
function nDrawNew() {
  if (nDrawRo()) return; const row = {id: qId('dw'), kind: 'draw', is_public: false, created: new Date().toISOString(), w: 480, h: 300, sw: 480, ink: []}; nInkPut(row); const n = nDrawIn({ndraw: {id: row.id}}); if (n) nDrawOpen(n);
}
function nPicsIn(files, s) { files.forEach((f, i) => nDrawIn(nPicOf(f), i ? undefined : s)); }
document.addEventListener('click', ev => {
  const b = ev.target.closest && ev.target.closest('[data-act="ndraw"], [data-act="npicin"]'); if (!b || page !== 'inp' || !nQ || nDrawRo()) return;
  if (b.dataset.act === 'ndraw') return nOnNew() ? nNewThing('draw') : nDrawNew(); const s = nDrawSpot(), i = Object.assign(document.createElement('input'), {type: 'file', accept: 'image/*', multiple: true}); i.onchange = () => nPicsIn(nPicFiles(i.files), s); i.click();
});
function nDrawInit() {   // (once, with the editor)
  const up = nQ.getModule('uploader'); if (up) up.upload = (r, files) => { const l = nPicFiles(files); if (l.length) nPicsIn(l, nCellAt(r.index) ? {i: r.index} : undefined); };
  nQ.root.addEventListener('dragstart', ev => { if (ev.target.tagName === 'IMG') ev.preventDefault(); }); nQ.root.addEventListener('load', nFxSoon, true);
  nInkBack();
}

/* --- a drawing on the page: point at it for Draw and its corner; drag it anywhere --- */
let nDh = null;   // {node}: the one pointed at
const nDrawOf = t => { const i = t && t.closest && t.closest('#nEditor img'); return i && nQ && nQ.root.contains(i) && !i.closest('.ntref') ? i : null; };
function nDhOff() { nDh = null; const h = $('nDh'); if (h) h.remove(); }
function nDhShow(n) {
  if (nDrawRo() || nDw || nMv) return; if (nDh && nDh.node === n && $('nDh')) return; nDhOff(); nDh = {node: n}; const h = document.body.appendChild(Object.assign(document.createElement('div'), {id: 'nDh'})), own = n.classList.contains('ndraw');
  h.innerHTML = `<div><button data-dh="draw">Draw</button><button data-dh="x" title="Take it out" aria-label="Take it out">x</button></div>${own ? '<span data-dh="size" title="Drag to resize"></span>' : ''}`; nDhPlace();
}
function nDhPlace() { const h = $('nDh'); if (!h || !nDh || !nDh.node.isConnected) return nDhOff(); const b = nDh.node.getBoundingClientRect(); Object.assign(h.style, {left: b.left + scrollX + 'px', top: b.top + scrollY + 'px', width: b.width + 'px', height: b.height + 'px'}); }
document.addEventListener('mousemove', ev => { if (page !== 'inp' || !nQ || nMv || nDw) return; const n = nDrawOf(ev.target); if (n) nDhShow(n); else if (nDh && !(ev.target.closest && ev.target.closest('#nDh'))) nDhOff(); });
document.addEventListener('dblclick', ev => { const n = nDrawOf(ev.target); if (n) { ev.preventDefault(); nDrawOpen(n); } });
document.addEventListener('click', ev => {
  const b = nDh && ev.target.closest && ev.target.closest('[data-dh]'), n = nDh && nDh.node; if (!b) return;
  if (b.dataset.dh === 'draw') nDrawOpen(n); else if (b.dataset.dh === 'x') { nDhOff(); nQ.history.cutoff(); nQ.deleteText(nQ.getIndex(Quill.find(n)), 1, 'user'); nQ.history.cutoff(); }
});
// where the pointer is: a cell, a tag, or between two lines
function nDrawTarget(x, y, src) {
  const e = document.elementFromPoint(x, y); if (!e || !nQ || nDrawRo()) return null; const td = e.closest('#nEditor td'), rf = e.closest('.ntref'), sd = e.closest('[data-drop="tag"]');
  if (sd && sd.dataset.v !== nId) return {k: 'tag', id: sd.dataset.v, el: sd}; if (rf) return {k: 'tag', id: rf.dataset.v, el: rf};
  if (td) return src && td.contains(src) ? null : {k: 'cell', el: td}; if (!e.closest('.ncol') || nDocOn() && !$('nEdWrap').contains(e) || $('nEdWrap').hidden) return null;
  const L = [...nQ.root.children].flatMap(c => /^(OL|UL)$/.test(c.tagName) ? [...c.children] : [c]).filter(c => c.offsetHeight); if (!L.length) return {k: 'line', i: 0, y: nQ.root.getBoundingClientRect().top};
  let best = null; L.forEach(c => { const b = c.getBoundingClientRect(); [[b.top, 0], [b.bottom, 1]].forEach(([Y, a]) => { const d = Math.abs(Y - y); if (!best || d < best.d) best = {d, Y, c, a}; }); });
  const bl = Quill.find(best.c), i = nQ.getIndex(bl) + (best.a ? bl.length() : 0); return {k: 'line', i, y: best.Y};
}
function nDrawAim(T) {   // show it
  document.querySelectorAll('.ndaim').forEach(x => { if (!T || x !== T.el) x.classList.remove('ndaim'); }); if (T && T.el) T.el.classList.add('ndaim');
  let l = $('nDl'); if (!T || T.k !== 'line') { if (l) l.remove(); return; } l = l || document.body.appendChild(Object.assign(document.createElement('div'), {id: 'nDl'})); const b = nQ.root.getBoundingClientRect(); Object.assign(l.style, {left: b.left + 'px', width: b.width + 'px', top: T.y - 1.5 + 'px'});
}
function nDrawLand(T, val, f) {   // put it there. true: it's in
  const D = nDelta(), a = Object.keys(f || {}).length ? f : undefined;
  if (T.k === 'tag') return T.id === nId ? nDrawLand({k: 'line', i: nQ.getLength()}, val, f) : nDrawToTag(T.id, val, a);
  if (T.k === 'cell') { const i = nTblCellAt(T.el); if (i == null) return false; nQ.updateContents(new D([{retain: i}, {insert: val, ...(a ? {attributes: a} : {})}]), 'user'); return true; }
  const n = nQ.getLength(); let i = T.i; const op = {insert: val, ...(a ? {attributes: a} : {})}; if (i >= n) { const [l] = nQ.getLine(n - 1), bl = l && l.length() <= 1; i = n - 1; nQ.updateContents(new D([...(i ? [{retain: i}] : []), ...(bl ? [] : [{insert: '\n'}]), op, ...(bl ? [{insert: '\n'}] : [])]), 'user'); return true; }
  nQ.updateContents(new D([...(i ? [{retain: i}] : []), op, {insert: '\n'}]), 'user'); return true;
}
function nDrawToTag(id, val, a) {   // onto a tag: at the end of its page
  const t = all.find(x => x.id === id); if (!t) return false; const D = nDelta(), s = {id: qId('sn'), kind: 'snip', is_public: false, note: N_HUB, tags: [id], created: new Date().toISOString(), text: '', versions: []}, L = nDoc.length(), txt = nDocText({cur: nDoc.ops}), nl = L > 1 && txt[L - 2] !== '\n';
  all.push(s); nUpsert([s]); const ops = [...(nl ? [{insert: '\n'}] : []), {insert: val, attributes: {...(a || {}), snip: s.id}}, {insert: '\n'}];
  if (nId === N_HUB) nQ.updateContents(new D([{retain: nQ.getLength() - 1}, ...ops]), 'user'); else nHubApply(new D([{retain: L - 1}, ...ops]));
  nSnipDue = true; flash(`Moved into ${nTagName(t)}`); setTimeout(() => { if (nView) nRefRedraw(); nSide(); }); return true;
}
let nMv = null;   // dragging: {node, ghost, T, win}
function nDrawPeer(x, y) {   // the page beside, if the pointer is over it: {win, x, y}
  const w = nPeerWin(); if (!w) return null; try { if (PANE) { const b = window.frameElement.getBoundingClientRect(); return x < 0 || y < 0 || x > innerWidth ? {win: w, x: x + b.left, y: y + b.top} : null; }
    const b = $('nSpF').getBoundingClientRect(); return x > b.left && x < b.right && y > b.top && y < b.bottom ? {win: w, x: x - b.left, y: y - b.top} : null; } catch (e) { return null; }
}
function nDrawGo(ev, node) {
  const x0 = ev.clientX, y0 = ev.clientY, touch = ev.pointerType === 'touch', b = node.getBoundingClientRect(), gw = Math.min(200, b.width); let hold = 0, on = false, x = x0, y = y0, raf = 0;
  const start = () => { on = true; nDhOff(); nMv = {node, T: null, win: null}; const g = nMv.ghost = document.body.appendChild(new Image()); g.id = 'nDg'; g.src = node.src; g.style.width = gw + 'px'; g.style.aspectRatio = `${b.width} / ${b.height}`; node.classList.add('ndgoing'); document.documentElement.classList.add('ndragdraw'); try { node.setPointerCapture(ev.pointerId); } catch (e) {} tick(); };
  const aim = () => { nMv.ghost.style.transform = `translate(${x - gw * (x0 - b.left) / b.width}px, ${y - gw * (y0 - b.top) / b.width}px)`; const p = nDrawPeer(x, y), w = p ? p.win : window; if (nMv.win && nMv.win !== w) nMv.win.nDrawAim(null); nMv.win = w; nMv.T = p ? w.nDrawTarget(p.x, p.y) : nDrawTarget(x, y, node); w.nDrawAim(nMv.T); };
  const tick = () => { if (!nMv) return; const w = nMv.win || window, yy = w === window ? y : (nDrawPeer(x, y) || {y}).y, d = yy < 130 ? (yy - 130) / 6 : yy > w.innerHeight - 60 ? (yy - w.innerHeight + 60) / 4 : 0; if (d) { w.scrollBy(0, Math.max(-16, Math.min(16, d))); aim(); } raf = requestAnimationFrame(tick); };
  const mv = e => { if (e.pointerId !== ev.pointerId) return; x = e.clientX; y = e.clientY; if (!on) { if (touch) { if (Math.hypot(x - x0, y - y0) > 8) end({type: 'no'}); return; } if (Math.hypot(x - x0, y - y0) < 5) return; start(); } aim(); };
  const tm = e => { if (on) e.preventDefault(); }, kd = e => { if (e.key === 'Escape' && on) { e.preventDefault(); e.stopImmediatePropagation(); end({type: 'no'}); } };
  const end = e => { if (e.pointerId != null && e.pointerId !== ev.pointerId) return; clearTimeout(hold); cancelAnimationFrame(raf); removeEventListener('pointermove', mv, true); ['pointerup', 'pointercancel'].forEach(k => removeEventListener(k, end, true)); document.removeEventListener('touchmove', tm); removeEventListener('keydown', kd, true);
    const M = nMv; nMv = null; document.documentElement.classList.remove('ndragdraw'); node.classList.remove('ndgoing'); if (!M) { if (e.type === 'pointerup' && node.isConnected) { const i = nQ.getIndex(Quill.find(node)); nQ.setSelection(i, 1, 'user'); if (touch) nDhShow(node); } return; }
    M.ghost.remove(); if (M.win) M.win.nDrawAim(null); if (e.type === 'pointerup' && M.T) nDrawDrop(M); };
  if (touch) hold = setTimeout(start, 350); addEventListener('pointermove', mv, true); ['pointerup', 'pointercancel'].forEach(k => addEventListener(k, end, true)); document.addEventListener('touchmove', tm, {passive: false}); addEventListener('keydown', kd, true);
}
function nDrawDrop({node, T, win}) {   // in at the new place first, out of the old one after: it's never nowhere
  const bl = node.isConnected && Quill.find(node); if (!bl) return; const at = nQ.getIndex(bl), own = node.classList.contains('ndraw'), op = nQ.getContents(at, 1).ops[0], f = {...(op.attributes || {})}; delete f.snip; const val = own ? {ndraw: {id: node.dataset.id}} : op.insert, [l] = nQ.getLine(at), alone = l && l.statics.blotName !== 'table' && l.length() === 2;
  if (win === window && T.k === 'line' && (T.i === at || T.i === at + 2) && alone) return;   // (where it already is)
  const U = nQ.history.stack.undo, n0 = U.length; nQ.history.cutoff(); let ok = false; if (win === window) ok = nDrawLand(T, val, f); else ok = win.nDrawTake(T, structuredClone(val), structuredClone(f), structuredClone(own ? nInkRow(node.dataset.id) : f.ink ? nInkRow(f.ink) : null));
  if (ok && bl.domNode.isConnected) { const i = nQ.getIndex(bl); nQ.deleteText(i, alone && nQ.getLength() > i + 2 ? 2 : 1, 'user'); }
  while (U.length > n0 + 1) { const b = U.pop(), a = U.pop(); U.push({delta: b.delta.compose(a.delta), range: a.range}); }   // (one step to undo)
  nQ.history.cutoff(); nFxSoon();
}
function nDrawTake(T, val, f, row) {   // (called by the page beside: a drawing let go over this page)
  const D = JSON.parse(JSON.stringify({val, f: f || {}, row: row || null})); if (D.row && !nInkRow(D.row.id)) { all.push(D.row); } const t = {...T}; nQ.history.cutoff(); const ok = nDrawLand(t, D.val, D.f); nQ.history.cutoff(); if (ok) nDrawAll(); return ok;
}
document.addEventListener('pointerdown', ev => {
  if (page !== 'inp' || !nQ || ev.button !== 0 || nDw || nDrawRo()) return; const z = ev.target.closest && ev.target.closest('[data-dh="size"]');
  if (z && nDh) { ev.preventDefault(); const n = nDh.node, r = nInkRow(n.dataset.id); if (!r) return; const w0 = n.getBoundingClientRect().width, max = (n.closest('td') || nQ.root).clientWidth; let w = w0; try { z.setPointerCapture(ev.pointerId); } catch (e) {}
    const mv = e => { w = Math.round(Math.max(60, Math.min(max, w0 + e.clientX - ev.clientX))); n.style.width = w + 'px'; nDhPlace(); }, up = () => { z.removeEventListener('pointermove', mv); z.removeEventListener('pointerup', up); if (w !== w0) nInkPut({...r, sw: w}); nFxSoon(); }; z.addEventListener('pointermove', mv); z.addEventListener('pointerup', up); return; }
  const n = nDrawOf(ev.target); if (n && !nTblEdge(ev)) { if (ev.pointerType !== 'touch') ev.preventDefault(); nDrawGo(ev, n); }
}, true);
document.addEventListener('contextmenu', ev => { if (nMv) ev.preventDefault(); });
