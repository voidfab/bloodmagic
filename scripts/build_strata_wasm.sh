#!/bin/sh
# Build the same camera and relief kernels consumed by native callers.
set -eu
cd "$(dirname "$0")/.."
out="$PWD/docs/web_strata_studio"
tmp=$(mktemp -d "${TMPDIR:-/tmp}/bm-strata.XXXXXX")
trap 'find "$tmp" -depth -delete' EXIT
mkdir -p "$tmp/web" "$tmp/libs/ui"
cp -R web/strata_studio "$tmp/web/"
cp web/strata_modules.lock "$tmp/package.lock"
cp -R libs/ui/bm_plot libs/ui/bm_strata "$tmp/libs/ui/"
cat > "$tmp/workspace.blood" <<'EOF'
Workspace {
    members: ["libs/ui/bm_plot", "libs/ui/bm_strata", "web/strata_studio"]
}
EOF
cd "$tmp"
blood build strata_studio --target wasm32-unknown-unknown --emit cdylib --release --opt z -o strata.wasm
node -e '
const bytes = require("node:fs").readFileSync("strata.wasm");
const mod = new WebAssembly.Module(bytes);
if (WebAssembly.Module.imports(mod).length) throw Error("Expected freestanding Strata module");
console.log(bytes.length, "bytes, no imports");
'
cp strata.wasm "$out/"
