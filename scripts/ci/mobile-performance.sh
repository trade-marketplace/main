#!/usr/bin/env bash
# Reuse CI's production build. Only the local, guarded fixture server gets the preview switch.
set -euo pipefail
reports="${RUNNER_TEMP:-${TMPDIR:-/tmp}}/trade-lighthouse"
mkdir -p "$reports"
origin=http://127.0.0.1:3223
export CHROME_PATH="${PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH:-$(node -p 'require("playwright").chromium.executablePath()')}"
SCREENSHOT_DEV_PAGES=1 DATABASE_URL='' DIRECT_URL='' NEXT_PUBLIC_SUPABASE_URL='' \
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY='' RESEND_API_KEY='' \
  node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3223 &
server=$!
trap 'kill "$server" 2>/dev/null || true; wait "$server" || true' EXIT
for attempt in {1..60}; do
  kill -0 "$server"
  if curl -fs "$origin/" >/dev/null; then break; fi
  sleep 1
done

audit() {
  local name=$1 route=$2 marker=$3
  kill -0 "$server"
  local html
  html=$(curl -fsS "$origin$route")
  if [[ "$html" != *"$marker"* ]]; then
    echo "Expected $name content was missing at $route" >&2
    exit 1
  fi
  lighthouse "$origin$route" --only-categories=performance --form-factor=mobile --throttling-method=simulate \
    --chrome-flags="--headless=new --disable-dev-shm-usage" --quiet --output=json --output-path="$reports/$name.json"
}
audit landing "/" "Sorted in"
audit board "/dev/components/job-board?state=ready" "Jobs near you"
audit job "/dev/components/price-ready" "Sub wiring"
node scripts/ci/mobile-budgets.mjs "$reports"
