#!/bin/sh
# Saves Play Store screenshots from a connected phone or emulator, one at a time.
#   scripts/screenshots.sh dashboard     → store/screenshots/01-dashboard.png
# Open the screen you want in the StudyMate app first. Use the release (verified) app on
# the live site so there's no browser bar in the shot.
set -eu
name="${1:?Usage: scripts/screenshots.sh <name>}"
dir="$(cd "$(dirname "$0")/.." && pwd)/store/screenshots"
mkdir -p "$dir"
n=$(printf "%02d" $(( $(ls "$dir"/*.png 2>/dev/null | wc -l) + 1 )))
adb exec-out screencap -p > "$dir/$n-$name.png"
echo "Saved store/screenshots/$n-$name.png"
