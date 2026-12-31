#!/usr/bin/env bash
# The whole way to the work map with no internet (José 31/12): with signal, open the client's channel, the service and
# its map and keep the base map (`map-field-download.yaml`); then close the app, switch the emulator to airplane mode and
# open it again: chats, channel, «Servicios», service and «Mapa» must all come from the phone (`map-offline-path.yaml`).
# Airplane mode is switched back off on the way out, whatever happens.
#
# Needs: ANDROID_SERIAL (from `emu.sh up`), the harness with the real map (`E2E_PLANTA=1 E2E_PLANTA_MAP=…`) and Metro
# up through `adb reverse` (it is not the phone's network: the debug build still gets its bundle in airplane mode).
# Optional: APP_ID, E2E_SKIP_DOWNLOAD=1 (the map is already kept: start at closing the app).
set -euo pipefail
: "${ANDROID_SERIAL:?run emu.sh up first}"
APP_ID=${APP_ID:-com.lilachat.app.e2e}
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
G=$(ls -d ~/.claude/plugins/cache/constroad-skills/constroad-gates/*/ | sort -V | tail -1)
flow() { bash "${G}scripts/flow.sh" --device "$ANDROID_SERIAL" test -e APP_ID="$APP_ID" "$@"; }
on_phone() { adb -s "$ANDROID_SERIAL" shell "$@" < /dev/null; }

trap 'on_phone cmd connectivity airplane-mode disable || true' EXIT
cd "$ROOT"
[ "${E2E_SKIP_DOWNLOAD:-}" = 1 ] || flow app/.maestro/map-field-download.yaml
on_phone am force-stop "$APP_ID"
on_phone cmd connectivity airplane-mode enable
sleep 3
# The server must really be out of reach, or the test proves nothing.
if on_phone ping -c 1 -W 2 10.0.2.2 > /dev/null 2>&1; then echo "map-offline-path: the phone still reaches the server" >&2; exit 1; fi
flow app/.maestro/map-offline-path.yaml
echo "map-offline-path: ok"
