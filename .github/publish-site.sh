#!/usr/bin/env bash
# Publishes the "site" branch: the website (app/), the TV's screens (tv.json + tv-<version>.zip) and, with an APK, the app download.
# Usage: publish-site.sh [apk build-number]. Safe when two publishes overlap: newer screens and the newest app always win.
set -euo pipefail
APK="${1:-}"; NUM="${2:-}"; SRC="$PWD"; SHA="${GITHUB_SHA::7}"; V=$(git show -s --format=%ct HEAD); URL="https://x-access-token:${GITHUB_TOKEN}@github.com/${GITHUB_REPOSITORY}.git"
for try in 1 2 3 4 5; do
  rm -rf /tmp/site && git clone -q --depth 1 --branch site "$URL" /tmp/site && cd /tmp/site; OLD=$(git rev-parse HEAD)
  if [ -n "$APK" ] && [ "$NUM" -gt "$(cat version.txt)" ]; then cp "$SRC/$APK" fn.apk; echo "$NUM" > version.txt; fi
  BUILD=$(cat version.txt); HAVE=$(sed -n 's/.*"v":\([0-9]*\).*/\1/p' tv.json 2>/dev/null || true)
  if [ "$V" -ge "${HAVE:-0}" ]; then
    rm -rf app tv-*.zip /tmp/tv; mkdir app; cp -r "$SRC/app/src/main/assets/." app/; rm -f app/screens-version.txt; sed -i "s/__BUILD__/$BUILD/g" app/index.html app/start.html
    # the TV gets the pages exactly as the app would carry them
    cp -r app /tmp/tv; (cd /tmp/tv && zip -qr -X "/tmp/site/tv-$V.zip" .); echo "{\"v\":$V,\"sha\":\"$(sha256sum "tv-$V.zip" | cut -d' ' -f1)\"}" > tv.json
    # the website also gets the portrait-phone layer, and new script addresses so a browser never mixes old and new files
    cp "$SRC/web/phone.css" "$SRC/web/phone-icon.png" app/; sed "s/__WEBV__/$SHA/" "$SRC/web/phone.js" >> app/web.js
    sed -Ei "s/(<script src=\"[a-z-]+\.js)(\?v=[0-9a-f]+)?\"/\1?v=$SHA\"/g" app/*.html
  fi
  touch .nojekyll
  printf '<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=app/start.html"><title>Falcons Nest Sportsbook</title><body style="background:#05070c;color:#e9eef6;font:20px sans-serif"><p><a style="color:#ffc93c" href="app/start.html">Open Falcons Nest Sportsbook</a> &middot; <a style="color:#8794a8" href="fn.apk">Fire TV app (build %s)</a></p>' "$BUILD" > index.html
  git config user.name "nfl-gameday build"; git config user.email "actions@users.noreply.github.com"; git add -A
  if git diff --cached --quiet; then echo "nothing new"; exit 0; fi
  git checkout -q --orphan next && git commit -qm "build $BUILD, screens $V ($SHA)"
  if git push -q --force-with-lease="site:$OLD" "$URL" next:site; then echo "published build $BUILD, screens $V"; exit 0; fi
  cd "$SRC"; sleep $((try * 5))
done
echo "::error::could not publish"; exit 1
