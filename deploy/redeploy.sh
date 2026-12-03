#!/usr/bin/env bash
# Redeploy Survey-app on the demo server (EC2, nginx + systemd layout).
#
# Run ON THE SERVER as the "ubuntu" user (it uses sudo where needed):
#   bash /opt/survey-app/deploy/redeploy.sh               # deploy latest "dev"
#   bash /opt/survey-app/deploy/redeploy.sh --warm-hindi  # ...then pre-warm Hindi translations
#
# From a laptop (works even before this file exists on the server):
#   scp -i ~/.ssh/nabad-demo deploy/redeploy.sh ubuntu@<SERVER_IP>:/tmp/redeploy.sh
#   ssh -i ~/.ssh/nabad-demo ubuntu@<SERVER_IP> 'bash /tmp/redeploy.sh'
#
# What it does (safe to run again and again):
#   1. git pull the "dev" branch in /opt/survey-app
#   2. back up the SQLite DB, then pip install -r backend/requirements.txt
#   3. restart survey-api (new tables are created on startup; there is no migration step)
#   4. rebuild the web app with VITE_API_URL=/api and copy it to /var/www/survey
#   5. reload nginx (and restart survey-expo if it is installed)
#   6. print a health check
# It never changes backend/.env and never deletes data in backend/survey.db.
#
# Optional env vars: BRANCH (default dev), APP_DIR (default /opt/survey-app),
#                    WEB_ROOT (default /var/www/survey), KEEP_BACKUPS (default 5).
set -euo pipefail

BRANCH="${BRANCH:-dev}"
APP_DIR="${APP_DIR:-/opt/survey-app}"
WEB_ROOT="${WEB_ROOT:-/var/www/survey}"
KEEP_BACKUPS="${KEEP_BACKUPS:-5}"
API_SERVICE=survey-api
EXPO_SERVICE=survey-expo
WARM_HINDI=0

for arg in "$@"; do
  case "$arg" in
    --warm-hindi) WARM_HINDI=1 ;;
    -h|--help) sed -n '2,22p' "$0"; exit 0 ;;
    *) echo "Unknown option: $arg (try --help)" >&2; exit 2 ;;
  esac
done

log()  { printf '\n==> %s\n' "$*"; }
fail() { printf '\nERROR: %s\n' "$*" >&2; exit 1; }

[ -d "$APP_DIR/.git" ] || fail "$APP_DIR is not a git checkout. See docs/DEPLOYMENT.md (first-time setup)."
[ -f "$APP_DIR/backend/.env" ] || fail "$APP_DIR/backend/.env is missing. Create it first (see docs/DEPLOYMENT.md)."
command -v npm >/dev/null || fail "Node.js/npm is not installed."

# 1. Code ---------------------------------------------------------------------
log "Updating code ($BRANCH) in $APP_DIR"
cd "$APP_DIR"
OLD_REV="$(git rev-parse --short HEAD)"
git fetch --quiet origin
git checkout --quiet "$BRANCH"
if ! git pull --quiet --ff-only origin "$BRANCH"; then
  fail "git pull failed. Someone changed files on the server. See them with: cd $APP_DIR && git status
   To throw those server-side edits away: git reset --hard origin/$BRANCH  (then run this script again)"
fi
NEW_REV="$(git rev-parse --short HEAD)"
echo "Code: $OLD_REV -> $NEW_REV"
git log --oneline -1

# 2. Backend ------------------------------------------------------------------
log "Backend: Python packages"
cd "$APP_DIR/backend"
[ -x .venv/bin/python ] || python3 -m venv .venv
.venv/bin/pip install --quiet --upgrade pip
.venv/bin/pip install --quiet -r requirements.txt

DB_FILE="$APP_DIR/backend/survey.db"
if [ -f "$DB_FILE" ]; then
  log "Backing up the database"
  mkdir -p "$APP_DIR/backend/backups"
  BACKUP="$APP_DIR/backend/backups/survey-$(date +%Y%m%d-%H%M%S).db"
  # SQLite online backup: safe even while the API is running.
  .venv/bin/python -c 'import sqlite3, sys
src, dst = sqlite3.connect(sys.argv[1]), sqlite3.connect(sys.argv[2])
src.backup(dst)
dst.close()' "$DB_FILE" "$BACKUP"
  echo "Saved $BACKUP"
  # keep only the newest $KEEP_BACKUPS backups
  ls -1t "$APP_DIR"/backend/backups/survey-*.db 2>/dev/null | tail -n +"$((KEEP_BACKUPS + 1))" | xargs -r rm -f
fi

log "Restarting $API_SERVICE"
sudo systemctl restart "$API_SERVICE"

# 3. Web ----------------------------------------------------------------------
log "Web: install + build (VITE_API_URL=/api)"
cd "$APP_DIR/web"
npm ci --no-audit --no-fund --loglevel=error
# A variable set in the shell wins over web/.env in Vite, so the build always calls /api on the same host.
VITE_API_URL=/api npm run build

log "Publishing web build to $WEB_ROOT"
sudo mkdir -p "$WEB_ROOT"
if command -v rsync >/dev/null; then
  sudo rsync -a --delete "$APP_DIR/web/dist/" "$WEB_ROOT/"
else
  sudo find "$WEB_ROOT" -mindepth 1 -delete
  sudo cp -a "$APP_DIR/web/dist/." "$WEB_ROOT/"
fi

log "Reloading nginx"
sudo nginx -t
sudo systemctl reload nginx

# 4. Expo (only if it was set up, see deploy/expo-on-server.md) ------------------
if systemctl list-unit-files "$EXPO_SERVICE.service" 2>/dev/null | grep -q "^$EXPO_SERVICE.service"; then
  log "Mobile: install + restart $EXPO_SERVICE"
  cd "$APP_DIR/mobile"
  npm ci --no-audit --no-fund --loglevel=error
  sudo systemctl restart "$EXPO_SERVICE"
fi

# 5. Health check ---------------------------------------------------------------
log "Health check"
ok=0
for _ in $(seq 1 30); do
  if curl -fsS --max-time 3 http://127.0.0.1:8000/api/health >/dev/null 2>&1; then ok=1; break; fi
  sleep 1
done
if [ "$ok" != 1 ]; then
  sudo systemctl --no-pager status "$API_SERVICE" | head -20 || true
  fail "API did not come up. Logs: sudo journalctl -u $API_SERVICE -n 100 --no-pager"
fi
echo "API (direct):    $(curl -fsS http://127.0.0.1:8000/api/health)"
echo "API (via nginx): $(curl -fsS --max-time 5 http://127.0.0.1/api/health || echo 'FAILED - check nginx')"
echo "Web page:        HTTP $(curl -s -o /dev/null -w '%{http_code}' --max-time 5 http://127.0.0.1/)"

if ! grep -qE '^GEMINI_API_KEY=.+' "$APP_DIR/backend/.env"; then
  echo
  echo "NOTE: GEMINI_API_KEY is empty in backend/.env, so AI mode, AI Analysis and Hindi will not work."
  echo "      See docs/DEPLOYMENT.md, section 'Set or rotate the Gemini key'."
fi

if [ "$WARM_HINDI" = 1 ]; then
  log "Pre-warming Hindi translations"
  bash "$APP_DIR/deploy/warm-hindi.sh" http://127.0.0.1 || echo "Hindi pre-warm had errors (the deploy itself is fine)."
fi

PUBLIC_IP="$(curl -fsS --max-time 2 https://checkip.amazonaws.com 2>/dev/null || echo '<SERVER_IP>')"
log "Done. Deployed $NEW_REV"
echo "Web admin: http://$PUBLIC_IP/"
echo "API docs:  http://$PUBLIC_IP/docs"
