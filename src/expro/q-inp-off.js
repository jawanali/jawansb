/* ===== INP OFFLINE: THE OFFLINE DOCHUB. With no internet, INP shows your writing as it was last loaded, read-only (app.js:
   offStart), and new writing goes here instead: a separate page kept only on this device (IndexedDB "offdoc"), saved as
   you type and on Command+S. Back online, INP tells you it's there; "Add to the end of the Dochub" puts it at the end of
   your Dochub as if you'd just written it there (so it's saved, timed and backed up like everything else). It's cleared
   only after the site confirms the Dochub was saved with it, and even then the last one added is kept on this device
   ("offdoc-last"). It's never deleted on its own; "Delete" asks twice. --- */
let nOffQ = null, nOffOpen = false, nOffT = 0, nOffLater = false, nOffDocCache = null, nOffArm = 0;
const nOffWords = d => { const t = d && d.ops ? d.ops.map(o => typeof o.insert === 'string' ? o.insert : ' ').join('') : ''; const m = t.match(/\S+/g); return m ? m.length : 0; };
const nOffWhen = t => t ? new Date(t).toLocaleString([], {month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'}) : '';
async function nOffLoad() { nOffDocCache = (await offGet('offdoc')) || null; return nOffDocCache; }

// the line at the top of INP: offline, or back online with writing waiting in the Offline Dochub
async function nOffBar() {
  const main = document.querySelector('.npage .nmain'); if (!main) return;
  let b = $('nOffBar'); if (!b) { b = document.createElement('div'); b.id = 'nOffBar'; main.prepend(b); }
  if (offline) { if (nQ) nQ.enable(false); const t = $('nTitle'); if (t) t.disabled = true; }
  const d = await nOffLoad(), n = nOffWords(d);
  if (offline) b.innerHTML = `<b>Offline.</b> Your writing as of ${esc(nOffWhen(offAt))}, read-only. <button class="nsb" data-act="noffopen">Write in the Offline Dochub${n ? ` (${n} words)` : ''}</button>`;
  else if (n && !nOffLater) b.innerHTML = `You wrote ${n} words in the Offline Dochub (last ${esc(nOffWhen(d.updated))}). <button class="nsb" data-act="noffadd">Add to the end of the Dochub</button> <button class="nsb" data-act="noffopen">Read it</button> <button class="nsb" data-act="nofflater">Later</button>`;
  else b.innerHTML = '';
  b.hidden = !b.innerHTML;
}

// the Offline Dochub's own page, over INP's
async function nOffShow(on) {
  nOffOpen = on; let pg = $('nOffPg');
  if (!on) { if (pg) pg.hidden = true; nOffBar(); return; }
  await nOffSaveNow();
  if (!pg) {
    pg = document.createElement('div'); pg.id = 'nOffPg'; $('pgInp').appendChild(pg);
    pg.innerHTML = `<div class="noffhead"><b>Offline Dochub</b><span id="nOffStat"></span><span class="noffbtns"></span></div><div id="nOffEd"></div>`;
    nOffQ = new Quill('#nOffEd', {theme: 'bubble', placeholder: 'Write. This page is kept on this device until you add it to your Dochub.', modules: {toolbar: [['bold', 'italic', 'underline', 'strike'], [{header: 1}, {header: 2}], [{list: 'bullet'}, {list: 'ordered'}, {list: 'check'}], ['blockquote']]}});
    nOffQ.on('text-change', (_d, _o, src) => { if (src !== 'user') return; clearTimeout(nOffT); nOffT = setTimeout(() => nOffSaveNow(), 400); nOffStat('saving'); });
  }
  const d = await nOffLoad();
  nOffQ.setContents(d && d.ops ? d.ops : [{insert: '\n'}], 'silent');
  pg.querySelector('.noffbtns').innerHTML = offline ? `<button class="nsb" data-act="noffclose">Back to your Dochub (read-only)</button>`
    : `<button class="nsb" data-act="noffadd">Add to the end of the Dochub</button><button class="nsb" data-act="noffdel">Delete</button><button class="nsb" data-act="noffclose">Back to your Dochub</button>`;
  pg.hidden = false; nOffStat(d ? 'saved on this device' : 'kept on this device'); setTimeout(() => nOffQ.focus(), 0);
}
const nOffStat = t => { const s = $('nOffStat'); if (s) s.textContent = `${nOffWords({ops: nOffQ ? nOffQ.getContents().ops : []})} words · ${t}`; };
// save it on this device (on every pause, on Command+S, and before anything else happens)
async function nOffSaveNow(say) {
  clearTimeout(nOffT);
  if (!nOffQ || !nOffOpen) { if (say) flash(offline ? 'Offline: open the Offline Dochub to write' : 'Saved'); return; }
  const ops = nOffQ.getContents().ops, now = new Date().toISOString(), was = nOffDocCache;
  const d = {ops, created: (was && was.created) || now, updated: now};
  try { await offPut('offdoc', d); nOffDocCache = d; nOffStat('saved on this device'); if (say) flash('Saved on this device (offline)'); }
  catch (e) { nOffStat('NOT SAVED'); flash('Could not save the Offline Dochub on this device: ' + (e.message || e)); }
}

// back online: add it to the end of the Dochub, the way typing there would
async function nOffAdd() {
  if (offline || !inpLoaded || !nDoc || !nQ) return flash('Not yet: INP has to be online and loaded');
  if (nOffOpen) await nOffSaveNow();
  const d = await nOffLoad(); if (!d || !nOffWords(d)) return flash('The Offline Dochub is empty');
  nOffShow(false);
  if (nPg !== N_HUB) nav(nPath(N_HUB));
  if (nWin.after) nWinShow(nWinTail());
  if (nWin.after) return flash('Could not open the end of the Dochub; nothing was changed');
  await nFlush();
  const D = nDelta(), body = new D(d.ops), len = nQ.getLength();
  nQ.updateContents(new D().retain(len - 1).insert('\n').concat(body.slice(0, Math.max(0, body.length() - 1))), 'user');   // (the Dochub's editor records it like typing: saved, timed, logged)
  await nFlush();
  // only when the site has it: the Offline Dochub is set aside (kept as offdoc-last) and emptied
  const text = (d.ops.map(o => typeof o.insert === 'string' ? o.insert : '').join('').trim()).slice(-60);
  const {data, error} = await sb.from('items').select('data').eq('id', N_HUB);
  const saved = !error && data && data[0] && String(data[0].data.text || '').includes(text);
  if (!saved) return flash('Added, but the site hasn\'t confirmed the save yet; the Offline Dochub is kept. Press Command+S, then try again later.');
  await offPut('offdoc-last', d); await offDel('offdoc'); nOffDocCache = null;
  if (nOffQ) nOffQ.setContents([{insert: '\n'}], 'silent');
  nOffBar(); setTimeout(nLand); flash(`Added ${nOffWords(d)} words to the end of the Dochub`);
}
async function nOffDelete() {
  if (Date.now() - nOffArm > 4000) { nOffArm = Date.now(); return flash('Press Delete again to delete the Offline Dochub for good'); }
  nOffArm = 0; await offDel('offdoc'); nOffDocCache = null; if (nOffQ) nOffQ.setContents([{insert: '\n'}], 'silent'); nOffShow(false); flash('Deleted the Offline Dochub');
}
// the connection came back while offline: keep what's written, then offer to go back online (a fresh load from the site)
async function nOffBackOnline() {
  if (nOffOpen) await nOffSaveNow();
  const b = $('nOffBar') || (() => { const x = document.createElement('div'); x.id = 'nOffBar'; document.body.prepend(x); return x; })();
  b.hidden = false; b.innerHTML = `<b>You're back online.</b> Your Offline Dochub is saved on this device. <button class="nsb" data-act="noffreload">Go online</button>`;
}
document.addEventListener('click', ev => {
  const b = ev.target.closest && ev.target.closest('[data-act^="noff"]'); if (!b) return;
  const a = b.dataset.act; ev.stopPropagation();
  if (a === 'noffopen') nOffShow(true);
  else if (a === 'noffclose') nOffSaveNow().then(() => nOffShow(false));
  else if (a === 'noffadd') nOffAdd();
  else if (a === 'nofflater') { nOffLater = true; nOffBar(); }
  else if (a === 'noffdel') nOffDelete();
  else if (a === 'noffreload') nOffSaveNow().then(() => location.reload());
}, true);
addEventListener('beforeunload', () => { if (nOffOpen && nOffQ) nOffSaveNow(); });
