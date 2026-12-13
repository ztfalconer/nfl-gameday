# The Falcons Nest Sportsbook: NFL board

Full-screen NFL scoreboard and live game stats for Fire TV (Fire OS). Personal use.

- Board: `app/src/main/assets/index.html` (also opens in any browser)
- Data: ESPN's public scoreboard/summary feed, read directly by the device. No server.
- Lions season screen: first chip in the bottom row (or the ≡ Menu button); Back closes it. Built from each completed game's box score, cached on the device.
- Remote: ◀ ▶ move along the score chips at the bottom; OK opens that game (and pins it). OK on the open game toggles pin. ▼/▲ cycle the right side: box score (Lions first in Lions games) → other team's box → all games. Unpinned, it rotates through live games every 40s; Lions games take priority.
- Every push to `main` builds the APK and publishes it to the `latest` release.
