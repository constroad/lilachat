#!/usr/bin/env bash
# The work map in the field with no signal (José 30/12): download the zone's base map with signal, switch the
# emulator to airplane mode, open the service's map again, tap «Seguirme» and walk the GPS along a real tramo; the chip
# must name the tramo and its station. Airplane mode is switched back off on the way out, whatever happens.
#
# Needs: ANDROID_SERIAL (from `emu.sh up`), E2E_PLANTA_MAP (the folder of the harness with `workStreets.json`, outside
# the repo), the harness and Metro up (`specs/E2E-LEVANTAR-Y-PROBAR.md` §4). Optional: APP_ID, E2E_WALK_TRAMO (name),
# E2E_WALK_TO_M (metres into it), E2E_CHIP (the regex the chip must read there), E2E_SKIP_DOWNLOAD=1 (the pack is
# already on the phone: start at airplane mode).
set -euo pipefail
: "${ANDROID_SERIAL:?run emu.sh up first}"
: "${E2E_PLANTA_MAP:?the folder with workStreets.json}"
APP_ID=${APP_ID:-com.lilachat.app.e2e}
TRAMO=${E2E_WALK_TRAMO:-Tramo 3}
TO_M=${E2E_WALK_TO_M:-482}
CHIP=${E2E_CHIP:-Tramo 3 · 1\\+3[0-9][0-9] · .*}
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
G=$(ls -d ~/.claude/plugins/cache/constroad-skills/constroad-gates/*/ | sort -V | tail -1)
flow() { bash "${G}scripts/flow.sh" --device "$ANDROID_SERIAL" test -e APP_ID="$APP_ID" "$@"; }
airplane() { adb -s "$ANDROID_SERIAL" shell cmd connectivity airplane-mode "$1" < /dev/null; }

# «lng lat» every 15 m along the tramo, from FROM_M to TO_M metres (haversine, as Portal measures).
points() {
  python3 - "$E2E_PLANTA_MAP/workStreets.json" "$TRAMO" "$1" "$2" <<'PY'
import json, math, sys
data = json.load(open(sys.argv[1]))
line = next(s for s in data['streets'] if s['name'] == sys.argv[2])['geometry']
def hav(a, b):
    r = 6371008.8; p1, p2 = math.radians(a['lat']), math.radians(b['lat'])
    h = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(b['lng'] - a['lng']) / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))
def at(m):
    walked = 0.0
    for a, b in zip(line, line[1:]):
        d = hav(a, b)
        if walked + d >= m:
            t = (m - walked) / d if d else 0
            return a['lng'] + (b['lng'] - a['lng']) * t, a['lat'] + (b['lat'] - a['lat']) * t
        walked += d
    return line[-1]['lng'], line[-1]['lat']
m = float(sys.argv[3])
while m <= float(sys.argv[4]) + 0.01:
    print('%.7f %.7f' % at(m)); m += 15
PY
}
walk() { points "$1" "$2" | while read -r lng lat; do adb -s "$ANDROID_SERIAL" emu geo fix "$lng" "$lat" < /dev/null > /dev/null; sleep 1.2; done; }

trap 'airplane disable || true' EXIT
cd "$ROOT"
[ "${E2E_SKIP_DOWNLOAD:-}" = 1 ] || flow app/.maestro/map-field-download.yaml
airplane enable
sleep 3
# The walk starts 100 m before the point, so the dot moves and the heading has a course.
read -r lng lat < <(points "$((TO_M - 100))" "$((TO_M - 100))")
adb -s "$ANDROID_SERIAL" emu geo fix "$lng" "$lat" < /dev/null > /dev/null
flow app/.maestro/map-field-follow.yaml
walk "$((TO_M - 100))" "$TO_M"
flow -e CHIP="$CHIP" -e SHOT=campo-tramo app/.maestro/map-field-chip.yaml
# 300 m off the axis, to the side: the chip says she is out of the tramos.
read -r lng lat < <(points "$TO_M" "$TO_M")
adb -s "$ANDROID_SERIAL" emu geo fix "$(python3 -c "print('%.7f' % ($lng + 0.003))")" "$lat" < /dev/null > /dev/null
flow -e CHIP="Fuera de los tramos" -e SHOT=campo-fuera app/.maestro/map-field-chip.yaml
echo "map-field-offline: ok"
