#!/bin/sh
# Keep the large catalog and its allocator out of field-survey workers.
set -eu
cd "$(dirname "$0")/.."
out="$PWD/docs/web_map_studio/atlas_galaxy.wasm"
tmp=$(mktemp -d "${TMPDIR:-/tmp}/bm-galaxy.XXXXXX")
trap 'find "$tmp" -depth -delete' EXIT
mkdir -p "$tmp/web" "$tmp/libs/maps"
cp -R web/atlas_galaxy "$tmp/web/"
cp -R libs/maps/bm_map_galaxy "$tmp/libs/maps/"
cp web/atlas_galaxy/package.lock "$tmp/"
printf '%s\n' 'Workspace { members: ["libs/maps/bm_map_galaxy", "web/atlas_galaxy"] }' > "$tmp/workspace.blood"
cd "$tmp"
blood build atlas_galaxy --target wasm32-unknown-unknown --emit cdylib --release --opt z -o galaxy.wasm
node -e '
const bytes = require("node:fs").readFileSync("galaxy.wasm");
const mod = new WebAssembly.Module(bytes);
if (WebAssembly.Module.imports(mod).length !== 0) throw Error("Expected standalone Wasm");
console.log(bytes.length + " bytes / " + WebAssembly.Module.exports(mod).length + " exports / no imports");
'
cp galaxy.wasm "$out"
