#!/bin/bash
# free nflverse data (CC-BY 4.0): fetch.sh <cache dir for finished seasons> <data dir>
set -euo pipefail
O=$1; D=$2; mkdir -p "$O" "$D"; B=https://github.com/nflverse/nflverse-data/releases/download; Y=$(date -u -d '-7 months' +%Y)
get(){ curl -sfL --retry 6 --retry-delay 3 --retry-all-errors -o "$2.tmp" "$1" && mv "$2.tmp" "$2"; }
for y in $(seq 2019 $Y); do T=$O; [ "$y" = "$Y" ] && T=$D
  for u in pbp/play_by_play stats_player/stats_player_week snap_counts/snap_counts injuries/injuries weekly_rosters/roster_weekly; do f=$(basename $u)_$y.parquet; { [ "$T" = "$O" ] && [ -s "$T/$f" ]; } || get $B/${u}_$y.parquet "$T/$f"; done; done
ln -sf "$(realpath "$O")"/*.parquet "$D"/
get $B/players/players.parquet "$D/players.parquet"; get https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv "$D/games.csv"
