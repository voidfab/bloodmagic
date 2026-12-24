#!/bin/sh
# Native and browser examples share their package name, so build the browser
# target in a small, isolated workspace containing its Blood dependencies.
set -eu
cd "$(dirname "$0")/.."
out="$PWD/docs/web_map_studio/map_atlas_studio.wasm"
tmp=$(mktemp -d "${TMPDIR:-/tmp}/bm-atlas.XXXXXX")
trap 'find "$tmp" -depth -delete' EXIT
mkdir -p "$tmp/web" "$tmp/libs/maps"
cp -R web/map_atlas_studio "$tmp/web/"
cp -R libs/maps/bm_geo "$tmp/libs/maps/"
printf '%s\n' 'Workspace { members: ["libs/maps/bm_geo", "web/map_atlas_studio"] }' > "$tmp/workspace.blood"
cd "$tmp"
blood build map_atlas_studio --target wasm32-unknown-unknown --emit cdylib --release --opt z -o atlas.wasm
node -e '
const bytes = require("node:fs").readFileSync("atlas.wasm");
const mod = new WebAssembly.Module(bytes);
if (WebAssembly.Module.imports(mod).length !== 0) throw Error("Expected a standalone WASM module");
console.log(bytes.length + " bytes / " + WebAssembly.Module.exports(mod).length + " exports / no imports");
'
cp atlas.wasm "$out"
