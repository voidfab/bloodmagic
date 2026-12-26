#!/bin/sh
# Keep the optional film writer separate from the drawing module.
set -eu
cd "$(dirname "$0")/.."
out="$PWD/docs/web_schematic_studio"
tmp=$(mktemp -d "${TMPDIR:-/tmp}/bm-schematic.XXXXXX")
trap 'find "$tmp" -depth -delete' EXIT
mkdir -p "$tmp/web" "$tmp/libs/ui" "$tmp/libs/core"
cp -R web/schematic_studio web/schematic_film "$tmp/web/"
cp -R libs/ui/bm_schematic "$tmp/libs/ui/"
cp -R libs/core/bm_mp4_isobmff "$tmp/libs/core/"
cp web/schematic_film.lock "$tmp/package.lock"
cat > "$tmp/workspace.blood" <<'WORKSPACE'
Workspace {
    members: ["libs/ui/bm_schematic", "libs/core/bm_mp4_isobmff",
              "web/schematic_studio", "web/schematic_film"]
}
WORKSPACE
cd "$tmp"
compile_module() {
    blood build "$1" --target wasm32-unknown-unknown --emit cdylib --release --opt z -o "$2"
    node -e '
    const bytes = require("node:fs").readFileSync(process.argv[1]);
    const mod = new WebAssembly.Module(bytes);
    if (WebAssembly.Module.imports(mod).length) throw Error("Expected standalone module");
    console.log(process.argv[1], bytes.length, "bytes, no imports");
    ' "$2"
}
compile_module schematic_studio schematic.wasm
compile_module schematic_film film.wasm
cp schematic.wasm film.wasm "$out/"
