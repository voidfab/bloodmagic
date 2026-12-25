#!/bin/sh
# Standalone blueprint geometry kernel. Only the browser bridge uses FFI.
set -eu
cd "$(dirname "$0")/.."
out="$PWD/docs/web_blueprint_studio/atlas_plans.wasm"
tmp=$(mktemp -d "${TMPDIR:-/tmp}/bm-plans.XXXXXX")
trap 'find "$tmp" -depth -delete' EXIT
mkdir -p "$tmp/web" "$tmp/libs/maps"
cp -R web/atlas_plans "$tmp/web/"
cp -R libs/maps/bm_geo libs/maps/bm_map_plans "$tmp/libs/maps/"
cd "$tmp"
echo 'Workspace { members: ["libs/maps/bm_geo", "libs/maps/bm_map_plans", "web/atlas_plans"] }' > workspace.blood
blood build atlas_plans --target wasm32-unknown-unknown --emit cdylib --release --opt z -o plans.wasm
node -e '
const bytes = require("node:fs").readFileSync("plans.wasm");
const mod = new WebAssembly.Module(bytes);
if(WebAssembly.Module.imports(mod).length)throw Error("Expected a standalone module");
console.log(bytes.length + " bytes / " + WebAssembly.Module.exports(mod).length + " exports / no imports");
'
cp plans.wasm "$out"
