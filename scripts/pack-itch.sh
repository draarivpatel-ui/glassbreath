#!/bin/sh
set -eu
SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
ROOT=$(CDPATH= cd -- "$SCRIPT_DIR/.." && pwd)
OUT="$ROOT/dist/glassbreath-itch.zip"
MAX_BYTES=5242880
command -v zip >/dev/null 2>&1 || { echo "zip is required" >&2; exit 1; }
command -v unzip >/dev/null 2>&1 || { echo "unzip is required" >&2; exit 1; }
STAGING=$(mktemp -d "${TMPDIR:-/tmp}/glassbreath-pack.XXXXXX")
trap 'rm -rf "$STAGING"' EXIT HUP INT TERM
mkdir -p "$STAGING/engine" "$STAGING/src"
cp "$ROOT/index.html" "$STAGING/index.html"
cp "$ROOT/LICENSE" "$STAGING/LICENSE"
cp "$ROOT/engine/"*.js "$STAGING/engine/"
cp -R "$ROOT/src/." "$STAGING/src/"
rm -rf "$STAGING/src/dev"
rm -f "$STAGING/src/platform/debug.js" "$STAGING/src/platform/debug-main.js"
rm -f "$STAGING/src/sim/snapshot.js"
for forbidden_file in \
  "$STAGING/debug-e2e.html" \
  "$STAGING/src/dev/bots.js" \
  "$STAGING/src/platform/debug.js" \
  "$STAGING/src/platform/debug-main.js"
do
  if [ -e "$forbidden_file" ]; then
    echo "developer harness file packaged: $forbidden_file" >&2
    exit 1
  fi
done
if [ -e "$STAGING/src/sim/snapshot.js" ]; then
  echo "unreferenced snapshot module packaged" >&2
  exit 1
fi
DEVELOPER_PATTERN='__jamHarnessStatus|__GB__|__glassbreathDebug|bots\.js|debug\.js|debug-main\.js|debug-e2e\.html|edgeProvider|onRuntime|startAtZone|startAtAct|triggerHide|forceResults|forceGameOver|debugController|createExpertBot|createMediocreBot|\?debug|debug=1|URLSearchParams|location\.search'
if grep -R -n -E "$DEVELOPER_PATTERN" "$STAGING/index.html" "$STAGING/engine" "$STAGING/src" >/dev/null; then
  echo "developer harness reference found" >&2
  grep -R -n -E "$DEVELOPER_PATTERN" "$STAGING/index.html" "$STAGING/engine" "$STAGING/src" >&2
  exit 1
fi
# index.html names its own page address and social preview image for link unfurlers. A browser
# never requests those three tags, so they are the only absolute URLs the package may carry,
# and only as these exact lines. Any other URL in any file fails the pack.
if grep -v -F \
  -e '<meta property="og:url" content="https://aariv.xyz/glassbreath/">' \
  -e '<meta property="og:image" content="https://aariv.xyz/glassbreath/docs/og-preview.png">' \
  -e '<meta name="twitter:image" content="https://aariv.xyz/glassbreath/docs/og-preview.png">' \
  "$STAGING/index.html" | grep -n -E 'https?://|//cdn' >/dev/null; then
  echo "external network reference found" >&2
  grep -v -F \
    -e '<meta property="og:url" content="https://aariv.xyz/glassbreath/">' \
    -e '<meta property="og:image" content="https://aariv.xyz/glassbreath/docs/og-preview.png">' \
    -e '<meta name="twitter:image" content="https://aariv.xyz/glassbreath/docs/og-preview.png">' \
    "$STAGING/index.html" | grep -n -E 'https?://|//cdn' >&2
  exit 1
fi
if grep -R -n -E 'https?://|//cdn' "$STAGING/engine" "$STAGING/src" >/dev/null; then
  echo "external network reference found" >&2
  grep -R -n -E 'https?://|//cdn' "$STAGING/engine" "$STAGING/src" >&2
  exit 1
fi
if grep -R -n -E 'roundRect|ctx\.filter|createConicGradient|OffscreenCanvas|letterSpacing' "$STAGING/src" >/dev/null; then
  echo "unsupported canvas reference found" >&2
  grep -R -n -E 'roundRect|ctx\.filter|createConicGradient|OffscreenCanvas|letterSpacing' "$STAGING/src" >&2
  exit 1
fi
if grep -R -n -E 'fetch\(|XMLHttpRequest|WebSocket' "$STAGING/index.html" "$STAGING/engine" "$STAGING/src" >/dev/null; then
  echo "network API reference found" >&2
  grep -R -n -E 'fetch\(|XMLHttpRequest|WebSocket' "$STAGING/index.html" "$STAGING/engine" "$STAGING/src" >&2
  exit 1
fi
mkdir -p "$(dirname -- "$OUT")"
rm -f "$OUT"
find "$STAGING" -type f -exec touch -t 202611280000 {} +
find "$STAGING" -type d -exec touch -t 202611280000 {} +
(cd "$STAGING" && zip -q -X -r "$OUT" . -x '.*' '*/.*')
[ -f "$OUT" ] || { echo "zip was not created" >&2; exit 1; }
if unzip -Z1 "$OUT" | grep -E '(^|/)(bots\.js|debug[^/]*\.js|debug[^/]*\.html)$|(^|/)dev(/|$)|^(tests|scripts|tools)(/|$)' >/dev/null; then
  echo "developer harness entry found in zip" >&2
  unzip -Z1 "$OUT" | grep -E '(^|/)(bots\.js|debug[^/]*\.js|debug[^/]*\.html)$|(^|/)dev(/|$)|^(tests|scripts|tools)(/|$)' >&2
  exit 1
fi
SIZE=$(stat -f%z "$OUT" 2>/dev/null || stat -c%s "$OUT")
[ "$SIZE" -gt 0 ] || { echo "zip is empty" >&2; exit 1; }
[ "$SIZE" -le "$MAX_BYTES" ] || { echo "zip exceeds 5 MB: $SIZE" >&2; exit 1; }
unzip -l "$OUT"
unzip -l "$OUT" | awk 'NR>3 && $4 != "" {print $4}' | grep -E '(^/|\.\.)' && { echo "absolute or parent path in zip" >&2; exit 1; } || true
unzip -l "$OUT" | grep -q ' index.html$\|^.* index.html$' || { echo "root index.html missing" >&2; exit 1; }
echo "wrote $OUT ($SIZE bytes)"
