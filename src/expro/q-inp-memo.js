/* ===== INP: VOICE MEMOS.
   - The round button at the bottom right (on every page, for you) records. While it records, what you say shows as you
     say it (the browser's own speech recognition, where it has one). Stop: the recording is kept (Cloudflare KV, key = the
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
  n.innerHTML = `<button class="nmplay" data-act="nmplay" data-v="${id}" aria-label="${on ? 'Pause' : 'Play'}">${on ? N_PAUSE : N_PLAY}</button><canvas class="nmwave" data-v="${id}"></canvas><span class="nmtime">${m ? (m.words ? '' : m.status === 'failed' ? 'not transcribed · ' : '') + (nMAid === id && nMA && nMA.currentTime ? nClock(nMA.currentTime) : nClock(m.dur)) : ''}</span>`;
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

/* --- recording --- */
let nRec = null;
function nMicInit() {
  if ($('nMic')) return;
  const b = document.createElement('button'); b.id = 'nMic'; b.setAttribute('aria-label', 'Record a voice memo'); b.title = 'Record a voice memo'; b.innerHTML = N_MIC;
  b.addEventListener('click', () => nRec ? nRecStop() : nRecStart());
  document.body.appendChild(b);
  const p = document.createElement('div'); p.id = 'nRecBox'; p.hidden = true; document.body.appendChild(p);
}
function nRecDraw(status) {
  const p = $('nRecBox'); if (!p) return;
  if (!nRec && !status) { p.hidden = true; p.innerHTML = ''; $('nMic').classList.remove('on'); return; }
  p.hidden = false; $('nMic').classList.toggle('on', !!nRec);
  const live = nRec ? (nRec.final + ' ' + nRec.interim).trim() : '';
  p.innerHTML = nRec ? `<div class="nrech"><i class="nrecdot"></i><b id="nRecT">${nClock((Date.now() - nRec.t0) / 1000)}</b><button data-act="nrecstop">Stop</button><button class="link" data-act="nreccancel">Cancel</button></div><p class="nreclive">${esc(live) || (nRec.sr ? '<span class="mute">Listening...</span>' : '<span class="mute">Recording. The transcript comes when you stop.</span>')}</p>`
    : `<div class="nrech"><span>${esc(status)}</span></div>`;
}
async function nRecStart() {
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({audio: true}); }
  catch (e) { return flash('INP needs the microphone to record. Allow it for this site, then try again.'); }
  const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'].find(t => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || '';
  const mr = new MediaRecorder(stream, mime ? {mimeType: mime, audioBitsPerSecond: 48000} : undefined);
  const chunks = [];   // (its own list: the last piece arrives after Stop)
  nRec = {mr, stream, chunks, t0: Date.now(), final: '', interim: '', sr: null, cancel: false};
  mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  mr.start(1000);
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;   // what you say, shown as you say it (only a preview)
  if (SR) {
    const sr = new SR(); sr.continuous = true; sr.interimResults = true; sr.lang = navigator.language || 'en-US';
    sr.onresult = e => { let fin = '', int = ''; for (let i = 0; i < e.results.length; i++) (e.results[i].isFinal ? (fin += e.results[i][0].transcript + ' ') : (int += e.results[i][0].transcript)); nRec.final = fin.trim(); nRec.interim = int; nRecDraw(); };
    sr.onend = () => { if (nRec && nRec.sr === sr && nRec.mr.state === 'recording') try { sr.start(); } catch (e) {} };   // (it stops itself after a pause: keep it going)
    try { sr.start(); nRec.sr = sr; } catch (e) {}
  }
  nRec.tick = setInterval(() => { const t = $('nRecT'); if (t && nRec) t.textContent = nClock((Date.now() - nRec.t0) / 1000); }, 500);
  nRecDraw();
}
function nRecEnd() {
  const r = nRec; if (!r) return null; nRec = null;
  clearInterval(r.tick); if (r.sr) { const sr = r.sr; r.sr = null; try { sr.stop(); } catch (e) {} }
  r.stream.getTracks().forEach(t => t.stop());
  return r;
}
document.addEventListener('click', ev => {
  const b = ev.target.closest && ev.target.closest('[data-act="nrecstop"],[data-act="nreccancel"]'); if (!b) return;
  if (b.dataset.act === 'nrecstop') nRecStop();
  else { const r = nRecEnd(); if (r) { r.cancel = true; try { r.mr.stop(); } catch (e) {} } nRecDraw(); }
});
async function nRecStop() {
  const r = nRecEnd(); if (!r) return;
  const done = new Promise(res => { r.mr.onstop = res; }); try { r.mr.stop(); } catch (e) {} await done;
  if (r.cancel) return nRecDraw();
  return nMemoSave(new Blob(r.chunks, {type: (r.mr.mimeType || 'audio/webm').split(';')[0]}), (r.final + ' ' + r.interim).trim(), r.t0);
}
async function nMemoSave(blob, live, t0) {   // a recording becomes a memo: kept, transcribed, put in the writing
  const wall = (Date.now() - t0) / 1000, id = qId('mm');
  nRecDraw('Saving the recording...');
  try {
    const {peaks, dur} = await nPeaks(blob).catch(() => ({peaks: [], dur: wall}));
    const up = await fetch('/api/inp/audio?id=' + id, {method: 'POST', headers: {...await nAuth(), 'content-type': blob.type}, body: blob});
    if (!up.ok) throw new Error((await up.json().catch(() => ({}))).error || 'The recording could not be saved');
    const m = {id, kind: 'memo', is_public: false, created: new Date(t0).toISOString(), dur: dur || wall, mime: blob.type, peaks, live: live || undefined, status: 'transcribing'};
    await nUpsert([m]);
    nRecDraw('Writing the transcript...');
    let words = null, text0 = '';
    for (let k = 0; k < 2 && !(words && words.length); k++) try {   // (once more if nothing came back)
      const tr = await fetch('/api/inp/transcribe?id=' + id, {method: 'POST', headers: {...await nAuth(), 'content-type': 'application/json'}, body: JSON.stringify({prompt: nVocabPrompt()})});
      const j = await tr.json(); if (!tr.ok) throw new Error(j.error || 'no transcript');
      let ws = j.words || [];
      if (!ws.length && j.text) { const t = j.text.split(/\s+/).filter(Boolean), D = m.dur || wall; ws = t.map((w, i) => ({w, s: D * i / t.length, e: D * (i + 1) / t.length, guess: true})); }   // (words without times: spread over the recording)
      words = nVocabFix(ws); text0 = j.text || words.map(w => w.w).join(' ');
    } catch (e) { words = null; }
    if (!words || !words.length) {   // no transcript from the speech-to-text: the preview, spread evenly over the recording
      const ws = live.split(/\s+/).filter(Boolean), D = m.dur || wall;
      words = ws.map((w, i) => ({w, s: D * i / ws.length, e: D * (i + 1) / ws.length, guess: true}));
    }
    const mm = {...m, words, text0: text0 || undefined, status: words.length ? undefined : 'failed'};
    await nUpsert([mm]);
    await nMemoPut(mm);
    nRecDraw(); flash(words.length ? 'Voice memo saved' : 'Voice memo saved (no words heard)');
  } catch (e) { nRecDraw(); flash(e.message || 'The voice memo could not be saved'); }
}
async function nPeaks(blob, n = 96) {   // the waveform's bars (and the length), from the recording itself
  const AC = window.AudioContext || window.webkitAudioContext, ac = new AC();
  try {
    const buf = await ac.decodeAudioData(await blob.arrayBuffer()), d = buf.getChannelData(0), step = Math.max(1, Math.floor(d.length / n)), out = [];
    for (let i = 0; i < n; i++) { let s = 0; const a = i * step, b = Math.min(d.length, a + step); for (let k = a; k < b; k++) s += d[k] * d[k]; out.push(Math.sqrt(s / Math.max(1, b - a))); }
    const mx = Math.max(...out, 1e-6);
    return {peaks: out.map(v => Math.round(Math.pow(v / mx, 0.7) * 100) / 100), dur: buf.duration};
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
  if (page === 'inp' && nQ && nId === N_HUB && !nHist && !nArch) {   // in the Dochub: on a line of its own where the cursor is
    const r = nQ.getSelection() || {index: nQ.getLength() - 1}, [ln, off] = nQ.getLine(r.index); let at = r.index - (off || 0);
    let d = new D();
    if (ln && ln.length() > 1) { at = at + ln.length() - 1; d = d.retain(at).insert('\n'); at += 1; } else d = d.retain(at);
    nQ.updateContents(d.concat(body), 'user'); nQ.setSelection(at + body.length(), 0, 'silent');
    return;
  }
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
