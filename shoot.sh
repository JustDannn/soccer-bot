#!/bin/sh
# Renders the staged scenes listed in shots.json with headless Chrome at 1280x720 and saves each
# as a JPEG under screenshots/, stepping the quality down until it fits the gate's 256 KiB.
set -e
cd "$(dirname "$0")"
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
PORT=8097
node serve.ts --port $PORT >/dev/null 2>&1 &
SERVER=$!
trap 'kill $SERVER' EXIT
sleep 1
mkdir -p screenshots .shots
node -e 'for (const s of JSON.parse(require("fs").readFileSync("shots.json","utf8"))) console.log(s.name + " " + s.query)' |
while read -r name query; do
  png=".shots/${name%.*}.png"
  "$CHROME" --headless=new --hide-scrollbars --force-device-scale-factor=1 --window-size=1280,720 \
    --virtual-time-budget=8000 --screenshot="$PWD/$png" "http://localhost:$PORT/$query" >/dev/null 2>&1
  for q in 88 82 76 70 64 58; do
    sips -s format jpeg -s formatOptions $q "$png" --out "screenshots/$name" >/dev/null
    [ "$(wc -c < "screenshots/$name")" -lt 255000 ] && break
  done
  echo "screenshots/$name $(wc -c < "screenshots/$name") bytes"
done
