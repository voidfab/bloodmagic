#!/bin/sh
# Native and browser examples share a package name. Build the freestanding
# modules together in a small pinned workspace, then publish only the selected
# binaries. Each optional module loads on demand in its own map view.
set -eu
cd "$(dirname "$0")/.."
out="$PWD/docs/web_map_studio"
tmp=$(mktemp -d "${TMPDIR:-/tmp}/bm-atlas.XXXXXX")
trap 'find "$tmp" -depth -delete' EXIT
mkdir -p "$tmp/web" "$tmp/libs/maps"
cp -R web/map_atlas_studio web/atlas_galaxy web/atlas_island web/atlas_vector web/atlas_analysis web/atlas_time web/atlas_signals "$tmp/web/"
cp -R libs/maps/bm_geo libs/maps/bm_map_galaxy libs/maps/bm_map_topo libs/maps/bm_map_vector libs/maps/bm_map_time libs/maps/bm_map_signals "$tmp/libs/maps/"
cp web/atlas_modules.lock "$tmp/package.lock"
cat > "$tmp/workspace.blood" <<'EOF'
Workspace {
    members: [
        "libs/maps/bm_geo", "libs/maps/bm_map_galaxy", "libs/maps/bm_map_topo", "libs/maps/bm_map_vector", "libs/maps/bm_map_time", "libs/maps/bm_map_signals"
        "web/map_atlas_studio", "web/atlas_galaxy", "web/atlas_island", "web/atlas_vector", "web/atlas_analysis", "web/atlas_time", "web/atlas_signals"
    ]
}
EOF
cd "$tmp"
if [ "$#" -eq 0 ]; then set -- map_atlas_studio atlas_galaxy atlas_island atlas_vector atlas_analysis atlas_time atlas_signals; fi
for name do
    case "$name" in
        map_atlas_studio|atlas_galaxy|atlas_island|atlas_vector|atlas_analysis|atlas_time|atlas_signals) ;;
        *) echo "Unknown browser module $name" >&2; exit 1 ;;
    esac
    blood build "$name" --target wasm32-unknown-unknown --emit cdylib --release --opt z -o "$name.wasm"
    node -e '
const bytes = require("node:fs").readFileSync(process.argv[1]);
const mod = new WebAssembly.Module(bytes);
if (WebAssembly.Module.imports(mod).length !== 0) throw Error("Expected a standalone WASM module");
console.log(bytes.length + " bytes / " + WebAssembly.Module.exports(mod).length + " exports / no imports");
' "$name.wasm"
done
for name do cp "$name.wasm" "$out/"; done
