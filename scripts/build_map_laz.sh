#!/bin/sh
# Optional compressed point reader. The normal survey only needs Blood.
# Install the wasm32-unknown-unknown target for the active Rust toolchain.
set -eu
cd "$(dirname "$0")/.."
target="${CARGO_TARGET_DIR:-$PWD/rust/map-laz/target}"
# Panic locations otherwise embed absolute build paths, even after stripping.
sep=$(printf '\037')
flags=${CARGO_ENCODED_RUSTFLAGS:-$(printf '%s' "${RUSTFLAGS:-}" | tr ' ' '\037')}
flags="${flags:+$flags$sep}-Clink-arg=--max-memory=268435456"
flags="$flags$sep--remap-path-prefix=${CARGO_HOME:-$HOME/.cargo}=cargo"
export CARGO_ENCODED_RUSTFLAGS="$flags$sep--remap-path-prefix=$PWD=."
cargo build --manifest-path rust/map-laz/Cargo.toml --target-dir "$target" \
  --target wasm32-unknown-unknown --release --locked
module="$target/wasm32-unknown-unknown/release/map_laz.wasm"
node -e '
const bytes = require("node:fs").readFileSync(process.argv[1]);
for (const dir of [process.cwd(), process.env.HOME, process.env.CARGO_HOME]) {
  if (dir && dir.startsWith("/") && dir !== "/" && bytes.includes(dir + "/")) {
    throw Error("Unexpected build path in LAZ module");
  }
}
const mod = new WebAssembly.Module(bytes);
if (WebAssembly.Module.imports(mod).length) throw Error("LAZ codec must be standalone");
const api = WebAssembly.Module.exports(mod);
for (const name of ["reserve", "decode", "decode_node"]) {
  if (!api.some(e => e.kind === "function" && e.name === name)) throw Error("Missing LAZ export " + name);
}
console.log(bytes.length + " bytes / no imports");
' "$module"
cp "$module" docs/web_map_studio/map_laz.wasm
