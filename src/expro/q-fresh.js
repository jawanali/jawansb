/* ===== EXPRO: START FRESH (once). Your entries from before the rewrite are still saved until you clear them out here:
   1. a backup file of everything goes to your computer;
   2. Google Calendar is disconnected first (its locked pass lived in the old EXPRO settings), and nothing is ever sent to
      Google: the old records are deleted straight from the database, so your Google Calendar stays exactly as it is;
   3. the old EXP posts, EXPRO entries, goals, events, tags, quests, moods and mornings go, with their photos.
   Kept: blog posts, newsletter issues and design, the intro, and everything made since the rewrite. --- */

const QX_KINDS = ['act', 'xpday', 'event', 'goal', 'xpcfg', 'tag', 'run', 'plan'];
// (new quests' ids start qu-, new mood logs' md-: those stay)
const qxOld = () => all.filter(x => QX_KINDS.includes(x.kind) || (x.kind === 'quest' && !x.id.startsWith('qu-')) || (x.kind === 'mood' && !x.id.startsWith('md-')) || (!x.kind && !x.quest));
let qxBacked = false, qxArm = false, qxBusy = '';

function qFreshHtml() {
  const l = qxOld(); if (!l.length && !qxBusy) return '';
  const g = all.some(x => x.kind === 'xpcfg' && x.gcal);
  return `<div class="qfresh"><h4 class="qh">START FRESH</h4>
    ${qxBusy ? `<p>${esc(qxBusy)}</p>` : `<p>${l.length} entries from before the rewrite are still saved (old EXP posts, EXPRO entries, goals, events, tags). Clearing them out deletes them for good, with their photos. Blog posts and the newsletter stay.</p>
    ${g ? '<p>Google Calendar is still connected from before. It gets disconnected first, and nothing is deleted or changed in Google.</p>' : ''}
    <div class="xlbtns"><button class="go2" data-act="qxbackup">${qxBacked ? 'BACKUP SAVED' : '1. SAVE A BACKUP FILE'}</button>
      <button class="go" data-act="qxwipe"${qxBacked ? '' : ' disabled'}>${qxArm ? 'TAP AGAIN TO DELETE THEM' : '2. DELETE THE OLD ENTRIES'}</button></div>`}</div>`;
}
async function qxBackup() {
  const rows = [];
  for (;;) { const {data, error} = await sb.from('items').select('*').order('id').range(rows.length, rows.length + 999); if (error) return flash('Backup failed: ' + error.message); rows.push(...data); if (data.length < 1000) break; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(rows, null, 1)], {type: 'application/json'}));
  a.download = `jawansb-backup-${qToday()}.json`; document.body.appendChild(a); a.click(); a.remove();
  qxBacked = true; flash(`Backup saved: ${rows.length} items (check your Downloads)`); renderExpro();
}
async function qxWipe() {
  const old = qxOld(), cfg = old.filter(x => x.kind === 'xpcfg'), rest = old.filter(x => x.kind !== 'xpcfg');
  const set = t => { qxBusy = t; renderExpro(); };
  set('Disconnecting Google Calendar...');
  if (cfg.length) { const {error} = await sb.from('items').delete().in('id', cfg.map(x => x.id)); if (error) { qxBusy = ''; return flash('Stopped: ' + error.message); } }
  const pics = [...new Set(rest.filter(x => !x.kind || x.kind === 'act').flatMap(x => [...(x.images || []), ...((x.movie || {}).poster || []), ...((x.music || {}).cover || [])]))];
  const keep = new Set(all.filter(x => x.kind === 'post' || (isLog(x) && x.quest)).flatMap(x => x.images || []));
  for (let i = 0; i < rest.length; i += 200) {
    set(`Deleting old entries: ${i} of ${rest.length}...`);
    const {error} = await sb.from('items').delete().in('id', rest.slice(i, i + 200).map(x => x.id));
    if (error) { qxBusy = ''; await load(); return flash('Stopped: ' + error.message); }
  }
  const gone = pics.filter(p => !keep.has(p));
  for (let i = 0; i < gone.length; i += 100) { set(`Deleting old photos: ${i} of ${gone.length}...`); await sb.storage.from('photos').remove(gone.slice(i, i + 100)); }
  qxBusy = ''; qxArm = false;
  flash(`Started fresh: deleted ${old.length} old entries and ${gone.length} photos. Google Calendar untouched.`);
  await load();
}
document.addEventListener('click', ev => {
  const b = ev.target.closest('[data-act^="qx"]'); if (!b || page !== 'expro' || qxBusy) return;
  if (b.dataset.act === 'qxbackup') qxBackup();
  else if (b.dataset.act === 'qxwipe' && qxBacked) { if (!qxArm) { qxArm = true; renderExpro(); setTimeout(() => { qxArm = false; if (!qxBusy) renderExpro(); }, 6000); } else qxWipe(); }
});
