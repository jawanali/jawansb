#!/usr/bin/env node
/* THE BACKUP ON YOUR MAC. Your Mac runs this on its own every hour (set up once with tools/inp-backup-setup.sh).
   It copies everything saved on jawansb.com into a folder in your home folder, "INP Backup":
     data/2026-12-11.json   every item in the database, exactly as saved: the Dochub with its formatting and full
                            history, every passage, every tag (levels, nesting, your order, blank lines), and
                            everything from EXP, EXPRO and the blog too. One file per day (the day's latest copy).
                            This is the complete copy: INP could be put back together from it.
     audio/                 your voice memo recordings
     Readable/Dochub.md     your writing as plain Markdown, to read anywhere
     Readable/Tags/*.md     each tag's page: its passages, the tags it's inside and the tags it holds
     backup-log.txt         when each backup ran, and how it went
   Only reads: it can't change anything on the site. The backup key lives outside this folder (in
   ~/Library/Application Support/jawansb-backup), so syncing this folder somewhere never copies the key.
   Test: node tools/inp-backup.mjs --from saved.json --to /some/folder (makes the folder from a saved file, no internet). */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const arg = n => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const HOME = os.homedir(), CONF = path.join(HOME, 'Library/Application Support/jawansb-backup');
const OUT = arg('--to') || path.join(HOME, 'INP Backup'), SITE = process.env.BACKUP_SITE || 'https://jawansb.com';
const LOG = path.join(OUT, 'backup-log.txt');
const log = msg => {
  fs.mkdirSync(OUT, {recursive: true});
  const line = `${new Date().toLocaleString('en-US', {dateStyle: 'medium', timeStyle: 'short'})}  ${msg}`;
  const old = fs.existsSync(LOG) ? fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean) : [];
  fs.writeFileSync(LOG, [line, ...old].slice(0, 500).join('\n') + '\n');   // (newest first, the last 500 runs)
  console.log(line);
};
const put = (file, data) => { fs.mkdirSync(path.dirname(file), {recursive: true}); const tmp = file + '.part'; fs.writeFileSync(tmp, data); fs.renameSync(tmp, file); };   // (never half a file)

async function main() {
  // 1. everything saved
  let items;
  if (arg('--from')) items = JSON.parse(fs.readFileSync(arg('--from'), 'utf8'));
  else {
    const key = fs.readFileSync(path.join(CONF, 'key'), 'utf8').trim(), h = {'x-backup-key': key};
    items = [];
    for (let off = 0; ; off += 1000) {
      const r = await fetch(`${SITE}/api/backup/items?offset=${off}`, {headers: h});
      if (!r.ok) throw new Error(`the site said ${r.status}: ${(await r.text()).slice(0, 200)}`);
      const page = await r.json(); items.push(...page); if (page.length < 1000) break;
    }
    // 2. voice memo recordings (each kept once: a recording never changes)
    const r = await fetch(`${SITE}/api/backup/audio`, {headers: h});
    if (!r.ok) throw new Error(`the site said ${r.status} for the recordings`);
    let got = 0;
    for (const m of (await r.json()).memos) {
      const file = path.join(OUT, 'audio', m.id + ext(m.type));
      if (fs.existsSync(file)) continue;
      const a = await fetch(`${SITE}/api/backup/audio?id=${encodeURIComponent(m.id)}`, {headers: h});
      if (a.ok) { put(file, Buffer.from(await a.arrayBuffer())); got++; }
    }
    if (got) log(`saved ${got} new voice memo${got === 1 ? '' : 's'}`);
  }
  if (!Array.isArray(items) || !items.length) throw new Error('nothing came back, so nothing was saved (your older copies are untouched)');

  // 3. the complete copy, one item per line. A copy much smaller than the last one never replaces it (if
  //    something went wrong on the site, the good copy stays): it's kept beside it, with the time in its name.
  const day = new Date().toLocaleDateString('en-CA'), dataDir = path.join(OUT, 'data');
  let file = path.join(dataDir, day + '.json');
  const last = fs.existsSync(dataDir) ? fs.readdirSync(dataDir).filter(f => /^\d{4}-\d\d-\d\d\.json$/.test(f)).sort().pop() : null;   // (today's earlier copy, or the latest before it)
  if (last) { try { const before = JSON.parse(fs.readFileSync(path.join(dataDir, last), 'utf8')).length; if (items.length < before * 0.8) file = path.join(dataDir, `${day} ${new Date().toTimeString().slice(0, 5).replace(':', '')} (smaller).json`); } catch (e) {} }
  put(file, '[\n' + items.map(x => JSON.stringify(x)).join(',\n') + '\n]\n');

  // 4. the readable copy (left as it was when this copy came back much smaller: worth a look)
  const small = file.endsWith('(smaller).json');
  if (!small) readable(items);
  put(path.join(OUT, 'README.txt'), README);
  log(small ? `WARNING: this copy has far fewer items than the last one (${items.length.toLocaleString()}); saved it as data/${path.basename(file)} and kept the earlier one and the readable pages as they were`
    : `backed up ${items.length.toLocaleString()} items to data/${path.basename(file)}`);
}
const ext = t => /mp4|m4a|aac/.test(t || '') ? '.m4a' : /ogg/.test(t || '') ? '.ogg' : /mpeg|mp3/.test(t || '') ? '.mp3' : /wav/.test(t || '') ? '.wav' : '.webm';

/* --- the readable copy: the Dochub and every tag's page as Markdown --- */
function readable(items) {
  const doc = r => ({...(r.data || {}), id: r.id, kind: r.kind});
  const all = items.map(doc), hub = all.find(x => x.id === 'nhub');
  const dir = path.join(OUT, 'Readable'), tdir = path.join(dir, 'Tags');
  if (!hub) return;
  const ops = hub.cur || [{insert: '\n'}];
  const tags = all.filter(x => x.kind === 'note' && x.tag), snips = all.filter(x => x.kind === 'snip' && x.note === 'nhub' && !x.gone);
  const name = t => (t && t.title && t.title.trim()) || 'Untitled tag';
  // a file name for each tag (no two the same)
  const files = new Map(), used = new Set();
  tags.forEach(t => { let b = name(t).replace(/[\/\\:*?"<>|\n\r\t]+/g, '-').replace(/^\.+/, '').slice(0, 120).trim() || 'Untitled tag', f = b, n = 2; while (used.has(f.toLowerCase())) f = `${b} (${n++})`; used.add(f.toLowerCase()); files.set(t.id, f + '.md'); });
  // where each passage sits in the Dochub
  const pos = new Map(); let i = 0;
  ops.forEach(o => { const len = typeof o.insert === 'string' ? o.insert.length : 1, s = o.attributes && o.attributes.snip;
    if (s) String(s).split(' ').forEach(id => { const r = pos.get(id); if (r) r[1] = i + len; else pos.set(id, [i, i + len]); }); i += len; });
  const kids = id => tags.filter(t => (t.parents || []).includes(id));
  const level = (t, seen = new Set()) => { if (t.level) return t.level; if (seen.has(t.id)) return 2; seen.add(t.id); const k = kids(t.id); return k.length ? Math.max(2, 1 + Math.max(...k.map(x => level(x, new Set(seen))))) : 2; };

  // the Dochub
  fs.mkdirSync(tdir, {recursive: true});
  put(path.join(dir, 'Dochub.md'), `# Dochub\n\nEverything written in INP, in the order it was written. Backed up ${new Date().toLocaleString('en-US', {dateStyle: 'long', timeStyle: 'short'})}.\n\n---\n\n` + md(ops) + '\n');

  // every tag's page
  const keep = new Set();
  tags.forEach(t => {
    const up = (t.parents || []).map(id => tags.find(x => x.id === id)).filter(Boolean), down = kids(t.id);
    // tags tied by shared words (as in the app): the same passage, or passages overlapping in the Dochub; bigger level holds smaller
    const mine = snips.filter(s => s.tags.includes(t.id)), tied = new Set();
    mine.forEach(s => {
      s.tags.forEach(x => tied.add(x));
      if (s.in) tied.add(s.in);
      if (!pos.has(s.id)) return; const [a0, a1] = pos.get(s.id);
      snips.forEach(o => { if (!pos.has(o.id)) return; const [b0, b1] = pos.get(o.id); if (b0 < a1 && a0 < b1) o.tags.forEach(x => tied.add(x)); });
    });
    tied.delete(t.id);
    const upH = [...up], downH = [...down];
    tied.forEach(id => { const o = tags.find(x => x.id === id); if (!o || level(o) === level(t)) return;
      if (level(o) > level(t)) { if (!upH.includes(o)) upH.push(o); } else if (!downH.includes(o)) downH.push(o); });
    const its = [
      ...snips.filter(s => s.tags.includes(t.id) && (s.cur || pos.has(s.id))).map(s => ({id: s.id, s, at: pos.has(s.id) ? pos.get(s.id)[0] : Infinity, t: s.created || ''})),
      ...down.map(k => ({id: k.id, k, at: Math.min(Infinity, ...snips.filter(s => s.tags.includes(k.id) && pos.has(s.id)).map(s => pos.get(s.id)[0])), t: k.created || ''}))];
    its.sort((a, b) => a.at - b.at || a.t.localeCompare(b.t));
    if (t.sort === 'custom' && t.order) { const at = id => { const n = t.order.indexOf(id); return n < 0 ? 1e9 : n; }; its.sort((a, b) => at(a.id) - at(b.id)); }
    const seen = new Set();
    const body = its.map(it => {
      if (it.k) return `> Tag inside: [${name(it.k)}](${encodeURI(files.get(it.k.id))})`;
      const words = it.s.cur ? it.s.cur : pos.has(it.s.id) ? slice(ops, ...pos.get(it.s.id)) : null; if (!words) return '';
      const key = pos.has(it.s.id) ? pos.get(it.s.id).join('-') : it.s.id; if (seen.has(key)) return ''; seen.add(key);   // (the same words tagged twice: once)
      const over = pos.has(it.s.id) ? snips.filter(x => pos.has(x.id) && pos.get(x.id).join('-') === key) : [it.s];   // (and every tag on those words)
      const also = [...new Set(over.flatMap(x => x.tags))].filter(x => x !== t.id).map(x => tags.find(y => y.id === x)).filter(Boolean).map(name);
      return md(words).trim() + (also.length ? `\n\n*Also tagged: ${also.join(', ')}*` : '');
    }).filter(Boolean);
    const head = [`# ${name(t)}`, '', `Level ${level(t)}${upH.length ? ` · Inside: ${upH.map(x => `[${name(x)}](${encodeURI(files.get(x.id))})`).join(', ')}` : ''}${downH.length ? ` · Holds: ${downH.map(x => `[${name(x)}](${encodeURI(files.get(x.id))})`).join(', ')}` : ''}`, '', '---', ''];
    put(path.join(tdir, files.get(t.id)), head.join('\n') + '\n' + (body.join('\n\n') || '*Nothing in it yet.*') + '\n');
    keep.add(files.get(t.id));
  });
  fs.readdirSync(tdir).filter(f => f.endsWith('.md') && !keep.has(f)).forEach(f => fs.unlinkSync(path.join(tdir, f)));   // (a tag renamed or deleted: its old page goes; the complete copy still has it)
}
// part of a document (Quill's format), with the formatting of the line it ends on
function slice(ops, a, b) {
  const out = []; let i = 0, endFmt = null;
  for (const o of ops) {
    const len = typeof o.insert === 'string' ? o.insert.length : 1, s = Math.max(a, i), e = Math.min(b, i + len);
    if (e > s) out.push(typeof o.insert === 'string' ? {...o, insert: o.insert.slice(s - i, e - i)} : o);
    if (i + len > b && typeof o.insert === 'string' && !endFmt) { const k = o.insert.indexOf('\n', Math.max(0, b - i)); if (k >= 0) endFmt = o.attributes || {}; }
    i += len;
  }
  const last = out[out.length - 1];
  if (!(last && typeof last.insert === 'string' && last.insert.endsWith('\n'))) out.push({insert: '\n', attributes: endFmt || undefined});
  return out;
}
// a document (Quill's format) as Markdown: headings, lists, checklists, quotes, code, tables, bold and the rest
function md(ops) {
  const lines = []; let cur = '';
  const inline = (t, a = {}) => {
    if (!t) return ''; let x = t.replace(/([\\`*_[\]])/g, '\\$1');
    if (a.code) x = '`' + t + '`'; if (a.bold) x = `**${x}**`; if (a.italic) x = `*${x}*`; if (a.strike) x = `~~${x}~~`; if (a.underline) x = `<u>${x}</u>`;
    if (a.link) x = `[${x}](${a.link})`; return x;
  };
  ops.forEach(o => {
    if (typeof o.insert !== 'string') {
      const e = o.insert || {};
      cur += e.nmemo ? `[Voice memo: audio/${e.nmemo.id || ''}]` : e.image ? `![](${e.image})` : e.formula ? `$${e.formula}$` : '';
      return;
    }
    const parts = o.insert.split('\n');
    parts.forEach((p, k) => { cur += inline(p, o.attributes); if (k < parts.length - 1) { lines.push({text: cur, f: o.attributes || {}}); cur = ''; } });
  });
  if (cur) lines.push({text: cur, f: {}});
  const out = []; let n = 0, row = null, rows = [];
  const flushTable = () => { if (!rows.length) return; const w = Math.max(...rows.map(r => r.length)); rows.forEach((r, k) => { out.push('| ' + [...r, ...Array(w - r.length).fill('')].join(' | ') + ' |'); if (!k) out.push('|' + ' --- |'.repeat(w)); }); rows = []; row = null; };
  lines.forEach(({text, f}) => {
    if (f.table) { if (f.table !== row) { row = f.table; rows.push([]); } rows[rows.length - 1].push(text.replace(/\|/g, '\\|')); return; }
    flushTable();
    const pad = '  '.repeat(f.indent || 0);
    if (f.list === 'ordered') { n++; out.push(`${pad}${n}. ${text}`); return; } n = 0;
    if (f.list === 'bullet') out.push(`${pad}- ${text}`);
    else if (f.list === 'checked' || f.list === 'unchecked') out.push(`${pad}- [${f.list === 'checked' ? 'x' : ' '}] ${text}`);
    else if (f.header) out.push(`${'#'.repeat(Math.min(6, f.header + 1))} ${text}`);   // (one step down: the page's own name is the only #)
    else if (f.blockquote) out.push(`> ${text}`);
    else if (f['code-block']) out.push('    ' + text);
    else out.push(pad + text);
  });
  flushTable();
  // Markdown joins lines that touch into one paragraph: plain lines get a blank line between them, as on the page
  const kind = l => /^\s*([-*]|\d+\.)\s/.test(l) ? 'list' : /^\|/.test(l) ? 'table' : /^>/.test(l) ? 'quote' : /^    /.test(l) ? 'code' : '';   // (lines of one list, table, quote or code stay together)
  return out.reduce((s, l, k) => { const prev = out[k - 1]; const tight = prev != null && kind(l) && kind(l) === kind(prev); return s + (k === 0 ? '' : tight ? '\n' : l === '' || prev === '' ? '\n' : '\n\n') + l; }, '');
}

const README = `INP BACKUP
This folder is filled by your Mac on its own, every hour, from jawansb.com. Nothing in here changes the site.

data/       The complete copy, one file per day (that day's latest). Everything you've saved: the Dochub with its
            formatting and full history, every passage, every tag (levels, nesting, your order, blank lines), and
            all of EXP, EXPRO and the blog. Plain text (JSON): any text editor opens it, and INP can be rebuilt from it.
            A copy much smaller than the one before it never replaces it; it's saved beside it with "(smaller)" in its name.
audio/      Your voice memo recordings.
Readable/   Your writing to read anywhere: Dochub.md, and Tags/ with a page for each tag. Rewritten each hour from the
            latest copy. (The complete copy in data/ is the one to keep; this one is for reading.)
backup-log.txt   When each backup ran and how it went, newest first.

Old copies are never deleted. Photos from EXP and the blog stay where they are online; their addresses are in data/.
`;

main().catch(e => { try { log('BACKUP FAILED: ' + e.message); } catch (x) { console.error(e); } process.exit(1); });
