#!/bin/bash
# ONE-TIME SETUP for the backup on your Mac (run it again any time; it's safe to repeat).
#   1. makes a backup key, keeps it on this Mac (never in the backup folder) and gives it to the site (BACKUP_KEY)
#   2. asks for Supabase's secret key once and gives it to the site (SB_SERVICE); it isn't kept on this Mac
#   3. has your Mac keep the backup running, always: it backs up when you press Command+S in INP, plus a daily copy
# Run from the jawansb folder:  bash tools/inp-backup-setup.sh
set -e
cd "$(dirname "$0")/.."
CONF="$HOME/Library/Application Support/jawansb-backup"
PLIST="$HOME/Library/LaunchAgents/com.jawansb.backup.plist"
NODE="$(command -v node)"
[ -n "$NODE" ] || { echo "Node isn't installed, so the backup can't run."; exit 1; }

mkdir -p "$CONF"; chmod 700 "$CONF"
cp tools/inp-backup.mjs "$CONF/inp-backup.mjs"   # (its own copy, so moving the jawansb folder doesn't stop it)

if ! npx -y wrangler@4 whoami 2>/dev/null | grep -qi "associated with"; then
  echo "First, log in to Cloudflare (a browser page opens; approve it there, then come back here)."
  npx -y wrangler@4 login
fi
[ -s "$CONF/key" ] || (umask 077; openssl rand -hex 32 > "$CONF/key")
echo "Giving the site the backup key..."
tr -d '\n' < "$CONF/key" | npx -y wrangler@4 secret put BACKUP_KEY

if [ "$1" != "--skip-supabase" ]; then
  echo
  echo "Now Supabase's secret key: supabase.com > your project > Project Settings > API Keys >"
  echo "'Secret keys' (starts with sb_secret_; or under Legacy, the 'service_role' key). Copy it, then paste it here."
  echo "(Nothing shows as you paste; press Return after.)"
  read -rs SBKEY; echo
  [ -n "$SBKEY" ] || { echo "Nothing pasted. Run this again when you have it."; exit 1; }
  printf '%s' "$SBKEY" | npx -y wrangler@4 secret put SB_SERVICE
  unset SBKEY
fi

cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.jawansb.backup</string>
  <key>ProgramArguments</key><array><string>$NODE</string><string>$CONF/inp-backup.mjs</string><string>--watch</string></array>
  <key>KeepAlive</key><true/>
  <key>RunAtLoad</key><true/>
  <key>StandardErrorPath</key><string>$CONF/errors.txt</string>
</dict></plist>
EOF
launchctl bootout "gui/$(id -u)/com.jawansb.backup" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PLIST"

echo
echo "Running the first backup (the site can take a few seconds to pick up a new key)..."
sleep 8
"$NODE" "$CONF/inp-backup.mjs" && echo && echo "Done. Your backup folder: $HOME/INP Backup  (from now on: each Command+S in INP, plus a daily copy)" && open "$HOME/INP Backup"
