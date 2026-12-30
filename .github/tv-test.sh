#!/usr/bin/env bash
# Runs inside the emulator job. The app under test reads its feed from the branch "tvtest" instead of the real site.
set -uo pipefail
P=com.zac.falconsnest.sportsbook; URL="https://x-access-token:${GITHUB_TOKEN}@github.com/${GITHUB_REPOSITORY}.git"; B=$(cat /tmp/basev); fail=0; mkdir -p shots; N=0
put(){ # version kind : publish test screens
  rm -rf /tmp/z /tmp/f; cp -r app/src/main/assets /tmp/z; mkdir /tmp/f
  sed -i "s|</body>|<script>console.log('SCREENS-$1 saved='+localStorage.getItem('tvtest'))</script></body>|" /tmp/z/start.html
  [ "$2" = blank ] && echo '<!doctype html><body><script>oops(</script></body>' > /tmp/z/start.html
  (cd /tmp/z && zip -qr "/tmp/f/tv-$1.zip" .); S=$(sha256sum "/tmp/f/tv-$1.zip" | cut -d' ' -f1); [ "$2" = damaged ] && S=0000
  echo "{\"v\":$1,\"sha\":\"$S\"}" > /tmp/f/tv.json; (cd /tmp/f && git init -q -b tvtest && git config user.name t && git config user.email t@t && git add -A && git commit -qm t && git push -qf "$URL" tvtest)
  for i in $(seq 40); do curl -sf "$FEED/tv.json?t=$RANDOM" | grep -q "\"v\":$1,\"sha\":\"$S" && return; sleep 10; done; echo "feed never updated"; }
FEED="https://raw.githubusercontent.com/$GITHUB_REPOSITORY/tvtest"
want(){ for i in $(seq "$3"); do adb logcat -d | grep -q -- "$2" && { echo "PASS $1"; return; }; sleep 2; done; echo "FAIL $1 (wanted: $2)"; fail=1; adb logcat -d | grep -E "FalconsNest|CONSOLE|AndroidRuntime" | tail -15; }
wont(){ adb logcat -d | grep -q -- "$2" && { echo "FAIL $1"; fail=1; } || echo "PASS $1"; }
shot(){ N=$((N+1)); adb exec-out screencap -p > "shots/$N-$1.png"; }
go(){ adb logcat -c; adb shell am start -W -n $P/com.zac.nflgameday.MainActivity >/dev/null; }
adb install -r nfl-gameday.apk; adb shell settings put global heads_up_notifications_enabled 0
put $((B+1)) good
go; want "opens on its own screens first" "page file:///android_asset/start.html" 30; want "downloads newer screens" "screens $((B+1)) ready" 60; want "menu switches by itself" "SCREENS-$((B+1)) saved=kept" 30; echo "  (saved=kept means settings survive the switch)"; sleep 10; shot menu-updated; wont "healthy copy is not dropped" "using the bundled ones"
adb logcat -c; adb shell input keyevent KEYCODE_DPAD_CENTER; want "OK opens a screen from the new copy" "page file:///data.*/screens/$((B+1))/" 30; sleep 6; shot opened
put $((B+2)) good; adb shell input keyevent KEYCODE_HOME; sleep 2; U1=$(adb logcat -d | grep -c "page file"); go; want "coming back checks again" "screens $((B+2)) ready" 60; wont "does not jump away from the open screen" "SCREENS-$((B+2))"; adb shell input keyevent KEYCODE_BACK; want "next change of screen uses it" "SCREENS-$((B+2)) saved=kept" 30
adb shell am force-stop $P; go; want "relaunch starts on the newest" "page file:///data.*/screens/$((B+2))/start.html" 30; wont "relaunch never shows the old copy" "android_asset/start.html"
put $((B+3)) damaged; adb shell am force-stop $P; go; want "damaged download refused" "download does not match" 60; want "keeps working" "SCREENS-$((B+2))" 10
put $((B+4)) blank; adb shell am force-stop $P; go; want "blank copy noticed" "came up blank" 60; want "falls back to its own screens" "page file:///android_asset/start.html" 20; sleep 6; shot fell-back
adb shell am force-stop $P; go; sleep 15; wont "bad copy is not tried twice" "screens $((B+4)) ready"
put $((B+5)) good; adb shell am force-stop $P; go; want "next good copy is taken" "SCREENS-$((B+5))" 60
adb shell svc wifi disable; adb shell svc data disable; adb shell am force-stop $P; go; want "starts without internet" "SCREENS-$((B+5))" 30; sleep 5; shot offline
adb logcat -d | grep -A5 "FATAL EXCEPTION" | head; [ $fail = 0 ] && echo "ALL PASSED"; exit $fail
