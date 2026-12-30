#!/usr/bin/env bash
# The map redesign (José 30/12): the card of works, «Recorrido» following the GPS with «Marcar aquí», and «Registrar
# avance» in four steps, on the real COPSAC map of the harness. The GPS stands on a tramo first, so «Recorrido» has
# her and «Registrar avance» finds the street.
#
# Needs: ANDROID_SERIAL (from `emu.sh up`), E2E_PLANTA_MAP (the folder with `workStreets.json`, outside the repo), the
# harness and Metro up (`specs/E2E-LEVANTAR-Y-PROBAR.md` §4). Optional: APP_ID, E2E_WALK_TRAMO, E2E_WALK_TO_M,
# E2E_SKIP_SIGN_IN=1 (already signed in: straight to the card).
set -euo pipefail
: "${ANDROID_SERIAL:?run emu.sh up first}"
: "${E2E_PLANTA_MAP:?the folder with workStreets.json}"
APP_ID=${APP_ID:-com.lilachat.app.e2e}
TRAMO=${E2E_WALK_TRAMO:-Tramo 3}
TO_M=${E2E_WALK_TO_M:-400}
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
G=$(ls -d ~/.claude/plugins/cache/constroad-skills/constroad-gates/*/ | sort -V | tail -1)
flow() { bash "${G}scripts/flow.sh" --device "$ANDROID_SERIAL" test -e APP_ID="$APP_ID" "$@"; }

# «lng lat» TO_M metres into the tramo (haversine, as Portal measures).
read -r lng lat < <(python3 - "$E2E_PLANTA_MAP/workStreets.json" "$TRAMO" "$TO_M" <<'PY'
import json, math, sys
line = next(s for s in json.load(open(sys.argv[1]))['streets'] if s['name'] == sys.argv[2])['geometry']
def hav(a, b):
    r = 6371008.8; p1, p2 = math.radians(a['lat']), math.radians(b['lat'])
    h = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(b['lng'] - a['lng']) / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))
walked, goal = 0.0, float(sys.argv[3])
for a, b in zip(line, line[1:]):
    d = hav(a, b)
    if walked + d >= goal:
        t = (goal - walked) / d if d else 0
        print('%.7f %.7f' % (a['lng'] + (b['lng'] - a['lng']) * t, a['lat'] + (b['lat'] - a['lat']) * t)); break
    walked += d
else:
    print('%.7f %.7f' % (line[-1]['lng'], line[-1]['lat']))
PY
)
adb -s "$ANDROID_SERIAL" emu geo fix "$lng" "$lat" < /dev/null > /dev/null
cd "$ROOT"
[ "${E2E_SKIP_SIGN_IN:-}" = 1 ] || flow app/.maestro/map-field-download.yaml
flow app/.maestro/map-card.yaml
echo "map-redesign: ok"
