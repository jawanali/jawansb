/* The behind-the-scenes part of jawansb.com. Every page and file is served straight from public/ as before;
   only addresses starting with /api/ come here. This is the one place the Resend key (the RESEND_API_KEY secret
   in Cloudflare) is used, so it never reaches anyone's browser.

   /api/subscribe   someone typed their email on /newsletter: send them a "click to confirm" email
   /api/confirm     they clicked it: add them to the newsletter list in Resend
   /api/test        (you only) send this issue to your own inbox
   /api/schedule    (you only) hand this issue to Resend to send to everyone at the chosen time
   /api/unschedule  (you only) cancel a scheduled issue
   /api/health      says whether the key is set up (never shows the key)
   /api/gcal/...    (you only) EXPRO's link to your Google Calendar: see GOOGLE CALENDAR below
   /api/backup/...  (your Mac's backup only) everything saved, for the copy on your Mac: see BACKUP below */

const OWNER = 'jawanali@gmail.com';
// EXPRO's code: kept out of public/ and bundled into this server as text, so only your login can get it (/api/expro)
import q1 from './expro/q-model.js'; import q2 from './expro/q-set.js'; import q3 from './expro/q-log.js'; import q4 from './expro/q-cal.js'; import q19 from './expro/q-list.js'; import q20 from './expro/q-stat.js';
import q5 from './expro/q-google.js'; import q6 from './expro/q-mood.js'; import q7 from './expro/q-streak.js'; import q8 from './expro/q-page.js'; import q9 from './expro/q-convert.js'; import q10 from './expro/q-inp.js'; import q11 from './expro/q-inp-tags.js'; import q12 from './expro/q-inp-hub.js'; import q13 from './expro/q-inp-memo.js'; import q14 from './expro/q-game.js'; import q15 from './expro/q-inp-words.js'; import q16 from './expro/q-inp-log.js'; import q17 from './expro/q-inp-calc.js'; import q18 from './expro/q-inp-off.js'; import q21 from './expro/q-inp-guard.js'; import q22 from './expro/q-inp-doc.js'; import q23 from './expro/q-inp-table.js'; import q24 from './expro/q-inp-draw.js'; import q25 from './expro/q-inp-mend.js'; import q26 from './expro/q-inp-back.js';
const EXPRO_CODE = [q1, q2, q3, q4, q19, q20, q5, q6, q7, q14, q8, q9, q10, q11, q12, q13, q15, q16, q17, q18, q21, q22, q23, q24, q25, q26].join('\n;\n');
// its version (a fingerprint of the code): your browser keeps a copy of EXPRO's code and fetches it again only when this changes
const EXPRO_V = (() => { let h = 2166136261; for (let i = 0; i < EXPRO_CODE.length; i++) { h ^= EXPRO_CODE.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + '-' + EXPRO_CODE.length.toString(36); })();
const FROM_ADDR = 'newsletter@jawansb.com';
const LIST = 'Newsletter';   // the name of the subscriber list (a "segment") in Resend; made automatically if missing
const SB_URL = 'https://kbrizeqpoiqgimewxixw.supabase.co', SB_KEY = 'sb_publishable_sGD5U1QpwoL4Aa4zO28c4w_0IjhUAJm';
const CONFIRM_DAYS = 7;   // how long a confirm link keeps working

// your design (saved at /newsletter/design) lives in the public Settings record: the sender name and the confirm email come from it
async function design() {
  const r = await fetch(SB_URL + '/rest/v1/items?id=eq.settings&select=data', {headers: {apikey: SB_KEY}}).catch(() => null);
  const l = r && r.ok ? await r.json().catch(() => []) : [];
  return (l[0] && l[0].data) || {};
}
const fromOf = st => { const n = String((st.nlDesign || {}).fromName || '').replace(/["<>\r\n\\]/g, '').trim().slice(0, 60) || 'Jawan'; return `"${n}" <${FROM_ADDR}>`; };
const json = (o, status = 200) => new Response(JSON.stringify(o), {status, headers: {'content-type': 'application/json'}});
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const okEmail = e => typeof e === 'string' && e.length <= 254 && /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(e);

// talk to Resend. FAKE_SEND=1 (only in the local test copy) logs instead of sending anything
async function resend(env, method, path, body) {
  if (env.FAKE_SEND === '1') { console.log('[fake resend]', method, path, JSON.stringify(body || {}).slice(0, 300)); return {id: 'fake-' + Date.now(), data: [{id: 'fake-list', name: LIST}]}; }
  if (!env.RESEND_API_KEY) throw new Error('The RESEND_API_KEY secret is not set in Cloudflare.');
  const r = await fetch('https://api.resend.com' + path, {method, headers: {authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json'}, body: body ? JSON.stringify(body) : undefined});
  const o = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(o.message || 'Resend said ' + r.status); e.status = r.status; throw e; }
  return o;
}
// the subscriber list's id: the segment called "Newsletter", made the first time it's needed
let listId = null;
async function list(env) {
  if (listId) return listId;
  const l = (await resend(env, 'GET', '/segments')).data || [];
  const hit = l.find(s => s.name === LIST);
  listId = hit ? hit.id : (await resend(env, 'POST', '/segments', {name: LIST})).id;
  return listId;
}

// a confirm link carries a signature, so nobody can add an address without getting the email first
async function sign(env, text) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode('confirm:' + (env.RESEND_API_KEY || 'dev')), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']);
  const s = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(text));
  return [...new Uint8Array(s)].map(b => b.toString(16).padStart(2, '0')).join('');
}

// you only: the request must carry your Supabase login, and it must be your account
async function isOwner(req) {
  const auth = req.headers.get('authorization') || '';
  if (!auth.startsWith('Bearer ')) return false;
  const r = await fetch(SB_URL + '/auth/v1/user', {headers: {apikey: SB_KEY, authorization: auth}});
  if (!r.ok) return false;
  const u = await r.json();
  return (u.email || '').toLowerCase() === OWNER;
}

const page = (title, msg) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<body style="margin:0;background:#313E50;color:#cae2ff;font:17px/1.6 Georgia,serif;padding:60px 20px;text-align:center"><h1 style="font-weight:400">${esc(title)}</h1><p>${msg}</p><p><a style="color:#cae2ff" href="/exp">Go to jawansb.com →</a></p></body>`;

// the original confirm email, used until you save a design
const confirmEmail = link => `<div style="background:#313E50;padding:40px 16px;font-family:Georgia,'Times New Roman',serif;color:#cae2ff">
<div style="max-width:520px;margin:0 auto;background:#3a435e;padding:28px 28px 22px;border:1px solid #4a5573">
<h1 style="margin:0 0 14px;font-weight:400;font-size:24px">Your Weekly Dose of Jawan</h1>
<p style="margin:0 0 18px;line-height:1.6">Someone (hopefully you) asked to get my newsletter at this address. Click below to confirm, and the next issue will land in your inbox on Monday.</p>
<p style="margin:0 0 20px"><a href="${esc(link)}" style="display:inline-block;background:#cae2ff;color:#313E50;text-decoration:none;padding:10px 20px;font-family:Arial,sans-serif;font-size:14px;letter-spacing:1px">CONFIRM</a></p>
<p style="margin:0;font-size:13px;color:#8d9aab">Didn't ask for this? Ignore this email and you won't hear from me.</p>
</div></div>`;

/* --- GOOGLE CALENDAR. You connect once from EXPRO: Google asks you to allow it, then sends back a "refresh token" (a long-lived
       pass to your calendar). It's locked (AES-GCM) with the GCAL_KEY secret before it leaves here, and EXPRO keeps only the
       locked copy in your private settings, so the pass itself never sits in a browser or the database. Every sync, EXPRO
       sends the locked copy back with your login; only this code can unlock it, and only for you.
       Needs three Cloudflare secrets: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET (from Google Cloud) and GCAL_KEY (any long random text).
       /api/gcal/status    whether the secrets are set
       /api/gcal/start     (you) the Google "allow EXPRO" page to send you to
       /api/gcal/callback  Google sends you back here; on to /expro with the locked pass
       /api/gcal/calendars (you) your calendars, to pick which ones EXPRO shows
       /api/gcal/times     (you) make new events and move existing ones (date and times only), then return the picked calendars' events in a date range --- */
// events on any of your calendars, and the list of calendars you have (names and colors only)
const GCAL_SCOPE = 'https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.calendarlist.readonly';
const GAPI = 'https://www.googleapis.com/calendar/v3';
const gCal = cal => GAPI + '/calendars/' + encodeURIComponent(cal || 'primary');
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
async function gKey(env, use) {
  const raw = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(use + ':' + env.GCAL_KEY));
  return use === 'lock' ? crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']) : crypto.subtle.importKey('raw', raw, {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']);
}
export async function gLock(env, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), ct = await crypto.subtle.encrypt({name: 'AES-GCM', iv}, await gKey(env, 'lock'), new TextEncoder().encode(text));
  const out = new Uint8Array(12 + ct.byteLength); out.set(iv); out.set(new Uint8Array(ct), 12); return b64u(out);
}
export async function gUnlock(env, blob) {
  const b = unb64u(blob); return new TextDecoder().decode(await crypto.subtle.decrypt({name: 'AES-GCM', iv: b.slice(0, 12)}, await gKey(env, 'lock'), b.slice(12)));
}
export async function gSign(env, text) { return b64u(await crypto.subtle.sign('HMAC', await gKey(env, 'state'), new TextEncoder().encode(text))); }
const gRedirect = u => (/^(localhost|127\.0\.0\.1)$/.test(u.hostname) ? u.origin : 'https://jawansb.com') + '/api/gcal/callback';
const okOrigin = o => /^https:\/\/(www\.)?jawansb\.com$|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o);
async function gToken(env, params) {
  const r = await fetch('https://oauth2.googleapis.com/token', {method: 'POST', headers: {'content-type': 'application/x-www-form-urlencoded'},
    body: new URLSearchParams({client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, ...params})});
  const o = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(o.error_description || o.error || 'Google said ' + r.status); e.code = o.error; throw e; }
  return o;
}
async function gFetch(tok, method, path, body) {
  const r = await fetch(path, {method, headers: {authorization: 'Bearer ' + tok, 'content-type': 'application/json'}, body: body ? JSON.stringify(body) : undefined});
  if (r.status === 204 || r.status === 410 || (method === 'DELETE' && r.status === 404)) return {};   // already gone: fine
  const o = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((o.error && o.error.message) || 'Google Calendar said ' + r.status);
  return o;
}
async function gcal(req, env, u, p, body) {
  const ready = !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.GCAL_KEY);
  if (p === 'gcal/status') return json({ready});
  if (!ready) return json({error: 'Google Calendar isn’t set up yet (the Cloudflare secrets are missing).'}, 503);
  if (p === 'gcal/start' && req.method === 'POST') {
    if (!await isOwner(req)) return json({error: 'Log in first.'}, 401);
    const o = okOrigin(body.origin) ? body.origin : 'https://jawansb.com', st = b64u(new TextEncoder().encode(JSON.stringify({o, x: Date.now() + 15 * 6e4})));
    const q = new URLSearchParams({client_id: env.GOOGLE_CLIENT_ID, redirect_uri: gRedirect(u), response_type: 'code', scope: GCAL_SCOPE, access_type: 'offline', prompt: 'consent', state: st + '.' + await gSign(env, st)});
    return json({url: 'https://accounts.google.com/o/oauth2/v2/auth?' + q});
  }
  if (p === 'gcal/callback') {
    const [st, sig] = (u.searchParams.get('state') || '').split('.');
    let o = 'https://jawansb.com';
    try {
      if (!st || sig !== await gSign(env, st)) throw new Error('bad link');
      const s = JSON.parse(new TextDecoder().decode(unb64u(st))); o = s.o;
      if (Date.now() > s.x) throw new Error('that took too long, try again');
      if (u.searchParams.get('error')) throw new Error(u.searchParams.get('error'));
      const t = await gToken(env, {grant_type: 'authorization_code', code: u.searchParams.get('code'), redirect_uri: gRedirect(u)});
      if (!t.refresh_token) throw new Error('Google didn’t send a pass, try again');
      return Response.redirect(o + '/expro#gcal=' + await gLock(env, t.refresh_token), 303);
    } catch (e) { return Response.redirect((okOrigin(o) ? o : 'https://jawansb.com') + '/expro#gcalerr=' + encodeURIComponent(e.message), 303); }
  }
  if (p === 'gcal/sync') return json({error: 'EXPRO was updated: reload the page'}, 409);   // a tab left open from before version 0.0.6
  if ((p === 'gcal/times' || p === 'gcal/calendars') && req.method === 'POST') {
    if (!await isOwner(req)) return json({error: 'Log in first.'}, 401);
    let tok;
    try { tok = (await gToken(env, {grant_type: 'refresh_token', refresh_token: await gUnlock(env, body.blob || '')})).access_token; }
    catch (e) { return json({error: 'reconnect', why: e.message}, 401); }
    if (p === 'gcal/calendars') {
      let l;
      try { l = await gFetch(tok, 'GET', GAPI + '/users/me/calendarList?maxResults=250'); }
      catch (e) { return json({error: 'reconnect', why: e.message}, 401); }   // connected before calendars could be listed: connect again
      return json({ok: true, calendars: (l.items || []).filter(c => !c.deleted).map(c => ({id: c.primary ? 'primary' : c.id, name: c.summaryOverride || c.summary, color: c.backgroundColor,
        write: ['owner', 'writer'].includes(c.accessRole), shown: !!c.selected, primary: !!c.primary}))});
    }
    // SAFETY: this can make a new event, and change the date and times of one that exists. Nothing else: whatever is asked,
    // only start and end are passed on to Google, and there is no way to rename or delete an event from here.
    const when = t => { const o = {}; ['date', 'dateTime', 'timeZone'].forEach(k => { if (t && k in t) o[k] = t[k]; }); return o; };
    const results = [];
    for (const op of (body.ops || []).slice(0, 200)) {   // EXPRO's changes, in order
      try {
        const c = gCal(op.cal);   // the calendar it's on (or goes to)
        if (op.op === 'insert') {
          const ev = {...op.ev, extendedProperties: {private: {jsbq: String(op.ref)}}};
          // already made once (the answer got lost on the way back)? Use that one, never a second copy
          const was = ((await gFetch(tok, 'GET', c + '/events?' + new URLSearchParams({privateExtendedProperty: 'jsbq=' + op.ref, maxResults: '1'}))).items || []).find(x => x.status !== 'cancelled');
          const g = was ? await gFetch(tok, 'PATCH', c + '/events/' + encodeURIComponent(was.id) + '?sendUpdates=none', {start: when(op.ev.start), end: when(op.ev.end)}) : await gFetch(tok, 'POST', c + '/events?sendUpdates=none', ev);
          results.push({ref: op.ref, gid: g.id, updated: g.updated, cal: op.cal});
        }
        else if (op.op === 'times') {
          const at = c + '/events/' + encodeURIComponent(op.gid), cur = await gFetch(tok, 'GET', at).catch(e => { if (/not found|said 404/i.test(e.message)) return {}; throw e; });
          if (!cur.id || cur.status === 'cancelled') { results.push({ref: op.ref, gone: true}); continue; }   // deleted in Google
          const g = await gFetch(tok, 'PATCH', at + '?sendUpdates=none', {start: when(op.ev.start), end: when(op.ev.end)}); results.push({ref: op.ref, gid: g.id, updated: g.updated, cal: op.cal});
        }
        else results.push({ref: op.ref, error: 'not allowed'});
      } catch (e) { results.push({ref: op.ref, error: e.message}); }
    }
    const events = [], read = [], failed = [], moved = [], lost = [];
    let name = '', more = false;
    const toEv = (e, cal) => ({id: e.id, cal, rid: e.recurringEventId, title: e.summary || '(no title)', notes: e.description, start: e.start, end: e.end, updated: e.updated,
      mine: e.extendedProperties && e.extendedProperties.private && e.extendedProperties.private.jsbq, old: (e.extendedProperties && e.extendedProperties.private && e.extendedProperties.private.expro) || undefined, allDay: !!(e.start && e.start.date)});
    for (const cal of [...new Set(body.cals && body.cals.length ? body.cals : ['primary'])].slice(0, 25)) {   // each calendar you picked
      let page = '';
      try {
        do {
          const l = await gFetch(tok, 'GET', gCal(cal) + '/events?' + new URLSearchParams({singleEvents: 'true', orderBy: 'startTime', maxResults: '2500', timeMin: body.timeMin, timeMax: body.timeMax, ...(page ? {pageToken: page} : {})}));
          if (cal === 'primary') name = l.summary || name;
          (l.items || []).filter(e => e.status !== 'cancelled').forEach(e => events.push(toEv(e, cal)));
          page = l.nextPageToken;
        } while (page && events.length < 20000);
        read.push(cal);
      } catch (e) { failed.push({cal, error: e.message}); }   // one calendar failing doesn't stop the others
    }
    // the quests' events that weren't in there: deleted in Google ("lost"), or only moved to another calendar or far away?
    // Looked up one by one, and anything unclear (an error, a calendar that couldn't be read) is left alone.
    const here = new Set(events.map(e => e.cal + ':' + e.id)), from = +new Date(body.timeMin) + 2 * 864e5, to = +new Date(body.timeMax) - 2 * 864e5;
    let left = 20;   // lookups per sync; the rest wait for the next one
    const look = async (cal, id) => {   // the event, or null if it isn't there
      left--; const r = await fetch(gCal(cal) + '/events/' + encodeURIComponent(id), {headers: {authorization: 'Bearer ' + tok}});
      if (r.status === 404 || r.status === 410) return null;
      if (!r.ok) throw new Error('Google Calendar said ' + r.status);
      const e = await r.json(); return e.status === 'cancelled' ? null : e;
    };
    for (const c of (body.check || [])) {
      if (here.has(c.cal + ':' + c.gid) || !read.includes(c.cal)) continue;
      const other = events.find(e => e.id === c.gid); if (other) { moved.push({ref: c.ref, cal: other.cal}); continue; }
      const rest = (body.all || []).filter(x => x !== c.cal).slice(0, 15);
      if (left < 1 + rest.length) { more = true; break; }
      try {
        const e = await look(c.cal, c.gid);
        if (e) { const s = +new Date(e.start.dateTime || e.start.date), f = +new Date(e.end.dateTime || e.end.date); if (s > from && f < to) lost.push(c.ref); else events.push(toEv(e, c.cal)); continue; }   // (in range but not listed: a repeat that was cut off)
        let cal = null; for (const x of rest) { const o = await look(x, c.gid); if (o) { cal = x; events.push(toEv(o, x)); break; } }
        if (cal) moved.push({ref: c.ref, cal}); else lost.push(c.ref);
      } catch (e) { /* not sure: leave it */ }
    }
    return json({ok: true, calendar: name, results, events, read, failed, moved, lost, more});
  }
  return json({error: 'Not found'}, 404);
}

// INP voice memos (for you only): /api/inp/audio?id= (POST the recording, GET it back), /api/inp/transcribe?id= (its words, each with its time)
function b64of(buf) { let s = ''; const a = new Uint8Array(buf); for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); }
async function inpApi(req, env, u, p) {
  if (env.FAKE_OWNER !== '1' && !await isOwner(req)) return json({error: 'Log in first.'}, 401);
  if (p === 'inp/live' && req.method === 'POST') {   // what's been said so far while recording: just the words, nothing kept
    const buf = await req.arrayBuffer(); if (!buf.byteLength) return json({text: ''});
    if (buf.byteLength > 12e6) return json({error: 'Too long for a live preview.'}, 413);
    const prompt = decodeURIComponent(req.headers.get('x-prompt') || '').slice(0, 800);
    try {
      const r = await env.AI.run('@cf/openai/whisper-large-v3-turbo', {audio: b64of(buf), ...(prompt ? {initial_prompt: prompt} : {})});
      return json({text: String(r.text || '').trim()});
    } catch (e) { return json({text: '', error: 'not yet'}); }
  }
  const id = u.searchParams.get('id') || '';
  if (!/^(mm|im)-[a-z0-9]+$/.test(id)) return json({error: 'Bad memo id.'}, 400);   // (mm-: a voice memo, im-: a picture)
  if (p === 'inp/audio' && req.method === 'POST') {
    const buf = await req.arrayBuffer(); if (!buf.byteLength) return json({error: 'No audio.'}, 400);
    await env.AUDIO.put(id, buf, {metadata: {type: req.headers.get('content-type') || 'audio/webm', at: Date.now()}});
    return json({ok: true, bytes: buf.byteLength});
  }
  if (p === 'inp/audio') {
    const r = await env.AUDIO.getWithMetadata(id, {type: 'arrayBuffer'}); if (!r.value) return json({error: 'Not found'}, 404);
    return new Response(r.value, {headers: {'content-type': (r.metadata && r.metadata.type) || 'audio/webm', 'cache-control': 'private, max-age=31536000'}});
  }
  if (p === 'inp/transcribe' && req.method === 'POST') {
    const body = await req.json().catch(() => ({}));
    const buf = await env.AUDIO.get(id, {type: 'arrayBuffer'}); if (!buf) return json({error: 'Not found'}, 404);
    const r = await env.AI.run('@cf/openai/whisper-large-v3-turbo', {audio: b64of(buf), ...(body.prompt ? {initial_prompt: String(body.prompt).slice(0, 800)} : {})});
    const words = [];
    (r.segments || []).forEach(s => (s.words || []).forEach(w => words.push({w: String(w.word || '').trim(), s: +w.start || 0, e: +w.end || 0})));
    return json({ok: true, text: String(r.text || '').trim(), words: words.filter(w => w.w), dur: r.transcription_info && r.transcription_info.duration});
  }
  return json({error: 'Not found'}, 404);
}

/* BACKUP: your Mac copies everything here, on its own, every hour (tools/inp-backup.mjs). It needs the backup key (the
   BACKUP_KEY secret, also kept on your Mac) and reads the database with the SB_SERVICE secret (Supabase's secret key),
   which never leaves this server. Read only: nothing here can change or delete anything.
   /api/backup/items?offset=0   up to 1000 saved items (every page, post, log, tag, passage and change), in order
   /api/backup/audio            the list of voice memo recordings;  /api/backup/audio?id=mm-...  one recording */
async function backupApi(req, env, u, p) {
  const k = req.headers.get('x-backup-key') || '';
  const want = env.BACKUP_KEY || '', ok = want.length >= 32 && k.length === want.length && crypto.subtle.timingSafeEqual(new TextEncoder().encode(k), new TextEncoder().encode(want));   // (compared without giving away how close a guess was)
  if (!ok) return json({error: 'Not allowed.'}, 401);
  if (p === 'backup/items') {
    if (!env.SB_SERVICE) return json({error: 'The SB_SERVICE secret is not set.'}, 500);
    const off = Math.max(0, parseInt(u.searchParams.get('offset') || '0', 10) || 0), h = {apikey: env.SB_SERVICE};
    if (env.SB_SERVICE.startsWith('eyJ')) h.authorization = 'Bearer ' + env.SB_SERVICE;   // (the older kind of key)
    const r = await fetch(`${SB_URL}/rest/v1/items?select=*&order=id.asc&limit=1000&offset=${off}`, {headers: h});
    if (!r.ok) return json({error: 'Database: ' + r.status + ' ' + (await r.text()).slice(0, 300)}, 502);
    return new Response(await r.text(), {headers: {'content-type': 'application/json', 'cache-control': 'no-store'}});
  }
  // Command+S in INP leaves a request (the "bkask" item: when you asked); your Mac checks it every few seconds, makes the
  // backup, and says here when it's done (only if no newer request came in meanwhile), which INP shows you
  if (p === 'backup/ask' || p === 'backup/done') {
    if (!env.SB_SERVICE) return json({error: 'The SB_SERVICE secret is not set.'}, 500);
    const h = {apikey: env.SB_SERVICE, 'content-type': 'application/json'}; if (env.SB_SERVICE.startsWith('eyJ')) h.authorization = 'Bearer ' + env.SB_SERVICE;
    const r = await fetch(`${SB_URL}/rest/v1/items?id=eq.bkask&select=data`, {headers: h}); if (!r.ok) return json({error: 'Database: ' + r.status}, 502);
    const d = ((await r.json())[0] || {}).data || {};
    if (p === 'backup/ask') return json({asked: d.asked || null, done: d.done || null});
    const b = await req.json().catch(() => ({}));
    if (!b.asked || b.asked !== d.asked) return json({ok: false, newer: true});   // (you pressed Command+S again meanwhile: that one's next)
    const w = await fetch(`${SB_URL}/rest/v1/items?id=eq.bkask`, {method: 'PATCH', headers: h, body: JSON.stringify({data: {...d, done: b.asked, doneAt: new Date().toISOString(), file: String(b.file || '').slice(0, 200)}})});
    return w.ok ? json({ok: true}) : json({error: 'Database: ' + w.status}, 502);
  }
  if (p === 'backup/audio') {
    const id = u.searchParams.get('id');
    if (!id) { const keys = []; let cur; do { const l = await env.AUDIO.list({cursor: cur}); l.keys.forEach(x => keys.push({id: x.name, type: x.metadata && x.metadata.type, at: x.metadata && x.metadata.at})); cur = l.list_complete ? null : l.cursor; } while (cur); return json({memos: keys}); }
    const r = await env.AUDIO.getWithMetadata(id, {type: 'arrayBuffer'}); if (!r.value) return json({error: 'Not found'}, 404);
    return new Response(r.value, {headers: {'content-type': (r.metadata && r.metadata.type) || 'audio/webm', 'cache-control': 'no-store'}});
  }
  return json({error: 'Not found'}, 404);
}

async function api(req, env, u) {
  if (u.pathname.startsWith('/api/backup/')) return backupApi(req, env, u, u.pathname.slice(5));
  if (u.pathname.startsWith('/api/inp/')) return inpApi(req, env, u, u.pathname.slice(5));
  const p = u.pathname.slice(5), body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};
  if (p.startsWith('gcal/')) return gcal(req, env, u, p, body);
  if (p === 'expro-v') return new Response(EXPRO_V, {headers: {'content-type': 'text/plain', 'cache-control': 'no-store'}});   // (just the version; says nothing else)
  if (p === 'expro') {   // EXPRO's code, for you only (FAKE_OWNER=1 exists only in the local test copy)
    if (env.FAKE_OWNER !== '1' && !await isOwner(req)) return json({error: 'Log in first.'}, 401);
    return new Response(EXPRO_CODE, {headers: {'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'private, no-store', 'x-expro-v': EXPRO_V}});
  }

  if (p === 'health') return json({ok: true, key: !!env.RESEND_API_KEY, fake: env.FAKE_SEND === '1', host: u.hostname});

  if (p === 'subscribe' && req.method === 'POST') {
    const email = String(body.email || '').trim().toLowerCase();
    if (body.website) return json({ok: true});   // the hidden box only robots fill in
    if (!okEmail(email)) return json({error: 'That doesn’t look like an email address.'}, 400);
    const exp = Date.now() + CONFIRM_DAYS * 864e5;
    const link = `${u.origin}/api/confirm?e=${encodeURIComponent(email)}&x=${exp}&s=${await sign(env, email + '|' + exp)}`;
    const st = await design(), c = st.nlConfirm || {}, fill = t => String(t).replaceAll('{{LINK}}', link);
    await resend(env, 'POST', '/emails', {from: fromOf(st), to: [email], reply_to: OWNER, subject: c.subject || 'Confirm: Your Weekly Dose of Jawan',
      html: c.html ? String(c.html).replaceAll('{{LINK}}', esc(link)) : confirmEmail(link),
      text: c.text ? fill(c.text) : `Someone (hopefully you) asked to get my newsletter at this address. Confirm here: ${link}\n\nDidn't ask for this? Ignore this email.`});
    return json({ok: true});
  }

  if (p === 'confirm') {
    const email = (u.searchParams.get('e') || '').toLowerCase(), exp = +u.searchParams.get('x') || 0, s = u.searchParams.get('s') || '';
    const html = (t, m, st = 200) => new Response(page(t, m), {status: st, headers: {'content-type': 'text/html; charset=utf-8'}});
    if (!okEmail(email) || s !== await sign(env, email + '|' + exp)) return html('That link didn’t work', 'Try signing up again at <a style="color:#cae2ff" href="/newsletter">jawansb.com/newsletter</a>.', 400);
    if (Date.now() > exp) return html('That link expired', 'Sign up again at <a style="color:#cae2ff" href="/newsletter">jawansb.com/newsletter</a> and you’ll get a fresh one.', 400);
    const seg = await list(env);
    try { await resend(env, 'POST', '/contacts', {email, unsubscribed: false, segments: [{id: seg}]}); }
    catch (e) {   // already a contact (e.g. they unsubscribed once and came back): switch them back on and put them on the list
      if (!e.status || e.status >= 500) throw e;
      await resend(env, 'PATCH', '/contacts/' + encodeURIComponent(email), {unsubscribed: false});
      const c = await resend(env, 'GET', '/contacts/' + encodeURIComponent(email));
      await resend(env, 'POST', `/contacts/${c.id}/segments/${seg}`).catch(() => {});   // already on it: fine
    }
    return Response.redirect(u.origin + '/newsletter?joined=1', 303);
  }

  // everything below is for you only
  if (!['test', 'schedule', 'unschedule'].includes(p) || req.method !== 'POST') return json({error: 'Not found'}, 404);
  if (!await isOwner(req)) return json({error: 'Log in first.'}, 401);
  const {subject, html} = body;
  if (p !== 'unschedule' && (!subject || !html)) return json({error: 'Nothing to send.'}, 400);

  if (p === 'test') {
    await resend(env, 'POST', '/emails', {from: fromOf(await design()), to: [OWNER], subject: '[Test] ' + subject, html: html.replaceAll('{{{RESEND_UNSUBSCRIBE_URL}}}', '#')});
    return json({ok: true});
  }
  if (p === 'unschedule' || body.replace) {   // cancel the old scheduled copy (rescheduling with changes = cancel, then schedule again)
    const id = p === 'unschedule' ? body.id : body.replace;
    if (id) await resend(env, 'DELETE', '/broadcasts/' + encodeURIComponent(id)).catch(e => { if (p === 'unschedule' && e.status !== 404) throw e; });
    if (p === 'unschedule') return json({ok: true});
  }
  const at = new Date(body.at);
  if (isNaN(at) || at < Date.now() + 60e3) return json({error: 'Pick a send time in the future.'}, 400);
  const b = await resend(env, 'POST', '/broadcasts', {segment_id: await list(env), from: fromOf(await design()), reply_to: OWNER, subject, html, name: subject, send: true, scheduled_at: at.toISOString()});
  return json({ok: true, id: b.id});
}

export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (!u.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    try { return await api(req, env, u); }
    catch (e) { console.log('api error', e.message); return json({error: e.message}, 500); }
  }
};
