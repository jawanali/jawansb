/* ===== INP: VOICE MEMOS.
   - The round button at the bottom right (on every page, for you) records. While it records, what you say shows as you
     say it (Cloudflare's speech-to-text; never the browser's own, which in Chrome sends the sound to Google). Stop: the recording is kept (Cloudflare KV, key = the
     memo's id) and Cloudflare's speech-to-text writes the transcript, with the time of every word.
   - The memo goes into the Dochub (where your cursor is, in the Dochub; at its end from anywhere else; on a tag's page it
     goes to the Dochub's end tagged with that tag): a player (play, the waveform) and under it the transcript, plain text.
   - Playing it lights up each word as it's said. Every word of the transcript carries its place in the recording (mw:
     "memo id:word number"), so a word you fix still lights up.
   - Tagging: right-click the player, "Tag this memo": the passage is the player and the whole transcript, so the recording
     goes to the tag's page too. Tagging words of the transcript tags just those words (the recording stays behind).
   - Learning from your fixes: when a transcript word is changed, the change is counted (nvocab). The words you've fixed
     to (and your tag names) are handed to the speech-to-text as hints next time, and a mistake you've fixed twice the
     same way is fixed for you from then on.
   Saved: a memo {kind "memo", id "mm-...", created, dur (seconds), mime, peaks (the waveform), words [{w, s, e}] as first
   transcribed, text0, live (what showed while recording), fixed {word number: your wording}}; nvocab {kind "note",
   vocab: true, fix: {mistake: {to, n}}}. --- */

{
  const BlockEmbed = Quill.import('blots/block/embed');
  class NMemo extends BlockEmbed {
    static create(v) { const n = super.create(); n.dataset.id = v && typeof v === 'object' ? v.id : v; n.setAttribute('contenteditable', 'false'); nMemoDraw(n); return n; }
    static value(n) { return {id: n.dataset.id}; }
  }
  NMemo.blotName = 'nmemo'; NMemo.tagName = 'DIV'; NMemo.className = 'nmemo';
  Quill.register(NMemo, true);
  const P = Quill.import('parchment');
  Quill.register(new P.Attributor('mw', 'data-mw', {scope: P.Scope.INLINE}), true);   // a transcript word's place in its recording
}

const N_MIC = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>';
const N_PLAY = '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M7 4.2v15.6c0 .8.9 1.3 1.6.8l11.6-7.8c.6-.4.6-1.2 0-1.6L8.6 3.4C7.9 2.9 7 3.4 7 4.2z"/></svg>';
const N_PAUSE = '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><rect x="6" y="4" width="4" height="16" rx="1.2"/><rect x="14" y="4" width="4" height="16" rx="1.2"/></svg>';
const nMemos = () => all.filter(x => x.kind === 'memo');
const nClock = s => { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const nAuth = async () => { const s = (await sb.auth.getSession()).data.session; return {authorization: 'Bearer ' + (s ? s.access_token : '')}; };

/* --- the player --- */
let nMA = null, nMAid = '', nMAraf = 0;
const nMAurl = new Map();
function nMemoDraw(n) {
  const id = n.dataset.id, m = all.find(x => x.id === id), on = nMAid === id && nMA && !nMA.paused;
  n.classList.toggle('busy', !!(m && m.status === 'transcribing'));
  n.innerHTML = `<button class="nmplay" data-act="nmplay" data-v="${id}" aria-label="${on ? 'Pause' : 'Play'}">${on ? N_PAUSE : N_PLAY}</button><canvas class="nmwave" data-v="${id}"></canvas><span class="nmtime">${m ? (m.status === 'failed' ? 'not transcribed · ' : m.status === 'unsaved' ? 'not kept · ' : '') + (nMAid === id && nMA && nMA.currentTime ? nClock(nMA.currentTime) : nClock(m.dur)) : ''}</span>`;
  requestAnimationFrame(() => nWave(n));
}
function nWave(n) {   // the waveform: thin rounded bars, dim until played; the played part fills in smoothly
  const c = n.querySelector('canvas'); if (!c || !c.isConnected) return;
  const m = all.find(x => x.id === n.dataset.id), pk = (m && m.peaks) || [], dpr = devicePixelRatio || 1, W = c.clientWidth, H = c.clientHeight;
  if (!W || !H) return;
  c.width = W * dpr; c.height = H * dpr; const g = c.getContext('2d'); g.scale(dpr, dpr);
  if (!pk.length) return;
  const ink = getComputedStyle(n).color, at = nMAid === n.dataset.id && nMA && m && m.dur ? Math.min(1, nMA.currentTime / m.dur) : 0;
  const n2 = Math.max(12, Math.min(pk.length, Math.floor(W / 4))), step = W / n2, bw = Math.max(1.5, Math.min(3, step * 0.55));
  const bars = g => { for (let i = 0; i < n2; i++) { const v = pk[Math.floor(i * pk.length / n2)] || 0, h = Math.max(bw, v * H * 0.92), x = i * step + (step - bw) / 2;
    g.beginPath(); g.roundRect ? g.roundRect(x, (H - h) / 2, bw, h, bw / 2) : g.rect(x, (H - h) / 2, bw, h); g.fill(); } };
  g.fillStyle = ink; g.globalAlpha = 0.3; bars(g);
  if (at > 0) { g.save(); g.beginPath(); g.rect(0, 0, W * at, H); g.clip(); g.globalAlpha = 1; bars(g); g.restore(); }
  g.globalAlpha = 1;
}
const nWaves = id => document.querySelectorAll(`.nmemo[data-id="${CSS.escape(id)}"]`).forEach(nWave);
async function nMemoUrl(id) {
  if (nMAurl.has(id)) return nMAurl.get(id);
  const r = await fetch('/api/inp/audio?id=' + encodeURIComponent(id), {headers: await nAuth()});
  if (!r.ok) throw new Error('The recording could not be loaded');
  const u = URL.createObjectURL(await r.blob()); nMAurl.set(id, u); return u;
}
function nWordAt(m, t) {   // the word being said at time t
  const ws = (m && m.words) || []; let k = -1;
  for (let i = 0; i < ws.length; i++) { if (ws[i].s <= t + 0.05) k = i; else break; }
  return k;
}
function nMemoTick() {
  cancelAnimationFrame(nMAraf);
  const m = all.find(x => x.id === nMAid), st = $('nMWStyle') || document.head.appendChild(Object.assign(document.createElement('style'), {id: 'nMWStyle'}));
  if (!nMA || !m) { st.textContent = ''; return; }
  const k = nWordAt(m, nMA.currentTime);
  st.textContent = k >= 0 && !nMA.paused ? `#nEditor [data-mw="${CSS.escape(m.id + ':' + k)}"]{background:rgba(250,204,21,.38);color:#fff;border-radius:2px;box-shadow:0 0 0 2px rgba(250,204,21,.38)}` : '';
  nWaves(m.id); document.querySelectorAll(`.nmemo[data-id="${CSS.escape(m.id)}"] .nmtime`).forEach(t => { if (m.words) t.textContent = nClock(nMA.currentTime || m.dur); });
  if (!nMA.paused) nMAraf = requestAnimationFrame(nMemoTick);
}
async function nMemoPlay(id, at) {
  try {
    if (nMAid !== id || !nMA) {
      if (nMA) nMA.pause();
      nMA = new Audio(await nMemoUrl(id)); nMAid = id;
      nMA.addEventListener('timeupdate', () => { if (!nMAraf || document.hidden) nMemoTick(); });   // (when the page isn't drawing frames)
      nMA.addEventListener('ended', () => { nMemoTick(); document.querySelectorAll('.nmemo').forEach(nMemoDraw); });
      nMA.addEventListener('pause', () => { nMemoTick(); document.querySelectorAll(`.nmemo[data-id="${CSS.escape(id)}"]`).forEach(nMemoDraw); });
      nMA.addEventListener('play', () => { document.querySelectorAll(`.nmemo[data-id="${CSS.escape(id)}"]`).forEach(nMemoDraw); nMemoTick(); });
    }
    if (at != null) nMA.currentTime = at;
    if (nMA.paused) await nMA.play(); else if (at == null) nMA.pause();
  } catch (e) { flash(e.message || 'Could not play the recording'); }
}
document.addEventListener('click', ev => {
  const b = ev.target.closest && ev.target.closest('[data-act="nmplay"]');
  if (b) { ev.preventDefault(); return nMemoPlay(b.dataset.v); }
  const c = ev.target.closest && ev.target.closest('canvas.nmwave');   // a click on the waveform: play from there
  if (c) { const m = all.find(x => x.id === c.dataset.v), r = c.getBoundingClientRect(); if (m && m.dur) nMemoPlay(m.id, Math.max(0, (ev.clientX - r.left) / r.width) * m.dur).then(() => { if (nMA && nMA.paused) nMA.play(); }); }
});
// a click on a transcript word while its memo is loaded: play from that word
document.addEventListener('dblclick', ev => {
  const w = ev.target.closest && ev.target.closest('#nEditor [data-mw]'); if (!w) return;
  const [id, i] = w.dataset.mw.split(':'), m = all.find(x => x.id === id), x = m && m.words && m.words[+i];
  if (x) nMemoPlay(id, x.s).then(() => { if (nMA && nMA.paused) nMA.play(); });
});

/* --- recording, like a texting app: a bar at the bottom with a live level, and what you say in a bubble above it as you say it.
       The words come from the speech-to-text itself (this site's own, on Cloudflare), sent what you've said so far every moment or two.
       Never from the browser's own speech recognition: in Chrome that sends the sound to Google.
       Stop: the memo is in your writing right away with those words; the careful transcript (with a time for every word) replaces them a few seconds later. --- */
let nRec = null;
const N_SEND = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5.5 11.5 12 5l6.5 6.5"/></svg>';
function nMicInit() {
  if ($('nMic')) return;
  const b = document.createElement('button'); b.id = 'nMic'; b.setAttribute('aria-label', 'Record a voice memo'); b.title = 'Record a voice memo'; b.innerHTML = N_MIC;
  b.addEventListener('click', () => nRec ? nRecStop() : nRecStart());
  document.body.appendChild(b);
  const p = document.createElement('div'); p.id = 'nRecBox'; p.hidden = true; document.body.appendChild(p);
}
const nRecWords = () => (nRec && nRec.heard) || '';
function nRecDraw() {
  const p = $('nRecBox'); if (!p) return;
  $('nMic').classList.toggle('rec', !!nRec);
  if (!nRec) { p.hidden = true; p.innerHTML = ''; return; }
  p.hidden = false;
  if (!p.firstChild) p.innerHTML = `<div class="nrbub" id="nRecBub"></div>
    <div class="nrbar"><i class="nrecdot"></i><b id="nRecT">0:00</b>
      <canvas id="nRecLv"></canvas><button class="nrsend" data-act="nrecstop" aria-label="Done">${N_SEND}</button></div>`;
  nRecBub();
}
function nRecBub() {   // the bubble: words already settled, then the newest ones fading in
  const b = $('nRecBub'); if (!b || !nRec) return;
  const ws = nRec.heard.split(/\s+/).filter(Boolean), old = nRec.shown || 0;
  b.innerHTML = ws.length ? ws.map((w, i) => i >= old ? `<span class="nrnew">${esc(w)}</span>` : esc(w)).join(' ')
    : nRec.quiet || '<span class="nrdots"><i></i><i></i><i></i></span>'; b.classList.toggle('quiet', !ws.length && !!nRec.quiet);
  nRec.shown = ws.length; b.scrollTop = b.scrollHeight;
}
/* WHICH MICROPHONE. The browser keeps its own order of them, and one that isn't a real microphone can be at the top (BlackHole,
   Zoom's: they pass sound between programs, and give pure silence otherwise). Those are passed over for a real one, unless you
   picked it here. A phone can also hand over pure silence (another app has the microphone, its microphone switch is off, or its
   way of cleaning up the sound got stuck). So after 3 seconds of nothing at all the microphone is opened again the plain way,
   without any cleaning up, which is a different road to it on Android; nothing was lost. While no sound comes in even so, the bubble says so, with the microphones to pick from; what you pick is
   remembered on this device. Silence is never transcribed (the speech-to-text makes words up out of it) or kept. */
const N_NOMIC = /blackhole|soundflower|loopback|vb-?(audio|cable)|zoomaudio|teams audio|background music|stereo mix|qt player|screen record|\b(virtual|aggregate)\b/i;
const nMicName = l => (l || '').replace(/^Default - /, '').replace(/ \((Built-in|Virtual|Aggregate|[0-9a-f]{4}:[0-9a-f]{4})\)$/i, '') || 'the microphone';
const nMics = async () => { try { return (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput' && d.deviceId && !/^(default|communications)$/.test(d.deviceId)); } catch (e) { return []; } };
const nMicPicked = () => { try { return localStorage.getItem('nMic') || ''; } catch (e) { return ''; } };
async function nMicOpen() {
  const ask = d => navigator.mediaDevices.getUserMedia({audio: d ? {deviceId: d} : true}), pick = nMicPicked(), label = s => (s.getAudioTracks()[0] || {}).label || '';
  const stream = await ask(pick && {ideal: pick}); if (!N_NOMIC.test(label(stream))) return stream;
  const l = await nMics(); if (pick && l.some(d => d.deviceId === pick && d.label && label(stream).includes(d.label))) return stream;   // (your own pick)
  const real = l.filter(d => d.label && !N_NOMIC.test(d.label)).sort((a, b) => /built-in|macbook/i.test(b.label) - /built-in|macbook/i.test(a.label)); if (!real.length) return stream;
  stream.getTracks().forEach(t => t.stop());
  for (const d of real) try { return await ask({exact: d.deviceId}); } catch (e) {}
  return ask();
}
async function nMicSwitch(id) {   // picked while nothing is coming in: start over with that one (there was nothing to lose)
  if (id) try { localStorage.setItem('nMic', id); } catch (e) {}
  const r = nRec; if (!r || r.sound) return; r.off = true; nRecEnd(); try { r.mr.stop(); } catch (e) {} await r.kept; await nKeptDrop(r.key);
  nRecStart();
}
async function nRecPlain(r) {   // the microphone again, the plain way, in place of this one (unless sound came in meanwhile)
  let st = null; r.swap = true; const id = ((r.stream.getAudioTracks()[0] || {getSettings: () => ({})}).getSettings() || {}).deviceId;
  try { st = await navigator.mediaDevices.getUserMedia({audio: {...(id ? {deviceId: {ideal: id}} : {}), echoCancellation: false, noiseSuppression: false}}); } catch (e) {}
  if (!st || nRec !== r || r.sound) { if (st) st.getTracks().forEach(t => t.stop()); r.swap = false; if (nRec === r && !r.sound) nRecQuiet(r); return; }
  r.off = true; nRecEnd(); try { r.mr.stop(); } catch (e) {} nRecStart(st, r.t0); await r.kept; nKeptDrop(r.key);
}
async function nRecQuiet(r) {   // nothing but silence so far
  const l = await nMics(); if (nRec !== r || r.sound) return;
  const now = ((r.stream.getAudioTracks()[0] || {}).label || ''), at = l.find(d => d.label && now.includes(d.label));
  r.quiet = `<span>No sound yet from ${esc(nMicName(now))}.${matchMedia('(pointer: coarse)').matches ? ' Another app may be using it, or the phone has it switched off.' : ''}</span><button class="nrtry" data-act="nrectry">Try again</button>${l.length > 1 ? `<select id="nRecMic" aria-label="Microphone">${l.map(d => `<option value="${esc(d.deviceId)}"${d === at ? ' selected' : ''}>${esc(nMicName(d.label))}</option>`).join('')}</select>` : ''}`; nRecBub();
}
document.addEventListener('change', ev => { if (ev.target.id === 'nRecMic') nMicSwitch(ev.target.value); });
document.addEventListener('click', ev => { if (ev.target.closest && ev.target.closest('[data-act="nrectry"]')) nMicSwitch(); });
let nRecOpening = false;
async function nRecStart(got, since) {   // (got: the microphone, already open; since: when you pressed the button)
  let stream; if (nRecOpening || nRec) return; nRecOpening = true;
  try { stream = got || await nMicOpen(); }
  catch (e) { return flash('INP needs the microphone to record. Allow it for this site, then try again.'); }
  finally { nRecOpening = false; }
  const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'].find(t => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || '';
  const mr = new MediaRecorder(stream, mime ? {mimeType: mime, audioBitsPerSecond: 48000} : undefined);
  const chunks = [];   // (its own list: the last piece arrives after Stop)
  const key = 'rc-' + Date.now().toString(36);
  nRec = {mr, stream, chunks, key, t0: Date.now(), since: since || Date.now(), plain: !!got, heard: '', shown: 0, lv: [], kept: Promise.resolve()};
  const me = nRec; nKeepRec({id: key, t0: nRec.t0, mime: (mime || 'audio/webm').split(';')[0], live: ''});
  mr.ondataavailable = e => { if (me.off) return; if (e.data && e.data.size) { const i = chunks.length; chunks.push(e.data); const r = nRec && nRec.key === key ? nRec : null; const p = nKeepPart(key, i, e.data); if (r) r.kept = r.kept.then(() => p); } };
  mr.start(500);
  const r = nRec; r.live = setTimeout(() => nRecHear(r), 1200);   // what you say, as you say it
  // the level: a row of bars moving left, like a texting app's
  try {
    const AC = window.AudioContext || window.webkitAudioContext; r.ac = new AC(); r.ac.resume().catch(() => {}); const an = r.ac.createAnalyser(); an.fftSize = 512;
    r.ac.createMediaStreamSource(stream).connect(an); const buf = new Uint8Array(an.fftSize), fine = new Float32Array(an.fftSize); let last = 0; r.hear = true;
    const tick = ts => {
      if (nRec !== r) return;
      if (ts - last > 70) { last = ts; an.getFloatTimeDomainData(fine); if (!r.sound && fine.some(v => v > 1e-4 || v < -1e-4)) { r.sound = true; if (r.quiet) { r.quiet = ''; nRecBub(); } }
        if (!r.sound && !r.quiet && !r.asked && Date.now() - r.t0 > (r.plain ? 1500 : 3000) && r.ac.state === 'running') { r.asked = true; if (r.plain) nRecQuiet(r); else nRecPlain(r); }
        an.getByteTimeDomainData(buf); let s = 0; for (const v of buf) s += (v - 128) * (v - 128); r.lv.push(Math.min(1, Math.sqrt(s / buf.length) / 40)); if (r.lv.length > 200) r.lv.shift(); nRecLevel(); }
      const t = $('nRecT'); if (t) t.textContent = nClock((Date.now() - r.since) / 1000);
      r.raf = requestAnimationFrame(tick);
    };
    r.raf = requestAnimationFrame(tick);
  } catch (e) {}
  // a phone that locks or takes the microphone away: noticed, and what was caught is saved
  const tr = stream.getAudioTracks()[0];
  if (tr) { tr.addEventListener('ended', () => nRecCut(r)); tr.addEventListener('mute', () => { r.muted = true; if (!document.hidden) nRecCut(r); }); }
  mr.addEventListener('error', () => nRecCut(r));
  nWake(r);
  nRecDraw();
}
async function nWake(r) {   // the screen stays on while recording, the way it does for a video
  try { if (navigator.wakeLock && nRec === r && !document.hidden) { if (r.wake) r.wake.release().catch(() => {}); r.wake = await navigator.wakeLock.request('screen'); } } catch (e) {}
}
document.addEventListener('visibilitychange', () => {
  const r = nRec; if (!r) return;
  if (document.hidden) { r.hid = true; return; }
  const tr = r.stream.getAudioTracks()[0];
  if (r.muted || !tr || tr.readyState === 'ended' || tr.muted || r.mr.state !== 'recording' || (r.ac && r.ac.state !== 'running')) return nRecCut(r);
  nWake(r);   // (a wake lock lets go while the page is hidden: take it again)
});
function nRecCut(r) {   // the phone stopped the microphone: keep what was recorded until then
  if (nRec !== r || r.cutting || r.swap) return; r.cutting = true;
  flash('The phone switched the microphone off. What was recorded up to then is saved.');
  nRecStop();
}
function nRecLevel() {
  const c = $('nRecLv'); if (!c || !nRec) return;
  const dpr = devicePixelRatio || 1, W = c.clientWidth, H = c.clientHeight; if (!W) return;
  if (c.width !== W * dpr) { c.width = W * dpr; c.height = H * dpr; }
  const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); g.fillStyle = '#f2f2f2';
  const n = Math.floor(W / 4), l = nRec.lv.slice(-n);
  l.forEach((v, i) => { const h = Math.max(2, Math.pow(v, 0.6) * H), x = W - (l.length - i) * 4 + 1; g.beginPath(); g.roundRect ? g.roundRect(x, (H - h) / 2, 2, h, 1) : g.rect(x, (H - h) / 2, 2, h); g.fill(); });
}
async function nRecHear(r) {   // what you've said so far, to the speech-to-text; again a moment after it answers
  if (nRec !== r || r.mr.state !== 'recording') return;
  const sec = (Date.now() - r.t0) / 1000;
  if (r.chunks.length && sec < 600 && (r.sound || !r.hear)) {   // (silence isn't sent: words would be made up)
    const blob = new Blob(r.chunks, {type: (r.mr.mimeType || 'audio/webm').split(';')[0]});
    if (blob.size !== r.sent) try {
      r.sent = blob.size;
      const res = await fetch('/api/inp/live', {method: 'POST', headers: {...await nAuth(), 'content-type': blob.type, 'x-prompt': encodeURIComponent(nVocabPrompt().slice(0, 600))}, body: blob});
      const j = await res.json(); if (res.ok && nRec === r && j.text) { r.heard = j.text; nRecBub(); nKeepRec({id: r.key, t0: r.t0, mime: blob.type, live: nRecWords()}); }
    } catch (e) {}
  }
  if (nRec === r) r.live = setTimeout(() => nRecHear(r), sec < 120 ? 600 : 2500);   // (long recordings: less often, since it's sent whole each time)
}
function nRecEnd() {
  const r = nRec; if (!r) return null; nRec = null;
  clearTimeout(r.live); cancelAnimationFrame(r.raf); try { r.ac && r.ac.close(); } catch (e) {}
  if (r.wake) { r.wake.release().catch(() => {}); r.wake = null; }
  r.stream.getTracks().forEach(t => t.stop());
  nRecDraw(); return r;
}
document.addEventListener('click', ev => {
  const b = ev.target.closest && ev.target.closest('[data-act="nrecstop"]'); if (b) nRecStop();
});
/* every recording is kept on this device while it's being made (piece by piece), and until it's safely uploaded:
   a page that closes, crashes or loses the connection loses nothing; the next time INP opens it finishes the job */
let nIDBp = null;
const nIDB = () => nIDBp || (nIDBp = new Promise((res, rej) => {
  const o = indexedDB.open('inp-rec', 1);
  o.onupgradeneeded = () => { o.result.createObjectStore('recs', {keyPath: 'id'}); o.result.createObjectStore('parts', {autoIncrement: true}).createIndex('rec', 'rec'); };
  o.onsuccess = () => res(o.result); o.onerror = () => rej(o.error);
}));
async function nKeep(store, fn) { try { const db = await nIDB(); return await new Promise((res, rej) => { const tx = db.transaction(store, 'readwrite'), s = tx.objectStore(store), out = fn(s); tx.oncomplete = () => res(out && out.result); tx.onerror = () => rej(tx.error); }); } catch (e) { return null; } }
const nKeepRec = rec => nKeep('recs', s => s.put(rec));
const nKeepPart = (rec, i, blob) => nKeep('parts', s => s.add({rec, i, blob}));
async function nKeptParts(rec) { try { const db = await nIDB(); return await new Promise(res => { const q = db.transaction('parts').objectStore('parts').index('rec').getAll(rec); q.onsuccess = () => res(q.result.sort((a, b) => a.i - b.i)); q.onerror = () => res([]); }); } catch (e) { return []; } }
async function nKeptDrop(rec) {
  try { const db = await nIDB(); await new Promise(res => { const tx = db.transaction(['recs', 'parts'], 'readwrite'); tx.objectStore('recs').delete(rec);
    const c = tx.objectStore('parts').index('rec').openKeyCursor(IDBKeyRange.only(rec)); c.onsuccess = () => { const k = c.result; if (k) { tx.objectStore('parts').delete(k.primaryKey); k.continue(); } };
    tx.oncomplete = res; tx.onerror = res; }); } catch (e) {}
}
let nRecovering = false;
async function nRecover() {   // recordings left from before (the page closed, or the upload never finished)
  if (nRecovering || !nDoc) return; nRecovering = true;
  try {
    const db = await nIDB(), recs = await new Promise(res => { const q = db.transaction('recs').objectStore('recs').getAll(); q.onsuccess = () => res(q.result || []); q.onerror = () => res([]); });
    for (const rec of recs) {
      if (nRec && nRec.key === rec.id) continue;
      const parts = await nKeptParts(rec.id); if (!parts.length) { await nKeptDrop(rec.id); continue; }
      const blob = new Blob(parts.map(p => p.blob), {type: rec.mime || 'audio/webm'}), m = rec.memo && nMemoGet(rec.memo);
      if (m) { nMAurl.set(m.id, URL.createObjectURL(blob)); await nMemoFinish(m, blob, rec.id); }
      else { flash('A recording from before is back in your writing.'); await nMemoSave(blob, rec.live || '', rec.t0, rec.id); }
    }
  } finally { nRecovering = false; }
}
setInterval(() => { if (page === 'inp' && nDoc && !nRecovering && !nRec && navigator.onLine !== false) nRecover(); }, 20000);
setTimeout(function wait() { if (page === 'inp' && nDoc) nRecover(); else setTimeout(wait, 2000); }, 2000);
async function nRecStop() {
  const live = nRecWords(), r = nRecEnd(); if (!r) return; const from = nMicName((r.stream.getAudioTracks()[0] || {}).label);
  const done = r.mr.state === 'inactive' ? Promise.resolve() : new Promise(res => { r.mr.onstop = res; setTimeout(res, 2000); });   // (a recorder the phone already stopped won't say so again)
  try { r.mr.stop(); } catch (e) {} await done;
  if (!r.chunks.length) { nKeptDrop(r.key); return flash('Nothing was recorded.'); }
  await r.kept;   // (the last pieces are on this device too)
  return nMemoSave(new Blob(r.chunks, {type: (r.mr.mimeType || 'audio/webm').split(';')[0]}), live, r.t0, r.key, from);
}
async function nMemoSave(blob, live, t0, key, from) {   // a recording becomes a memo: in your writing at once, then kept and transcribed carefully
  const wall = (Date.now() - t0) / 1000, id = qId('mm');
  const {peaks, dur, top} = await nPeaks(blob).catch(() => ({peaks: [], dur: wall})), D = dur || wall;
  if (top != null && top < 1e-4) { if (key) await nKeptDrop(key); return flash(`Nothing was recorded: no sound came from ${from || 'the microphone'}`); }   // (pure silence, start to end)
  nMAurl.set(id, URL.createObjectURL(blob));   // (plays at once, before it's uploaded)
  const lw = (live || '').split(/\s+/).filter(Boolean), quick = lw.length ? lw : ['…'];
  const m = {id, kind: 'memo', is_public: false, mic: from || undefined, created: new Date(t0).toISOString(), dur: D, mime: blob.type, peaks, live: live || undefined, status: 'transcribing',
    words: quick.map((w, i) => ({w, s: D * i / quick.length, e: D * (i + 1) / quick.length, guess: true}))};
  try { await nUpsert([m]); await nMemoPut(m); }
  catch (e) { return flash(e.message || 'The voice memo could not be put in yet; it is kept on this device and will come back.'); }
  if (key) await nKeepRec({id: key, t0, mime: blob.type, live, memo: id});
  return nMemoFinish(m, blob, key);
}
async function nMemoFinish(m, blob, key) {   // keep the recording, and put the careful transcript in place of the quick words
  const id = m.id, D = m.dur, quick = (m.words || []).map(w => w.w), wasGuess = (m.words || []).every(w => w.guess);
  let ok = false;
  for (let k = 0; k < 3 && !ok; k++) try {
    if (k) await new Promise(res => setTimeout(res, 1500 * k));
    const up = await fetch('/api/inp/audio?id=' + id, {method: 'POST', headers: {...await nAuth(), 'content-type': blob.type}, body: blob});
    ok = up.ok;
  } catch (e) {}
  if (!ok) { await nUpsert([{...nMemoGet(id), status: 'unsaved'}]); nMemoRedraw(id); return flash('The recording is kept on this device and will upload when the connection is back.'); }
  if (key) nKeptDrop(key);   // (uploaded: it's safe now)
  if (!wasGuess) { await nUpsert([{...nMemoGet(id), status: undefined}]); return nMemoRedraw(id); }
  let words = null, text0 = '';
  for (let k = 0; k < 2 && !(words && words.length); k++) try {   // (once more if nothing came back)
    const tr = await fetch('/api/inp/transcribe?id=' + id, {method: 'POST', headers: {...await nAuth(), 'content-type': 'application/json'}, body: JSON.stringify({prompt: nVocabPrompt()})});
    const j = await tr.json(); if (!tr.ok) throw new Error(j.error || 'no transcript');
    let ws = j.words || [];
    if (!ws.length && j.text) { const t = j.text.split(/\s+/).filter(Boolean); ws = t.map((w, i) => ({w, s: D * i / t.length, e: D * (i + 1) / t.length, guess: true})); }   // (words without times: spread over the recording)
    words = nVocabFix(ws); text0 = j.text || words.map(w => w.w).join(' ');
  } catch (e) { words = null; }
  const cur = nMemoGet(id) || m, heard = quick.some(w => w !== '…');
  if (words && words.length && await nMemoSwap(id, quick.join(' '), words)) await nUpsert([{...nMemoGet(id) || cur, words, text0, status: undefined}]);
  else await nUpsert([{...cur, status: words && words.length ? undefined : heard ? undefined : 'failed'}]);   // (you'd already changed the quick words: yours stay)
  nMemoRedraw(id);
}
const nMemoGet = id => all.find(x => x.id === id);
const nMemoRedraw = id => document.querySelectorAll(`.nmemo[data-id="${CSS.escape(id)}"]`).forEach(nMemoDraw);
function nMemoSpan(ops, id) {   // where a memo's transcript sits: just after its player, through its last word
  let i = 0, a = -1, end = -1, base = null;
  ops.forEach(o => {
    const l = typeof o.insert === 'string' ? o.insert.length : 1;
    if (typeof o.insert === 'object' && o.insert.nmemo && o.insert.nmemo.id === id) a = i;
    else if (a >= 0 && o.attributes && String(o.attributes.mw || '').startsWith(id + ':')) { end = i + l; if (!base) { base = {...o.attributes}; delete base.mw; } }
    i += l;
  });
  if (a < 0) return null;
  const from = a + 1, len = Math.max(0, end - from);
  let text = ''; i = 0; ops.forEach(o => { const l = typeof o.insert === 'string' ? o.insert.length : 1; if (typeof o.insert === 'string' && i + l > from && i < from + len) text += o.insert.slice(Math.max(0, from - i), from + len - i); i += l; });
  return {from, len, text, base: base || {}};
}
async function nMemoSwap(id, quick, words) {   // the careful words in place of the quick ones (only if you haven't changed them)
  const D = nDelta(), body = sp => { const b = Object.keys(sp.base).length ? sp.base : undefined; let d = new D(); words.forEach((w, i) => { if (i) d = d.insert(' ', b); d = d.insert(w.w, {...sp.base, mw: id + ':' + i}); }); return d; };
  const same = t => t.replace(/\s+/g, ' ').trim() === quick.replace(/\s+/g, ' ').trim();
  if (page === 'inp' && nQ && !nHist && nQ.root.querySelector(`.nmemo[data-id="${CSS.escape(id)}"]`)) {
    const sp = nMemoSpan(nQ.getContents().ops, id); if (!sp || !same(sp.text)) return false;
    const sel = nQ.getSelection(), nb = body(sp);
    nQ.updateContents(new D().retain(sp.from).delete(sp.len).concat(nb), 'user');
    if (sel && sel.index > sp.from) nQ.setSelection(Math.max(sp.from, sel.index + nb.length() - sp.len), sel.length, 'silent');
    await nFlush(); return true;
  }
  if (!nDoc) return false;
  const sp = nMemoSpan(nDoc.ops, id); if (!sp || !same(sp.text)) return false;
  nHubApply(new D().retain(sp.from).delete(sp.len).concat(body(sp)));
  await nFlush(); return true;
}
async function nPeaks(blob, n = 96) {   // the waveform's bars (and the length), from the recording itself
  const AC = window.AudioContext || window.webkitAudioContext, ac = new AC();
  try {
    const buf = await ac.decodeAudioData(await blob.arrayBuffer()), d = buf.getChannelData(0), step = Math.max(1, Math.floor(d.length / n)), out = [];
    for (let i = 0; i < n; i++) { let s = 0; const a = i * step, b = Math.min(d.length, a + step); for (let k = a; k < b; k++) s += d[k] * d[k]; out.push(Math.sqrt(s / Math.max(1, b - a))); }
    const mx = Math.max(...out, 1e-6); let top = 0; for (let k = 0; k < d.length; k++) { const v = d[k] < 0 ? -d[k] : d[k]; if (v > top) top = v; }   // (top: the loudest moment)
    return {top, peaks: out.map(v => Math.round(Math.pow(v / mx, 0.7) * 100) / 100), dur: buf.duration};
  } finally { try { ac.close(); } catch (e) {} }
}
// the memo into the writing: the player, then the transcript (each word knowing its place in the recording)
function nMemoDelta(m) {
  const D = nDelta(); let d = new D().insert({nmemo: {id: m.id}});
  (m.words || []).forEach((w, i) => { if (i) d = d.insert(' '); d = d.insert(w.w, {mw: m.id + ':' + i}); });
  return d.insert('\n');
}
async function nMemoPut(m) {
  const D = nDelta(), body = nMemoDelta(m);
  if (!nDoc) { await nHubEnsure(); nLoadHub(); }
  const L = nDoc.length(), txt = nDocText({cur: nDoc.ops});
  let d = new D().retain(L - 1); if (L > 1 && txt[L - 2] !== '\n') d = d.insert('\n');
  const at = d.length() === L - 1 ? L - 1 : L;
  nHubApply(d.concat(body));
  if (page === 'inp' && nQ && nView) {   // on a tag's page: the whole memo is tagged with it
    const s = {id: qId('sn'), kind: 'snip', is_public: false, note: N_HUB, tags: [nView.tag], memo: m.id, created: new Date().toISOString(), text: nDocText({cur: nDoc.slice(at + 1, at + body.length()).ops}), versions: []};
    await nUpsert([s]);
    nHubApply(nSnipDelta(nDoc, at + 1, body.length() - 2, s.id));
    nRebuild(); nSide();
  }
  else {   // anywhere else: a new Level 2 named by its day and time, with the recording and its words inside
    const t = nIdea(nFreeName(nStamp(m.created)));
    const s = {id: qId('sn'), kind: 'snip', is_public: false, note: N_HUB, tags: [t.id], memo: m.id, created: new Date().toISOString(), text: nDocText({cur: nDoc.slice(at + 1, at + body.length()).ops}), versions: []};
    await nUpsert([t, s]); nHubApply(nSnipDelta(nDoc, at + 1, body.length() - 2, s.id)); if (nId === N_HUB && nQ && !nHist) nWinShow(nWinTail()); nSide();
  }
  await nFlush();
}

/* --- right-click the player: tag the whole memo --- */
document.addEventListener('contextmenu', ev => {
  if (page !== 'inp' || !nQ || nHist || !ev.target.closest) return;
  const mm = ev.target.closest('#nEditor .nmemo'); if (!mm) return;
  ev.preventDefault();
  const sp = [...nQ.root.querySelectorAll('.nsnip')].find(x => x.querySelector(`[data-mw^="${CSS.escape(mm.dataset.id + ':')}"]`) || (x.dataset.mw || '').startsWith(mm.dataset.id + ':'));
  nMenuAt = {ids: [], sel: null, memo: mm.dataset.id, x: ev.clientX, y: ev.clientY, when: Date.now()}; nHovSpan = sp || null;
  nMenuShow(ev.clientX, ev.clientY);
});
function nMemoRange(id) {   // in the editor: the player and its transcript
  const el = nQ.root.querySelector(`.nmemo[data-id="${CSS.escape(id)}"]`); if (!el) return null;
  const b = Quill.find(el); if (!b) return null;
  const a = nQ.getIndex(b); let end = a + 1, i = 0;
  nQ.getContents().ops.forEach(o => { const l = typeof o.insert === 'string' ? o.insert.length : 1; if (i > a && o.attributes && String(o.attributes.mw || '').startsWith(id + ':')) end = i + l; i += l; });
  return {index: a + 1, length: Math.max(1, end - a - 1)};
}
document.addEventListener('click', ev => {
  const b = ev.target.closest && ev.target.closest('[data-act="nmtag"]'); if (!b || !nMenuAt) return;
  const {memo, x, y} = nMenuAt; nHovHide();
  const r = nMemoRange(memo); if (!r) return;
  nTBOpen({target: 'text', index: r.index, length: r.length, memo}, {left: x, bottom: y, top: y});
});

/* --- learning from your fixes --- */
const nVocab = () => all.find(x => x.id === 'nvocab');
const nBare = w => String(w || '').trim().replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, '');   // (a word without the punctuation around it)
const nNorm = w => nBare(w).toLowerCase();
function nVocabPrompt() {   // hints for the speech-to-text: words you've fixed to, and your tag names
  const v = nVocab(), fix = Object.values((v && v.fix) || {}).sort((a, b) => b.n - a.n).map(f => f.to);
  const tags = nTags().map(nTagName).filter(t => t && t !== 'Untitled tag');
  return [...new Set([...fix, ...tags])].slice(0, 80).join(', ');
}
function nVocabFix(words) {   // a mistake you've fixed the same way twice is fixed for you
  const f = (nVocab() || {}).fix || {};
  return words.map(w => { const k = nNorm(w.w), x = f[k]; if (!x || x.n < 2 || !k) return w;
    const pre = w.w.match(/^[^\p{L}\p{N}']*/u)[0], post = w.w.match(/[^\p{L}\p{N}']*$/u)[0]; return {...w, w: pre + x.to + post, auto: true}; });
}
function nMemoLearn() {   // called when saving: each transcript word you changed, counted once
  if (!nDoc || !nMemos().length) return [];
  const cur = new Map();
  nDoc.ops.forEach(o => { const mw = o.attributes && o.attributes.mw; if (mw && typeof o.insert === 'string') cur.set(mw, (cur.get(mw) || '') + o.insert); });
  if (!cur.size) return [];
  const rows = [], v = nVocab() || {id: 'nvocab', kind: 'note', vocab: true, is_public: false, fix: {}}, fix = {...(v.fix || {})}; let vch = false;
  nMemos().forEach(m => {
    if (!m.words || !m.words.some((w, i) => cur.has(m.id + ':' + i))) return;
    const fixed = {...(m.fixed || {})}; let ch = false;
    m.words.forEach((w, i) => {
      const now = cur.get(m.id + ':' + i); if (now == null || m.words[i].guess) return;
      const a = nNorm(w.w), b = nBare(now), start = !i || /[.!?]$/.test(m.words[i - 1].w);
      if (!a || !b || b === nBare(w.w) || fixed[i] === b) return;
      if (a === b.toLowerCase() && start) return;   // (a capital at the start of a sentence isn't a fix to learn)
      if (b.split(/\s+/).length > 3) return;   // (a word grown into a sentence is writing, not a fix)
      fixed[i] = b; ch = true;
      const f = fix[a] && fix[a].to === b ? fix[a] : {to: b, n: 0}; fix[a] = {to: b, n: f.n + 1}; vch = true;
    });
    if (ch) rows.push({...m, fixed});
  });
  if (vch) rows.push({...v, fix});
  return rows;
}

if (typeof owner === 'undefined' || owner) nMicInit();
