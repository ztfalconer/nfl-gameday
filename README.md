# NFL Gameday

Full-screen NFL scoreboard and live game stats for Fire TV (Fire OS). Personal use.

- Board: `app/src/main/assets/index.html` (also opens in any browser)
- Data: ESPN's public scoreboard/summary feed, read directly by the device. No server.
- Remote: ◀ ▶ change the featured game (pins it). OK toggles pin. During a Lions game, ▼/▲ cycle the right side: Lions box score → opponent box score → all games. Unpinned, it rotates through live games every 40s; Lions games take priority.
- Every push to `main` builds the APK and publishes it to the `latest` release.
