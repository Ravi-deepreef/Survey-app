#!/usr/bin/env bash
# Pre-warm (or refresh) the Hindi translation of every survey's latest published version,
# so the first surveyor who picks Hindi does not wait for Gemini.
#
# Usage:
#   bash deploy/warm-hindi.sh <BASE_URL>
#     on the server:   bash /opt/survey-app/deploy/warm-hindi.sh http://127.0.0.1
#     from a laptop:   ADMIN_USERNAME=admin@survey.app ADMIN_PASSWORD='...' bash deploy/warm-hindi.sh http://<SERVER_IP>
#
# Admin login comes from the ADMIN_USERNAME / ADMIN_PASSWORD env vars. If they are not set,
# they are read from ENV_FILE (default /opt/survey-app/backend/.env). If the admin changed
# the password in the web app, pass the new one as ADMIN_PASSWORD.
# Needs curl and python3 (or python) here, and GEMINI_API_KEY set on the server.
# Calls POST /api/versions/<id>/translations/hi: one Gemini request per survey.
set -euo pipefail

BASE_URL="${1:-}"
if [ -z "$BASE_URL" ]; then sed -n '2,14p' "$0"; exit 2; fi
BASE_URL="${BASE_URL%/}"
API="$BASE_URL/api"
ENV_FILE="${ENV_FILE:-/opt/survey-app/backend/.env}"

env_value() {
  # value of KEY=... in ENV_FILE, without surrounding quotes
  grep -s "^$1=" "$ENV_FILE" | tail -1 | cut -d= -f2- | tr -d '"' || true
}
ADMIN_USERNAME="${ADMIN_USERNAME:-$(env_value ADMIN_USERNAME)}"
ADMIN_PASSWORD="${ADMIN_PASSWORD:-$(env_value ADMIN_PASSWORD)}"
if [ -z "$ADMIN_USERNAME" ] || [ -z "$ADMIN_PASSWORD" ]; then
  echo "ERROR: set ADMIN_USERNAME and ADMIN_PASSWORD (or run on the server, where $ENV_FILE exists)." >&2
  exit 1
fi

PY=""
for candidate in python3 python; do
  # skip stubs that exist but do not run (e.g. the Windows Store alias)
  if "$candidate" -c 'import json' >/dev/null 2>&1; then PY="$candidate"; break; fi
done
[ -n "$PY" ] || { echo "ERROR: python3 is needed to read JSON." >&2; exit 1; }

echo "Logging in to $API as $ADMIN_USERNAME"
LOGIN_BODY="$("$PY" -c 'import json, sys; print(json.dumps({"username": sys.argv[1], "password": sys.argv[2]}))' \
  "$ADMIN_USERNAME" "$ADMIN_PASSWORD")"
if ! LOGIN_JSON="$(curl -fsS --max-time 15 -H 'Content-Type: application/json' -d "$LOGIN_BODY" "$API/auth/login")"; then
  echo "ERROR: admin login failed (wrong password, or the API is not reachable at $API)." >&2
  exit 1
fi
TOKEN="$(printf '%s' "$LOGIN_JSON" | "$PY" -c 'import json, sys; print(json.load(sys.stdin)["access_token"])')"

# One line per survey whose latest version is published: "<version_id> <code>"
VERSIONS="$(curl -fsS --max-time 15 -H "Authorization: Bearer $TOKEN" "$API/surveys" | "$PY" -c '
import json, sys
for s in json.load(sys.stdin):
    v = s.get("latest_version") or {}
    if v.get("status") == "published":
        print(v["id"], s["code"])
')"
if [ -z "$VERSIONS" ]; then echo "No published surveys found. Nothing to do."; exit 0; fi

OUT="$(mktemp)"
trap 'rm -f "$OUT"' EXIT
failed=0
while read -r VID CODE; do
  printf 'Survey %-12s version %-4s -> ' "$CODE" "$VID"
  STATUS="$(curl -sS -o "$OUT" -w '%{http_code}' --max-time 180 -X POST \
    -H "Authorization: Bearer $TOKEN" "$API/versions/$VID/translations/hi" || true)"
  case "$STATUS" in
    2??)     echo "Hindi ready" ;;
    404|405) echo "endpoint not found: this server does not have the Hindi feature yet (redeploy first)"; failed=1 ;;
    502)     echo "Gemini failed: $(cat "$OUT")"; failed=1 ;;
    *)       echo "HTTP ${STATUS:-000}: $(cat "$OUT")"; failed=1 ;;
  esac
done <<< "$VERSIONS"
exit "$failed"
