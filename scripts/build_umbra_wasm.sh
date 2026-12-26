#!/bin/sh
# Compile the exact field, score and optical kernel used by the Metal host.
set -eu
cd "$(dirname "$0")/.."
target="$PWD/docs/components/light/umbra.wasm"
tmp=$(mktemp -d "${TMPDIR:-/tmp}/bm-umbra.XXXXXX")
trap 'find "$tmp" -depth -delete' EXIT
mkdir -p "$tmp/libs/gpu" "$tmp/libs/audio" "$tmp/libs/ui" "$tmp/web"
cp -R libs/audio/bm_audio_dsp_pro libs/audio/bm_audio_meter "$tmp/libs/audio/"
cp -R libs/gpu/bm_caustics "$tmp/libs/gpu/"
cp -R libs/ui/bm_light_controls "$tmp/libs/ui/"
cp -R web/umbra_studio "$tmp/web/"
# The meter uses the same test-only verify package as the film writer.
cp web/schematic_film.lock "$tmp/package.lock"
cd "$tmp"
echo 'Workspace { members: ["libs/audio/bm_audio_dsp_pro", "libs/audio/bm_audio_meter", "libs/gpu/bm_caustics", "libs/ui/bm_light_controls", "web/umbra_studio"] }' > workspace.blood
blood build umbra_studio --target wasm32-unknown-unknown --emit cdylib --release --opt 3 -o umbra.wasm
node -e '
const bytes = require("node:fs").readFileSync("umbra.wasm");
const mod = new WebAssembly.Module(bytes);
if (WebAssembly.Module.imports(mod).length) throw Error("Expected standalone module");
console.log(bytes.length, "bytes, no imports");'
cp umbra.wasm "$target"
chmod 644 "$target"
